'use strict';
const fs=require('node:fs'), fsp=fs.promises, path=require('node:path'), crypto=require('node:crypto');
const {hash,tag,safe}=require('./transfer51.cjs')
const day=86400000
let handlingFiles=false
// Startup validates a pending relocation before changing the active directory.
function inventory(dir){
 const rows=[]
 for(const s of ['books','assets'])for(const row of fs.readdirSync(path.join(dir,s),{withFileTypes:true})){
 if(!row.isFile())throw Error('目录含子文件夹或特殊文件，请先检查')
 const r=s+'/'+safe(row.name);rows.push([r,tag(path.join(dir,r))])
 }
 const trash=path.join(dir,'.trash51')
 if(fs.existsSync(trash))for(const token of fs.readdirSync(trash)){
 if(!/^[a-f0-9-]{36}$/.test(token))continue
 const folder=path.join(trash,token)
 if(!fs.lstatSync(folder).isDirectory())throw Error('暂存区目录异常')
 for(const f of ['record.json','content'])if(fs.existsSync(path.join(folder,f)))rows.push(['.trash51/'+token+'/'+f,tag(path.join(folder,f))])
 }
 return JSON.stringify(rows.sort(([a],[b])=>a.localeCompare(b)))
}
function mediaRoot(root){
 const current=path.join(root,'library51.json'),pending=path.join(root,'library51-pending.json')
 let dir=path.join(root,'data')
 if(fs.existsSync(current)){
 const selected=JSON.parse(fs.readFileSync(current,'utf8'));dir=selected.dir
 if(!fs.existsSync(path.join(dir,'assets'))||!fs.existsSync(path.join(dir,'books'))||fs.readFileSync(path.join(dir,'.zstudy51'),'utf8')!==selected.key)throw Error('资料盘未连接。请接入原磁盘后重启，程序没有创建空库。')
 }
 if(fs.existsSync(pending)){
 try{const p=JSON.parse(fs.readFileSync(pending,'utf8'))
 const ok=p.from===dir&&inventory(dir)===p.src&&inventory(p.dir)===p.dst&&fs.readFileSync(path.join(p.dir,'.zstudy51'),'utf8')===p.key
 if(ok){fs.renameSync(pending,current);return p.dir}
 }catch{}
 fs.renameSync(pending,pending+'.skipped-'+Date.now())
 }
 return dir
}
const inFlight=new Map(),recent=new Map()
async function ingest(dir,src,ext,name,mime){
 const memory=Buffer.isBuffer(src),size=memory?src.length:(await fsp.stat(src)).size
 const digest=memory?crypto.createHash('sha256').update(src).digest('hex'):await hash(src)
 ext=ext.toLowerCase()
 const key=dir+'/'+digest+ext;
 for(const [name,at] of recent)if(Date.now()-at>=day)recent.delete(name)
 if(!inFlight.has(key))inFlight.set(key,(async()=>{
 const final=safe('a-'+digest+ext)
 const entries=(await fsp.readdir(dir)).filter(f=>!f.startsWith('.')&&path.extname(f).toLowerCase()===ext);
 let fileName=final,found=false
 for(const item of [final,...entries.filter(i=>i!==final)]){
 const file=path.join(dir,item),s=await fsp.lstat(file).catch(()=>null)
 if(!s)continue
 if(s.isFile()&&s.size===size&&await hash(file)===digest){fileName=item;found=true;break}
 if(item===final)throw Error('已有文件校验异常，请先检查素材库')
 }
 if(!found){
 const tmp=path.join(dir,'.incoming-'+crypto.randomUUID())
 try{if(memory)await fsp.writeFile(tmp,src,{flag:'wx'});else await fsp.copyFile(src,tmp,fs.constants.COPYFILE_EXCL)
 if(await hash(tmp)!==digest)throw Error('导入期间文件发生变化，请重试')
 await fsp.rename(tmp,path.join(dir,fileName))
 }finally{await fsp.rm(tmp,{force:true})}
 }
 return {id:path.parse(fileName).name,fileName,mime,size,createdAt:Math.floor((await fsp.stat(path.join(dir,fileName))).birthtimeMs),sha256:digest}
 })().finally(()=>inFlight.delete(key)))
 const row=await inFlight.get(key);recent.set(row.fileName,Date.now());return {...row,name}
}
function refs(root,db){
 const data=db.load()||{}, {assets,notes,flashcards,settings,...rest}=data
 const hits=new Map(),ids=new Map(),assetIds=new Map()
 for(const [key,row] of Object.entries(assets||{})){
   ids.set(row.fileName,key)
   assetIds.set(key,row.fileName)
   if(row.id)assetIds.set(row.id,row.fileName)
 }
 function see(value,label,known=assetIds){
   const mark=s=>{
     if(!s)return
     const filename=known.get(s)||s
     if(!hits.has(filename))hits.set(filename,label)
   }
   const visit=v=>{
     if(typeof v==='string'){
       if(known.has(v)||ids.has(v))mark(v)
       if(v.includes('assets')){
         for(const m of v.matchAll(/(?:assets\/|\\assets\\)([^\s\/\\?#"'<>()[\]]+)/ig)){
           let name=m[1]
           try{name=decodeURIComponent(name)}catch{}
           mark(name)
         }
       }
       return
     }
     if(!v||typeof v!=='object')return
     for(const [k,x]of Object.entries(v)){
       if(k==='assets')continue
       if(typeof x==='string'&&/(asset|figure|clip|audio|image|background)Id$/i.test(k))mark(x)
       else visit(x)
     }
   }
   visit(value)
 }
 for(const n of notes||[])see(n,(n.deletedAt?'回收站 · ':'笔记 · ')+(n.title||'未命名').slice(0,36))
 for(const c of flashcards||[])see(c,(c.archived?'归档卡 · ':'复习卡 · ')+(c.prompt||'未命名').slice(0,36))
 see(settings,'设置与壁纸')
 see(rest,'学习记录')
 for(const row of db.historyRefs())see(JSON.parse(row.json),'笔记历史')
 const daily=root && path.join(root,'daily-v3')
 if(daily && fs.existsSync(daily))for(const name of fs.readdirSync(daily))if(name.endsWith('.json')){
   const snap=JSON.parse(fs.readFileSync(path.join(daily,name),'utf8'))
   const known=new Map(assetIds)
   for(const [id,row]of Object.entries(snap.assets||{}))known.set(id,row.fileName)
   see(snap,'恢复快照',known)
 }
 return name=>{const id=ids.get(name)||path.parse(name).name;return {id,meta:assets?.[id],reason:hits.get(name)||hits.get(id)||''}}
}
async function scan(dir,root,db,report=()=>{}){
 const rows=[],groups=new Map,known=refs(root,db),names=await fsp.readdir(dir,{withFileTypes:true})
 for(const item of names){
 if(!item.isFile()||item.name.startsWith('.'))continue
 const file=path.join(dir,item.name),stamp=tag(file),st=fs.statSync(file),digest=await hash(file)
 if(stamp!==tag(file))throw Error('扫描期间素材发生变化，请重试')
 const ref=known(item.name),first=groups.get(digest)
 const row={name:item.name,id:ref.id,title:ref.meta?.name||item.name,size:st.size,mtime:st.mtimeMs,reason:ref.reason||(Date.now()-Math.max(st.birthtimeMs,st.mtimeMs,recent.get(item.name)||0)<day?'24 小时内新增':''),duplicate:first&&first.stamp!==stamp?first.name:null,digest,stamp}
 if(!first)groups.set(digest,row)
 rows.push(row);report({phase:'比对素材',done:rows.length,total:names.length})
 }
 return rows
}
async function dedup(dir,rows){
 let freed=0
 for(const r of rows.filter(r=>r.duplicate)){
 const a=path.join(dir,safe(r.duplicate)),b=path.join(dir,safe(r.name))
 if(tag(a)===tag(b))continue;
 if(tag(b)!==r.stamp||await hash(a)!==r.digest||await hash(b)!==r.digest)throw Error('素材已变化，请重新扫描')
 // Linking a temporary name, then replacing the duplicate preserves every URL, including snapshots.
 const temp=path.join(dir,'.link-'+crypto.randomUUID())
 try{await fsp.link(a,temp);if(tag(b)!==r.stamp)throw Error('文件已更改');await fsp.rename(temp,b);freed+=r.size}
 finally{await fsp.rm(temp,{force:true})}
 }
 return freed
}
async function folderSize(dir){
 let total=0
 try{for await (const ent of await fsp.opendir(dir)){const full=path.join(dir,ent.name);if(ent.isDirectory())total+=await folderSize(full);else if(ent.isFile())total+=(await fsp.stat(full)).size}}catch{}
 return total
}
function connect({ipcMain,dialog,USERDATA:root,DATA_DIR:base,library,config,saveConfig,backupsDir,isBusy,exportBackup,getWindow}){
 const dir=path.join(base,'assets'),trash=path.join(base,'.trash51'),models=path.join(root,'voice-runtime')
 const report=info=>getWindow()?.webContents.send('transfer51:progress',info)
 const listTrash=async()=>{const list=[];if(fs.existsSync(trash))for(const token of await fsp.readdir(trash)){
 if(!/^[a-f0-9-]{36}$/.test(token))continue
 const d=path.join(trash,token)
 if(!fs.existsSync(path.join(d,'record.json'))||!fs.existsSync(path.join(d,'content')))continue;
 const r=JSON.parse(await fsp.readFile(path.join(d,'record.json'),'utf8'));list.push({...r,token})
 }return list}
 let locked=false
 ipcMain.handle('storage51',async(_,op,payload)=>{
 if(op==='state')return {base,db:path.join(root,'study.sqlite'),sync:!!config.syncWallpapers,backup:backupsDir(),trash:await listTrash(),pending:fs.existsSync(path.join(root,'library51-pending.json'))}
 if(op==='preferences'){config.syncWallpapers=!!payload;saveConfig();return true}
 if(op==='models'){
 const items=[];for(const [name,key]of [['原始参考声纹','ref'],['本机微调权重','cast-fit-v1'],['角色预设','cast-v2'],['朗读预设','voices-v1'],['语义模型','mood-v1'],['语音模型缓存','hf-cache'],['语音引擎','venv'],['公式识别引擎','ocr-venv']]){
 const p=path.join(models,key);if(fs.existsSync(p))items.push({name,path:p,size:await folderSize(p)})
 }return items
 }
 if(locked||isBusy())throw Error('其他存储任务运行中')
 if(['light','delta'].includes(op))return exportBackup(op)
 handlingFiles=locked=true
 try{
 if(op==='scan'||op==='merge'){
 const rows=await scan(dir,root,library(),report)
 return op==='scan'?rows:await dedup(dir,rows)
 }
 if(op==='trash'){
 const revision=library().revision(),selected=new Set(payload),rows=await scan(dir,root,library(),report),known=refs(root,library()),moved=[]
if(isBusy()||library().revision()!==revision)throw Error('资料发生变化，请重新扫描')
try{
 for(const row of rows)if(selected.has(row.name)&&!row.reason&&!known(row.name).reason){
 const file=path.join(dir,safe(row.name))
 if(inFlight.size||Date.now()-(recent.get(row.name)||0)<day||tag(file)!==row.stamp)continue
 const token=crypto.randomUUID(),dest=path.join(trash,token)
 fs.mkdirSync(dest,{recursive:true});fs.writeFileSync(path.join(dest,'record.json'),JSON.stringify({...row,meta:known(row.name).meta,at:Date.now()}))
 fs.renameSync(file,path.join(dest,'content'));moved.push({...row,dest})
 }
 if(moved.length)library().patch({generation:library().generation(),groups:{},values:{assets:{drop:moved.map(r=>r.id),put:{}}}})
 }catch(e){for(const row of moved)fs.renameSync(path.join(row.dest,'content'),path.join(dir,row.name));throw e}
 return moved.map(row=>row.id)
 }
 if(op==='restore'||op==='purge'){
 const item=(await listTrash()).find(x=>x.token===payload);if(!item)throw Error('记录已变化，请刷新')
 const folder=path.join(trash,item.token),source=path.join(folder,'content'),dest=path.join(dir,safe(item.name))
 if(op==='restore'){
 if(await hash(source)!==item.digest)throw Error('文件内容异常')
 const present=fs.existsSync(dest)
 if(present){if(await hash(dest)!==item.digest)throw Error('同名文件冲突')}
 else await fsp.copyFile(source,dest,fs.constants.COPYFILE_EXCL)
 if(item.meta)library().patch({generation:library().generation(),groups:{},values:{assets:{put:{[item.id]:item.meta},drop:[]}}})
 await fsp.unlink(source)
 }else {
 if(Date.now()-item.at<7*day||refs(root,library())(item.name).reason)throw Error('暂存保护期内或仍被使用')
 await fsp.unlink(source)
 }
 await fsp.unlink(path.join(folder,'record.json'));await fsp.rmdir(folder);return item
 }
 if(op==='move'){
 if((await listTrash()).length)throw Error('请先恢复暂存素材或在保护期后清空')
 const pick=await dialog.showOpenDialog(getWindow(),{title:'选择新的资料库父目录',properties:['openDirectory','createDirectory']})
 if(pick.canceled)return;
 const dest=path.join(pick.filePaths[0],'Z-study-Library-'+Date.now())
 for(const parent of [root,base,config.syncFolder,backupsDir()].filter(Boolean))if(!path.relative(parent,dest).startsWith('..')&&!path.isAbsolute(path.relative(parent,dest)))throw Error('请选择独立文件夹')
 const src=inventory(base),rows=JSON.parse(src),key=crypto.randomUUID()
 await fsp.mkdir(dest);for(const sub of ['books','assets'])await fsp.mkdir(path.join(dest,sub))
 let i=0;for(const [rel]of rows){const a=path.join(base,rel),b=path.join(dest,rel);await fsp.mkdir(path.dirname(b),{recursive:true});await fsp.copyFile(a,b,fs.constants.COPYFILE_EXCL);if(await hash(a)!==await hash(b))throw Error('复制校验失败');report({phase:'复制并校验',done:++i,total:rows.length})}
 if(inventory(base)!==src)throw Error('资料有更新，未切换')
 await fsp.writeFile(path.join(dest,'.zstudy51'),key)
 await fsp.writeFile(path.join(root,'library51-pending.json'),JSON.stringify({dir:dest,key,src,from:base,dst:inventory(dest)}),{flag:'wx'})
 return dest
 }
 throw Error('未知操作')
 }finally{handlingFiles=locked=false;report(null)}
 })
}
module.exports={mediaRoot,connect,scan,dedup,ingest,refs,busy:()=>handlingFiles}
