(async()=>{
const wait=(n=350)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),btn=t=>all('button').find(b=>b.innerText.trim()===t)
const set=async(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));await wait(190)}
const nav=async k=>{el('[data-nav='+k+']').click();await wait(700)}
const check=(x,msg)=>{if(!x)throw Error(msg+' '+document.body.innerText.slice(-140))}
await nav('notes')
const note=all('.qj-note-item').find(x=>x.innerText.includes('试写一次'))||el('.qj-note-item')
check(note,'test note');note.click();await wait();el('[title="编辑 + 预览"]').click();await wait()
const input=el('.qj-textarea');input.focus()
const old=input.value
await set(input,old+'\n/')
check(el('.insert43'),'slash');el('.insert43 button').click();await wait()
check(el('.qj-md .katex'),'formula')
await set(input,input.value+'\n[[')
check(el('.insert43 button'),'autocomplete');el('.insert43 button').click();await wait()
check(el('.qj-md a[data-note-title]'),'hyperlink')
await set(input,input.value+'\n'+'很长的内容'.repeat(120)+'精准定位43')
await wait(1100)
check((await window.qj.findNotes('精准定位43')).length,'search')
const out=[el('.qj-md a[data-note-title]').innerText,all('.qj-md .katex').length]
await set(input,old);await wait(900)
return out})()