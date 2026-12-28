/* 课程表模块的纯工具：色板、节次/周次格式化、网格排版（冲突并排）。 */

import type { Course,Period,WeekParity } from '../../types';
import {
DAY_MS,
WEEK_MS,
courseOccursInWeek,
defaultPeriods,
minutesOf,
pad2,
parseYmd,
startOfWeek,weekNumber,
weekdayIndex,
ymd
} from '../../lib/logic';

export const MIN_TOTAL_WEEKS = 1;
export const MAX_TOTAL_WEEKS = 30;
export const DEFAULT_TOTAL_WEEKS = 20;
export const MAX_COURSE_NAME = 60;
export const MAX_WEEK_RANGE = 30;

/** 协调的课程色板（与首页/主题色系一致） */
export const COURSE_PALETTE: Array<{ color: string; name: string }> = [
  { color: '#2f7d6d', name: '青黛' },
  { color: '#3b6fa0', name: '远山' },
  { color: '#c05a4b', name: '朱砂' },
  { color: '#b0863f', name: '秋香' },
  { color: '#7b5f9e', name: '暮紫' },
  { color: '#4e8a5a', name: '松绿' },
  { color: '#2f8a86', name: '湖蓝' },
  { color: '#c67a2f', name: '杏橙' },
  { color: '#b85c7c', name: '胭脂' },
  { color: '#4b6382', name: '黛蓝' },
  { color: '#7a8a3f', name: '橄榄' },
  { color: '#8a6a55', name: '茶褐' },
];

export const DEFAULT_COURSE_COLOR = COURSE_PALETTE[0].color;

export const DAY_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];

export function dayLabel(day: number): string {
  return DAY_NAMES[day] || `周${day}`;
}

/* ---------------- 颜色 ---------------- */

export function normalizeHexColor(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = String(input).trim();
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(s);
  if (!m) return null;
  let hex = m[1].toLowerCase();
  if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
  return `#${hex}`;
}

export function safeCourseColor(color: string | null | undefined): string {
  return normalizeHexColor(color) || DEFAULT_COURSE_COLOR;
}

export function randomPaletteColor(): string {
  return COURSE_PALETTE[Math.floor(Math.random() * COURSE_PALETTE.length)].color;
}

/** 选一个还没被占用的色板色；全部占用后随机取一个 */
export function nextPaletteColor(used: Iterable<string>): string {
  const set = new Set<string>();
  for (const c of used) {
    const n = normalizeHexColor(c);
    if (n) set.add(n);
  }
  const free = COURSE_PALETTE.find((p) => !set.has(p.color));
  return free ? free.color : randomPaletteColor();
}

/* ---------------- 时间 / 周次 ---------------- */

export function isHm(s: string | null | undefined): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || '').trim());
}

export function normalizeHm(s: string | null | undefined, fallback: string): string {
  const v = String(s || '').trim();
  return isHm(v) ? v : fallback;
}

export function minutesToHm(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

export function addMinutes(hhmm: string, delta: number): string {
  const base = minutesOf(hhmm);
  return minutesToHm(base + delta);
}

export function normalizePeriods(input: Period[] | undefined | null): Period[] {
  const list = Array.isArray(input) ? input : [];
  const valid = list
    .filter((p) => p && typeof p === 'object')
    .slice()
    .sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0));
  if (valid.length === 0) return defaultPeriods();
  return valid.map((p, i) => ({
    index: i + 1,
    start: normalizeHm(p.start, '08:00'),
    end: normalizeHm(p.end, '08:45'),
  }));
}

export function clampWeeks(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_TOTAL_WEEKS;
  return Math.min(MAX_TOTAL_WEEKS, Math.max(MIN_TOTAL_WEEKS, Math.round(n)));
}

export function normalizeTotalWeeks(n: number | undefined | null): number {
  if (n == null || !Number.isFinite(Number(n))) return DEFAULT_TOTAL_WEEKS;
  return clampWeeks(Number(n));
}

export function isValidYmd(s: string | null | undefined): boolean {
  return parseYmd(s || null) !== null;
}

