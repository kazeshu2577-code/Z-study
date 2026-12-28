(async()=>{
const wait=(n=350)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),btn=t=>all('button').find(b=>b.innerText.trim()===t)
const set=async(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));await wait(190)}
const nav=async k=>{el('[data-nav='+k+']').click();await wait(700)}
const check=(x,msg)=>{if(!x)throw Error(msg+' '+document.body.innerText.slice(-140))}
localStorage.setItem('qj-ai-config',JSON.stringify({baseUrl:'http://127.0.0.1:43943/v1',model:'local'}))
await nav('mentor')
await set(el('.qj-ai-input'),'第一次')
el('.qj-ai-send').click();await wait(450)
check(el('.qj-ai-answer')?.textContent.includes('实时输出'),'delta')
btn('停止生成').click();await wait(500)
check(el('.qj-ai-error').textContent.includes('停止'),'stop')
for(const q of ['第二次','第三次','第四次']){
 await set(el('.qj-ai-input'),q);el('.qj-ai-send').click();await wait(650)
 check(el('.qj-ai-answer')?.textContent.includes('回答完成'),'reply')
 const follow=all('label').find(l=>l.innerText.includes('附上本次'))?.querySelector('input')
 if(follow&&!follow.checked)follow.click();await wait(220)
}
return [el('.conversation43 summary').textContent,el('.qj-ai-answer').textContent.includes('共6条')]
})()