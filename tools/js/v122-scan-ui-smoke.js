(async () => {
  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  const waitFor=async(fn,t=30000)=>{const t0=Date.now();while(Date.now()-t0<t){try{const v=fn();if(v)return v;}catch{}await sleep(200);}return null;};
  [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('设置'))?.click();
  await waitFor(()=>document.querySelector('.qj-settings'), 8000); await sleep(600);
  [...document.querySelectorAll('button')].find(b=>(b.innerText||'').includes('扫描 Wallpaper Engine 壁纸'))?.click();
  await waitFor(()=>document.querySelector('.qj-wp-modal'), 30000); await sleep(500);
  const mod=document.querySelector('.qj-wp-modal');
  return JSON.stringify({ modal: !!mod, subtitle: mod?.querySelector('.modal-subtitle')?.innerText || mod?.innerText.split('\n').slice(0,6).join(' | '), items: mod?.querySelectorAll('.qj-wp-item').length || 0, dirs: mod?.querySelector('.qj-wp-dirs')?.innerText || '', hint: (mod?.querySelector('.qj-wp-hint')?.innerText||'').slice(0,90) });
})()
