(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await sleep(1500);
  const out = {};
  // 进入设置对话框，检查上次设置是否持久化（tone 1.00/.94/.85, Huihui）
  document.querySelector('.qj-speech-fab').click();
  await waitFor(() => document.querySelector('.qj-speech-settings-modal'), 4000); await sleep(300);
  out.persisted = { tone: JSON.parse(localStorage.getItem('qj-speech-tone') || 'null'), voice: (document.querySelector('.qj-sst-select') || {}).value, profiles: JSON.parse(localStorage.getItem('qj-speech-profiles') || '[]').length };
  out.sliderValues = [...document.querySelectorAll('.qj-sst-slider input[type=range]')].map(i => i.value);
  // 拦截 speechSynthesis.speak，核对实际设置到 utterance 的属性
  const origSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
  let cap = null;
  window.speechSynthesis.speak = (u) => { cap = { text: (u.text || '').slice(0, 20), pitch: u.pitch, rate: u.rate, volume: u.volume, voice: u.voice ? u.voice.name : '' }; };
  [...document.querySelectorAll('.qj-sst-preview')].find(b => b.innerText.includes('试听')).click();
  await sleep(500);
  out.capturedAfterPersist = cap;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak = origSpeak;
  // 试激昂预设 + 试听
  window.speechSynthesis.speak = (u) => { cap = { pitch: u.pitch, rate: u.rate, volume: u.volume }; };
  [...document.querySelectorAll('.qj-sst-preset')].find(b => b.innerText.includes('激昂')).click();
  await sleep(250);
  [...document.querySelectorAll('.qj-sst-preview')].find(b => b.innerText.includes('试听')).click();
  await sleep(400);
  out.capturedAfterExcited = cap;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak = origSpeak;
  // 恢复默认并清理测试 localStorage
  [...document.querySelectorAll('.qj-sst-modal .btn, .qj-speech-settings-modal .btn')].find(b => b.innerText.includes('恢复默认语气'))?.click();
  await sleep(300);
  out.afterReset = JSON.parse(localStorage.getItem('qj-speech-tone') || 'null');
  localStorage.removeItem('qj-speech-tone'); localStorage.removeItem('qj-speech-profiles'); localStorage.removeItem('qj-speech-voice');
  out.cleaned = { tone: localStorage.getItem('qj-speech-tone'), profiles: localStorage.getItem('qj-speech-profiles'), voice: localStorage.getItem('qj-speech-voice') };
  return JSON.stringify(out);
})()
