(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 90000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(250); } return null; };
  const out = {};
  try { const w = await window.qj.scanWallpaperFolder('__default__'); out.count = w.entries.length; out.sceneEntries = w.entries.filter(e => e.kind === 'scene').map(e => e.name.slice(0, 40)); } catch (e) { out.scanErr = String(e); }
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('设置'))?.click();
  await waitFor(() => document.querySelector('.qj-settings'), 5000); await sleep(700);
  [...document.querySelectorAll('button')].find(b => b.innerText.includes('扫描 Wallpaper Engine 壁纸'))?.click();
  await waitFor(() => document.querySelector('.qj-wp-modal'), 20000); await sleep(800);
  const items = [...document.querySelectorAll('.qj-wp-item')];
  out.itemsTotal = items.length;
  const target = items.find(b => (b.innerText || '').includes('Blue Archive') && (b.innerText || '').includes('实时场景'));
  out.targetFound = !!target;
  if (target) target.click();
  const ready = await waitFor(() => document.querySelector('[data-scene-status="ready"]'), 90000);
  out.ready = !!ready;
  out.status = (document.querySelector('[data-scene-status]') || {}).getAttribute?.('data-scene-status') || null;
  out.error = (document.querySelector('[data-scene-status]') || {}).getAttribute?.('data-scene-error') || null;
  out.canvas = (document.querySelector('[data-scene-status] canvas') || {}).tagName || null;
  out.canvasSize = (() => { const c = document.querySelector('[data-scene-status] canvas'); return c ? c.width + 'x' + c.height : null; })();
  out.bgNow = (await window.qj.loadData()).data.settings.background.kind + '/scene=' + (await window.qj.loadData()).data.settings.background.sceneRealtime;
  await sleep(1500);
  out.status2 = (document.querySelector('[data-scene-status]') || {}).getAttribute?.('data-scene-status') || null;
  return JSON.stringify(out);
})()
