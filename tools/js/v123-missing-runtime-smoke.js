(async () => {
  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  const out={};
  out.navFound=!![...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('设置'));
  [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('设置'))?.click();
  await sleep(1000);
  out.hasSettings=!!document.querySelector('.qj-settings');
  document.getElementById('qj-sec-runtime')?.scrollIntoView({block:'center'});
  await sleep(2000);
  out.missingText=(document.querySelector('.qj-runtime-missing')?.innerText||'').slice(0,900);
  out.cardCount=document.querySelectorAll('.qj-runtime-comp').length;
  out.cards=[...document.querySelectorAll('.qj-runtime-comp')].map(c=>({name:c.querySelector('.qj-runtime-comp-name')?.innerText||'', detail:(c.querySelector('.qj-runtime-comp-detail')?.innerText||'').slice(0,130), btns:[...c.querySelectorAll('button')].map(b=>b.innerText.trim()).filter(Boolean), links:[...c.querySelectorAll('a')].map(a=>a.innerText.trim())}));
  return JSON.stringify(out);
})()
