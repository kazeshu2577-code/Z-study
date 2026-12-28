(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 22000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click();
  await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'bk_test_md' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  const body = await waitFor(() => document.querySelector('.qj-md-body'), 8000);
  await sleep(900);
  const out = { mdBody: !!body };
  out.speakBtn = !!document.querySelector('.qj-rtop button[title^="朗读当前页"]');
  out.transBtn = !!document.querySelector('.qj-rtop button[title^="翻译当前页"]');
  const transBtn = document.querySelector('.qj-rtop button[title^="翻译当前页"]');
  if (transBtn) transBtn.click();
  const r1 = await waitFor(() => { const el = document.querySelector('.qj-tr-result'); return el && el.innerText.trim() ? el : null; }, 25000);
  out.pageSub = (document.querySelector('.qj-tr-sub') || {}).innerText || '';
  out.source = ((document.querySelector('.qj-tr-source') || {}).innerText || '').slice(0, 160);
  out.result = r1 ? r1.innerText.slice(0, 160) : null;
  const closeBtn = document.querySelector('.qj-tr-head .icon-btn'); if (closeBtn) closeBtn.click();
  await sleep(300);
  // 选中文字
  if (body) {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    let node = null, candidate = null;
    while ((node = walker.nextNode())) { if ((node.nodeValue || '').trim().length >= 8) { candidate = node; break; } }
    if (candidate) {
      const range = document.createRange();
      range.setStart(candidate, 0); range.setEnd(candidate, Math.min(12, candidate.nodeValue.length));
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await sleep(350);
      const pop = document.querySelector('.qj-selpop');
      out.selPop = !!pop;
      out.selTools = pop ? [...pop.querySelectorAll('.qj-selpop-tool')].map(b => b.innerText.replace(/\s+/g, ' ')) : [];
    }
  }
  return JSON.stringify(out);
})()
