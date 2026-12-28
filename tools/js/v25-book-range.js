(async () => {
  const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, label, timeout = 30000) => {
    const t = Date.now();
    while (Date.now() - t < timeout) {
      try { const v = fn(); if (v) return v; } catch {}
      await wait(300);
    }
    throw Error('timeout ' + label);
  };
  const setVal = (el, val) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const setSelect = (el, val) => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, val);
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  [...document.querySelectorAll('.nav-item')].find((b) => b.innerText.trim().includes('试卷')).click();
  await wait(700);
  const openBtn = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'AI 生成试卷')
    || [...document.querySelectorAll('button')].find((b) => b.innerText.includes('生成第一份试卷'));
  if (!openBtn) throw Error('open generator button missing');
  openBtn.click();
  await until(() => document.querySelector('.modal .paper-gen'), 'generator dialog');

  const select = document.querySelector('.modal select[aria-label="选择出题材料"]');
  const bookOpts = [...select.options].filter((o) => o.value.startsWith('book:'));
  const allBookText = bookOpts.map((o) => o.textContent).join(' | ');
  if (!allBookText.includes('概率论基础')) throw Error('Probability book is not listed: ' + allBookText.slice(0, 300));

  const search = document.querySelector('.modal input[aria-label="搜索笔记或电子书"]');
  if (!search) throw Error('material search input missing');
  setVal(search, '概率论');
  await wait(500);
  const afterSearch = [...select.options].filter((o) => o.value.startsWith('book:')).map((o) => o.textContent).join(' | ');
  if (!afterSearch.includes('概率论基础')) throw Error('search did not keep Probability book');

  const bookOption = [...select.options].find((o) => o.value.startsWith('book:') && o.textContent.includes('概率论基础'));
  setSelect(select, bookOption.value);
  await wait(600);
  const range = await until(() => document.querySelector('.modal .paper-book-range'), 'book range panel');
  const rangeText = range.innerText.slice(0, 360);
  const nums = [...range.querySelectorAll('input[type=number]')];
  if (nums.length !== 2) throw Error('expected start/end inputs, got ' + nums.length);
  const defaults = nums.map((n) => n.value);
  setVal(nums[0], '148');
  setVal(nums[1], '148');
  await wait(150);
  const readBtn = [...range.querySelectorAll('button')].find((b) => b.innerText.includes('读取所选页'));
  if (!readBtn) throw Error('read selected pages button missing');
  readBtn.click();
  await until(() => {
    const m = document.querySelector('.modal textarea.paper-material');
    if (m && m.value.length > 100) return m;
    const err = range.querySelector('.notice.warn');
    if (err && err.innerText.trim()) throw Error(err.innerText.trim());
    return null;
  }, 'book range material', 300000);

  const material = document.querySelector('.modal textarea.paper-material').value;
  const label = document.querySelector('.modal .paper-source-title')?.innerText || '';
  const notice = [...document.querySelectorAll('.modal .notice.accent')].map((n) => n.innerText).join(' | ');
  const reRange = !!document.querySelector('.modal button') && [...document.querySelectorAll('.modal button')].some((b) => b.innerText.includes('改页码'));
  return JSON.stringify({
    bookOpts: bookOpts.length,
    allBookText: allBookText.slice(0, 160),
    searchHit: afterSearch.slice(0, 120),
    defaults,
    rangeText,
    materialLen: material.length,
    label,
    notice: notice.slice(0, 260),
    hasIndex: material.includes('指数分布'),
    reRange,
  });
})();
