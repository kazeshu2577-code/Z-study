/* 笔记模块纯工具：筛选排序、文件夹统计、摘要、Markdown 编辑命令。 */

import type { Folder, Note } from '../../types';
import { plainText } from '../../lib/markdown';

/** 'all' | 'uncategorized' | 文件夹 id */
export type NoteFilter = 'all' | 'uncategorized' | string;

export type EditorMode = 'edit' | 'split' | 'preview';

export interface NoteDraft {
  noteId: string;
  title: string;
  content: string;
}

export interface NoteStats {
  /** 字数：中文按字 + 英文/数字按词 */
  words: number;
  /** 字符数（含空白） */
  chars: number;
}

export interface EditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

export type EditTransform = (value: string, start: number, end: number) => EditResult;

/* ---------------- 统计 / 摘要 ---------------- */

export function countStats(text: string): NoteStats {
  const src = text || '';
  const cjkRe = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
  const cjk = (src.match(cjkRe) || []).length;
  const latin = (src.replace(cjkRe, ' ').match(/[A-Za-z0-9_]+(?:['’-][A-Za-z0-9_]+)*/g) || []).length;
  return { words: cjk + latin, chars: src.length };
}

/** 列表摘要：去掉 Markdown 标记；搜索时尽量截取命中位置附近 */
export function makeExcerpt(content: string, query: string, max = 92): string {
  const plain = plainText(content || '', 4000);
  if (!plain) return '';
  const q = query.trim();
  if (q) {
    const idx = plain.toLowerCase().indexOf(q.toLowerCase());
    if (idx >= 0) {
      const before = 20;
      const start = Math.max(0, idx - before);
      const end = Math.min(plain.length, idx + q.length + Math.max(24, max - q.length - before));
      return `${start > 0 ? '…' : ''}${plain.slice(start, end)}${end < plain.length ? '…' : ''}`;
    }
  }
  return plain.length > max ? `${plain.slice(0, max)}…` : plain;
}

export interface HighlightPart {
  text: string;
  hit: boolean;
}

/** 把文本按搜索词切分成可高亮的片段（忽略大小写） */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const q = query.trim();
  if (!q || !text) return [{ text: text || '', hit: false }];
  const lower = text.toLowerCase();
  const ql = q.toLowerCase();
  const parts: HighlightPart[] = [];
  let from = 0;
  while (from < text.length) {
    const idx = lower.indexOf(ql, from);
    if (idx < 0) {
      parts.push({ text: text.slice(from), hit: false });
      break;
    }
    if (idx > from) parts.push({ text: text.slice(from, idx), hit: false });
    parts.push({ text: text.slice(idx, idx + q.length), hit: true });
    from = idx + q.length;
  }
  return parts;
}

/* ---------------- 文件夹 / 笔记筛选 ---------------- */

export interface FolderTreeNode {
  folder: Folder;
  children: FolderTreeNode[];
}

/** 按 order / createdAt / 名称排序构建多级文件夹树（对孤儿与环做防御） */
export function buildFolderTree(folders: Folder[]): FolderTreeNode[] {
  const byId = new Map<string, FolderTreeNode>();
  for (const f of folders) byId.set(f.id, { folder: f, children: [] });
  const roots: FolderTreeNode[] = [];
  for (const f of folders) {
    const node = byId.get(f.id);
    if (!node) continue;
    const parentId = f.parentId ?? null;
    const parent = parentId ? byId.get(parentId) : undefined;
    let cyclic = false;
    let cur: string | null = parentId;
    const seen = new Set<string>();
    while (cur) {
      if (cur === f.id || seen.has(cur)) {
        cyclic = true;
        break;
      }
      seen.add(cur);
      const pf = byId.get(cur);
      cur = pf ? pf.folder.parentId ?? null : null;
    }
    if (parent && !cyclic) parent.children.push(node);
    else roots.push(node);
  }
  const sortRec = (nodes: FolderTreeNode[]) => {
    nodes.sort(
      (a, b) =>
        (a.folder.order ?? 0) - (b.folder.order ?? 0) ||
        a.folder.createdAt - b.folder.createdAt ||
        a.folder.name.localeCompare(b.folder.name, 'zh-Hans-CN'),
    );
    for (const n of nodes) sortRec(n.children);
  };
  sortRec(roots);
  return roots;
}

/** 某文件夹及其全部后代的 id 集合 */
export function descendantIds(folders: Folder[], rootId: string): Set<string> {
  const out = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of folders) {
      if (f.parentId && out.has(f.parentId) && !out.has(f.id)) {
        out.add(f.id);
        changed = true;
      }
    }
  }
  return out;
}

export function folderNameOf(folders: Folder[], folderId: string | null | undefined): string {
  if (!folderId) return '未分类';
  return folders.find((f) => f.id === folderId)?.name || '未分类';
}

export interface FolderCounts {
  all: number;
  uncategorized: number;
  /** 每个文件夹（含子文件夹）中的未删除笔记数 */
  byFolder: Record<string, number>;
  trash: number;
}

export function computeCounts(notes: Note[], folders: Folder[]): FolderCounts {
  const folderIds = new Set(folders.map((f) => f.id));
  const parentOf = new Map<string, string | null>(folders.map((f) => [f.id, f.parentId ?? null]));
  const byFolder: Record<string, number> = {};
  let all = 0;
  let uncategorized = 0;
  let trash = 0;
  for (const n of notes) {
    if (n.deletedAt) {
      trash += 1;
      continue;
    }
    all += 1;
    const fid = n.folderId && folderIds.has(n.folderId) ? n.folderId : null;
    if (!fid) {
      uncategorized += 1;
      continue;
    }
    let cur: string | null | undefined = fid;
    const guard = new Set<string>();
    while (cur && !guard.has(cur)) {
      guard.add(cur);
      byFolder[cur] = (byFolder[cur] ?? 0) + 1;
      cur = parentOf.get(cur) ?? null;
    }
  }
  return { all, uncategorized, byFolder, trash };
}

export function sortNotes(list: Note[]): Note[] {
  return [...list].sort(
    (a, b) =>
      Number(!!b.pinned) - Number(!!a.pinned) ||
      (b.updatedAt || 0) - (a.updatedAt || 0) ||
      (b.createdAt || 0) - (a.createdAt || 0),
  );
}

/** 回收站：按删除时间倒序 */
export function sortTrash(notes: Note[]): Note[] {
  return notes
    .filter((n) => !!n.deletedAt)
    .sort(
      (a, b) =>
        (b.deletedAt || 0) - (a.deletedAt || 0) ||
        (b.updatedAt || 0) - (a.updatedAt || 0),
    );
}

/**
 * 当前列表（已排序）。搜索时在全部未删除笔记中匹配标题与正文（忽略文件夹筛选）；
 * 回收站笔记永不参与主列表/搜索。
 */
export function filterNotes(notes: Note[], folders: Folder[], filter: NoteFilter, query: string): Note[] {
  const q = query.trim().toLowerCase();
  const alive = notes.filter((n) => !n.deletedAt);
  if (q) {
    return sortNotes(
      alive.filter(
        (n) =>
          (n.title || '').toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q),
      ),
    );
  }
  if (filter === 'all') return sortNotes(alive);
  if (filter === 'uncategorized') {
    const ids = new Set(folders.map((f) => f.id));
    return sortNotes(alive.filter((n) => !n.folderId || !ids.has(n.folderId)));
  }
  const ids = descendantIds(folders, filter);
  return sortNotes(alive.filter((n) => !!n.folderId && ids.has(n.folderId)));
}

