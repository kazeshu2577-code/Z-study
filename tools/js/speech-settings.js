(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const setVal = (el, value) => { const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await sleep(1700);
  const out = {};
  const fab = document.querySelector('.qj-speech-fab');
  out.fab = !!fab;
  if (!fab) return JSON.stringify(out);
  fab.click();
  await waitFor(() => document.querySelector('.qj-speech-settings-modal'), 4000); await sleep(400);
  out.dialog = !!document.querySelector('.qj-speech-settings-modal');
  out.sections = [...document.querySelectorAll('.qj-sst-h')].map(e => e.innerText.trim());
  out.voiceOptions = [...document.querySelectorAll('.qj-sst-select option')].map(o => o.innerText).slice(0, 8);
  out.presets = [...document.querySelectorAll('.qj-sst-preset-name')].map(e => e.innerText);
  out.sliders = document.querySelectorAll('.qj-sst-slider input[type=range]').length;
  // 预设：温柔
  [...document.querySelectorAll('.qj-sst-preset')].find(b => b.innerText.includes('温柔')).click();
  await sleep(300);
  out.toneAfterGentle = JSON.parse(localStorage.getItem('qj-speech-tone') || 'null');
  out.activePreset = [...document.querySelectorAll('.qj-sst-preset.active .qj-sst-preset-name')].map(e => e.innerText);
  // 试听
  [...document.querySelectorAll('.qj-sst-preview')].find(b => b.innerText.includes('试听')).click();
  await sleep(900);
  out.speechBar = !!document.querySelector('.qj-speechbar');
  out.speaking = (document.querySelector('.qj-speechbar-label') || {}).innerText || '';
  [...document.querySelectorAll('.qj-sst-preview')].find(b => b.innerText.includes('停止')).click();
  await sleep(300);
  // 保存声音
  const nameInput = document.querySelector('.qj-sst-name');
  setVal(nameInput, '我的温柔声音');
  [...document.querySelectorAll('.qj-sst-save-row .btn')].find(b => b.innerText.includes('保存当前设置')).click();
  await sleep(500);
  out.profileCount = document.querySelectorAll('.qj-sst-profile').length;
  out.profilesLS = JSON.parse(localStorage.getItem('qj-speech-profiles') || '[]').map(p => ({ name: p.name, pitch: p.pitch, rate: p.rate, volume: p.volume, fromAudio: !!p.fromAudio }));
  // 合成一段“语音样” WAV（170Hz、约 4.5 次/秒的能量峰）测试音频分析
  const sr = 22050, dur = 4.0, n = Math.floor(sr * dur);
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr; const ph = (t * 4.5) % 1;
    const env = ph < 0.6 ? Math.pow(Math.sin(Math.PI * ph / 0.6), 2) : 0;
    const vib = 1 + 0.01 * Math.sin(2 * Math.PI * 5 * t);
    const v = env * 0.28 * (Math.sin(2 * Math.PI * 170 * vib * t) + 0.4 * Math.sin(2 * Math.PI * 340 * vib * t));
    pcm[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  }
  const wav = new ArrayBuffer(44 + n * 2); const dv = new DataView(wav);
  const wstr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  wstr(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); wstr(8, 'WAVE'); wstr(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); wstr(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, pcm[i], true);
  const file = new File([wav], 'test-voice.wav', { type: 'audio/wav' });
  const dt = new DataTransfer(); dt.items.add(file);
  const fileInput = document.querySelector('.qj-sst-file');
  fileInput.files = dt.files;
  fileInput.dispatchEvent(new Event('change', { bubbles: true }));
  await waitFor(() => document.querySelector('.qj-sst-analysis'), 20000);
  await sleep(300);
  out.analysis = [...document.querySelectorAll('.qj-sst-analysis-list li')].map(e => e.innerText);
  out.suggestion = (document.querySelector('.qj-sst-analysis-suggest') || {}).innerText || '';
  // 套用推荐设置并试听
  const applyBtn = [...document.querySelectorAll('.qj-sst-analysis-actions .btn')].find(b => b.innerText.includes('套用推荐设置'));
  if (applyBtn) applyBtn.click();
  await sleep(700);
  out.toneAfterAudio = JSON.parse(localStorage.getItem('qj-speech-tone') || 'null');
  out.voiceAfterAudio = document.querySelector('.qj-sst-select').value;
  [...document.querySelectorAll('.qj-sst-preview')].find(b => b.innerText.includes('停止')).click();
  await sleep(200);
  out.fileName = (document.querySelector('.qj-sst-file-name') || {}).innerText || '';
  return JSON.stringify(out);
})()
