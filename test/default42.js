(async()=>{
const get=s=>document.querySelector(s)
const out=()=>[window.qj.professionalDefault,document.documentElement.dataset.interface,localStorage.getItem('zstudy.interface'),!!get('.quest30'),get('.sidebar .modeTabs button[aria-pressed=true]')?.innerText]
const before=out()
get('.quest30 button')?.click()
await new Promise(r=>setTimeout(r,300))
return [before,out(),get('.sidebar')?.scrollHeight,get('.sidebar')?.clientHeight]
})()