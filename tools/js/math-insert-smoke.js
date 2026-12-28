(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('笔记'));
  if (nav) nav.click();
  await sleep(600);
  window.dispatchEvent(new CustomEvent('qj:new-note'));
  const ta = await waitFor(() => document.querySelector('.qj-textarea'), 4000);
  await sleep(500);
  const out = {};
  const openMath = async () => { const btn = document.querySelector('.qj-tool[title^="数学符号库"]'); btn.click(); await waitFor(() => document.querySelector('.qj-math-modal'), 3000); await sleep(250); };
  // 1) 定积分（带上下限）→ 设置参数 → 插入
  await openMath();
  const di = [...document.querySelectorAll('.qj-math-item.tpl')].find(b => b.innerText.includes('定积分'));
  di.click(); await sleep(300);
  const setInput = (label, value) => {
    const f = [...document.querySelectorAll('.qj-math-field')].find(x => x.querySelector('span').innerText.includes(label));
    const inp = f.querySelector('input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(inp, value); inp.dispatchEvent(new Event('input', { bubbles: true }));
  };
  setInput('下限', '0'); setInput('上限', '2'); setInput('被积表达式', 'x^2');
  await sleep(250);
  const insertBtn = [...document.querySelectorAll('.qj-math-form-actions .btn')].find(b => b.innerText.includes('插入公式'));
  insertBtn.click();
  await sleep(600);
  out.afterIntegral = {
    dialogClosed: !document.querySelector('.qj-math-modal'),
    value: ta.value.slice(0, 300),
    hasIntegral: ta.value.includes('\\int_{0}^{2} x^2\\,dx'),
    hasBlock: ta.value.includes('$$'),
  };
  // 2) 希腊字母 α 直接插入
  await openMath();
  const greek = [...document.querySelectorAll('.qj-math-cat')].find(b => b.innerText.includes('希腊字母'));
  greek.click(); await sleep(300);
  out.greekItems = document.querySelectorAll('.qj-math-item.sym').length;
  const alpha = [...document.querySelectorAll('.qj-math-item.sym')].find(b => b.innerText.includes('alpha'));
  if (alpha) alpha.click();
  await sleep(500);
  out.alphaInserted = ta.value.includes('$\\alpha$');
  out.valueAfterAlpha = ta.value.slice(-80);
  // 3) 搜索 “积分” / “infty”
  await openMath();
  const searchInput = document.querySelector('.qj-math-search-input');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(searchInput, '积分'); searchInput.dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(350);
  out.searchIntegral = { tpl: document.querySelectorAll('.qj-math-results .qj-math-item.tpl').length, sym: document.querySelectorAll('.qj-math-results .qj-math-item.sym').length };
  setter.call(searchInput, 'infty'); searchInput.dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(350);
  out.searchInfty = { tpl: document.querySelectorAll('.qj-math-results .qj-math-item.tpl').length, sym: document.querySelectorAll('.qj-math-results .qj-math-item.sym').length };
  // 4) 预览渲染
  const md = document.querySelector('.qj-editor-panes .md-body');
  out.previewKatex = md ? md.querySelectorAll('.katex').length : 0;
  return JSON.stringify(out);
})()
