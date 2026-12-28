(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const out = {};
  out.engine = localStorage.getItem('qj-speech-engine');
  out.workerAtStart = (await window.qj.voiceCloneStatus()).workerReady;
  const t0 = Date.now();
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('电子书'))?.click();
  await sleep(800);
  out.workerRightAfterBooks = (await window.qj.voiceCloneStatus()).workerReady;
  let ready = false;
  while (Date.now() - t0 < 60000) { if ((await window.qj.voiceCloneStatus()).workerReady) { ready = true; break; } await sleep(500); }
  out.workerReadyAfterMs = ready ? Date.now() - t0 : null;
  return JSON.stringify(out);
})()
