(async () => {
  const out = {};
  out.short = await window.qj.translateText({ text: 'The quick brown fox jumps over the lazy dog.', target: 'zh-CN' });
  await new Promise(r => setTimeout(r, 1600));
  const longEn = Array.from({ length: 26 }, (_, i) => `Sentence ${i + 1}: Online translation is useful for reading foreign literature.`).join(' ');
  const t0 = Date.now();
  out.long = await window.qj.translateText({ text: longEn, target: 'zh-CN' });
  out.longMs = Date.now() - t0;
  await new Promise(r => setTimeout(r, 1600));
  out.zhToEn = await window.qj.translateText({ text: '专注让学习更高效。', target: 'en' });
  out.empty = await window.qj.translateText({ text: '   ', target: 'zh-CN' });
  return JSON.stringify({
    short: { ok: out.short.ok, provider: out.short.provider, text: out.short.text, error: out.short.error },
    long: { ok: out.long.ok, provider: out.long.provider, len: (out.long.text || '').length, head: (out.long.text || '').slice(0, 70), error: out.long.error },
    longMs: out.longMs,
    zhToEn: { ok: out.zhToEn.ok, provider: out.zhToEn.provider, text: out.zhToEn.text, error: out.zhToEn.error },
    empty: out.empty,
  });
})()
