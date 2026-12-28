'use strict';
const {parentPort,workerData,Worker}=require('node:worker_threads');
const fs=require('node:fs'), fsp=fs.promises, path=require('node:path'), crypto=require('node:crypto'), zlib=require('node:zlib');
const {pipeline}=require('node:stream/promises');
const tag=f=>{const s=fs.lstatSync(f,{bigint:true});if(!s.isFile())throw Error('跳过非普通文件');return [s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join('-')};
function safe(name){
 if (typeof name!=='string'||!name||/[\\/:*?"<>|\x00-\x1f]/.test(name)||/[. ]$/.test(name)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)) throw Error('附件名称无效');
 return name
}
async function hash(f){const h=crypto.createHash('sha256');for await(const b of fs.createReadStream(f))h.update(b);return h.digest('hex')}
function lightData(d,all=false){
 const {assets,settings,...rest}=d;
 const study=JSON.stringify(rest),copy={...assets};const excluded=new Set;
 if(!all) for(const [key,a] of Object.entries(copy)){
 if((settings.background?.assetId===key||/\.(mp4|webm|mov|m4v|pkg)$/i.test(a.fileName))&&!study.includes(a.fileName)&&!study.includes(key)){
 delete copy[key];excluded.add(a.fileName)
 }}
 return {...rest,assets:copy,settings:all?settings:{...settings,background:{...settings.background,assetId:null,kind:'none'}}}
}
function run(job,progress=()=>{}){
 return new Promise((resolve,reject)=>{
 const worker=new Worker(__filename,{workerData:{...job,job51:true}});
 worker.on('message',m=>{if(m.progress)progress(m.progress);else if(m.error)reject(Error(m.error));else resolve(m.result)});
 worker.once('error',reject);worker.once('exit',()=>reject(Error('后台处理已停止')))
 })
}
let phaseName='',start=0,lastTick=0
function notify(phase,done,total,more={}){
 const now=Date.now()
 if(phaseName!==phase){start=now;phaseName=phase;lastTick=0}
 if(done&&done!==total&&now-lastTick<100)return
 lastTick=now
 const eta=done>0&&now-start>450?Math.max(0,Math.ceil((total-done)*(now-start)/done/1000)):undefined
 parentPort.postMessage({progress:{phase,done,total,eta,...more}})
}
function namesOf(data){
 const names=new Set();
 for(const [dir,rows] of [['assets',Object.values(data.assets||{})],['books',data.books||[]]])for(const item of rows)if(!item.deletedAt)names.add(dir+'/'+safe(item.fileName));
 return names
}
async function backup({dir,file,data,kind}){
 const light=kind==='light',delta=kind==='delta';
 if(light)data=lightData(data)
 const names=namesOf(data);
 if(!light)for(const sub of ['books','assets'])for(const item of fs.readdirSync(path.join(dir,sub),{withFileTypes:true}))if(item.isFile()&&!item.name.startsWith('.'))names.add(sub+'/'+safe(item.name));
 const files=[],manifest={app:'z-study',version:2,kind,exportedAt:Date.now(),notes:data.notes.length,hashes:{}};
 let total=0,done=0,newBytes=0;
 for(const rel of names){
 const source=path.join(dir,rel),stamp=tag(source),size=fs.statSync(source).size;
 total+=size;files.push({source,stamp,size,rel})
 }
 const index=Buffer.from(JSON.stringify(data)); manifest.hashes['data.json']=crypto.createHash('sha256').update(index).digest('hex')
 const tmp=file+'.tmp-'+crypto.randomUUID(),out=path.dirname(file),pool=path.join(out,'blobs')
 const free=await fsp.statfs(out),available=free.bavail*free.bsize
 if(!delta&&available<total+index.length+1048576)throw Error('目标磁盘可用空间不足')
 if(delta)await fsp.mkdir(pool,{recursive:true})
 try{
 for(const {rel,source,size} of files){
 notify('校验附件',done,total,{available});const digest=await hash(source);manifest.hashes[rel]=digest;done+=size;
 if(delta){
 const target=path.join(pool,digest);
 if(!fs.existsSync(target)){
 const work=target+'.tmp-'+crypto.randomUUID()
 try{await fsp.copyFile(source,work,fs.constants.COPYFILE_EXCL);if(await hash(work)!==digest)throw Error('复制校验失败');await fsp.rename(work,target);newBytes+=size}
 finally{await fsp.rm(work,{force:true})}
 }else if(tag(target)&&await hash(target)!==digest)throw Error('增量文件已损坏')
 }}
 if(delta){await fsp.writeFile(tmp,JSON.stringify({manifest,data}),{flag:'wx'})}
 else{
 const zip=new (require('yazl').ZipFile)(),stream=fs.createWriteStream(tmp,{flags:'wx'})
 zip.on('error',e=>zip.outputStream.destroy(e));
 zip.addBuffer(Buffer.from(JSON.stringify(manifest)),'manifest.json');zip.addBuffer(index,'data.json')
 for(const {source,rel}of files)zip.addFile(source,rel,{compress:/\.(txt|md|svg|json)$/i.test(rel)})
 let last=0;zip.outputStream.on('data',()=>{if(Date.now()-last>250){last=Date.now();notify('写入数据包',stream.bytesWritten,total,{available})}})
 const writing=pipeline(zip.outputStream,stream);zip.end();await writing
 }
 for(const f of files)if(tag(f.source)!==f.stamp)throw Error('附件已变化，请重试')
 await fsp.rename(tmp,file);
 return {path:file,size:fs.statSync(file).size+newBytes,kind}
 }finally{await fsp.rm(tmp,{force:true})}
}
async function extract(file,stage){
 const digests=Object.create(null),paths=new Set(),free=await fsp.statfs(stage);
 let capacity=free.bavail*free.bsize-1048576,manifest,data;
 const target=rel=>{const [sub,name,...other]=rel.split('/');if(other.length||!['books','assets'].includes(sub))throw Error('数据包含无效路径');return path.join(stage,sub,safe(name))}
 for(const sub of ['assets','books'])await fsp.mkdir(path.join(stage,sub))
 if(file.toLowerCase().endsWith('.qjdelta')){
 if((await fsp.stat(file)).size>512*1024*1024)throw Error('增量索引过大')
 const d=JSON.parse(await fsp.readFile(file,'utf8'));manifest=d.manifest;data=d.data;
 if(!manifest?.hashes||manifest.kind!=='delta')throw Error('增量索引损坏')
 digests['data.json']=crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex')
 const entries=Object.entries(manifest.hashes);let idx=0;
 for(const [rel,digest]of entries){
 if(rel==='data.json')continue;
 if(!/^[a-f0-9]{64}$/.test(digest))throw Error('索引校验失败')
 const src=path.join(path.dirname(file),'blobs',digest);tag(src);const dest=target(rel);
 capacity-=(await fsp.stat(src)).size
 if(capacity<0)throw Error('还原空间不足')
 await fsp.copyFile(src,dest,fs.constants.COPYFILE_EXCL);digests[rel]=await hash(dest);notify('验证增量备份',++idx,entries.length)
 }
 }else{
 const zip=await new Promise((res,rej)=>require('yauzl').open(file,{lazyEntries:true},(e,z)=>e?rej(e):res(z)))
 let index=0;
 try{
 await new Promise((resolve,reject)=>{
 zip.once('end',resolve);zip.once('error',reject);
 zip.on('entry',entry=>{(async()=>{
 const rel=entry.fileName;notify('验证备份',++index,zip.entryCount)
 if(rel.endsWith('/'))return;
 if(paths.has(rel.toLowerCase()))throw Error('数据包存在重复路径');paths.add(rel.toLowerCase())
 const json=rel==='manifest.json'||rel==='data.json';
 if(!json&&!/^(assets|books)\//.test(rel))return;
 capacity-=entry.uncompressedSize;
 if(capacity<0||json&&entry.uncompressedSize>512*1024*1024)throw Error('空间不足或索引过大')
 const input=await new Promise((res,rej)=>zip.openReadStream(entry,(e,s)=>e?rej(e):res(s)));
 let crc=0;const digest=crypto.createHash('sha256')
 const check=b=>{crc=zlib.crc32(b,crc);digest.update(b)}
 if(json){const chunks=[];for await(const b of input){chunks.push(b);check(b)}
 const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(rel==='manifest.json')manifest=value;else data=value
 }else await pipeline(input,async function*(source){for await(const b of source){check(b);yield b}},fs.createWriteStream(target(rel),{flags:'wx'}))
 if(crc!==entry.crc32)throw Error('备份文件校验失败')
 if(rel!=='manifest.json')digests[rel]=digest.digest('hex')
 })().then(()=>zip.readEntry(),reject)});zip.readEntry()})
 }finally{zip.close()}
 }
 if(!Array.isArray(data?.notes)||!data.settings||!Array.isArray(data.books))throw Error('不是有效的学习备份')
 for(const key of namesOf(data))if(!digests[key])throw Error('备份缺失附件，资料未改动')
 if(manifest?.version>=2){
 if(!manifest.hashes||Object.keys(digests).length!==Object.keys(manifest.hashes).length||Object.keys(digests).some(k=>digests[k]!==manifest.hashes[k]))throw Error('数据包完整性校验失败')
 }
 return data
}
async function snapshot({dir,stage}){
 const files=[];let total=0,done=0
 for(const sub of ['assets','books']){
   const source=path.join(dir,sub)
   await fsp.mkdir(path.join(stage,sub),{recursive:true})
   for(const item of await fsp.readdir(source,{withFileTypes:true})){
    if(!item.isFile()||item.name.startsWith('.'))continue
    const a=path.join(source,safe(item.name)),b=path.join(stage,sub,item.name)
    const size=(await fsp.stat(a)).size
    files.push({a,b,size,stamp:tag(a)});total+=size
   }
 }
 const space=await fsp.statfs(stage),available=space.bavail*space.bsize
 if(available<total+1048576)throw Error('自动备份所需磁盘空间不足')
 for(const item of files){
   notify('保存恢复前副本',done,total,{available:available-done})
   await fsp.copyFile(item.a,item.b,fs.constants.COPYFILE_EXCL)
   if(tag(item.a)!==item.stamp||item.size!==(await fsp.stat(item.b)).size)throw Error('自动备份期间文件有变化')
   done+=item.size
 }
 for(const item of files)if(tag(item.a)!==item.stamp)throw Error('自动备份期间文件有变化')
 return true
}
async function work(job){
 if(job.op==='snapshot')return snapshot(job)
 if(job.op==='sync'){
 const cacheFile=path.join(job.root,'verified51.json')
 let cache={};try{cache=JSON.parse(await fsp.readFile(cacheFile,'utf8'))}catch{}
 require('./archive.cjs').syncFiles(job.dir,job.folder,job.data,cache);
 if(Object.keys(cache).length<80000)await fsp.writeFile(cacheFile,JSON.stringify(cache))
 return true
 }
 if(job.op==='extract')return extract(job.file,job.stage)
 return backup(job)
}
if(workerData?.job51)work(workerData).then(result=>parentPort.postMessage({result}),e=>parentPort.postMessage({error:e.message}))
module.exports={run,lightData,tag,hash,safe};
