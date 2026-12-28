(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const out = {};
  localStorage.setItem('qj-speech-engine', 'system');
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'))?.click(); await sleep(500);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_2778a3537b58' } }));
  await waitFor(() => document.querySelector('.qj-pdf-scroll'), 15000); await sleep(900);
  out.page = document.querySelector('.qj-pageinput')?.value;
  window.__speakCount = 0;
  window.speechSynthesis.speak = () => { window.__speakCount++; };
  out.speakAvailable = typeof window.speechSynthesis.speak;
  [...document.querySelectorAll('button')].find(b => (b.innerText || '').includes('朗读本页'))?.click();
  await sleep(300);
  document.querySelector('.qj-rtop-back')?.click();
  await sleep(700);
  out.readerGone = !document.querySelector('.qj-pdf-scroll');
  await sleep(65000);
  out.speakCountAfterWait = window.__speakCount;
  out.onHome = !!document.querySelector('.page') && !document.querySelector('.qj-pdf-scroll');
  localStorage.setItem('qj-speech-engine', 'clone');
  return JSON.stringify(out);
})()
