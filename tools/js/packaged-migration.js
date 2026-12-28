(async () => {
  const data = (await window.qj.loadData()).data;
  const rt = await window.qj.getRuntime();
  const dlg = document.querySelector('.guide-dialog');
  return JSON.stringify({
    version: rt.appVersion,
    onboardingOpen: !!dlg,
    onboardingDone: data.settings.onboardingDone,
    notes: data.notes.map(n => n.id),
    noteFolders: data.notes.map(n => [n.id, n.folderId]),
    courses: data.courses.length,
    folders: data.folders.length,
    reminders: data.reminders.length,
    books: data.books.length,
    hasGuideText: dlg ? dlg.innerText.includes('笔记语法') : false,
    backupDir: rt.backupDir,
  });
})()
