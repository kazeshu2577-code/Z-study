(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('课程表'));
  if (nav) nav.click(); await sleep(700);
  const ieBtn = [...document.querySelectorAll('button')].find(b => b.innerText.includes('导入 / 导出'));
  if (ieBtn) ieBtn.click();
  await waitFor(() => document.querySelector('.tt-ie-body'), 5000); await sleep(400);
  const jwBtn = [...document.querySelectorAll('button')].find(b => b.innerText.includes('读取剪贴板并识别课表'));
  if (jwBtn) jwBtn.click();
  await waitFor(() => document.querySelector('.tt-preview') || document.querySelector('.tt-jw-msg'), 15000);
  await sleep(500);
  const out = {};
  out.preview = !!document.querySelector('.tt-preview');
  out.msg = (document.querySelector('.tt-jw-msg') || {}).innerText || '';
  out.text = (document.querySelector('.tt-preview') || {}).innerText?.slice(0, 3500) || '';
  return JSON.stringify(out);
})()
