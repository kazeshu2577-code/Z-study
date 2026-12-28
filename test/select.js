(async () => {
  const wait = (n = 270) => new Promise((r) => setTimeout(r, n));
  const click = async (name, root = document) => {
    const b = [...root.querySelectorAll('button')].find((b) => b.innerText.trim().startsWith(name));
    if (!b || b.disabled) throw Error(name + ' missing ' + document.body.innerText.slice(-300));
    b.click();
    await wait();
  };
  const names = await window.qj.englishVoices();
  const wav = await window.qj.englishSpeech('The limit is zero.', names[0], 1);
  if (!wav.startsWith('UklGR')) throw Error('english native bridge');
  await click('PDF Sample');
  await wait(2000);
  const span =
    document.querySelector('.qj-pdf-textlayer span[role=presentation]') ||
    document.querySelector('.qj-pdf-textlayer span');
  if (!span) throw Error('missing pdf text');
  const sel = window.getSelection(),
    range = document.createRange();
  range.selectNodeContents(span);
  sel.removeAllRanges();
  sel.addRange(range);
  span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  await wait();
  await click('AI 解释', document.querySelector('.qj-selpop') || document);
  if (
    !document.querySelector('.qj-ai-modal .ai-material')?.value.includes(span.textContent.trim()) ||
    !document.querySelector('.qj-ai-modal .qj-ai-input')?.value.includes('解释')
  )
    throw Error('AI selection source wrong');
  document.querySelector('.qj-ai-modal [aria-label=关闭]').click();
  await wait();
  document.querySelector('button[title^=框选识别]').click();
  await wait();
  const layer = document.querySelector('.qj-pdf-area-layer'),
    r = span.getBoundingClientRect();
  const fire = (target, type, x, y) =>
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }));
  fire(layer, 'mousedown', r.left - 2, r.top - 2);
  await wait();
  fire(window, 'mousemove', r.right + 2, r.bottom + 3);
  await wait();
  fire(window, 'mouseup', r.right + 2, r.bottom + 3);
  await wait();
  const pop = document.querySelector('.qj-area-pop');
  if (!pop?.innerText.includes('公式朗读')) throw Error('no formula action');
  await click('AI 解释', pop);
  for (let i = 0; i < 45 && !document.querySelector('.qj-ai-modal'); i++) await wait(320);
  const result = document.querySelector('.qj-ai-modal .ai-material')?.value;
  if (!result || !result.includes(span.textContent.trim()))
    throw Error('No OCR result ' + document.body.innerText.slice(-240));
  return { names, wav: wav.length, source: span.innerText, ocr: result };
})();
