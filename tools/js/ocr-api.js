(async () => {
  const makeImg = (lines, font) => {
    const c = document.createElement('canvas');
    c.width = 1000; c.height = 380;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#111111';
    ctx.font = font;
    lines.forEach((l, i) => ctx.fillText(l, 30, 60 + i * 60));
    return c.toDataURL('image/png');
  };
  const en = makeImg([
    'Reading foreign literature becomes much easier',
    'when you can translate a sentence or an entire page.',
    'Practice makes perfect. Keep reading every day.',
  ], '30px Arial');
  const zh = makeImg([
    '第一段：专注让学习更高效。',
    '第二段：笔记帮助我们把知识变成自己的。',
    '第三段：间隔复习让记忆更长久。',
  ], '32px Microsoft YaHei');
  const r1 = await window.qj.ocrImage(en);
  const r2 = await window.qj.ocrImage(zh);
  const r3 = await window.qj.ocrImage('data:image/png;base64,AAAA');
  const r4 = await window.qj.ocrImage('not-a-data-url');
  return JSON.stringify({
    en: { ok: r1.ok, text: (r1.text || '').slice(0, 200), error: r1.error },
    zh: { ok: r2.ok, text: (r2.text || '').slice(0, 200), error: r2.error },
    badData: r3, notDataUrl: r4,
  });
})()
