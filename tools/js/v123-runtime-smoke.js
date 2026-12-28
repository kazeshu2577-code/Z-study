(async () => {
  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  const waitFor=async(fn,t=20000)=>{const t0=Date.now();while(Date.now()-t0<t){try{const v=fn();if(v)return v;}catch{}await sleep(200);}return null;};
  [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('设置'))?.click();
  await waitFor(()=>document.querySelector('.qj-settings'), 8000); await sleep(700);
  const sec=document.getElementById('qj-sec-runtime'); sec?.scrollIntoView({block:'center'});
  await sleep(1200);
  const cards=[...document.querySelectorAll('.qj-runtime-comp')].map(c=>({text:(c.innerText||'').split('\n').slice(0,4).join(' | ').slice(0,220),btns:[...c.querySelectorAll('button')].map(b=>b.innerText.trim()).filter(Boolean),links:[...c.querySelectorAll('a')].map(a=>a.getAttribute('href'))}));
  return JSON.stringify({ cards, okText: document.querySelector('.qj-runtime-ok')?.innerText||'', missingText: document.querySelector('.qj-runtime-missing')?.innerText||'' });
})()
