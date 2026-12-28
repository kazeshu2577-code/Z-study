(async()=>{
const wait=(n=350)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),btn=t=>all('button').find(b=>b.innerText.trim()===t)
const set=async(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));await wait(190)}
const nav=async k=>{el('[data-nav='+k+']').click();await wait(700)}
const check=(x,msg)=>{if(!x)throw Error(msg+' '+document.body.innerText.slice(-140))}
await nav('books')
window.dispatchEvent(new CustomEvent('qj:open-book',{detail:{id:'pdf30',location:'1'}}));await wait(1600)
btn('连续滚动').click();await wait(1700)
const box=el('.qj-pdf-scroll'),pages=()=>all('[data-page43] canvas').length
check(pages()>1,'adjacent')
const width=el('[data-page43]').offsetWidth
box.dispatchEvent(new WheelEvent('wheel',{bubbles:true,ctrlKey:true,deltaY:-110,cancelable:true}));await wait(900)
check(width<el('[data-page43]').offsetWidth,'zoom')
box.scrollTop=box.scrollHeight;await wait(1300)
const last=all('[data-page43]').at(-1)
check(pages()>0&&pages()<=5,'memory')
const result=[pages(),last.dataset.page43,box.scrollTop]
last.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));await wait(950)
check(!el('[data-page43]')&&el('.qj-pdf-canvas').width>300,'focus')
return result})()