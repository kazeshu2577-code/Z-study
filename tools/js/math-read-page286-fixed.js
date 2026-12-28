(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 90000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const engineBefore = localStorage.getItem('qj-speech-engine');
  localStorage.setItem('qj-speech-engine', 'system');
  window.__chunks = [];
  const origSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
  window.speechSynthesis.speak = (u) => { window.__chunks.push(u.text || ''); try { u.onend && setTimeout(() => u.onend(), 40); } catch {} };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_2778a3537b58' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await waitFor(() => document.querySelector('.qj-pdf-scroll'), 15000);
  await sleep(2000);
  const out = { page: (document.querySelector('.qj-pageinput') || {}).value };
  const btn = [...document.querySelectorAll('.qj-rtop button')].find(b => (b.title || '').includes('朗读当前页') || b.innerText.includes('朗读本页'));
  const t0 = Date.now();
  if (btn) btn.click();
  await waitFor(() => window.__chunks.length > 0, 300000);
  out.firstChunkMs = Date.now() - t0;
  await sleep(3500);
  out.chunks = window.__chunks.length;
  out.spoken = window.__chunks.join('\n@@\n');
  localStorage.setItem('qj-speech-engine', engineBefore || 'clone');
  window.speechSynthesis.speak = origSpeak;
  window.speechSynthesis.cancel();
  return JSON.stringify(out);
})()

