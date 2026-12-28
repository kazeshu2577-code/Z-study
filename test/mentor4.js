(async()=>{
const wait=(n=400)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s),btn=t=>[...document.querySelectorAll('button')].find(b=>b.innerText.trim().includes(t))
const until=async(f,t)=>{for(let i=0;i<80;i++){if(f())return;await wait(180)}throw Error(t+' '+document.body.innerText.slice(-220))}
const click=async t=>{await until(()=>btn(t)&&!btn(t).disabled,t);btn(t).click();await wait()}
const set=async(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));await wait(130)}
const nav=async k=>{el('[data-nav='+k+']').click();await wait(620)}
localStorage.setItem('qj-ai-config',JSON.stringify({baseUrl:'http://127.0.0.1:43891/v1',model:'test-local'}))
localStorage.removeItem('z3.side')
await nav('mentor');await click('更新本地索引');await until(()=>document.body.innerText.includes('已更新'),'index')
await set(el('.desk4 textarea'),'chapter 50');await click('先查资料');await until(()=>el('.note30 button'),'retrieve')
await click('发送给 AI');await until(()=>el('.exchange4'),'respond')
return el('.exchange4').innerText.slice(0,180)
})()