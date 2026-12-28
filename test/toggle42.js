(async()=>{const d=document,wait=()=>new Promise(r=>setTimeout(r,350)),m=()=>d.documentElement.dataset.interface;const before=m()
d.querySelector('.sidebar .modeTabs button').click();await wait()
const after=m()
d.querySelector('[data-nav=settings]').click();await wait()
return [before,after,!!d.querySelector('#qj-sec-runtime'),d.querySelectorAll('.modeTabs').length]
})()