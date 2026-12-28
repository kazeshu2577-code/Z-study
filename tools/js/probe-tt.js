(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const $$ = (s) => [...document.querySelectorAll(s)];
  const nav = $$('.nav-item').find((n) => n.textContent.includes('课程表'));
  if (nav) nav.click();
  await wait(1000);
  const add = $$('.content button').find((b) => b.textContent.includes('新增课程'));
  if (add) add.click();
  await wait(800);
  const inputs = $$('.modal input, .modal select, .modal textarea').map((i) => ({
    tag: i.tagName, type: i.getAttribute('type'), id: i.id, ph: i.getAttribute('placeholder'), cls: (i.className || '').slice(0, 28), val: (i.value || '').slice(0, 18), name: i.getAttribute('name'),
  }));
  const buttons = $$('.modal button').map((b) => ({ t: b.textContent.trim().slice(0, 16), title: b.getAttribute('title'), aria: b.getAttribute('aria-label') }));
  const modalText = (document.querySelector('.modal') || {}).innerText?.slice(0, 300);
  return JSON.stringify({ inputs, buttons, modalText });
})();
