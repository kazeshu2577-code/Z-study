(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const rt = await window.qj.getRuntime();
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.trim() === '设置' || b.innerText.includes('设置'));
  if (nav) nav.click();
  await waitFor(() => document.querySelector('.qj-settings'), 5000); await sleep(700);
  const out = { version: rt.appVersion, navHasSpeech: [...document.querySelectorAll('.qj-nav-list .qj-nav-item')].some(b => b.innerText.trim() === '声音设置'), sectionExists: !!document.querySelector('#qj-sec-speech') };
  const sec = document.querySelector('#qj-sec-speech');
  const openBtn = sec ? [...sec.querySelectorAll('button')].find(b => b.innerText.includes('打开声音设置')) : null;
  if (openBtn) openBtn.click();
  out.dialog = !!(await waitFor(() => document.querySelector('.qj-speech-settings-modal'), 4000));
  await sleep(400);
  out.dialogSections = [...document.querySelectorAll('.qj-sst-h')].map(e => e.innerText.trim());
  return JSON.stringify(out);
})()
