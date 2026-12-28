(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  // 首页应出现错过提醒的提示
  await wait(500);
  out.homeNotice = (document.querySelector('.notice.warn') || {}).innerText?.replace(/\s+/g, ' ').slice(0, 120) || null;
  $$('.nav-item').find((n) => n.textContent.includes('提醒'))?.click();
  await wait(1200);
  const content = ($('.content') || {}).innerText || '';
  out.hasMissedTitle = content.includes('错过的测试提醒');
  out.hasMissedSection = /已错过|错过/.test(content);
  out.missedCardCount = $$('[data-state="missed"]').length;
  out.missedText = (document.querySelector('[data-state="missed"]') || {}).innerText?.replace(/\s+/g, ' ').slice(0, 160) || null;

  const saved = await window.qj.loadData();
  const r = (saved.data?.reminders || []).find((x) => x.id === 'r_missed_test');
  out.persistedMissed = r ? { missed: r.missed, lastFiredAt: r.lastFiredAt ? 'set' : null } : null;

  // 点击「知道了」
  const ack = document.querySelector('[data-rem-action="ack"]');
  out.ackFound = !!ack;
  if (ack) {
    ack.click();
    await wait(900);
    const s2 = await window.qj.loadData();
    const r2 = (s2.data?.reminders || []).find((x) => x.id === 'r_missed_test');
    out.afterAckMissed = r2 ? !!r2.missed : null;
    out.missedCardCountAfter = $$('[data-state="missed"]').length;
  }
  return JSON.stringify(out);
})();
