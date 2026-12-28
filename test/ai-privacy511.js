(async()=>{
 const wait=(n=420)=>new Promise(r=>setTimeout(r,n)),q=s=>document.querySelector(s),btn=t=>Array.from(document.querySelectorAll('button')).find(x=>x.textContent.trim()===t)
 const set=(el,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}))}
 const init=await window.qj.loadData()
 if(!init.dataDir.includes('test-profile'))throw Error('profile')
 localStorage.setItem('qj-ai-config',JSON.stringify({baseUrl:'http://127.0.0.1:43891/v1',model:'test-local'}))
 localStorage.setItem('zstudy.keepChat','yes');localStorage.setItem('z3.restore','1');localStorage.setItem('z4.tour','1')
 const ask=(detail)=>window.dispatchEvent(new CustomEvent('study:ask',{detail}))
 ask({source:{label:'模拟材料',text:'SYNTHETIC_SOURCE_423'},prompt:'FIRST_SYNTHETIC_QUESTION'});await wait(810)
 if(!document.body.innerText.includes('127.0.0.1:43891'))throw Error('wrong profile')
 q('.qj-ai-send').click();await wait(1250)
 if(!q('.qj-ai-answer'))throw Error('no initial answer')
 btn('移除材料').click();await wait()
 set(q('.qj-ai-input'),'SECOND_SYNTHETIC_QUESTION');await wait()
 const before={attached:!!q('.ai-material'),draftSaved:!!localStorage.getItem('zstudy.aiDraft51'),last:localStorage.getItem('zstudy.aiLast51')}
 q('.qj-ai-input').closest('.modal').querySelector('[aria-label="关闭"]').click();await wait()
 ask(null);await wait(850)
 const after={sourceBack:q('.ai-material')?.value==='SYNTHETIC_SOURCE_423',second:q('.qj-ai-input')?.value==='SECOND_SYNTHETIC_QUESTION'}
 if(!document.body.innerText.includes('127.0.0.1:43891'))throw Error('wrong profile')
 q('.qj-ai-send').click();await wait(1000)
 if(before.attached||!before.draftSaved||after.sourceBack||!after.second)throw Error('removed attachment was restored or prompt lost')
 return {before,after}
})()