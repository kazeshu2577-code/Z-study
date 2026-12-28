(async()=>{
const wait=(n=320)=>new Promise(r=>setTimeout(r,n)),btn=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(t))
localStorage.removeItem('z3.side');document.querySelector('[data-nav=books]').click();await wait(1000);window.dispatchEvent(new CustomEvent('qj:open-book',{detail:{id:'pdf30',location:'1'}}))
for(let i=0;i<40&&!btn('双页');i++)await wait()
if(!btn('双页'))throw Error('loading '+document.body.innerText.slice(-230));btn('双页').click();await wait(1100)
if(!document.querySelector('canvas[title]')||document.querySelector('canvas[title]').width===300)throw Error('second page')
btn('随读 · 笔记').click();await wait()
if(!document.querySelector('.side30'))throw Error('split')
await wait(1500);const el=document.querySelector('.qj-pdf-scroll');if(el.scrollWidth>el.clientWidth+2)throw Error('page clipping '+el.scrollWidth+' '+el.clientWidth)
return document.querySelector('.side30').innerText
})()