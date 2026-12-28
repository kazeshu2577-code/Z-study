(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const rt = await window.qj.getRuntime();
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await sleep(1600);
  const fab = document.querySelector('.qj-speech-fab');
  let dialog = false, presets = 0, sliders = 0;
  if (fab) { fab.click(); dialog = !!(await waitFor(() => document.querySelector('.qj-speech-settings-modal'), 4000)); await sleep(300); presets = document.querySelectorAll('.qj-sst-preset').length; sliders = document.querySelectorAll('.qj-sst-slider input[type=range]').length; }
  return JSON.stringify({ version: rt.appVersion, fab: !!fab, dialog, presets, sliders, onboardingOpen: !!document.querySelector('.guide-dialog') });
})()
