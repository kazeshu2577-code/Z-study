(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const t0 = Date.now();
  window.__plays = [];
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { try { window.__plays.push({ srcLen: this.src.length, t: Date.now() - t0 }); } catch {} return origPlay.apply(this, arguments); };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000); await sleep(1500);
  document.querySelector('.qj-speech-fab').click();
  await waitFor(() => document.querySelector('.qj-speech-settings-modal'), 4000); await sleep(700);
  const out = {};
  out.sections = [...document.querySelectorAll('.qj-sst-h')].map(e => e.innerText.trim());
  out.cloneStatus = (document.querySelector('.qj-sst-clone-status') || {}).innerText || '';
  out.refTextValue = (document.querySelector('.qj-sst-input') || {}).value || '';
  out.refName = (document.querySelector('.qj-sst-clone-refname') || {}).innerText || '';
  out.enableBtnDisabled = (() => { const b = [...document.querySelectorAll('.qj-sst-analysis-actions .btn')].find(x => x.innerText.includes('启用声纹克隆')); return b ? b.disabled : null; })();
  const enable = [...document.querySelectorAll('.qj-sst-analysis-actions .btn')].find(x => x.innerText.includes('启用声纹克隆'));
  if (enable) enable.click();
  const play = await waitFor(() => window.__plays.length > 0 ? window.__plays[0] : null, 120000);
  out.play = play;
  await sleep(800);
  out.engineLS = localStorage.getItem('qj-speech-engine');
  out.speechBar = (document.querySelector('.qj-speechbar-label') || {}).innerText || '';
  // 停止
  [...document.querySelectorAll('.qj-sst-preview')].find(b => b.innerText.includes('停止'))?.click();
  await sleep(500);
  out.barAfterStop = !!document.querySelector('.qj-speechbar');
  // 切回系统语音按钮
  const back = [...document.querySelectorAll('.qj-sst-engine-on .btn')].find(b => b.innerText.includes('切回系统语音'));
  out.hasBackBtn = !!back;
  if (back) back.click();
  await sleep(400);
  out.engineAfterBack = localStorage.getItem('qj-speech-engine');
  return JSON.stringify(out);
})()
