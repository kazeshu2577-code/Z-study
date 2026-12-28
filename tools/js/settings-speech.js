(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.trim() === '设置' || b.innerText.includes('设置'));
  if (nav) nav.click();
  await waitFor(() => document.querySelector('.qj-settings'), 5000);
  await sleep(800);
  const out = {};
  out.navLabels = [...document.querySelectorAll('.qj-nav-list .qj-nav-item')].map(b => b.innerText.trim());
  const sec = document.querySelector('#qj-sec-speech');
  out.sectionExists = !!sec;
  out.sectionText = sec ? sec.innerText.replace(/\s+/g, ' ').slice(0, 300) : '';
  const openBtn = sec ? [...sec.querySelectorAll('button')].find(b => b.innerText.includes('打开声音设置')) : null;
  out.openBtn = !!openBtn;
  if (openBtn) openBtn.click();
  await waitFor(() => document.querySelector('.qj-speech-settings-modal'), 4000);
  await sleep(500);
  out.dialog = !!document.querySelector('.qj-speech-settings-modal');
  out.sections = [...document.querySelectorAll('.qj-sst-h')].map(e => e.innerText.trim());
  out.cloneStatus = (document.querySelector('.qj-sst-clone-status') || {}).innerText || '';
  // 关闭再打开，留截图
  const closeBtn = [...document.querySelectorAll('.qj-speech-settings-modal .modal-foot button, .qj-speech-settings-modal footer button')].find(b => b.innerText.trim() === '关闭');
  if (closeBtn) closeBtn.click();
  await sleep(400);
  out.closed = !document.querySelector('.qj-speech-settings-modal');
  if (openBtn) openBtn.click();
  await sleep(500);
  out.reopened = !!document.querySelector('.qj-speech-settings-modal');
  return JSON.stringify(out);
})()
