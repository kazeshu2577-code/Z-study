(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('笔记'));
  if (nav) nav.click();
  await sleep(600);
  window.dispatchEvent(new CustomEvent('qj:new-note'));
  await waitFor(() => document.querySelector('.qj-textarea'), 4000);
  await sleep(500);
  const btn = document.querySelector('.qj-tool[title^="数学符号库"]');
  if (!btn) return JSON.stringify({ err: 'no math button', tools: [...document.querySelectorAll('.qj-tool')].map(b => b.title).slice(0, 20) });
  btn.click();
  await sleep(500);
  const modal = await waitFor(() => document.querySelector('.qj-math-modal'), 3000);
  const out = {
    modal: !!modal,
    cats: [...document.querySelectorAll('.qj-math-cat')].map(b => b.innerText),
    tplCount: document.querySelectorAll('.qj-math-item.tpl').length,
    symCount: document.querySelectorAll('.qj-math-item.sym').length,
    katexInGrid: document.querySelectorAll('.qj-math-item .katex').length,
  };
  const di = [...document.querySelectorAll('.qj-math-item.tpl')].find(b => b.innerText.includes('定积分'));
  if (di) di.click();
  await sleep(400);
  const fieldLabels = [...document.querySelectorAll('.qj-math-field > span')].map(s => s.innerText);
  const setInput = (label, value) => {
    const f = [...document.querySelectorAll('.qj-math-field')].find(x => x.querySelector('span').innerText.includes(label));
    if (!f) return false;
    const inp = f.querySelector('input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(inp, value); inp.dispatchEvent(new Event('input', { bubbles: true })); return true;
  };
  setInput('下限', '0'); setInput('上限', '2'); setInput('被积表达式', 'x^2');
  await sleep(350);
  out.fieldLabels = fieldLabels;
  out.previewText = (document.querySelector('.qj-math-preview-body') || {}).innerText || '';
  out.previewKatex = document.querySelectorAll('.qj-math-preview-body .katex').length;
  out.insertMode = [...document.querySelectorAll('.qj-math-footleft .seg button')].map(b => b.innerText + (b.classList.contains('active') ? '*' : ''));
  return JSON.stringify(out);
})()
