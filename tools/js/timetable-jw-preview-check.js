(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('课程表'))?.click(); await sleep(700);
  [...document.querySelectorAll('button')].find(b => b.innerText.includes('导入 / 导出'))?.click();
  await waitFor(() => document.querySelector('.tt-ie-body'), 5000); await sleep(400);
  [...document.querySelectorAll('button')].find(b => b.innerText.includes('读取剪贴板并识别课表'))?.click();
  await waitFor(() => document.querySelector('.tt-preview'), 15000); await sleep(400);
  const items = [...document.querySelectorAll('.tt-preview-item')].map(el => el.innerText.replace(/\n/g, ' | '));
  return JSON.stringify({ n: items.length, items: items.slice(0, 8), last: items.slice(-3) });
})()
