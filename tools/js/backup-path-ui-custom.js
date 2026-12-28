(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('设置'));
  if (nav) nav.click();
  await sleep(700);
  const card = document.querySelector('#qj-sec-data');
  if (card) card.scrollIntoView({ block: 'start' });
  await sleep(400);
  const dChip = [...document.querySelectorAll('.qj-drive')].find(b => b.innerText.startsWith('D'));
  if (dChip) dChip.click();
  await sleep(1400);
  const afterD = await window.qj.getBackupState();
  const activeAfterD = (document.querySelector('.qj-drive.active') || {}).innerText;
  const input = document.querySelector('.qj-path-input');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'D:\\ZStudyCustomBackup');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(150);
  const applyBtn = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === '应用路径');
  if (applyBtn) applyBtn.click();
  await sleep(1200);
  const afterCustom = await window.qj.getBackupState();
  const toastTexts = [...document.querySelectorAll('.toast')].map(t => t.innerText);
  return JSON.stringify({
    afterD: { dir: afterD.dir, drive: afterD.drive, custom: afterD.custom, configuredDir: afterD.configuredDir },
    activeAfterD: activeAfterD,
    afterCustom: { dir: afterCustom.dir, drive: afterCustom.drive, custom: afterCustom.custom, configuredDir: afterCustom.configuredDir },
    activeAfterCustom: (document.querySelector('.qj-drive.active') || {}).innerText || null,
    toastTexts: toastTexts,
    badge: (document.querySelector('#qj-sec-data .qj-card .badge.accent') || {}).innerText,
  });
})()
