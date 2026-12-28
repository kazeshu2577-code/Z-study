(async()=>{
 const wait=(n=350)=>new Promise(r=>setTimeout(r,n)),q=s=>document.querySelector(s),qa=s=>Array.from(document.querySelectorAll(s)),btn=t=>qa('button').find(b=>b.innerText.trim()===t)
 const check=(v,msg)=>{if(!v)throw Error(msg+' '+document.body.innerText.slice(-320))}
 localStorage.setItem('z3.restore','1')
 q('[data-nav=notes]').click();await wait(1000)
 const list=q('.qj-list-scroll')
 const size=qa('.qj-note-item').length
 check(list&&size<55&&size>=4,'window size '+size)
 list.scrollTop=list.scrollHeight;await wait()
 check(qa('.qj-note-item').at(-1).ariaPosInSet==='316'||qa('.qj-note-item').at(-1).getAttribute('aria-posinset')==='316','end')
 list.scrollTop=0;await wait()
 qa('.qj-note-main').find(n=>n.innerText.includes('概率论 · 学习笔记')).click()
 await wait(350)
 if(!q('.qj-preview-scroll')){(btn('预览')||q('[title*=预览]')).click();await wait(700)}
 const total=qa('.qj-part51').length,rendered=qa('.qj-md .katex').length
 check(total>10&&rendered>0&&rendered<490&&!q('.qj-md .math-error'),'math chunks '+total+' '+rendered)
 const outline=(q('button[aria-label*="大纲"]')||q('button[title*=大纲]'))
 if(outline&&!q('.qj-outline'))outline.click()
 await wait()
 const last=qa('.qj-outline button').at(-1)
 check(last,'outline');last.click()
 await wait(1400)
 check(q('.qj-md #h-167'),'last heading')
 const target=q('#h-167').getBoundingClientRect(),pane=q('.qj-preview-scroll').getBoundingClientRect()
 check(target.top>=pane.top-2&&target.top<pane.bottom,'heading not visible '+target.top)
 const offset=q('.qj-preview-scroll').scrollTop
 check(offset>500,'jump '+offset)
 const edges=qa('.qj-note-item').filter(t=>t.scrollHeight>t.clientHeight+1).length
 return {size,total,rendered,offset,edges}
})()