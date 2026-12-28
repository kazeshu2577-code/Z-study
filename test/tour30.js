(async()=>{
 const wait=(n=350)=>new Promise(r=>setTimeout(r,n))
 window.dispatchEvent(new Event('qj:open-onboarding'));await wait()
 let steps=[]
 for(let i=0;i<4;i++){
 const q=document.querySelector('.quest30')
 steps.push(q.querySelector('h2').textContent)
 if(!q.querySelector('.spot30'))throw Error('highlight')
 q.querySelector('.primary').click();await wait()
 }
 document.querySelector('.quest30 .primary').click();await wait()
 return [steps,!document.querySelector('.quest30')]
})()