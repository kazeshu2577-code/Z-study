(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const r = await window.qj.syncNow();
  await wait(900);
  const st = await window.qj.getSyncState();
  const d = await window.qj.loadData();
  return JSON.stringify({ r, st, auto: d.data?.settings?.sync?.auto, folder: d.data?.settings?.sync?.folder });
})();
