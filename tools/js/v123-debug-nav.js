(async () => {
  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  const out={};
  out.navs=[...document.querySelectorAll('.nav-item')].map(b=>(b.innerText||'').trim().slice(0,20));
  out.modals=[...document.querySelectorAll('.modal-backdrop')].length;
  out.onboarding=!!document.querySelector('.guide-dialog');
  out.buttons=[...document.querySelectorAll('button')].map(b=>(b.innerText||'').trim()).filter(Boolean).slice(0,12);
  const nav=[...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('设置'));
  out.navFound=!!nav;
  if(nav) nav.click();
  await sleep(1200);
  out.afterModals=[...document.querySelectorAll('.modal-backdrop')].length;
  out.hasSettings=!!document.querySelector('.qj-settings');
  out.pageText=(document.querySelector('.page')?.innerText||document.body.innerText||'').slice(0,200);
  return JSON.stringify(out);
})()
