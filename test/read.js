(async () => {
  const wait = (n = 250) => new Promise((r) => setTimeout(r, n));
  const click = async (name) => {
    const b = [...document.querySelectorAll('button')].find((b) => b.innerText.trim().startsWith(name));
    if (!b || b.disabled) throw Error(name + ' missing ' + document.body.innerText.slice(-360));
    b.click();
    await wait();
  };
  await click('PDF Sample');
  await wait(1500);
  await click('全文搜索');
  const el = document.querySelector('input[placeholder="搜索整本 PDF"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'calculus');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  await wait();
  document.querySelector('.z-pdf form').requestSubmit();
  await wait(700);
  await click('第 2 页');
  await wait(700);
  await click('选区 / 本页制卡');
  await wait(350);
  if (![...document.querySelectorAll('textarea')].some((t) => t.value.includes('Calculus test')))
    throw Error('no extract ' + document.body.innerText.slice(-240));
  return 'PDF 2 pages, search, jump and card source OK';
})();
