(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click();
  await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'bk_test_txt' } }));
  const reader = await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await sleep(900);
  const btnTitles = [...document.querySelectorAll('.qj-rtop button')].map(b => b.title || b.getAttribute('aria-label') || '').filter(Boolean);
  const speakBtn = document.querySelector('.qj-rtop button[title^="朗读当前页"]');
  const transBtn = document.querySelector('.qj-rtop button[title^="翻译当前页"]');
  const out = { reader: !!reader, speakBtn: !!speakBtn, transBtn: !!transBtn, btnTitles: btnTitles.slice(0, 14) };
  // ---- 整页翻译 ----
  if (transBtn) transBtn.click();
  const panel = await waitFor(() => document.querySelector('.qj-tr-panel'), 4000);
  out.panelOpen = !!panel;
  const result = await waitFor(() => document.querySelector('.qj-tr-result'), 20000);
  out.pageTranslate = result ? { text: (result.innerText || '').slice(0, 200) } : null;
  out.panelSource = (document.querySelector('.qj-tr-source') || {}).innerText || '';
  out.panelLabel = (document.querySelector('.qj-tr-sub') || {}).innerText || '';
  // 关闭翻译面板
  const closeBtn = document.querySelector('.qj-tr-head .icon-btn');
  if (closeBtn) closeBtn.click();
  await sleep(300);
  out.panelClosed = !document.querySelector('.qj-tr-panel');
  // ---- 选中文字浮条 ----
  const body = document.querySelector('.qj-txt-body') || document.querySelector('.qj-md-body');
  let txt = body ? body.firstChild : null;
  if (txt && txt.nodeType !== 3) txt = body.querySelector('p')?.firstChild || txt;
  if (body && txt) {
    const range = document.createRange();
    range.setStart(txt, 0); range.setEnd(txt, Math.min(18, (txt.nodeValue || '').length));
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await sleep(350);
    const pop = document.querySelector('.qj-selpop');
    out.selPop = !!pop;
    out.selTools = pop ? [...pop.querySelectorAll('.qj-selpop-tool')].map(b => b.innerText.replace(/\s+/g, ' ')) : [];
    if (pop) {
      const tools = [...pop.querySelectorAll('.qj-selpop-tool')];
      const speakTool = tools.find(b => b.innerText.includes('朗读'));
      const trTool = tools.find(b => b.innerText.includes('翻译'));
      // 选中文字翻译
      if (trTool) trTool.click();
      await waitFor(() => document.querySelector('.qj-tr-panel'), 3000);
      const r2 = await waitFor(() => document.querySelector('.qj-tr-result'), 20000);
      out.selTranslate = r2 ? { text: (r2.innerText || '').slice(0, 120), sub: (document.querySelector('.qj-tr-sub') || {}).innerText } : null;
      const c2 = document.querySelector('.qj-tr-head .icon-btn'); if (c2) c2.click();
      await sleep(250);
      // 重新选中并朗读
      const range2 = document.createRange();
      range2.setStart(txt, 0); range2.setEnd(txt, Math.min(18, (txt.nodeValue || '').length));
      const sel2 = window.getSelection(); sel2.removeAllRanges(); sel2.addRange(range2);
      body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await sleep(350);
      const pop2 = document.querySelector('.qj-selpop');
      const st = pop2 ? [...pop2.querySelectorAll('.qj-selpop-tool')].find(b => b.innerText.includes('朗读')) : null;
      if (st) st.click();
      await sleep(700);
      out.speechBar = !!document.querySelector('.qj-speechbar');
      out.speechLabel = (document.querySelector('.qj-speechbar-label') || {}).innerText || '';
      out.speechState = { speaking: !!speechSynthesis.speaking, pending: !!speechSynthesis.pending, paused: !!speechSynthesis.paused };
      const stopBtn = [...document.querySelectorAll('.qj-speechbar .btn')].find(b => b.innerText.includes('停止'));
      if (stopBtn) stopBtn.click();
      await sleep(500);
      out.speechStopped = { barGone: !document.querySelector('.qj-speechbar'), speaking: !!speechSynthesis.speaking };
    }
  } else {
    out.selPop = false;
  }
  return JSON.stringify(out);
})()
