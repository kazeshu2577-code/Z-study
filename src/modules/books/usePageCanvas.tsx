/* 电子书模块 · PDF 阅读引擎（pdfjs-dist：分页 canvas 渲染 + 文本层选区高亮 + 目录/跳转） */

import { useEffect } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { EngineProps } from './types';
import { clamp } from './utils';
import { canvasToCoverDataUrl } from './io';
import { type PdfDoc, type PdfRenderTask, type SelPopoverState } from './pdfSupport';

export function usePageCanvas({
  painted,
  status,
  docRef,
  viewW,
  continuous,
  reportLocation,
  pageNum,
  numPages,
  renderTokenRef,
  setSelPop,
  renderTaskRef,
  textLayerCancelRef,
  zoom,
  pageRef,
  canvasRef,
  textLayerRef,
  numPagesRef,
  pendingFocusRef,
  focusHighlight,
  scrollRef,
  coverTriedRef,
  bookCoverRef,
  coverBusyRef,
  onCoverRef,
  setStatus,
  setError,
  reloadKey,
}: {
  painted:(n:number,manual:boolean)=>void;
  status: string;
  docRef: React.RefObject<PdfDoc | null>;
  viewW: number;
  continuous: boolean;
  reportLocation: (page: number, total: number) => void;
  pageNum: number;
  numPages: number;
  renderTokenRef: React.RefObject<number>;
  setSelPop: (v: SelPopoverState | null) => void;
  renderTaskRef: React.RefObject<PdfRenderTask | null>;
  textLayerCancelRef: React.RefObject<(() => void) | null>;
  zoom: number;
  pageRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  textLayerRef: React.RefObject<HTMLDivElement | null>;
  numPagesRef: React.RefObject<number>;
  pendingFocusRef: React.RefObject<{ highlightId?: string | null } | null>;
  focusHighlight: (id: string) => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  coverTriedRef: React.RefObject<boolean>;
  bookCoverRef: React.RefObject<string | undefined>;
  coverBusyRef: React.RefObject<boolean>;
  onCoverRef: React.RefObject<EngineProps['onCover']>;
  setStatus: (s: 'error') => void;
  setError: (msg: string) => void;
  reloadKey: number;
}) {
  /* ------------------------------ 渲染当前页 ------------------------------ */
  useEffect(() => {
    if (status !== 'ready' || !docRef.current || viewW <= 0) return;
    if (continuous) {
      reportLocation(pageNum, numPages);
      return;
    }
    const doc = docRef.current;
    const token = ++renderTokenRef.current;
    let cancelled = false;
    setSelPop(null);

    try {
      renderTaskRef.current?.cancel();
    } catch {
      /* ignore */
    }
    renderTaskRef.current = null;
    try {
      textLayerCancelRef.current?.();
    } catch {
      /* ignore */
    }
    textLayerCancelRef.current = null;

    const run = async () => {
      try {
        const page = await doc.getPage(pageNum);
        if (cancelled || token !== renderTokenRef.current) return;
        const base = page.getViewport({ scale: 1 });
        const pad = 60;
        const fitScale = Math.max(0.1, (viewW - pad) / Math.max(1, base.width));
        const scale = clamp(fitScale * zoom, 0.15, 6);
        const viewport = page.getViewport({ scale });
        const cssW = Math.max(1, Math.floor(viewport.width));
        const cssH = Math.max(1, Math.floor(viewport.height));
        const pageEl = pageRef.current;
        const canvas = canvasRef.current;
        if (!pageEl || !canvas || cancelled || token !== renderTokenRef.current) return;

        // 页面容器与文本层 CSS 变量（--total-scale-factor 供 pdf.js TextLayer 定位）
        pageEl.style.width = `${cssW}px`;
        pageEl.style.height = `${cssH}px`;
        pageEl.style.setProperty('--total-scale-factor', String(viewport.scale));
        pageEl.style.setProperty('--scale-round-x', '1px');
        pageEl.style.setProperty('--scale-round-y', '1px');
        pageEl.dataset.rotation = String(viewport.rotation || 0);

        const dpr = Math.min(
          window.devicePixelRatio || 1,
          2,
          Math.sqrt(7500000 / (cssW * cssH)),
          8192 / Math.max(cssW, cssH),
        );
        canvas.width = Math.max(1, Math.floor(cssW * dpr));
        canvas.height = Math.max(1, Math.floor(cssH * dpr));
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;

        const task = page.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
          background: '#ffffff',
        });
        renderTaskRef.current = task;
        await task.promise;
        if (cancelled || token !== renderTokenRef.current) return;
        renderTaskRef.current = null;

        // 文本层（用于拖选高亮）；失败不影响阅读
        const tlDiv = textLayerRef.current;
        if (tlDiv) {
          tlDiv.innerHTML = '';
          tlDiv.removeAttribute('style');
          tlDiv.removeAttribute('data-main-rotation');
          tlDiv.className = 'qj-pdf-textlayer textLayer';
          try {
            const tl = new pdfjsLib.TextLayer({
              textContentSource: page.streamTextContent(),
              container: tlDiv,
              viewport,
            });
            textLayerCancelRef.current = () => {
              try {
                tl.cancel();
              } catch {
                /* ignore */
              }
            };
            await tl.render();
            textLayerCancelRef.current = null;
          } catch (e) {
            console.warn('[pdf] text layer failed', e);
          }
        }
        if (cancelled || token !== renderTokenRef.current) return;

        reportLocation(pageNum, numPagesRef.current || numPages);

        // 翻页/跳转后的滚动定位
        const pending = pendingFocusRef.current;
        pendingFocusRef.current = null;
        if (pending) {
          if (pending.highlightId) {
            const hid = pending.highlightId;
            window.setTimeout(() => focusHighlight(hid), 40);
          } else {
            scrollRef.current?.scrollTo({ top: 0 });
          }
        }

        painted(pageNum,!!pending)
        // 首次打开时生成封面（后台，不阻塞）
        if (!coverTriedRef.current && !bookCoverRef.current) {
          coverTriedRef.current = true;
          window.setTimeout(() => {
            void (async () => {
              if (coverBusyRef.current || docRef.current !== doc) return;
              coverBusyRef.current = true;
              try {
                const p1 = await doc.getPage(1);
                const b1 = p1.getViewport({ scale: 1 });
                const s1 = Math.min(2, 340 / Math.max(1, b1.width));
                const v1 = p1.getViewport({ scale: s1 });
                const off = document.createElement('canvas');
                off.width = Math.max(1, Math.round(v1.width));
                off.height = Math.max(1, Math.round(v1.height));
                await p1.render({ canvas: off, viewport: v1, background: '#ffffff' }).promise;
                // 若封面图几乎全黑（例如扫描页图像解码失败），跳过写入，避免把黑图存进书库；
                // 下次打开或图像解码恢复后可重新生成。
                let avg = 0;
                try {
                  const octx = off.getContext('2d');
                  if (octx) {
                    const cw = Math.max(1, off.width - 8);
                    const ch = Math.max(1, off.height - 8);
                    const px = octx.getImageData(4, 4, cw, ch).data;
                    let sum = 0;
                    let cnt = 0;
                    for (let i = 0; i < px.length; i += 4 * 19) {
                      sum += px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
                      cnt++;
                    }
                    avg = cnt ? sum / cnt : 255;
                  } else {
                    avg = 255;
                  }
                } catch {
                  avg = 255;
                }
                if (avg < 10) {
                  console.warn('[pdf] cover too dark, skipped');
                  return;
                }
                const data = canvasToCoverDataUrl(off, 360);
                if (data && docRef.current === doc) onCoverRef.current?.(data);
              } catch (e) {
                console.warn('[pdf] cover failed', e);
              } finally {
                coverBusyRef.current = false;
              }
            })();
          }, 600);
        }
      } catch (e) {
        if (cancelled || token !== renderTokenRef.current) return;
        const name = (e as { name?: string } | null)?.name || '';
        if (name === 'RenderingCancelledException') return;
        console.error('[pdf] render failed', e);
        setStatus('error');
        setError(`渲染第 ${pageNum} 页时出错，请重试或重新打开这本书。`);
      }
    };
    void run();

    return () => {
      cancelled = true;
      try {
        renderTaskRef.current?.cancel();
      } catch {
        /* ignore */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [continuous, status, pageNum, zoom, viewW, numPages, reloadKey, reportLocation, focusHighlight]);
}
