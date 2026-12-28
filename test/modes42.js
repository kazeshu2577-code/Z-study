(async()=>{
const wait=()=>new Promise(r=>setTimeout(r,550)),el=s=>document.querySelector(s)
const nav=async k=>{el('[data-nav='+k+']').click();await wait()}
const mode=async i=>{document.querySelectorAll('.sidebar .modeTabs button')[i].click();await wait()}
const click=async label=>{[...document.querySelectorAll('button')].find(b=>b.innerText.trim()===label).click();await wait()}
const labels=()=>[...document.querySelectorAll('[data-nav]')].map(b=>b.dataset.nav)
const stats=[document.documentElement.dataset.interface,labels()]
await mode(0)
await nav('notes')
stats.push(!el('.sub42'))
await mode(1)
await click('知识图谱');await click('笔记链接')
stats.push(document.body.innerText.includes('双向')||document.body.innerText.includes('建立链接'))
await nav('subjects');await click('课程表');await click('任务提醒')
await nav('papers');await click('错题本')
await nav('settings')
stats.push(!!el('#qj-sec-runtime'),document.body.innerText.includes('本地插件'))
await nav('mentor');await click('导师模式 · 资料检索与费曼练习')
stats.push(!!el('.qj-ai-modal .desk4'))
return stats
})()