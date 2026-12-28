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
  check(pet(), 'pet');
  const rig = pet().querySelector('.whale-scene');
  const canvas = rig.querySelector('canvas.whale-mesh-canvas');
  check(canvas && canvas.width>0 && canvas.height>0, 'stage dimensions');
  click(1);
  await wait(150);
  check(pet().querySelector('.whale-scene') === rig,'remount');
  await menu();
  const range = q('.whale-menu input[type=range]'),
    field = q('.whale-menu input[type=number]'),
    rect = () => range.getBoundingClientRect();
  const input = (el, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  await wait(320);
  const start = rect();
  range.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  await wait(45);
  for (const n of [40, 157, 300]) {
    input(range, n);
    await wait(90);
    check(+field.value === n, 'percent');
    check(Math.abs(pet().getBoundingClientRect().height - 1.96 * n) < 1, 'height');
    check(start.x === rect().x && start.y === rect().y, 'slider moved ' + JSON.stringify([start, rect()]));
  }
  range.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  await wait();
  check(rect().right < pet().getBoundingClientRect().left, 'menu overlap');
  field.focus();
  input(field, 218);
  await wait(40);
  field.blur();
  await wait();
  check(+range.value === 218, 'typed');
  q('.whale-scale button').click();
  await wait();
  check(+field.value === 100, 'reset');
  check(!q('.whale-menu').innerText.includes('语音'), 'audio');
  return '40/157/300/218/100, stage, menu OK';
})();
