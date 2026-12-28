(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const $$ = (s) => [...document.querySelectorAll(s)];
  $$('.nav-item').find((n) => n.textContent.includes('电子书'))?.click();
  await wait(1600);
  const card = $$('.qj-card').find((c) => (c.getAttribute('data-format') || '') === 'pdf' && c.innerText.includes('概率论'));
  out.cardFound = !!card;
  card?.querySelector('.qj-cover-btn')?.click();
  let t = 0;
  while (t < 45000) {
    await wait(800);
    t += 800;
    if (document.querySelector('.qj-reader-state-error') || document.querySelector('.qj-pageinput')) break;
  }
  await wait(7000);
  out.reader = {
    top: document.querySelector('.qj-rtop')?.innerText?.replace(/\s+/g, ' ').slice(0, 120) || null,
    error: document.querySelector('.qj-reader-state-error')?.innerText?.trim()?.slice(0, 150) || null,
  };
  document.querySelector('.qj-rtop-back')?.click();
  await wait(1500);
  const saved = await window.qj.loadData();
  const book = (saved.data?.books || []).find((b) => b.title.includes('概率论'));
  out.cover = book && book.coverUrl ? { len: book.coverUrl.length, prefix: book.coverUrl.slice(0, 34) } : null;
  if (out.cover) {
    out.coverAvg = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 80;
          c.height = 100;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 80, 100);
          const d = ctx.getImageData(0, 0, 80, 100).data;
          let s = 0;
          for (let i = 0; i < d.length; i += 4) s += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
          resolve(+(s / (d.length / 4)).toFixed(1));
        } catch (e) {
          resolve('err ' + e.message);
        }
      };
      img.onerror = () => resolve('img load fail');
      img.src = book.coverUrl;
    });
  }
  out.libCoverImgs = $$('.qj-card .qj-cover-img').length;
  out.libCards = $$('.qj-card').map((c) => c.innerText.replace(/\s+/g, ' ').slice(0, 60));
  return JSON.stringify(out);
})();
