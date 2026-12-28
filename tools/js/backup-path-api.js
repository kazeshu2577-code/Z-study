(async () => {
  const st0 = await window.qj.getBackupState();
  const results = { initial: st0 };
  results.errE = await window.qj.setBackupDrive('e');
  results.errFolderE = await window.qj.setBackupFolder('E:\\Z-study\\Backups');
  results.errRelative = await window.qj.setBackupFolder('relative\\backup');
  results.errEmpty = await window.qj.setBackupFolder('');
  results.setD = await window.qj.setBackupDrive('d');
  results.stateAfterD = await window.qj.getBackupState();
  results.setCustom = await window.qj.setBackupFolder('D:\\ZStudyTestBackup');
  results.stateAfterCustom = await window.qj.getBackupState();
  results.setDriveFromCustom = await window.qj.setBackupDrive('c');
  results.stateFinal = await window.qj.getBackupState();
  return JSON.stringify(results);
})()
