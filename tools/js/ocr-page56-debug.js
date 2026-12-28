(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(200); } return null; };
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'));
  if (nav) nav.click(); await sleep(700);
  window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: 'b_79bc96960719' } }));
  await waitFor(() => document.querySelector('.qj-reader'), 8000);
  await waitFor(() => document.querySelector('.qj-pdf-scroll'), 15000);
  await sleep(1200);
  const input = document.querySelector('.qj-pageinput');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, '56'); input.dispatchEvent(new Event('input', { bubbles: true })); await sleep(120);
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(2400);
  const canvas = document.querySelector('.qj-pdf-canvas');
  const out = { dims: [canvas.width, canvas.height] };
  const sx = Math.floor(0.10 * canvas.width), sy = Math.floor(0.405 * canvas.height), sw = Math.floor(0.85 * canvas.width), sh = Math.floor(0.05 * canvas.height);
  const c = document.createElement('canvas'); c.width = 1700; c.height = Math.round(1700 * sh / sw);
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/png');
  out.urlLen = url.length;
  // 检查像素是否全白
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  let dark = 0; for (let i = 0; i < px.length; i += 4 * 97) { if (px[i] < 128) dark++; }
  out.darkSamples = dark;
  const r = await window.qj.ocrImage(url);
  out.result = { ok: r.ok, lang: r.lang, error: r.error, text: (r.text || '').slice(0, 400) };
  return JSON.stringify(out);
})()