/** 全部标签（去重、忽略回收站） */
export function collectTags(notes: Note[]): string[] {
  const set = new Set<string>();
  for (const n of notes) {
    if (n.deletedAt) continue;
    for (const t of n.tags || []) {
      const v = (t || '').trim();
      if (v) set.add(v);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
}

export const MAX_TAGS = 8;
export const MAX_TAG_LEN = 16;

export function normalizeTags(tags: string[]): string[] {
  const out: string[] = [];
  for (const raw of tags) {
    const t = (raw || '').replace(/^#+/, '').trim().slice(0, MAX_TAG_LEN);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

/* ---------------- Markdown 编辑命令（作用于选区） ---------------- */

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function starRun(str: string, from: number, dir: -1 | 1): number {
  let n = 0;
  if (dir === -1) {
    let i = from - 1;
    while (i >= 0 && str[i] === '*') {
      n += 1;
      i -= 1;
    }
  } else {
    let i = from;
    while (i < str.length && str[i] === '*') {
      n += 1;
      i += 1;
    }
  }
  return n;
}

/**
 * 斜体切换：正确处理与粗体（**、***）的叠加关系，避免把粗体误判成斜体。
 * - `**粗体**` 加斜体 → `***粗斜体***`；`***粗斜体***` 去斜体 → `**粗体**`
 * - 选区在 `**粗体**` 内部加斜体 → `***粗体***`
 */
export function toggleItalic(value: string, start: number, end: number): EditResult {
  const len = value.length;
  const s = clamp(start, 0, len);
  const e = clamp(end, s, len);
  const sel = value.slice(s, e);

  if (s === e) {
    const ph = '斜体文字';
    const insert = `*${ph}*`;
    return {
      value: value.slice(0, s) + insert + value.slice(e),
      selectionStart: s + 1,
      selectionEnd: s + 1 + ph.length,
    };
  }

  // 1) 选区自身带星号标记
  if (sel.length >= 6 && sel.startsWith('***') && sel.endsWith('***')) {
    const inner = sel.slice(3, -3);
    return {
      value: value.slice(0, s) + `**${inner}**` + value.slice(e),
      selectionStart: s + 2,
      selectionEnd: e - 2,
    };
  }
  if (sel.length >= 4 && sel.startsWith('**') && sel.endsWith('**')) {
    return {
      value: value.slice(0, s) + `*${sel}*` + value.slice(e),
      selectionStart: s + 1,
      selectionEnd: e + 1,
    };
  }
  if (sel.length >= 2 && sel.startsWith('*') && sel.endsWith('*')) {
    const inner = sel.slice(1, -1);
    return {
      value: value.slice(0, s) + inner + value.slice(e),
      selectionStart: s,
      selectionEnd: s + inner.length,
    };
  }

  // 2) 选区紧邻的星号
  const beforeRun = starRun(value, s, -1);
  const afterRun = starRun(value, e, 1);
  if (beforeRun >= 1 && afterRun >= 1) {
    if (beforeRun === 1 && afterRun === 1) {
      // 去掉外侧单个 *
      return {
        value: value.slice(0, s - 1) + sel + value.slice(e + 1),
        selectionStart: s - 1,
        selectionEnd: e - 1,
      };
    }
    if (beforeRun >= 3 && afterRun >= 3) {
      // ***...*** 内去斜体，保留粗体
      return {
        value: value.slice(0, s - 1) + sel + value.slice(e + 1),
        selectionStart: s - 1,
        selectionEnd: e - 1,
      };
    }
    // **...** 内加斜体（内侧补 *，变成 ***...***）
    return {
      value: value.slice(0, s) + `*${sel}*` + value.slice(e),
      selectionStart: s + 1,
      selectionEnd: e + 1,
    };
  }

  return {
    value: value.slice(0, s) + `*${sel}*` + value.slice(e),
    selectionStart: s + 1,
    selectionEnd: e + 1,
  };
}

/** 用标记包裹选区；再次应用同标记则取消；无选区时插入占位文字并选中它 */
export function wrapSelection(
  value: string,
  start: number,
  end: number,
  before: string,
  after: string,
  placeholder: string,
): EditResult {
  if (before === '*' && after === '*') return toggleItalic(value, start, end);
  const len = value.length;
  const s = clamp(start, 0, len);
  const e = clamp(end, s, len);
  const selected = value.slice(s, e);
  // 选区本身包含标记 → 去掉
  if (
    selected.length >= before.length + after.length &&
    selected.startsWith(before) &&
    selected.endsWith(after)
  ) {
    const inner = selected.slice(before.length, selected.length - after.length);
    return {
      value: value.slice(0, s) + inner + value.slice(e),
      selectionStart: s,
      selectionEnd: s + inner.length,
    };
  }
  // 选区外侧紧邻标记 → 去掉
  const hasBefore = s >= before.length && value.slice(s - before.length, s) === before;
  const hasAfter = value.slice(e, e + after.length) === after;
  if (hasBefore && hasAfter) {
    return {
      value: value.slice(0, s - before.length) + selected + value.slice(e + after.length),
      selectionStart: s - before.length,
      selectionEnd: e - before.length,
    };
  }
  if (s === e) {
    const insert = before + placeholder + after;
    return {
      value: value.slice(0, s) + insert + value.slice(e),
      selectionStart: s + before.length,
      selectionEnd: s + before.length + placeholder.length,
    };
  }
  return {
    value: value.slice(0, s) + before + selected + after + value.slice(e),
    selectionStart: s + before.length,
    selectionEnd: e + before.length,
  };
}

interface LineBlock {
  s: number;
  e: number;
  lineStart: number;
  lineEnd: number;
  lines: string[];
}

function getLineBlock(value: string, start: number, end: number): LineBlock {
  const len = value.length;
  const s = clamp(start, 0, len);
  const e = clamp(end, s, len);
  const lineStart = value.lastIndexOf('\n', s - 1) + 1;
  let adjEnd = e;
  if (e > s && value[e - 1] === '\n') adjEnd = e - 1;
  let lineEnd = value.indexOf('\n', adjEnd);
  if (lineEnd === -1) lineEnd = len;
  return { s, e, lineStart, lineEnd, lines: value.slice(lineStart, lineEnd).split('\n') };
}

function buildLineResult(value: string, block: LineBlock, newLines: string[]): EditResult {
  const newBlock = newLines.join('\n');
  const nextValue = value.slice(0, block.lineStart) + newBlock + value.slice(block.lineEnd);
  if (block.s === block.e) {
    const offset = block.s - block.lineStart;
    const delta = newBlock.length - (block.lineEnd - block.lineStart);
    const nextOffset = clamp(offset + delta, 0, newBlock.length);
    const pos = block.lineStart + nextOffset;
    return { value: nextValue, selectionStart: pos, selectionEnd: pos };
  }
  return {
    value: nextValue,
    selectionStart: block.lineStart,
    selectionEnd: block.lineStart + newBlock.length,
  };
}

/** 对选中的非空行做变换（空白行保持不动；若全是空白则只处理第一行） */
function mapTargetLines(lines: string[], fn: (line: string, index: number) => string): string[] {
  const anyNonEmpty = lines.some((l) => l.trim() !== '');
  if (!anyNonEmpty) return lines.map((l, i) => (i === 0 ? fn(l, 0) : l));
  return lines.map((l, i) => (l.trim() === '' ? l : fn(l, i)));
}

/** 设置标题级别（0 = 正文） */
export function setHeading(value: string, start: number, end: number, level: 0 | 1 | 2 | 3): EditResult {
  const block = getLineBlock(value, start, end);
  const prefix = level > 0 ? `${'#'.repeat(level)} ` : '';
  const newLines = mapTargetLines(block.lines, (line) => {
    const indentMatch = /^(\s*)/.exec(line);
    const indent = indentMatch ? indentMatch[1] : '';
    let rest = line.slice(indent.length);
    rest = rest.replace(/^#{1,6}\s+/, '');
    return indent + prefix + rest;
  });
  return buildLineResult(value, block, newLines);
}

export type ListKind = 'ul' | 'ol' | 'task';

function stripListPrefix(line: string): { indent: string; body: string } {
  const indentMatch = /^(\s*)/.exec(line);
  const indent = indentMatch ? indentMatch[1] : '';
  let rest = line.slice(indent.length);
  rest = rest.replace(/^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '');
  return { indent, body: rest };
}

function matchesListKind(line: string, kind: ListKind): boolean {
  if (kind === 'ul') {
    return /^\s*[-*+]\s+/.test(line) && !/^\s*[-*+]\s+\[[ xX]\]\s+/.test(line);
  }
  if (kind === 'ol') return /^\s*\d+[.)]\s+/.test(line);
  return /^\s*[-*+]\s+\[[ xX]\]\s+/.test(line);
}

/** 无序 / 有序 / 任务列表（再次应用同类型则取消） */
export function toggleList(value: string, start: number, end: number, kind: ListKind): EditResult {
  const block = getLineBlock(value, start, end);
  const nonEmpty = block.lines.filter((l) => l.trim() !== '');
  const allMatch = nonEmpty.length > 0 && nonEmpty.every((l) => matchesListKind(l, kind));
  let n = 0;
  const newLines = mapTargetLines(block.lines, (line) => {
    const { indent, body } = stripListPrefix(line);
    if (allMatch) return indent + body;
    n += 1;
    if (kind === 'ol') return `${indent}${n}. ${body}`;
    if (kind === 'task') return `${indent}- [ ] ${body}`;
    return `${indent}- ${body}`;
  });
  return buildLineResult(value, block, newLines);
}

/** 引用（再次应用则取消） */
export function toggleQuote(value: string, start: number, end: number): EditResult {
  const block = getLineBlock(value, start, end);
  const nonEmpty = block.lines.filter((l) => l.trim() !== '');
  const allQuoted = nonEmpty.length > 0 && nonEmpty.every((l) => /^\s*>/.test(l));
  const newLines = mapTargetLines(block.lines, (line) => {
    const indentMatch = /^(\s*)/.exec(line);
    const indent = indentMatch ? indentMatch[1] : '';
    let rest = line.slice(indent.length);
    rest = rest.replace(/^>\s?/, '');
    if (allQuoted) return indent + rest;
    return `> ${indent}${rest}`;
  });
  return buildLineResult(value, block, newLines);
}

/** 插入代码块 / 块级公式：选区放入其中；无选区则插入空块并把光标放在块内 */
function wrapBlock(
  value: string,
  start: number,
  end: number,
  open: string,
  close: string,
  placeholder = '',
): EditResult {
  const len = value.length;
  const s = clamp(start, 0, len);
  const e = clamp(end, s, len);
  const selected = value.slice(s, e);
  const before = value.slice(0, s);
  const after = value.slice(e);
  const pre = before && !before.endsWith('\n') ? '\n' : '';
  const post = after && !after.startsWith('\n') ? '\n' : '';
  const head = `${open}\n`;
  const tail = `\n${close}`;
  const inner = selected || placeholder;
  const next = before + pre + head + inner + tail + post + after;
  const innerStart = s + pre.length + head.length;
  return {
    value: next,
    selectionStart: innerStart,
    selectionEnd: innerStart + inner.length,
  };
}

export function insertCodeBlock(value: string, start: number, end: number): EditResult {
  return wrapBlock(value, start, end, '```', '```');
}

export function insertMathBlock(value: string, start: number, end: number): EditResult {
  return wrapBlock(value, start, end, '$$', '$$');
}

/** 插入图片 Markdown（独占一行），光标落在图片行之后 */
export function insertImageMarkdown(
  value: string,
  start: number,
  end: number,
  alt: string,
  url: string,
): EditResult {
  const len = value.length;
  const s = clamp(start, 0, len);
  const e = clamp(end, s, len);
  const safeAlt =
    (alt || '图片').replace(/[[\]\r\n]/g, ' ').replace(/\s+/g, ' ').trim() || '图片';
  const md = `![${safeAlt}](${url})`;
  const before = value.slice(0, s);
  const after = value.slice(e);
  const pre = before && !before.endsWith('\n') ? '\n' : '';
  const post = after && !after.startsWith('\n') ? '\n' : '';
  const next = before + pre + md + post + after;
  const pos = before.length + pre.length + md.length + post.length;
  return { value: next, selectionStart: pos, selectionEnd: pos };
}

/* ---------------- 多色文字 ---------------- */

export const TEXT_COLORS: Array<{ key: string; label: string; hex: string }> = [
  { key: '红', label: '红色', hex: '#c0504a' },
  { key: '橙', label: '橙色', hex: '#c67a2f' },
  { key: '黄', label: '黄色', hex: '#b0863f' },
  { key: '绿', label: '绿色', hex: '#3f8f5b' },
  { key: '青', label: '青色', hex: '#2f8a86' },
  { key: '蓝', label: '蓝色', hex: '#3b6fa0' },
  { key: '紫', label: '紫色', hex: '#7b5f9e' },
  { key: '灰', label: '灰色', hex: '#87938e' },
];

export function wrapColor(value: string, start: number, end: number, colorKey: string): EditResult {
  return wrapSelection(value, start, end, `[${colorKey}]`, `[/${colorKey}]`, '彩色文字');
}

/* ---------------- 大纲跳转辅助 ---------------- */

/** 第 targetIndex 个标题（与 extractHeadings 顺序一致）所在行号与行首偏移 */
export function headingLineInfo(
  content: string,
  targetIndex: number,
): { line: number; offset: number } | null {
  const lines = (content || '').split(/\r?\n/);
  let inCode = false;
  let count = 0;
  let offset = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
      offset += line.length + 1;
      continue;
    }
    if (!inCode && /^(#{1,4})\s+(.+?)\s*#*\s*$/.test(line)) {
      if (count === targetIndex) return { line: i, offset };
      count += 1;
    }
    offset += line.length + 1;
  }
  return null;
}

/* ---------------- 弹出层定位 ---------------- */

export interface PopoverRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PopoverPlacement {
  top: number;
  left: number;
}

/**
 * 计算 fixed 弹出层位置：优先在触发器下方、与触发器左/右对齐；
 * 超出视口时收进视口，底部空间不足时翻到触发器上方。
 */
export function computePopoverPosition(
  rect: PopoverRect,
  panel: { width: number; height: number },
  align: 'left' | 'right',
  viewport: { width: number; height: number },
  gap = 6,
  margin = 8,
): PopoverPlacement {
  const pw = Math.max(0, panel.width);
  const ph = Math.max(0, panel.height);
  let left = align === 'right' ? rect.right - pw : rect.left;
  left = Math.max(margin, Math.min(left, Math.max(margin, viewport.width - pw - margin)));
  let top = rect.bottom + gap;
  if (top + ph > viewport.height - margin) {
    const above = rect.top - gap - ph;
    top = above >= margin ? above : Math.max(margin, viewport.height - ph - margin);
  }
  return { top, left };
}
