(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 45000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(300); } return null; };
  const out = {};
  out.workerAtStart = (await window.qj.voiceCloneStatus()).workerReady;
  const sc = document.querySelector('[data-scene-status]');
  out.scene = { status: sc?.getAttribute('data-scene-status'), paused: sc?.getAttribute('data-scene-paused'), canvas: (() => { const c=sc?.querySelector('canvas'); return c? c.width+'x'+c.height : null; })() };
  const t0 = Date.now();
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'))?.click();
  await sleep(800);
  out.workerRightAfterBooks = (await window.qj.voiceCloneStatus()).workerReady;
  const ok = await waitFor(async () => (await window.qj.voiceCloneStatus()).workerReady, 45000);
  out.workerReadyAfterMs = ok ? Date.now() - t0 : null;
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-pdf-scroll'), 15000); await sleep(1500);
  out.scenePausedInReader = document.querySelector('[data-scene-status]')?.getAttribute('data-scene-paused');
  document.querySelector('.qj-rtop-back')?.click(); await sleep(500);
  out.scenePausedAfterBack = document.querySelector('[data-scene-status]')?.getAttribute('data-scene-paused');
  const t1 = Date.now(); const st = await window.qj.runtimeStats(); out.statsMs = Date.now() - t1; out.items7 = st.items.length; out.cleanable = st.cleanable;
  return JSON.stringify(out);
})()
