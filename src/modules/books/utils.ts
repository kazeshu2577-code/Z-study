/* 电子书模块 · 纯工具函数（格式、颜色、几何、位置解析） */

import type { Book, BookFormat } from '../../types';

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

/** '#rrggbb' / '#rgb' → rgba() */
export function hexToRgba(hex: string, alpha: number): string {
  const raw = (hex || '').replace('#', '').trim();
  let full = raw;
  if (raw.length === 3) full = raw.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return `rgba(240, 198, 79, ${alpha})`;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** 将颜色与白色/黑色混合，用于深色阅读主题下的链接色 */
export function mixHex(hex: string, target: string, ratio: number): string {
  const parse = (h: string): [number, number, number] => {
    const raw = (h || '').replace('#', '');
    const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return [47, 125, 109];
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = parse(hex);
  const b = parse(target);
  const r = Math.round(a[0] + (b[0] - a[0]) * ratio);
  const g = Math.round(a[1] + (b[1] - a[1]) * ratio);
  const bl = Math.round(a[2] + (b[2] - a[2]) * ratio);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return '0 KB';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10 * 1024 ? 1 : 0)} KB`;
  return `${(size / 1024 / 1024).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function percentText(percent: number | undefined | null): string {
  const p = clamp01(Number(percent) || 0);
  return `${Math.round(p * 100)}%`;
}

/** 取标题首字（用于占位封面） */
export function titleInitial(title: string): string {
  const t = (title || '').trim();
  if (!t) return '书';
  return t.slice(0, 1).toUpperCase();
}

/** 书名在占位封面上的裁剪（最多 3 行左右） */
export function coverTitle(title: string): string {
  const t = (title || '未命名书籍').trim();
  return t.length > 42 ? `${t.slice(0, 42)}…` : t;
}

/* ------------------------------ 位置解析 ------------------------------ */

export function parsePdfLocation(location?: string): number | null {
  if (!location) return null;
  const m = /(\d+)/.exec(location);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function parseScrollLocation(location?: string): number | null {
  if (location == null || location === '') return null;
  const n = Number.parseFloat(location);
  if (!Number.isFinite(n)) return null;
  return clamp01(n);
}

export function pdfPercent(page: number, total: number): number {
  if (!total || total <= 0) return 0;
  return clamp01(page / total);
}

export function scrollLocation(percent: number): string {
  return clamp01(percent).toFixed(4);
}

/* ------------------------------ 侧栏排序 ------------------------------ */

export function sortBookmarksFor(book: Book, list: Book['bookmarks']): Book['bookmarks'] {
  const copy = [...list];
  if (book.format === 'pdf') {
    copy.sort((a, b) => (parsePdfLocation(a.location) || 0) - (parsePdfLocation(b.location) || 0));
  } else if (book.format === 'txt' || book.format === 'md') {
    copy.sort((a, b) => (parseScrollLocation(a.location) || 0) - (parseScrollLocation(b.location) || 0));
  } else {
    copy.sort((a, b) => a.createdAt - b.createdAt);
  }
  return copy;
}

/* ------------------------------ 选区几何 ------------------------------ */

export interface AnchorPos {
  x: number;
  y: number;
  place: 'above' | 'below';
}

/** 根据选区最后一个矩形计算浮动高亮条位置（视口坐标，fixed 定位） */
export function anchorFromRects(rects: DOMRect[]): AnchorPos | null {
  if (!rects.length) return null;
  const last = rects[rects.length - 1];
  if (last.width <= 0 && last.height <= 0) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const x = clamp(last.left + last.width / 2, 140, Math.max(140, vw - 140));
  if (last.top > 150) {
    return { x, y: Math.max(70, last.top - 10), place: 'above' };
  }
  return { x, y: Math.min(vh - 70, last.bottom + 12), place: 'below' };
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * 将浏览器选区 client rects 归一化为相对页面的 [x,y,w,h]（0..1），
 * 并合并同一行内相邻碎矩形，用于 PDF 高亮可视化。
 */
export function normalizeRects(clientRects: DOMRect[], pageRect: DOMRect): number[][] {
  if (pageRect.width <= 0 || pageRect.height <= 0) return [];
  interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
  }
  const boxes: Box[] = [];
  for (const r of clientRects) {
    if (r.width < 2 || r.height < 2) continue;
    const left = Math.max(r.left, pageRect.left);
    const right = Math.min(r.right, pageRect.right);
    const top = Math.max(r.top, pageRect.top);
    const bottom = Math.min(r.bottom, pageRect.bottom);
    if (right - left < 2 || bottom - top < 2) continue;
    boxes.push({
      x: clamp01((left - pageRect.left) / pageRect.width),
      y: clamp01((top - pageRect.top) / pageRect.height),
      w: clamp01((right - left) / pageRect.width),
      h: clamp01((bottom - top) / pageRect.height),
    });
  }
  if (!boxes.length) return [];
  boxes.sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: Box[] = [];
  for (const b of boxes) {
    const last = merged[merged.length - 1];
    if (last) {
      const sameLine = Math.abs(last.y - b.y) < Math.max(last.h, b.h) * 0.55 && Math.abs(last.h - b.h) < 0.07;
      const gap = b.x - (last.x + last.w);
      if (sameLine && gap > -0.02 && gap < 0.16) {
        const right = Math.max(last.x + last.w, b.x + b.w);
        const bottom = Math.max(last.y + last.h, b.y + b.h);
        last.x = Math.min(last.x, b.x);
        last.y = Math.min(last.y, b.y);
        last.w = right - last.x;
        last.h = bottom - last.y;
        continue;
      }
    }
    merged.push({ ...b });
  }
  return merged.map((b) => [round4(clamp01(b.x)), round4(clamp01(b.y)), round4(clamp01(b.w)), round4(clamp01(b.h))]);
}

/** 清理选中文本：合并空白、截断过长摘录 */
export function cleanSelectionText(raw: string, max = 4000): string {
  const t = (raw || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/**
 * 提取“当前可见页”的文字（用于整页朗读 / 整页翻译）：
 * 用 caretRangeFromPoint 取视口左上→右下的文本范围（TXT/MD 滚动阅读、EPUB 分页 iframe 都适用），
 * 取不到时退回到“与视口相交的文本节点”。
 */
export function extractVisiblePageText(
  doc: Document,
  viewport: { left: number; top: number; width: number; height: number },
  content: Element | null,
  max = 12000,
): string {
  if (!content) return '';
  const normalize = (raw: string): string =>
    (raw || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const clampMax = (s: string): string => (s.length > max ? `${s.slice(0, max)}…` : s);

  // 1) 首选：视口左上角到右下角的 caret 范围
  try {
    const win = doc.defaultView as (Window & { caretRangeFromPoint?: (x: number, y: number) => Range | null }) | null;
    const caret = win && typeof win.caretRangeFromPoint === 'function' ? win.caretRangeFromPoint.bind(doc) : null;
    if (caret) {
      const padX = Math.max(4, Math.min(40, viewport.width * 0.06));
      const padY = Math.max(4, Math.min(20, viewport.height * 0.04));
      const x1 = viewport.left + padX;
      const y1 = viewport.top + padY;
      const x2 = viewport.left + viewport.width - padX;
      const y2 = viewport.top + viewport.height - padY;
      const start = caret(x1, y1);
      const end = caret(x2, y2);
      if (
        start &&
        end &&
        content.contains(start.startContainer) &&
        content.contains(end.startContainer) &&
        start.compareBoundaryPoints(0, end) <= 0
      ) {
        const range = doc.createRange();
        range.setStart(start.startContainer, start.startOffset);
        range.setEnd(end.endContainer, end.endOffset);
        const text = normalize(range.toString());
        if (text.length >= 8) return clampMax(text);
      }
    }
  } catch {
    /* 继续走文本节点兜底 */
  }

  // 2) 兜底：收集与视口相交的文本节点
  const parts: string[] = [];
  try {
    const walker = doc.createTreeWalker(content, 4); // NodeFilter.SHOW_TEXT
    let node = walker.nextNode();
    while (node) {
      const value = node.nodeValue || '';
      if (value.trim()) {
        let visible = false;
        try {
          const range = doc.createRange();
          range.selectNodeContents(node);
          const rects = Array.from(range.getClientRects());
          visible = rects.some(
            (r) =>
              r.width > 0 &&
              r.height > 0 &&
              r.bottom > viewport.top + 1 &&
              r.top < viewport.top + viewport.height - 1 &&
              r.right > viewport.left + 1 &&
              r.left < viewport.left + viewport.width - 1,
          );
        } catch {
          visible = false;
        }
        if (visible) {
          const parent = node.parentElement;
          const isBlock = !!parent && /^(P|DIV|LI|H[1-6]|TR|TD|TH|BLOCKQUOTE|PRE|SECTION|ARTICLE|FIGCAPTION)$/i.test(parent.tagName);
          parts.push(value + (isBlock ? '\n' : ' '));
        }
      }
      node = walker.nextNode();
    }
  } catch {
    /* ignore */
  }
  return clampMax(normalize(parts.join('')));
}

/** 书名/作者等文本截断 */
export function truncate(s: string, max: number): string {
  const t = (s || '').trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** 从文件名推测标题（兜底） */
export function titleFromFileName(fileName: string): string {
  const base = (fileName || '').replace(/\.[^.]+$/, '');
  return base || '未命名书籍';
}

export function formatFromFileName(fileName: string): BookFormat {
  const ext = (fileName || '').toLowerCase().split('.').pop() || '';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'epub') return 'epub';
  if (ext === 'md' || ext === 'markdown') return 'md';
  return 'txt';
}