/** 把任意合法日期对齐到所在周的周一 */
export function normalizeSemesterStart(input: string | null | undefined): string | null {
  const d = parseYmd(input || null);
  if (!d) return null;
  return ymd(startOfWeek(d));
}

/** 有效学期开始：未设置/非法时回退到本周一 */
export function effectiveSemesterStart(input: string | null | undefined, now: number): string {
  return normalizeSemesterStart(input) || ymd(startOfWeek(now));
}

/** 第 week 周（1 起）的周一零点时间戳 */
export function weekStartTs(semesterStart: string, week: number): number {
  const base = parseYmd(semesterStart);
  const monday = base ? startOfWeek(base) : startOfWeek(Date.now());
  return monday + (Math.max(1, week) - 1) * WEEK_MS;
}

export function dayDateTs(weekStart: number, day: number): number {
  return weekStart + (day - 1) * DAY_MS;
}

export function fmtMonthDay(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function fmtShortDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function weekRangeLabel(weekStart: number): string {
  const end = weekStart + 6 * DAY_MS;
  const a = new Date(weekStart);
  const b = new Date(end);
  if (a.getFullYear() !== b.getFullYear()) {
    return `${a.getFullYear()}年${a.getMonth() + 1}月${a.getDate()}日 – ${b.getFullYear()}年${b.getMonth() + 1}月${b.getDate()}日`;
  }
  return `${a.getMonth() + 1}月${a.getDate()}日 – ${b.getMonth() + 1}月${b.getDate()}日`;
}

export function clampWeek(week: number, totalWeeks: number): number {
  const max = Math.max(1, Math.round(totalWeeks) || 1);
  const w = Math.round(Number.isFinite(week) ? week : 1);
  return Math.min(max, Math.max(1, w));
}

/** 找到最接近 preferred 且课程实际出现的周；找不到返回 null */
export function nearestOccurringWeek(course: Course, preferred: number, totalWeeks: number): number | null {
  const lo = Math.max(1, course.weeksStart);
  const hi = Math.min(Math.max(1, totalWeeks), course.weeksEnd);
  if (lo > hi) return null;
  let best: number | null = null;
  let bestDist = Infinity;
  for (let w = lo; w <= hi; w++) {
    if (!courseOccursInWeek(course, w)) continue;
    const dist = Math.abs(w - preferred);
    if (dist < bestDist) {
      best = w;
      bestDist = dist;
    }
  }
  return best;
}

/* ---------------- 文案 ---------------- */

export function periodRangeText(start: number, end: number): string {
  if (start === end) return `第 ${start} 节`;
  return `第 ${start}–${end} 节`;
}

export function periodTimeRange(periods: Period[], start: number, end: number): string {
  const a = periods.find((p) => p.index === start);
  const b = periods.find((p) => p.index === end) || a;
  if (!a || !b) return '';
  return `${a.start}–${b.end}`;
}

export function parityLabel(parity: WeekParity): string {
  if (parity === 'odd') return '单周';
  if (parity === 'even') return '双周';
  return '每周';
}

export function weekSummaryLabel(course: Pick<Course, 'weeksStart' | 'weeksEnd' | 'parity'>): string {
  return `第 ${course.weeksStart}–${course.weeksEnd} 周 · ${parityLabel(course.parity)}`;
}

/* ---------------- 网格行 / 午休分隔 ---------------- */

export type GridRow =
  | { type: 'period'; period: Period }
  | { type: 'break'; label: string; gapMinutes: number };

function breakLabel(start: string): string {
  const m = minutesOf(start);
  if (m >= 17 * 60 + 30) return '晚间';
  if (m >= 11 * 60 + 30 && m < 15 * 60) return '午休';
  if (m >= 12 * 60) return '下午';
  return '休息';
}

/** 依据节次之间的空档（≥60 分钟）插入午休/晚间分隔；无空档时不插入 */
export function buildGridRows(periods: Period[]): GridRow[] {
  const rows: GridRow[] = [];
  for (let i = 0; i < periods.length; i++) {
    const p = periods[i];
    if (i > 0) {
      const gap = minutesOf(p.start) - minutesOf(periods[i - 1].end);
      if (gap >= 60) rows.push({ type: 'break', label: breakLabel(p.start), gapMinutes: gap });
    }
    rows.push({ type: 'period', period: p });
  }
  return rows;
}

/* ---------------- 同格冲突：泳道排版 ---------------- */

export interface LaidOutCourse {
  course: Course;
  /** 0 起，第几条泳道 */
  lane: number;
  /** 所在重叠簇总泳道数 */
  lanes: number;
  /** 是否与同格其他课程冲突 */
  conflict: boolean;
}

/**
 * 同一天内，按节次区间做“重叠簇 + 贪心泳道”布局：
 * 互不重叠的课程独占整列；重叠的课程并排（按簇内最小泳道数）。
 */
export function layoutDayCourses(courses: Course[]): LaidOutCourse[] {
  const sorted = courses
    .slice()
    .sort(
      (a, b) =>
        a.startPeriod - b.startPeriod ||
        a.endPeriod - b.endPeriod ||
        a.name.localeCompare(b.name, 'zh') ||
        a.id.localeCompare(b.id),
    );
  const out: LaidOutCourse[] = [];
  let cluster: Course[] = [];
  let clusterEnd = -1;

  const flush = () => {
    if (cluster.length === 0) return;
    const laneEnds: number[] = [];
    const assigned: Array<{ course: Course; lane: number }> = [];
    for (const c of cluster) {
      let lane = laneEnds.findIndex((end) => end < c.startPeriod);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(c.endPeriod);
      } else {
        laneEnds[lane] = c.endPeriod;
      }
      assigned.push({ course: c, lane });
    }
    const lanes = Math.max(1, laneEnds.length);
    for (const a of assigned) {
      out.push({ course: a.course, lane: a.lane, lanes, conflict: lanes > 1 });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const c of sorted) {
    if (cluster.length > 0 && c.startPeriod > clusterEnd) flush();
    cluster.push(c);
    clusterEnd = Math.max(clusterEnd, c.endPeriod);
  }
  flush();
  return out;
}

/** 并排泳道的宽度/左边距（相对所在网格单元） */
export function lanePositionStyle(lane: number, lanes: number): { width: string; marginLeft: string } {
  if (lanes <= 1) return { width: '100%', marginLeft: '0px' };
  const gap = 4;
  const width = `calc((100% - ${(lanes - 1) * gap}px) / ${lanes})`;
  const marginLeft = lane <= 0 ? '0px' : `calc(${lane} * ((100% - ${(lanes - 1) * gap}px) / ${lanes} + ${gap}px))`;
  return { width, marginLeft };
}

/* ---------------- 新增课程默认值 ---------------- */

export interface AddPrefill {
  day?: number;
  startPeriod?: number;
  endPeriod?: number;
}

export function defaultAddPrefill(
  periods: Period[],
  now: number,
  showWeekend: boolean,
): Required<AddPrefill> {
  const today = weekdayIndex(now);
  const day = today <= 5 || showWeekend ? today : 1;
  const d = new Date(now);
  const nowMin = d.getHours() * 60 + d.getMinutes();
  let idx = periods.findIndex((p) => nowMin < minutesOf(p.end));
  if (idx < 0) idx = 0;
  const startPeriod = periods[idx]?.index ?? 1;
  const maxIndex = periods[periods.length - 1]?.index ?? 1;
  const endPeriod = Math.min(startPeriod + 1, maxIndex);
  return { day, startPeriod, endPeriod };
}

/** 当前周次展示：返回原始周（可能 <1 或 >totalWeeks）与夹紧后的周 */
export function currentWeekInfo(effectiveStart: string, now: number, totalWeeks: number): { raw: number; clamped: number; inTerm: boolean } {
  const raw = weekNumber(effectiveStart, now);
  const clamped = clampWeek(raw, totalWeeks);
  return { raw, clamped, inTerm: raw >= 1 && raw <= totalWeeks };
}
