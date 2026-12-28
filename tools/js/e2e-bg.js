(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const $$ = (s) => [...document.querySelectorAll(s)];
  const nav = (label) => {
    const n = $$('.nav-item').find((x) => x.textContent.includes(label));
    if (n) n.click();
    return !!n;
  };

  nav('设置');
  await wait(1200);

  // 点击「重新计算」采样亮度
  const recalc = $$('.content button').find((b) => b.textContent.trim() === '重新计算');
  out.recalcFound = !!recalc;
  if (recalc) recalc.click();
  await wait(2200);
  const pre = await window.qj.loadData();
  out.luminanceAfter = pre.data?.settings?.background?.luminance;
  out.autoContrast = pre.data?.settings?.background?.autoContrast;
  out.previewImg = $$('.content img[src*="qj://media/assets"]').length;

  // 回到首页看背景层
  nav('首页');
  await wait(1200);
  out.bgLayerOn = !!document.querySelector('.bg-layer.on');
  out.bgImgSrc = (document.querySelector('.bg-media') || {}).getAttribute?.('src') || null;
  out.scrimBg = (document.querySelector('.bg-scrim') || {}).style?.background || null;
  return JSON.stringify(out);
})();
