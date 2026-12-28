(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { errs: [], console: [] };
  window.addEventListener('error', (e) => out.errs.push(String(e.message || e.error)));
  window.addEventListener('unhandledrejection', (e) => out.errs.push('unhandled: ' + String(e.reason)));
  const $$ = (s) => [...document.querySelectorAll(s)];
  const $$c = (s) => [...document.querySelectorAll(s)];
  $$('.nav-item').find((n) => n.textContent.includes('电子书'))?.click();
  await wait(1500);
  const cards = $$c('.qj-card');
  out.cards = cards.map((c) => ({ fmt: c.getAttribute('data-format'), txt: c.innerText.replace(/\s+/g, ' ').slice(0, 50) }));
  const card = cards.find((c) => c.getAttribute('data-format') === 'pdf' && c.innerText.includes('抽象代数'));
  out.cardFound = !!card;
  card?.querySelector('.qj-cover-btn')?.click();

  let t = 0;
  let lastTop = '';
  while (t < 40000) {
    await wait(1000);
    t += 1000;
    const cv = document.querySelector('.qj-pdf-canvas');
    const err = document.querySelector('.qj-reader-state-error');
    lastTop = document.querySelector('.qj-rtop')?.innerText?.replace(/\s+/g, ' ') || '';
    if (err) { out.error = err.innerText.trim().slice(0, 300); break; }
    if (cv && cv.width > 10) { await wait(2500); break; }
  }
  out.waitedMs = t;
  out.reader = !!document.querySelector('.qj-reader');
  out.topbar = lastTop.slice(0, 200) || null;
  out.error = out.error || document.querySelector('.qj-reader-state-error')?.innerText?.trim()?.slice(0, 300) || null;
  const cv = document.querySelector('.qj-pdf-canvas');
  const sampleCanvas = (c) => {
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
      // center block
      const cx = Math.floor(c.width / 2), cy = Math.floor(c.height / 2);
      const d2 = ctx.getImageData(Math.max(0, cx - 120), Math.max(0, cy - 120), 240, 240).data;
      let s2 = 0, dk2 = 0;
      for (let i = 0; i < d2.length; i += 4) {
        const l = d2[i] * 0.299 + d2[i + 1] * 0.587 + d2[i + 2] * 0.114;
        s2 += l;
        if (l < 20) dk2++;
      }
      return {
        avg: +(sum / n).toFixed(1),
        darkPct: +((dark / n) * 100).toFixed(1),
        whitePct: +((white / n) * 100).toFixed(1),
        centerAvg: +(s2 / (d2.length / 4)).toFixed(1),
        centerDarkPct: +((dk2 / (d2.length / 4)) * 100).toFixed(1),
        size: c.width + 'x' + c.height,
      };
    } catch (e) {
      return { err: String(e.message || e) };
    }
  };
  if (cv) {
    out.canvas = sampleCanvas(cv);
    out.canvasCss = cv.style.width + ' x ' + cv.style.height;
  }
  const pe = document.querySelector('.qj-pdf-page');
  if (pe) {
    const cs = getComputedStyle(pe);
    const r = pe.getBoundingClientRect();
    out.pageEl = { bg: cs.backgroundColor, css: cs.width + 'x' + cs.height, rect: Math.round(r.width) + 'x' + Math.round(r.height), cls: pe.className };
  }
  const wrap = document.querySelector('.qj-pdf-wrap');
  if (wrap) {
    const cs = getComputedStyle(wrap);
    out.wrap = { theme: wrap.getAttribute('data-reader-theme'), bg: cs.backgroundColor, color: cs.color };
  }
  out.textSpans = document.querySelectorAll('.qj-pdf-textlayer span').length;
  out.pageinput = document.querySelector('.qj-pageinput')?.value || null;
  // 尝试跳到第 1 页，看是否同样黑
  const inp = document.querySelector('.qj-pageinput');
  if (inp) {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(inp, '1');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await wait(6000);
    const cv2 = document.querySelector('.qj-pdf-canvas');
    out.page1 = cv2 ? sampleCanvas(cv2) : null;
    out.page1Top = document.querySelector('.qj-rtop')?.innerText?.replace(/\s+/g, ' ').slice(0, 160) || null;
    out.page1Error = document.querySelector('.qj-reader-state-error')?.innerText?.trim()?.slice(0, 200) || null;
    out.page1Spans = document.querySelectorAll('.qj-pdf-textlayer span').length;
  }
  out.errs = out.errs.slice(0, 8);
  return JSON.stringify(out);
})();
