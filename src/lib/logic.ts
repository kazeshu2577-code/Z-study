/* 纯逻辑工具：日期、周次、课程冲突、提醒发生时间、默认数据。尽量不依赖 DOM，便于测试。 */

import type {
  Course,
  Data,
  Period,
  Reminder,
  Settings,
  TimetableSettings,
  WeekParity,
} from '../types';
import { DATA_VERSION } from '../types';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEK_MS = 7 * DAY_MS;

export function uid(prefix = ''): string {
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return prefix ? `${prefix}_${rnd}` : rnd;
}

/* ---------------- 日期 ---------------- */

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function ymd(d: Date | number): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
}

export function parseYmd(s: string | undefined | null): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function startOfDay(ts: number | Date): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** 周一为一周开始 */
export function startOfWeek(ts: number | Date): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7; // 周一=0 … 周日=6
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

/** 以学期开始（周一）为第 1 周，计算某时刻属于第几周（1 起） */
export function weekNumber(semesterStart: string | undefined, ts: number | Date): number {
  const start = parseYmd(semesterStart);
  if (!start) return 1;
  const base = startOfWeek(start);
  const cur = startOfWeek(ts);
  return Math.floor((cur - base) / WEEK_MS) + 1;
}

export function weekdayIndex(ts: number | Date): number {
  // 1=周一 … 7=周日
  const dow = new Date(ts).getDay();
  return dow === 0 ? 7 : dow;
}

export function fmtTime(ts: number): string {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function fmtDateTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${fmtTime(ts)}`;
}

export function fmtDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

export function fmtRelative(ts: number, now = Date.now()): string {
  const diff = now - ts;
  const abs = Math.abs(diff);
  if (abs < 60 * 1000) return '刚刚';
  if (abs < 60 * 60 * 1000) return `${Math.floor(abs / 60000)} 分钟${diff > 0 ? '前' : '后'}`;
  if (abs < DAY_MS) return `${Math.floor(abs / 3600000)} 小时${diff > 0 ? '前' : '后'}`;
  if (abs < 7 * DAY_MS) return `${Math.floor(abs / DAY_MS)} 天${diff > 0 ? '前' : '后'}`;
  return `${new Date(ts).getMonth() + 1}/${new Date(ts).getDate()}`;
}

export function minutesOf(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function fmtDuration(min: number): string {
  if (min < 60) return `${min} 分钟`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} 小时 ${m} 分钟` : `${h} 小时`;
}

/* ---------------- 课程 · 周次 · 冲突 ---------------- */

export function parityOk(week: number, parity: WeekParity): boolean {
  if (parity === 'odd') return week % 2 === 1;
  if (parity === 'even') return week % 2 === 0;
  return true;
}

export interface WeekRange {
  start: number;
  end: number;
  parity: WeekParity;
}

export function courseWeekLabel(c: Pick<Course, 'weeksStart' | 'weeksEnd' | 'parity'>): string {
  const base = `${c.weeksStart}-${c.weeksEnd}周`;
  if (c.parity === 'odd') return `${base}(单)`;
  if (c.parity === 'even') return `${base}(双)`;
  return base;
}

export function courseOccursInWeek(c: Course, week: number): boolean {
  return week >= c.weeksStart && week <= c.weeksEnd && parityOk(week, c.parity);
}

/** 两个周次范围（含单双周）是否可能同时发生 */
export function weeksOverlap(a: WeekRange, b: WeekRange): boolean {
  const lo = Math.max(a.start, b.start);
  const hi = Math.min(a.end, b.end);
  if (lo > hi) return false;
  const needOdd = a.parity === 'odd' || b.parity === 'odd';
  const needEven = a.parity === 'even' || b.parity === 'even';
  if (needOdd && needEven) return false; // 一单一双永不重叠
  if (needOdd) return firstWeekWithParity(lo, hi, 'odd') !== null;
  if (needEven) return firstWeekWithParity(lo, hi, 'even') !== null;
  return true;
}

function firstWeekWithParity(lo: number, hi: number, parity: 'odd' | 'even'): number | null {
  let w = lo;
  if (parity === 'odd' && w % 2 === 0) w += 1;
  if (parity === 'even' && w % 2 === 1) w += 1;
  return w <= hi ? w : null;
}

export interface Conflict {
  other: Course;
  /** 重叠的周次（前几个，最多 4 个） */
  sampleWeeks: number[];
  /** 重叠的节次范围 */
  periodStart: number;
  periodEnd: number;
}

