(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const setVal = (el, value, ev = 'input') => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event(ev, { bubbles: true }));
  };
  const clickText = (text, root = document) => {
    const b = [...root.querySelectorAll('button')].find((x) => x.textContent.trim() === text || x.textContent.trim().includes(text));
    if (b) b.click();
    return !!b;
  };

  const nav = $$('.nav-item').find((n) => n.textContent.includes('课程表'));
  if (nav) nav.click();
  await wait(1000);
  out.addClicked = clickText('新增课程');
  await wait(800);

  // 填名称
  const nameInput = $$('.modal input').find((i) => (i.getAttribute('placeholder') || '').includes('高等数学'));
  out.nameFound = !!nameInput;
  if (nameInput) setVal(nameInput, 'E2E 冲突测试课程');
  await wait(120);

  // 选周一
  const dayBtn = $$('.modal button').find((b) => b.textContent.trim() === '周一');
  out.dayClicked = !!dayBtn;
  if (dayBtn) dayBtn.click();
  await wait(120);

  // 节次：1-2（与周一 高等数学 1-2 冲突）
  const selects = $$('.modal select');
  out.selects = selects.length;
  if (selects.length >= 4) {
    setVal(selects[0], '1', 'change');
    await wait(120);
    setVal(selects[1], '2', 'change');
    await wait(120);
    setVal(selects[2], '1', 'change');
    await wait(120);
    setVal(selects[3], '16', 'change');
    await wait(150);
  }

  // 保存
  const saveBtn = $$('.modal button').find((b) => /保存|添加课程|创建课程|确定/.test(b.textContent));
  out.saveBtnText = saveBtn ? saveBtn.textContent.trim() : null;
  if (saveBtn) saveBtn.click();
  await wait(900);

  // 冲突弹窗
  const modalText = ($('.modal') || {}).innerText || '';
  out.conflictDialogShown = /冲突/.test(modalText);
  out.modalText = modalText.slice(0, 260);
  const keepBtn = $$('.modal button').find((b) => b.textContent.trim() === '仍然保存' || b.textContent.includes('仍然保存'));
  out.keepBtnFound = !!keepBtn;
  if (keepBtn) {
    keepBtn.click();
    await wait(1000);
  }

  const saved = await window.qj.loadData();
  const courses = (saved.data || {}).courses || [];
  const mine = courses.filter((c) => c.name === 'E2E 冲突测试课程');
  out.savedCourse = mine.length ? { day: mine[0].day, sp: mine[0].startPeriod, ep: mine[0].endPeriod } : null;
  out.totalCourses = courses.length;
  out.modalStillOpen = !!$('.modal');
  return JSON.stringify(out);
})();
