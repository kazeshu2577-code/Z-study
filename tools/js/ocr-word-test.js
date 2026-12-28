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
  const results = [];
  // 只框 "faithful" 附近的词（页面相对坐标估计）
  const regions = [
    { name: 'word', x: 0.39, y: 0.418, w: 0.10, h: 0.026 },
    { name: 'phrase', x: 0.26, y: 0.418, w: 0.30, h: 0.026 },
    { name: 'line', x: 0.10, y: 0.418, w: 0.86, h: 0.026 },
  ];
  for (const rg of regions) {
    for (const width of [400, 800, 1400]) {
      const sx = Math.floor(rg.x * canvas.width), sy = Math.floor(rg.y * canvas.height), sw = Math.floor(rg.w * canvas.width), sh = Math.floor(rg.h * canvas.height);
      const c = document.createElement('canvas'); c.width = width; c.height = Math.max(20, Math.round(width * sh / sw));
      const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, c.width, c.height);
      const r = await window.qj.ocrImage(c.toDataURL('image/png'));
      results.push({ rg: rg.name, width, ok: r.ok, err: r.error || null, text: (r.text || '').replace(/\n/g, ' / ').slice(0, 120) });
      await sleep(250);
    }
  }
  return JSON.stringify(results);
})()
