(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click();
  await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'bk_test_scan' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await sleep(1500);
  const areaBtn = document.querySelector('.qj-rtop button[title^="框选识别"]');
  if (areaBtn) areaBtn.click();
  await sleep(400);
  const layer = await waitFor(() => document.querySelector('.qj-pdf-area-layer'), 3000);
  const page = document.querySelector('.qj-pdf-page');
  if (layer && page) {
    const r = page.getBoundingClientRect();
    const x1 = r.left + r.width * 0.10, y1 = r.top + r.height * 0.05;
    const x2 = r.left + r.width * 0.88, y2 = r.top + r.height * 0.22;
    layer.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: x1, clientY: y1 }));
    await sleep(80);
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x2, clientY: y2 }));
    await sleep(120);
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: x2, clientY: y2 }));
    await sleep(400);
  }
  const pop = document.querySelector('.qj-area-pop');
  return JSON.stringify({ pop: !!pop, text: pop ? pop.innerText.replace(/\s+/g, ' ') : '', box: !!document.querySelector('.qj-pdf-area-box.selected') });
})()
