// node tools/smoke.mjs --name expressions47 --jsfile test/expressions47.js --wait 1400
(async () => {
  const q = (s) => document.querySelector(s);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const check = (ok, reason) => {
    if (!ok) throw Error(reason);
  };
  async function until(read, reason, timeout = 3500) {
    const end = performance.now() + timeout;
    do {
      const value = read();
      if (value) return value;
      await wait(24);
    } while (performance.now() < end);
    throw Error(reason);
  }

  // The settings portrait is a separate, always static copy of the character.
  const scene = () => q('.whale-pet .whale-scene');
  const action = (name) => until(() => scene()?.dataset.action === name, 'missing pose: ' + name);
  const click = (detail) => q('.whale-pet').dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
  const running = () =>
    scene()
      .getAnimations({ subtree: true })
      .filter((a) => a.playState === 'running');
  const voice = /语音|声音|音量|试听|静音|播报/;
  const played = [];
  const onPlay = (e) => {if (q('.whale-ui')?.contains(e.target) && !e.target.muted) played.push(e.target);};
  const start = performance.now();
  q('[data-nav=settings]').click();
  const section = await until(() => q('#qj-sec-companion'), 'missing companion settings');
  const range = section.querySelector('input[type=range]');
  const reduced = [...section.querySelectorAll('.qj-row')]
    .find((row) => row.querySelector('.qj-row-label')?.textContent === '减少动效')
    ?.querySelector('input[type=checkbox]');
  check(range && reduced && scene(), 'expected visible companion and controls');
  const originalSize = range.value;
  const originalMotion = reduced.checked;
  const systemStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function resize(value) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(range, value);
    range.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function reduce(value) {
    if (reduced.checked !== value) reduced.click();
  }
  document.addEventListener('play', onPlay, true);
  try {
    check(!voice.test(section.innerText), 'companion voice settings returned');
    reduce(false);
    resize(300);
    const height = Math.min(588, innerHeight - 40, ((innerWidth - 44) * 990) / 1060);
    await until(() => {
      const rect = q('.whale-pet').getBoundingClientRect();
      return +range.value === 300 && Math.abs(rect.height - height) < 1;
    }, '300% size did not render');
    const canvas = scene().querySelector('.whale-mesh-canvas');
    check(canvas, 'missing fallback stage');
    const visible = () => {
      const ctx = canvas.getContext('2d');
      return canvas.width && canvas.height &&
        ctx.getImageData(Math.round(canvas.width*.39), Math.round(canvas.height*.17),
          Math.max(1,Math.floor(canvas.width*.2)),Math.max(1,Math.floor(canvas.height*.45)))
          .data.some((v,i)=> i%4===3 && v>40);
    };
    const choose=async (title) => {
      q('.whale-pet').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
      const menu=await until(()=>q('.whale-menu'),'missing companion menu');
      check(!voice.test(menu.innerText),'companion voice menu returned');
      await action('curious');
      const button=[...menu.querySelectorAll('.whale-action-chip')].find(b=>b.textContent.trim()===title);
      check(button,'missing '+title);
      button.click();
    };
    await choose('陪我读书');
    await action('read');
    let frames=0;
    if(!systemStill){
      const video=await until(()=>q('.whale-pet .whale-video-slot.active'),'no decoded reading video');
      check(video.muted&&video.videoWidth===512,'invalid video');
      const startTime=video.currentTime;
      await until(()=>video.currentTime>startTime+.1,'playback stalled');
      frames=video.getVideoPlaybackQuality().totalVideoFrames;
      await until(()=>frames>0||video.currentTime>startTime+.2,'no decoded frame');
      video.dispatchEvent(new Event('error'));
      await until(()=>scene().dataset.engine==='mesh2d'&&visible(),'broken video did not fall back');
      await choose('撒花庆祝');
      await action('celebrate');
      await until(()=>q('.whale-pet .whale-video-slot.active')?.currentSrc.includes('celebrate'),'no celebration');
    }
    click(3);
    await action('shy');
    await until(visible,'empty canvas');
    check(scene().querySelector('.whale-mesh-canvas') === canvas,'fallback stage remounted');
    reduce(true);
    await until(()=>scene().dataset.still==='true'&&!running().length,'animations still running');
    click(2);
    await action('stats');
    await wait(300);
    check(!running().length&&q('.whale-numbers')&&!q('.whale-pet video'),'static mode must keep interactions and stop playback');
    const ctx=canvas.getContext('2d');
    let count=0;
    const draw=ctx.drawImage;
    try{
      ctx.drawImage=function(...args){ count++; return draw.apply(this,args) };
      await wait(220);
      check(count===0,'static stage keeps redrawing');
    }finally{delete ctx.drawImage}
    const audioFiles = performance
      .getEntriesByType('resource')
      .filter((r) => r.startTime >= start && /\/whale\/.*\.(ogg|mp3|wav|m4a)([?#]|$)/i.test(r.name));
    check(!audioFiles.length && !played.length && !q('.whale-ui audio'), 'unexpected audio playback or load');
    return { percent: 300, frames, systemStill, reducedMotion: true, audio: false };
  } finally {
    document.removeEventListener('play', onPlay, true);
    q('.whale-title button')?.click();
    resize(originalSize);
    reduce(originalMotion);
    await wait(550);
    q('[data-nav=home]').click();
    await wait(250);
  }
})().catch(e=>({ok:false,error:String(e),stack:e.stack,pose:document.querySelector('.whale-pet .whale-scene')?.dataset.action}));
