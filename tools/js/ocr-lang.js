(async () => {
  const c = document.createElement('canvas'); c.width = 1000; c.height = 160;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = '#000'; ctx.font = '44px Arial';
  ctx.fillText('Windows OCR engine selection test.', 30, 95);
  const r = await window.qj.ocrImage(c.toDataURL('image/png'));
  return JSON.stringify({ ok: r.ok, lang: r.lang, text: r.text, error: r.error });
})()
