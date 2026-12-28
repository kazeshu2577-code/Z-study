(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const r = await window.qj.importBackup();
  await wait(1500);
  const d = await window.qj.loadData();
  const notes = (d.data || {}).notes || [];
  return JSON.stringify({
    result: r,
    noteCount: notes.length,
    hasBeforeRestoreNote: notes.some((n) => n.title === '恢复前新增的测试笔记'),
    titles: notes.map((n) => n.title),
    bookCount: ((d.data || {}).books || []).length,
  });
})();
