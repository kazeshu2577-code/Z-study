(async () => {
  const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));
  const click = async (text, root = document) => {
    const btn = [...root.querySelectorAll('button')].find((b) => b.innerText.trim().includes(text));
    if (!btn) throw Error('missing button: ' + text);
    btn.click();
    await wait(400);
  };
  const until = async (fn, label, timeout = 120000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = fn();
      if (v) return v;
      await wait(500);
    }
    throw Error('timeout waiting for ' + label);
  };
  const setSelect = (el, val) => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, val);
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const setInput = (el, val) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  // 1. 打开新的「试卷」页
  const nav = [...document.querySelectorAll('.nav-item')].find((b) => b.innerText.trim().includes('试卷'));
  if (!nav) throw Error('试卷 nav missing');
  nav.click();
  await wait(700);
  if (!document.querySelector('.papers-page')) throw Error('papers page missing');
  const initialCards = document.querySelectorAll('.paper-card').length;

  // 2. 从试卷中心点 AI 生成试卷 → 选笔记
  await click('AI 生成试卷', document);
  await until(() => document.querySelector('.modal'), 'exam dialog');
  const picker = document.querySelector('select[aria-label="选择出题材料"]');
  if (!picker) throw Error('source picker missing');
  const opts = [...picker.options].map((o) => o.value).filter(Boolean);
  const noteOpt = opts.find((v) => v.startsWith('note:'));
  if (!noteOpt) throw Error('no note option: ' + JSON.stringify(opts.slice(0, 5)));
  setSelect(picker, noteOpt);
  await wait(700);
  const material = document.querySelector('.modal textarea.paper-material');
  if (!material || material.value.length < 100) throw Error('material not loaded');
  const materialLen = material.value.length;

  // 3. 题量 6、标准、自动、30 分钟 → 生成
  const opts4 = [...document.querySelectorAll('.paper-gen-options select')];
  if (opts4.length !== 4) throw Error('gen option selects: ' + opts4.length);
  setSelect(opts4[0], '6');
  setSelect(opts4[1], '标准');
  setSelect(opts4[2], 'auto');
  setSelect(opts4[3], '30');
  await wait(200);
  await click('生成试卷', document.querySelector('.modal'));
  await until(() => document.querySelector('.modal .paper-edit'), 'AI draft editor', 180000);
  const qCount = document.querySelectorAll('.modal .paper-q-edit').length;
  const titleVal = document.querySelector('.modal .paper-edit-meta input')?.value || '';
  if (qCount < 1) throw Error('no generated questions');

  // 4. 保存到试卷中心
  await click('保存到试卷中心', document.querySelector('.modal'));
  await until(() => !document.querySelector('.modal') && document.querySelector('.paper-card'), 'saved paper card', 15000);
  const savedCards = document.querySelectorAll('.paper-card').length;
  const title = document.querySelector('.paper-card-title')?.innerText || '';

  // 5. 进入试卷 → 开始答题 → 全部作答
  await click('进入试卷', document.querySelector('.paper-card'));
  await wait(500);
  if (!document.querySelector('.paper-detail-hero')) throw Error('detail hero missing');
  await click('开始答题');
  await wait(500);
  const qs = [...document.querySelectorAll('.paper-question')];
  if (qs.length !== qCount) throw Error('answer questions mismatch ' + qs.length + '/' + qCount);
  for (const q of qs) {
    const opt = q.querySelector('.paper-option');
    if (opt) { opt.click(); await wait(40); continue; }
    const fill = q.querySelector('.paper-fill-input');
    if (fill) { setInput(fill, '测试答案'); await wait(40); continue; }
    const essay = q.querySelector('.paper-essay-input');
    if (essay) { setInput(essay, '这是测试作答的过程和结论。'); await wait(40); }
  }
  await wait(300);
  await click('交卷', document.querySelector('.paper-exam-bar'));
  await until(() => document.querySelector('.paper-result-hero'), 'result page', 15000);
  const scoreText = document.querySelector('.paper-score-big')?.innerText || '';
  const resultQs = document.querySelectorAll('.paper-result-q').length;

  // 6. 主观题自评：把第一个自评输入框改成 1
  const self = document.querySelector('.paper-self-score input');
  let selfSet = false;
  if (self) {
    setInput(self, '1');
    await wait(500);
    selfSet = document.querySelector('.paper-score-big')?.innerText !== scoreText;
  }

  // 7. 返回 → 错题回顾标签
  await click('返回试卷概览');
  await wait(400);
  await click('返回试卷列表');
  await wait(500);
  const wrongTab = [...document.querySelectorAll('.papers-tabs button')].find((b) => b.innerText.includes('错题回顾'));
  let wrongCount = 0;
  if (wrongTab) {
    wrongTab.click();
    await wait(500);
    wrongCount = document.querySelectorAll('.paper-wrong-card').length;
  }

  return JSON.stringify({
    initialCards,
    sourceNoteOption: noteOpt.slice(0, 22),
    materialLen,
    qCount,
    titleVal,
    savedCards,
    title,
    scoreText,
    resultQs,
    selfSet,
    wrongCount,
    page: document.body.innerText.includes('试卷中心') ? 'ok' : 'unknown',
  });
})();
