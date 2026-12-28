(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click();
  await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'bk_test_scan' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await sleep(1800);
  const out = {};
  out.textSpans = document.querySelectorAll('.qj-pdf-textlayer span').length;
  out.canvas = !!document.querySelector('.qj-pdf-canvas');
  const transBtn = document.querySelector('.qj-rtop button[title^="翻译当前页"]');
  out.transBtn = !!transBtn;
  if (transBtn) transBtn.click();
  await waitFor(() => document.querySelector('.qj-tr-panel'), 5000);
  const startedPanel = Date.now();
  const r1 = await waitFor(() => { const el = document.querySelector('.qj-tr-result'); return el && el.innerText.trim() ? el : null; }, 35000);
  out.ocrWaitMs = Date.now() - startedPanel;
  out.source = ((document.querySelector('.qj-tr-source') || {}).innerText || '').slice(0, 300);
  out.result = r1 ? r1.innerText.slice(0, 200) : null;
  out.error = (document.querySelector('.qj-tr-error') || {}).innerText || null;
  out.sub = (document.querySelector('.qj-tr-sub') || {}).innerText || '';
  return JSON.stringify(out);
})()
