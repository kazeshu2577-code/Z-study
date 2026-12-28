import { bookNote } from '../../lib/bookNote';
import { ask,update,addNote,cardDraft,say } from '../../study';
import { uid as studioId } from '../../lib/logic';
/* 电子书模块 · 阅读器外壳：进度保存、书签/高亮 CRUD、侧栏与引擎调度 */

import { useCallback,useEffect,useMemo,useRef,useState } from 'react';
import './immersive.css';
import { Maximize,Minimize,SlidersHorizontal } from 'lucide-react';
import type { Book,Highlight } from '../../types';
import { useApp } from '../../state/store';
import { api } from '../../lib/api';
import { uid } from '../../lib/logic';
import { ConfirmDialog } from '../../components/ui';
import { PdfReader } from './PdfReader';
import { EpubReader } from './EpubReader';
import { TextReader } from './TextReader';
import { ReaderSidebar } from './ReaderSidebar';
import { SpeechBar,TranslationPanel } from './ReaderTools';
import SpeechSettingsDialog from './SpeechSettingsDialog';
import { useSpeechReader } from './speech';
import {
DEFAULT_HIGHLIGHT_COLOR,
type BookMetaDraft,
type HighlightDraft,
type JumpRequest,
type OutlineNode,
type ReaderChromeProps,
type ReaderLocation,
type ReaderTheme,
type SidebarTab,
} from './types';
import { clamp01,truncate } from './utils';

export interface ReaderViewProps {
  book: Book;
  onClose: () => void;
  onEditMeta: (bookId: string) => void;
  readerTheme: ReaderTheme;
  onCycleTheme: () => void;
}

