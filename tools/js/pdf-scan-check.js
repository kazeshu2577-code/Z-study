(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { errs: [] };
  window.addEventListener('error', (e) => out.errs.push(String(e.message || e.error)));
  window.addEventListener('unhandledrejection', (e) => out.errs.push('unhandled: ' + String(e.reason)));
  const $$ = (s) => [...document.querySelectorAll(s)];
  $$('.nav-item').find((n) => n.textContent.includes('电子书'))?.click();
  await wait(1600);
  const card = $$('.qj-card').find((c) => (c.getAttribute('data-format') || '') === 'pdf' && c.innerText.includes('抽象代数'));
  out.cardFound = !!card;
  card?.querySelector('.qj-cover-btn')?.click();
  let t = 0;
  while (t < 45000) {
    await wait(900);
    t += 900;
    if (document.querySelector('.qj-reader-state-error') || document.querySelector('.qj-pageinput')) break;
  }
  await wait(5000);
  const cv = document.querySelector('.qj-pdf-canvas');
  if (cv) {
    try {
      const ctx = cv.getContext('2d');
      const w = Math.min(300, cv.width), h = Math.min(300, cv.height);
      const d = ctx.getImageData(0, 0, w, h).data;
      let sum = 0, dark = 0, white = 0;
      const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        sum += l;
        if (l < 20) dark++;
        if (l > 240) white++;
      }
      out.canvas = { avg: +(sum / n).toFixed(1), darkPct: +((dark / n) * 100).toFixed(1), whitePct: +((white / n) * 100).toFixed(1), size: cv.width + 'x' + cv.height };
    } catch (e) {
      out.canvas = { err: String(e.message || e) };
    }
  }
  out.top = document.querySelector('.qj-rtop')?.innerText?.replace(/\s+/g, ' ').slice(0, 140) || null;
  out.error = document.querySelector('.qj-reader-state-error')?.innerText?.trim()?.slice(0, 200) || null;
  out.reader = !!document.querySelector('.qj-reader');
  out.errs = out.errs.slice(0, 5);
  return JSON.stringify(out);
})();
