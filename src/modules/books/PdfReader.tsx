import {lastPosition,rememberPosition} from '../../lib/desk51';
import {HighlightLayer,AreaLayer} from './PdfLayers';
import {
  type PdfDoc,
  type PdfRenderTask,
  withTimeout,
  type RawOutlineItem,
  resolveOutline,
  type OutlinePage,
  flattenOutline,
  type SelPopoverState,
  type AreaDragState,
  type AreaSelState,
} from './pdfSupport';
import { usePageReading } from './usePageReading';
import { useAreaSelection } from './useAreaSelection';
import { usePageCanvas } from './usePageCanvas';

import { ContinuousPages } from './ContinuousPages';
import { explainSelection } from '../../study';
import { PdfStudy } from '../../PdfStudy';
/* 电子书模块 · PDF 阅读引擎（pdfjs-dist：分页 canvas 渲染 + 文本层选区高亮 + 目录/跳转） */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Languages,
  Maximize2,
  ScanText,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { classNames } from '../../components/ui';
import type { Highlight } from '../../types';
import { ReaderTopBar } from './ReaderTopBar';
import { AreaToolsPopover, HighlightPopover, ReaderError, ReaderLoading } from './ReaderBits';
import { Modal as CropModal } from '../../components/ui';
import { renderMarkdown } from '../../lib/markdown';
import OcrTextDialog from './OcrTextDialog';
import type { EngineProps, OutlineNode, ReaderLocation } from './types';
import {
  anchorFromRects,
  cleanSelectionText,
  clamp,
  normalizeRects,
  parsePdfLocation,
  pdfPercent,
  truncate,
} from './utils';
import { friendlyBookError } from './io';
import {pdfTask} from './pdfTransport';
import {PreparePdf} from './PreparePdf';
import {inspectPage} from '../../lib/bookExamText';
import {api} from '../../lib/api';

