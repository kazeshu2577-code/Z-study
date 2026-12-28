(async () => {
  const make = (size) => {
    const c = document.createElement('canvas');
    c.width = size * 36; c.height = size * 9;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#000000';
    ctx.font = `${size}px Arial`;
    const lines = [
      'Reading foreign literature becomes much easier',
      'when you can translate a sentence or an entire page.',
      'Practice makes perfect. Keep reading every day.',
    ];
    lines.forEach((l, i) => ctx.fillText(l, size * 0.8, size * (2 + i * 2)));
    return c.toDataURL('image/png');
  };
  const out = {};
  for (const size of [30, 42, 60]) {
    const r = await window.qj.ocrImage(make(size));
    out['s' + size] = { ok: r.ok, text: (r.text || '').replace(/\n/g, ' | ').slice(0, 260), error: r.error };
  }
  return JSON.stringify(out);
})()
