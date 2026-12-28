(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 22000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click();
  await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'bk_test_epub' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  const frame = await waitFor(() => document.querySelector('.qj-epub-host iframe'), 15000);
  await sleep(1400);
  const out = { frame: !!frame };
  out.speakBtn = !!document.querySelector('.qj-rtop button[title^="朗读当前页"]');
  out.transBtn = !!document.querySelector('.qj-rtop button[title^="翻译当前页"]');
  let doc = null, win = null;
  try { win = frame.contentWindow; doc = frame.contentDocument; out.frameTextLen = ((doc.body && doc.body.innerText) || '').length; } catch (e) { out.frameErr = String(e && e.message); }
  const transBtn = document.querySelector('.qj-rtop button[title^="翻译当前页"]');
  if (transBtn) transBtn.click();
  const r1 = await waitFor(() => { const el = document.querySelector('.qj-tr-result'); return el && el.innerText.trim() ? el : null; }, 25000);
  out.pageSub = (document.querySelector('.qj-tr-sub') || {}).innerText || '';
  out.source = ((document.querySelector('.qj-tr-source') || {}).innerText || '').slice(0, 200);
  out.result = r1 ? r1.innerText.slice(0, 160) : null;
  out.error = (document.querySelector('.qj-tr-error') || {}).innerText || null;
  const closeBtn = document.querySelector('.qj-tr-head .icon-btn'); if (closeBtn) closeBtn.click();
  await sleep(300);
  // 选中文字（在 iframe 内）
  if (doc && win) {
    try {
      const walker = doc.createTreeWalker(doc.body, 4);
      let node = null, cand = null;
      while ((node = walker.nextNode())) { if ((node.nodeValue || '').trim().length >= 8) { cand = node; break; } }
      if (cand) {
        const range = doc.createRange();
        range.setStart(cand, 0); range.setEnd(cand, Math.min(12, cand.nodeValue.length));
        const sel = win.getSelection(); sel.removeAllRanges(); sel.addRange(range);
        cand.parentElement.dispatchEvent(new win.MouseEvent('mouseup', { bubbles: true }));
        doc.dispatchEvent(new win.Event('selectionchange', { bubbles: true }));
        await sleep(650);
        const pop = document.querySelector('.qj-selpop');
        out.selPop = !!pop;
        out.selTools = pop ? [...pop.querySelectorAll('.qj-selpop-tool')].map(b => b.innerText.replace(/\s+/g, ' ')) : [];
      }
    } catch (e) { out.selErr = String(e && e.message); }
  }
  return JSON.stringify(out);
})()
