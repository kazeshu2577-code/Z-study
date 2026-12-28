import { explainSelection,emit,state } from '../../study';
/* 电子书模块 · EPUB 阅读引擎（epubjs：分页排版 + 目录 + 选中高亮 + CFI 书签/进度） */

import { useCallback,useEffect,useRef,useState } from 'react';
import ePub,{ type Book as EpubBook,type Contents,type NavItem,type Rendition } from 'epubjs';
import { ChevronLeft,ChevronRight,ClipboardList,Languages,Minus,Plus,Volume2 } from 'lucide-react';
import { ReaderTopBar } from './ReaderTopBar';
import { HighlightPopover,ReaderError,ReaderLoading } from './ReaderBits';
import type { EngineProps,OutlineNode,ReaderTheme } from './types';
import { cleanSelectionText,clamp,clamp01,extractVisiblePageText,mixHex } from './utils';
import { blobToCoverDataUrl,friendlyBookError,readBookBytes } from './io';

interface TocEntry {
  href: string;
  label: string;
}

function normHref(href: string): string {
  let h = (href || '').trim();
  try {
    h = decodeURIComponent(h);
  } catch {
    /* ignore */
  }
  h = h.split('#')[0];
  h = h.replace(/^\.\//, '').replace(/^\/+/, '');
  return h;
}

function flattenToc(items: NavItem[], out: TocEntry[] = []): TocEntry[] {
  for (const it of items || []) {
    const href = (it.href || '').trim();
    const label = cleanSelectionText(String(it.label || ''), 100);
    if (href) out.push({ href, label });
    if (it.subitems && it.subitems.length) flattenToc(it.subitems, out);
  }
  return out;
}

function tocToOutline(items: NavItem[], prefix = 't'): OutlineNode[] {
  return (items || []).map((it, i) => {
    const id = `${prefix}-${i}`;
    const href = (it.href || '').trim();
    const label = cleanSelectionText(String(it.label || ''), 120) || '未命名章节';
    const children = it.subitems && it.subitems.length ? tocToOutline(it.subitems, id) : undefined;
    return { id, label, location: href, children };
  });
}

function chapterFromToc(toc: TocEntry[], href?: string, index?: number): string | undefined {
  if (href) {
    const target = normHref(href);
    const hit = toc.find((t) => {
      const th = normHref(t.href);
      return th === target || th.endsWith(`/${target}`) || target.endsWith(`/${th}`);
    });
    if (hit && hit.label) return hit.label;
  }
  if (typeof index === 'number' && index >= 0) return `第 ${index + 1} 节`;
  return undefined;
}

/** 阅读底色注入到 EPUB iframe 的 CSS（用独立 style 节点整体替换，避免切换主题时旧规则残留） */
function buildEpubThemeCss(theme: ReaderTheme): string {
  let accent = '#2f7d6d';
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(v)) accent = v;
  } catch {
    /* ignore */
  }
  if (theme === 'dark') {
    const link = mixHex(accent, '#ffffff', 0.46);
    return [
      'html, body { background: #12191d !important; color: #e3eae7 !important; }',
      'body * { color: #e3eae7 !important; background-color: transparent !important; }',
      'a, a * { color: ' + link + ' !important; }',
      'pre, code { background-color: rgba(255, 255, 255, 0.08) !important; color: #d6e0dd !important; }',
      'blockquote, hr, td, th { border-color: rgba(255, 255, 255, 0.16) !important; }',
      'img { opacity: 0.9; }',
      '::selection { background: rgba(127, 200, 169, 0.32) !important; }',
    ].join('\n');
  }
  if (theme === 'sepia') {
    const link = mixHex(accent, '#3a3427', 0.35);
    return [
      'html, body { background: #f5eedd !important; color: #3a3427 !important; }',
      'body * { color: #3a3427 !important; background-color: transparent !important; }',
      'a, a * { color: ' + link + ' !important; }',
      'pre, code { background-color: rgba(58, 52, 39, 0.07) !important; }',
      'blockquote, hr, td, th { border-color: rgba(58, 52, 39, 0.2) !important; }',
      '::selection { background: rgba(176, 134, 63, 0.32) !important; }',
    ].join('\n');
  }
  return [
    'html, body { background: #fbfaf6 !important; color: #22302c; }',
    'a, a * { color: ' + accent + ' !important; }',
    '::selection { background: rgba(47, 125, 109, 0.28); }',
  ].join('\n');
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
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

