(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const clickText = (text, root = document) => {
    const b = [...root.querySelectorAll('button')].find((x) => x.textContent.trim().includes(text));
    if (b) b.click();
    return !!b;
  };

  const before = (await window.qj.loadData()).data?.courses?.length || 0;
  out.before = before;

  $$('.nav-item').find((n) => n.textContent.includes('课程表'))?.click();
  await wait(1000);
  out.openModal = clickText('导入 / 导出');
  await wait(800);
  out.fillSample = clickText('填入 CSV 示例');
  await wait(600);
  const sampleText = ($('.modal textarea') || {}).value?.slice(0, 80) || null;
  out.sampleText = sampleText;

  // 解析并预览
  const parseBtn = $$('.modal-foot button').find((b) => /解析|预览|下一步/.test(b.textContent));
  out.parseBtnText = parseBtn ? parseBtn.textContent.trim() : null;
  if (parseBtn) parseBtn.click();
  await wait(900);
  const modalText = ($('.modal') || {}).innerText || '';
  out.previewText = modalText.slice(0, 300);
  out.conflictMentioned = /冲突/.test(modalText);

  // 确认导入
  const confirmBtn = $$('.modal button').find((b) => /确认导入/.test(b.textContent));
  out.confirmBtnText = confirmBtn ? confirmBtn.textContent.trim() : null;
  if (confirmBtn) {
    confirmBtn.click();
    await wait(1200);
  }
  const after = (await window.qj.loadData()).data?.courses?.length || 0;
  out.after = after;
  out.modalStillOpen = !!$('.modal');
  return JSON.stringify(out);
})();
