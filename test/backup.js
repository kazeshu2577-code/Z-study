(async () => {
  const before = await window.qj.loadData();
  const out = await window.qj.exportBackup();
  const check = await window.qj.importBackup();
  const after = await window.qj.loadData();
  if (!check?.ok || JSON.stringify(before.data) !== JSON.stringify(after.data))
    throw Error('backup restore failed ' + JSON.stringify(check));
  return [check.ok, check.summary, after.data.reviews.length, after.data.goals.length];
})();
