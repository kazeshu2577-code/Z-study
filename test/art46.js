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
  let css = document.createElement('style');
  css.textContent =
    '.whale-pet{height:650px!important;width:696px!important;left:calc(50% - 348px)!important;top:calc(50% - 325px)!important}.whale-ui{background:#eef5ff}.whale-card,body > :not(.whale-ui){visibility:hidden}.whale-ui{visibility:visible}';
  document.head.appendChild(css);
  window.dispatchEvent(new CustomEvent('whale:summon', { detail: 'hello' }));
  await wait(820);
  return action();
})();
