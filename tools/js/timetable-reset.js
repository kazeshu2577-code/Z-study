(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('课程表'));
  if (nav) nav.click(); await sleep(800);
  const out = {};
  out.hasSampleBtnBefore = [...document.querySelectorAll('button')].some(b => b.innerText.includes('载入示例课表'));
  out.hasSampleTextBefore = document.body.innerText.includes('示例课表');
  out.before = (document.querySelector('.page-sub') || {}).innerText || '';
  const resetBtn = [...document.querySelectorAll('button')].find(b => b.innerText.includes('恢复初始状态'));
  out.resetBtn = !!resetBtn;
  if (resetBtn) resetBtn.click();
  await sleep(500);
  out.confirmTitle = (document.querySelector('.modal-title, .modal-head h3, [class*="modal"] h3') || {}).innerText || '';
  out.confirmText = (document.querySelector('.modal-body, .confirm-dialog, [class*="confirm"]') || {}).innerText?.slice(0, 200) || '';
  const confirmBtn = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === '清空并恢复');
  out.confirmBtn = !!confirmBtn;
  if (confirmBtn) confirmBtn.click();
  await sleep(900);
  out.afterSub = (document.querySelector('.page-sub') || {}).innerText || '';
  out.emptyTitle = (document.querySelector('.tt-empty-card') || {}).innerText?.slice(0, 120) || '';
  out.hasSampleBtnAfter = [...document.querySelectorAll('button')].some(b => b.innerText.includes('载入示例课表'));
  try { const r = await window.qj.loadData(); out.disk = { courses: (r.data?.courses || []).length, notes: (r.data?.notes || []).length, books: (r.data?.books || []).length, tt: r.data?.settings?.timetable }; } catch (e) { out.diskErr = String(e?.message || e); }
  try { out.installer = await window.qj.voiceCloneOpenInstaller(); } catch (e) { out.installerErr = String(e?.message || e); }
  return JSON.stringify(out);
})()
