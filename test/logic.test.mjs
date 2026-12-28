import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const L = require('../build/test-out/lib/logic.js');

const DAY = 86400000;
const base = new Date(2026, 11, 14, 9, 0, 0).getTime(); // 2026-12-14 09:00 本地时间（周一）

test('weekNumber 以学期开始周为第 1 周', () => {
  const start = '2026-12-14'; // 周一
  assert.equal(L.weekNumber(start, base), 1);
  assert.equal(L.weekNumber(start, base + 7 * DAY), 2);
  assert.equal(L.weekNumber(start, base + 14 * DAY), 3);
  assert.equal(L.weekNumber(start, base - 7 * DAY), 0);
  assert.equal(L.weekNumber(undefined, base), 1);
});

test('weekdayIndex 1=周一 … 7=周日', () => {
  assert.equal(L.weekdayIndex(base), 1);
  assert.equal(L.weekdayIndex(base + 6 * DAY), 7);
});

test('weeksOverlap 处理周次范围与单双周', () => {
  assert.equal(L.weeksOverlap({ start: 1, end: 16, parity: 'all' }, { start: 8, end: 12, parity: 'all' }), true);
  assert.equal(L.weeksOverlap({ start: 1, end: 8, parity: 'all' }, { start: 9, end: 16, parity: 'all' }), false);
  assert.equal(L.weeksOverlap({ start: 1, end: 16, parity: 'odd' }, { start: 1, end: 16, parity: 'even' }), false);
  assert.equal(L.weeksOverlap({ start: 1, end: 16, parity: 'odd' }, { start: 1, end: 16, parity: 'all' }), true);
  assert.equal(L.weeksOverlap({ start: 2, end: 2, parity: 'odd' }, { start: 2, end: 2, parity: 'all' }), false);
  assert.equal(L.weeksOverlap({ start: 2, end: 2, parity: 'even' }, { start: 2, end: 2, parity: 'all' }), true);
});

test('findCourseConflicts 检测同一天、节次与周次冲突', () => {
  const mk = (id, day, sp, ep, ws, we, parity) => ({
    id, name: id, color: '#000', day, startPeriod: sp, endPeriod: ep,
    weeksStart: ws, weeksEnd: we, parity,
  });
  const existing = [
    mk('a', 1, 1, 2, 1, 16, 'all'),
    mk('b', 2, 3, 4, 1, 16, 'all'),
    mk('c', 1, 5, 6, 2, 8, 'even'),
  ];
  // 同天同节次同周 → 冲突
  let c = L.findCourseConflicts(existing, mk('n1', 1, 1, 2, 5, 10, 'all'));
  assert.equal(c.length, 1);
  assert.equal(c[0].other.id, 'a');
  assert.deepEqual(c[0].sampleWeeks.slice(0, 2), [5, 6]);
  // 同天不同节次 → 不冲突
  c = L.findCourseConflicts(existing, mk('n2', 1, 3, 4, 1, 16, 'all'));
  assert.equal(c.length, 0);
  // 不同天 → 不冲突
  c = L.findCourseConflicts(existing, mk('n3', 3, 1, 2, 1, 16, 'all'));
  assert.equal(c.length, 0);
  // 与 c 单双周互斥 → 不冲突
  c = L.findCourseConflicts(existing, mk('n4', 1, 5, 6, 1, 16, 'odd'));
  assert.equal(c.length, 0);
  // 与 c 重叠偶数周 → 冲突
  c = L.findCourseConflicts(existing, mk('n5', 1, 5, 6, 1, 16, 'all'));
  assert.equal(c.length, 1);
  assert.equal(c[0].other.id, 'c');
  // 编辑自己时排除
  c = L.findCourseConflicts(existing, { ...existing[0], startPeriod: 1, endPeriod: 2 }, 'a');
  assert.equal(c.length, 0);
});

test('occurrencesBetween / nextOccurrence / latestDueOccurrence', () => {
  const r = { dueAt: base, repeat: 'none' };
  assert.deepEqual(L.occurrencesBetween(r, base - 1000, base + 1000), [base]);
  assert.deepEqual(L.occurrencesBetween(r, base + 1, base + 5000), []);
  assert.equal(L.nextOccurrence(r, base - 100), base);
  assert.equal(L.nextOccurrence(r, base + 100), base);

  const d = { dueAt: base, repeat: 'daily' };
  assert.deepEqual(L.occurrencesBetween(d, base, base + 2 * DAY), [base, base + DAY, base + 2 * DAY]);
  assert.equal(L.nextOccurrence(d, base + 100), base + DAY);
  assert.equal(L.nextOccurrence(d, base + DAY), base + DAY);
  assert.equal(L.nextOccurrence(d, base - 100), base);
  assert.equal(L.latestDueOccurrence(d, base + DAY + 50), base + DAY);
  assert.equal(L.latestDueOccurrence({ ...d, lastFiredAt: base + DAY }, base + DAY + 50), null);
  assert.equal(L.latestDueOccurrence({ ...d, lastFiredAt: base }, base + DAY + 50), base + DAY);

  const w = { dueAt: base, repeat: 'weekly' };
  assert.deepEqual(L.occurrencesBetween(w, base, base + 8 * DAY), [base, base + 7 * DAY]);
  assert.equal(L.nextOccurrence(w, base + DAY), base + 7 * DAY);
});

