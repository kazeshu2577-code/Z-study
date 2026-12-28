(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const hasSpeech = typeof speechSynthesis !== 'undefined';
  const hasUtter = typeof SpeechSynthesisUtterance !== 'undefined';
  await sleep(600);
  let voices = [];
  try { voices = speechSynthesis.getVoices().map(v => v.lang + ':' + v.name); } catch (e) { voices = ['ERR ' + e.message]; }
  return JSON.stringify({ hasSpeech, hasUtter, count: voices.length, voices: voices.slice(0, 12) });
})()
