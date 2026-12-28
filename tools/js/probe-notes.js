(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const nav = [...document.querySelectorAll('.nav-item')].find((n) => n.textContent.includes('笔记'));
  if (nav) nav.click();
  await wait(900);
  const btnNew = [...document.querySelectorAll('.content button')].find((b) => b.textContent.trim() === '新建' || b.textContent.trim().includes('新建'));
  if (btnNew) btnNew.click();
  await wait(800);
  const inputs = [...document.querySelectorAll('.content input, .content textarea')].map((i) => ({
    tag: i.tagName,
    ph: i.getAttribute('placeholder'),
    title: i.getAttribute('title'),
    cls: i.className.slice(0, 40),
    val: (i.value || '').slice(0, 20),
  }));
  const buttons = [...document.querySelectorAll('.content button')]
    .map((b) => ({ t: b.textContent.trim().slice(0, 16), title: b.getAttribute('title'), aria: b.getAttribute('aria-label') }))
    .filter((b) => b.t || b.title || b.aria)
    .slice(0, 55);
  return JSON.stringify({ inputs, buttons });
})();
