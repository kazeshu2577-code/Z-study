import { explainSelection } from '../../study';
/* 电子书模块 · PDF 阅读引擎（pdfjs-dist：分页 canvas 渲染 + 文本层选区高亮 + 目录/跳转） */

import { useCallback, useEffect, useRef } from 'react';
import { api } from '../../lib/api';
import { useApp } from '../../state/store';
import type { EngineProps } from './types';
import { clamp } from './utils';
import { type PdfDoc, type SelPopoverState, type AreaDragState, type AreaSelState } from './pdfSupport';
type ReviewData = { text: string; page: number; method: string };
export function useAreaSelection({
  docRef,
  pageNumRef,
  book,
  bookIdRef,
  pageNum,
  onSpeakText,
  onTranslateText,
  setAreaMode,
  areaModeRef,
  setAreaDrag,
  areaDragRef,
  setAreaSel,
  areaSelRef,
  setSelPop,
  pageRef,
  areaMode,
  toast,
  areaSel,
  review,
  Review,
  canvasRef,
  textLayerRef,
  autoNextFromRef,
}: {
  docRef: React.RefObject<PdfDoc | null>;
  pageNumRef: React.RefObject<number>;
  book: EngineProps['book'];
  bookIdRef: React.RefObject<string>;
  pageNum: number;
  onSpeakText: EngineProps['onSpeakText'];
  onTranslateText: EngineProps['onTranslateText'];
  setAreaMode: (v: boolean) => void;
  areaModeRef: React.RefObject<boolean>;
  setAreaDrag: (v: AreaDragState | null) => void;
  areaDragRef: React.RefObject<AreaDragState | null>;
  setAreaSel: (s: AreaSelState | null) => void;
  areaSelRef: React.RefObject<AreaSelState | null>;
  setSelPop: (n: SelPopoverState | null) => void;
  pageRef: React.RefObject<HTMLDivElement | null>;
  areaMode: boolean;
  toast: ReturnType<typeof useApp.getState>['toast'];
  areaSel: AreaSelState | null;
  review: ReviewData | null;
  Review: (v: ReviewData | null) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  textLayerRef: React.RefObject<HTMLDivElement | null>;
  autoNextFromRef: React.RefObject<number | null>;
}) {
  /* ---------- 框选识别（扫描版 PDF：鼠标框出任意区域 → OCR → 翻译 / 朗读） ---------- */
  const cancelArea = useCallback(() => {
    setAreaMode(false);
    areaModeRef.current = false;
    setAreaDrag(null);
    areaDragRef.current = null;
    setAreaSel(null);
    areaSelRef.current = null;
  }, []);

  const toggleAreaMode = useCallback(() => {
    if (areaModeRef.current || areaSelRef.current) {
      cancelArea();
      return;
    }
    setSelPop(null);
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      /* ignore */
    }
    setAreaSel(null);
    areaSelRef.current = null;
    setAreaDrag(null);
    areaDragRef.current = null;
    setAreaMode(true);
    areaModeRef.current = true;
  }, [cancelArea]);

  const handleAreaMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const pageEl = pageRef.current;
    if (!pageEl) return;
    const r = pageEl.getBoundingClientRect();
    if (!r.width || !r.height) return;
    e.preventDefault();
    const fx = clamp((e.clientX - r.left) / r.width, 0, 1);
    const fy = clamp((e.clientY - r.top) / r.height, 0, 1);
    const d = { x1: fx, y1: fy, x2: fx, y2: fy };
    areaDragRef.current = d;
    setAreaDrag(d);
  }, []);

  useEffect(() => {
    if (!areaMode) return;
    const onMove = (ev: MouseEvent) => {
      const d = areaDragRef.current;
      const pageEl = pageRef.current;
      if (!d || !pageEl) return;
      const r = pageEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const next = {
        ...d,
        x2: clamp((ev.clientX - r.left) / r.width, 0, 1),
        y2: clamp((ev.clientY - r.top) / r.height, 0, 1),
      };
      areaDragRef.current = next;
      setAreaDrag(next);
    };
    const onUp = () => {
      const d = areaDragRef.current;
      if (!d) return;
      areaDragRef.current = null;
      setAreaDrag(null);
      const x = Math.min(d.x1, d.x2);
      const y = Math.min(d.y1, d.y2);
      const w = Math.abs(d.x2 - d.x1);
      const h = Math.abs(d.y2 - d.y1);
      const pageEl = pageRef.current;
      const r = pageEl ? pageEl.getBoundingClientRect() : null;
      if (!r || w * r.width < 5 || h * r.height < 5) {
        toast('请按住鼠标拖动，框选需要翻译或朗读的区域（至少 5×5 像素）', 'info');
        return;
      }
      const cx = clamp(r.left + (x + w / 2) * r.width, 140, Math.max(140, window.innerWidth - 140));
      const top = r.top + y * r.height;
      const bottom = r.top + (y + h) * r.height;
      const above = top > 140;
      const place: 'above' | 'below' = above ? 'above' : 'below';
      const popY = above ? Math.max(70, top - 10) : Math.min(window.innerHeight - 70, bottom + 12);
      const sel: AreaSelState = { x, y, w, h, popX: cx, popY, place };
      areaSelRef.current = sel;
      setAreaSel(sel);
      setAreaMode(false);
      areaModeRef.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [areaMode, toast]);

  /* 框选浮条打开时：点击其它位置收起；Esc 取消 */
  useEffect(() => {
    if (!areaSel || review) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && typeof t.closest === 'function' && t.closest('.qj-area-pop')) return;
      areaSelRef.current = null;
      setAreaSel(null);
    };
    window.addEventListener('mousedown', onDown, true);
    return () => window.removeEventListener('mousedown', onDown, true);
  }, [areaSel, review]);

  /* 翻页后取消框选 */
  useEffect(() => {
    cancelArea();
    Review(null);
  }, [pageNum, cancelArea]);

  const renderAreaImageForOcr = useCallback(async (sel: AreaSelState): Promise<string> => {
    // 从原始 PDF 按选区重绘，窗口缩放只决定选框坐标。
    const doc = docRef.current;
    if (doc) {
      const off = document.createElement('canvas');
      try {
        const pg = await doc.getPage(pageNumRef.current);
        const base = pg.getViewport({ scale: 1 });
        const scale = Math.min(
          6,
          1800 / Math.max(1, base.width * sel.w),
          2100 / Math.max(1, base.height * sel.h),
        );
        const viewport = pg.getViewport({ scale });
        off.width = Math.ceil(viewport.width * sel.w) + 40;
        off.height = Math.ceil(viewport.height * sel.h) + 40;
        const c = off.getContext('2d')!;
        c.save();
        c.fillStyle = '#fff';
        c.fillRect(0, 0, off.width, off.height);
        c.beginPath();
        c.rect(20, 20, off.width - 40, off.height - 40);
        c.clip();
        await pg.render({
          canvas: off,
          canvasContext: c,
          viewport,
          transform: [1, 0, 0, 1, 20 - sel.x * viewport.width, 20 - sel.y * viewport.height],
          background: '#fff',
        }).promise;
        c.restore();
        return off.toDataURL('image/png');
      } catch {
        /* 低内存时回退到当前画布 */
      } finally {
        off.width = off.height = 0;
      }
    }
    const canvas = canvasRef.current;
    if (!canvas || !canvas.width || !canvas.height) return '';
    try {
      const sx = Math.max(0, Math.floor(sel.x * canvas.width));
      const sy = Math.max(0, Math.floor(sel.y * canvas.height));
      const sw = Math.max(1, Math.min(canvas.width - sx, Math.ceil(sel.w * canvas.width)));
      const sh = Math.max(1, Math.min(canvas.height - sy, Math.ceil(sel.h * canvas.height)));
      // 裁剪范围只取框内像素，额外留白不混入相邻符号。
      const cw = sw,
        ch = sh;
      const factor = Math.min(5, 1700 / cw, 2200 / ch);
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(cw * factor) + 32);
      out.height = Math.max(1, Math.round(ch * factor) + 32);
      const ctx = out.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, sx, sy, cw, ch, 16, 16, out.width - 32, out.height - 32);
      const dataUrl = out.toDataURL('image/png');
      out.width = 0;
      out.height = 0;
      return dataUrl;
    } catch (e) {
      console.warn('[pdf] area ocr render failed', e);
      return '';
    }
  }, []);

  function textInBox(sel: AreaSelState) {
    const page = pageRef.current?.getBoundingClientRect(),
      layer = textLayerRef.current;
    if (!page || !layer) return '';
    const left = page.left + sel.x * page.width,
      top = page.top + sel.y * page.height;
    const right = left + sel.w * page.width,
      bottom = top + sel.h * page.height;
    const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
    const parts: string[] = [],
      r = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const source = node.textContent || '';
      if (!source.trim()) continue;
      r.selectNodeContents(node);
      const bounds = r.getBoundingClientRect();
      if (bounds.right < left || bounds.left > right || bounds.bottom < top || bounds.top > bottom) continue;
      if (bounds.left >= left && bounds.right <= right && bounds.top >= top && bounds.bottom <= bottom) {
        parts.push(source);
        continue;
      }
      let offset = 0,
        piece = '';
      for (const c of source) {
        r.setStart(node, offset);
        offset += c.length;
        r.setEnd(node, offset);
        const b = r.getBoundingClientRect(),
          x = b.left + b.width / 2,
          y = b.top + b.height / 2;
        if (x >= left && x <= right && y >= top && y <= bottom) piece += c;
      }
      if (piece.trim()) parts.push(piece);
    }
    const text = parts.join(' ').trim();
    if (/[\u0000-\u0008\uE000-\uF8FF\uFFFD]/.test(text)) return '';
    return text;
  }
  const ocrAreaSelection = useCallback(
    async (sel: AreaSelState, formula = false, preserve = false): Promise<string> => {
      toast('正在识别框选区域的文字…（数学公式会用高精度公式 OCR，可能稍慢）', 'info');
      const dataUrl = await renderAreaImageForOcr(sel);
      if (!dataUrl) {
        toast('无法渲染框选区域，OCR 失败', 'error');
        return '';
      }
      try {
        const res = await api().ocrImage(dataUrl, {
          bookId: bookIdRef.current,
          page: pageNumRef.current,
          source: formula ? 'formula' : 'area',
        });
        if (!res.ok || !res.text) {
          toast(`框选区域识别失败：${res.error || '未识别到文字'}`, 'error');
          return '';
        }
        toast(`已识别框选区域文字（${res.text.length} 字${res.lang ? ' · ' + res.lang : ''}）`, 'success');
        return preserve && res.mathText ? res.mathText : res.text;
      } catch (e: any) {
        toast(`框选区域识别失败：${String(e?.message || e)}`, 'error');
        return '';
      }
    },
    [renderAreaImageForOcr, toast],
  );

  const selectionToken = useRef(0);
  useEffect(
    () => () => {
      selectionToken.current++;
    },
    [pageNum, book.id],
  );
  async function inspectCrop(formula = false) {
    const sel = areaSelRef.current;
    if (!sel) return;
    const token = ++selectionToken.current,
      page = pageNumRef.current;
    toast('正在精读选区，请稍候…', 'info');
    const image = await renderAreaImageForOcr(sel);
    if (!image || selectionToken.current !== token || areaSelRef.current !== sel) return;
    try {
      const r = await api().ocrImage(image, { bookId: book.id, page, source: formula ? 'formula' : 'exact' });
      if (token !== selectionToken.current || areaSelRef.current !== sel) return;
      if (!r.text) return toast(r.error || '没有识别到文字，请重新框选', 'error');
      Review({ page, text: r.mathText || r.text, method: r.lang || '文字识别' });
    } catch (e) {
      toast(String(e), 'error');
    }
  }
  function handleArea(action: 'speak' | 'formula' | 'translate' | 'explain') {
    const sel = areaSelRef.current;
    if (!sel) return;
    const page = pageNumRef.current,
      token = ++selectionToken.current;
    cancelArea();
    autoNextFromRef.current = null;
    const native = action === 'formula' ? '' : textInBox(sel);
    void (
      native ? Promise.resolve(native) : ocrAreaSelection(sel, action === 'formula', action === 'explain')
    ).then((text) => {
      if (!text || token !== selectionToken.current || page !== pageNumRef.current) return;
      if (action === 'explain') return explainSelection(book, text, String(page));
      const label = 'PDF · 第 ' + page + ' 页 · 框选区域';
      if (action === 'translate') onTranslateText(text, label);
      else onSpeakText(text, label);
    });
  }

  return {
    cancelArea,
    toggleAreaMode,
    handleAreaMouseDown,
    renderAreaImageForOcr,
    selectionToken,
    inspectCrop,
    handleArea,
  };
}
