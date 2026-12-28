(async () => {
  const out = {};
  try {
    await navigator.clipboard.writeText('HELLO-CLIP-123');
    out.wrote = true;
  } catch (e) { out.writeErr = String(e && e.message || e); }
  try {
    const c = await window.qj.readClipboard();
    out.read = { text: (c.text || '').slice(0, 100), htmlLen: (c.html || '').length };
  } catch (e) { out.readErr = String(e && e.message || e); }
  try {
    const c2 = await window.qj.readClipboard();
    out.read2 = { text: (c2.text || '').slice(0, 100), htmlLen: (c2.html || '').length };
  } catch (e) { out.readErr2 = String(e && e.message || e); }
  return JSON.stringify(out);
})()
