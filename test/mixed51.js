(async()=>{
 const wait=(t=110)=>new Promise(r=>setTimeout(r,t)),q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)]
 const must=(v,m)=>{if(!v)throw Error(m+' '+document.body.innerText.slice(-270))}
 const until=async(f,m,d=20000)=>{const start=Date.now();while(Date.now()-start<d){if(f())return;await wait()}must(false,m)}
 const btn=s=>qa('button').find(b=>b.textContent.trim()===s)
 const init=await window.qj.loadData()
 must(init.dataDir.includes('test-profile'),'test only')
 q('[data-nav=books]').click();await wait(650)
 if(!q('.qj-import-btn')){localStorage.removeItem('z3.book');throw Error('return to library first')}
 if(!init.data.books.some(b=>b.title==='mixed51')){
  q('.qj-import-btn').click();await until(()=>document.body.innerText.includes('图文混合'),'classification')
  await wait(1200)
 }
 const book=(await window.qj.loadData()).data.books.find(b=>b.title==='mixed51')
 must(book?.pdfProfile51.kind==='图文混合','mixed')
 qa('.qj-card-title').find(t=>t.textContent==='mixed51').click()
 await until(()=>q('[aria-label=智能预处理]'),'reader')
 q('[aria-label=智能预处理]').click()
 await until(()=>q('.prep51'),'prepare')
 let cb=qa('.prep51 input[type=checkbox]')[1];if(cb.checked)cb.click()
 await wait()
 const t=Date.now()
 btn('开始预处理').click()
 await until(()=>q('.prep51 [role=status]')?.innerText.includes('处理完成'),'ocr',80000)
 const report=q('.prep51 [role=status]').innerText
 const time=Date.now()-t
 const cache=await window.qj.cachedPages({id:book.id,fileName:book.fileName,smart:true},1,3,false)
 must(cache.pages[2]?.length>14&&cache.pages[1]&&cache.pages[3],'OCR result')
 btn('开始预处理').click();await wait(240)
 await until(()=>q('.prep51 [role=status]')?.innerText.includes('复用 3 页'),'hot')
 localStorage.removeItem('z3.book')
 return {report,time,length:cache.pages[2].length,hot:Date.now()-t-time}
})()