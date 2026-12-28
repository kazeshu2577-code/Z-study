(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(300);
  return JSON.stringify({
    view: (document.querySelector('.topbar-title h1') || {}).textContent,
    nav: [...document.querySelectorAll('.nav-item')].map((n) => n.textContent.trim()),
    stats: [...document.querySelectorAll('.stat-num')].map((n) => n.textContent),
    courses: [...document.querySelectorAll('.home-list-item .time-chip')].map((n) => n.textContent),
    notes: [...document.querySelectorAll('.home-note-card .note-title')].map((n) => n.textContent),
    errors: (window.__qjErrors || []).length,
  });
})();
