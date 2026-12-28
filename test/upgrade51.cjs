'use strict'
const {test}=require('node:test'),a=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),ts=require('typescript')
const J=require('jszip')
const {run,safe,hash,lightData}=require('../electron/transfer51.cjs')
const storage=require('../electron/storage51.cjs')
const media=require('../electron/media51.cjs')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f)
const {pageQuality,formulaWarning,classifyPdf,compactPages,samplePages,likelyHeading}=require('../src/lib/pdfQuality.ts')
const {makeBlank,clozeCards,suggestedBlank}=require('../src/lib/review43.ts')
const {parseVariant,learningSignals}=require('../src/lib/studySignals.ts')
function example(t){
 const root=fs.mkdtempSync(path.join(__dirname,'../build/regression51-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const dir=path.join(root,'data'),assets=path.join(dir,'assets'),books=path.join(dir,'books')
 for(const folder of [assets,books])fs.mkdirSync(folder,{recursive:true})
 const data={version:10,updatedAt:1,notes:[{id:'n1',content:'![](qj://media/assets/a.jpg)'}],assets:{wall:{id:'wall',fileName:'wall.webm'},a:{id:'a',fileName:'a.jpg'}},books:[{fileName:'text.pdf',id:'b'}],settings:{background:{kind:'video',assetId:'wall'}}}
 fs.writeFileSync(path.join(assets,'wall.webm'),Buffer.alloc(140000,127))
 fs.writeFileSync(path.join(assets,'a.jpg'),'postcard')
 fs.writeFileSync(path.join(books,'text.pdf'),'textbook')
 const stage=()=>fs.mkdtempSync(path.join(root,'validate-'))
 const restore=file=>run({op:'extract',file,stage:stage()})
 const write=async(kind,name)=>{const file=path.join(root,name);await run({op:'write',kind,dir,file,data});return file}
 return {data,dir,root,assets,books,stage,restore,write}
}
test('完整包、轻量包和增量备份往返一致，增量只新建变化内容',async t=>{
 const {write,restore,data,root,assets}=example(t)
 a.deepEqual(await restore(await write('full','a.qjpack')),data)
 const light=await restore(await write('light','b.qjpack'))
 a.equal(light.assets.wall,undefined);a.equal(light.settings.background.kind,'none')
 a.equal(light.books.length,1);a.deepEqual(light.assets.a,data.assets.a)
 data.flashcards=[{clipId:'wall'}]
 a.deepEqual(lightData(data).assets.wall,data.assets.wall)
 const first=await write('delta','v1.qjdelta')
 a.deepEqual(await restore(first),data)
 const count=()=>fs.readdirSync(path.join(root,'blobs')).length
 a.equal(count(),3);await write('delta','v2.qjdelta');a.equal(count(),3)
 fs.writeFileSync(path.join(assets,'a.jpg'),'revised')
 await write('delta','v3.qjdelta');a.equal(count(),4)
 const {manifest}=JSON.parse(fs.readFileSync(first))
 fs.writeFileSync(path.join(root,'blobs',manifest.hashes['assets/a.jpg']),'corrupt')
 await a.rejects(restore(first),/校验/)
})
test('旧版归档可读，附件被改写、缺失或清单不一致时拒绝恢复',async t=>{
 const {root,write,restore,data}=example(t)
 const file=await write('full','new.qjpack')
 const zip=await J.loadAsync(fs.readFileSync(file))
 async function modified(){const dest=path.join(root,'test.qjpack');fs.writeFileSync(dest,await zip.generateAsync({type:'nodebuffer'}));return restore(dest)}
 zip.file('books/text.pdf','wrong')
 await a.rejects(modified(),/校验/)
 zip.file('books/text.pdf','textbook')
 zip.file('manifest.json',JSON.stringify({app:'z-study',version:1}))
 a.deepEqual(await modified(),data)
 zip.remove('books/text.pdf')
 await a.rejects(modified(),/缺失附件/)
})
test('同步缓存只沿用未变附件，内容冲突停止同步',async t=>{
 const {root,dir,data}=example(t),folder=path.join(root,'remote')
 const sync=()=>run({op:'sync',root,dir,folder,data})
 await sync();await sync()
 a.ok(Object.keys(JSON.parse(fs.readFileSync(path.join(root,'verified51.json')))).length>=6)
 fs.writeFileSync(path.join(folder,'assets','a.jpg'),'changed!')
 await a.rejects(sync(),/冲突/)
})
test('素材自动复用并发导入，历史重份通过硬链接保留地址',async t=>{
 const {assets,root,data}=example(t)
 const ingest=()=>storage.ingest(assets,Buffer.from('postcard'),'.jpg','sample.jpg','image/jpeg')
 const [x,y]=await Promise.all([ingest(),ingest()])
 a.equal(x.fileName,'a.jpg');a.equal(x.id,y.id)
 const name=path.join(assets,'dup.jpg');fs.writeFileSync(name,'postcard')
 const db={load:()=>data,historyRefs:()=>[]},rows=await storage.scan(assets,root,db)
 const bytes=await storage.dedup(assets,rows);a.equal(bytes,8)
 a.equal(await hash(name),x.sha256);a.equal(fs.statSync(name).nlink,2)
 a.equal(await storage.dedup(assets,await storage.scan(assets,root,db)),0)
})
test('回收站笔记、归档复习卡、版本和快照都保护附件',t=>{
 const {root,data}=example(t)
 data.notes[0].deletedAt=1
 data.assets.fig={fileName:'diagram.png'}
 data.flashcards=[{archived:true,figureId:'fig'}]
 const daily=path.join(root,'daily-v3');fs.mkdirSync(daily)
 fs.writeFileSync(path.join(daily,'today.json'),JSON.stringify({assets:{past:{fileName:'old.jpg'}},settings:{background:{assetId:'past'}}}))
 const see=storage.refs(root,{load:()=>data,historyRefs:()=>[{json:JSON.stringify({content:'![old](qj://media/assets/page%201.jpg)'})}]})
 a.match(see('a.jpg').reason,/回收站/)
 a.match(see('diagram.png').reason,/归档卡/)
 a.equal(see('page 1.jpg').reason,'笔记历史')
 a.equal(see('old.jpg').reason,'恢复快照')
 a.equal(see('orphan.jpg').reason,'')
})
test('目录边界和本机媒体 Range 校验',async t=>{
 const {assets}=example(t)
 for(const invalid of ['../abc','..','a:b','AUX.txt','NUL','a/b','a\\b'])a.throws(()=>safe(invalid))
 const file=path.join(assets,'a.jpg')
 const fetch=(range,method='GET')=>media(new Request('https://local/',{method,headers:range?{range}:{}}),file,'image/jpeg',8,{})
 a.equal(await fetch('bytes=2-5').text(),'stca')
 a.equal(await fetch('bytes=-4').text(),'card')
 a.equal(fetch('bytes=8-').status,416)
 a.equal(fetch('bytes=6-2').status,416)
 a.equal(fetch('bytes=-0').status,416)
 a.equal(fetch(null,'HEAD').body,null);a.equal(await fetch().text(),'postcard')
})
test('数学挖空保留嵌套上下标、矩阵、分式和推导步骤',()=>{
 const f='$$\\frac{a_{i}^{2}}{\\sqrt{1+x}}+\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}$$'
 const q='公式：'+f
 a.equal(clozeCards(makeBlank(q,'formula'),'')[0].answer,q)
 const inner=makeBlank(q,'variable',q.indexOf('x'),q.indexOf('x')+1)
 const card=clozeCards(inner,'检查定义域')[0]
 a.ok(card.prompt.includes('\\boxed'));a.equal(card.answer,q+'\n\n检查定义域')
 a.equal(clozeCards(makeBlank('设 x\n'+f+'\n结束','step',9,9),'')[0].answer,'设 x\n'+f+'\n结束')
 a.equal(makeBlank(inner,'formula'),'')
 a.ok(suggestedBlank(q,'问题').includes('{{c1::'))
 a.equal(clozeCards('{{c1::\\frac{x}{y}}','').length,0)
})
test('PDF 抽样、章节、扫描与公式疑点分类',()=>{
 a.equal(classifyPdf([{math:false,text:'',scan:true}]),'扫描型')
 a.equal(classifyPdf([{math:true,text:'α + β = γ',scan:false}]),'公式密集')
 a.equal(classifyPdf([{math:false,text:'',scan:true},{math:false,text:'abc',scan:false}]),'图文混合')
 a.equal(pageQuality('第 7 页',[],800).sparse,true)
 a.deepEqual(samplePages(1),[1]);a.equal(samplePages(700).length,5)
 a.deepEqual(compactPages([7,1,1,6,3,2]),[[1,3],[6,7]])
 a.equal(likelyHeading('第十一章 微分方程').level,1)
 a.equal(likelyHeading('2.3 线性变换').level,2)
 a.equal(likelyHeading('6.2 + 4 = 10'),undefined)
 a.equal(formulaWarning('x=\\frac{1}{2'),true)
 a.equal(formulaWarning('x=\\frac{1}{2}'),false)
})
test('同知识点汇总错题和复习，不展示无依据的百分比',()=>{
 const s={topic:'极限',subject:'高数',label:'原题',text:'test'}
 const q={id:'q',origin:s,stem:'极限值',type:'single',answer:'A',score:10}
 const snapshot={id:'p',title:'高数',questions:[q]}
 const attempt={id:'t',paperId:'p',answers:{q:'B'},scores:{q:0},totalScore:0,maxScore:10,submittedAt:1,snapshot}
 const d={paperAttempts:[attempt],flashcards:[],papers:[]}
 a.equal(learningSignals(d,10)[0].state,'待验证')
 d.flashcards.push({id:'c',source:s,dueAt:4,lapses:2,reps:3,updatedAt:5})
 const rows=learningSignals(d,10)
 a.equal(rows.length,1);a.deepEqual(rows[0].cards,['c']);a.equal(rows[0].state,'待巩固')
 a.ok(rows[0].detail.includes('失分')&&rows[0].detail.includes('遗忘'))
})
test('变式仅接收结构完整、选项不同且与原题不同的题目',()=>{
 const v={stem:'计算 2+2',answer:'A',explanation:'两对合计四个',options:['4','5','6','7']}
 a.equal(parseVariant(JSON.stringify(v),'1+1').answer,'A')
 a.throws(()=>parseVariant(JSON.stringify(v),v.stem))
 a.throws(()=>parseVariant(JSON.stringify({...v,options:['1','1','2','3']}),'1+1'))
})
