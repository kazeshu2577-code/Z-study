/* 电子书模块 · PDF 阅读引擎（pdfjs-dist：分页 canvas 渲染 + 文本层选区高亮 + 目录/跳转） */

import * as pdfjsLib from 'pdfjs-dist';
import type { OutlineNode } from './types';
import { cleanSelectionText, parsePdfLocation } from './utils';
export type PdfDoc = Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>;
export type PdfPage = Awaited<ReturnType<PdfDoc['getPage']>>;
export type PdfRenderTask = ReturnType<PdfPage['render']>;

export function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error(message)), ms);
    p.then(
      (v) => {
        window.clearTimeout(t);
        resolve(v);
      },
      (e) => {
        window.clearTimeout(t);
        reject(e);
      },
    );
  });
}

export interface RawOutlineItem {
  title?: string;
  dest?: string | unknown[] | null;
  items?: RawOutlineItem[];
}

/** 解析 PDF outline 的 dest → 1 起的页码 */
export async function destToPage(pdf: PdfDoc, dest: unknown): Promise<number | null> {
  if (dest == null) return null;
  try {
    let explicit: unknown = dest;
    if (typeof dest === 'string') {
      explicit = await pdf.getDestination(dest);
    }
    if (!Array.isArray(explicit) || explicit.length === 0) return null;
    const first = explicit[0] as unknown;
    if (typeof first === 'number') return first + 1;
    if (first && typeof first === 'object') {
      const idx = await pdf.getPageIndex(first as Parameters<PdfDoc['getPageIndex']>[0]);
      return idx + 1;
    }
    return null;
  } catch {
    return null;
  }
}

export async function resolveOutline(
  pdf: PdfDoc,
  items: RawOutlineItem[],
  prefix = 'o',
): Promise<OutlineNode[]> {
  const out: OutlineNode[] = [];
  let i = 0;
  for (const item of items) {
    const id = `${prefix}-${i++}`;
    let page: number | null = null;
    try {
      page = await destToPage(pdf, item.dest);
    } catch {
      page = null;
    }
    const children = item.items && item.items.length ? await resolveOutline(pdf, item.items, id) : undefined;
    const label =
      cleanSelectionText(String(item.title || ''), 120) || (page ? `第 ${page} 页` : '未命名章节');
    out.push({ id, label, location: page ? String(page) : '', children });
  }
  return out;
}

export interface OutlinePage {
  page: number;
  label: string;
}

export function flattenOutline(nodes: OutlineNode[], out: OutlinePage[] = []): OutlinePage[] {
  for (const n of nodes) {
    const page = parsePdfLocation(n.location);
    if (page) out.push({ page, label: n.label });
    if (n.children?.length) flattenOutline(n.children, out);
  }
  out.sort((a, b) => a.page - b.page);
  return out;
}

export interface SelPopoverState {
  text: string;
  rects: number[][];
  x: number;
  y: number;
  place: 'above' | 'below';
}

export interface AreaDragState {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface AreaSelState {
  /** 页面内的相对位置（0..1） */
  x: number;
  y: number;
  w: number;
  h: number;
  popX: number;
  popY: number;
  place: 'above' | 'below';
}
