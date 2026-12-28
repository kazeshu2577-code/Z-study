/* 课程导入 / 导出：JSON、CSV 解析与校验、模板、下载与剪贴板。纯逻辑，不依赖 React。 */

import type { Conflict } from '../../lib/logic';
import { findCourseConflicts, uid, ymd } from '../../lib/logic';
import type { Course, WeekParity } from '../../types';
import {
  MAX_COURSE_NAME,
  MAX_WEEK_RANGE,
  normalizeHexColor,
  randomPaletteColor,
  safeCourseColor,
} from './timetableUtils';

/* ============================ CSV 基础 ============================ */

export interface CsvParseResult {
  rows: string[][];
  error?: string;
}

export function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, '');
}

/** 健壮的小 CSV 解析器：支持引号、转义引号 ""、字段内逗号/换行、CRLF / LF / CR。 */
export function parseCsvRows(input: string): CsvParseResult {
  const s = stripBom(input);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      row.push(field);
      field = '';
      i += 1;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && s[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
      continue;
    }
    field += ch;
    i += 1;
  }

  if (inQuotes) {
    return { rows: [], error: 'CSV 中存在未闭合的引号，请检查带引号的字段是否成对。' };
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return { rows };
}

const CSV_HEADER = ['课程名', '教师', '地点', '星期', '开始节', '结束节', '起始周', '结束周', '单双周', '颜色', '备注'];

export const CSV_COLUMN_HINT = '课程名,教师,地点,星期(1-7),开始节,结束节,起始周,结束周,单双周(all/odd/even),颜色,备注';

