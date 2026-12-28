(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { errs: [], books: {} };
  window.addEventListener('error', (e) => out.errs.push(String(e.message || e.error)));
  window.addEventListener('unhandledrejection', (e) => out.errs.push('unhandled: ' + String(e.reason)));
  const $$ = (s) => [...document.querySelectorAll(s)];
  const sample = (c) => {
    try {
      const ctx = c.getContext('2d');
      const w = Math.min(300, c.width), h = Math.min(300, c.height);
      const d = ctx.getImageData(0, 0, w, h).data;
      let sum = 0, dark = 0, white = 0;
      const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        sum += l;
        if (l < 20) dark++;
        if (l > 240) white++;
      }
      return { avg: +(sum / n).toFixed(1), darkPct: +((dark / n) * 100).toFixed(1), whitePct: +((white / n) * 100).toFixed(1), size: c.width + 'x' + c.height };
    } catch (e) {
      return { err: String(e.message || e) };
    }
  };
  const jump = async (n) => {
    const inp = document.querySelector('.qj-pageinput');
    if (!inp) return false;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(inp, String(n));
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return true;
  };
  $$('.nav-item').find((n) => n.textContent.includes('电子书'))?.click();
  await wait(1500);
  const jobs = [
    { key: '抽象代数', page: 56 },
    { key: '概率论', page: 17 },
  ];
  for (const job of jobs) {
    const r = {};
    const card = $$('.qj-card').find((c) => (c.getAttribute('data-format') || '') === 'pdf' && c.innerText.includes(job.key));
    r.cardFound = !!card;
    card?.querySelector('.qj-cover-btn')?.click();
    let t = 0;
    while (t < 45000) {
      await wait(800);
      t += 800;
      if (document.querySelector('.qj-reader-state-error')) break;
      if (document.querySelector('.qj-pageinput')) break;
    }
    await wait(4000);
    r.initial = {
      top: document.querySelector('.qj-rtop')?.innerText?.replace(/\s+/g, ' ').slice(0, 140) || null,
      page: document.querySelector('.qj-pageinput')?.value || null,
      canvas: (() => {
        const c = document.querySelector('.qj-pdf-canvas');
        return c ? sample(c) : null;
      })(),
      error: document.querySelector('.qj-reader-state-error')?.innerText?.trim()?.slice(0, 200) || null,
    };
    r.jumpOk = await jump(job.page);
    await wait(6500);
    const cv = document.querySelector('.qj-pdf-canvas');
    r.after = {
      top: document.querySelector('.qj-rtop')?.innerText?.replace(/\s+/g, ' ').slice(0, 140) || null,
      page: document.querySelector('.qj-pageinput')?.value || null,
      canvas: cv ? sample(cv) : null,
      spans: document.querySelectorAll('.qj-pdf-textlayer span').length,
      error: document.querySelector('.qj-reader-state-error')?.innerText?.trim()?.slice(0, 200) || null,
      foot: document.querySelector('.qj-pdf-footnote')?.innerText || null,
    };
    out.books[job.key] = r;
    // 返回书库
    document.querySelector('.qj-rtop-back')?.click();
    await wait(1200);
  }
  out.errs = out.errs.slice(0, 6);
  return JSON.stringify(out);
})();
