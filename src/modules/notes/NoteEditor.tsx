import { followRef, useNoteCommands, usePairedScroll } from './NoteCommands';
import { jump } from '../../study';
import { useApp } from '../../state/store';
import { NoteTools } from '../../Learning';
import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  Check,
  ChevronDown,
  Columns2,
  Eye,
  Folder,
  ImagePlus,
  Inbox,
  ListTree,
  PenLine,
  Pin,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { AssetMeta, Folder as FolderType, Note } from '../../types';
import type { ToastKind } from '../../state/store';
import { recoverBookNote } from '../../lib/bookNote';
import { api, assetUrl } from '../../lib/api';
import {Preview51,revealHeading,useNotePosition} from './Preview51';
import { extractHeadings, type Heading } from '../../lib/markdown';
import { Segmented, classNames } from '../../components/ui';
import Popover from './Popover';
import MarkdownToolbar from './MarkdownToolbar';
import MathInsertDialog from './MathInsertDialog';
import {
  MAX_TAGS,
  MAX_TAG_LEN,
  buildFolderTree,
  countStats,
  headingLineInfo,
  insertImageMarkdown,
  wrapSelection,
  type EditResult,
  type EditTransform,
  type EditorMode,
  type FolderTreeNode,
  type NoteDraft,
} from './noteUtils';