function csvEscape(value: string): string {
  const v = value == null ? '' : String(value);
  if (/[",\r\n]/.test(v) || /^\s|\s$/.test(v)) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

export function courseToCsvRow(c: Course): string[] {
  return [
    c.name || '',
    c.teacher || '',
    c.location || '',
    String(c.day),
    String(c.startPeriod),
    String(c.endPeriod),
    String(c.weeksStart),
    String(c.weeksEnd),
    c.parity || 'all',
    normalizeHexColor(c.color) || '',
    c.note || '',
  ];
}

export function sortCoursesForExport(courses: Course[]): Course[] {
  return courses
    .slice()
    .sort(
      (a, b) =>
        a.day - b.day ||
        a.startPeriod - b.startPeriod ||
        a.endPeriod - b.endPeriod ||
        a.name.localeCompare(b.name, 'zh'),
    );
}

export function coursesToCsv(courses: Course[]): string {
  const lines = [CSV_HEADER.map(csvEscape).join(',')];
  for (const c of sortCoursesForExport(courses)) {
    lines.push(courseToCsvRow(c).map(csvEscape).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

export function coursesToJson(courses: Course[]): string {
  return JSON.stringify(sortCoursesForExport(courses), null, 2);
}

/* ============================ 示例模板 ============================ */

function templateCourses(): Course[] {
  return [
    {
      id: 'c_demo_math',
      name: '高等数学',
      teacher: '李老师',
      location: '教三 201',
      color: '#2f7d6d',
      note: '每周一、周三上午',
      day: 1,
      startPeriod: 1,
      endPeriod: 2,
      weeksStart: 1,
      weeksEnd: 16,
      parity: 'all',
    },
    {
      id: 'c_demo_eng',
      name: '大学英语',
      teacher: '陈老师',
      location: '外语楼 305',
      color: '#3b6fa0',
      day: 2,
      startPeriod: 3,
      endPeriod: 4,
      weeksStart: 1,
      weeksEnd: 16,
      parity: 'all',
    },
    {
      id: 'c_demo_phy',
      name: '大学物理实验',
      teacher: '赵老师',
      location: '物理实验中心',
      color: '#b0863f',
      note: '双周实验，需提前预习',
      day: 4,
      startPeriod: 7,
      endPeriod: 8,
      weeksStart: 2,
      weeksEnd: 14,
      parity: 'even',
    },
  ];
}

export function templateCsv(): string {
  return coursesToCsv(templateCourses());
}

export function templateJson(): string {
  return coursesToJson(templateCourses());
}

/* ============================ 导入解析 / 校验 ============================ */

export type ImportFormat = 'auto' | 'json' | 'csv';
export type ActualFormat = 'json' | 'csv' | 'jw';

export interface ImportParseOptions {
  format: ImportFormat;
  filename?: string;
  /** 当前课表节次数量（课程节次不能超出） */
  periodsCount: number;
  /** 已有课程 id（避免新 id 冲突） */
  takenIds?: Iterable<string>;
}

export interface ImportParseOutput {
  format: ActualFormat;
  courses: Course[];
  errors: string[];
  maxWeek: number;
}

export function detectImportFormat(text: string, format: ImportFormat, filename?: string): ActualFormat {
  if (format !== 'auto') return format;
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.csv')) return 'csv';
  const t = stripBom(text).trim();
  if (t.startsWith('[') || t.startsWith('{')) return 'json';
  return 'csv';
}

type RawField =
  | 'name'
  | 'teacher'
  | 'location'
  | 'day'
  | 'startPeriod'
  | 'endPeriod'
  | 'weeksStart'
  | 'weeksEnd'
  | 'parity'
  | 'color'
  | 'note';

type RawCourse = Partial<Record<RawField, unknown>>;

const CSV_KEYS: RawField[] = [
  'name',
  'teacher',
  'location',
  'day',
  'startPeriod',
  'endPeriod',
  'weeksStart',
  'weeksEnd',
  'parity',
  'color',
  'note',
];

const HEADER_ALIASES: Record<RawField, string[]> = {
  name: ['课程名', '课程名称', '名称', 'name', 'course', 'coursename'],
  teacher: ['教师', '老师', 'teacher'],
  location: ['地点', '教室', 'location', 'room'],
  day: ['星期', '周几', 'day', 'weekday'],
  startPeriod: ['开始节', '起始节', 'startperiod', 'start'],
  endPeriod: ['结束节', 'endperiod', 'end'],
  weeksStart: ['起始周', '开始周', 'weeksstart'],
  weeksEnd: ['结束周', 'weeksend'],
  parity: ['单双周', '单双', '周次类型', 'parity'],
  color: ['颜色', 'color'],
  note: ['备注', 'note', 'remark'],
};

const REQUIRED_HEADER_KEYS: RawField[] = ['name', 'day', 'startPeriod', 'endPeriod', 'weeksStart', 'weeksEnd'];

const HEADER_LABELS: Record<RawField, string> = {
  name: '课程名',
  teacher: '教师',
  location: '地点',
  day: '星期',
  startPeriod: '开始节',
  endPeriod: '结束节',
  weeksStart: '起始周',
  weeksEnd: '结束周',
  parity: '单双周',
  color: '颜色',
  note: '备注',
};

function normalizeHeaderCell(cell: string): string {
  return String(cell || '')
    .toLowerCase()
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[\s:：]/g, '')
    .trim();
}

function looksLikeHeader(row: string[]): boolean {
  const cells = row.map(normalizeHeaderCell);
  if (!cells.length) return false;
  if (HEADER_ALIASES.name.includes(cells[0])) return true;
  const joined = cells.join('|');
  return joined.includes('开始节') && joined.includes('结束节');
}

function buildHeaderMap(headerRow: string[]): Partial<Record<RawField, number>> {
  const map: Partial<Record<RawField, number>> = {};
  const cells = headerRow.map(normalizeHeaderCell);
  for (const key of CSV_KEYS) {
    const aliases = HEADER_ALIASES[key];
    const idx = cells.findIndex((cell) => cell !== '' && aliases.includes(cell));
    if (idx >= 0 && map[key] == null) map[key] = idx;
  }
  return map;
}

function toText(v: unknown): { value: string; bad: boolean } {
  if (v == null) return { value: '', bad: false };
  if (typeof v === 'string') return { value: v.trim(), bad: false };
  if (typeof v === 'number' || typeof v === 'boolean') return { value: String(v).trim(), bad: false };
  return { value: '', bad: true };
}

function toInt(v: unknown): number | null {
  if (typeof v === 'number') return Number.isInteger(v) ? v : null;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!/^[+-]?\d+$/.test(s)) return null;
    const n = Number(s);
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

function parseParityValue(v: unknown): { value: WeekParity; bad: boolean } {
  if (v == null) return { value: 'all', bad: false };
  const s = String(v).trim().toLowerCase();
  if (s === '' || s === 'all' || s === '全部' || s === '全周' || s === '每周' || s === '无') {
    return { value: 'all', bad: false };
  }
  if (s === 'odd' || s === '单' || s === '单周' || s === '单数') return { value: 'odd', bad: false };
  if (s === 'even' || s === '双' || s === '双周' || s === '双数') return { value: 'even', bad: false };
  return { value: 'all', bad: true };
}

interface NormalizeCtx {
  periodsCount: number;
  takenIds: Set<string>;
}

function makeCourseId(ctx: NormalizeCtx): string {
  for (let i = 0; i < 30; i++) {
    const id = uid('c');
    if (!ctx.takenIds.has(id)) {
      ctx.takenIds.add(id);
      return id;
    }
  }
  const id = uid('c');
  ctx.takenIds.add(id);
  return id;
}

interface NormalizeResult {
  course: Course | null;
  errors: string[];
}

/** 校验并规整单门课程：字段齐全、范围合法；id 重新生成；颜色缺省取随机色板色。 */
function normalizeRawCourse(raw: RawCourse, baseLabel: string, ctx: NormalizeCtx): NormalizeResult {
  const local: string[] = [];

  const nameR = toText(raw.name);
  if (nameR.bad) local.push('课程名需为文本');
  const name = nameR.value;
  if (!name && !nameR.bad) local.push('缺少课程名');
  else if (name.length > MAX_COURSE_NAME) local.push(`课程名过长（最多 ${MAX_COURSE_NAME} 字）`);

  const teacherR = toText(raw.teacher);
  if (teacherR.bad) local.push('教师需为文本');
  const locationR = toText(raw.location);
  if (locationR.bad) local.push('地点需为文本');
  const noteR = toText(raw.note);
  if (noteR.bad) local.push('备注需为文本');

  const day = toInt(raw.day);
  if (day == null || day < 1 || day > 7) local.push('星期需为 1–7 的整数');

  const startPeriod = toInt(raw.startPeriod);
  const endPeriod = toInt(raw.endPeriod);
  if (startPeriod == null || startPeriod < 1) local.push('开始节需为正整数');
  if (endPeriod == null || endPeriod < 1) local.push('结束节需为正整数');
  if (startPeriod != null && endPeriod != null && startPeriod >= 1 && endPeriod >= 1 && endPeriod < startPeriod) {
    local.push('结束节不能早于开始节');
  }
  if (startPeriod != null && startPeriod > ctx.periodsCount) {
    local.push(`开始节 ${startPeriod} 超出当前课表节次范围（共 ${ctx.periodsCount} 节）`);
  }
  if (endPeriod != null && endPeriod > ctx.periodsCount) {
    local.push(`结束节 ${endPeriod} 超出当前课表节次范围（共 ${ctx.periodsCount} 节）`);
  }

  const weeksStart = toInt(raw.weeksStart);
  const weeksEnd = toInt(raw.weeksEnd);
  if (weeksStart == null || weeksStart < 1) local.push('起始周需为正整数');
  if (weeksEnd == null || weeksEnd < 1) local.push('结束周需为正整数');
  if (weeksStart != null && weeksEnd != null && weeksStart >= 1 && weeksEnd >= 1 && weeksEnd < weeksStart) {
    local.push('结束周不能早于起始周');
  }
  if (weeksStart != null && weeksStart > MAX_WEEK_RANGE) local.push(`起始周超出上限（最多 ${MAX_WEEK_RANGE} 周）`);
  if (weeksEnd != null && weeksEnd > MAX_WEEK_RANGE) local.push(`结束周超出上限（最多 ${MAX_WEEK_RANGE} 周）`);

  const parityR = parseParityValue(raw.parity);
  if (parityR.bad) local.push('单双周需为 all / odd / even（或 每周 / 单周 / 双周）');

  const colorR = toText(raw.color);
  let color = '';
  if (colorR.bad) {
    local.push('颜色需为文本（如 #2f7d6d）');
  } else if (colorR.value === '') {
    color = randomPaletteColor();
  } else {
    const norm = normalizeHexColor(colorR.value);
    if (!norm) local.push(`颜色格式应为 #RRGGBB（当前为「${colorR.value}」）`);
    else color = norm;
  }

  const label = `${baseLabel}${name ? `「${name}」` : ''}`;
  if (local.length > 0) {
    return { course: null, errors: local.map((m) => `${label}：${m}`) };
  }

  const course: Course = {
    id: makeCourseId(ctx),
    name,
    teacher: teacherR.value || undefined,
    location: locationR.value || undefined,
    color,
    note: noteR.value || undefined,
    day: day as number,
    startPeriod: startPeriod as number,
    endPeriod: endPeriod as number,
    weeksStart: weeksStart as number,
    weeksEnd: weeksEnd as number,
    parity: parityR.value,
  };
  return { course, errors: [] };
}

function canonicalizeJsonItem(obj: Record<string, unknown>): RawCourse {
  const pick = (keys: string[]): unknown => {
    for (const k of keys) {
      if (Object.prototype.hasOwnProperty.call(obj, k)) return obj[k];
    }
    return undefined;
  };
  return {
    name: pick(['name', '课程名', '课程名称', 'title']),
    teacher: pick(['teacher', '教师', '老师']),
    location: pick(['location', '地点', '教室']),
    day: pick(['day', '星期', 'weekday']),
    startPeriod: pick(['startPeriod', '开始节', 'start']),
    endPeriod: pick(['endPeriod', '结束节', 'end']),
    weeksStart: pick(['weeksStart', '起始周', '开始周']),
    weeksEnd: pick(['weeksEnd', '结束周']),
    parity: pick(['parity', '单双周', '周次类型']),
    color: pick(['color', '颜色']),
    note: pick(['note', '备注']),
  };
}

function parseJsonImport(text: string, ctx: NormalizeCtx): ImportParseOutput {
  const errors: string[] = [];
  let data: unknown;
  try {
    data = JSON.parse(stripBom(text));
  } catch (e) {
    return {
      format: 'json',
      courses: [],
      errors: [`JSON 解析失败：${e instanceof Error ? e.message : '格式不正确'}`],
      maxWeek: 0,
    };
  }

  let list: unknown[];
  if (Array.isArray(data)) {
    list = data;
  } else if (data && typeof data === 'object' && Array.isArray((data as { courses?: unknown }).courses)) {
    list = (data as { courses: unknown[] }).courses;
  } else {
    return {
      format: 'json',
      courses: [],
      errors: ['JSON 格式应为课程数组（Course[]），或包含 courses 数组的对象（{ "courses": [...] }）。'],
      maxWeek: 0,
    };
  }

  if (list.length === 0) {
    return { format: 'json', courses: [], errors: ['JSON 中没有课程数据（课程数组为空）。'], maxWeek: 0 };
  }

  const courses: Course[] = [];
  list.forEach((item, idx) => {
    const base = `第 ${idx + 1} 门课程`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${base}：应为 JSON 对象。`);
      return;
    }
    const raw = canonicalizeJsonItem(item as Record<string, unknown>);
    const res = normalizeRawCourse(raw, base, ctx);
    if (res.errors.length) errors.push(...res.errors);
    if (res.course) courses.push(res.course);
  });

  const maxWeek = courses.reduce((m, c) => Math.max(m, c.weeksEnd), 0);
  return { format: 'json', courses, errors, maxWeek };
}

function csvRowToRaw(cells: string[], headerMap: Partial<Record<RawField, number>> | null): { raw: RawCourse; error?: string } {
  if (headerMap) {
    const raw: RawCourse = {};
    for (const key of CSV_KEYS) {
      const idx = headerMap[key];
      if (idx != null && idx < cells.length) raw[key] = cells[idx];
    }
    return { raw };
  }
  if (cells.length < 8) {
    return {
      raw: {},
      error: `列数不足（至少需要 8 列：课程名、教师、地点、星期、开始节、结束节、起始周、结束周；当前 ${cells.length} 列）`,
    };
  }
  if (cells.length > 11) {
    const extraNonEmpty = cells.slice(11).some((c) => c.trim() !== '');
    if (extraNonEmpty) {
      return { raw: {}, error: `列数过多（最多 11 列；当前 ${cells.length} 列）` };
    }
  }
  const padded = cells.slice(0, 11);
  while (padded.length < 11) padded.push('');
  const raw: RawCourse = {};
  CSV_KEYS.forEach((key, i) => {
    raw[key] = padded[i];
  });
  return { raw };
}

function parseCsvImport(text: string, ctx: NormalizeCtx): ImportParseOutput {
  const parsed = parseCsvRows(text);
  if (parsed.error) {
    return { format: 'csv', courses: [], errors: [parsed.error], maxWeek: 0 };
  }
  // 去掉整行为空的记录
  const rows = parsed.rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  if (rows.length === 0) {
    return { format: 'csv', courses: [], errors: ['CSV 中没有内容。'], maxWeek: 0 };
  }

  const errors: string[] = [];
  let headerMap: Partial<Record<RawField, number>> | null = null;
  let dataRows = rows;
  if (looksLikeHeader(rows[0])) {
    const map = buildHeaderMap(rows[0]);
    headerMap = map;
    const missing = REQUIRED_HEADER_KEYS.filter((k) => map[k] == null);
    if (missing.length > 0) {
      return {
        format: 'csv',
        courses: [],
        errors: [`CSV 表头缺少必要列：${missing.map((k) => HEADER_LABELS[k]).join('、')}。请参考标准列顺序或下载示例模板。`],
        maxWeek: 0,
      };
    }
    dataRows = rows.slice(1);
  }

  if (dataRows.length === 0) {
    return { format: 'csv', courses: [], errors: ['CSV 中没有课程记录（除表头外没有数据行）。'], maxWeek: 0 };
  }

  const courses: Course[] = [];
  dataRows.forEach((cells, idx) => {
    const base = `第 ${idx + 1} 条记录`;
    const mapped = csvRowToRaw(cells, headerMap);
    if (mapped.error) {
      errors.push(`${base}：${mapped.error}`);
      return;
    }
    const res = normalizeRawCourse(mapped.raw, base, ctx);
    if (res.errors.length) errors.push(...res.errors);
    if (res.course) courses.push(res.course);
  });

  const maxWeek = courses.reduce((m, c) => Math.max(m, c.weeksEnd), 0);
  return { format: 'csv', courses, errors, maxWeek };
}

/** 解析并校验导入文本（JSON / CSV），返回规整后的课程（新 id）与错误列表。 */
export function parseImportText(text: string, options: ImportParseOptions): ImportParseOutput {
  const format = detectImportFormat(text, options.format, options.filename);
  const clean = stripBom(String(text || ''));
  const ctx: NormalizeCtx = {
    periodsCount: Math.max(1, options.periodsCount),
    takenIds: new Set<string>(options.takenIds || []),
  };
  if (clean.trim() === '') {
    return { format, courses: [], errors: ['内容为空，请选择文件或粘贴 JSON / CSV 内容。'], maxWeek: 0 };
  }
  return format === 'json' ? parseJsonImport(clean, ctx) : parseCsvImport(clean, ctx);
}

/* ============================ 导入冲突分析 ============================ */

export interface ImportConflictEntry {
  course: Course;
  conflicts: Array<{ conflict: Conflict; source: 'existing' | 'imported' }>;
}

/**
 * 顺序检测导入课程的冲突：
 * - 与现有课程冲突 → source='existing'
 * - 与本次导入中排在前面的课程冲突 → source='imported'
 * 返回所有存在冲突的导入课程（顺序与输入一致）。
 */
export function analyzeImportConflicts(imported: Course[], existing: Course[]): ImportConflictEntry[] {
  const existingIds = new Set(existing.map((c) => c.id));
  const seen: Course[] = existing.slice();
  const out: ImportConflictEntry[] = [];
  for (const c of imported) {
    const found = findCourseConflicts(seen, c);
    if (found.length > 0) {
      out.push({
        course: c,
        conflicts: found.map((conflict) => ({
          conflict,
          source: existingIds.has(conflict.other.id) ? 'existing' : 'imported',
        })),
      });
    }
    seen.push(c);
  }
  return out;
}

/* ============================ 浏览器下载 / 剪贴板 ============================ */

export function exportFileName(kind: 'json' | 'csv'): string {
  return `Z-study 课表-${ymd(Date.now())}.${kind}`;
}

/** 触发浏览器下载（Blob + a[download]） */
export function downloadText(filename: string, content: string, mime: string): void {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      try {
        a.remove();
      } catch {
        /* ignore */
      }
      URL.revokeObjectURL(url);
    }, 1200);
  } catch (e) {
    console.error('[timetable] download failed', e);
  }
}

/** 复制到剪贴板（navigator.clipboard，失败时回退 execCommand） */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 回退 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'readonly');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.left = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** 颜色兜底（预览/导出时使用） */
export function exportColor(c: Course): string {
  return safeCourseColor(c.color);
}
