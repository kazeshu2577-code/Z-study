(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('笔记'));
  if (nav) nav.click();
  await sleep(600);
  window.dispatchEvent(new CustomEvent('qj:new-note'));
  await waitFor(() => document.querySelector('.qj-textarea'), 4000);
  await sleep(600);
  const live = () => document.querySelector('.qj-textarea');
  const out = {};
  out.initialValue = live() ? live().value : null;
  const btn = document.querySelector('.qj-tool[title^="数学符号库"]'); btn.click();
  await waitFor(() => document.querySelector('.qj-math-modal'), 3000); await sleep(250);
  const di = [...document.querySelectorAll('.qj-math-item.tpl')].find(b => b.innerText.includes('定积分'));
  di.click(); await sleep(300);
  const setInput = (label, value) => {
    const f = [...document.querySelectorAll('.qj-math-field')].find(x => x.querySelector('span').innerText.includes(label));
    const inp = f.querySelector('input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(inp, value); inp.dispatchEvent(new Event('input', { bubbles: true }));
  };
  setInput('下限', '0'); setInput('上限', '2'); setInput('被积表达式', 'x^2'); await sleep(250);
  [...document.querySelectorAll('.qj-math-form-actions .btn')].find(b => b.innerText.includes('插入公式')).click();
  await sleep(800);
  out.afterIntegral = { value: live() ? live().value : null, md: (document.querySelector('.qj-editor-panes .md-body') || {}).innerText || '', katex: document.querySelectorAll('.qj-editor-panes .md-body .katex').length };
  // symbol again
  btn.click(); await waitFor(() => document.querySelector('.qj-math-modal'), 3000); await sleep(250);
  [...document.querySelectorAll('.qj-math-cat')].find(b => b.innerText.includes('希腊字母')).click(); await sleep(300);
  [...document.querySelectorAll('.qj-math-item.sym')].find(b => b.innerText.includes('alpha')).click();
  await sleep(1600);
  out.afterAlpha = { value: live() ? live().value : null, katex: document.querySelectorAll('.qj-editor-panes .md-body .katex').length, md: (document.querySelector('.qj-editor-panes .md-body') || {}).innerText || '' };
  return JSON.stringify(out);
})()