export interface NoteEditorProps {
  note: Note;
  draft: NoteDraft;
  mode: EditorMode;
  fontSize: number;
  lineHeight: number;
  folders: FolderType[];
  folderName: string;
  allTags: string[];
  dirty: boolean;
  flushing: boolean;
  saveState: 'idle' | 'saving' | 'saved';
  autoFocusTitle: boolean;
  onAutoFocusDone: () => void;
  onTitleChange: (value: string) => void;
  onContentChange: (value: string) => void;
  onFlush: () => void;
  onModeChange: (mode: EditorMode) => void;
  onTogglePin: () => void;
  onDelete: () => void;
  onMove: (folderId: string | null) => void;
  onTagsChange: (tags: string[]) => void;
  onToast: (message: string, kind?: ToastKind) => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

function flattenFolders(nodes: FolderTreeNode[], depth = 0): Array<{ folder: FolderType; depth: number }> {
  const out: Array<{ folder: FolderType; depth: number }> = [];
  for (const n of nodes) {
    out.push({ folder: n.folder, depth });
    out.push(...flattenFolders(n.children, depth + 1));
  }
  return out;
}

export default function NoteEditor({
  note,
  draft,
  mode,
  fontSize,
  lineHeight,
  folders,
  folderName,
  allTags,
  dirty,
  flushing,
  saveState,
  autoFocusTitle,
  onAutoFocusDone,
  onTitleChange,
  onContentChange,
  onFlush,
  onModeChange,
  onTogglePin,
  onDelete,
  onMove,
  onTagsChange,
  onToast,
}: NoteEditorProps) {
  const titleRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef(draft.content);
  contentRef.current = draft.content;
  const touchedRef = useRef(false);
  const pendingSelRef = useRef<{ start: number; end: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  const [outlineOpen, setOutlineOpen] = useState(false);
  const [mathOpen, setMathOpen] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [inserting, setInserting] = useState(false);
  const [tagInput, setTagInput] = useState('');

  const deferredContent = useDeferredValue(draft.content);
  const [recovered, Recover] = useState<{ source: string; formatted: string } | null>(null);
  const ocrNote = note.tags?.includes('OCR') || /^> [^\n]+第\s*\d+\s*页[^\n]*\n\n/.test(deferredContent);
  useEffect(() => {
    if (!ocrNote || deferredContent.includes('$$')) return;
    let cancelled = false;
    const timer = setTimeout(
      () =>
        void recoverBookNote(deferredContent).then((formatted) => {
          if (!cancelled && formatted && formatted !== deferredContent)
            Recover({ source: deferredContent, formatted });
        }),
      100,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ocrNote, deferredContent]);
  const formatted = recovered?.source === draft.content ? recovered.formatted : '';
  const preview = formatted || deferredContent;
  useNotePosition(note.id,mode,textareaRef,previewScrollRef);
  const headings = useMemo(() => extractHeadings(preview), [preview]);
  const stats = useMemo(() => countStats(draft.content), [draft.content]);
  const flatFolders = useMemo(() => flattenFolders(buildFolderTree(folders)), [folders]);
  const tags = note.tags ?? [];
  const suggestions = useMemo(() => allTags.filter((t) => !tags.includes(t)), [allTags, tags]);
  const currentFolderId = folders.some((f) => f.id === note.folderId) ? note.folderId : null;

  /* 新建笔记后自动聚焦标题 */
  const autoFocusRef = useRef(autoFocusTitle);
  autoFocusRef.current = autoFocusTitle;
  const onAutoFocusDoneRef = useRef(onAutoFocusDone);
  onAutoFocusDoneRef.current = onAutoFocusDone;
  useEffect(() => {
    if (!autoFocusRef.current) return;
    const t = window.setTimeout(() => {
      if (!autoFocusRef.current) return;
      autoFocusRef.current = false;
      titleRef.current?.focus();
      titleRef.current?.select();
      onAutoFocusDoneRef.current();
    }, 50);
    return () => window.clearTimeout(t);
  }, []);

  /* 工具栏命令执行后恢复选区 */
  useLayoutEffect(() => {
    const pending = pendingSelRef.current;
    if (!pending) return;
    const ta = textareaRef.current;
    if (!ta) {
      pendingSelRef.current = null;
      return;
    }
    if (ta.value !== draft.content) return;
    pendingSelRef.current = null;
    touchedRef.current = true;
    ta.focus();
    const max = ta.value.length;
    const s = Math.max(0, Math.min(max, pending.start));
    const e = Math.max(s, Math.min(max, pending.end));
    try {
      ta.setSelectionRange(s, e);
    } catch {
      /* ignore */
    }
  }, [draft.content]);

  /* 点击预览区外/切换模式时，保留预览滚动位置；卸载时清理 rAF */
  useEffect(
    () => () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const applyResult = (res: EditResult) => {
    const ta = textareaRef.current;
    if (!ta) {
      if (res.value !== contentRef.current) onContentChange(res.value);
      return;
    }
    if (res.value === ta.value) {
      ta.focus();
      try {
        ta.setSelectionRange(res.selectionStart, res.selectionEnd);
      } catch {
        /* ignore */
      }
      return;
    }
    pendingSelRef.current = { start: res.selectionStart, end: res.selectionEnd };
    onContentChange(res.value);
  };

  const runCommand = (transform: EditTransform) => {
    const ta = textareaRef.current;
    const value = ta ? ta.value : contentRef.current;
    let start = ta ? ta.selectionStart : value.length;
    let end = ta ? ta.selectionEnd : value.length;
    if (ta && !touchedRef.current) start = end = value.length;
    touchedRef.current = true;
    applyResult(transform(value, start, end));
  };

  /* 数学符号库：把生成的 LaTeX 插入到光标位置（行内 $...$ 或块级 $$...$$） */
  const insertMath = (inner: string, display: boolean) => {
    runCommand((value, start, end) => {
      const len = value.length;
      const s = Math.max(0, Math.min(len, start));
      const e = Math.max(s, Math.min(len, end));
      const prefix = value.slice(0, s);
      const suffix = value.slice(e);
      let insert = display ? `$$\n${inner}\n$$` : `$${inner}$`;
      if (display) {
        if (prefix && !prefix.endsWith('\n')) insert = '\n' + insert;
        if (!suffix || !suffix.startsWith('\n')) insert = insert + '\n';
      } else {
        // 避免与相邻的 $ 连成 $$$ 破坏公式边界
        if (prefix && prefix.endsWith('$')) insert = '\n' + insert;
        if (suffix && suffix.startsWith('$')) insert = insert + '\n';
      }
      return {
        value: prefix + insert + suffix,
        selectionStart: (prefix + insert).length,
        selectionEnd: (prefix + insert).length,
      };
    });
  };

  const captureSelection = (): { start: number; end: number } => {
    const ta = textareaRef.current;
    if (!ta) return { start: contentRef.current.length, end: contentRef.current.length };
    if (!touchedRef.current) return { start: ta.value.length, end: ta.value.length };
    return { start: ta.selectionStart, end: ta.selectionEnd };
  };

  const insertImageMetas = (metas: AssetMeta[], sel: { start: number; end: number }) => {
    if (metas.length === 0) return;
    useApp.getState().updateData((d) => {
      for (const m of metas) d.assets[m.id] = m;
    });
    const ta = textareaRef.current;
    let value = ta ? ta.value : contentRef.current;
    let start = Math.max(0, Math.min(value.length, sel.start));
    let end = Math.max(start, Math.min(value.length, sel.end));
    for (const meta of metas) {
      const res = insertImageMarkdown(value, start, end, meta.name || '图片', assetUrl(meta.fileName));
      value = res.value;
      start = res.selectionStart;
      end = res.selectionEnd;
    }
    touchedRef.current = true;
    applyResult({ value, selectionStart: start, selectionEnd: end });
  };

  const insertImageFiles = async (files: File[]) => {
    if (files.length === 0 || inserting) return;
    const sel = captureSelection();
    setInserting(true);
    try {
      const metas: AssetMeta[] = [];
      for (const f of files) {
        const dataUrl = await fileToDataUrl(f);
        const generic = !f.name || /^image\.(png|jpe?g|webp|gif)$/i.test(f.name);
        const meta = await api().importAssetData(dataUrl, generic ? '粘贴图片' : f.name);
        metas.push(meta);
      }
      insertImageMetas(metas, sel);
      onToast(metas.length > 1 ? `已插入 ${metas.length} 张图片` : '图片已插入', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onToast(`插入图片失败：${msg}`, 'error');
    } finally {
      setInserting(false);
    }
  };

  const pickImage = async () => {
    if (inserting) return;
    const sel = captureSelection();
    setInserting(true);
    try {
      const meta = await api().pickAsset('image');
      if (!meta) return;
      insertImageMetas([meta], sel);
      onToast('图片已插入', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onToast(`插入图片失败：${msg}`, 'error');
    } finally {
      setInserting(false);
    }
  };

  /* ---------------- 大纲 ---------------- */

  const syncActiveHeading = () => {
    const scroller = previewScrollRef.current;
    if (!scroller) {
      setActiveHeadingId((prev) => (prev === null ? prev : null));
      return;
    }
    const els = scroller.querySelectorAll<HTMLElement>('[data-heading="true"]');
    const top = scroller.getBoundingClientRect().top;
    let current: string | null = null;
    els.forEach((el) => {
      if (el.getBoundingClientRect().top - top <= 64) current = el.id;
    });
    setActiveHeadingId((prev) => (prev === current ? prev : current));
  };

  const actions = useNoteCommands(applyResult, () => setMathOpen(true));
  const pair = usePairedScroll();
  const original = useApp((s) => s.data.links.find((l) => l.note === note.id && l.book));
  const originalTitle = useApp(
    (s) => s.data.books.find((b) => b.id === original?.book && !b.deletedAt)?.title,
  );
  const handlePreviewScroll = () => {
    pair(previewScrollRef.current, textareaRef.current);
    if (!outlineOpen || rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      syncActiveHeading();
    });
  };

  useEffect(() => {
    if (outlineOpen) syncActiveHeading();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlineOpen, deferredContent]);

  const scrollToHeading = (h: Heading) => {
    setActiveHeadingId(h.id);
    const scroller = previewScrollRef.current;
    if (scroller) {
      const el = revealHeading(scroller,h.id);
      if (el) {
        const top =
          el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
        const far=Math.abs(top-scroller.scrollTop)>scroller.clientHeight*2
        if(scroller.clientWidth<530)setOutlineOpen(false)
        if(far||window.matchMedia('(prefers-reduced-motion: reduce)').matches){
          const align=()=>{if(el.isConnected)scroller.scrollTop+=el.getBoundingClientRect().top-scroller.getBoundingClientRect().top-14}
          align()
          requestAnimationFrame(align)
        }else scroller.scrollTo({ top: Math.max(0, top - 14), behavior: 'smooth' });
        return;
      }
    }
    const ta = textareaRef.current;
    if (ta) {
      const idx = headings.findIndex((x) => x.id === h.id);
      const info = idx >= 0 ? headingLineInfo(draft.content, idx) : null;
      if (info) {
        touchedRef.current = true;
        ta.focus();
        try {
          ta.setSelectionRange(info.offset, info.offset);
        } catch {
          /* ignore */
        }
        const lh = Math.max(16, fontSize * lineHeight);
        ta.scrollTop = Math.max(0, info.line * lh - 28);
      }
    }
  };

  /* ---------------- 输入事件 ---------------- */

  const handleTitleChange = (value: string) => {
    onTitleChange(value);
  };

  const handleTitleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const ta = textareaRef.current;
    if (!ta) return;
    touchedRef.current = true;
    ta.focus();
    const len = ta.value.length;
    try {
      ta.setSelectionRange(len, len);
    } catch {
      /* ignore */
    }
  };

  const handleTextareaKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (actions.key(e)) return;
    const mod = e.ctrlKey || e.metaKey;
    if (!mod || e.altKey || e.shiftKey) return;
    const k = e.key.toLowerCase();
    if (k === 'b') {
      e.preventDefault();
      runCommand((v, s, en) => wrapSelection(v, s, en, '**', '**', '加粗文字'));
    } else if (k === 'i') {
      e.preventDefault();
      runCommand((v, s, en) => wrapSelection(v, s, en, '*', '*', '斜体文字'));
    }
  };

  const handlePaste = (e: ReactClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const files: File[] = [];
    for (const it of items) {
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length === 0) return;
    e.preventDefault();
    void insertImageFiles(files);
  };

  const handleDragOver = (e: ReactDragEvent<HTMLDivElement>) => {
    if (!Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (e: ReactDragEvent<HTMLDivElement>) => {
    const next = e.relatedTarget as Node | null;
    if (next && e.currentTarget.contains(next)) return;
    setDragOver(false);
  };

  const handleDrop = (e: ReactDragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) {
      onToast('目前仅支持拖入图片文件', 'warning');
      return;
    }
    void insertImageFiles(images);
  };

  /* ---------------- 标签 ---------------- */

  const addTag = (raw: string) => {
    const t = (raw || '').replace(/^#+/, '').trim().slice(0, MAX_TAG_LEN);
    if (!t) return;
    if (tags.includes(t)) {
      setTagInput('');
      return;
    }
    if (tags.length >= MAX_TAGS) {
      onToast(`最多添加 ${MAX_TAGS} 个标签`, 'warning');
      return;
    }
    onTagsChange([...tags, t]);
    setTagInput('');
  };

  const removeTag = (t: string) => onTagsChange(tags.filter((x) => x !== t));

  /* ---------------- 状态 ---------------- */

  const saving = dirty || flushing || saveState === 'saving';
  const saveLabel = dirty
    ? '正在输入…'
    : flushing || saveState === 'saving'
      ? '保存中…'
      : saveState === 'saved'
        ? '已自动保存'
        : '自动保存已开启';
  const saveDotClass = saving ? 'warn' : saveState === 'saved' ? 'ok' : '';

  const bodyStyle = {
    '--md-font-size': `${fontSize}px`,
    '--md-line-height': String(lineHeight),
  } as CSSProperties;

  return (
    <section className="qj-pane qj-editor-pane" aria-label="笔记编辑器">
      <div className="qj-editor-head">
        {/* 标题 + 操作 */}
        <div className="qj-title-row">
          <input
            ref={titleRef}
            className="qj-title-input"
            value={draft.title}
            placeholder="未命名笔记"
            aria-label="笔记标题"
            spellCheck={false}
            onChange={(e) => handleTitleChange(e.target.value)}
            onKeyDown={handleTitleKeyDown}
            onBlur={() => {
              actions.close();
              onFlush();
            }}
          />
          <div className="qj-title-actions">
            <Popover
              align="right"
              panelClassName="qj-move-pop"
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  className={classNames('icon-btn', open && 'active')}
                  title={`移动到文件夹（当前：${folderName}）`}
                  aria-label="移动到文件夹"
                  aria-haspopup="menu"
                  aria-expanded={open}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={toggle}
                >
                  <Folder size={16} />
                </button>
              )}
            >
              {({ close }) => (
                <div className="qj-menu">
                  <div className="qj-menu-hint">移动到文件夹</div>
                  <button
                    type="button"
                    className={classNames('qj-move-item', currentFolderId === null && 'active')}
                    onClick={() => {
                      onMove(null);
                      close();
                    }}
                  >
                    <Inbox size={14} />
                    <span>未分类</span>
                    {currentFolderId === null && <Check size={13} className="qj-move-check" />}
                  </button>
                  {flatFolders.map(({ folder, depth }) => (
                    <button
                      key={folder.id}
                      type="button"
                      className={classNames('qj-move-item', currentFolderId === folder.id && 'active')}
                      style={{ paddingLeft: 8 + depth * 14 }}
                      onClick={() => {
                        onMove(folder.id);
                        close();
                      }}
                    >
                      <Folder size={14} />
                      <span className="ellipsis">{folder.name}</span>
                      {currentFolderId === folder.id && <Check size={13} className="qj-move-check" />}
                    </button>
                  ))}
                  {flatFolders.length === 0 && (
                    <div className="qj-menu-empty">还没有文件夹，可在左侧新建</div>
                  )}
                </div>
              )}
            </Popover>

            <button
              type="button"
              className={classNames('icon-btn', note.pinned && 'active')}
              title={note.pinned ? '取消置顶' : '置顶笔记'}
              aria-label={note.pinned ? '取消置顶' : '置顶笔记'}
              aria-pressed={!!note.pinned}
              onClick={onTogglePin}
            >
              <Pin size={16} />
            </button>

            <button
              type="button"
              className="icon-btn danger"
              title="移到回收站"
              aria-label="移到回收站"
              onClick={onDelete}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {/* 元信息 + 模式 */}
        <div className="qj-meta-row">
          <div className="qj-meta-left">
            <Popover
              align="left"
              panelClassName="qj-move-pop"
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  className={classNames('qj-folder-chip', open && 'active')}
                  title="移动到文件夹"
                  aria-label={`当前文件夹：${folderName}，点击移动`}
                  aria-haspopup="menu"
                  aria-expanded={open}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={toggle}
                >
                  <Folder size={13} />
                  <span className="ellipsis">{folderName}</span>
                  <ChevronDown size={11} />
                </button>
              )}
            >
              {({ close }) => (
                <div className="qj-menu">
                  <div className="qj-menu-hint">移动到文件夹</div>
                  <button
                    type="button"
                    className={classNames('qj-move-item', currentFolderId === null && 'active')}
                    onClick={() => {
                      onMove(null);
                      close();
                    }}
                  >
                    <Inbox size={14} />
                    <span>未分类</span>
                    {currentFolderId === null && <Check size={13} className="qj-move-check" />}
                  </button>
                  {flatFolders.map(({ folder, depth }) => (
                    <button
                      key={folder.id}
                      type="button"
                      className={classNames('qj-move-item', currentFolderId === folder.id && 'active')}
                      style={{ paddingLeft: 8 + depth * 14 }}
                      onClick={() => {
                        onMove(folder.id);
                        close();
                      }}
                    >
                      <Folder size={14} />
                      <span className="ellipsis">{folder.name}</span>
                      {currentFolderId === folder.id && <Check size={13} className="qj-move-check" />}
                    </button>
                  ))}
                  {flatFolders.length === 0 && (
                    <div className="qj-menu-empty">还没有文件夹，可在左侧新建</div>
                  )}
                </div>
              )}
            </Popover>

            <Popover
              align="left"
              panelClassName="qj-tag-pop"
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  className={classNames('qj-tags-trigger', open && 'active')}
                  title="管理标签"
                  aria-label="管理标签"
                  aria-haspopup="menu"
                  aria-expanded={open}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={toggle}
                >
                  <Tag size={12} />
                  {tags.length === 0 ? (
                    <span className="qj-tags-placeholder">添加标签</span>
                  ) : (
                    tags.slice(0, 4).map((t) => (
                      <span key={t} className="qj-tag-chip">
                        #{t}
                      </span>
                    ))
                  )}
                  {tags.length > 4 && <span className="qj-tag-chip">+{tags.length - 4}</span>}
                  <Plus size={12} className="qj-tags-plus" />
                </button>
              )}
            >
              {() => (
                <div className="qj-tag-editor">
                  <div className="qj-tag-pop-title">
                    <span>笔记标签</span>
                    <span className="qj-tag-pop-count">
                      {tags.length}/{MAX_TAGS}
                    </span>
                  </div>
                  {tags.length > 0 && (
                    <div className="qj-tag-current">
                      {tags.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className="qj-tag-chip-btn"
                          title={`移除标签「${t}」`}
                          onClick={() => removeTag(t)}
                        >
                          #{t} <X size={11} />
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="qj-tag-input-row">
                    <input
                      className="input"
                      value={tagInput}
                      maxLength={MAX_TAG_LEN}
                      placeholder="输入标签，回车添加"
                      aria-label="新标签"
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          addTag(tagInput);
                        }
                      }}
                    />
                    <button type="button" className="btn sm" onClick={() => addTag(tagInput)}>
                      <Plus size={12} /> 添加
                    </button>
                  </div>
                  {suggestions.length > 0 && (
                    <>
                      <div className="qj-tag-sugg-title">已用标签</div>
                      <div className="qj-tag-suggest">
                        {suggestions.slice(0, 14).map((t) => (
                          <button
                            key={t}
                            type="button"
                            className="qj-tag-sugg-btn"
                            title={`添加标签「${t}」`}
                            onClick={() => addTag(t)}
                          >
                            #{t}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="qj-tag-pop-hint">
                    回车添加；最多 {MAX_TAGS} 个，每个不超过 {MAX_TAG_LEN} 个字。
                  </div>
                </div>
              )}
            </Popover>
          </div>

          <div className="qj-meta-right">
            <NoteTools
              note={{ ...note, ...draft }}
              change={onContentChange}
              flush={onFlush}
              selection={() => {
                const t = textareaRef.current;
                return t ? t.value.slice(t.selectionStart, t.selectionEnd) : '';
              }}
            />
            <button
              type="button"
              className={classNames('qj-outline-toggle', outlineOpen && 'active')}
              title={outlineOpen ? '隐藏大纲' : '显示大纲'}
              aria-pressed={outlineOpen}
              onClick={() => setOutlineOpen((v) => !v)}
            >
              <ListTree size={14} />
              <span>大纲</span>
              {headings.length > 0 && <span className="qj-outline-count">{headings.length}</span>}
            </button>
            <Segmented<EditorMode>
              className="qj-mode-seg"
              value={mode}
              onChange={onModeChange}
              options={[
                {
                  value: 'edit',
                  title: '仅编辑',
                  label: (
                    <>
                      <PenLine size={13} /> 编辑
                    </>
                  ),
                },
                {
                  value: 'split',
                  title: '编辑 + 预览',
                  label: (
                    <>
                      <Columns2 size={13} /> 分栏
                    </>
                  ),
                },
                {
                  value: 'preview',
                  title: '仅预览',
                  label: (
                    <>
                      <Eye size={13} /> 预览
                    </>
                  ),
                },
              ]}
            />
          </div>
        </div>

        {/* 工具栏 */}
        {mode !== 'preview' ? (
          <MarkdownToolbar
            onCommand={runCommand}
            onInsertImage={() => void pickImage()}
            onOpenMath={() => setMathOpen(true)}
            inserting={inserting}
          />
        ) : (
          <div className="qj-toolbar-hint">
            <Eye size={13} /> 预览模式 · 切换到「编辑」或「分栏」即可使用格式工具栏
          </div>
        )}
      </div>

      {formatted && (
        <div className="tip42">
          <span>预览已恢复原页公式。请核对识别结果，原文尚未更改。</span>
          <button
            className="btn sm"
            onClick={() => {
              onContentChange(formatted);
              Recover(null);
            }}
          >
            应用公式排版
          </button>
        </div>
      )}
      {/* 编辑 / 预览 */}
      <div
        className="qj-editor-body"
        style={bodyStyle}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="qj-editor-panes">
          {mode !== 'preview' && (
            <div className="qj-pane-edit" style={{ position: 'relative' }}>
              {actions.menu}
              <textarea
                ref={textareaRef}
                onScroll={() => pair(textareaRef.current, previewScrollRef.current)}
                onPointerDown={actions.close}
                className="qj-textarea"
                value={draft.content}
                placeholder="开始书写… 支持 Markdown、$公式$、==高亮== 与 [红]多色文字[/红]；可直接粘贴或拖入图片。"
                aria-label="Markdown 正文"
                spellCheck={false}
                onChange={(e) => {
                  touchedRef.current = true;
                  onContentChange(e.target.value);
                  actions.detect(e.currentTarget);
                }}
                onKeyDown={handleTextareaKeyDown}
                onPaste={handlePaste}
                onFocus={() => {
                  touchedRef.current = true;
                }}
                onSelect={() => {
                  touchedRef.current = true;
                }}
                onMouseUp={() => {
                  touchedRef.current = true;
                }}
                onBlur={onFlush}
              />
            </div>
          )}
          {mode !== 'edit' && (
            <div className="qj-pane-preview">
              <div
                onClick={followRef}
                className="qj-preview-scroll"
                ref={previewScrollRef}
                onScroll={handlePreviewScroll}
              >
                {originalTitle && original && (
                  <button
                    className="btn sm ref43"
                    onClick={() =>
                      jump({
                        book: original.book,
                        location: original.location,
                        label: originalTitle,
                        text: '',
                      })
                    }
                  >
                    ↗ 回到《{originalTitle}》
                    {original.location && /^\d+$/.test(original.location)
                      ? '第 ' + original.location + ' 页'
                      : ''}
                  </button>
                )}
                {deferredContent.trim() ? (
                  <Preview51 source={preview} />
                ) : (
                  <div className="qj-preview-empty">
                    <div className="qj-preview-empty-icon">
                      <PenLine size={20} />
                    </div>
                    <div className="qj-preview-empty-title">预览会在这里实时显示</div>
                    <div className="qj-preview-empty-desc">
                      试试 Markdown 标题、<b>加粗</b>、$E = mc^2$、==高亮== 与 [红]多色文字[/红]；
                      插入的图片也会同步出现在预览里。
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 大纲抽屉 */}
        {outlineOpen && (
          <aside className="qj-outline" aria-label="大纲">
            <div className="qj-outline-head">
              <ListTree size={13} />
              <span>大纲</span>
              <span className="qj-outline-head-count">{headings.length}</span>
              <button
                type="button"
                className="icon-btn sm qj-outline-close"
                title="隐藏大纲"
                aria-label="隐藏大纲"
                onClick={() => setOutlineOpen(false)}
              >
                <X size={13} />
              </button>
            </div>
            {headings.length === 0 ? (
              <div className="qj-outline-empty">
                还没有标题。
                <br />用 <code># 一级标题</code>、<code>## 二级标题</code>
                书写后，这里会生成可点击的大纲。
              </div>
            ) : (
              <nav className="qj-outline-list" aria-label="标题列表">
                {headings.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className={classNames('qj-outline-item', activeHeadingId === h.id && 'active')}
                    style={{ paddingLeft: 8 + (h.level - 1) * 12 }}
                    title={h.text}
                    onClick={() => scrollToHeading(h)}
                  >
                    {h.text}
                  </button>
                ))}
              </nav>
            )}
          </aside>
        )}

        {dragOver && (
          <div className="qj-drop-overlay">
            <ImagePlus size={18} /> 松开鼠标，将图片插入当前笔记
          </div>
        )}
      </div>

      {/* 状态栏 */}
      <div className="qj-editor-foot">
        <div className="qj-stats">
          <span className="qj-stat">字数 {stats.words}</span>
          <span className="qj-stat">字符 {stats.chars}</span>
          {note.pinned && (
            <span className="qj-stat qj-stat-pin">
              <Pin size={11} /> 已置顶
            </span>
          )}
        </div>
        <div className="qj-save-state" title="内容会自动保存到本机；按 Ctrl+S 可立即保存" aria-live="polite">
          <span className={classNames('qj-save-dot', saveDotClass)} />
          {saveLabel}
        </div>
      </div>

      <MathInsertDialog
        open={mathOpen}
        onClose={() => setMathOpen(false)}
        onInsert={(latex, display) => {
          insertMath(latex, display);
          setMathOpen(false);
        }}
      />
    </section>
  );
}
