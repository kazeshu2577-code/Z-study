(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const out = {};
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'))?.click(); await sleep(500);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-pdf-scroll'), 15000); await sleep(1600);
  const pi = document.querySelector('.qj-pageinput');
  out.startPage = pi ? pi.value : null;
  if (pi) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(pi, '31'); pi.dispatchEvent(new Event('input', { bubbles: true })); pi.dispatchEvent(new Event('blur', { bubbles: true })); }
  await sleep(1200);
  out.afterJump = (document.querySelector('.qj-pageinput') || {}).value;
  const ocrBtn = [...document.querySelectorAll('.qj-rtop button, .qj-pdf-wrap button, button')].find(b => (b.innerText || '').includes('识别文字'));
  out.ocrBtn = !!ocrBtn;
  if (ocrBtn) ocrBtn.click();
  await waitFor(() => document.querySelector('.qj-ocr-text'), 15000);
  await sleep(500);
  out.ocrTextLen = ((document.querySelector('.qj-ocr-text') || {}).value || '').length;
  out.ocrSnippet = ((document.querySelector('.qj-ocr-text') || {}).value || '').slice(0, 120);
  const cancel = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === '取消'); if (cancel) cancel.click(); await sleep(400);

  window.__utts = [];
  try { window.speechSynthesis.speak = (u) => { window.__utts.push((u.text || '').slice(0, 60)); setTimeout(() => { try { u.onend && u.onend(); } catch (e) {} }, 30); }; } catch (e) { out.patchErr = String(e); }
  localStorage.setItem('qj-speech-autonext', '1');
  const speakBtn = [...document.querySelectorAll('button')].find(b => (b.innerText || '').includes('朗读本页'));
  if (speakBtn) speakBtn.click();
  await waitFor(() => window.__utts.length > 0, 10000);
  await sleep(2500);
  out.uttCount = window.__utts.length;
  out.uttSample = window.__utts.slice(0, 3);
  out.pageAfter = (document.querySelector('.qj-pageinput') || {}).value;
  const stop = [...document.querySelectorAll('.qj-speechbar button')].find(b => (b.innerText || '').includes('停止')); if (stop) stop.click();
  return JSON.stringify(out);
})()
