(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'))?.click(); await sleep(500);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-pdf-scroll'), 15000); await sleep(1600);
  const pi = document.querySelector('.qj-pageinput');
  if (pi) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(pi, '31'); pi.dispatchEvent(new Event('input', { bubbles: true })); pi.dispatchEvent(new Event('blur', { bubbles: true })); }
  await sleep(1200);
  const out = { afterJump: document.querySelector('.qj-pageinput')?.value };
  window.__utts = [];
  window.speechSynthesis.speak = (u) => { window.__utts.push((u.text || '').slice(0, 30)); setTimeout(() => { try { u.onend && u.onend(); } catch (e) {} }, 30); };
  localStorage.setItem('qj-speech-autonext', '1');
  [...document.querySelectorAll('button')].find(b => (b.innerText || '').includes('朗读本页'))?.click();
  await waitFor(() => window.__utts.length > 0, 10000);
  out.firstUttPage = document.querySelector('.qj-pageinput')?.value;
  const trace = [];
  for (let i = 0; i < 15; i++) { await sleep(200); trace.push(document.querySelector('.qj-pageinput')?.value); }
  out.trace = trace.join(',');
  out.uttCount = window.__utts.length;
  out.uttTail = window.__utts.slice(-3);
  const stop = [...document.querySelectorAll('.qj-speechbar button')].find(b => (b.innerText || '').includes('停止')); if (stop) stop.click();
  return JSON.stringify(out);
})()
