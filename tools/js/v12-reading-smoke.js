(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const out = {};
  try { const s = await window.qj.voiceCloneStatus(); out.workerBefore = s.workerReady; const t = Date.now(); const w = await window.qj.voiceCloneWarm(); out.warm = { ok: w.ok, ms: Date.now() - t }; out.workerAfter = (await window.qj.voiceCloneStatus()).workerReady; } catch (e) { out.warmErr = String(e); }

  localStorage.setItem('qj-speech-engine', 'system');
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'))?.click(); await sleep(500);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-pdf-scroll'), 15000); await sleep(1600);
  out.startPage = document.querySelector('.qj-pageinput')?.value;
  const pi = document.querySelector('.qj-pageinput');
  if (pi) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(pi, '57'); pi.dispatchEvent(new Event('input', { bubbles: true })); await sleep(200); pi.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
  await sleep(1500);
  out.afterJump = document.querySelector('.qj-pageinput')?.value;
  out.canvasAria = document.querySelector('.qj-pdf-canvas')?.getAttribute('aria-label');

  window.__speakCount = 0; window.__cancelCount = 0;
  window.speechSynthesis.speak = (u) => { window.__speakCount++; };
  const oc = window.speechSynthesis.cancel.bind(window.speechSynthesis);
  window.speechSynthesis.cancel = (...a) => { window.__cancelCount++; try { oc(...a); } catch (e) {} };

  const speakBtn = [...document.querySelectorAll('button')].find(b => (b.innerText || '').includes('朗读本页'));
  if (speakBtn) speakBtn.click();
  await waitFor(() => window.__speakCount > 0, 10000);
  out.speakCountBeforeExit = window.__speakCount;
  const cancelBefore = window.__cancelCount;
  document.querySelector('.qj-rtop-back')?.click();
  await sleep(1000);
  out.readerGone = !document.querySelector('.qj-pdf-scroll');
  out.cancelDelta = window.__cancelCount - cancelBefore;
  out.speakCountAfterExit = window.__speakCount;
  localStorage.setItem('qj-speech-engine', 'clone');
  return JSON.stringify(out);
})()
