(async () => {
  const wait = (ms = 165) => new Promise((r) => setTimeout(r, ms));
  const click = async (label, root = document) => {
    const b = [...root.querySelectorAll('button')].find((b) => b.innerText.trim().startsWith(label));
    if (!b || b.disabled) throw Error(label + ' missing ' + document.body.innerText.slice(-240));
    b.click();
    await wait();
  };
  const type = async (sel, text) => {
    const el = document.querySelector(sel);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(70);
  };
  function check(value, msg) {
    if (!value) throw Error(msg + ' ' + document.body.innerText.slice(-180));
  }
  const get = async () => {
    await wait(430);
    return (await window.qj.loadData()).data;
  };
  const before = await get();
  await click('新手引导');
  await click('编辑任务');
  await type('.tour-demo input', '练习，不应入库');
  await click('保存修改');
  await click('下一步');
  await click('生成示例计划');
  await click('下一步');
  await click('用摘录制卡');
  await click('下一步');
  await click('显示答案');
  await click('记住');
  await click('下一步');
  await click('开始使用');
  check((await get()).goals.length === before.goals.length, 'demo polluted user profile');
  await click('更换任务');
  const select = document.querySelector('#goal-form select');
  select.value = '';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  await wait();
  const title = '重点任务' + Date.now();
  await type('#goal-form input[name=title]', title);
  await type('#goal-form input[name=minutes]', '32');
  await click('设为今日首选');
  check(document.querySelector('.goal-hero-title').innerText.includes(title), 'not selected');
  await click('开始今日学习');
  check(document.querySelector('.z-live').innerText.includes(title), 'no timer');
  await click(title);
  await type('input[name=title]', title + '改');
  await type('input[name=subject]', '英文');
  await click('保存修改');
  check(document.querySelector('.z-live').innerText.includes(title + '改'), 'timer did not follow');
  await click('结束并记录');
  await click(title + '改');
  await click('明天');
  await click('保存修改');
  const updated = (await get()).goals.find((g) => g.title === title + '改');
  check(updated.minutes === 32 && updated.subject === '英文' && !updated.focusDay, 'reschedule');
  await click('课程与资料');
  await click('○ ' + title + '改');
  await click('今天', document.querySelector('#goal-form'));
  await click('保存修改');
  await click('间隔复习');
  await click('全部 ');
  const seed = (await get()).flashcards;
  if (seed.some((c) => !c.archived)) {
    const b = [...document.querySelectorAll('button')].find((b) => b.innerText === '归档');
    b.click();
    await wait();
    await click('已归档');
    await click('彻底删除');
    await click('取消', document.querySelector('.modal-foot'));
    check((await get()).flashcards.length === seed.length, 'cancel');
    await click('彻底删除');
    await click('确认彻底删除');
    check((await get()).flashcards.length === seed.length - 1, 'permanent delete');
  }
  await click('今日学习');
  await click('新手引导');
  return 'guided practice, primary task, timer, reschedule, weekly edit, archive cancel/delete OK';
})();