export function findCourseConflicts(courses: Course[], candidate: Course, excludeId?: string): Conflict[] {
  const out: Conflict[] = [];
  for (const c of courses) {
    if (c.id === candidate.id || c.id === excludeId) continue;
    if (c.day !== candidate.day) continue;
    if (c.endPeriod < candidate.startPeriod || c.startPeriod > candidate.endPeriod) continue;
    if (!weeksOverlap(
      { start: c.weeksStart, end: c.weeksEnd, parity: c.parity },
      { start: candidate.weeksStart, end: candidate.weeksEnd, parity: candidate.parity },
    )) continue;
    const lo = Math.max(c.weeksStart, candidate.weeksStart);
    const hi = Math.min(c.weeksEnd, candidate.weeksEnd);
    const weeks: number[] = [];
    for (let w = lo; w <= hi && weeks.length < 4; w++) {
      if (parityOk(w, c.parity) && parityOk(w, candidate.parity)) weeks.push(w);
    }
    out.push({
      other: c,
      sampleWeeks: weeks,
      periodStart: Math.max(c.startPeriod, candidate.startPeriod),
      periodEnd: Math.min(c.endPeriod, candidate.endPeriod),
    });
  }
  return out;
}

/** 获取某周某天的课程（按节次排序） */
export function coursesForWeek(courses: Course[], week: number, day: number): Course[] {
  return courses
    .filter((c) => c.day === day && courseOccursInWeek(c, week))
    .sort((a, b) => a.startPeriod - b.startPeriod);
}

/* ---------------- 提醒 occurrence ---------------- */

export function reminderStep(rule: Reminder['repeat']): number {
  if (rule === 'daily') return DAY_MS;
  if (rule === 'weekly') return WEEK_MS;
  return 0;
}

/** 列出 [from, to] 区间内（含端点）的 occurrence 时间戳 */
export function occurrencesBetween(r: Pick<Reminder, 'dueAt' | 'repeat'>, from: number, to: number): number[] {
  const step = reminderStep(r.repeat);
  if (!step) return r.dueAt >= from && r.dueAt <= to ? [r.dueAt] : [];
  const out: number[] = [];
  if (to < r.dueAt) return out;
  let k = 0;
  const startK = Math.max(0, Math.ceil((from - r.dueAt) / step));
  k = startK;
  // 防御极端数据
  for (let i = 0; i < 5000; i++) {
    const t = r.dueAt + k * step;
    if (t > to) break;
    if (t >= from) out.push(t);
    k++;
  }
  return out;
}

/** 下一次（含当前未到的）occurrence；若今天是重复日且已过时间，返回下一次 */
export function nextOccurrence(r: Pick<Reminder, 'dueAt' | 'repeat'>, now: number): number {
  const step = reminderStep(r.repeat);
  if (!step) return r.dueAt;
  if (now <= r.dueAt) return r.dueAt;
  const k = Math.ceil((now - r.dueAt) / step);
  return r.dueAt + k * step;
}

/** 当前已到或已过、尚未触发的那次 occurrence（用于展示“等待中/已错过”） */
export function latestDueOccurrence(r: Pick<Reminder, 'dueAt' | 'repeat' | 'lastFiredAt'>, now: number): number | null {
  const step = reminderStep(r.repeat);
  let last: number | null = null;
  if (step === 0) {
    last = r.dueAt <= now ? r.dueAt : null;
  } else {
    if (r.dueAt <= now) {
      const k = Math.floor((now - r.dueAt) / step);
      last = r.dueAt + k * step;
    }
  }
  if (last == null) return null;
  const fired = r.lastFiredAt ?? 0;
  return last > fired ? last : null;
}

export interface MissedOccurrence {
  reminder: Reminder;
  at: number;
}

/**
 * 计算在 (from, to] 内到期且未触发的 occurrence —— 用于应用未运行 / 睡眠期间错过的提醒。
 * from 可传上次心跳时间；为避免首次运行误报，调用方保证 from 合理。
 */
export function computeMissed(reminders: Reminder[], from: number, to: number): MissedOccurrence[] {
  const out: MissedOccurrence[] = [];
  const lower = Math.max(from, 0);
  for (const r of reminders) {
    if (r.done) continue;
    const fired = r.lastFiredAt ?? 0;
    const occ = occurrencesBetween(r, lower + 1, to);
    for (const at of occ) {
      if (at > fired) out.push({ reminder: r, at });
    }
  }
  out.sort((a, b) => b.at - a.at);
  return out;
}

/* ---------------- 默认值 / 示例数据 ---------------- */

export function defaultPeriods(): Period[] {
  const defs: Array<[string, string]> = [
    ['08:00', '08:45'],
    ['08:55', '09:40'],
    ['10:00', '10:45'],
    ['10:55', '11:40'],
    ['14:00', '14:45'],
    ['14:55', '15:40'],
    ['16:00', '16:45'],
    ['16:55', '17:40'],
    ['19:00', '19:45'],
    ['19:55', '20:40'],
    ['20:50', '21:35'],
    ['21:45', '22:30'],
  ];
  return defs.map(([start, end], i) => ({ index: i + 1, start, end }));
}

export const ACCENTS: Array<{ key: string; name: string; color: string; soft: string }> = [
  { key: 'qing', name: '青黛', color: '#2f7d6d', soft: '#e3f1ed' },
  { key: 'dai', name: '远山', color: '#3b6fa0', soft: '#e6eef7' },
  { key: 'zhu', name: '朱砂', color: '#c05a4b', soft: '#f9eae7' },
  { key: 'jin', name: '秋香', color: '#b0863f', soft: '#f7f0e1' },
  { key: 'zi', name: '暮紫', color: '#7b5f9e', soft: '#efeaf6' },
];

