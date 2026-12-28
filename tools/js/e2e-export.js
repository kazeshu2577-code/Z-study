(async () => {
  const r = await window.qj.exportBackup();
  return JSON.stringify({ result: r });
})();
