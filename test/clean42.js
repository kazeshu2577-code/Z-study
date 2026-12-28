(async()=>{
const wait=()=>new Promise(r=>setTimeout(r,450))
document.querySelector('.quest30 button')?.click();await wait()
return [window.qj.professionalDefault,document.documentElement.dataset.interface,[...document.querySelectorAll('[data-nav]')].map(b=>b.dataset.nav),document.querySelector('.content').scrollWidth-document.querySelector('.content').clientWidth]
})()