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

  localStorage.removeItem('z3.exam.practice');
  sessionStorage.setItem('z3.paper', 'practice');
  await nav('papers');
  await wait(500);
  (btn('开始答题') || btn('重新作答')).click();
  await wait(600);
  check(!pet() && q('.paper-exam-bar'), 'exam protection');
  btn('交卷').click();
  await wait();
  btn('仍然交卷')?.click();
  await wait(500);
  check(pet() && ['great', 'cheer', 'rest'].includes(action()), 'after submit ' + action());
  return [action(), q('.whale-card').textContent];
})();
