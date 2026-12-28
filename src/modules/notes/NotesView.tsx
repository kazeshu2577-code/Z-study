import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type ReactNode,
} from 'react';
import { FileText, NotebookPen, Plus, SearchX, X } from 'lucide-react';
import type { Folder, Note } from '../../types';
import { flushPendingSave, useApp } from '../../state/store';
import { ConfirmDialog, EmptyState } from '../../components/ui';
import { uid } from '../../lib/logic';
import FolderDialog from './FolderDialog';
import FolderTree from './FolderTree';
import NoteEditor from './NoteEditor';
import NoteList from './NoteList';
import TrashPanel from './TrashPanel';
import {
  collectTags,
  computeCounts,
  descendantIds,
  filterNotes,
  folderNameOf,
  normalizeTags,
  sortNotes,
  sortTrash,
  type EditorMode,
  type NoteDraft,
  type NoteFilter,
} from './noteUtils';
import './notes.css';

interface InitialState {
  activeId: string | null;
  draft: NoteDraft | null;
}

type ConfirmState =
  | { type: 'trash'; noteId: string; label: string }
  | { type: 'purge'; noteId: string; label: string }
  | { type: 'emptyTrash'; count: number }
  | {
      type: 'deleteFolder';
      folderId: string;
      name: string;
      noteCount: number;
      subfolderCount: number;
    };

type FolderDialogState =
  | { mode: 'create'; parentId: string | null; parentName: string | null; initialName: string }
  | { mode: 'edit'; folderId: string; initialName: string };

function computeInitialState(): InitialState {
  const st = useApp.getState();
  const alive = st.data.notes.filter((n) => !n.deletedAt);
  let note: Note | undefined;
  if (st.selectedNoteId) note = alive.find((n) => n.id === st.selectedNoteId);
  if (!note) note = sortNotes(alive)[0];
  if (!note) return { activeId: null, draft: null };
  return {
    activeId: note.id,
    draft: { noteId: note.id, title: note.title, content: note.content },
  };
}

function makeDraft(note: Note): NoteDraft {
  return { noteId: note.id, title: note.title, content: note.content };
}

