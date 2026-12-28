(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 22000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click();
  await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'bk_test_en' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await sleep(1000);
  const out = {};
  const transBtn = document.querySelector('.qj-rtop button[title^="翻译当前页"]');
  if (transBtn) transBtn.click();
  const r1 = await waitFor(() => { const el = document.querySelector('.qj-tr-result'); return el && el.innerText.trim() ? el : null; }, 25000);
  out.firstResult = r1 ? r1.innerText.slice(0, 160) : null;
  out.source = (document.querySelector('.qj-tr-source') || {}).innerText || '';
  out.sub = (document.querySelector('.qj-tr-sub') || {}).innerText || '';
  out.langInitial = (document.querySelector('.qj-tr-lang') || {}).value || '';
  const sel = document.querySelector('.qj-tr-lang');
  if (sel) {
    sel.value = 'ja';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    out.langChanged = sel.value;
    await sleep(400);
    const r2 = await waitFor(() => { const el = document.querySelector('.qj-tr-result'); return el && el.innerText.trim() && !el.innerText.includes('Reading Foreign') ? el : null; }, 25000);
    out.jaResult = r2 ? r2.innerText.slice(0, 160) : null;
  }
  // 朗读译文按钮
  const speakTr = [...document.querySelectorAll('.qj-tr-mini')].find(b => b.innerText.includes('朗读译文'));
  if (speakTr) { speakTr.click(); await sleep(700); out.speakBar = !!document.querySelector('.qj-speechbar'); out.speechSpeaking = !!speechSynthesis.speaking; }
  return JSON.stringify(out);
})()
