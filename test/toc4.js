(async()=>{
const wait=(n=400)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s),btn=t=>[...document.querySelectorAll('button')].find(b=>b.innerText.trim().includes(t))
const until=async(f,t)=>{for(let i=0;i<80;i++){if(f())return;await wait(180)}throw Error(t+' '+document.body.innerText.slice(-220))}
const click=async t=>{await until(()=>btn(t)&&!btn(t).disabled,t);btn(t).click();await wait()}
const set=async(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));await wait(130)}
const nav=async k=>{el('[data-nav='+k+']').click();await wait(620)}
localStorage.setItem('qj-ai-config',JSON.stringify({baseUrl:'http://127.0.0.1:43891/v1',model:'test-local'}))
localStorage.removeItem('z3.side')
await nav('books');window.dispatchEvent(new CustomEvent('qj:open-book',{detail:{id:'pdf30'}}));await wait(1000)
await click('AI 创建目录');await click('本地分析全书');await click('发送至 AI')
await until(()=>document.querySelectorAll('.tocRow4').length===4,'generated')
await click('保存为自建目录');await until(()=>el('.qj-outline-label'),'node');document.querySelectorAll('.qj-outline-label')[2].click();await wait(1000)
return [el('.qj-pdf-footnote').innerText,el('.qj-side').innerText.slice(0,150)]
})()