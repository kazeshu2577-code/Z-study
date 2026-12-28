(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (fn, timeout = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { try { const v = fn(); if (v) return v; } catch {} await sleep(150); } return null; };
  const rows = [
    ['第1-2节', '高等数学<br>李老师<br>1-16周<br>教三201', '', '线性代数<br>周老师<br>1-16周<br>教三105', '', '', '', ''],
    ['第3-4节', '', '大学英语<br>陈老师<br>1-16周<br>外语楼305', '', '形势与政策<br>郑老师<br>1-15周(单)<br>教二101', '', '', ''],
    ['第5-6节', '', '', '', '', '', '数据结构<br>王老师<br>1-16周<br>计算机楼401', ''],
  ];
  const dayHead = ['节次', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
  const html = '<table id="kbtable"><tr>' + dayHead.map(h => `<th>${h}</th>`).join('') + '</tr>' +
    rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</table>';
  const text = [dayHead.join('\t'), ...rows.map(r => r.join('\t'))].join('\n');
  const out = { htmlLen: html.length };
  try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]); out.clipWrite = 'html'; }
  catch (e) { out.clipErr = String(e && e.message || e); try { await navigator.clipboard.writeText(text); out.clipWrite = 'text'; } catch (e2) { out.clipErr2 = String(e2 && e2.message || e2); } }
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('课程表'));
  if (nav) nav.click(); await sleep(700);
  const ieBtn = [...document.querySelectorAll('button')].find(b => b.innerText.includes('导入 / 导出'));
  out.ieBtn = !!ieBtn; if (ieBtn) ieBtn.click();
  await waitFor(() => document.querySelector('.tt-ie-body'), 5000); await sleep(500);
  const jwBtn = [...document.querySelectorAll('button')].find(b => b.innerText.includes('读取剪贴板并识别课表'));
  out.jwBtn = !!jwBtn; if (jwBtn) jwBtn.click();
  await waitFor(() => document.querySelector('.tt-preview') || document.querySelector('.tt-jw-msg'), 10000);
  await sleep(500);
  out.preview = !!document.querySelector('.tt-preview');
  out.msg = (document.querySelector('.tt-jw-msg') || {}).innerText || '';
  out.previewText = (document.querySelector('.tt-preview') || {}).innerText?.slice(0, 700) || '';
  const confirmBtn = [...document.querySelectorAll('button')].find(b => b.innerText.includes('确认导入'));
  out.confirmBtn = confirmBtn ? confirmBtn.innerText.trim() : '';
  if (confirmBtn) { confirmBtn.click(); await sleep(1200); }
  out.pageSub = (document.querySelector('.page-sub') || {}).innerText || '';
  const d = await window.qj.loadData();
  out.courses = (d.data?.courses || []).map(c => `${c.name}|${c.day}|${c.startPeriod}-${c.endPeriod}|${c.weeksStart}-${c.weeksEnd}|${c.parity}|${c.teacher || ''}|${c.location || ''}`);
  return JSON.stringify(out);
})()
