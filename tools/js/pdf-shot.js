(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  [...document.querySelectorAll('.nav-item')].find((n) => n.textContent.includes('电子书'))?.click();
  await wait(1200);
  [...document.querySelectorAll('.qj-card')].find((c) => c.getAttribute('data-format') === 'pdf')?.querySelector('.qj-cover-btn')?.click();
  await wait(6000);
  return JSON.stringify({
    reader: !!document.querySelector('.qj-reader'),
    canvas: (() => {
      const c = document.querySelector('.qj-pdf-canvas');
      return c ? c.width + 'x' + c.height : null;
    })(),
    pages: document.querySelector('.qj-rtop')?.innerText?.match(/第\s*\d+\s*页\s*\/\s*\d+/)?.[0] || null,
    sidebarTabs: [...document.querySelectorAll('.qj-side button')].map((b) => b.textContent.trim()).slice(0, 6),
  });
})();
