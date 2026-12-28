(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const clickNext = () => { const btns = [...document.querySelectorAll('.guide-nav button')]; const next = btns.find(b => b.innerText.includes('下一步')); if (next) next.click(); };
  for (let i = 0; i < 3; i++) { clickNext(); await sleep(300); }
  await sleep(600);
  const body = document.querySelector('.guide-body');
  return JSON.stringify({
    count: (document.querySelector('.guide-count')||{}).textContent,
    headTitle: (document.querySelector('.guide-head-title')||{}).textContent,
    hasKatex: body ? body.querySelectorAll('.katex').length : 0,
    hasCodeBlock: body ? body.querySelectorAll('.code-block').length : 0,
    hasGuideCode: body ? body.querySelectorAll('.guide-code').length : 0,
    hasDemo: body ? body.querySelectorAll('.guide-demo').length : 0,
    text: body ? body.innerText.slice(0, 500) : '',
  });
})()
