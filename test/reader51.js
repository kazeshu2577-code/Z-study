(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms)),q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)]
 const btn=t=>qa('button').find(b=>b.innerText.trim()===t)
 const must=(v,m)=>{if(!v)throw Error(m+' '+document.body.innerText.slice(-330))}
 const {dataDir,data}=await window.qj.loadData()
 must(dataDir.includes('test-profile'),'test only')
 const b=data.books.find(b=>b.title==='probability51')
 const id=b.id
 sessionStorage.setItem('open4',JSON.stringify({id,location:'6'}))
 q('[data-nav=books]').click();await wait(1550)
 const read=q('[data-book4]')
 must(read?.dataset.book4===id,'reader')
 must(q('.qj-pdf-canvas')?.width>0,'pdf')
 btn('沉浸阅读').click();await wait()
 must(read.dataset.immersive==='true','immersive')
 window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await wait()
 must(read.dataset.immersive!=='true','escape')
 const side=q('.toc4 .btn')
 if(!side){const open=q('[title*=目录]')||q('[aria-label*=目录]');open?.click();await wait()}
 const toc=q('.toc4 .btn')
 if(toc){
 toc.click();await wait(510)
 const importTitles=qa('button').find(x=>x.innerText.includes('合入预处理标题'))
 must(importTitles,'candidate titles')
 importTitles.click();await wait()
 must(qa('.tocRow4').length===66,'titles count')
 btn('取消').click();await wait()
 }
 localStorage.setItem('z3.restore','1')
 const pane=q('.qj-pdf-scroll')
 pane.scrollTop=143;await wait(1250)
 must(localStorage.getItem('z3.book')===id,'resume key')
 return {offset:pane.scrollTop,immersive:true,chapterCheck:!!toc,page:q('.qj-pdf-canvas')?.ariaLabel}
})()