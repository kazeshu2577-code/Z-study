(async () => {
  const rt = await window.qj.getRuntime();
  const c = document.createElement('canvas');
  c.width = 1000; c.height = 160; const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = '#000'; ctx.font = '44px Arial';
  ctx.fillText('Box selection OCR works.', 30, 95);
  const ocr = await window.qj.ocrImage(c.toDataURL('image/png'));
  return JSON.stringify({ version: rt.appVersion, ocrOk: ocr.ok, ocrText: ocr.text, onboardingOpen: !!document.querySelector('.guide-dialog') });
})()
