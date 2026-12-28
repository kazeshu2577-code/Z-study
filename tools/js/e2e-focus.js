(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const $$ = (s) => [...document.querySelectorAll(s)];
  // 确保当前不在专注模式
  if (document.querySelector('.app-shell.focus-mode')) {
    const exit = $$('.focus-exit, .topbar button').find((b) => /退出专注/.test(b.textContent));
    if (exit) exit.click();
    await wait(800);
  }
  const focusBtn = $$('.topbar button').find((b) => b.textContent.trim() === '专注' || b.getAttribute('title')?.includes('专注模式'));
  out.focusBtnFound = !!focusBtn;
  if (focusBtn) focusBtn.click();
  await wait(1300);
  const shell = document.querySelector('.app-shell');
  out.classes = shell ? [...shell.classList].join(' ') : null;
  out.sidebarVisible = (() => {
    const s = document.querySelector('.sidebar');
    if (!s) return false;
    const r = s.getBoundingClientRect();
    return r.width > 0 && r.left >= 0;
  })();
  out.topbarHeight = (document.querySelector('.topbar') || {}).getBoundingClientRect?.().height ?? null;
  out.exitPill = !!document.querySelector('.focus-exit');
  out.focusChip = (document.querySelector('.focus-chip') || {}).textContent?.trim() || null;
  const saved = await window.qj.loadData();
  out.focusModePersisted = saved.data?.settings?.focusMode;
  return JSON.stringify(out);
})();