/** 读取当前已渲染章节的 Contents 列表（兼容不同版本返回数组/单对象） */
function contentsList(rd: Rendition): Contents[] {
  try {
    const got = rd.getContents() as unknown as Contents | Contents[] | undefined | null;
    if (!got) return [];
    return Array.isArray(got) ? got : [got];
  } catch {
    return [];
  }
}

interface EpubSelState {
  text: string;
  cfiRange: string;
  x: number;
  y: number;
  place: 'above' | 'below';
}

export function EpubReader(props: EngineProps) {
  const { chrome, book, initialLocation, highlights, jump, readerTheme, onLocation, onOutline, onAddHighlight, onCover, onMeta, onSpeakText, onTranslateText } = props;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [percent, setPercent] = useState(0);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const [fontSize, setFontSize] = useState(100);
  const [sel, setSel] = useState<EpubSelState | null>(null);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<EpubBook | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const tocRef = useRef<TocEntry[]>([]);
  const appliedHlRef = useRef<Map<string, string>>(new Map());
  const pendingSelRef = useRef<{ text: string; cfiRange: string; contents: Contents } | null>(null);
  const coverTriedRef = useRef(false);
  const bookCoverRef = useRef(book.coverUrl);
  const themeRef = useRef<ReaderTheme>(readerTheme);
  const fontSizeRef = useRef(fontSize);
  const onLocationRef = useRef(onLocation);
  const onOutlineRef = useRef(onOutline);
  const onAddHighlightRef = useRef(onAddHighlight);
  const onCoverRef = useRef(onCover);
  const onMetaRef = useRef(onMeta);
  bookCoverRef.current = book.coverUrl;
  onLocationRef.current = onLocation;
  onOutlineRef.current = onOutline;
  onAddHighlightRef.current = onAddHighlight;
  onCoverRef.current = onCover;
  onMetaRef.current = onMeta;
  themeRef.current = readerTheme;
  fontSizeRef.current = fontSize;

  const applyTheme = useCallback((rd: Rendition | null, theme: ReaderTheme) => {
    if (!rd) return;
    const css = buildEpubThemeCss(theme);
    for (const c of contentsList(rd)) {
      try {
        c.addStylesheetCss(css, 'qj-theme');
      } catch (e) {
        console.warn('[epub] theme apply failed', e);
      }
    }
  }, []);

  /* ------------------------------ 跳转后隐藏选区浮条 ------------------------------ */
  useEffect(() => {
    if (!sel) return;
    const close = () => {
      const p = pendingSelRef.current;
      setSel(null);
      pendingSelRef.current = null;
      try {
        p?.contents.window.getSelection()?.removeAllRanges();
      } catch {
        /* ignore */
      }
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && typeof t.closest === 'function' && t.closest('.qj-selpop')) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [sel]);

  /* ------------------------------ 初始化 / 销毁 ------------------------------ */
  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;

    setStatus('loading');
    setError('');
    setPercent(0);
    setAtStart(true);
    setAtEnd(false);
    setSel(null);
    pendingSelRef.current = null;
    appliedHlRef.current.clear();
    tocRef.current = [];
    coverTriedRef.current = false;

    const handleRelocated = (loc: {
      start?: { cfi?: string; href?: string; index?: number; percentage?: number };
      atStart?: boolean;
      atEnd?: boolean;
    }) => {
      const start = loc?.start;
      if (!start) return;
      const cfi = start.cfi || '';
      const hasPct = typeof start.percentage === 'number' && Number.isFinite(start.percentage);
      let spineCount = 1;
      try {
        const last = bookRef.current?.spine?.last?.();
        if (last && typeof last.index === 'number') spineCount = Math.max(1, last.index + 1);
      } catch {
        /* ignore */
      }
      const idx = typeof start.index === 'number' ? start.index : 0;
      const rough = clamp01((idx + 0.02) / spineCount);
      const pct = clamp01(hasPct ? (start.percentage as number) : rough);
      const chapter = chapterFromToc(tocRef.current, start.href, idx);
      const label = `第 ${idx + 1} 节`;
      setPercent(pct);
      setAtStart(!!loc.atStart);
      setAtEnd(!!loc.atEnd);
      onLocationRef.current({
        location: cfi,
        percent: pct,
        label,
        chapter: chapter || label,
      });
    };

    const handleSelected = (cfiRange: string, contents: Contents) => {
      try {
        const win = contents.window;
        const s = win.getSelection();
        if (!s || s.isCollapsed || s.rangeCount === 0) return;
        const text = cleanSelectionText(s.toString());
        if (!text) return;
        let x = window.innerWidth / 2;
        let y = window.innerHeight - 100;
        let place: 'above' | 'below' = 'above';
        try {
          const range = s.getRangeAt(0);
          const rect = range.getBoundingClientRect();
          const frame = win.frameElement as HTMLIFrameElement | null;
          const fr = frame?.getBoundingClientRect();
          if (fr && rect && rect.width + rect.height > 0) {
            const anchorX = clamp(fr.left + rect.left + rect.width / 2, 150, Math.max(150, window.innerWidth - 150));
            const top = fr.top + rect.top;
            const bottom = fr.top + rect.bottom;
            if (top > 150) {
              place = 'above';
              y = Math.max(70, top - 10);
            } else {
              place = 'below';
              y = Math.min(window.innerHeight - 70, bottom + 12);
            }
            x = anchorX;
          }
        } catch {
          /* 用默认位置 */
        }
        pendingSelRef.current = { text, cfiRange, contents };
        setSel({ text, cfiRange, x, y, place });
        // 点击 iframe 内其它位置时收起浮条
        try {
          contents.document.addEventListener(
            'mousedown',
            () => {
              setSel(null);
              pendingSelRef.current = null;
            },
            { once: true },
          );
        } catch {
          /* ignore */
        }
      } catch (e) {
        console.warn('[epub] selection handling failed', e);
      }
    };

    const run = async () => {
      try {
        const buf = await readBookBytes(book.fileName);
        if (cancelled) return;
        const epub = ePub(buf, { openAs: 'binary' });
        bookRef.current = epub;
        await withTimeout(epub.ready, 20000, '解析 EPUB 超时，文件可能已损坏或不是标准 EPUB');
        if (cancelled) {
          try {
            epub.destroy();
          } catch {
            /* ignore */
          }
          return;
        }

        // 目录
        try {
          const nav = await epub.loaded.navigation;
          const toc = nav?.toc || [];
          tocRef.current = flattenToc(toc);
          onOutlineRef.current(tocToOutline(toc));
        } catch (e) {
          console.warn('[epub] toc failed', e);
          onOutlineRef.current([]);
        }

        // 渲染
        const rd = epub.renderTo(host, {
          width: '100%',
          height: '100%',
          spread: 'none',
          flow: 'paginated',
          allowScriptedContent: false,
        });
        renditionRef.current = rd;
        // 每个新章节渲染后注入当前阅读底色（style 节点按 key 整体替换）
        try {
          rd.hooks.content.register((contents: Contents) => {
            try {
              contents.addStylesheetCss(buildEpubThemeCss(themeRef.current), 'qj-theme');
            } catch {
              /* ignore */
            }
          });
        } catch {
          /* ignore */
        }
        applyTheme(rd, themeRef.current);
        try {
          rd.themes.fontSize(`${fontSizeRef.current}%`);
        } catch {
          /* ignore */
        }
        rd.on('relocated', handleRelocated);
        rd.on('selected', handleSelected);

        // iframe 内左右方向键翻页（每个新文档挂一次）
        const keyedDocs = new WeakSet<Document>();
        rd.on('rendered', (_section: unknown, view: { contents?: Contents } | undefined) => {
          try {
            const doc = view?.contents?.document;
            if (!doc || keyedDocs.has(doc)) return;
            keyedDocs.add(doc);
            doc.addEventListener('keydown', (e: KeyboardEvent) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                void rd.prev().catch(() => undefined);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                void rd.next().catch(() => undefined);
              }
            });
          } catch {
            /* ignore */
          }
        });

        // 恢复上次阅读位置（CFI）；解析/渲染加超时，避免损坏文件让加载态一直转圈
        let displayed = false;
        if (initialLocation && !/^(?:[a-z]+:|\/\/)/i.test(initialLocation)) {
          try {
            await withTimeout(rd.display(initialLocation), 20000, 'EPUB 排版超时');
            displayed = true;
          } catch {
            displayed = false;
          }
        }
        if (!displayed) {
          await withTimeout(rd.display(), 20000, 'EPUB 排版超时，文件可能已损坏或结构不受支持');
        }
        if (cancelled) return;
        setStatus('ready');

        // 后台补全：元数据、封面、全文位置（百分比）
        void (async () => {
          try {
            const raw = (await epub.loaded.metadata) as unknown as Record<string, unknown>;
            const creator = raw.creator ?? raw.author;
            let author = '';
            if (Array.isArray(creator)) author = creator.filter((x): x is string => typeof x === 'string').join('、');
            else if (typeof creator === 'string') author = creator;
            const title = typeof raw.title === 'string' ? raw.title : '';
            if (!cancelled && (author.trim() || title.trim())) {
              onMetaRef.current?.({ author: author.trim() || undefined, title: title.trim() || undefined });
            }
          } catch {
            /* ignore */
          }
        })();

        void (async () => {
          if (coverTriedRef.current || bookCoverRef.current) return;
          coverTriedRef.current = true;
          try {
            const url = await epub.coverUrl();
            if (!url || cancelled) return;
            if (url.startsWith('blob:')) {
              try {
                const res = await fetch(url);
                const blob = await res.blob();
                const data = await blobToCoverDataUrl(blob, 360);
                if (data && !cancelled) onCoverRef.current?.(data);
              } finally {
                try {
                  URL.revokeObjectURL(url);
                } catch {
                  /* ignore */
                }
              }
            } else if (url.startsWith('data:image/')) {
              onCoverRef.current?.(url);
            }
          } catch (e) {
            console.warn('[epub] cover failed', e);
          }
        })();

        void (async () => {
          try {
            await epub.locations.generate(1000);
            if (cancelled) return;
            try {
              rd.reportLocation();
            } catch {
              /* ignore */
            }
          } catch (e) {
            console.warn('[epub] locations failed', e);
          }
        })();
      } catch (e) {
        if (cancelled) return;
        console.error('[epub] open failed', e);
        onOutlineRef.current([]);
        setStatus('error');
        setError(friendlyBookError(e, 'EPUB'));
      }
    };
    void run();

    return () => {
      cancelled = true;
      pendingSelRef.current = null;
      const rd = renditionRef.current;
      renditionRef.current = null;
      if (rd) {
        try {
          rd.destroy();
        } catch {
          /* ignore */
        }
      }
      const bk = bookRef.current;
      bookRef.current = null;
      if (bk) {
        try {
          bk.destroy();
        } catch {
          /* ignore */
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.fileName, reloadKey]);

  /* ------------------------------ 主题 / 字号 ------------------------------ */
  useEffect(() => {
    if (status !== 'ready') return;
    applyTheme(renditionRef.current, readerTheme);
  }, [readerTheme, status, applyTheme]);

  useEffect(() => {
    if (status !== 'ready') return;
    try {
      renditionRef.current?.themes.fontSize(`${fontSize}%`);
    } catch {
      /* ignore */
    }
  }, [fontSize, status]);

  /* ------------------------------ 高亮批注同步 ------------------------------ */
  useEffect(() => {
    const rd = renditionRef.current;
    if (!rd || status !== 'ready') return;
    const byId = new Map(highlights.map((h) => [h.id, h]));
    for (const [id, cfi] of [...appliedHlRef.current.entries()]) {
      if (!byId.has(id)) {
        try {
          rd.annotations.remove(cfi, 'highlight');
        } catch {
          /* ignore */
        }
        appliedHlRef.current.delete(id);
      }
    }
    for (const h of highlights) {
      if (appliedHlRef.current.has(h.id)) continue;
      if (!h.location || !h.location.includes('epubcfi')) continue;
      try {
        rd.annotations.highlight(
          h.location,
          { id: h.id },
          undefined,
          'qj-hl',
          { fill: h.color || '#f0c64f', 'fill-opacity': '0.36', 'mix-blend-mode': 'normal' },
        );
      } catch (e) {
        console.warn('[epub] highlight add failed', e);
      }
      appliedHlRef.current.set(h.id, h.location);
    }
  }, [highlights, status]);

  /* ------------------------------ 侧栏跳转 ------------------------------ */
  useEffect(() => {
    if (!jump || status !== 'ready') return;
    const rd = renditionRef.current;
    if (!rd) return;
    setSel(null);
    pendingSelRef.current = null;
    void rd.display(jump.location).catch((e) => console.warn('[epub] jump failed', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.token, status]);

  /* ------------------------------ 尺寸变化 ------------------------------ */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let timer: number | null = null;
    let lastW = 0;
    let lastH = 0;
    const schedule = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w < 20 || h < 20) return;
      if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 2) return;
      lastW = w;
      lastH = h;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const rd = renditionRef.current;
        if (!rd) return;
        try {
          rd.resize(w, h);
        } catch (e) {
          console.warn('[epub] resize failed', e);
        }
      }, 180);
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(host);
    schedule();
    return () => {
      ro.disconnect();
      if (timer) window.clearTimeout(timer);
    };
  }, [status, reloadKey]);

  /* ------------------------------ 翻章 / 选区 ------------------------------ */
  const goPrev = useCallback(() => {
    const rd = renditionRef.current;
    if (!rd) return;
    void rd.prev().catch(() => undefined);
  }, []);

  const goNext = useCallback(() => {
    const rd = renditionRef.current;
    if (!rd) return;
    void rd.next().catch(() => undefined);
  }, []);

  const clearSel = useCallback(() => {
    const p = pendingSelRef.current;
    setSel(null);
    pendingSelRef.current = null;
    try {
      p?.contents.window.getSelection()?.removeAllRanges();
    } catch {
      /* ignore */
    }
  }, []);

  const pickColor = useCallback(
    (color: string) => {
      const p = pendingSelRef.current;
      if (!p) return;
      onAddHighlightRef.current({ text: p.text, color, location: p.cfiRange });
      setSel(null);
      pendingSelRef.current = null;
      try {
        p.contents.window.getSelection()?.removeAllRanges();
      } catch {
        /* ignore */
      }
    },
    [],
  );

  /* ------------------------------ 本页文字（朗读 / 翻译） ------------------------------ */
  const getPageText = useCallback((): string => {
    const rd = renditionRef.current;
    if (!rd) return '';
    const parts: string[] = [];
    try {
      for (const c of contentsList(rd)) {
        try {
          const win = c.window;
          const doc = win.document;
          const vw = win.innerWidth || doc.documentElement.clientWidth;
          const vh = win.innerHeight || doc.documentElement.clientHeight;
          const t = extractVisiblePageText(doc, { left: 0, top: 0, width: vw, height: vh }, doc.body, 12000);
          if (t) parts.push(t);
        } catch {
          /* 跳过这一帧 */
        }
      }
    } catch {
      /* ignore */
    }
    if (parts.length) return cleanSelectionText(parts.join('\n'), 12000);
    // 兜底：取当前章节全文（若页面取不到可见文字）
    try {
      const fallback = contentsList(rd)
        .map((c) => {
          try {
            return (c.document.body as HTMLElement).innerText || '';
          } catch {
            return '';
          }
        })
        .join('\n');
      return cleanSelectionText(fallback, 12000);
    } catch {
      return '';
    }
  }, []);

  const speakPage = useCallback(() => {
    onSpeakText(getPageText(), 'EPUB · 本页');
  }, [getPageText, onSpeakText]);

  const translatePage = useCallback(() => {
    onTranslateText(getPageText(), 'EPUB · 本页');
  }, [getPageText, onTranslateText]);

  const examPage = useCallback(() => {
    const text = getPageText();
    if (!text.trim()) return;
    emit('study:papergen', {
      source: {
        book: book.id,
        label: (book.title || 'EPUB') + ' · 本页',
        text,
        subject: state().data.links.find((l) => l.book === book.id)?.subject,
      },
    });
  }, [book, getPageText]);

  const controls =
    status === 'ready' ? (
      <div className="qj-ctrls">
        <div className="qj-ctrl-group">
          <button type="button" className="qj-navbtn" onClick={goPrev} disabled={atStart} title="上一章 / 上一页 (←)">
            <ChevronLeft size={16} />
            <span className="qj-fit-label">上一章</span>
          </button>
          <button type="button" className="qj-navbtn" onClick={goNext} disabled={atEnd} title="下一章 / 下一页 (→)">
            <span className="qj-fit-label">下一章</span>
            <ChevronRight size={16} />
          </button>
        </div>
        <span className="qj-ctrl-sep" aria-hidden />
        <div className="qj-progress-text" title="当前阅读进度">
          <span className="qj-progress-num">{Math.round(percent * 100)}%</span>
          <span className="qj-progress-sub">已读</span>
        </div>
        <span className="qj-ctrl-sep" aria-hidden />
        <div className="qj-ctrl-group">
          <button
            type="button"
            className="icon-btn sm"
            onClick={() => setFontSize((s) => clamp(s - 10, 80, 170))}
            disabled={fontSize <= 80}
            title="减小字号"
            aria-label="减小字号"
          >
            <Minus size={15} />
          </button>
          <span className="qj-fontsize-label" title="正文字号">
            字号 {fontSize}%
          </span>
          <button
            type="button"
            className="icon-btn sm"
            onClick={() => setFontSize((s) => clamp(s + 10, 80, 170))}
            disabled={fontSize >= 170}
            title="增大字号"
            aria-label="增大字号"
          >
            <Plus size={15} />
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
          <button type="button" className="qj-navbtn" onClick={examPage} title="根据当前页的可见内容，让 AI 生成一份可作答的试卷">
            <ClipboardList size={15} />
            <span className="qj-fit-label">AI 出卷</span>
          </button>
        </div>
      </div>
    ) : undefined;

  return (
    <>
      <ReaderTopBar chrome={chrome} center={controls} />
      {status === 'error' ? (
        <ReaderError
          message={error}
          onRetry={() => {
            setStatus('loading');
            setReloadKey((k) => k + 1);
          }}
          onBack={chrome.onBack}
        />
      ) : (
        <div className="qj-epub-wrap" data-reader-theme={readerTheme}>
          <div className="qj-epub-host" ref={hostRef} />
          {status === 'loading' && (
            <div className="qj-epub-overlay">
              <ReaderLoading label="正在打开 EPUB…" hint="正在解压书籍并排版，稍等片刻" />
            </div>
          )}
          {sel && (
            <HighlightPopover
              x={sel.x}
              y={sel.y}
              place={sel.place}
              onPick={pickColor}
              onExplain={()=>{explainSelection(book,sel.text,sel.cfiRange);clearSel()}}
              onSpeak={() => {
                if (!sel) return;
                onSpeakText(sel.text, '所选文字');
                clearSel();
              }}
              onTranslate={() => {
                if (!sel) return;
                onTranslateText(sel.text, '所选文字');
                clearSel();
              }}
              onClose={clearSel}
            />
          )}
        </div>
      )}
    </>
  );
}

export default EpubReader;
