(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const nav = [...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('设置'));
  if (nav) nav.click();
  await sleep(700);
  const card = document.querySelector('#qj-sec-data');
  if (card) card.scrollIntoView({ block: 'start' });
  await sleep(400);
  const cChip = [...document.querySelectorAll('.qj-drive')].find(b => b.innerText.startsWith('C'));
  if (cChip) cChip.click();
  await sleep(1500);
  const st = await window.qj.getBackupState();
  const toastTexts = [...document.querySelectorAll('.toast')].map(t => t.innerText);
  return JSON.stringify({ st: { dir: st.dir, configuredDir: st.configuredDir, drive: st.drive, custom: st.custom, availableDrives: st.availableDrives }, toastTexts, active: (document.querySelector('.qj-drive.active') || {}).innerText });
})()
