(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const r = await window.qj.syncNow();
  await wait(1600);
  const d = await window.qj.loadData();
  const titles = (d.data?.notes || []).map((n) => n.title);
  // 打开笔记页，确认界面已刷新（reloadFromDisk 生效）
  const nav = [...document.querySelectorAll('.nav-item')].find((n) => n.textContent.includes('笔记'));
  if (nav) nav.click();
  await wait(900);
  return JSON.stringify({
    r,
    hasRemoteInData: titles.includes('来自远端的笔记'),
    hasRemoteInUI: (document.querySelector('.content') || {}).innerText?.includes('来自远端的笔记'),
    noteCount: titles.length,
    st: await window.qj.getSyncState(),
  });
})();
