(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await waitFor(() => document.querySelector('.qj-pdf-scroll'), 15000);
  await sleep(1200);
  const input = document.querySelector('.qj-pageinput');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, '56'); input.dispatchEvent(new Event('input', { bubbles: true })); await sleep(120);
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(2400);
  const out = {};
  const toastBtn = document.querySelector('.qj-rtop button[title^="框选识别"]'); toastBtn.click(); await sleep(350);
  const layer = await waitFor(() => document.querySelector('.qj-pdf-area-layer'), 3000);
  const page = document.querySelector('.qj-pdf-page'); const r = page.getBoundingClientRect();
  // 只框 "B, the action is said to be faithful." 这半行
  const x1 = r.left + r.width * 0.10, y1 = r.top + r.height * 0.430, x2 = r.left + r.width * 0.52, y2 = r.top + r.height * 0.457;
  layer.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: x1, clientY: y1 })); await sleep(80);
  window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x2, clientY: y2 })); await sleep(120);
  window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: x2, clientY: y2 })); await sleep(400);
  const pop = document.querySelector('.qj-area-pop');
  if (pop) [...pop.querySelectorAll('.qj-selpop-tool')].find(b => b.innerText.includes('翻译')).click();
  await waitFor(() => document.querySelector('.qj-tr-panel'), 8000);
  const r1 = await waitFor(() => { const el = document.querySelector('.qj-tr-result'); return el && el.innerText.trim() ? el : null; }, 30000);
  out.source = ((document.querySelector('.qj-tr-source') || {}).innerText || '');
  out.hasFaithful = out.source.includes('faithful');
  out.result = r1 ? r1.innerText.slice(0, 200) : null;
  out.error = (document.querySelector('.qj-tr-error') || {}).innerText || null;
  return JSON.stringify(out);
})()

