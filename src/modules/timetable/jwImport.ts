/* 课程表 · 从教务系统贴来的课表表格解析（v1.0.14）
 * 用户从浏览器教务系统课表页面 Ctrl+A → Ctrl+C 后，读取剪贴板 HTML 表格（或纯文本表格），
 * 按「星期列 + 节次行」还原成 Course[]。不同学校教务系统格式差异很大，这里是启发式解析，
 * 导入前会在预览里列出结果供确认；识别不了的周次 / 节次会给出警告。
 */

import type { Course,WeekParity } from '../../types';
import { ACCENTS,uid } from '../../lib/logic';

export interface JwParseResult {
  courses: Course[];
  warnings: string[];
  /** 从课表行标题里识别出的各节次上下课时间（如第 1 节 08:30–09:15） */
  periodTimes: PeriodTime[];
}

export interface PeriodTime {
  index: number;
  start: string;
  end: string;
}

const DAY_CHAR: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7 };

function toHalf(s: string): string {
  return String(s || '')
    .replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\u00a0/g, ' ');
}

function normalizeText(s: string): string {
  return toHalf(s).replace(/\r/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function dayFromText(s: string): number {
  const m = /(?:星期|周)\s*([一二三四五六日天1-7])/.exec(s);
  if (m) return DAY_CHAR[m[1]] || 0;
  return 0;
}

function cnNumber(s: string): string {
  const map: Record<string, string> = { 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9', 十: '10' };
  return s.replace(/[一二三四五六七八九十]/g, (c) => map[c] || c);
}

function parsePeriods(text: string): { start: number; end: number } | null {
  const t = cnNumber(toHalf(text).replace(/\s+/g, ''));
  let m = /第?(\d{1,2})[-~—–至到、,，](\d{1,2})节/.exec(t);
  if (m) return { start: Number(m[1]), end: Number(m[2]) };
  m = /第?(\d{1,2})节/.exec(t);
  if (m) return { start: Number(m[1]), end: Number(m[1]) };
  // 先去掉「1-16周」这类周次片段，避免把它误当成节次
  const tw = t.replace(/(?:第)?\d{1,2}[-~—–至到]\d{1,2}周/g, '');
  m = /(\d{1,2})[-~—–至到、,，](\d{1,2})/.exec(tw);
  if (m && Number(m[1]) >= 1 && Number(m[2]) <= 20) return { start: Number(m[1]), end: Number(m[2]) };
  m = /^(\d{1,2})$/.exec(t);
  if (m) return { start: Number(m[1]), end: Number(m[1]) };
  return null;
}

function parseWeeks(text: string): { ws: number; we: number; parity: WeekParity } | null {
  const t = toHalf(text).replace(/\s+/g, '');
  const ranges: Array<[number, number]> = [];
  let m: RegExpExecArray | null;
  const re = /(?:第)?(\d{1,2})[-~—–至到](\d{1,2})周/g;
  while ((m = re.exec(t))) ranges.push([Number(m[1]), Number(m[2])]);
  if (!ranges.length) {
    const re2 = /(?:第)?(\d{1,2})周/g;
    while ((m = re2.exec(t))) ranges.push([Number(m[1]), Number(m[1])]);
  }
  if (!ranges.length) {
    const m3 = /周次[:：]?(\d{1,2})[-~—–至到](\d{1,2})/.exec(t);
    if (m3) ranges.push([Number(m3[1]), Number(m3[2])]);
  }
  if (!ranges.length) return null;
  let ws = Math.min(...ranges.map((r) => r[0]));
  let we = Math.max(...ranges.map((r) => r[1]));
  if (!Number.isFinite(ws) || !Number.isFinite(we) || ws < 1 || we < ws || we > 30) return null;
  let parity: WeekParity = 'all';
  if (/单/.test(t) && !/双/.test(t)) parity = 'odd';
  else if (/双/.test(t) && !/单/.test(t)) parity = 'even';
  return { ws, we, parity };
}

interface Draft {
  name: string;
  teacher?: string;
  location?: string;
  day: number;
  startPeriod: number;
  endPeriod: number;
  weeksStart: number;
  weeksEnd: number;
  parity: WeekParity;
}

/** 从单元格的纯文本里抽出一门（或几门）课 */
function parseCell(rawText: string, day: number, rowPeriod: { start: number; end: number } | null, warnings: string[], where: string): Draft[] {
  const text = normalizeText(rawText);
  if (!text) return [];
  if (/^[\s\-—–_=·●○]+$/.test(text)) return [];

  // 有些教务系统用分隔线 / 空行分隔同一格里的多门课
  let blocks = text.split(/\n\s*\n|[-=—–_]{5,}|◇|◆/).map((s) => s.trim()).filter(Boolean);
  if (blocks.length === 1) {
    const weekMatches = text.match(/(?:第)?\d{1,2}[-~—–至到]\d{1,2}周/g) || [];
    if (weekMatches.length > 1) {
      // 没有分隔符：按「含周次的行」把文本切成若干段（每段从周次行所在块开始）
      const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
      const starts: number[] = [];
      for (let i = 0; i < lines.length; i += 1) {
        if (/(?:第)?\d{1,2}[-~—–至到]\d{1,2}周/.test(lines[i])) starts.push(Math.max(0, i - 1));
      }
      if (starts.length > 1) {
        const uniq = Array.from(new Set(starts)).sort((a, b) => a - b);
        blocks = uniq.map((s, i) => lines.slice(s, i + 1 < uniq.length ? uniq[i + 1] : lines.length).join('\n')).filter(Boolean);
      }
    }
  }

  const out: Draft[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!lines.length) continue;

    // 节次：优先用单元格里写明的「周一第1,2节」，否则用行标题
    let period = rowPeriod;
    const p = parsePeriods(block);
    if (p && p.start >= 1 && p.end <= 20) period = p;
    if (!period) {
      warnings.push(`${where}：没有识别出节次（已跳过）`);
      continue;
    }

    let weeks = parseWeeks(block);
    if (!weeks) {
      weeks = { ws: 1, we: 20, parity: 'all' };
      warnings.push(`${where}：没有识别到周次，暂按第 1–20 周全周处理，请到预览里确认`);
    }

    let name = '';
    let teacher = '';
    let location = '';
    const clean = (s: string) => s.replace(/^[\s:：•·\-—–]+|[\s:：]+$/g, '').trim();
    const cleanName = (s: string) => clean(s)
      .replace(/^<<(.+)>>(?:;\d+)?$/, '$1')
      .replace(/^《(.+)》$/, '$1')
      .replace(/;\d+$/, '')
      .trim();
    for (const line of lines) {
      const l = line.trim();
      if (/^(讲课学时|理论学时|实验学时|实践学时|学时|考核方式|课程性质|教学班|备注)/.test(l)) continue;
      if (!name && /^(?:课程(?:名称)?|科目)[:：]/.test(l)) { name = clean(l.replace(/^(?:课程(?:名称)?|科目)[:：]/, '')); continue; }
      if (!teacher && /^(?:教师|老师|任课教师)[:：]/.test(l)) { teacher = clean(l.replace(/^(?:教师|老师|任课教师)[:：]/, '')); continue; }
      if (!location && /^(?:地点|上课地点|教室|上课教室)[:：]/.test(l)) { location = clean(l.replace(/^(?:地点|上课地点|教室|上课教室)[:：]/, '')); continue; }
      // 单元格第一行是课程名（如 `<<普通物理（理工版）>>;1`、`高等数学`）；必须先于下面含数字的地点判断
      if (!name && l.length >= 2 && !/^\d+$/.test(l) && !/周|节/.test(l) && !/^(星期|周)[一二三四五六日天1-7]/.test(l)) {
        name = clean(l);
        continue;
      }
      if (/(老师|教授|讲师|教师)/.test(l) && !teacher) { teacher = clean(l); continue; }
      // 兰大等教务系统单元格格式：课程名 / 上课地点 / 教师 / 周次 / 讲课学时（如「天山堂A501」「西区运动场」）
      if (!teacher && /^[\u4e00-\u9fff·]{2,4}(?:[,，、][\u4e00-\u9fff·]{2,4})*$/.test(l) && !/学时|讲课|周次|星期/.test(l)) { teacher = clean(l); continue; }
      if (!location && (/\d/.test(l) || /(楼|教室|机房|馆|场|校区|堂|室)/.test(l)) && !/周|节/.test(l)) { location = clean(l); continue; }
      if (/(楼|教室|机房|馆|校区|教[一二三四五六七八九十A-Za-z0-9]|实验|阶梯)/.test(l) && !location) { location = clean(l); continue; }
      if (/周|节/.test(l) && !name) continue; // 周次 / 节次行不做课程名
      if (!name && l.length >= 2 && !/^\d+$/.test(l) && !/^(星期|周)[一二三四五六日天1-7]/.test(l)) {
        name = clean(l);
        continue;
      }
    }
    if (!name) name = lines[0];
    name = cleanName(name);
    if (!name || name.length < 2) continue;

    out.push({
      name: name.slice(0, 80),
      teacher: teacher.slice(0, 40) || undefined,
      location: location.slice(0, 60) || undefined,
      day,
      startPeriod: Math.max(1, Math.min(period.start, period.end)),
      endPeriod: Math.max(period.start, period.end),
      weeksStart: weeks.ws,
      weeksEnd: weeks.we,
      parity: weeks.parity,
    });
  }
  return out;
}

function findDayColumns(cells: string[]): { dayCols: Map<number, number>; headerRow: boolean } {
  const dayCols = new Map<number, number>();
  let matches = 0;
  cells.forEach((text, idx) => {
    const d = dayFromText(text || '');
    if (d && !dayCols.has(d)) { dayCols.set(d, idx); matches += 1; }
  });
  return { dayCols, headerRow: matches >= 2 };
}

/** 解析 HTML 表格（剪贴板 text/html） */
function parseFromHtml(html: string, _totalWeeks: number, warnings: string[]): { drafts: Draft[]; periodTimes: PeriodTime[] } {
  let doc: Document;
  try { doc = new DOMParser().parseFromString(html, 'text/html'); } catch { return { drafts: [], periodTimes: [] }; }
  const tables = Array.from(doc.querySelectorAll('table'));
  let best: HTMLTableElement | null = null;
  let bestScore = 0;
  for (const t of tables) {
    const txt = t.textContent || '';
    let score = 0;
    if (/星期/.test(txt)) score += 5;
    if (/节次|节/.test(txt)) score += 2;
    for (const ch of ['一', '二', '三', '四', '五', '六', '日']) if (txt.includes('星期' + ch) || txt.includes('周' + ch)) score += 1;
    score += Math.min(10, t.querySelectorAll('tr').length);
    if (score > bestScore) { bestScore = score; best = t; }
  }
  if (!best || bestScore < 6) return { drafts: [], periodTimes: [] };
  const trs = Array.from(best.querySelectorAll('tr'));
  if (trs.length < 2) return { drafts: [], periodTimes: [] };

  // 展开 rowspan / colspan 成二维网格
  const grid: string[][] = [];
  const spanUntil: Array<Map<number, string>> = [];
  trs.forEach((tr, r) => {
    const row: string[] = [];
    grid[r] = row;
    let c = 0;
    const occupied = spanUntil[r] || new Map<number, string>();
    const cells = Array.from(tr.children).filter((el): el is HTMLTableCellElement => el.tagName === 'TD' || el.tagName === 'TH');
    const put = (text: string, cs: number, rs: number) => {
      for (let i = 0; i < cs; i += 1) {
        row[c + i] = i === 0 ? text : '';
        if (rs > 1) {
          for (let rr = 1; rr < rs; rr += 1) {
            if (!spanUntil[r + rr]) spanUntil[r + rr] = new Map();
            spanUntil[r + rr].set(c + i, i === 0 ? text : '');
          }
        }
      }
      c += cs;
    };
    for (const cell of cells) {
      while (occupied.has(c)) { row[c] = occupied.get(c) || ''; c += 1; }
      // <br> → 换行；去掉脚本
      const clone = cell.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
      clone.querySelectorAll('script,style').forEach((s) => s.remove());
      clone.querySelectorAll('p,div,li').forEach((el) => el.append('\n'));
      const text = normalizeText(clone.textContent || '');
      put(text, Math.max(1, cell.colSpan || 1), Math.max(1, cell.rowSpan || 1));
    }
    while (occupied.has(c)) { row[c] = occupied.get(c) || ''; c += 1; }
  });

  // 找表头行
  let headerRow = -1;
  let dayCols = new Map<number, number>();
  for (let r = 0; r < grid.length; r += 1) {
    const res = findDayColumns(grid[r] || []);
    if (res.headerRow) { headerRow = r; dayCols = res.dayCols; break; }
  }
  if (headerRow < 0 || dayCols.size < 2) return { drafts: [], periodTimes: [] };

  const firstDayCol = Math.min(...dayCols.values());
  const drafts: Draft[] = [];
  const periodTimeMap = new Map<number, PeriodTime>();
  let autoPeriod = 1;
  for (let r = headerRow + 1; r < grid.length; r += 1) {
    const row = grid[r] || [];
    // 行标题（星期列之前）里找节次
    const rowHead = row.slice(0, firstDayCol).join(' ').trim();
    // 「中午1节 / 中午2节」这类非「第N节」的加节：当前课程表只有按编号的节次，跳过并提醒
    if (/中午/.test(rowHead)) {
      const count = Array.from(dayCols.values()).filter((col) => (row[col] || '').trim()).length;
      if (count > 0) warnings.push(`已跳过「${rowHead.split(/\s+/)[0]}」里的 ${count} 个课程格：Z-study 的节次只按「第N节」编号，暂不支持中午加节`);
      continue;
    }
    let period = parsePeriods(rowHead);
    if (!period) {
      // 很多时候每行就是一个大节：按节次行号递推
      period = { start: autoPeriod, end: autoPeriod };
    }
    // 行标题里常有上下课时间（第1节 08:30 ┆ 09:15）→ 记下来自动更新课表节次时间
    const hm = rowHead.match(/\d{1,2}[:：]\d{2}/g) || [];
    const idxMatch = /第\s*(\d{1,2})\s*节/.exec(rowHead);
    if (idxMatch && hm.length >= 2) {
      const hmNorm = hm.map((x) => x.replace('：', ':').padStart(5, '0'));
      const idx = Number(idxMatch[1]);
      if (idx >= 1 && idx <= 30 && hmNorm[0] < hmNorm[1] && !periodTimeMap.has(idx)) {
        periodTimeMap.set(idx, { index: idx, start: hmNorm[0], end: hmNorm[1] });
      }
    }
    autoPeriod = Math.max(autoPeriod, period.end + 1);
    for (const [day, col] of Array.from(dayCols.entries())) {
      const text = (row[col] || '').trim();
      if (!text) continue;
      const where = `星期${['', '一', '二', '三', '四', '五', '六', '日'][day]} 第${period.start}${period.end !== period.start ? '-' + period.end : ''}节`;
      drafts.push(...parseCell(text, day, period, warnings, where));
    }
  }
  return { drafts, periodTimes: Array.from(periodTimeMap.values()).sort((a, b) => a.index - b.index) };
}

/** 解析纯文本表格（当剪贴板里没有 HTML 时；Tab 或 2+ 空格分列） */
function parseFromText(text: string, _totalWeeks: number, warnings: string[]): Draft[] {
  const lines = normalizeText(text).split('\n').map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return [];
  let headerIdx = -1;
  let dayCols = new Map<number, number>();
  for (let i = 0; i < Math.min(lines.length, 80); i += 1) {
    const parts = lines[i].split(/\t| {2,}/).map((s) => s.trim());
    const res = findDayColumns(parts);
    if (res.headerRow) { headerIdx = i; dayCols = res.dayCols; break; }
  }
  if (headerIdx < 0) return [];
  const firstDayCol = Math.min(...dayCols.values());
  const drafts: Draft[] = [];
  let autoPeriod = 1;
  for (let i = headerIdx + 1; i < lines.length; i += 1) {
    const parts = lines[i].split(/\t| {2,}/).map((s) => s.trim());
    if (parts.length <= firstDayCol) continue;
    const rowHead = parts.slice(0, firstDayCol).join(' ');
    const period = parsePeriods(rowHead) || { start: autoPeriod, end: autoPeriod };
    autoPeriod = Math.max(autoPeriod, period.end + 1);
    for (const [day, col] of Array.from(dayCols.entries())) {
      const cell = (parts[col] || '').trim();
      if (!cell) continue;
      drafts.push(...parseCell(cell, day, period, warnings, `星期${['', '一', '二', '三', '四', '五', '六', '日'][day]} 第${period.start}节`));
    }
  }
  return drafts;
}

export function parseJwSchedule(html: string, text: string, options: { totalWeeks: number }): JwParseResult {
  const warnings: string[] = [];
  const totalWeeks = options.totalWeeks || 20;
  let drafts: Draft[] = [];
  let periodTimes: PeriodTime[] = [];
  if (html && html.trim()) {
    const res = parseFromHtml(html, totalWeeks, warnings);
    drafts = res.drafts;
    periodTimes = res.periodTimes;
  }
  if (!drafts.length && text && text.trim()) drafts = parseFromText(text, totalWeeks, warnings);
  if (!drafts.length) {
    warnings.push('没有识别出课表：请先在浏览器教务系统的课表页面按 Ctrl+A 全选 → Ctrl+C 复制，再点「读取剪贴板并识别」（需要页面上有「星期一…星期日」的表格式课表）。');
    return { courses: [], warnings, periodTimes };
  }
  // 同一门课相邻的连续单节行 → 合并成跨节次课程（如第 1 节 + 第 2 节 → 1-2 节）
  const merged: Draft[] = [];
  for (const d of drafts) {
    const prev = merged.find(
      (m) =>
        m.day === d.day &&
        m.name === d.name &&
        (m.teacher || '') === (d.teacher || '') &&
        (m.location || '') === (d.location || '') &&
        m.parity === d.parity &&
        m.weeksStart === d.weeksStart &&
        m.weeksEnd === d.weeksEnd &&
        m.endPeriod + 1 === d.startPeriod,
    );
    if (prev) { prev.endPeriod = Math.max(prev.endPeriod, d.endPeriod); continue; }
    merged.push({ ...d });
  }
  // 去重 + 转成 Course
  const seen = new Set<string>();
  const courses: Course[] = [];
  let palette = 0;
  for (const d of merged) {
    const key = [d.name, d.day, d.startPeriod, d.endPeriod, d.weeksStart, d.weeksEnd, d.parity].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    courses.push({
      id: uid('c'),
      name: d.name,
      teacher: d.teacher,
      location: d.location,
      color: ACCENTS[palette % ACCENTS.length].color,
      day: d.day,
      startPeriod: d.startPeriod,
      endPeriod: d.endPeriod,
      weeksStart: d.weeksStart,
      weeksEnd: d.weeksEnd,
      parity: d.parity,
    });
    palette += 1;
  }
  // 同类警告去重并上限
  const uniqWarnings = Array.from(new Set(warnings)).slice(0, 8);
  return { courses, warnings: uniqWarnings, periodTimes };
}