test('computeMissed 找出未运行/休眠期间错过且未触发的提醒', () => {
  const reminders = [
    { id: 'r1', title: 'a', dueAt: base, repeat: 'none', createdAt: 0 },
    { id: 'r2', title: 'b', dueAt: base, repeat: 'none', createdAt: 0, lastFiredAt: base },
    { id: 'r3', title: 'c', dueAt: base, repeat: 'none', createdAt: 0, done: true },
    { id: 'r4', title: 'd', dueAt: base, repeat: 'daily', createdAt: 0, lastFiredAt: base },
  ];
  const missed = L.computeMissed(reminders, base - 1000, base + 3 * DAY);
  // r1 错过；r2 已触发不报；r3 已完成不报；r4 在 base+DAY、base+2*DAY、base+3*DAY 错过
  const ids = missed.map((m) => m.reminder.id + '@' + m.at);
  assert.ok(ids.includes('r1@' + base));
  assert.ok(!ids.some((x) => x.startsWith('r2@')));
  assert.ok(!ids.some((x) => x.startsWith('r3@')));
  assert.ok(ids.includes('r4@' + (base + DAY)));
  assert.ok(ids.includes('r4@' + (base + 3 * DAY)));
  // 排除边界之前
  const none = L.computeMissed([{ id: 'r9', title: 'x', dueAt: base - 5000, repeat: 'none', createdAt: 0 }], base - 1000, base + 1000);
  assert.equal(none.length, 0);
});

test('coursesForWeek 过滤周次并按节次排序', () => {
  const mk = (id, day, sp, ws, we, parity) => ({ id, name: id, color: '#000', day, startPeriod: sp, endPeriod: sp + 1, weeksStart: ws, weeksEnd: we, parity });
  const cs = [mk('a', 1, 3, 1, 16, 'all'), mk('b', 1, 1, 2, 4, 'all'), mk('c', 1, 1, 2, 4, 'even')];
  assert.deepEqual(L.coursesForWeek(cs, 3, 1).map((x) => x.id), ['b', 'a']);
  assert.deepEqual(L.coursesForWeek(cs, 2, 1).map((x) => x.id), ['b', 'c', 'a']);
  assert.deepEqual(L.coursesForWeek(cs, 10, 1).map((x) => x.id), ['a']);
  assert.deepEqual(L.coursesForWeek(cs, 3, 2).map((x) => x.id), []);
});

test('defaultData 结构与 seedData 空白起步', () => {
  const d = L.defaultData();
  assert.equal(d.version, 3);
  assert.ok(Array.isArray(d.notes) && Array.isArray(d.courses) && Array.isArray(d.reminders));
  assert.equal(d.settings.editor.mode, 'split');
  assert.equal(d.settings.onboardingDone, false);
  const s = L.seedData();
  // v1.0.2 起首次启动不再写入预设的笔记 / 课程表 / 提醒
  assert.equal(s.notes.length, 0);
  assert.equal(s.folders.length, 0);
  assert.equal(s.courses.length, 0);
  assert.equal(s.reminders.length, 0);
  assert.equal(s.books.length, 0);
});

test('stripPresetContent 清理旧版示例并保留用户内容', () => {
  const d = L.seedData();
  const folder = (id, name, parentId = null) => ({ id, name, parentId, createdAt: 1, order: 0 });
  const note = (id, folderId, title) => ({ id, folderId, title, content: 'x', createdAt: 1, updatedAt: 1 });
  const course = (id) => ({
    id, name: id, color: '#000', day: 1, startPeriod: 1, endPeriod: 2,
    weeksStart: 1, weeksEnd: 16, parity: 'all',
  });
  const rem = (id) => ({ id, title: id, dueAt: 1, repeat: 'none', createdAt: 1 });
  const old = {
    ...d,
    folders: [
      folder('f_plan', '学习计划'),
      folder('f_notes', '课程笔记'),
      folder('f_read', '读书摘录'),
      folder('f_mine', '我的文件夹', 'f_plan'),
    ],
    notes: [
      note('n_welcome', 'f_plan', '欢迎使用 Z-study'),
      note('n_markdown', 'f_notes', 'Markdown 与公式速查'),
      note('n_quote', 'f_read', '摘录'),
      note('n_user', 'f_plan', '我的笔记'),
      note('n_trash', 'f_notes', '被删的笔记'),
    ],
    courses: [course('c_math'), course('c_eng'), course('c_mine')],
    reminders: [rem('r_homework'), rem('r_review'), rem('r_mine')],
  };
  old.notes[4].deletedAt = 2;

  const res = L.stripPresetContent(old);
  assert.equal(res.changed, true);
  assert.equal(res.removed, 10); // 3 预设笔记 + 3 预设文件夹 + 2 预设课程 + 2 预设提醒
  assert.deepEqual(old.notes.map((n) => n.id), ['n_user', 'n_trash']);
  // 预设文件夹被移除后，原本放在里面的用户笔记移到未分类，不丢失
  assert.deepEqual(old.notes.map((n) => n.folderId), [null, null]);
  assert.deepEqual(old.folders.map((f) => f.id), ['f_mine']);
  assert.equal(old.folders[0].parentId, null);
  assert.deepEqual(old.courses.map((c) => c.id), ['c_mine']);
  assert.deepEqual(old.reminders.map((r) => r.id), ['r_mine']);

  // 幂等：再次清理没有变化
  const again = L.stripPresetContent(old);
  assert.equal(again.changed, false);
  assert.equal(again.removed, 0);
});
