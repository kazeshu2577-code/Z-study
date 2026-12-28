(async()=>{
const wait=(n=350)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),btn=t=>all('button').find(b=>b.innerText.trim()===t)
const set=async(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));await wait(190)}
const nav=async k=>{el('[data-nav='+k+']').click();await wait(700)}
const check=(x,msg)=>{if(!x)throw Error(msg+' '+document.body.innerText.slice(-140))}
await nav('review')
window.dispatchEvent(new CustomEvent('study:draft',{detail:{prompt:'{{c1::集合}}与{{c2::元素}} '+Date.now(),answer:'分组'}}))
await wait(650);check(btn('加入 2 张填空卡'),'cloze');btn('加入 2 张填空卡').click();await wait(600)
const before=el('.z-study .z-md').innerText
el('.z-study .btn.primary').click();await wait()
const rate=all('.z-study .btn').find(x=>x.innerText.includes('记住'))
check(rate,'rating');rate.click();await wait()
check(btn('撤销评分'),'undo')
document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));await wait(600)
check(!btn('撤销评分')&&before===el('.z-study .z-md').innerText,'restore')
return true})()