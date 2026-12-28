(async () => {
  const out = {};
  try { const items = await navigator.clipboard.read(); out.n = items.length; out.types = items.map(i => i.types); for (const it of items) { if (it.types.includes('text/html')) out.htmlLen = (await (await it.getType('text/html')).text()).length; if (it.types.includes('text/plain')) out.textLen = (await (await it.getType('text/plain')).text()).length; } } catch (e) { out.err = String(e && e.message || e); }
  return JSON.stringify(out);
})()
