(async()=>{
const wait=(n=420)=>new Promise(r=>setTimeout(r,n)),el=s=>document.querySelector(s)
el('[data-nav=notes]').click();await wait(750)
const note=[...document.querySelectorAll('.qj-note-item')].find(x=>x.innerText.includes('请解释 α'))
if(!note)return document.body.innerText.slice(0,240)
note.click();await wait()
el('[title="仅预览"]')?.click();await wait()
return {math:document.querySelectorAll('.qj-md .katex').length,errors:document.querySelectorAll('.katex-error').length}
})()