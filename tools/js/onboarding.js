(() => {
  const dlg = document.querySelector('.guide-dialog');
  const out = {
    title: document.title,
    hasOnboarding: !!dlg,
    count: dlg ? (document.querySelector('.guide-count') || {}).textContent : '',
    headTitle: dlg ? (document.querySelector('.guide-head-title') || {}).textContent : '',
    hasNotesChapterInWelcome: dlg ? dlg.innerText.includes('笔记语法与实例') : false,
    text: dlg ? dlg.innerText.slice(0, 500) : '',
  };
  return JSON.stringify(out);
})()
