(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const rt = await window.qj.getRuntime();
  const c = document.createElement('canvas'); c.width = 1300; c.height = 200;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = '#000'; ctx.font = '46px Arial';
  ctx.fillText('The action is said to be faithful. A faithful action is injective.', 30, 110);
  const ocr = await window.qj.ocrImage(c.toDataURL('image/png'));
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('笔记')); if (nav) nav.click();
  await sleep(700);
  const mathBtn = await waitFor(() => document.querySelector('.qj-tool[title^="数学符号库"]'), 4000);
  let modal = false;
  if (mathBtn) { mathBtn.click(); modal = !!(await waitFor(() => document.querySelector('.qj-math-modal'), 3000)); }
  return JSON.stringify({
    version: rt.appVersion,
    ocr: { ok: ocr.ok, lang: ocr.lang, hasFaithful: (ocr.text || '').includes('faithful'), text: (ocr.text || '').slice(0, 120), error: ocr.error || null },
    mathBtn: !!mathBtn, mathModal: modal,
    onboardingOpen: !!document.querySelector('.guide-dialog'),
  });
})()
