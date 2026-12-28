(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_2778a3537b58' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await waitFor(() => document.querySelector('.qj-pdf-scroll'), 15000);
  await sleep(1800);
  const out = { page: (document.querySelector('.qj-pageinput') || {}).value, spans: document.querySelectorAll('.qj-pdf-textlayer span').length };
  const btn = [...document.querySelectorAll('.qj-rtop button')].find(b => (b.title || '').includes('翻译当前页') || b.innerText.includes('翻译本页'));
  out.btn = !!btn;
  if (btn) btn.click();
  await waitFor(() => document.querySelector('.qj-tr-panel'), 8000);
  const r1 = await waitFor(() => { const el = document.querySelector('.qj-tr-result'); return el && el.innerText.trim() ? el : null; }, 40000);
  out.source = ((document.querySelector('.qj-tr-source') || {}).innerText || '');
  out.result = r1 ? r1.innerText.slice(0, 1200) : null;
  out.error = (document.querySelector('.qj-tr-error') || {}).innerText || null;
  return JSON.stringify(out);
})()
