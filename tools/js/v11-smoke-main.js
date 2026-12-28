(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const out = {};
  out.homeStats = !!document.querySelector('.qj-study-stats');
  out.barCount = document.querySelectorAll('.qj-ss-col').length;
  out.homeText = (document.querySelector('.content') || {}).innerText?.slice(0, 500) || '';
  [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('课程表'))?.click(); await sleep(800);
  out.nextClass = (document.querySelector('.tt-next-class') || {}).innerText || null;
  try {
    const st = await window.qj.runtimeStats();
    out.runtime = { items: st.items.length, missing: st.missingCount, comps: st.components.map(c => `${c.key}:${c.ok ? 'ok' : 'no'}`), cleanable: st.cleanable, total: st.items[0].size, dshFrames: st.dshFrames };
  } catch (e) { out.runtimeErr = String(e && e.message || e); }
  try {
    const w = await window.qj.scanWallpaperFolder('__default__');
    const e = w.entries || [];
    out.wp = { count: e.length, low: e.filter(x => x.lowRes).length, dyn: e.filter(x => x.name.includes('动态预览')).length, dynamicNames: e.filter(x => x.name.includes('动态预览')).map(x => x.name.slice(0, 20)), first: e[0] && e[0].name };
  } catch (e) { out.wpErr = String(e && e.message || e); }
  return JSON.stringify(out);
})()
