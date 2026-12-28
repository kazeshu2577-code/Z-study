(async()=>{
const wait=(ms=150)=>new Promise(r=>setTimeout(r,ms)),q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)]
const must=(v,msg)=>{if(!v)throw Error(msg+' '+document.body.innerText.slice(-375))}
const until=async(f,msg,ms=16000)=>{const at=Date.now();while(Date.now()-at<ms){if(f())return;await wait(100)}must(false,msg)}
const btn=t=>qa('button').find(x=>x.textContent.trim()===t)
const load=()=>window.qj.loadData()
const {dataDir,data}=await load()
must(dataDir.includes('test-profile'),'test only')
q('.quest30 button.ghost')?.click();await wait(500)
if(!q('.qj-import-btn')){q('[data-nav=books]').click();await wait(850)}
if(!data.books.some(b=>b.title==='probability51')){
 q('.qj-import-btn').click()
 await until(()=>document.body.innerText.includes('文字型'),'PDF classification')
 await wait(1400)
}
let b=(await load()).data.books.find(b=>b.title==='probability51')
must(b&&b.pdfProfile51?.pages===66,'sample pages')
const url='qj://media/books/'+b.fileName, req=await fetch(url,{headers:{Range:'bytes=513-1023'}})
must(req.status===206&&(await req.arrayBuffer()).byteLength===511,'range')
const card=qa('.qj-card-title').find(t=>t.textContent==='probability51')||btn('继续阅读')
if(card)card.click()
await until(()=>q('[aria-label="智能预处理"]'),'pdf initial')
q('[aria-label="智能预处理"]').click()
await until(()=>q('.prep51'),'open preparation')
const opt=qa('.prep51 input[type=checkbox]');if(opt[0].checked)opt[0].click()
if(!opt[1].checked)opt[1].click()
await wait()
const start=Date.now()
btn('全书').click();await wait()
;(btn('开始预处理')||btn('继续预处理')).click()
await until(()=>q('.prep51 [role=status]')?.innerText.includes('处理完成'),'cold',110000)
const cold=Date.now()-start, report=q('.prep51 [role=status]').innerText
must(report.includes('66 页有文字')&&report.includes('26')&&report.includes('候选标题'),'index status')
const t=Date.now()
btn('开始预处理').click();await wait(100)
await until(()=>q('.prep51 [role=status]')?.innerText.includes('复用 66 页')&&q('.prep51 [role=status]')?.innerText.includes('处理完成'),'hot')
const hot=Date.now()-t
const row=await window.qj.cachedPages({id:b.id,fileName:b.fileName,smart:true},64,66,false)
must(row.pages[66]?.includes('learning51unit66'),'last page')
return {cold,hot,report,type:b.pdfProfile51,range:req.status}
})()