(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const rt = await window.qj.getRuntime();
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('课程表'));
  if (nav) nav.click(); await sleep(800);
  const out = { version: rt.appVersion, resetBtn: [...document.querySelectorAll('button')].some(b => b.innerText.includes('恢复初始状态')), sampleBtn: [...document.querySelectorAll('button')].some(b => b.innerText.includes('载入示例课表')), sub: (document.querySelector('.page-sub') || {}).innerText || '' };
  // 电子书 → 声音设置：确认分区顺序和克隆状态
  const bnav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书')); if (bnav) bnav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000); await sleep(1500);
  document.querySelector('.qj-speech-fab').click();
  await waitFor(() => document.querySelector('.qj-speech-settings-modal'), 4000); await sleep(600);
  out.sections = [...document.querySelectorAll('.qj-sst-h')].map(e => e.innerText.trim());
  out.cloneStatus = (document.querySelector('.qj-sst-clone-status') || {}).innerText || '';
  return JSON.stringify(out);
})()
