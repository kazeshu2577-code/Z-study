(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('设置'));
  if (nav) nav.click();
  await sleep(700);
  const card = document.querySelector('#qj-sec-data');
  if (card) card.scrollIntoView({ block: 'start' });
  await sleep(400);
  const before = await window.qj.getBackupState();
  const driveButtons = [...document.querySelectorAll('.qj-drive')].map(b => b.innerText.replace(/\n/g, ' | '));
  const input = document.querySelector('.qj-path-input');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'E:\\Z-study\\Backups');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(150);
  const applyBtn = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === '应用路径');
  if (applyBtn) applyBtn.click();
  await sleep(900);
  const toastTexts = [...document.querySelectorAll('.toast')].map(t => t.innerText);
  const after = await window.qj.getBackupState();
  const hint = (document.querySelector('.qj-backup-custom-hint') || {}).innerText || '';
  return JSON.stringify({
    before: before, driveButtons: driveButtons, toastTexts: toastTexts,
    after: { dir: after.dir, configuredDir: after.configuredDir, drive: after.drive, custom: after.custom, availableDrives: after.availableDrives },
    hint: hint,
    activeDrive: (document.querySelector('.qj-drive.active') || {}).innerText,
  });
})()
