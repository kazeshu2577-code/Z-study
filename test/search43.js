(async()=>{
const wait=(n=350)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),btn=t=>all('button').find(b=>b.innerText.trim()===t)
const set=async(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));await wait(190)}
const nav=async k=>{el('[data-nav='+k+']').click();await wait(700)}
const check=(x,msg)=>{if(!x)throw Error(msg+' '+document.body.innerText.slice(-140))}
el('button[aria-label=全局搜索]').click();await wait()
await set(el('.qj-gs-input'),'微分测试43');await wait(900)
const item=el('.qj-gs-item')
check(item,'missing search');item.click();await wait(1100)
check(el('.paper-outline-stem .katex'),'jump')
return true})()