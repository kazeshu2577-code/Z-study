(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click();
  await sleep(600);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'bk_test_en' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await sleep(900);
  const body = document.querySelector('.qj-txt-body');
  let node = null;
  if (body) {
    const walker = document.createTreeWalker(body, 4);
    let n;
    while ((n = walker.nextNode())) { if ((n.nodeValue || '').trim().length >= 30) { node = n; break; } }
  }
  if (node) {
    const range = document.createRange();
    range.setStart(node, 0); range.setEnd(node, Math.min(60, node.nodeValue.length));
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await sleep(400);
  }
  const pop = document.querySelector('.qj-selpop');
  return JSON.stringify({ selPop: !!pop, tools: pop ? [...pop.querySelectorAll('.qj-selpop-tool')].map(b => b.innerText.replace(/\s+/g, ' ')) : [], popText: pop ? pop.innerText.replace(/\s+/g, ' ') : '' });
})()
