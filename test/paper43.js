(async()=>{
const wait=(n=350)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),btn=t=>all('button').find(b=>b.innerText.trim()===t)
const set=async(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));await wait(190)}
const nav=async k=>{el('[data-nav='+k+']').click();await wait(700)}
const check=(x,msg)=>{if(!x)throw Error(msg+' '+document.body.innerText.slice(-140))}
sessionStorage.setItem('z3.paper','practice')
await nav('papers');await wait(500)
check(el('.paper-outline-stem .katex'),'overview')
let printed=-1
const append=document.body.append.bind(document.body)
document.body.append=function(...nodes){append(...nodes);for(const node of nodes)if(node.tagName==='IFRAME')node.contentWindow.print=()=>{printed=node.contentDocument.querySelectorAll('.katex').length}}
btn('打印 / PDF').click();await wait(1400)
check(printed>0,'print')
btn('开始答题').click();await wait()
check(el('.paper-stem .katex'),'answer')
const result=[printed,all('.paper-option .katex').length]
localStorage.removeItem('z3.exam.practice')
return result})()