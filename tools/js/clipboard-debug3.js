(async () => {
  const out = {};
  try { out.navText = await navigator.clipboard.readText(); } catch (e) { out.navTextErr = String(e && e.message || e); }
  try { const items = await navigator.clipboard.read(); out.navItems = items.length; out.navTypes = items.map(i => i.types); } catch (e) { out.navReadErr = String(e && e.message || e); }
  try { const p = await navigator.clipboard.readText(); out.navText2 = p; } catch (e) { out.navTextErr2 = String(e && e.message || e); }
  try { const c = await window.qj.readClipboard(); out.main = { t: c.text, h: (c.html || '').length }; } catch (e) { out.mainErr = String(e && e.message || e); }
  return JSON.stringify(out);
})()
