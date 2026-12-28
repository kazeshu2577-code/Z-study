(async () => {
  const rt = await window.qj.getRuntime();
  const c = document.createElement('canvas');
  c.width = 900; c.height = 200;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#000'; ctx.font = '44px Arial';
  ctx.fillText('Scanned pages can now be read and translated.', 30, 110);
  const ocr = await window.qj.ocrImage(c.toDataURL('image/png'));
  const tr = await window.qj.translateText({ text: 'Hello world, this is Z-study.', target: 'zh-CN' });
  return JSON.stringify({
    version: rt.appVersion,
    ocr: { ok: ocr.ok, text: ocr.text, error: ocr.error },
    translate: { ok: tr.ok, text: tr.text },
    onboardingOpen: !!document.querySelector('.guide-dialog'),
  });
})()
