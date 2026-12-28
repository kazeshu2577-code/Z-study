(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const nav = [...document.querySelectorAll('.nav-item')].find((n) => n.textContent.includes('课程表'));
  if (nav) nav.click();
  await wait(1200);
  return JSON.stringify({
    view: (document.querySelector('.topbar-title h1') || {}).textContent,
    text: (document.querySelector('.content') || {}).innerText?.slice(0, 600),
    buttons: [...document.querySelectorAll('.content button')].map((b) => b.textContent.trim()).filter(Boolean).slice(0, 25),
  });
})();
