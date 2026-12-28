(async () => {
  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  const waitFor=async(fn,t=20000)=>{const t0=Date.now();while(Date.now()-t0<t){try{const v=fn();if(v)return v;}catch{}await sleep(200);}return null;};
  const ld=await window.qj.loadData();
  const out={ dataDir: ld.dataDir };
  await sleep(1500);
  const skip=[...document.querySelectorAll('button')].find(b=>(b.innerText||'').includes('跳过'));
  if(skip){ skip.click(); await sleep(500); out.skipped=true; }
  [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('设置'))?.click();
  await waitFor(()=>document.querySelector('.qj-settings'), 8000); await sleep(700);
  document.getElementById('qj-sec-runtime')?.scrollIntoView({block:'center'});
  await sleep(1800);
  out.missingText=(document.querySelector('.qj-runtime-missing')?.innerText||'').slice(0,800);
  out.cardCount=document.querySelectorAll('.qj-runtime-comp').length;
  out.cards=[...document.querySelectorAll('.qj-runtime-comp')].map(c=>({name:c.querySelector('.qj-runtime-comp-name')?.innerText||'', detail:(c.querySelector('.qj-runtime-comp-detail')?.innerText||'').slice(0,110), btns:[...c.querySelectorAll('button')].map(b=>b.innerText.trim()).filter(Boolean), links:[...c.querySelectorAll('a')].map(a=>a.innerText.trim())}));
  return JSON.stringify(out);
})()
