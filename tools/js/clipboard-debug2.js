(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const a = await window.qj.readClipboard();
  await sleep(400);
  const b = await window.qj.readClipboard();
  return JSON.stringify({ a: { text: (a.text || '').slice(0, 100), htmlLen: (a.html || '').length }, b: { text: (b.text || '').slice(0, 100), htmlLen: (b.html || '').length } });
})()
