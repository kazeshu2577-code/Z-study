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
  click(2);
  await wait();
  check(btn('专注 5 分钟'), 'mini start');
  btn('专注 5 分钟').click();
  await wait(600);
  check(q('.z-live') && action() === 'study' && q('.whale-ui').dataset.quiet === 'true', 'study');
  btn('结束并记录').click();
  await wait(550);
  check(!q('.z-live'), 'end');
  await nav('notes');
  check(action() === 'write', 'write');
  await nav('books');
  check(action() === 'study', 'read');
  await nav('home');
  click(2);
  await wait();
  return [q('.whale-card').textContent, action()];
})();
