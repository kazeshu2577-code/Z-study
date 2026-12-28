(async () => {
  const q = (s) => document.querySelector(s),
    wait = (n = 230) => new Promise((r) => setTimeout(r, n)),
    check = (v, s) => {
      if (!v) throw Error(s + ' ' + q('.whale-ui')?.innerText);
    },
    btn = (t) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === t),
    pet = () => q('.whale-pet'),
    action = () => q('.whale-scene')?.dataset.action,
    click = (n) => pet().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: n })),
    menu = async () => {
      pet().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      await wait();
    },
    nav = async (k) => {
      q('[data-nav=' + k + ']').click();
      await wait(750);
    };

  await nav('home');
  check(pet(), 'presence');
  click(1);
  await wait();
  check(['hello','read'].includes(action()), 'interaction');
  click(2);
  await wait();
  check(q('.whale-numbers'), 'progress');
  click(3);
  await wait();
  check(action() === 'shy', 'shy');
  await menu();
  check(q('.whale-menu'), 'menu');
  btn('贴边收起').click();
  await wait();
  check(q('.whale-tab') && !pet(), 'dock');
  q('.whale-tab').click();
  await wait();
  check(pet(), 'return');
  for (const css of ['paper-exam-bar', 'qj-pdf-area-layer']) {
    const layer = document.createElement('div');
    layer.className = css;
    document.body.append(layer);
    await wait();
    check(!pet(), 'avoid ' + css);
    layer.remove();
    await wait();
    check(pet(), 'return ' + css);
  }
  window.dispatchEvent(new Event('zs-work-start'));
  await wait(300);
  check(action() === 'lookup', 'work');
  window.dispatchEvent(new Event('zs-work-end'));
  await wait();
  window.dispatchEvent(
    new CustomEvent('study:finished', { detail: { id: 'fake', title: 'test', minutes: 5, at: Date.now() } }),
  );
  await wait();
  check(action() === 'focus', 'timer ' + action());
  btn('知道了')?.click();
  await wait();
  await menu();
  btn('暂时隐藏').click();
  await wait();
  check(!pet(), 'hide');
  await nav('settings');
  btn('唤回大肥鱼').click();
  await wait();
  check(pet(), 'summon');
  q('#qj-sec-companion').scrollIntoView();
  await wait(550);
  return [action(), q('#qj-sec-companion')?.innerText.slice(0, 45)];
})();
