(async () => {
  const rt = await window.qj.getRuntime();
  const tr = await window.qj.translateText({ text: 'Reading foreign literature is easier with translation.', target: 'zh-CN' });
  const voices = speechSynthesis.getVoices().map(v => v.lang + ':' + v.name);
  return JSON.stringify({
    version: rt.appVersion,
    translate: { ok: tr.ok, provider: tr.provider, text: tr.text, error: tr.error },
    hasSpeech: typeof speechSynthesis !== 'undefined',
    voices: voices.slice(0, 5),
    onboardingOpen: !!document.querySelector('.guide-dialog'),
    booksCount: document.body.innerText.includes('概率论基础'),
  });
})()
