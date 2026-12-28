(async () => {
  const wait = (n = 180) => new Promise((r) => setTimeout(r, n));
  const click = async (name) => {
    const b = [...document.querySelectorAll('button')].find((b) => b.innerText.trim().startsWith(name));
    if (!b || b.disabled) throw Error(name + ' missing ' + document.body.innerText.slice(-290));
    b.click();
    await wait();
  };
  const type = async (el, text) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(65);
  };
  document.querySelector('button[title^=跳过]')?.click();
  await wait();
  if (document.querySelector('.z-live')) await click('结束并记录');
  await type(document.querySelector('input[placeholder^="今天想"]'), '复习极限');
  await click('添加');
  if (document.querySelector('.z-hero').innerText.includes('开始计时')) await click('开始计时');
  else await click('开始今日学习');
  await click('暂停');
  document.querySelector('.z-live button').click();
  await wait();
  await click('结束并记录');
  await click('新建卡片');
  const [q, a] = document.querySelectorAll('.z-stack textarea');
  await type(q, '导数的定义 ' + Date.now());
  await type(a, '变化率的极限');
  await click('加入复习');
  await wait(350);
  await click('开始复习');
  await click('显示答案');
  await click('3 记住');
  await click('课程与资料');
  await click('报告与工具');
  await wait(800);
  const { data } = await window.qj.loadData();
  if (
    !data.reviews.length ||
    !data.goals.length ||
    !data.studySessions[0]?.endedAt ||
    !data.flashcards.some((x) => x.reps > 0)
  )
    throw Error('missing data');
  return [
    data.goals.length,
    data.flashcards.length,
    data.reviews.length,
    data.studySessions.length,
    document.body.innerText.slice(0, 230),
  ];
})();
