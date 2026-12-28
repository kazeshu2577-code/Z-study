(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const clickNext = () => { const btns = [...document.querySelectorAll('.guide-nav button')]; const next = btns.find(b => b.innerText.includes('下一步')); if (next) next.click(); };
  const steps = [];
  for (let i = 0; i < 12; i++) {
    if (!document.querySelector('.guide-dialog')) { steps.push('no-onboarding'); break; }
    const finalBtn = [...document.querySelectorAll('.guide-nav button')].find(b => b.innerText.includes('开始使用'));
    if (finalBtn) { steps.push('finish'); finalBtn.click(); break; }
    clickNext();
    steps.push((document.querySelector('.guide-count')||{}).textContent || '');
    await sleep(180);
  }
  await sleep(900);
  const data = (await window.qj.loadData()).data;
  const afterFinish = {
    onboardingStillOpen: !!document.querySelector('.guide-dialog'),
    onboardingDone: data ? data.settings.onboardingDone : null,
    notes: data ? data.notes.length : null,
    courses: data ? data.courses.length : null,
    reminders: data ? data.reminders.length : null,
  };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('设置'));
  if (nav) nav.click();
  await sleep(700);
  const aboutBtn = [...document.querySelectorAll('button')].find(b => b.innerText.includes('查看文字版使用说明'));
  const hasAboutBtn = !!aboutBtn;
  const hasReplayBtn = [...document.querySelectorAll('button')].some(b => b.innerText.includes('重新观看新手引导'));
  if (aboutBtn) aboutBtn.click();
  await sleep(800);
  const manual = document.querySelector('.guide-manual');
  const content = document.querySelector('.guide-manual-content');
  return JSON.stringify({
    steps,
    afterFinish, hasAboutBtn, hasReplayBtn,
    manualOpen: !!manual,
    navItems: document.querySelectorAll('.guide-manual-nav-item').length,
    katex: content ? content.querySelectorAll('.katex').length : 0,
    codeBlocks: content ? content.querySelectorAll('.code-block').length : 0,
    chapters: [...document.querySelectorAll('.guide-manual-chapter')].map(s => s.id),
    text: content ? content.innerText.slice(0, 200) : '',
  });
})()
