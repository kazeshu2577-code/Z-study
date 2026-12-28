(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  out.startedInFocus = !!document.querySelector('.app-shell.focus-mode');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await wait(1000);
  out.afterEscFocus = !!document.querySelector('.app-shell.focus-mode');
  out.sidebarVisible = (() => {
    const s = document.querySelector('.sidebar');
    if (!s) return false;
    const r = s.getBoundingClientRect();
    return r.width > 0 && r.left >= 0;
  })();
  out.topbarVisible = !!document.querySelector('.topbar') && (document.querySelector('.topbar').getBoundingClientRect().height || 0) > 10;
  out.exitPillGone = !document.querySelector('.focus-exit');
  const saved = await window.qj.loadData();
  out.focusModePersisted = saved.data?.settings?.focusMode;
  return JSON.stringify(out);
})();
