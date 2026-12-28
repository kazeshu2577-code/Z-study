(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const nav = [...document.querySelectorAll('.nav-item')].find((n) => n.textContent.includes('电子书'));
  if (nav) nav.click();
  await wait(1500);
  return JSON.stringify({
    view: (document.querySelector('.topbar-title h1') || {}).textContent,
    text: (document.querySelector('.content') || {}).innerText?.slice(0, 500),
    images: document.querySelectorAll('.content img').length,
  });
})();
