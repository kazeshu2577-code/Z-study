(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const errs = [];
  window.addEventListener('error', (e) => errs.push(String(e.message || e.error)));
  window.addEventListener('unhandledrejection', (e) => errs.push('unhandled: ' + String(e.reason)));
  const out = {};
  [...document.querySelectorAll('.nav-item')].find((n) => n.textContent.includes('电子书'))?.click();
  await wait(1200);
  [...document.querySelectorAll('.qj-card')].find((c) => c.getAttribute('data-format') === 'pdf')?.querySelector('.qj-cover-btn')?.click();
  await wait(5500);
  const cv = document.querySelector('.qj-pdf-canvas');
  const tl = document.querySelector('.qj-pdf-textlayer');
  out.pdf = {
    reader: !!document.querySelector('.qj-reader'),
    topbar: document.querySelector('.qj-rtop')?.innerText?.replace(/\s+/g, ' ').slice(0, 160),
    canvas: cv ? cv.width + 'x' + cv.height + ' css ' + cv.style.width + 'x' + cv.style.height : null,
    textSpans: tl ? tl.querySelectorAll('span').length : 0,
    sidebar: document.querySelector('.qj-side')?.innerText?.replace(/\s+/g, ' ').slice(0, 120),
    error: document.querySelector('.qj-reader-state-error')?.innerText || null,
  };
  document.querySelector('.qj-rtop-back')?.click();
  await wait(700);
  [...document.querySelectorAll('.qj-card')].find((c) => c.getAttribute('data-format') === 'epub')?.querySelector('.qj-cover-btn')?.click();
  await wait(6500);
  const ifr = document.querySelector('.qj-epub-host iframe');
  let txt = null, docOk = false;
  try {
    docOk = !!(ifr && ifr.contentDocument);
    txt = ifr?.contentDocument?.body?.innerText?.replace(/\s+/g, ' ').slice(0, 140) || null;
  } catch (e) {
    txt = 'ERR ' + e.message;
  }
  out.epub = {
    reader: !!document.querySelector('.qj-reader'),
    topbar: document.querySelector('.qj-rtop')?.innerText?.replace(/\s+/g, ' ').slice(0, 160),
    iframe: ifr ? ifr.clientWidth + 'x' + ifr.clientHeight : null,
    docOk,
    txt,
    toc: [...document.querySelectorAll('.qj-outline-label')].map((x) => x.textContent).slice(0, 6),
    error: document.querySelector('.qj-reader-state-error')?.innerText || null,
  };
  out.errs = errs.slice(-8);
  return JSON.stringify(out);
})();
