(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const setVal = (el, v) => { const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const out = {};
  try { const st = await window.qj.runtimeStats(); out.runtimeMissing = st.missingCount; out.comps = st.components.map(c => `${c.key}:${c.ok ? 'ok' : 'no'}`); } catch (e) { out.stErr = String(e); }
  try { const w = await window.qj.scanWallpaperFolder('__default__'); const e = w.entries || []; out.wp = { count: e.length, low: e.filter(x => x.lowRes).length, dyn: e.filter(x => x.name.includes('动态预览')).map(x => x.name.slice(0, 20)) }; } catch (e) { out.wpErr = String(e); }

  document.querySelector('[aria-label="AI 学习助手"]')?.click(); await sleep(500);
  out.aiOpen = !!document.querySelector('.qj-ai-modal');
  out.aiText = (document.querySelector('.qj-ai-modal') || {}).innerText?.slice(0, 500) || '';
  const aiClose = [...document.querySelectorAll('.qj-ai-modal button')].find(b => b.innerText.trim() === '关闭'); if (aiClose) aiClose.click(); await sleep(300);

  document.querySelector('[aria-label="全局搜索"]')?.click(); await sleep(500);
  out.gsOpen = !!document.querySelector('.qj-gs-modal');
  const inp = document.querySelector('.qj-gs-input'); if (inp) { setVal(inp, '普通'); inp.dispatchEvent(new Event('input', { bubbles: true })); }
  await sleep(900);
  out.gsText = (document.querySelector('.qj-gs-modal') || {}).innerText?.slice(0, 1000) || '';
  const gsClose = [...document.querySelectorAll('.qj-gs-modal button')].find(b => b.innerText.trim() === '关闭'); if (gsClose) gsClose.click(); await sleep(300);

  const before = (await window.qj.loadData()).data.notes.length;
  document.querySelector('[aria-label="快速笔记"]')?.click(); await sleep(500);
  out.qnOpen = !!document.querySelector('.qj-quick-note-modal');
  const title = document.querySelector('.qj-quick-title'); const txt = document.querySelector('#qj-quick-note-text');
  if (title) setVal(title, 'v1.1 快速笔记测试');
  if (txt) setVal(txt, '这是通过快速笔记写入的内容\n第二行');
  await sleep(200);
  const saveBtn = [...document.querySelectorAll('.qj-quick-note-modal button')].find(b => b.innerText.includes('保存为笔记')); if (saveBtn) saveBtn.click();
  await sleep(700);
  const after = (await window.qj.loadData()).data.notes.length;
  out.quickNote = { before, after, saved: (await window.qj.loadData()).data.notes[0]?.title };
  return JSON.stringify(out);
})()
