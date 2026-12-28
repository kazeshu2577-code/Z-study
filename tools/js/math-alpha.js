(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('笔记'));
  if (nav) nav.click(); await sleep(600);
  window.dispatchEvent(new CustomEvent('qj:new-note'));
  await waitFor(() => document.querySelector('.qj-textarea'), 4000); await sleep(500);
  const btn = document.querySelector('.qj-tool[title^="数学符号库"]'); btn.click();
  await waitFor(() => document.querySelector('.qj-math-modal'), 3000); await sleep(250);
  [...document.querySelectorAll('.qj-math-cat')].find(b => b.innerText.includes('希腊字母')).click(); await sleep(300);
  [...document.querySelectorAll('.qj-math-item.sym')].find(b => b.innerText.includes('alpha')).click();
  await sleep(1400);
  const md = document.querySelector('.qj-editor-panes .md-body');
  return JSON.stringify({ value: document.querySelector('.qj-textarea').value, katex: md ? md.querySelectorAll('.katex').length : 0, md: md ? md.innerText.slice(0, 80) : '', htmlHead: md ? md.innerHTML.slice(0, 240) : '' });
})()