/* 让 pdf.js 在 Electron 渲染进程里找到 worker；Vite 以 ?url 方式输出资源 */
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export function PdfReader(props: EngineProps) {
  const {
    chrome,
    book,
    initialLocation,
    highlights,
    jump,
    readerTheme,
    onLocation,
    onOutline,
    onAddHighlight,
    onCover,
    onMeta,
    onSpeakText,
    onTranslateText,
  } = props;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const place='pdf:'+book.id
  const [previous]=useState(()=>jump?undefined:lastPosition(place))
  const savedPage=useRef(previous)
  const [zoom, setZoom] = useState(()=>clamp(previous?.zoom||1,.4,3));
  const [continuous, setContinuous] = useState(!!previous?.continuous);
  const [viewW, setViewW] = useState(0);
  const [pageInput, setPageInput] = useState('1');
  const [selPop, setSelPop] = useState<SelPopoverState | null>(null);
  const [areaMode, setAreaMode] = useState(false);
  const [areaDrag, setAreaDrag] = useState<AreaDragState | null>(null);
  const [review, Review] = useState<{ text: string; page: number; method: string } | null>(null);
  const [areaSel, setAreaSel] = useState<AreaSelState | null>(null);
  const [activeHl, setActiveHl] = useState<string | null>(null);

  /* refs：避免回调/对象变化导致重渲染或重载文档 */
  const docRef = useRef<PdfDoc | null>(null);
  const loadingTaskRef = useRef<ReturnType<typeof pdfjsLib.getDocument> | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const bookIdRef = useRef(book.id);
  bookIdRef.current = book.id;
  const renderTaskRef = useRef<PdfRenderTask | null>(null);
  const textLayerCancelRef = useRef<(() => void) | null>(null);
  const renderTokenRef = useRef(0);
  const pageNumRef = useRef(1);
  const numPagesRef = useRef(0);
  const outlinePagesRef = useRef<OutlinePage[]>([]);
  const overviewRef = useRef<OutlineNode[]>([]);
  const pendingFocusRef = useRef<{ highlightId?: string | null } | null>(null);
  const coverTriedRef = useRef(false);
  const coverBusyRef = useRef(false);
  const areaModeRef = useRef(false);
  areaModeRef.current = areaMode;
  const areaSelRef = useRef<AreaSelState | null>(null);
  areaSelRef.current = areaSel;
  const areaDragRef = useRef<AreaDragState | null>(null);
  const activeTimerRef = useRef<number | null>(null);
  const onLocationRef = useRef(onLocation);
  const onOutlineRef = useRef(onOutline);
  const onAddHighlightRef = useRef(onAddHighlight);
  const onCoverRef = useRef(onCover);
  const onMetaRef = useRef(onMeta);
  const bookCoverRef = useRef(book.coverUrl);
  bookCoverRef.current = book.coverUrl;
  onLocationRef.current = onLocation;
  onOutlineRef.current = onOutline;
  onAddHighlightRef.current = onAddHighlight;
  onCoverRef.current = onCover;
  onMetaRef.current = onMeta;

  pageNumRef.current = pageNum;
  numPagesRef.current = numPages;

  /* 页码输入框跟随当前页（翻页按钮 / 目录 / 书签跳转都会更新） */
  useEffect(() => {
    setPageInput(String(pageNum));
  }, [pageNum]);

  const chapterForPage = useCallback((page: number): string | undefined => {
    let found: string | undefined;
    for (const it of outlinePagesRef.current) {
      if (it.page <= page) found = it.label;
      else break;
    }
    return found ? truncate(found, 36) : undefined;
  }, []);

  const reportLocation = useCallback(
    (page: number, total: number) => {
      const loc: ReaderLocation = {
        location: String(page),
        percent: pdfPercent(page, total),
        label: `第 ${page} 页`,
        page,
        totalPages: total,
        chapter: chapterForPage(page),
      };
      onLocationRef.current(loc);
    },
    [chapterForPage],
  );

  /* ------------------------------ 加载文档 ------------------------------ */
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError('');
    setNumPages(0);
    setPageNum(1);
    setPageInput('1');
    setZoom(1);
    setSelPop(null);
    outlinePagesRef.current = [];
    overviewRef.current = [];
    coverTriedRef.current = false;
    coverBusyRef.current = false;
    renderTokenRef.current += 1;

    const run = async () => {
      try {
        const task=await pdfTask(book,()=>cancelled);
        if(cancelled){void task.destroy().catch(()=>{});return;}
        loadingTaskRef.current = task;
        const pdf = await withTimeout(task.promise, 25000, '解析 PDF 超时，文件可能已损坏');
        if (cancelled) {
          void task.destroy().catch(() => undefined);
          return;
        }
        docRef.current = pdf;
        const total = pdf.numPages || 0;
        if (!total) throw new Error('invalid PDF: no pages');
        numPagesRef.current = total;
        setNumPages(total);
        const saved = parsePdfLocation(initialLocation);
        const start = saved ? Math.min(Math.max(1, saved), total) : 1;
        pageNumRef.current = start;
        setPageNum(start);
        setPageInput(String(start));
        setStatus('ready');

        // 目录：异步解析，不阻塞首屏渲染
        void (async () => {
          try {
            const raw = (await pdf.getOutline()) as RawOutlineItem[] | null;
            if (cancelled) return;
            const nodes = raw && raw.length ? await resolveOutline(pdf, raw) : [];
            if (cancelled) return;
            overviewRef.current = nodes;
            outlinePagesRef.current = flattenOutline(nodes);
            onOutlineRef.current(nodes);
            // 目录解析完成后，补充当前页的章节信息
            if (docRef.current === pdf) {
              const cur = pageNumRef.current;
              if (cur >= 1) reportLocation(cur, total);
            }
          } catch (e) {
            console.warn('[pdf] outline failed', e);
            if (!cancelled) onOutlineRef.current([]);
          }
        })();

        // 元数据：作者/标题（仅用于补全书目信息）
        void (async () => {
          try {
            const meta = await pdf.getMetadata();
            const info = (meta?.info || {}) as Record<string, unknown>;
            const author = typeof info.Author === 'string' ? info.Author.trim() : '';
            const title = typeof info.Title === 'string' ? info.Title.trim() : '';
            if (!cancelled && (author || title))
              onMetaRef.current?.({ author: author || undefined, title: title || undefined });
          } catch {
            /* 忽略元数据失败 */
          }
        })();
      } catch (e) {
        if (cancelled) return;
        console.error('[pdf] open failed', e);
        onOutlineRef.current([]);
        const failedTask = loadingTaskRef.current;
        loadingTaskRef.current = null;
        docRef.current = null;
        if (failedTask) void failedTask.destroy().catch(() => undefined);
        setStatus('error');
        setError(friendlyBookError(e, 'PDF'));
      }
    };
    void run();

    return () => {
      cancelled = true;
      renderTokenRef.current += 1;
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
      const task = loadingTaskRef.current;
      loadingTaskRef.current = null;
      docRef.current = null;
      if (task) void task.destroy().catch(() => undefined);
    };
    // 仅随书籍文件变化重载；initialLocation 只在打开时使用一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.fileName, reloadKey]);

  /* ------------------------------ 容器宽度测量 ------------------------------ */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setViewW(w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [status, reloadKey]);

  /* ------------------------------ 高亮定位 ------------------------------ */
  const focusHighlight = useCallback((id: string, attempt = 0) => {
    const el = document.getElementById(`qj-hl-${id}`);
    if (!el) {
      if (attempt < 24) window.setTimeout(() => focusHighlight(id, attempt + 1), 60);
      return;
    }
    try {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } catch {
      /* ignore */
    }
    setActiveHl(id);
    if (activeTimerRef.current) window.clearTimeout(activeTimerRef.current);
    activeTimerRef.current = window.setTimeout(() => setActiveHl(null), 2800);
  }, []);

  const painted=useCallback((n:number,manual:boolean)=>{
     const el=scrollRef.current,old=savedPage.current
     savedPage.current=undefined
     if(!manual && el && old?.page===n&&!old.continuous)el.scrollTop=old.offset*Math.max(0,el.scrollHeight-el.clientHeight)
  },[])
  useEffect(()=>{
    if(status!=='ready'||continuous)return
    const el=scrollRef.current
    if(!el)return
    let timer=0
    function save(){
      if(!el||savedPage.current||!canvasRef.current?.width)return
      rememberPosition(place,{page:pageNum,zoom,offset:el.scrollTop/Math.max(1,el.scrollHeight-el.clientHeight)})
    }
    const change=()=>{window.clearTimeout(timer);timer=window.setTimeout(save,320)}
    el.addEventListener('scroll',change,{passive:true})
    window.addEventListener('pagehide',save)
    return ()=>{window.clearTimeout(timer);save();el.removeEventListener('scroll',change);window.removeEventListener('pagehide',save)}
  },[status,continuous,pageNum,zoom,place])
  usePageCanvas({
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
  });

  /* ------------------------------ 跳页 / 缩放 ------------------------------ */
  const goToPage = useCallback((target: number) => {
    const total = numPagesRef.current || 1;
    const next = clamp(Math.round(target), 1, total);
    if (next === pageNumRef.current) {
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    pendingFocusRef.current = {};
    setPageNum(next);
  }, []);

  const goPrev = useCallback(() => {
    if (pageNumRef.current > 1) goToPage(pageNumRef.current - 1);
  }, [goToPage]);

  const goNext = useCallback(() => {
    if (pageNumRef.current < (numPagesRef.current || 1)) goToPage(pageNumRef.current + 1);
  }, [goToPage]);

  const zoomBy = useCallback((factor: number) => {
    setZoom((z) => clamp(z * factor, 0.5, 3));
  }, []);

  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -150, 150) * 0.0015));
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, [status, zoomBy]);
  /* 侧栏跳转请求 */
  useEffect(() => {
    if (!jump || status !== 'ready') return;
    const target = parsePdfLocation(jump.location);
    if (jump.highlightId) {
      setContinuous(false);
      if (target && target !== pageNumRef.current) {
        pendingFocusRef.current = { highlightId: jump.highlightId };
        setPageNum(target);
      } else {
        window.setTimeout(() => focusHighlight(jump.highlightId!), 30);
      }
    } else if (target && target !== pageNumRef.current) {
      pendingFocusRef.current = {};
      setPageNum(target);
    } else {
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.token, status]);

  /* 键盘翻页 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (areaSelRef.current || areaModeRef.current || areaDragRef.current)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setAreaMode(false);
        areaModeRef.current = false;
        setAreaDrag(null);
        areaDragRef.current = null;
        setAreaSel(null);
        areaSelRef.current = null;
        return;
      }
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
      )
        return;
      if (t && typeof t.closest === 'function' && t.closest('.qj-side, .qj-rtop')) return;
      if (document.querySelector('.modal-backdrop, .qj-selpop')) return;
      try {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) return;
      } catch {
        /* ignore */
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goPrev, goNext]);

  /* 离开时清理计时器 */
  useEffect(
    () => () => {
      if (activeTimerRef.current) window.clearTimeout(activeTimerRef.current);
    },
    [],
  );

  /* ------------------------------ 选区高亮 ------------------------------ */
  const clearBrowserSelection = useCallback(() => {
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      /* ignore */
    }
  }, []);

  /* 浮条打开时：点击外部或按 Esc 收起（Esc 不退出阅读器） */
  useEffect(() => {
    if (!selPop) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && typeof t.closest === 'function' && t.closest('.qj-selpop')) return;
      setSelPop(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setSelPop(null);
      clearBrowserSelection();
    };
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [selPop, clearBrowserSelection]);

  const handleMouseUp = useCallback(() => {
    window.setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setSelPop(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const tl = textLayerRef.current;
      const pageEl = pageRef.current;
      if (!tl || !pageEl) return;
      const startIn = tl.contains(range.startContainer);
      const endIn = tl.contains(range.endContainer);
      if (!startIn || !endIn) {
        setSelPop(null);
        return;
      }
      const text = cleanSelectionText(sel.toString());
      if (!text) {
        setSelPop(null);
        return;
      }
      const pageRect = pageEl.getBoundingClientRect();
      const clientRects = Array.from(range.getClientRects());
      const rects = normalizeRects(clientRects, pageRect);
      if (!rects.length) {
        setSelPop(null);
        return;
      }
      const anchor = anchorFromRects(clientRects);
      if (!anchor) {
        setSelPop(null);
        return;
      }
      setSelPop({ text, rects, x: anchor.x, y: anchor.y, place: anchor.place });
    }, 10);
  }, []);

  const pickHighlightColor = useCallback(
    (color: string) => {
      if (!selPop) return;
      onAddHighlightRef.current({
        text: selPop.text,
        color,
        location: String(pageNumRef.current),
        rects: selPop.rects,
      });
      setSelPop(null);
      clearBrowserSelection();
    },
    [selPop, clearBrowserSelection],
  );

  /* 当前页的高亮（含 rects 可视化） */
  const pageHighlights = useMemo<Highlight[]>(
    () => highlights.filter((h) => (parsePdfLocation(h.location) || 0) === pageNum),
    [highlights, pageNum],
  );

  const {
    toast,
    ocrPageCacheRef,
    autoNextFromRef,
    ocrDialog,
    setOcrDialog,
    runOcrPage,
    getPageTextWithOcr,
    speakPage,
    translatePage,
    notePage,
    openOcrDialog,
    saveOcrText,
    createOcrNote,
  } = usePageReading({
    docRef,
    pageNumRef,
    book,
    bookIdRef,
    pageNum,
    onSpeakText,
    onTranslateText,
    status,
    numPages,
    numPagesRef,
    setPageNum,
  });

  const {
    cancelArea,
    toggleAreaMode,
    handleAreaMouseDown,
    renderAreaImageForOcr,
    selectionToken,
    inspectCrop,
    handleArea,
  } = useAreaSelection({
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
  });

  /* ------------------------------ 工具栏控制区 ------------------------------ */
  const controls =
    status === 'ready' ? (
      <div className="qj-ctrls">
        <div className="qj-ctrl-group">
          <button
            type="button"
            className="icon-btn sm"
            onClick={goPrev}
            disabled={pageNum <= 1}
            title="上一页 (←)"
            aria-label="上一页"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="qj-pagebox">
            <input
              className="qj-pageinput"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const n = parseInt(pageInput, 10);
                  goToPage(Number.isFinite(n) ? n : pageNumRef.current);
                  (e.target as HTMLInputElement).blur();
                }
              }}
              onBlur={() => {
                const n = parseInt(pageInput, 10);
                if (Number.isFinite(n) && n !== pageNumRef.current) goToPage(n);
                else setPageInput(String(pageNumRef.current));
              }}
              aria-label="跳转页码"
              inputMode="numeric"
              title="输入页码后回车跳转"
            />
            <span className="qj-pagebox-total">/ {numPages || '—'}</span>
          </div>
          <button
            type="button"
            className="icon-btn sm"
            onClick={goNext}
            disabled={pageNum >= numPages}
            title="下一页 (→)"
            aria-label="下一页"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <span className="qj-ctrl-sep" aria-hidden />
        <div className="qj-ctrl-group">
          <button
            type="button"
            className="icon-btn sm"
            onClick={() => zoomBy(1 / 1.15)}
            title="缩小"
            aria-label="缩小"
          >
            <ZoomOut size={16} />
          </button>
          <button type="button" className="qj-zoom-pct" onClick={() => setZoom(1)} title="点击恢复适应宽度">
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="icon-btn sm"
            onClick={() => zoomBy(1.15)}
            title="放大"
            aria-label="放大"
          >
            <ZoomIn size={16} />
          </button>
          <button
            type="button"
            className={classNames('qj-fit-btn', Math.abs(zoom - 1) < 0.001 && 'active')}
            onClick={() => setZoom(1)}
            title="适应宽度"
          >
            <Maximize2 size={13} />
            <span className="qj-fit-label">适应宽度</span>
          </button>
        </div>
        <span className="qj-ctrl-sep" aria-hidden />
        <div className="qj-ctrl-group">
          <button type="button" className="qj-navbtn" onClick={speakPage} title="朗读当前页（整页朗读）">
            <Volume2 size={15} />
            <span className="qj-fit-label">朗读本页</span>
          </button>
          <button type="button" className="qj-navbtn" onClick={translatePage} title="翻译当前页（需要联网）">
            <Languages size={15} />
            <span className="qj-fit-label">翻译本页</span>
          </button>
          <button
            type="button"
            className={classNames('qj-fit-btn', areaMode && 'active')}
            onClick={() => {
              setContinuous(false);
              toggleAreaMode();
            }}
            title="框选识别：用鼠标框出页面上一块区域，识别文字后可翻译、朗读或用 AI 解释（适合扫描版 PDF）"
            aria-pressed={areaMode}
          >
            <ScanText size={15} />
            <span className="qj-fit-label">框选识别</span>
          </button>
          <button
            type="button"
            className="qj-fit-btn"
            onClick={openOcrDialog}
            title="查看 / 校对这一页的 OCR 识别文字：可编辑、复制、存为笔记；保存后朗读与翻译会优先用它"
          >
            <ScanText size={15} />
            <span className="qj-fit-label">识别文字</span>
          </button>
          <PreparePdf key={book.id} book={book} count={numPages} page={pageNum}/>
        </div>
      </div>
    ) : undefined;

  const [spread, Spread] = useState(false),
    facing = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!spread || status !== 'ready' || pageNum >= numPages) return;
    let ended = false,
      task: any;
    void (async () => {
      const p = await docRef.current!.getPage(pageNum + 1);
      if (ended) return;
      const canvas = facing.current;
      if (!canvas) return;
      const base = p.getViewport({ scale: 1 }),
        viewport = p.getViewport({ scale: Math.min(2, 1650 / Math.max(base.width, base.height)) });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      task = p.render({ canvas, viewport, background: 'white' });
      await task.promise;
      p.cleanup();
    })().catch(() => {
      if (!ended) {
        Spread(false);
        toast('下一页暂时无法显示', 'warning');
      }
    });
    return () => {
      ended = true;
      task?.cancel();
    };
  }, [spread, status, pageNum, numPages]);
  return (
    <>
      <ReaderTopBar chrome={chrome} center={controls} />
      {status === 'ready' && (
        <PdfStudy
          book={book}
          page={pageNum}
          count={numPages}
          go={goToPage}
          current={getPageTextWithOcr}
          notePage={notePage}
          read={async (p, ocr) => {
            const corrected=book.ocrTexts?.[p];
            if(corrected)return corrected;
            const prev=ocrPageCacheRef.current.get(p);
            if(prev)return prev;
            const meta={id:book.id,fileName:book.fileName,smart:true};
            const cached=await api().cachedPages(meta,p,Math.min(numPages,p+15),false).catch(()=>null);
            if(cached)for(const [n,t] of Object.entries(cached.pages))ocrPageCacheRef.current.set(Number(n),t);
            if(cached?.pages[p])return cached.pages[p];
            const page=await docRef.current!.getPage(p);
            const {text,scan}=await inspectPage(page,await page.getTextContent());
            return scan&&ocr ? await runOcrPage(p) : text;
          }}
        />
      )}
      {status === 'error' ? (
        <ReaderError message={error} onRetry={() => setReloadKey((k) => k + 1)} onBack={chrome.onBack} />
      ) : (
        <div style={{ display: 'flex', minHeight: 0, flex: 1, position: 'relative' }}>
          <div className="qj-pdf-tools51" style={{ position: 'absolute', right: 18, bottom: 22, zIndex: 12, display: 'flex', gap: 6 }}>
            {continuous && (
              <button
                className="btn sm"
                onClick={() => {
                  pendingFocusRef.current = {};
                  setContinuous(false);
                }}
              >
                单页标注
              </button>
            )}
            <button
              className={'btn sm ' + (continuous ? 'primary' : '')}
              aria-pressed={continuous}
              title="滚动跨页阅读，双击某页回到单页标注"
              onClick={() => {
                cancelArea();
                Spread(false);
                setSelPop(null);
                pendingFocusRef.current = {};
                setContinuous(!continuous);
              }}
            >
              {continuous ? '连读中' : '连续滚动'}
            </button>
            {!continuous && (
              <button
                className="btn sm"
                title="对照翻阅，点击右页切换到该页进行选取和标注"
                onClick={() => Spread(!spread)}
              >
                {spread ? '单页' : '双页对照'}
              </button>
            )}
          </div>
          <div
            className="qj-pdf-wrap"
            style={{ minWidth: 0, flex: '1 1 0%', overflow: 'hidden' }}
            data-reader-theme={readerTheme}
          >
            <div
              className="qj-pdf-scroll"
              ref={scrollRef}
              onScroll={() => setSelPop(null)}
              onMouseUp={continuous ? undefined : handleMouseUp}
            >
              {status === 'loading' ? (
                <ReaderLoading label="正在打开 PDF…" hint="大文件首次打开可能需要几秒钟" />
              ) : continuous && docRef.current && viewW > 0 ? (
                <ContinuousPages
                  place={place}
                  zoom={zoom}
                  doc={docRef.current}
                  page={pageNum}
                  width={Math.max(150, Math.floor((viewW - 60) * zoom))}
                  scroll={scrollRef}
                  onPage={setPageNum}
                  marks={highlights}
                  focus={(p) => {
                    pendingFocusRef.current = {};
                    setPageNum(p);
                    setContinuous(false);
                  }}
                />
              ) : (
                <div className="qj-pdf-stage">
                  <div className="qj-pdf-page" ref={pageRef}>
                    <canvas ref={canvasRef} className="qj-pdf-canvas" aria-label={`第 ${pageNum} 页`} />
                    <HighlightLayer pageHighlights={pageHighlights} activeHl={activeHl}/>
                    <div ref={textLayerRef} className="qj-pdf-textlayer textLayer" />
                    <AreaLayer areaMode={areaMode} areaDrag={areaDrag} areaSel={areaSel} handleAreaMouseDown={handleAreaMouseDown}/>
                  </div>
                  <div
                    className="qj-pdf-footnote"
                    style={{ width: Math.max(120, viewW - 60), lineHeight: 1.7, overflowWrap: 'anywhere' }}
                  >
                    第 {pageNum} / {numPages} 页 · 拖选文字可高亮 / 翻译 /
                    朗读；扫描页点「框选识别」可框选区域翻译或朗读（「朗读本页 / 翻译本页」也会自动 OCR）
                  </div>
                </div>
              )}
            </div>
            {selPop && (
              <HighlightPopover
                x={selPop.x}
                y={selPop.y}
                place={selPop.place}
                onPick={pickHighlightColor}
                onExplain={() => {
                  explainSelection(book, selPop.text, String(pageNumRef.current));
                  setSelPop(null);
                  clearBrowserSelection();
                }}
                onSpeak={() => {
                  autoNextFromRef.current = null;
                  onSpeakText(selPop.text, '所选文字');
                  setSelPop(null);
                  clearBrowserSelection();
                }}
                onTranslate={() => {
                  onTranslateText(selPop.text, '所选文字');
                  setSelPop(null);
                  clearBrowserSelection();
                }}
                onClose={() => {
                  setSelPop(null);
                  clearBrowserSelection();
                }}
              />
            )}
            {review && (
              <CropModal
                open
                title="选区精读"
                subtitle={review.method + ' · 请核对公式、上下标和数字'}
                onClose={() => {
                  selectionToken.current++;
                  Review(null);
                }}
              >
                <div className="z-stack">
                  <textarea
                    className="textarea"
                    rows={6}
                    value={review.text}
                    onChange={(e) => Review({ ...review, text: e.target.value })}
                  />
                  <div
                    className="md-body qj-md"
                    dangerouslySetInnerHTML={{ __html: renderMarkdown(review.text, true) }}
                  />
                  <div className="z-row">
                    <button className="btn sm" onClick={() => void inspectCrop(true)}>
                      按单个公式重识别
                    </button>
                    <button
                      className="btn sm"
                      onClick={() =>
                        navigator.clipboard
                          .writeText(review.text)
                          .then(() => toast('已复制', 'success'))
                          .catch(() => toast('请手动选中文字复制', 'error'))
                      }
                    >
                      复制
                    </button>
                    <button
                      className="btn sm"
                      disabled={!review.text.trim()}
                      onClick={() => {
                        createOcrNote(review.page, review.text);
                        Review(null);
                        cancelArea();
                      }}
                    >
                      存入笔记
                    </button>
                    <button
                      className="btn primary"
                      onClick={() => {
                        Review(null);
                        cancelArea();
                        explainSelection(book, review.text, String(review.page));
                      }}
                    >
                      交给 AI 解释
                    </button>
                  </div>
                </div>
              </CropModal>
            )}
            {areaSel && (
              <AreaToolsPopover
                x={areaSel.popX}
                y={areaSel.popY}
                place={areaSel.place}
                onTranslate={() => handleArea('translate')}
                onSpeak={() => handleArea('speak')}
                onExact={() => void inspectCrop()}
                onFormula={() => handleArea('formula')}
                onVision={async () => {
                  const image = await renderAreaImageForOcr(areaSel);
                  if (!image) return;
                  setAreaSel(null);
                  areaSelRef.current = null;
                  setAreaMode(false);
                  window.dispatchEvent(
                    new CustomEvent('study:ask', {
                      detail: {
                        source: {
                          label: book.title + ' · 第 ' + pageNum + ' 页',
                          book: book.id,
                          location: String(pageNum),
                          text: '教材框选图片',
                        },
                        image,
                        prompt: '分析图表或公式，逐步说明变量、单位和推导依据，不清楚处请标出。',
                      },
                    }),
                  );
                }}
                onExplain={() => handleArea('explain')}
                onCancel={() => {
                  areaSelRef.current = null;
                  setAreaSel(null);
                }}
              />
            )}
            {ocrDialog && (
              <OcrTextDialog
                page={ocrDialog.page}
                bookTitle={book.title}
                text={ocrDialog.text}
                loading={ocrDialog.loading}
                onClose={() => setOcrDialog(null)}
                onSave={(text) => {
                  saveOcrText(ocrDialog.page, text);
                  setOcrDialog(null);
                }}
                onCreateNote={(text) => createOcrNote(ocrDialog.page, text)}
                onRetry={() => {
                  const p = ocrDialog.page;
                  setOcrDialog((prev) => (prev ? { ...prev, text: '', loading: true } : prev));
                  void notePage(p, true)
                    .catch((e) => {
                      toast(String(e), 'error');
                      return '';
                    })
                    .then((t) => {
                      setOcrDialog((prev) =>
                        prev && prev.page === p ? { ...prev, text: t || '', loading: false } : prev,
                      );
                    });
                }}
              />
            )}
          </div>
          {spread && pageNum < numPages && (
            <div style={{ width: '49%', overflow: 'auto', flexShrink: 0, padding: '26px 18px 80px 0' }}>
              <canvas
                key={pageNum}
                ref={facing}
                style={{ width: '100%', cursor: 'pointer' }}
                title="点击切换到此页"
                onClick={() => goToPage(pageNum + 1)}
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default PdfReader;
