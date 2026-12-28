/* 提醒模块 · 纯逻辑与时间格式化工具（不依赖 DOM / React，便于复用与验证） */

import type { Course, Reminder, RepeatRule } from '../../types';
import {
  DAY_MS,
  fmtTime,
  latestDueOccurrence,
  nextOccurrence,
  pad2,
  reminderStep,
  startOfDay,
  ymd,
} from '../../lib/logic';

/* ---------------- 日期 / 时间输入 ---------------- */

export function dateInputValue(ts: number): string {
  return ymd(ts);
}

export function timeInputValue(ts: number): string {
  return fmtTime(ts);
}

/** 将 <input type="date"> 与 <input type="time"> 的值按本地时区组合成时间戳；非法返回 null */
export function combineDateTime(dateStr: string, timeStr: string): number | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  const tm = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec((timeStr || '').trim());
  if (!dm || !tm) return null;
  const y = Number(dm[1]);
  const mo = Number(dm[2]) - 1;
  const d = Number(dm[3]);
  const h = Number(tm[1]);
  const mi = Number(tm[2]);
  if (mo < 0 || mo > 11 || d < 1 || d > 31 || h < 0 || h > 23 || mi < 0 || mi > 59) return null;
  const dt = new Date(y, mo, d, h, mi, 0, 0);
  // 拦截 2026-02-31 这类会被 Date 自动进位的日期
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== mo ||
    dt.getDate() !== d ||
    dt.getHours() !== h ||
    dt.getMinutes() !== mi
  ) {
    return null;
  }
  return dt.getTime();
}

/** 新建提醒默认时间：至少 10 分钟后，并向上取整到 15 分钟刻度 */
export function defaultDueAt(now: number): number {
  const d = new Date(now + 10 * 60 * 1000);
  d.setSeconds(0, 0);
  const rem = d.getMinutes() % 15;
  if (rem !== 0) d.setMinutes(d.getMinutes() + (15 - rem));
  return d.getTime();
}

/** 明天某个钟点（本地时间） */
export function tomorrowAt(now: number, hour = 9, minute = 0): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, hour, minute, 0, 0).getTime();
}

/** 下周一某个钟点（本地时间；今天为周一时即 7 天后） */
export function nextMondayAt(now: number, hour = 9, minute = 0): number {
  const d = new Date(now);
  const dow = (d.getDay() + 6) % 7; // 周一=0 … 周日=6
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow + 7, hour, minute, 0, 0).getTime();
}

/* ---------------- 友好时间文案 ---------------- */

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function dayDiff(ts: number, now: number): number {
  return Math.round((startOfDay(ts) - startOfDay(now)) / DAY_MS);
}

