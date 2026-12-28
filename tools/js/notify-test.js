(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(13500);
  return JSON.stringify({
    toasts: [...document.querySelectorAll('.toast')].map((t) => t.textContent.trim()),
    view: (document.querySelector('.topbar-title h1') || {}).textContent,
  });
})();
