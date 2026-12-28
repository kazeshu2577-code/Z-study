'use strict'
module.exports=function createScheduler({getWindow,showWindow,Notification}){
let lastTickAt=Date.now()
function fmtTime(ts) {
  const d = new Date(ts);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

let schedule = { reminders: [], settings: null };
const lastChecked = new Map();

function occurrencesBetween(r, from, to) {
  const step = r.repeat === 'daily' ? 86400000 : r.repeat === 'weekly' ? 7 * 86400000 : 0;
  if (!step) return r.dueAt >= from && r.dueAt <= to ? [r.dueAt] : [];
  if (to < r.dueAt) return [];
  const out = [];
  let k = Math.max(0, Math.ceil((from - r.dueAt) / step));
  for (let i = 0; i < 5000; i++) {
    const t = r.dueAt + k * step;
    if (t > to) break;
    if (t >= from) out.push(t);
    k++;
  }
  return out;
}

function fireReminder(r, at) {
  const win=getWindow()
  try {
    console.log(`[reminder] fired id=${r.id} at=${at}`);
  } catch {
    /* ignore */
  }
  const settings = schedule.settings || {};
  const notify = settings.reminders ? settings.reminders.notify !== false : true;
  if (notify && Notification.isSupported()) {
    try {
      const n = new Notification({
        title: '⏰ ' + r.title,
        body: r.note ? r.note : `计划时间 ${fmtTime(at)}`,
        silent: false,
      });
      n.on('click', () => showWindow());
      n.show();
    } catch (e) {
      console.warn('[notify] failed', e.message);
    }
  }
  if (win && !win.isDestroyed()) {
    win.webContents.send('reminder:due', { id: r.id, at, title: r.title });
  }
}

function schedulerTick() {
  const now = Date.now();
  for (const r of schedule.reminders || []) {
    if (!r) continue;
    let lc = lastChecked.get(r.id);
    if (lc == null) {
      lastChecked.set(r.id, now);
      continue;
    }
    if (r.done) {
      lastChecked.set(r.id, now);
      continue;
    }
    const occ = occurrencesBetween(r, lc + 1, now);
    lastChecked.set(r.id, now);
    if (!occ.length) continue;
    const at = occ[occ.length - 1];
    if (r.lastFiredAt && at <= r.lastFiredAt) continue;
    fireReminder(r, at);
  }
  lastTickAt = now;
}

function setSchedule(reminders, settings) {
  const now = Date.now();
  const list = Array.isArray(reminders) ? reminders : [];
  const ids = new Set(list.map((r) => r.id));
  for (const id of [...lastChecked.keys()]) if (!ids.has(id)) lastChecked.delete(id);
  for (const r of list) if (!lastChecked.has(r.id)) lastChecked.set(r.id, now);
  schedule = { reminders: list, settings: settings || null };
}

function resumeSchedule(){
      const win=getWindow()
      const to = Date.now();
      const from = lastTickAt || to - 5000;
      lastTickAt = to;
      for (const r of schedule.reminders || []) lastChecked.set(r.id, to);
      if (win && !win.isDestroyed()) {
        win.webContents.send('system:resume', { from, to });
      }
    }


return {schedulerTick,setSchedule,resumeSchedule}
}
