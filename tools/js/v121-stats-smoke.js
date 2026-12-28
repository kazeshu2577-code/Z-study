(async () => {
  const out = {};
  out.workerAtStart = (await window.qj.voiceCloneStatus()).workerReady;
  const sc = document.querySelector('[data-scene-status]');
  out.scene = { status: sc?.getAttribute('data-scene-status'), paused: sc?.getAttribute('data-scene-paused'), canvas: (() => { const c=sc?.querySelector('canvas'); return c ? c.width+'x'+c.height : null; })() };
  const t = Date.now(); const st = await window.qj.runtimeStats(); out.ms1 = Date.now() - t; out.items = st.items.length; out.cleanable = st.cleanable;
  const t2 = Date.now(); await window.qj.runtimeStats(); out.ms2 = Date.now() - t2;
  const qs = await window.qj.runtimeQuickStatus(); out.missing = qs.missingCount;
  return JSON.stringify(out);
})()
