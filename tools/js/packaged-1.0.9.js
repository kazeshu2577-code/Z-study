(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const rt = await window.qj.getRuntime();
  const st = await window.qj.voiceCloneStatus();
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000); await sleep(1500);
  document.querySelector('.qj-speech-fab').click();
  await waitFor(() => document.querySelector('.qj-speech-settings-modal'), 4000); await sleep(700);
  const sections = [...document.querySelectorAll('.qj-sst-h')].map(e => e.innerText.trim());
  const cloneText = (document.querySelector('.qj-sst-clone-status') || {}).innerText || '';
  const t0 = Date.now();
  const r = await window.qj.voiceCloneSpeak({ text: '这是打包版声纹克隆的测试。', refText: st.refText || '' });
  return JSON.stringify({ version: rt.appVersion, available: st.available, refReady: st.refReady, refName: st.refName, sections, cloneText, clone: { ok: r.ok, error: r.error || null, durationSec: r.durationSec || null, audioLen: r.audioBase64 ? r.audioBase64.length : 0 }, elapsedMs: Date.now() - t0 });
})()
