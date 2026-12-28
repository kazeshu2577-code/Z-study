(async()=>{
const wait=(n=350)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),btn=t=>all('button').find(b=>b.innerText.trim()===t)
const set=async(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));await wait(190)}
const nav=async k=>{el('[data-nav='+k+']').click();await wait(700)}
const check=(x,msg)=>{if(!x)throw Error(msg+' '+document.body.innerText.slice(-140))}
await nav('notes')
el('.qj-note-item')?.click();await wait(420)
el('[title="编辑 + 预览"]')?.click();await wait()
const area=el('.qj-textarea')
area.focus();area.setSelectionRange(area.value.length,area.value.length)
const canvas=document.createElement('canvas');canvas.width=25;canvas.height=25
canvas.getContext('2d').fillRect(0,0,15,15)
const image=await new Promise(r=>canvas.toBlob(r))
const clip=new DataTransfer();clip.items.add(new File([image],'case43.png',{type:'image/png'}))
area.dispatchEvent(new ClipboardEvent('paste',{clipboardData:clip,cancelable:true,bubbles:true}))
await wait(1600)
const source=el('.qj-md img[alt="case43.png"]')||el('.qj-md img')
check(source?.naturalWidth===25,'inline preview')
const record=(await window.qj.loadData()).data
check(Object.values(record.assets).some(x=>source.src.endsWith(x.fileName)),'registered')
check(record.notes.some(x=>x.content.includes(source.src)),'body')
return 'registered and rendered'})()