export function ReaderView({ book, onClose, onEditMeta, readerTheme, onCycleTheme }: ReaderViewProps) {
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);

  /* 首次挂载时的阅读位置：之后 book.progress 变化不应触发引擎重新定位 */
  const [initialLocation] = useState<string | undefined>(() => {
    const key = 'jump:' + book.id;
    const pos = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return pos || book.progress?.location || undefined;
  });
  /* PDF / EPUB 的翻页位置稀疏且明确，直接落盘；TXT / MD 滚动位置频繁，节流保存 */
  const immediateSaveRef = useRef(book.format === 'pdf' || book.format === 'epub');

  const reader4 = useRef<HTMLDivElement>(null);
  const [immersive, immerse]=useState(false);
  const [pinned, pin]=useState(false);
  useEffect(()=>{
    if(!immersive)return;
    const escape=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('.modal-backdrop,.qj-selpop,.qj-tr-panel,.qj-pdf-area-layer'))return;
      e.preventDefault();e.stopPropagation();immerse(false);pin(false);
    };
    window.addEventListener('keydown',escape,true);
    return ()=>window.removeEventListener('keydown',escape,true);
  },[immersive]);
  const [sidebarOpen, setSidebarOpen] = useState(localStorage.getItem('z3.side') !== '1');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('toc');
  const [outline, setOutline] = useState<OutlineNode[]>([]);
  const [outlineLoaded, setOutlineLoaded] = useState(false);
  const [currentLoc, setCurrentLoc] = useState<ReaderLocation | null>(null);
  const [jump, setJump] = useState<JumpRequest | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'bookmark' | 'highlight'; id: string; label: string } | null>(
    null,
  );
  const [speechSettingsOpen, setSpeechSettingsOpen] = useState(false);
  const [autoNext, setAutoNextState] = useState(() => {
    try {
      return window.localStorage.getItem('qj-speech-autonext') !== '0';
    } catch {
      return true;
    }
  });
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const [sleepRemainSec, setSleepRemainSec] = useState(0);
  const [targetLang, setTargetLang] = useState<string>(() => {
    try {
      return window.localStorage.getItem('qj-translate-target') || 'zh-CN';
    } catch {
      return 'zh-CN';
    }
  });
  const targetLangRef = useRef(targetLang);
  targetLangRef.current = targetLang;
  const [translation, setTranslation] = useState<{
    sourceText: string;
    resultText: string;
    loading: boolean;
    error?: string;
    originLabel: string;
    truncated?: boolean;
  } | null>(null);
  const closedRef = useRef(false);
  const translationTokenRef = useRef(0);
  const translationOpenRef = useRef(false);
  translationOpenRef.current = !!translation;
  const speech = useSpeechReader();
  const {
    supported: speechSupported,
    status: speechStatus,
    voices: speechVoices,
    voiceUri,
    setVoiceUri,
    speak: speakText,
    stop: stopSpeech,
    pause: pauseSpeech,
    resume: resumeSpeech,
  } = speech;

  const setAutoNext = useCallback((v: boolean) => {
    setAutoNextState(v);
    try {
      window.localStorage.setItem('qj-speech-autonext', v ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, []);

  /* 睡眠定时：到点自动停止朗读 */
  useEffect(() => {
    if (sleepMinutes <= 0) {
      setSleepRemainSec(0);
      return;
    }
    const endAt = Date.now() + sleepMinutes * 60000;
    setSleepRemainSec(sleepMinutes * 60);
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setSleepRemainSec(left);
      if (left <= 0) {
        window.clearInterval(id);
        stopSpeech();
        toast('睡眠定时到了，已停止朗读', 'info');
        setSleepMinutes(0);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [sleepMinutes, stopSpeech, toast]);

  const bookIdRef = useRef(book.id);
  bookIdRef.current = book.id;
  const sidebarOpenRef = useRef(sidebarOpen);
  sidebarOpenRef.current = sidebarOpen;
  const currentLocRef = useRef<ReaderLocation | null>(currentLoc);
  currentLocRef.current = currentLoc;
  const jumpTokenRef = useRef(0);
  const pendingRef = useRef<ReaderLocation | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const firstReportRef = useRef(false);

  /* ------------------------------ 进度持久化（节流 + 离开时 flush） ------------------------------ */
  const persistProgress = useCallback(
    (loc: ReaderLocation | null) => {
      if (!loc) return;
      const bookId = bookIdRef.current;
      updateData((d) => {
        const b = d.books.find((x) => x.id === bookId);
        if (!b) return;
        if (
          b.progress?.location === loc.location &&
          b.progress?.totalPages === loc.totalPages &&
          Date.now() - (b.lastReadAt || 0) < 10000
        )
          return;
        b.progress = {
          location: loc.location,
          percent: clamp01(loc.percent),
          page: loc.page,
          totalPages: loc.totalPages,
          updatedAt: Date.now(),
        };
        b.lastReadAt = Date.now();
      });
    },
    [updateData],
  );

  const flushProgress = useCallback(() => {
    if (saveTimerRef.current != null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const loc = pendingRef.current;
    pendingRef.current = null;
    persistProgress(loc);
  }, [persistProgress]);

  const handleLocation = useCallback(
    (loc: ReaderLocation) => {
      setCurrentLoc(loc);
      pendingRef.current = loc;
      if (immediateSaveRef.current || !firstReportRef.current) {
        firstReportRef.current = true;
        if (saveTimerRef.current != null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        pendingRef.current = null;
        persistProgress(loc);
        return;
      }
      if (saveTimerRef.current != null) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        const p = pendingRef.current;
        pendingRef.current = null;
        persistProgress(p);
      }, 1200);
    },
    [persistProgress],
  );

  /* 卸载时把最后一次位置写回（切换书籍 / 返回书库 / 关闭窗口前） */
  useEffect(
    () => () => {
      if (saveTimerRef.current != null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const p = pendingRef.current;
      pendingRef.current = null;
      if (p) persistProgress(p);
    },
    [persistProgress],
  );

  /* ------------------------------ 侧栏 / 目录 ------------------------------ */
  const handleOutline = useCallback((items: OutlineNode[]) => {
    setOutline(items);
    setOutlineLoaded(true);
  }, []);

  const handleSidebarTab = useCallback(
    (tab: SidebarTab) => {
      setSidebarOpen((open) => {
        if (open && sidebarTab === tab) return false;
        return true;
      });
      setSidebarTab(tab);
    },
    [sidebarTab],
  );

  /* ------------------------------ 书签 ------------------------------ */
  const handleAddBookmark = useCallback(() => {
    const loc = currentLocRef.current;
    if (!loc || !loc.location) {
      toast('页面还在加载，请稍候再添加书签', 'info');
      return;
    }
    const bookId = bookIdRef.current;
    const cur = useApp.getState().data.books.find((x) => x.id === bookId);
    if (!cur) return;
    if (cur.bookmarks.some((bm) => bm.location === loc.location)) {
      toast('这个位置已经有书签了', 'info');
      return;
    }
    const chapter = loc.chapter ? truncate(loc.chapter, 28) : '';
    const base = loc.label || '阅读位置';
    const label = chapter && chapter !== base ? `${base} · ${chapter}` : base;
    updateData((d) => {
      const b = d.books.find((x) => x.id === bookId);
      if (!b) return;
      b.bookmarks.push({ id: uid('bm'), label, location: loc.location, createdAt: Date.now() });
    });
    toast('已添加书签', 'success');
    if (sidebarOpenRef.current) setSidebarTab('bookmarks');
  }, [toast, updateData]);

  /* ------------------------------ 高亮 ------------------------------ */
  const handleAddHighlight = useCallback(
    (draft: HighlightDraft) => {
      const bookId = bookIdRef.current;
      const rects = draft.rects
        ?.filter((r) => Array.isArray(r) && r.length === 4 && r.every((n) => Number.isFinite(n)))
        .map((r) => r.map((n) => clamp01(n)));
      const h: Highlight = {
        id: uid('h'),
        text: draft.text,
        color: draft.color || DEFAULT_HIGHLIGHT_COLOR,
        location: draft.location,
        createdAt: Date.now(),
        ...(draft.note ? { note: draft.note } : {}),
        ...(rects && rects.length ? { rects } : {}),
      };
      updateData((d) => {
        const b = d.books.find((x) => x.id === bookId);
        if (!b) return;
        b.highlights.push(h);
      });
      toast('已添加高亮摘录', 'success');
      if (sidebarOpenRef.current) setSidebarTab('highlights');
    },
    [toast, updateData],
  );

  /* ------------------------------ 朗读 / 翻译 ------------------------------ */
  const runTranslation = useCallback(async (text: string, target: string, originLabel: string) => {
    const token = ++translationTokenRef.current;
    setTranslation({ sourceText: text, resultText: '', loading: true, originLabel });
    try {
      const res = await api().translateText({ text, target });
      if (token !== translationTokenRef.current) return;
      if (res.ok && typeof res.text === 'string') {
        setTranslation((prev) =>
          prev
            ? {
                ...prev,
                resultText: res.text as string,
                loading: false,
                error: undefined,
                truncated: !!res.truncated,
              }
            : prev,
        );
      } else {
        setTranslation((prev) =>
          prev ? { ...prev, loading: false, error: res.error || '翻译失败，请检查网络后重试' } : prev,
        );
      }
    } catch (e: any) {
      if (token !== translationTokenRef.current) return;
      setTranslation((prev) => (prev ? { ...prev, loading: false, error: String(e?.message || e) } : prev));
    }
  }, []);

  const handleSpeakText = useCallback(
    (raw: string) => {
      // 退出阅读器后，迟到的 OCR 结果不应再触发朗读
      if (closedRef.current) return;
      const text = (raw || '').trim();
      if (!text) {
        toast('没有可朗读的文字（可能是扫描版 PDF 或当前页没有文字）', 'warning');
        return;
      }
      if (!speechSupported) {
        toast('当前系统不支持语音朗读', 'warning');
        return;
      }
      speakText(text);
    },
    [speakText, speechSupported, toast],
  );

  const handleTranslateText = useCallback(
    (raw: string, origin?: string) => {
      const text = (raw || '').trim();
      if (!text) {
        toast('没有可翻译的文字（可能是扫描版 PDF 或当前页没有文字）', 'warning');
        return;
      }
      void runTranslation(text, targetLangRef.current, origin || '所选文字');
    },
    [runTranslation, toast],
  );

  const handleChangeTarget = useCallback(
    (lang: string) => {
      setTargetLang(lang);
      targetLangRef.current = lang;
      try {
        window.localStorage.setItem('qj-translate-target', lang);
      } catch {
        /* ignore */
      }
      if (translation) void runTranslation(translation.sourceText, lang, translation.originLabel);
    },
    [runTranslation, translation],
  );

  const handleCloseTranslation = useCallback(() => {
    translationTokenRef.current += 1;
    setTranslation(null);
  }, []);

  const handleRetryTranslation = useCallback(() => {
    if (translation)
      void runTranslation(translation.sourceText, targetLangRef.current, translation.originLabel);
  }, [runTranslation, translation]);

  /* ------------------------------ 封面 / 作者补全 ------------------------------ */
  const handleCover = useCallback(
    (dataUrl: string) => {
      if (!dataUrl || !dataUrl.startsWith('data:image/') || dataUrl.length > 900_000) return;
      const bookId = bookIdRef.current;
      updateData((d) => {
        const b = d.books.find((x) => x.id === bookId);
        if (b && !b.coverUrl) b.coverUrl = dataUrl;
      });
    },
    [updateData],
  );

  const handleMeta = useCallback(
    (meta: BookMetaDraft) => {
      if (!meta.author) return;
      const bookId = bookIdRef.current;
      const author = truncate(meta.author, 80);
      if (!author) return;
      updateData((d) => {
        const b = d.books.find((x) => x.id === bookId);
        if (b && !b.author) b.author = author;
      });
    },
    [updateData],
  );

  /* ------------------------------ 删除（书签/高亮）确认 ------------------------------ */
  const requestDeleteBookmark = useCallback(
    (id: string) => {
      const bm = book.bookmarks.find((x) => x.id === id);
      setConfirm({ kind: 'bookmark', id, label: bm?.label || '书签' });
    },
    [book.bookmarks],
  );

  const requestDeleteHighlight = useCallback(
    (id: string) => {
      const h = book.highlights.find((x) => x.id === id);
      setConfirm({ kind: 'highlight', id, label: truncate(h?.text || '', 60) || '高亮摘录' });
    },
    [book.highlights],
  );

  const doConfirmDelete = useCallback(() => {
    if (!confirm) return;
    const { kind, id } = confirm;
    const bookId = bookIdRef.current;
    updateData((d) => {
      const b = d.books.find((x) => x.id === bookId);
      if (!b) return;
      if (kind === 'bookmark') b.bookmarks = b.bookmarks.filter((x) => x.id !== id);
      else b.highlights = b.highlights.filter((x) => x.id !== id);
    });
    setConfirm(null);
    toast(kind === 'bookmark' ? '已删除书签' : '已删除高亮', 'success');
  }, [confirm, updateData, toast]);

  /* ------------------------------ 侧栏跳转 ------------------------------ */
  const handleJump = useCallback((location: string, highlightId?: string) => {
    if (!location) return;
    jumpTokenRef.current += 1;
    setJump({ token: jumpTokenRef.current, location, highlightId });
  }, []);

  /* ------------------------------ Esc 退出（浮条优先、弹窗优先） ------------------------------ */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('.modal-backdrop')) return; // 交给 Modal/ConfirmDialog
      if (translationOpenRef.current) {
        e.preventDefault();
        translationTokenRef.current += 1;
        setTranslation(null);
        return;
      }
      if (document.querySelector('.qj-selpop')) return; // 交给引擎关闭高亮浮条
      if (reader4.current?.dataset.immersive==='true') return;
      if (useApp.getState().data.settings.focusMode) return; // 交给 App 退出专注模式
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
      )
        return;
      e.preventDefault();
      flushProgress();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flushProgress, onClose]);

  /* 切换书籍 / 离开阅读器时停止朗读并关闭翻译结果 */
  useEffect(() => {
    closedRef.current = false;
    stopSpeech();
    try {
      window.dispatchEvent(new Event('qj:reader-open'));
    } catch {
      /* ignore */
    }
    translationTokenRef.current += 1;
    setTranslation(null);
    setSpeechSettingsOpen(false);
    return () => {
      closedRef.current = true;
      stopSpeech();
      try {
        window.dispatchEvent(new Event('qj:reader-close'));
      } catch {
        /* ignore */
      }
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
      window.dispatchEvent(new Event('qj:stop-speech'));
    };
  }, [book.id, stopSpeech]);

  const handleBack = useCallback(() => {
    flushProgress();
    onClose();
  }, [flushProgress, onClose]);

  const chapterText = useMemo(() => {
    if (!currentLoc) return undefined;
    if (currentLoc.chapter && currentLoc.chapter !== currentLoc.label) {
      return `${currentLoc.chapter} · ${currentLoc.label}`;
    }
    return currentLoc.chapter || currentLoc.label;
  }, [currentLoc]);

  useEffect(() => {
    const fn = (e: Event) => {
      const a = (e as CustomEvent).detail;
      if (a?.id === book.id) handleJump(a.location);
    };
    window.addEventListener('seek4', fn);
    return () => window.removeEventListener('seek4', fn);
  }, [book.id, handleJump]);
  const [side, Side] = useState(localStorage.getItem('z3.side') === '1');
  useEffect(() => {
    const root = reader4.current;
    if (!root) return;
    let narrow = false;
    const ro = new ResizeObserver(([r]) => {
      if (r.contentRect.width < 870 && !narrow) {
        setSidebarOpen(false);
        Side(false);
      }
      narrow = r.contentRect.width < 870;
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, []);
  const [writing, Write] = useState(localStorage.getItem('z3.scratch.' + book.id) || '');
  const [line, Line] = useState('');
  useEffect(() => {
    const h = (CSS as any).highlights;
    if (!h) return;
    const key = 'spoken4';
    h.delete(key);
    const root = reader4.current?.querySelector('.qj-pdf-textlayer');
    if (!root || !line) return;
    const nodes = [...root.querySelectorAll('span')].filter((el) => !el.children.length);
    const norm = (s: string) => s.replace(/[\s，。！？,.!?]/g, '').toLowerCase();
    const flattened = nodes.map((x) => norm(x.textContent || '')).join(''),
      value = norm(line);
    const at = flattened.indexOf(value.slice(0, Math.min(16, value.length)));
    if (at < 0 || value.length < 2) return;
    let off = 0;
    const subset = nodes.filter((el) => {
      const start = off;
      off += norm(el.textContent || '').length;
      return off > at && start < at + value.length;
    });
    if (subset.length) {
      const range = new Range();
      range.setStartBefore(subset[0]);
      range.setEndAfter(subset[subset.length - 1]);
      h.set(key, new (window as any).Highlight(range));
      subset[0].scrollIntoView({ block: 'nearest' });
    }
    return () => {
      h.delete(key);
    };
  }, [line, book.id]);
  const [selection, Capture] = useState('');
  useEffect(() => {
    const speech = (e: Event) => Line((e as CustomEvent).detail || '');
    const selected = () => {
      const s = window.getSelection();
      if (s?.toString().trim() && s.anchorNode?.parentElement?.closest('.qj-reader-main'))
        Capture(s.toString().slice(0, 9000));
    };
    window.addEventListener('z3.line', speech);
    document.addEventListener('selectionchange', selected);
    return () => {
      window.removeEventListener('z3.line', speech);
      document.removeEventListener('selectionchange', selected);
    };
  }, []);
  const label30 = book.title + ' · ' + (currentLoc?.label || '随读');
  const source30 = {
    label: label30,
    text: selection || writing,
    book: book.id,
    location: currentLoc?.location,
  };
  function saveText(s: string) {
    Write(s);
    localStorage.setItem('z3.scratch.' + book.id, s);
  }
  const chrome: ReaderChromeProps = {
    book,
    onBack: handleBack,
    sidebarOpen,
    sidebarTab,
    onSidebarTab: (t) => {
      if(immersive){immerse(false);pin(false);Side(false);setSidebarOpen(true);setSidebarTab(t);return;}
      Side(false);
      localStorage.removeItem('z3.side');
      handleSidebarTab(t);
    },
    onAddBookmark: handleAddBookmark,
    onEditMeta: () => onEditMeta(book.id),
    readerTheme,
    onCycleTheme,
    chapter: chapterText,
  };

  const engineProps = {
    chrome,
    book,
    initialLocation,
    highlights: book.highlights,
    jump,
    readerTheme,
    onLocation: handleLocation,
    onOutline: handleOutline,
    onAddHighlight: handleAddHighlight,
    onCover: handleCover,
    onMeta: handleMeta,
    onSpeakText: handleSpeakText,
    onTranslateText: handleTranslateText,
  };

  return (
    <div
      className={`qj-reader qj-reader-${book.format}`}
      data-theme={readerTheme}
      ref={reader4}
      data-immersive={immersive}
      data-tools={pinned}
      data-book4={book.id}
      data-format={book.format}
      role="dialog"
      aria-modal="true"
      aria-label={`阅读《${book.title}》`}
    >
      <div className="qj-reader-main">
        <div className="tabs30">
          {immersive&&<button className="btn sm ghost" aria-pressed={pinned} onClick={()=>pin(!pinned)}>{pinned?'收起工具':'阅读工具'}</button>}
          <button type="button" className="btn sm ghost" aria-pressed={immersive} title={immersive?'退出沉浸阅读 (Esc)':'收起侧栏，移到顶部可查看阅读工具'} onClick={()=>{immerse(!immersive);pin(false)}}>
            {immersive?<Minimize size={14}/>:<Maximize size={14}/>}{immersive?'退出沉浸':'沉浸阅读'}
          </button>
          {!immersive&&<>
          <button
            className="btn sm"
            onClick={() => {
              if (!side) setSidebarOpen(false);
              localStorage.setItem('z3.side', side ? '0' : '1');
              Side(!side);
            }}
          >
            {side ? '收起随读' : '随读 · 笔记'}
          </button>
          <button
            className="btn sm ghost"
            onClick={() => {
              Side(false);
              localStorage.removeItem('z3.side');
              setSidebarOpen(true);
              setSidebarTab('toc');
            }}
          >
            目录 · AI 整理
          </button></>}
        </div>
        {line && (
          <div className="line30" role="status">
            <mark>{line}</mark>
          </div>
        )}
        {book.format === 'pdf' && <PdfReader {...engineProps} />}
        {book.format === 'epub' && <EpubReader {...engineProps} />}
        {(book.format === 'txt' || book.format === 'md') && <TextReader {...engineProps} />}
      </div>

      {!immersive&&side && (
        <aside className="side30 z-stack">
          <div className="row-between">
            <b>随读笔记</b>
            <button
              className="icon-btn"
              onClick={() => {
                Side(false);
                localStorage.removeItem('z3.side');
              }}
              aria-label="关闭随读"
            >
              ×
            </button>
            <button className="btn sm" onClick={() => setSpeechSettingsOpen(true)}>
              声音设置
            </button>
          </div>
          <small>{label30}</small>
          <textarea
            className="input"
            placeholder="选中正文，或在这里粘贴公式与摘录"
            rows={5}
            value={selection}
            onChange={(e) => Capture(e.target.value)}
          />
          <div className="z-row">
            <button
              className="btn sm"
              disabled={!selection}
              onClick={() => saveText(writing + '\n> ' + selection + '\n')}
            >
              摘录
            </button>
            <button className="btn sm" disabled={!source30.text} onClick={() => cardDraft(source30)}>
              制卡
            </button>
            <button
              className="btn sm"
              disabled={!source30.text}
              onClick={() => ask(source30, '逐步讲解选区，遇到公式请推导并说明条件。')}
            >
              AI 推导
            </button>
          </div>
          <textarea
            className="input"
            style={{ flex: 1, minHeight: 120 }}
            value={writing}
            onChange={(e) => saveText(e.target.value)}
            placeholder="写下想法，按书自动暂存…"
          />
          <button
            className="btn primary"
            disabled={!writing.trim()}
            onClick={() => {
              const id = addNote(label30, bookNote(writing));
              update((d) =>
                d.links.push({
                  id: studioId('l'),
                  book: book.id,
                  location: source30.location,
                  note: id,
                  subject: book.title,
                  updatedAt: Date.now(),
                }),
              );
              saveText('');
              say('已存入笔记并关联原文');
            }}
          >
            存为关联笔记
          </button>
        </aside>
      )}
      {!immersive&&sidebarOpen && !side && (
        <ReaderSidebar
          book={book}
          tab={sidebarTab}
          onTab={setSidebarTab}
          onClose={() => setSidebarOpen(false)}
          outline={outline}
          outlineLoaded={outlineLoaded}
          onJump={handleJump}
          onDeleteBookmark={requestDeleteBookmark}
          onDeleteHighlight={requestDeleteHighlight}
          onAddBookmark={handleAddBookmark}
        />
      )}

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.kind === 'bookmark' ? '删除书签' : '删除高亮'}
        message={
          confirm?.kind === 'bookmark' ? (
            <>确定删除书签「{confirm.label}」吗？删除后仍可在原位置重新添加。</>
          ) : (
            <>
              确定删除这条高亮摘录吗？
              <br />「{confirm?.label}」
            </>
          )
        }
        confirmText="删除"
        danger
        onConfirm={doConfirmDelete}
        onClose={() => setConfirm(null)}
      />

      {!immersive&&!side && speechStatus === 'idle' && (
        <button
          type="button"
          className="qj-speech-fab"
          onClick={() => setSpeechSettingsOpen(true)}
          title="朗读声音设置：音色、语气、从音频学习语气"
        >
          <SlidersHorizontal size={13} />
          <span>声音设置</span>
        </button>
      )}

      <SpeechBar
        status={speechStatus}
        voices={speechVoices}
        voiceUri={voiceUri}
        onVoiceChange={setVoiceUri}
        onOpenSettings={() => setSpeechSettingsOpen(true)}
        onPause={pauseSpeech}
        onResume={resumeSpeech}
        onStop={stopSpeech}
        autoNext={autoNext}
        onAutoNextChange={setAutoNext}
        sleepMinutes={sleepMinutes}
        sleepRemainSec={sleepRemainSec}
        onSleepChange={setSleepMinutes}
      />

      <TranslationPanel
        open={!!translation}
        loading={!!translation?.loading}
        error={translation?.error}
        sourceText={translation?.sourceText || ''}
        resultText={translation?.resultText || ''}
        targetLang={targetLang}
        originLabel={translation?.originLabel}
        truncated={translation?.truncated}
        speechStatus={speechStatus}
        onClose={handleCloseTranslation}
        onRetry={handleRetryTranslation}
        onTargetChange={handleChangeTarget}
        onSpeak={(text) => {
          if (!speechSupported) {
            toast('当前系统不支持语音朗读', 'warning');
            return;
          }
          speakText(text);
        }}
        onStopSpeech={stopSpeech}
      />

      <SpeechSettingsDialog
        open={speechSettingsOpen}
        onClose={() => setSpeechSettingsOpen(false)}
        speech={speech}
      />
    </div>
  );
}

export default ReaderView;