export default function NotesView() {
  const notes = useApp((s) => s.data.notes);
  const folders = useApp((s) => s.data.folders);
  const editorMode = useApp((s) => s.data.settings.editor.mode);
  const editorFontSize = useApp((s) => s.data.settings.editor.fontSize);
  const editorLineHeight = useApp((s) => s.data.settings.editor.lineHeight);
  const selectedNoteId = useApp((s) => s.selectedNoteId);
  const setSelectedNoteId = useApp((s) => s.setSelectedNoteId);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);
  const saveState = useApp((s) => s.saveState);

  const initialRef = useRef<InitialState | null>(null);
  if (!initialRef.current) initialRef.current = computeInitialState();
  const init = initialRef.current;

  const [filter, setFilter] = useState<NoteFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [trashMode, setTrashMode] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(init.activeId);
  const [draft, setDraft] = useState<NoteDraft | null>(init.draft);
  const [trashActiveId, setTrashActiveId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [dirty, setDirty] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [focusTitleFor, setFocusTitleFor] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [folderDialog, setFolderDialog] = useState<FolderDialogState | null>(null);

  const mountedRef = useRef(true);
  const draftRef = useRef<NoteDraft | null>(init.draft);
  const dirtyRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const flushTimerRef = useRef<number | null>(null);
  const activeIdRef = useRef<string | null>(init.activeId);
  const filterRef = useRef<NoteFilter>('all');
  const queryRef = useRef('');
  const trashModeRef = useRef(false);
  const trashActiveIdRef = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  /* 渲染期间同步 refs，保证事件/异步回调读取最新值 */
  draftRef.current = draft;
  activeIdRef.current = activeId;
  filterRef.current = filter;
  queryRef.current = searchQuery;
  trashModeRef.current = trashMode;
  trashActiveIdRef.current = trashActiveId;

  /* ---------------- 派生数据 ---------------- */

  const visibleNotes = useMemo(
    () => filterNotes(notes, folders, filter, searchQuery),
    [notes, folders, filter, searchQuery],
  );
  const trashedNotes = useMemo(() => sortTrash(notes), [notes]);
  const counts = useMemo(() => computeCounts(notes, folders), [notes, folders]);
  const allTags = useMemo(() => collectTags(notes), [notes]);
  const folderNames = useMemo(
    () => new Map(folders.map((f) => [f.id, f.name])),
    [folders],
  );
  const filterLabel = useMemo(() => {
    if (filter === 'all') return '全部笔记';
    if (filter === 'uncategorized') return '未分类';
    return folderNames.get(filter) ?? '全部笔记';
  }, [filter, folderNames]);
  const activeNote = useMemo(
    () => (activeId ? notes.find((n) => n.id === activeId) ?? null : null),
    [notes, activeId],
  );
  const activeAlive = activeNote && !activeNote.deletedAt ? activeNote : null;
  const editorDraft: NoteDraft | null = activeAlive
    ? draft && draft.noteId === activeAlive.id
      ? draft
      : makeDraft(activeAlive)
    : null;
  const trashActive = useMemo(
    () => (trashMode ? trashedNotes.find((n) => n.id === trashActiveId) ?? null : null),
    [trashMode, trashedNotes, trashActiveId],
  );
  const searching = searchQuery.trim() !== '';
  const newNoteTitle =
    filter !== 'all' && filter !== 'uncategorized' && folderNames.has(filter)
      ? `在「${filterLabel}」中新建笔记`
      : '新建笔记';

  /* ---------------- 草稿 / 自动保存 ---------------- */

  const flushDraft = useCallback(() => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const d = draftRef.current;
    if (!d || !dirtyRef.current) return;
    dirtyRef.current = false;
    if (mountedRef.current) setDirty(false);
    const st = useApp.getState();
    const note = st.data.notes.find((n) => n.id === d.noteId);
    // 笔记已被删除/移入回收站时不回写草稿
    if (!note || note.deletedAt) return;
    if (note.title === d.title && note.content === d.content) return;
    updateData((draftData) => {
      const n = draftData.notes.find((x) => x.id === d.noteId);
      if (!n) return;
      n.title = d.title;
      n.content = d.content;
      n.updatedAt = Date.now();
    });
    if (mountedRef.current) {
      setFlushing(true);
      if (flushTimerRef.current != null) window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = window.setTimeout(() => {
        flushTimerRef.current = null;
        if (mountedRef.current) setFlushing(false);
      }, 450);
    }
  }, [updateData]);

  const clearPendingTimer = () => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const scheduleSave = () => {
    clearPendingTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      flushDraft();
    }, 300);
  };

  const activateNote = (id: string | null) => {
    flushDraft();
    clearPendingTimer();
    const st = useApp.getState();
    const note = id ? st.data.notes.find((n) => n.id === id && !n.deletedAt) ?? null : null;
    if (note) {
      const next = makeDraft(note);
      draftRef.current = next;
      dirtyRef.current = false;
      setDirty(false);
      setDraft(next);
      activeIdRef.current = note.id;
      setActiveId(note.id);
      setSelectedNoteId(note.id);
    } else {
      draftRef.current = null;
      dirtyRef.current = false;
      setDirty(false);
      setDraft(null);
      activeIdRef.current = null;
      setActiveId(null);
      setSelectedNoteId(null);
    }
  };

  const handleTitleChange = (value: string) => {
    const cur = draftRef.current;
    if (!cur || cur.title === value) return;
    const next = { ...cur, title: value };
    draftRef.current = next;
    setDraft(next);
    dirtyRef.current = true;
    setDirty(true);
    scheduleSave();
  };

  const handleContentChange = (value: string) => {
    const cur = draftRef.current;
    if (!cur || cur.content === value) return;
    const next = { ...cur, content: value };
    draftRef.current = next;
    setDraft(next);
    dirtyRef.current = true;
    setDirty(true);
    scheduleSave();
  };

  /* ---------------- 选择 / 筛选 ---------------- */

  const selectNote = (id: string) => {
    setFocusTitleFor(null);
    if (id === activeIdRef.current) return;
    activateNote(id);
  };

  const selectFilter = (next: NoteFilter) => {
    let target = next;
    const st = useApp.getState();
    if (
      target !== 'all' &&
      target !== 'uncategorized' &&
      !st.data.folders.some((f) => f.id === target)
    ) {
      target = 'all';
    }
    if (dirtyRef.current) flushDraft();
    clearPendingTimer();
    queryRef.current = '';
    setSearchQuery('');
    trashModeRef.current = false;
    setTrashMode(false);
    trashActiveIdRef.current = null;
    setTrashActiveId(null);
    filterRef.current = target;
    setFilter(target);
    setFocusTitleFor(null);
    const latest = useApp.getState();
    const list = filterNotes(latest.data.notes, latest.data.folders, target, '');
    const cur = activeIdRef.current;
    const curNote = cur
      ? latest.data.notes.find((n) => n.id === cur && !n.deletedAt) ?? null
      : null;
    if (curNote && list.some((n) => n.id === curNote.id)) {
      const curDraft = draftRef.current;
      if (
        !dirtyRef.current &&
        (!curDraft ||
          curDraft.noteId !== curNote.id ||
          curDraft.title !== curNote.title ||
          curDraft.content !== curNote.content)
      ) {
        const nextDraft = makeDraft(curNote);
        draftRef.current = nextDraft;
        setDraft(nextDraft);
      }
      if (useApp.getState().selectedNoteId !== curNote.id) setSelectedNoteId(curNote.id);
    } else {
      activateNote(list[0]?.id ?? null);
    }
  };

  const handleSearchChange = (value: string) => {
    queryRef.current = value;
    setSearchQuery(value);
  };

  const clearSearch = () => {
    handleSearchChange('');
    searchInputRef.current?.focus();
  };

  /* ---------------- 回收站 ---------------- */

  const selectTrashNote = (id: string) => {
    trashActiveIdRef.current = id;
    setTrashActiveId(id);
  };

  const restoreNormalSelection = () => {
    const st = useApp.getState();
    const list = filterNotes(st.data.notes, st.data.folders, filterRef.current, queryRef.current);
    const cur = activeIdRef.current;
    const curNote = cur
      ? st.data.notes.find((n) => n.id === cur && !n.deletedAt) ?? null
      : null;
    if (curNote && list.some((n) => n.id === curNote.id)) {
      const curDraft = draftRef.current;
      if (
        !dirtyRef.current &&
        (!curDraft ||
          curDraft.noteId !== curNote.id ||
          curDraft.title !== curNote.title ||
          curDraft.content !== curNote.content)
      ) {
        const next = makeDraft(curNote);
        draftRef.current = next;
        setDraft(next);
      }
      activeIdRef.current = curNote.id;
      if (useApp.getState().selectedNoteId !== curNote.id) setSelectedNoteId(curNote.id);
    } else {
      activateNote(list[0]?.id ?? null);
    }
  };

  const enterTrash = () => {
    if (trashModeRef.current) return;
    if (dirtyRef.current) flushDraft();
    clearPendingTimer();
    queryRef.current = '';
    setSearchQuery('');
    trashModeRef.current = true;
    setTrashMode(true);
    const firstId = sortTrash(useApp.getState().data.notes)[0]?.id ?? null;
    trashActiveIdRef.current = firstId;
    setTrashActiveId(firstId);
    setFocusTitleFor(null);
  };

  const exitTrash = () => {
    if (!trashModeRef.current) return;
    trashModeRef.current = false;
    setTrashMode(false);
    trashActiveIdRef.current = null;
    setTrashActiveId(null);
    restoreNormalSelection();
  };

  const restoreNote = (id: string) => {
    const st = useApp.getState();
    const target = st.data.notes.find((n) => n.id === id && !!n.deletedAt);
    if (!target) return;
    const trashed = sortTrash(st.data.notes);
    const idx = trashed.findIndex((n) => n.id === id);
    const remaining = trashed.filter((n) => n.id !== id);
    const neighbor =
      remaining.length > 0
        ? remaining[Math.min(Math.max(idx, 0), remaining.length - 1)] ?? null
        : null;
    updateData((d) => {
      const n = d.notes.find((x) => x.id === id);
      if (n) n.deletedAt = null;
    });
    if (remaining.length === 0) {
      trashModeRef.current = false;
      setTrashMode(false);
      trashActiveIdRef.current = null;
      setTrashActiveId(null);
      filterRef.current = 'all';
      setFilter('all');
      queryRef.current = '';
      setSearchQuery('');
      const latest = useApp.getState();
      const restored = latest.data.notes.find((n) => n.id === id && !n.deletedAt);
      if (restored) {
        const next = makeDraft(restored);
        draftRef.current = next;
        dirtyRef.current = false;
        setDirty(false);
        setDraft(next);
        activeIdRef.current = restored.id;
        setActiveId(restored.id);
        setSelectedNoteId(restored.id);
        setFocusTitleFor(null);
      } else {
        activateNote(null);
      }
    } else {
      // 仅当被恢复的是当前选中的回收站笔记时才移动选中项
      const nextId =
        id === trashActiveIdRef.current
          ? neighbor
            ? neighbor.id
            : remaining[0]?.id ?? null
          : trashActiveIdRef.current ?? remaining[0]?.id ?? null;
      trashActiveIdRef.current = nextId;
      setTrashActiveId(nextId);
    }
    toast(`已恢复「${target.title || '未命名笔记'}」`, 'success');
  };

  const purgeNote = (id: string) => {
    const st = useApp.getState();
    const target = st.data.notes.find((n) => n.id === id);
    if (!target) return;
    const trashed = sortTrash(st.data.notes);
    const idx = trashed.findIndex((n) => n.id === id);
    const remaining = trashed.filter((n) => n.id !== id);
    const neighbor =
      remaining.length > 0
        ? remaining[Math.min(Math.max(idx, 0), remaining.length - 1)] ?? null
        : null;
    updateData((d) => {
      d.notes = d.notes.filter((n) => n.id !== id);
    });
    if (remaining.length === 0) {
      trashModeRef.current = false;
      setTrashMode(false);
      trashActiveIdRef.current = null;
      setTrashActiveId(null);
      restoreNormalSelection();
    } else {
      const nextId =
        id === trashActiveIdRef.current
          ? neighbor
            ? neighbor.id
            : remaining[0]?.id ?? null
          : trashActiveIdRef.current ?? remaining[0]?.id ?? null;
      trashActiveIdRef.current = nextId;
      setTrashActiveId(nextId);
    }
    toast('已彻底删除笔记', 'success');
  };

  const emptyTrash = () => {
    const st = useApp.getState();
    const count = st.data.notes.filter((n) => !!n.deletedAt).length;
    if (count === 0) return;
    updateData((d) => {
      d.notes = d.notes.filter((n) => !n.deletedAt);
    });
    trashModeRef.current = false;
    setTrashMode(false);
    trashActiveIdRef.current = null;
    setTrashActiveId(null);
    restoreNormalSelection();
    toast(`已清空回收站（${count} 篇）`, 'success');
  };

  const requestTrash = (id: string) => {
    const note = notes.find((n) => n.id === id);
    if (!note || note.deletedAt) return;
    setConfirmState({ type: 'trash', noteId: id, label: note.title || '未命名笔记' });
  };

  const requestPurge = (id: string) => {
    const note = notes.find((n) => n.id === id);
    if (!note) return;
    setConfirmState({ type: 'purge', noteId: id, label: note.title || '未命名笔记' });
  };

  const requestEmptyTrash = () => {
    const count = useApp.getState().data.notes.filter((n) => !!n.deletedAt).length;
    if (count === 0) return;
    setConfirmState({ type: 'emptyTrash', count });
  };

  /* ---------------- 笔记操作 ---------------- */

  const togglePin = (id: string) => {
    const st0 = useApp.getState();
    const target = st0.data.notes.find((n) => n.id === id);
    if (!target) return;
    if (dirtyRef.current) flushDraft();
    updateData((d) => {
      const n = d.notes.find((x) => x.id === id);
      if (n) n.pinned = !n.pinned;
    });
    toast(target.pinned ? '已取消置顶' : '已置顶', 'success');
  };

  const moveNote = (id: string, folderId: string | null) => {
    const st = useApp.getState();
    const target = st.data.notes.find((n) => n.id === id);
    if (!target) return;
    const folder = folderId ? st.data.folders.find((f) => f.id === folderId) ?? null : null;
    if (folderId && !folder) {
      toast('目标文件夹不存在', 'error');
      return;
    }
    const nextFolderId = folderId ?? null;
    if ((target.folderId ?? null) === nextFolderId) {
      toast(`已经在「${folder ? folder.name : '未分类'}」中`, 'info');
      return;
    }
    if (dirtyRef.current) flushDraft();
    updateData((d) => {
      const n = d.notes.find((x) => x.id === id);
      if (n) n.folderId = nextFolderId;
    });
    // 当前笔记被移出当前文件夹视图时，把筛选切到目标位置，避免编辑器与列表脱节
    if (
      id === activeIdRef.current &&
      !trashModeRef.current &&
      queryRef.current.trim() === ''
    ) {
      const latest = useApp.getState();
      const list = filterNotes(latest.data.notes, latest.data.folders, filterRef.current, '');
      if (!list.some((n) => n.id === id)) {
        const nextFilter: NoteFilter = nextFolderId ?? 'uncategorized';
        filterRef.current = nextFilter;
        setFilter(nextFilter);
      }
    }
    toast(`已移动到「${folder ? folder.name : '未分类'}」`, 'success');
  };

  const trashNote = (id: string) => {
    const st = useApp.getState();
    const target = st.data.notes.find((n) => n.id === id && !n.deletedAt);
    if (!target) return;
    const isActive = id === activeIdRef.current;
    const listBefore = filterNotes(st.data.notes, st.data.folders, filterRef.current, queryRef.current);
    const idx = listBefore.findIndex((n) => n.id === id);
    const neighbor =
      (idx >= 0 ? listBefore[idx + 1] : undefined) ??
      (idx > 0 ? listBefore[idx - 1] : undefined) ??
      null;
    if (dirtyRef.current) flushDraft();
    updateData((d) => {
      const n = d.notes.find((x) => x.id === id);
      if (n) n.deletedAt = Date.now();
    });
    if (isActive) {
      const nextId = neighbor && neighbor.id !== id ? neighbor.id : null;
      activateNote(nextId);
      setFocusTitleFor(null);
    }
    toast(`已将「${target.title || '未命名笔记'}」移到回收站`, 'success');
  };

  const setNoteTags = (noteId: string, tags: string[]) => {
    if (dirtyRef.current) flushDraft();
    const clean = normalizeTags(tags);
    updateData((d) => {
      const n = d.notes.find((x) => x.id === noteId);
      if (n) n.tags = clean;
    });
  };

  const changeMode = (mode: EditorMode) => {
    if (mode === editorMode) return;
    if (dirtyRef.current) flushDraft();
    updateData((d) => {
      d.settings.editor.mode = mode;
    });
  };

  const createNote = () => {
    flushDraft();
    clearPendingTimer();
    const st = useApp.getState();
    let folderId: string | null = null;
    const curFilter = filterRef.current;
    if (curFilter !== 'all' && curFilter !== 'uncategorized') {
      if (st.data.folders.some((f) => f.id === curFilter)) folderId = curFilter;
      else {
        filterRef.current = 'all';
        setFilter('all');
      }
    }
    const now = Date.now();
    const note: Note = {
      id: uid('n'),
      folderId,
      title: '',
      content: '',
      createdAt: now,
      updatedAt: now,
      pinned: false,
      color: null,
      tags: [],
    };
    updateData((d) => {
      d.notes.push(note);
    });
    trashModeRef.current = false;
    setTrashMode(false);
    trashActiveIdRef.current = null;
    setTrashActiveId(null);
    queryRef.current = '';
    setSearchQuery('');
    const next = { noteId: note.id, title: '', content: '' };
    draftRef.current = next;
    dirtyRef.current = false;
    setDirty(false);
    setDraft(next);
    activeIdRef.current = note.id;
    setActiveId(note.id);
    setSelectedNoteId(note.id);
    setFocusTitleFor(note.id);
    toast('已新建笔记', 'success');
  };

  const focusSearch = () => {
    const wasTrash = trashModeRef.current;
    if (wasTrash) exitTrash();
    const run = () => {
      const el = searchInputRef.current;
      if (el) {
        el.focus();
        el.select();
      }
    };
    // 回收站模式下搜索框尚未挂载，等一次渲染后再聚焦
    if (wasTrash) window.setTimeout(run, 60);
    else requestAnimationFrame(run);
  };

  const saveNow = () => {
    flushDraft();
    flushPendingSave();
    useApp.getState().setSaveState('saved');
    toast('已保存到本地', 'success');
  };

  /* ---------------- 文件夹操作 ---------------- */

  const toggleCollapsed = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openCreateFolder = (parentId: string | null) => {
    const parent = parentId ? folders.find((f) => f.id === parentId) ?? null : null;
    setFolderDialog({
      mode: 'create',
      parentId,
      parentName: parent ? parent.name : null,
      initialName: '',
    });
  };

  const openRenameFolder = (folder: Folder) => {
    setFolderDialog({ mode: 'edit', folderId: folder.id, initialName: folder.name });
  };

  const submitFolderDialog = (name: string) => {
    const dlg = folderDialog;
    if (!dlg) return;
    if (dirtyRef.current) flushDraft();
    if (dlg.mode === 'create') {
      const st = useApp.getState();
      if (dlg.parentId && !st.data.folders.some((f) => f.id === dlg.parentId)) {
        toast('父文件夹已不存在', 'error');
        setFolderDialog(null);
        return;
      }
      const siblings = st.data.folders.filter((f) => (f.parentId ?? null) === dlg.parentId);
      const order = siblings.reduce((m, f) => Math.max(m, f.order ?? 0), -1) + 1;
      const folder: Folder = {
        id: uid('f'),
        name,
        parentId: dlg.parentId,
        createdAt: Date.now(),
        order,
      };
      updateData((d) => {
        d.folders.push(folder);
      });
      if (dlg.parentId) {
        const parentId = dlg.parentId;
        setCollapsed((prev) => {
          if (!prev.has(parentId)) return prev;
          const next = new Set(prev);
          next.delete(parentId);
          return next;
        });
      }
      toast(`已创建文件夹「${name}」`, 'success');
      setFolderDialog(null);
    } else {
      const st = useApp.getState();
      const target = st.data.folders.find((f) => f.id === dlg.folderId);
      if (!target) {
        setFolderDialog(null);
        return;
      }
      if (target.name === name) {
        setFolderDialog(null);
        return;
      }
      updateData((d) => {
        const f = d.folders.find((x) => x.id === dlg.folderId);
        if (f) f.name = name;
      });
      toast('文件夹已重命名', 'success');
      setFolderDialog(null);
    }
  };

  const requestDeleteFolder = (folder: Folder) => {
    const st = useApp.getState();
    const ids = descendantIds(st.data.folders, folder.id);
    const noteCount = st.data.notes.filter((n) => !!n.folderId && ids.has(n.folderId)).length;
    setConfirmState({
      type: 'deleteFolder',
      folderId: folder.id,
      name: folder.name,
      noteCount,
      subfolderCount: ids.size - 1,
    });
  };

  const deleteFolder = (folderId: string) => {
    const st = useApp.getState();
    const target = st.data.folders.find((f) => f.id === folderId);
    if (!target) return;
    const ids = descendantIds(st.data.folders, folderId);
    if (dirtyRef.current) flushDraft();
    updateData((d) => {
      for (const n of d.notes) {
        if (n.folderId && ids.has(n.folderId)) n.folderId = null;
      }
      d.folders = d.folders.filter((f) => !ids.has(f.id));
    });
    setCollapsed((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (ids.has(id)) changed = true;
        else next.add(id);
      }
      return changed ? next : prev;
    });
    if (
      filterRef.current !== 'all' &&
      filterRef.current !== 'uncategorized' &&
      ids.has(filterRef.current)
    ) {
      filterRef.current = 'all';
      setFilter('all');
    }
    // 若当前笔记原本在父文件夹视图中、因文件夹被删而移出列表，切到「未分类」保持可见
    if (!trashModeRef.current && queryRef.current.trim() === '' && activeIdRef.current) {
      const latest = useApp.getState();
      const list = filterNotes(latest.data.notes, latest.data.folders, filterRef.current, '');
      if (!list.some((n) => n.id === activeIdRef.current)) {
        filterRef.current = 'uncategorized';
        setFilter('uncategorized');
      }
    }
    toast(`已删除文件夹「${target.name}」，其中笔记已移到未分类`, 'success');
  };

  /* ---------------- 确认对话框 ---------------- */

  let confirmTitle = '';
  let confirmMessage: ReactNode = '';
  let confirmText = '确定';
  let confirmDanger = false;
  if (confirmState) {
    if (confirmState.type === 'trash') {
      confirmTitle = '移到回收站？';
      confirmMessage = <>「{confirmState.label}」将被移到回收站，可在回收站中恢复。</>;
      confirmText = '移到回收站';
    } else if (confirmState.type === 'purge') {
      confirmTitle = '彻底删除这篇笔记？';
      confirmMessage = <>「{confirmState.label}」将被永久删除，无法恢复。</>;
      confirmText = '彻底删除';
      confirmDanger = true;
    } else if (confirmState.type === 'emptyTrash') {
      confirmTitle = '清空回收站？';
      confirmMessage = <>回收站中的 {confirmState.count} 篇笔记将被永久删除，无法恢复。</>;
      confirmText = '清空回收站';
      confirmDanger = true;
    } else {
      confirmTitle = '删除文件夹？';
      confirmMessage = (
        <>
          删除文件夹「{confirmState.name}」？
          {confirmState.subfolderCount > 0
            ? `其下 ${confirmState.subfolderCount} 个子文件夹会一并删除；`
            : ''}
          {confirmState.noteCount > 0
            ? `其中 ${confirmState.noteCount} 篇笔记会移到「未分类」，不会被删除。`
            : '该文件夹中没有笔记。'}
        </>
      );
      confirmText = '删除文件夹';
      confirmDanger = true;
    }
  }

  const handleConfirm = () => {
    const c = confirmState;
    if (!c) return;
    if (c.type === 'trash') trashNote(c.noteId);
    else if (c.type === 'purge') purgeNote(c.noteId);
    else if (c.type === 'emptyTrash') emptyTrash();
    else deleteFolder(c.folderId);
  };

  /* ---------------- 事件监听（使用 ref 调用最新处理函数） ---------------- */

  const newNoteHandlerRef = useRef<() => void>(() => {});
  const focusSearchHandlerRef = useRef<() => void>(() => {});
  const saveNowHandlerRef = useRef<() => void>(() => {});
  newNoteHandlerRef.current = createNote;
  focusSearchHandlerRef.current = focusSearch;
  saveNowHandlerRef.current = saveNow;

  /* 初始选中同步到 store.selectedNoteId（清理失效的 selectedNoteId） */
  useEffect(() => {
    const cur = useApp.getState().selectedNoteId;
    if (cur !== activeIdRef.current) setSelectedNoteId(activeIdRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* 首页最近笔记 → selectedNoteId 变化时选中对应笔记 */
  useEffect(() => {
    if (!selectedNoteId || selectedNoteId === activeIdRef.current) return;
    const st = useApp.getState();
    const note = st.data.notes.find((n) => n.id === selectedNoteId && !n.deletedAt);
    if (!note) return;
    flushDraft();
    clearPendingTimer();
    const next = makeDraft(note);
    draftRef.current = next;
    dirtyRef.current = false;
    setDirty(false);
    setDraft(next);
    activeIdRef.current = note.id;
    setActiveId(note.id);
    trashModeRef.current = false;
    setTrashMode(false);
    trashActiveIdRef.current = null;
    setTrashActiveId(null);
    queryRef.current = '';
    setSearchQuery('');
    filterRef.current = 'all';
    setFilter('all');
    setFocusTitleFor(null);
    // 仅响应外部对 selectedNoteId 的修改
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNoteId]);

  /* store 数据变化时同步草稿（未保存时保留本地草稿，避免串写/覆盖输入） */
  useLayoutEffect(() => {
    if (!activeAlive) return;
    const cur = draftRef.current;
    if (cur && cur.noteId === activeAlive.id) {
      if (dirtyRef.current) return;
      if (cur.title === activeAlive.title && cur.content === activeAlive.content) return;
      const next = makeDraft(activeAlive);
      draftRef.current = next;
      setDraft(next);
      return;
    }
    if (dirtyRef.current) flushDraft();
    const next = makeDraft(activeAlive);
    draftRef.current = next;
    dirtyRef.current = false;
    setDirty(false);
    setDraft(next);
  }, [activeAlive?.id, activeAlive?.title, activeAlive?.content, flushDraft]);

  /* 活跃笔记被外部删除/数据重载后，自动选中当前列表里的第一篇 */
  useEffect(() => {
    if (trashMode) return;
    if (activeAlive) return;
    const st = useApp.getState();
    const list = filterNotes(st.data.notes, st.data.folders, filter, searchQuery);
    const firstId = list[0]?.id ?? null;
    if (firstId !== activeIdRef.current) activateNote(firstId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAlive, trashMode, filter, searchQuery, notes, folders]);

  /* 回收站选中项失效时自动修正 */
  useEffect(() => {
    if (!trashMode) return;
    if (trashActive) return;
    const firstId = trashedNotes[0]?.id ?? null;
    if (firstId !== trashActiveId) {
      trashActiveIdRef.current = firstId;
      setTrashActiveId(firstId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trashMode, trashActive, trashedNotes, trashActiveId]);

  /* 当前文件夹被外部删除时回到全部笔记 */
  useEffect(() => {
    if (filter === 'all' || filter === 'uncategorized') return;
    if (folders.some((f) => f.id === filter)) return;
    filterRef.current = 'all';
    setFilter('all');
  }, [filter, folders]);

  /* 卸载 / 关闭窗口前 flush 草稿，避免最后 300ms 的输入丢失 */
  useEffect(() => {
    mountedRef.current = true;
    const onBeforeUnload = () => {
      flushDraft();
      flushPendingSave();
    };
    const onBlur = () => {
      if (dirtyRef.current) flushDraft();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && dirtyRef.current) flushDraft();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('blur', onBlur);
    window.addEventListener('zstudy:flush-note', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('zstudy:flush-note', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      mountedRef.current = false;
      flushDraft();
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (flushTimerRef.current != null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
    };
  }, [flushDraft]);

  /* 跨模块事件：新建笔记 / 聚焦搜索 */
  useEffect(() => {
    const onNew = () => newNoteHandlerRef.current();
    const onFocusSearch = () => focusSearchHandlerRef.current();
    window.addEventListener('qj:new-note', onNew);
    window.addEventListener('qj:focus-search', onFocusSearch);
    return () => {
      window.removeEventListener('qj:new-note', onNew);
      window.removeEventListener('qj:focus-search', onFocusSearch);
    };
  }, []);

  /* Ctrl+S 立即落盘（输入框内也生效） */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (document.querySelector('.modal-backdrop')) return;
        saveNowHandlerRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* 根容器拦截文件拖放，避免 Electron 直接打开文件；编辑器内部自行处理图片插入 */
  const handleRootDragOver = (e: ReactDragEvent<HTMLDivElement>) => {
    if (Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault();
  };
  const handleRootDrop = (e: ReactDragEvent<HTMLDivElement>) => {
    if (e.dataTransfer?.files?.length) {
      e.preventDefault();
      if (!trashModeRef.current) toast('把图片拖到编辑区即可插入当前笔记', 'info');
    }
  };

  /* ---------------- 无选中笔记时的编辑器空状态 ---------------- */

  let emptyIcon: ReactNode = <NotebookPen size={22} />;
  let emptyTitle = '开始写下第一篇笔记';
  let emptyDesc: ReactNode = (
    <>
      支持 Markdown、LaTeX 公式、<b>==高亮==</b> 与 <b>[红]多色文字[/红]</b>；内容会自动保存，
      随时回来继续。
    </>
  );
  let emptyAction: ReactNode = (
    <button type="button" className="btn primary" onClick={createNote}>
      <Plus size={15} /> 新建笔记
    </button>
  );
  if (searching && visibleNotes.length === 0) {
    emptyIcon = <SearchX size={22} />;
    emptyTitle = '没有可预览的笔记';
    emptyDesc = (
      <>
        没有找到包含「{searchQuery.trim()}」的笔记，试试其他关键词或清空搜索。
      </>
    );
    emptyAction = (
      <button type="button" className="btn" onClick={clearSearch}>
        <X size={14} /> 清空搜索
      </button>
    );
  } else if (counts.all > 0) {
    emptyIcon = <FileText size={22} />;
    emptyTitle =
      filter === 'all'
        ? '选择一篇笔记开始阅读'
        : filter === 'uncategorized'
          ? '未分类里还没有笔记'
          : `「${filterLabel}」里还没有笔记`;
    emptyDesc =
      filter === 'all'
        ? '在左侧列表中点击一篇笔记，或新建一篇开始书写。'
        : '在这个文件夹里新建一篇，或在左侧切换到其他文件夹。';
  }

  return (
    <div className="qj-notes" onDragOver={handleRootDragOver} onDrop={handleRootDrop}>
      <FolderTree
        folders={folders}
        counts={counts}
        filter={filter}
        trashMode={trashMode}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapsed}
        onSelectFilter={selectFilter}
        onSelectTrash={enterTrash}
        onCreateFolder={openCreateFolder}
        onRenameFolder={openRenameFolder}
        onDeleteFolder={requestDeleteFolder}
      />

      <NoteList
        notes={trashMode ? trashedNotes : visibleNotes}
        folders={folders}
        filter={filter}
        filterLabel={filterLabel}
        searchQuery={searchQuery}
        searchInputRef={searchInputRef}
        activeId={trashMode ? trashActiveId : activeId}
        allCount={counts.all}
        trashMode={trashMode}
        trashCount={counts.trash}
        newNoteTitle={newNoteTitle}
        onSearchChange={handleSearchChange}
        onSelectNote={trashMode ? selectTrashNote : selectNote}
        onNewNote={createNote}
        onTogglePin={togglePin}
        onRequestTrash={requestTrash}
        onEnterTrash={enterTrash}
        onExitTrash={exitTrash}
        onRestoreNote={restoreNote}
        onRequestPurge={requestPurge}
        onRequestEmptyTrash={requestEmptyTrash}
      />

      {trashMode ? (
        <TrashPanel
          note={trashActive}
          folderName={trashActive ? folderNameOf(folders, trashActive.folderId) : ''}
          trashCount={trashedNotes.length}
          onRestore={restoreNote}
          onRequestPurge={requestPurge}
          onBack={exitTrash}
        />
      ) : activeAlive && editorDraft ? (
        <NoteEditor
          key={activeAlive.id}
          note={activeAlive}
          draft={editorDraft}
          mode={editorMode}
          fontSize={editorFontSize}
          lineHeight={editorLineHeight}
          folders={folders}
          folderName={folderNameOf(folders, activeAlive.folderId)}
          allTags={allTags}
          dirty={dirty}
          flushing={flushing}
          saveState={saveState}
          autoFocusTitle={focusTitleFor === activeAlive.id}
          onAutoFocusDone={() => setFocusTitleFor(null)}
          onTitleChange={handleTitleChange}
          onContentChange={handleContentChange}
          onFlush={flushDraft}
          onModeChange={changeMode}
          onTogglePin={() => togglePin(activeAlive.id)}
          onDelete={() => requestTrash(activeAlive.id)}
          onMove={(folderId) => moveNote(activeAlive.id, folderId)}
          onTagsChange={(tags) => setNoteTags(activeAlive.id, tags)}
          onToast={toast}
        />
      ) : (
        <section className="qj-pane qj-editor-pane qj-editor-empty-pane" aria-label="笔记">
          <div className="qj-editor-empty">
            <EmptyState
              icon={emptyIcon}
              title={emptyTitle}
              desc={emptyDesc}
              action={emptyAction}
            />
            <div className="qj-empty-tips">
              <span>
                <span className="kbd">Ctrl</span> + <span className="kbd">K</span> 搜索全部笔记
              </span>
              <span className="qj-tip-dot">·</span>
              <span>
                <span className="kbd">Ctrl</span> + <span className="kbd">S</span> 立即保存
              </span>
              <span className="qj-tip-dot">·</span>
              <span>
                <span className="kbd">Ctrl</span> + <span className="kbd">B</span> /{' '}
                <span className="kbd">I</span> 加粗 / 斜体
              </span>
            </div>
          </div>
        </section>
      )}

      <FolderDialog
        open={!!folderDialog}
        mode={folderDialog?.mode ?? 'create'}
        initialName={folderDialog?.initialName ?? ''}
        parentName={
          folderDialog && folderDialog.mode === 'create' ? folderDialog.parentName : null
        }
        onClose={() => setFolderDialog(null)}
        onSubmit={submitFolderDialog}
      />

      <ConfirmDialog
        open={!!confirmState}
        title={confirmTitle}
        message={confirmMessage}
        confirmText={confirmText}
        danger={confirmDanger}
        onConfirm={handleConfirm}
        onClose={() => setConfirmState(null)}
      />
    </div>
  );
}
