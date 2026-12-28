import { explainSelection, emit, state } from '../../study';
/* 电子书模块 · TXT / Markdown 阅读引擎（滚动阅读 + 进度 + 标题目录 + 选中摘录） */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { ArrowUp, ClipboardList, Languages, Minus, Plus, Volume2 } from 'lucide-react';
import { extractHeadings, renderMarkdownWithAnchors } from '../../lib/markdown';
import { ReaderTopBar } from './ReaderTopBar';
import { HighlightPopover, ReaderError, ReaderLoading } from './ReaderBits';
import type { EngineProps, OutlineNode, ReaderLocation } from './types';
import {
  anchorFromRects, cleanSelectionText, clamp, clamp01, extractVisiblePageText, parseScrollLocation, scrollLocation, truncate,
} from './utils';
import { friendlyBookError, readBookText } from './io';

function escapeHtml(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

interface TextSelState {
  text: string;
  x: number;
  y: number;
  place: 'above' | 'below';
}

export function TextReader(props: EngineProps) {
  const { chrome, book, initialLocation, jump, readerTheme, onLocation, onOutline, onAddHighlight, onSpeakText, onTranslateText } = props;
  const isMd = book.format === 'md';

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [text, setText] = useState('');
  const [percent, setPercent] = useState(0);
  const [fontSize, setFontSize] = useState<number>(isMd ? 16.5 : 17);
  const [selPop, setSelPop] = useState<TextSelState | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const headingElsRef = useRef<HTMLElement[]>([]);
  const lastPctRef = useRef(0);
  const curPctRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const restoreTimerRef = useRef<number | null>(null);
  const onLocationRef = useRef(onLocation);
  const onOutlineRef = useRef(onOutline);
  const onAddHighlightRef = useRef(onAddHighlight);
  onLocationRef.current = onLocation;
  onOutlineRef.current = onOutline;
  onAddHighlightRef.current = onAddHighlight;

  const headings = useMemo(() => (isMd ? extractHeadings(text) : []), [isMd, text]);
  const mdHtml = useMemo(() => (isMd ? renderMarkdownWithAnchors(text) : ''), [isMd, text]);

  /* ------------------------------ 加载文本 ------------------------------ */
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError('');
    setText('');
    setPercent(0);
    setSelPop(null);
    lastPctRef.current = 0;
    curPctRef.current = 0;
    headingElsRef.current = [];
    if (restoreTimerRef.current != null) {
      window.clearTimeout(restoreTimerRef.current);
      restoreTimerRef.current = null;
    }

    const run = async () => {
      try {
        const raw = await readBookText(book.fileName);
        if (cancelled) return;
        setText(raw || '');
        setStatus('ready');
      } catch (e) {
        if (cancelled) return;
        console.error('[text] open failed', e);
        onOutlineRef.current([]);
        setStatus('error');
        setError(friendlyBookError(e, isMd ? 'Markdown ' : 'TXT '));
      }
    };
    void run();
    return () => {
      cancelled = true;
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      if (restoreTimerRef.current != null) {
        window.clearTimeout(restoreTimerRef.current);
        restoreTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.fileName, reloadKey, isMd]);

  /* ------------------------------ 目录（Markdown 标题） ------------------------------ */
  useEffect(() => {
    if (status !== 'ready') return;
    const items: OutlineNode[] = isMd
      ? headings.map((h, i) => ({ id: `h-${i}`, label: h.text || '未命名标题', location: `h:${i}` }))
      : [];
    onOutlineRef.current(items);
  }, [status, isMd, headings]);

  const computePct = useCallback((): number => {
    const el = scrollRef.current;
    if (!el) return 0;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 4) return 1;
    return clamp01(el.scrollTop / max);
  }, []);

  const currentHeading = useCallback((): string | undefined => {
    const el = scrollRef.current;
    const heads = headingElsRef.current;
    if (!el || !heads.length) return undefined;
    const topLimit = el.getBoundingClientRect().top + 96;
    let cur: string | undefined;
    for (const h of heads) {
      const r = h.getBoundingClientRect();
      if (r.top <= topLimit) cur = (h.textContent || '').trim();
      else break;
    }
    return cur ? truncate(cur, 36) : undefined;
  }, []);

  const report = useCallback(
    (force = false) => {
      const pct = computePct();
      if (!force && Math.abs(pct - lastPctRef.current) < 0.002) return;
      lastPctRef.current = pct;
      curPctRef.current = pct;
      setPercent(pct);
      const chapter = isMd ? currentHeading() : undefined;
      const loc: ReaderLocation = {
        location: scrollLocation(pct),
        percent: pct,
        label: `约 ${Math.round(pct * 100)}%`,
        chapter,
      };
      onLocationRef.current(loc);
    },
    [computePct, currentHeading, isMd],
  );

  /* 收集标题元素（用于章节定位） */
  useEffect(() => {
    if (status !== 'ready') return;
    const el = scrollRef.current;
    if (!el) return;
    headingElsRef.current = isMd ? Array.from(el.querySelectorAll<HTMLElement>('[data-heading="true"]')) : [];
  }, [status, isMd, mdHtml, text]);

  /* 恢复上次阅读位置 */
  useEffect(() => {
    if (status !== 'ready') return;
    const el = scrollRef.current;
    if (!el) return;
    const saved = parseScrollLocation(initialLocation);
    restoreTimerRef.current = window.setTimeout(() => {
      restoreTimerRef.current = null;
      if (saved != null && saved > 0.0005) {
        const max = Math.max(0, el.scrollHeight - el.clientHeight);
        el.scrollTop = Math.round(saved * max);
      }
      report(true);
    }, 70);
    return () => {
      if (restoreTimerRef.current != null) {
        window.clearTimeout(restoreTimerRef.current);
        restoreTimerRef.current = null;
      }
    };
  }, [status, reloadKey, report, initialLocation]);

  /* ------------------------------ 滚动进度 ------------------------------ */
  const onScroll = useCallback(() => {
    setSelPop(null);
    if (rafRef.current != null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      report(false);
    });
  }, [report]);

  /* ------------------------------ 侧栏跳转 ------------------------------ */
  useEffect(() => {
    if (!jump || status !== 'ready') return;
    const el = scrollRef.current;
    if (!el) return;
    // 若还在等待恢复上次位置，以本次跳转优先
    if (restoreTimerRef.current != null) {
      window.clearTimeout(restoreTimerRef.current);
      restoreTimerRef.current = null;
    }
    setSelPop(null);
    if (jump.location.startsWith('h:')) {
      const idx = parseInt(jump.location.slice(2), 10);
      const target = Number.isFinite(idx) ? el.querySelector<HTMLElement>(`#h-${idx}`) : null;
      if (target) {
        const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 22;
        el.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        return;
      }
    }
    const pct = parseScrollLocation(jump.location);
    if (pct != null) {
      const max = Math.max(0, el.scrollHeight - el.clientHeight);
      el.scrollTo({ top: Math.round(pct * max), behavior: 'smooth' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.token, status]);

  /* ------------------------------ 选区摘录 ------------------------------ */
  const clearBrowserSelection = useCallback(() => {
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      /* ignore */
    }
  }, []);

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
      const content = contentRef.current;
      if (!content) return;
      if (!content.contains(range.startContainer) || !content.contains(range.endContainer)) {
        setSelPop(null);
        return;
      }
      const t = cleanSelectionText(sel.toString());
      if (!t) {
        setSelPop(null);
        return;
      }
      const anchor = anchorFromRects(Array.from(range.getClientRects()));
      if (!anchor) {
        setSelPop(null);
        return;
      }
      setSelPop({ text: t, x: anchor.x, y: anchor.y, place: anchor.place });
    }, 10);
  }, []);

  const pickColor = useCallback(
    (color: string) => {
      if (!selPop) return;
      onAddHighlightRef.current({
        text: selPop.text,
        color,
        location: scrollLocation(curPctRef.current || computePct()),
      });
      setSelPop(null);
      clearBrowserSelection();
    },
    [selPop, computePct, clearBrowserSelection],
  );

  const scrollToTop = useCallback(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  /* ------------------------------ 当前可见页文字（朗读 / 翻译） ------------------------------ */
  const getPageText = useCallback((): string => {
    const scroller = scrollRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return '';
    try {
      const r = scroller.getBoundingClientRect();
      return extractVisiblePageText(document, { left: r.left, top: r.top, width: r.width, height: r.height }, content, 12000);
    } catch {
      return '';
    }
  }, []);

  const speakPage = useCallback(() => {
    onSpeakText(getPageText(), isMd ? 'Markdown · 当前页' : 'TXT · 当前页');
  }, [getPageText, isMd, onSpeakText]);

  const translatePage = useCallback(() => {
    onTranslateText(getPageText(), isMd ? 'Markdown · 当前页' : 'TXT · 当前页');
  }, [getPageText, isMd, onTranslateText]);

  const examPage = useCallback(() => {
    const text = getPageText();
    if (!text.trim()) return;
    emit('study:papergen', {
      source: {
        book: book.id,
        label: (book.title || (isMd ? 'Markdown' : 'TXT')) + ' · 当前页',
        text,
        subject: state().data.links.find((l) => l.book === book.id)?.subject,
      },
    });
  }, [book, getPageText, isMd]);

  const bumpFont = useCallback((delta: number) => {
    setFontSize((s) => clamp(Math.round((s + delta) * 10) / 10, 13, 24));
  }, []);

  const controls =
    status === 'ready' ? (
      <div className="qj-ctrls">
        <div className="qj-progress-text" title="当前阅读进度">
          <span className="qj-progress-num">{Math.round(percent * 100)}%</span>
          <span className="qj-progress-sub">已读</span>
        </div>
        <span className="qj-ctrl-sep" aria-hidden />
        <div className="qj-ctrl-group">
          <button type="button" className="icon-btn sm" onClick={scrollToTop} title="回到开头" aria-label="回到开头">
            <ArrowUp size={15} />
          </button>
          <button
            type="button"
            className="icon-btn sm"
            onClick={() => bumpFont(-1)}
            disabled={fontSize <= 13}
            title="减小字号"
            aria-label="减小字号"
          >
            <Minus size={15} />
          </button>
          <span className="qj-fontsize-label" title="正文字号">
            字号 {Number.isInteger(fontSize) ? fontSize : fontSize.toFixed(1)}px
          </span>
          <button
            type="button"
            className="icon-btn sm"
            onClick={() => bumpFont(1)}
            disabled={fontSize >= 24}
            title="增大字号"
            aria-label="增大字号"
          >
            <Plus size={15} />
          </button>
        </div>
        <span className="qj-ctrl-sep" aria-hidden />
        <div className="qj-ctrl-group">
          <button type="button" className="qj-navbtn" onClick={speakPage} title="朗读当前页（当前可见内容）">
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

  const innerStyle = (isMd
    ? { '--md-font-size': `${fontSize}px`, '--md-line-height': 1.9 }
    : { '--qj-fs': `${fontSize}px` }) as unknown as CSSProperties;

  return (
    <>
      <ReaderTopBar chrome={chrome} center={controls} />
      {status === 'error' ? (
        <ReaderError message={error} onRetry={() => setReloadKey((k) => k + 1)} onBack={chrome.onBack} />
      ) : status === 'loading' ? (
        <div className="qj-text-wrap">
          <ReaderLoading label={isMd ? '正在打开 Markdown…' : '正在打开 TXT…'} hint="正在读取文本内容" />
        </div>
      ) : (
        <div className="qj-text-wrap" data-reader-theme={readerTheme}>
          <div className="qj-text-scroll" ref={scrollRef} onScroll={onScroll}>
            <div className="qj-text-inner" style={innerStyle}>
              {!text.trim() ? (
                <div className="qj-text-blank">
                  <div className="qj-text-blank-title serif">这份文档是空的</div>
                  <div className="qj-text-blank-desc">没有可显示的文本内容，可能文件里只有空白字符。</div>
                </div>
              ) : isMd ? (
                <div
                  className="md-body qj-md-body"
                  ref={contentRef}
                  onMouseUp={handleMouseUp}
                  dangerouslySetInnerHTML={{ __html: mdHtml }}
                />
              ) : (
                <div
                  className="qj-txt-body"
                  ref={contentRef}
                  onMouseUp={handleMouseUp}
                  dangerouslySetInnerHTML={{ __html: escapeHtml(text) }}
                />
              )}
              <div className="qj-text-end">
                {isMd ? '— 已到达文末 · 选中文字可高亮摘录 —' : '— 已到达文末 · 选中文字可摘录高亮 —'}
              </div>
            </div>
          </div>
          {selPop && (
            <HighlightPopover
              x={selPop.x}
              y={selPop.y}
              place={selPop.place}
              onPick={pickColor}
              onExplain={()=>{explainSelection(book,selPop.text,scrollLocation(curPctRef.current||computePct()));setSelPop(null);clearBrowserSelection()}}
              onSpeak={() => {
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
        </div>
      )}
    </>
  );
}

export default TextReader;
