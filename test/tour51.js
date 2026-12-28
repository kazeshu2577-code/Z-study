(async()=>{
 const q=s=>document.querySelector(s),wait=ms=>new Promise(r=>setTimeout(r,ms))
 const click=s=>{const n=q(s);if(!n)throw Error('missing '+s);n.click()}
 const initial=await window.qj.loadData()
 if(!initial.dataDir.includes('test-'))throw Error('test only')
 if(!q('.quest30')){const t=[...document.querySelectorAll('button')].find(x=>/新手|入门/.test(x.innerText));t?.click();await wait(250)}
 const stages=[]
 for(let i=0;i<8;i++){
  const title=q('.quest30 h2')?.innerText
  if(!title||stages.includes(title))throw Error('missing step '+i)
  stages.push(title)
  if(q('.quest30 section').scrollWidth>q('.quest30 section').clientWidth+2)throw Error('overflow '+title)
  click('.quest30 .btn.primary');await wait(220)
  if(!q('.scene51 strong'))throw Error('no learning feedback')
  if(i===3&&!q('.quest30 .katex'))throw Error('missing math')
  if(i===7&&document.querySelectorAll('.quest30 .btn.primary').length!==4)throw Error('grades')
  click('.quest30 .btn.primary');await wait(210)
 }
 await wait(1250)
 const after=await window.qj.loadData()
 if(q('.quest30')||!q('[data-nav=home]')||initial.data.notes.length!==after.data.notes.length||initial.data.flashcards.length!==after.data.flashcards.length)throw Error('tour modified materials')
 return stages
})()