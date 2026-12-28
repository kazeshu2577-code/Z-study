(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 22000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click();
  await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'bk_test_pdf' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  const spans = await waitFor(() => { const n = document.querySelectorAll('.qj-pdf-textlayer span').length; return n > 0 ? n : null; }, 15000);
  await sleep(800);
  const out = { textSpans: spans };
  out.speakBtn = !!document.querySelector('.qj-rtop button[title^="朗读当前页"]');
  out.transBtn = !!document.querySelector('.qj-rtop button[title^="翻译当前页"]');
  const transBtn = document.querySelector('.qj-rtop button[title^="翻译当前页"]');
  if (transBtn) transBtn.click();
  const r1 = await waitFor(() => { const el = document.querySelector('.qj-tr-result'); return el && el.innerText.trim() ? el : null; }, 25000);
  out.pageSub = (document.querySelector('.qj-tr-sub') || {}).innerText || '';
  out.source = ((document.querySelector('.qj-tr-source') || {}).innerText || '').slice(0, 200);
  out.result = r1 ? r1.innerText.slice(0, 160) : null;
  out.error = (document.querySelector('.qj-tr-error') || {}).innerText || null;
  const closeBtn = document.querySelector('.qj-tr-head .icon-btn'); if (closeBtn) closeBtn.click();
  await sleep(300);
  // 选中 PDF 文本层文字
  const span = document.querySelector('.qj-pdf-textlayer span');
  const node = span ? (Array.from(span.childNodes).find(n => n.nodeType === 3 && (n.nodeValue || '').trim().length >= 4) || span.firstChild) : null;
  if (span && node && node.nodeType === 3 && (node.nodeValue || '').trim().length >= 4) {
    const range = document.createRange();
    range.setStart(node, 0); range.setEnd(node, Math.min(12, node.nodeValue.length));
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    const scroll = document.querySelector('.qj-pdf-scroll');
    scroll.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await sleep(400);
    const pop = document.querySelector('.qj-selpop');
    out.selPop = !!pop;
    out.selTools = pop ? [...pop.querySelectorAll('.qj-selpop-tool')].map(b => b.innerText.replace(/\s+/g, ' ')) : [];
  }
  return JSON.stringify(out);
})()
