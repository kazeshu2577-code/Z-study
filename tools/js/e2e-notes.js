(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const setVal = (el, value) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const modalClick = async (text) => {
    const b = $$('.modal-foot button').find((x) => x.textContent.trim() === text);
    if (b) b.click();
    await wait(800);
    return !!b;
  };

  const nav = [...document.querySelectorAll('.nav-item')].find((n) => n.textContent.includes('笔记'));
  if (nav) nav.click();
  await wait(900);

  // 新建笔记
  const btnNew = $$('.content button').find((b) => b.getAttribute('aria-label') === '新建笔记' || b.textContent.trim() === '新建');
  out.newClicked = !!btnNew;
  if (btnNew) btnNew.click();
  await wait(900);

  // 填写标题与正文
  const title = $('.qj-title-input');
  const ta = $('.qj-textarea');
  out.editorFound = !!title && !!ta;
  const marker = 'E2E 自动化测试 ' + Date.now();
  const noteTitle = 'E2E 测试-' + String(Date.now() % 100000);
  if (title) setVal(title, noteTitle);
  await wait(120);
  if (ta) setVal(ta, '# E2E 测试\n\n自动化写入：**加粗**、==高亮==、$E=mc^2$、[红]红字[/红]。\n\n- 条目一\n- 条目二\n\n' + marker);
  await wait(1400);

  const saved = await window.qj.loadData();
  const d = saved.data || {};
  const note = (d.notes || []).find((n) => (n.content || '').includes(marker));
  out.savedNote = note ? { id: note.id, title: note.title, hasMarker: (note.content || '').includes(marker), deletedAt: note.deletedAt || null } : null;

  await wait(300);
  out.preview = { mdBody: $$('.md-body').length, katex: $$('.katex').length, mark: $$('.md-body mark').length, color: $$('.md-color').length };

  // 搜索过滤
  const search = $$('.content input').find((i) => (i.getAttribute('placeholder') || '').includes('搜索标题'));
  if (search) {
    setVal(search, 'E2E');
    await wait(500);
    out.searchListHasE2E = ($('.content') || {}).innerText?.includes(noteTitle);
    out.searchListHasOther = ($('.content') || {}).innerText?.includes('Markdown 与公式速查');
    setVal(search, '');
    await wait(400);
  }

  // 移到回收站（需确认）
  if (note) {
    const delBtn = $$('.content button').find((b) => {
      const a = b.getAttribute('aria-label') || '';
      return a.includes('回收站') && a.includes(noteTitle);
    });
    out.trashClicked = !!delBtn;
    if (delBtn) {
      delBtn.click();
      await wait(500);
      out.confirmDialogShown = !!$('.modal');
      out.trashConfirmed = await modalClick('移到回收站');
    }
    await wait(600);
    const s2 = await window.qj.loadData();
    const n2 = ((s2.data || {}).notes || []).find((n) => n.id === note.id);
    out.inTrash = !!(n2 && n2.deletedAt);

    // 打开回收站
    const trashBtn = $$('.content button').find((b) => (b.getAttribute('title') || '') === '打开回收站' || (b.textContent || '').trim().startsWith('回收站'));
    out.trashPanelClicked = !!trashBtn;
    if (trashBtn) trashBtn.click();
    await wait(700);
    out.trashPanelHasNote = ($('.content') || {}).innerText?.includes(noteTitle);

    // 恢复
    const restoreBtn = $$('.content button').find((b) => {
      const t = (b.getAttribute('title') || '') + (b.getAttribute('aria-label') || '') + b.textContent;
      return /恢复/.test(t);
    });
    out.restoreClicked = !!restoreBtn;
    if (restoreBtn) {
      restoreBtn.click();
      await wait(700);
      const mb = $$('.modal-foot button').find((x) => /恢复|确定/.test(x.textContent));
      if (mb) {
        mb.click();
        await wait(700);
      }
    }
    const s3 = await window.qj.loadData();
    const n3 = ((s3.data || {}).notes || []).find((n) => n.id === note.id);
    out.restored = !!(n3 && !n3.deletedAt);
  }
  return JSON.stringify(out);
})();
