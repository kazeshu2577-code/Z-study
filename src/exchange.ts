import JSZip from 'jszip';
import { uid,ymd,fmtTime,DAY_MS,startOfWeek,courseOccursInWeek,minutesOf } from './lib/logic';
import { makeCard } from './study';
import type { Data } from './types';
const clean = (s: string) => s.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 90) || '未命名';
export async function markdown(d: Data) {
  const zip = new JSZip(),
    used = new Set<string>();
  for (const n of d.notes.filter((n) => !n.deletedAt)) {
    let name = clean(n.title);
    if (used.has(name.toLowerCase())) name += '-' + n.id;
    used.add(name.toLowerCase());
    zip.file(name + '.md', n.content);
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
export function anki(d: Data) {
  const field = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replace(/\r?\n/g, '<br>')
      .replaceAll('\t', '    ');
  return (
    '#separator:tab\n#html:true\n#tags column:3\n' +
    d.flashcards
      .filter((c) => !c.archived)
      .map((c) => [field(c.prompt), field(c.answer), (c.subject || '').replace(/\s/g, '_')].join('\t'))
      .join('\n')
  );
}
const stamp = (n: number) => ymd(n).replaceAll('-', '') + 'T' + fmtTime(n).replace(':', '') + '00';
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, '\\$&');
export function ics(d: Data) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Z-study//Desktop 2//ZH'];
  function event(id: string, title: string, start: number, end: number, loc = '', repeat = '') {
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + id + '@zstudy',
      'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'SUMMARY:' + esc(title),
      'DTSTART:' + stamp(start),
      'DTEND:' + stamp(end),
      'LOCATION:' + esc(loc),
    );
    if (repeat === 'daily' || repeat === 'weekly') lines.push('RRULE:FREQ=' + repeat.toUpperCase());
    lines.push('END:VEVENT');
  }
  for (const r of d.reminders) if (!r.done) event(r.id, r.title, r.dueAt, r.dueAt + 1800000, '', r.repeat);
  const tt = d.settings.timetable,
    base = startOfWeek(tt.semesterStart ? new Date(tt.semesterStart + 'T00:00') : Date.now());
  for (const c of d.courses)
    for (let w = 1; w <= Math.min(tt.totalWeeks, 104); w++)
      if (courseOccursInWeek(c, w)) {
        const day = base + ((w - 1) * 7 + c.day - 1) * DAY_MS;
        const a = tt.periods.find((p) => p.index === c.startPeriod),
          b = tt.periods.find((p) => p.index === c.endPeriod);
        if (a && b)
          event(
            c.id + '-' + w,
            c.name,
            day + minutesOf(a.start) * 60000,
            day + minutesOf(b.end) * 60000,
            c.location,
          );
      }
  for (const e of d.exams) {
    const t = +new Date(e.day + 'T09:00');
    event(e.id, '考试 · ' + e.subject, t, t + 3600000);
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
export function parseEvents(text: string) {
  const rows: Data['reminders'] = [];
  for (const block of text
    .replace(/\r?\n[ \t]/g, '')
    .split('BEGIN:VEVENT')
    .slice(1)) {
    const field = (k: string) =>
      block.match(new RegExp('^' + k + '(?:;[^:\\n]*)?:(.*)$', 'mi'))?.[1].trim() || '';
    const t = field('DTSTART').match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?)?(Z)?$/);
    if (!t || !field('SUMMARY')) continue;
    const dueAt = Date.parse(
      t[1] +
        '-' +
        t[2] +
        '-' +
        t[3] +
        'T' +
        (t[4] || '09') +
        ':' +
        (t[5] || '00') +
        ':' +
        (t[6] || '00') +
        (t[7] || ''),
    );
    if (Number.isFinite(dueAt))
      rows.push({
        id: uid('r'),
        title: field('SUMMARY').replace(/\\([,;\\])/g, '$1'),
        note: field('LOCATION'),
        dueAt,
        repeat: field('RRULE') === 'FREQ=DAILY' ? 'daily' : field('RRULE') === 'FREQ=WEEKLY' ? 'weekly' : 'none',
        createdAt: Date.now(),
        kind: 'task',
      });
  }
  return rows;
}
export async function parseFiles(files: File[]) {
  const notes: Data['notes'] = [],
    flashcards: Data['flashcards'] = [],
    reminders: Data['reminders'] = [];
  let bytes = 0;
  function parse(name: string, text: string) {
    bytes += text.length;
    if (bytes > 25000000) throw Error('请分批导入，每批不超过 2500 万字');
    if (/\.(md|markdown)$/i.test(name)) {
      notes.push({
        id: uid('n'),
        folderId: null,
        title: name
          .split('/')
          .pop()!
          .replace(/\.(md|markdown)$/i, ''),
        content: text,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    } else if (/\.ics$/i.test(name)) reminders.push(...parseEvents(text));
    else if (/\.(txt|tsv)$/i.test(name)) {
      const decode = (s: string) =>
        s
          .replace(/<br\s*\/?>/gi, '\n')
          .replaceAll('&lt;', '<')
          .replaceAll('&gt;', '>')
          .replaceAll('&amp;', '&');
      for (const row of text.split(/\r?\n/)) {
        if (row.startsWith('#')) continue;
        const [q, a, tag] = row.split('\t');
        if (q?.trim() && a?.trim()) flashcards.push(makeCard(decode(q), decode(a), undefined, tag || ''));
      }
    }
  }
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      const zip = await JSZip.loadAsync(await f.arrayBuffer());
      for (const entry of Object.values(zip.files))
        if (!entry.dir && /\.(md|markdown)$/i.test(entry.name)) parse(entry.name, await entry.async('string'));
    } else parse(f.name, await f.text());
  }
  return { notes, flashcards, reminders };
}
