(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.trim() === '设置' || b.innerText.includes('设置'));
  if (nav) nav.click();
  await waitFor(() => document.querySelector('.qj-settings'), 5000); await sleep(800);
  const scanBtn = [...document.querySelectorAll('button')].find(b => b.innerText.includes('扫描 Wallpaper Engine 壁纸'));
  const out = { scanBtn: !!scanBtn };
  if (!scanBtn) return JSON.stringify(out);
  scanBtn.click();
  await waitFor(() => document.querySelector('.qj-wp-modal'), 15000); await sleep(700);
  out.modal = !!document.querySelector('.qj-wp-modal');
  out.subtitle = (document.querySelector('.qj-wp-modal .modal-subtitle, .qj-wp-modal [class*="subtitle"]') || {}).innerText || '';
  const items = [...document.querySelectorAll('.qj-wp-item')];
  out.count = items.length;
  out.names = items.slice(0, 12).map(b => b.querySelector('.qj-wp-name')?.innerText || '');
  out.withThumb = items.filter(b => b.querySelector('img')).length;
  out.kinds = items.slice(0, 12).map(b => (b.querySelector('.qj-wp-meta')?.innerText || '').split(' · ')[0]);
  if (items.length) {
    items[0].click();
    await sleep(1200);
    out.modalClosed = !document.querySelector('.qj-wp-modal');
    out.bgTag = (document.querySelector('.qj-bg-tag') || {}).innerText || '';
    out.material = (document.querySelector('.qj-material-name') || {}).innerText || '';
  }
  return JSON.stringify(out);
})()