/** 日期标签：今天 / 明天 / 昨天 / 周X（未来一周内）/ M月D日 / YYYY年M月D日 */
export function fmtDayLabel(ts: number, now: number): string {
  const diff = dayDiff(ts, now);
  const d = new Date(ts);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === -1) return '昨天';
  if (diff > 1 && diff < 7) return `周${WEEKDAYS[d.getDay()]}`;
  if (d.getFullYear() === new Date(now).getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 完整友好时间：今天 09:00 / 明天 09:00 / 周三 09:00（未来一周）/ 12月20日 09:00 */
export function fmtWhen(ts: number, now: number): string {
  const diff = dayDiff(ts, now);
  const hhmm = fmtTime(ts);
  if (diff === 0) return `今天 ${hhmm}`;
  if (diff === 1) return `明天 ${hhmm}`;
  if (diff === -1) return `昨天 ${hhmm}`;
  const d = new Date(ts);
  if (diff > 1 && diff < 7) return `周${WEEKDAYS[d.getDay()]} ${hhmm}`;
  if (d.getFullYear() === new Date(now).getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm}`;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hhmm}`;
}

function spanText(absMs: number): string {
  const mins = Math.floor(absMs / 60000);
  if (mins < 1) return '不到 1 分钟';
  if (mins < 60) return `${mins} 分钟`;
  const hours = Math.floor(mins / 60);
  const m = mins % 60;
  if (hours < 24) return m ? `${hours} 小时 ${m} 分钟` : `${hours} 小时`;
  const days = Math.floor(hours / 24);
  const h = hours % 24;
  return h ? `${days} 天 ${h} 小时` : `${days} 天`;
}

/** 已过多久：已过 5 分钟 / 已过不到 1 分钟（ts 在未来则返回空串） */
export function elapsedSince(ts: number, now: number): string {
  if (ts > now) return '';
  const abs = now - ts;
  if (abs < 60000) return '已过不到 1 分钟';
  return `已过 ${spanText(abs)}`;
}

export type CountdownTone = 'normal' | 'soon' | 'overdue';

export interface CountdownInfo {
  text: string;
  tone: CountdownTone;
}

/** 倒计时文案：还有 X 分钟 / 还有 X 小时 Y 分钟 / 还有 X 天；到点后为「已到时间 · 已过 X」 */
export function countdownOf(ts: number, now: number): CountdownInfo {
  const diff = ts - now;
  if (diff <= 0) return { text: `已到时间 · ${elapsedSince(ts, now)}`, tone: 'overdue' };
  const soon = diff <= 60 * 60 * 1000;
  const tone: CountdownTone = soon ? 'soon' : 'normal';
  if (diff < 60 * 1000) return { text: '不到 1 分钟后', tone };
  const mins = Math.ceil(diff / 60000);
  if (mins < 60) return { text: `还有 ${mins} 分钟`, tone };
  if (diff < DAY_MS) {
    let h = Math.floor(diff / 3600000);
    let m = Math.ceil((diff % 3600000) / 60000);
    if (m === 60) {
      h += 1;
      m = 0;
    }
    if (h >= 24) return { text: '还有 1 天', tone: 'normal' };
    return { text: m ? `还有 ${h} 小时 ${m} 分钟` : `还有 ${h} 小时`, tone };
  }
  const days = Math.floor(diff / DAY_MS);
  const hours = Math.floor((diff % DAY_MS) / 3600000);
  const text = days >= 7 || hours === 0 ? `还有 ${days} 天` : `还有 ${days} 天 ${hours} 小时`;
  return { text, tone: 'normal' };
}

/* ---------------- 提醒语义 ---------------- */

/** 容错：把缺失 / 非法的 repeat 归为 'none'（兼容旧数据或导入数据） */
export function normRepeat(rule: RepeatRule | undefined | null): RepeatRule {
  return rule === 'daily' || rule === 'weekly' ? rule : 'none';
}

export function repeatLabel(rule: RepeatRule | undefined): string {
  if (rule === 'daily') return '每天';
  if (rule === 'weekly') return '每周';
  return '';
}

export function weekdayName(day: number): string {
  if (day === 7) return '周日';
  return `周${WEEKDAYS[day] ?? '一'}`;
}

/** 课程信息摘要：周一 第 1–2 节 · 李老师 · 教三 201 */
export function courseSummary(c: Course): string {
  const period = c.startPeriod === c.endPeriod ? `第 ${c.startPeriod} 节` : `第 ${c.startPeriod}–${c.endPeriod} 节`;
  return [weekdayName(c.day), period, c.teacher, c.location].filter(Boolean).join(' · ');
}

/** 已错过提醒的「原定时间」：优先取最近一次触发的 occurrence，旧数据兜底取最近一次已到点的 occurrence */
export function missedOccurrenceAt(r: Reminder, now: number): number {
  const fired = r.lastFiredAt ?? 0;
  if (fired > 0) return fired;
  return latestDueOccurrence(r, now) ?? r.dueAt;
}

/**
 * 重复提醒「当前这一次」的 occurrence：
 * - 还没到点：就是本次 dueAt（提前完成/跳过会顺延到下一次）
 * - 已经到点：是最近一次已到点的 occurrence（例如今天 09:00）
 */
export function repeatCurrentAt(dueAt: number, repeat: RepeatRule, now: number): number {
  const step = reminderStep(repeat);
  if (!step) return dueAt;
  if (now < dueAt) return dueAt;
  return dueAt + Math.floor((now - dueAt) / step) * step;
}

/** 重复提醒当前这一次之后的下一次 occurrence（完成/跳过后的新 dueAt） */
export function repeatNextAt(dueAt: number, repeat: RepeatRule, now: number): number {
  const step = reminderStep(repeat);
  if (!step) return dueAt;
  return repeatCurrentAt(dueAt, repeat, now) + step;
}

/**
 * 规范化重复提醒的时间：若所选时间已过，推进到未来的下一次（保持时分 / 星期不变）。
 * 新建或改期时使用；非重复提醒原样返回。
 */
export function normalizeRepeatDue(dueAt: number, repeat: RepeatRule, now: number): number {
  if (repeat === 'none') return dueAt;
  const step = reminderStep(repeat);
  if (!step || dueAt > now) return dueAt;
  const nx = nextOccurrence({ dueAt, repeat }, now);
  return nx <= now ? nx + step : nx;
}

export type SnoozeKey = '10m' | '1h' | 'tomorrow';

export interface SnoozeOption {
  key: SnoozeKey;
  label: string;
  at: number;
}

/** 稍后提醒的基准时间：已错过取原定时间，其余取下一次 occurrence（保持同一钟点） */
export function snoozeBaseTime(r: Reminder, now: number): number {
  if (r.missed && !r.done) return missedOccurrenceAt(r, now);
  return nextOccurrence(r, now);
}

export function snoozeOptions(r: Reminder, now: number): SnoozeOption[] {
  const base = new Date(snoozeBaseTime(r, now));
  const t = new Date(now);
  const tomorrow = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, base.getHours(), base.getMinutes(), 0, 0);
  return [
    { key: '10m', label: '10 分钟后', at: now + 10 * 60 * 1000 },
    { key: '1h', label: '1 小时后', at: now + 60 * 60 * 1000 },
    { key: 'tomorrow', label: `明天 ${pad2(base.getHours())}:${pad2(base.getMinutes())}`, at: tomorrow.getTime() },
  ];
}

export function snoozeTarget(r: Reminder, key: SnoozeKey, now: number): number {
  const hit = snoozeOptions(r, now).find((o) => o.key === key);
  return hit ? hit.at : now + 10 * 60 * 1000;
}

/** 提示 / toast 用：过长标题截断 */
export function shortTitle(title: string, max = 16): string {
  const t = (title || '').trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** 空状态 / 快捷模板用：新建弹窗预填 */
export interface ReminderPreset {
  title?: string;
  note?: string;
  dueAt?: number;
  repeat?: RepeatRule;
  kind?: 'task' | 'course';
}