export function accentColor(key: string): string {
  return (ACCENTS.find((a) => a.key === key) || ACCENTS[0]).color;
}

export function defaultTimetableSettings(): TimetableSettings {
  return {
    periods: defaultPeriods(),
    semesterStart: undefined,
    totalWeeks: 20,
    showWeekend: true,
  };
}

export function defaultSettings(): Settings {
  return {
    theme: 'light',
    accent: 'qing',
    focusMode: false,
    onboardingDone: false,
    background: {
      kind: 'none',
      assetId: null,
      overlayOpacity: 0.35,
      blur: 0,
      brightness: 1,
      autoContrast: true,
      luminance: 0.5,
      videoMuted: true,
      position: 'center',
    },
    focus: {
      hideSidebar: true,
      dimBackground: true,
      pauseMedia: true,
      hideTopbar: true,
    },
    editor: { fontSize: 15.5, lineHeight: 1.85, mode: 'split' },
    reminders: {
      notify: true,
      tray: true,
      closeToTray: true,
      autoLaunch: false,
      leadMinutes: 0,
    },
    sync: { folder: '', auto: false, lastSyncAt: null },
    timetable: defaultTimetableSettings(),
    ui: { sidebarCollapsed: false },
  };
}

export function defaultData(): Data {
  return {
    version: DATA_VERSION,
    updatedAt: Date.now(),
    settings: defaultSettings(),
    assets: {},
    folders: [],
    notes: [],
    books: [],
    courses: [],
    reminders: [],
    studySessions: [],
    flashcards: [],goals:[],links:[],reviews:[],recaps:[],exams:[],
    papers: [], paperAttempts: [],
  };
}

/* ---------------- 预设（示例）内容：v1.0.2 起不再写入 ---------------- */

/** v1.0.0–v1.0.1 首次启动时自动写入的示例内容 ID（v1.0.2 起不再生成，并在加载旧数据时自动清理） */
export const PRESET_IDS = {
  folders: ['f_plan', 'f_notes', 'f_read'],
  notes: ['n_welcome', 'n_markdown', 'n_quote'],
  courses: ['c_math', 'c_eng', 'c_ds', 'c_phy', 'c_ai'],
  reminders: ['r_homework', 'r_review'],
} as const;

/** 首次启动不再写入任何示例内容：笔记、课程表、提醒都从空白开始，功能讲解交给新手引导 */
export function seedData(): Data {
  return defaultData();
}

/**
 * 清理旧版本自动写入的预设内容（示例笔记 / 课程 / 提醒 / 文件夹），保留用户自己创建的数据。
 * - 预设笔记、课程、提醒按固定 ID 移除（包括回收站里的预设笔记）；
 * - 预设文件夹移除后，原本放在其中的用户笔记会移到「未分类」，子文件夹会移到顶层，都不会丢失；
 * - 可重复调用（幂等）。
 */
export function stripPresetContent(data: Data): { removed: number; changed: boolean } {
  let removed = 0;
  const noteIds = new Set<string>(PRESET_IDS.notes);
  const courseIds = new Set<string>(PRESET_IDS.courses);
  const reminderIds = new Set<string>(PRESET_IDS.reminders);
  const folderIds = new Set<string>(PRESET_IDS.folders);

  const beforeNotes = data.notes.length;
  data.notes = data.notes.filter((n) => !noteIds.has(n.id));
  removed += beforeNotes - data.notes.length;

  const beforeCourses = data.courses.length;
  data.courses = data.courses.filter((c) => !courseIds.has(c.id));
  removed += beforeCourses - data.courses.length;

  const beforeReminders = data.reminders.length;
  data.reminders = data.reminders.filter((r) => !reminderIds.has(r.id));
  removed += beforeReminders - data.reminders.length;

  const beforeFolders = data.folders.length;
  data.folders = data.folders.filter((f) => !folderIds.has(f.id));
  const foldersRemoved = beforeFolders - data.folders.length;
  removed += foldersRemoved;
  let changed = removed > 0;

  if (foldersRemoved > 0) {
    for (const n of data.notes) {
      if (n.folderId && folderIds.has(n.folderId)) {
        n.folderId = null;
        changed = true;
      }
    }
    for (const f of data.folders) {
      if (f.parentId && folderIds.has(f.parentId)) {
        f.parentId = null;
        changed = true;
      }
    }
  }
  return { removed, changed };
}


/* ---------------- 区间/冲突辅助导出 ---------------- */

export function overlapWeeksText(c: Conflict): string {
  if (c.sampleWeeks.length === 0) return '重叠周次';
  const more = c.sampleWeeks.length >= 4 ? ' 等' : '';
  return `第 ${c.sampleWeeks.join('、')} 周${more}`;
}
