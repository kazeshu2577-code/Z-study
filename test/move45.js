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
  const el = pet();
  el.setPointerCapture = () => {};
  const send = (type, x, y) =>
    el.dispatchEvent(
      new PointerEvent(type, {
        isPrimary: true,
        button: 0,
        pointerId: 90,
        clientX: x,
        clientY: y,
        bubbles: true,
      }),
    );
  const r = el.getBoundingClientRect();
  send('pointerdown', r.x + 30, r.y + 50);
  send('pointermove', 590, 455);
  await wait();
  check(action() === 'drag', 'lift');
  send('pointerup', 590, 455);
  await wait(45);
  check(action() === 'landing', 'land');
  await wait(680);
  const saved = await window.qj.loadData();
  check(Math.abs(saved.data.settings.companion.x * (innerWidth - r.width) - 560) < 2, 'saved position');
  send('pointerdown', 590, 455);
  send('pointermove', 8, 414);
  send('pointerup', 8, 414);
  await wait(370);
  check(q('.whale-left'), 'drag left');
  q('.whale-tab').click();
  await wait();
  await menu();
  btn('陪伴设置').click();
  await wait(900);
  const sec = q('#qj-sec-companion');
  check(sec && sec.getBoundingClientRect().top < innerHeight - 50, 'settings link');
  btn('恢复位置').click();
  await wait(670);
  const box = pet().getBoundingClientRect();
  return [action(), box.x, box.y, sec.getBoundingClientRect().top];
})();
