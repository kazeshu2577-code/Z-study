(async () => {
  const st = await window.qj.getBackupState();
  const rt = await window.qj.getRuntime();
  return JSON.stringify({
    version: rt.appVersion,
    onboardingOpen: !!document.querySelector('.guide-dialog'),
    backup: st,
    errE: await window.qj.setBackupDrive('e'),
    errFolderE: await window.qj.setBackupFolder('E:\\Z-study\\Backups'),
    title: document.title,
  });
})()
