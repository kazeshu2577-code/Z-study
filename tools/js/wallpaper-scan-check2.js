(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('设置'))?.click();
  await waitFor(() => document.querySelector('.qj-settings'), 5000); await sleep(800);
  [...document.querySelectorAll('button')].find(b => b.innerText.includes('扫描 Wallpaper Engine 壁纸'))?.click();
  await waitFor(() => document.querySelector('.qj-wp-modal'), 20000); await sleep(800);
  const items = [...document.querySelectorAll('.qj-wp-item')].map(b => (b.innerText || '').replace(/\n/g, ' | '));
  const low = [...document.querySelectorAll('.qj-wp-low')].length;
  const out = { count: items.length, low, items };
  return JSON.stringify(out);
})()
