(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const data = (await window.qj.loadData()).data;
  const before = {
    onboardingOpen: !!document.querySelector('.guide-dialog'),
    onboardingDone: data.settings.onboardingDone,
    noteIds: data.notes.map(n => n.id),
    noteFolders: data.notes.map(n => [n.id, n.folderId]),
    courseIds: data.courses.map(c => c.id),
    reminderIds: data.reminders.map(r => r.id),
    folderIds: data.folders.map(f => f.id),
    books: data.books.map(b => b.title),
  };
  // 跳过引导后查看首页空状态
  const skip = [...document.querySelectorAll('.guide-head button')].find(b => b.innerText.includes('跳过'));
  if (skip) skip.click();
  await sleep(900);
  const bodyText = document.body.innerText.slice(0, 300);
  const after = (await window.qj.loadData()).data;
  return JSON.stringify({
    before,
    afterOnboardingDone: after.settings.onboardingDone,
    afterCourses: after.courses.length,
    afterFolders: after.folders.map(f => f.id),
    homeSnippet: bodyText,
  });
})()
