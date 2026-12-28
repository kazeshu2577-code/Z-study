(async()=>{
const wait=(n=300)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s)
el('[data-nav=books]').click();await wait(500)
window.dispatchEvent(new CustomEvent('qj:open-book',{detail:{id:'pdf30'}}));await wait(1700)
el('button[title^="框选识别"]').click();await wait()
const layer=el('.qj-pdf-area-layer'),box=layer.getBoundingClientRect()
function mouse(el,t,x,y){el.dispatchEvent(new MouseEvent(t,{bubbles:true,button:0,clientX:box.left+x*box.width,clientY:box.top+y*box.height}))}
mouse(layer,'mousedown',.04,.065);mouse(window,'mousemove',.92,.103);mouse(window,'mouseup',.92,.103);await wait()
el('.qj-area-pop button').click()
for(let i=0;i<45&&!document.body.innerText.includes('选区精读');i++)await wait()
return [document.body.innerText.includes('选区精读'),[...document.querySelectorAll('textarea')].map(e=>e.value.slice(0,50))]
})()