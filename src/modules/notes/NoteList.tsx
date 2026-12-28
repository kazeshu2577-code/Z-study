import {useWindowedNotes} from './useWindowedNotes';
import { useMemo, type RefObject } from 'react';
import {
  ArrowLeft,
  Clock,
  FileText,
  Files,
  Folder,
  Inbox,
  NotebookPen,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  Trash2,
  X,
} from 'lucide-react';
import type { Folder as FolderType, Note } from '../../types';
import { EmptyState, classNames } from '../../components/ui';
import { useNow } from '../../lib/hooks';
import { fmtRelative } from '../../lib/logic';
import {
  highlightParts,
  makeExcerpt,
  type NoteFilter,
} from './noteUtils';

export interface NoteListProps {
  notes: Note[];
  folders: FolderType[];
  filter: NoteFilter;
  filterLabel: string;
  searchQuery: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  activeId: string | null;
  allCount: number;
  trashMode: boolean;
  trashCount: number;
  newNoteTitle: string;
  onSearchChange: (q: string) => void;
  onSelectNote: (id: string) => void;
  onNewNote: () => void;
  onTogglePin: (id: string) => void;
  onRequestTrash: (id: string) => void;
  onEnterTrash: () => void;
  onExitTrash: () => void;
  onRestoreNote: (id: string) => void;
  onRequestPurge: (id: string) => void;
  onRequestEmptyTrash: () => void;
}

function Highlighted({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  return (
    <>
      {highlightParts(text, query).map((p, i) =>
        p.hit ? (
          <mark key={i} className="qj-hit">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

export default function NoteList({
  notes,
  folders,
  filter,
  filterLabel,
  searchQuery,
  searchInputRef,
  activeId,
  allCount,
  trashMode,
  trashCount,
  newNoteTitle,
  onSearchChange,
  onSelectNote,
  onNewNote,
  onTogglePin,
  onRequestTrash,
  onEnterTrash,
  onExitTrash,
  onRestoreNote,
  onRequestPurge,
  onRequestEmptyTrash,
}: NoteListProps) {
  const now = useNow(30000);
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const q = searchQuery.trim();
  const searching = q !== '';
  const windowed=useWindowedNotes(notes,activeId,trashMode,q);

  const folderNameOf = (note: Note): string => {
    if (note.folderId && folderMap.has(note.folderId)) return folderMap.get(note.folderId)!.name;
    return '未分类';
  };

  const clearSearch = () => {
    onSearchChange('');
    searchInputRef.current?.focus();
  };

  const headingLabel = trashMode ? '回收站' : searching ? `搜索「${q}」` : filterLabel;
  const headingTitle = trashMode
    ? '回收站'
    : searching
      ? '在全部未删除笔记中搜索（忽略文件夹筛选）'
      : filter === 'all'
        ? '全部笔记'
        : filter === 'uncategorized'
          ? '未分类笔记'
          : filterLabel;

  const headingIcon = trashMode ? (
    <Trash2 size={15} />
  ) : searching ? (
    <Search size={15} />
  ) : filter === 'all' ? (
    <Files size={15} />
  ) : filter === 'uncategorized' ? (
    <Inbox size={15} />
  ) : (
    <Folder size={15} />
  );

  const showFolderOnItems = !trashMode && (filter === 'all' || searching);

  const renderEmpty = () => {
    if (trashMode) {
      return (
        <EmptyState
          icon={<Trash2 size={22} />}
          title="回收站是空的"
          desc="删除的笔记会先来到回收站，可随时恢复或彻底删除。"
          action={
            <button type="button" className="btn sm" onClick={onExitTrash}>
              <ArrowLeft size={13} /> 返回笔记
            </button>
          }
        />
      );
    }
    if (searching) {
      return (
        <EmptyState
          icon={<SearchX size={22} />}
          title="没有找到匹配的笔记"
          desc={`没有标题或正文包含「${q}」的未删除笔记，换个关键词试试。`}
          action={
            <button type="button" className="btn sm" onClick={clearSearch}>
              <X size={13} /> 清空搜索
            </button>
          }
        />
      );
    }
    if (allCount === 0) {
      return (
        <EmptyState
          icon={<NotebookPen size={22} />}
          title="还没有笔记"
          desc="写下第一篇笔记，把今天的收获留在 Z-study 里。内容会自动保存。"
          action={
            <button type="button" className="btn primary sm" onClick={onNewNote}>
              <Plus size={14} /> 新建笔记
            </button>
          }
        />
      );
    }
    const emptyTitle =
      filter === 'all'
        ? '全部笔记里还没有内容'
        : filter === 'uncategorized'
          ? '未分类里还没有笔记'
          : `「${filterLabel}」里还没有笔记`;
    const emptyDesc =
      filter === 'uncategorized'
        ? '没有归入文件夹的笔记会出现在这里；也可以直接新建一篇。'
        : '在这个文件夹里新建一篇，或在左侧切换到其他文件夹。';
    return (
      <EmptyState
        icon={<FileText size={22} />}
        title={emptyTitle}
        desc={emptyDesc}
        action={
          <button type="button" className="btn primary sm" onClick={onNewNote}>
            <Plus size={14} /> 新建笔记
          </button>
        }
      />
    );
  };

  return (
    <section className="qj-pane qj-list-pane" aria-label={trashMode ? '回收站列表' : '笔记列表'}>
      {trashMode ? (
        <>
          <div className="qj-list-top">
            <button type="button" className="btn sm ghost qj-back-btn" onClick={onExitTrash}>
              <ArrowLeft size={14} /> 返回笔记
            </button>
            <div className="grow" />
            {trashCount > 0 && (
              <button
                type="button"
                className="btn sm danger"
                title="彻底删除回收站中的全部笔记"
                onClick={onRequestEmptyTrash}
              >
                <Trash2 size={13} /> 清空回收站
              </button>
            )}
          </div>
          <div className="qj-list-head">
            <div className="qj-list-heading" title={headingTitle}>
              {headingIcon}
              <span className="qj-list-head-text ellipsis">{headingLabel}</span>
              <span className="qj-count">{notes.length}</span>
            </div>
          </div>
          <div className="qj-trash-hint">
            <Trash2 size={12} />
            <span>回收站中的笔记不会出现在列表与搜索结果中；可恢复，或彻底删除。</span>
          </div>
        </>
      ) : (
        <>
          <div className="qj-list-top">
            <div className="search-box qj-search">
              <Search size={15} />
              <input
                ref={searchInputRef}
                value={searchQuery}
                placeholder="搜索标题与正文…"
                aria-label="搜索笔记"
                title="搜索全部笔记（Ctrl+K 聚焦）"
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && !e.nativeEvent.isComposing && searchQuery) {
                    e.preventDefault();
                    e.stopPropagation();
                    clearSearch();
                  }
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="qj-search-clear"
                  title="清空搜索"
                  aria-label="清空搜索"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={clearSearch}
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <button
              type="button"
              className="btn primary qj-new-btn"
              title={newNoteTitle}
              aria-label={newNoteTitle}
              onClick={onNewNote}
            >
              <Plus size={15} /> 新建
            </button>
          </div>
          <div className="qj-list-head">
            <div className="qj-list-heading" title={headingTitle}>
              {headingIcon}
              <span className="qj-list-head-text ellipsis">{headingLabel}</span>
              <span className="qj-count">{notes.length}</span>
            </div>
            <button
              type="button"
              className="qj-trash-entry"
              title="打开回收站"
              onClick={onEnterTrash}
            >
              <Trash2 size={14} />
              <span>回收站</span>
              {trashCount > 0 && <span className="qj-count-badge">{trashCount}</span>}
            </button>
          </div>
        </>
      )}

      {notes.length === 0 ? (
        <div className="qj-list-empty">{renderEmpty()}</div>
      ) : (
        <div className="qj-list-scroll" role="list" ref={windowed.list} data-virtual={windowed.virtual} onKeyDown={windowed.onKeyDown}>
        {windowed.before>0&&<div aria-hidden style={{flex:'0 0 '+windowed.before+'px'}}/>}
          {trashMode
            ? windowed.visible.map((note,index) => {
                const active = note.id === activeId;
                const titleText = note.title || '未命名笔记';
                const excerpt = makeExcerpt(note.content, '', 96);
                const deletedAt = note.deletedAt || note.updatedAt;
                return (
                  <div
                    key={note.id}
                    className={classNames('qj-note-item qj-trash-item', active && 'active')}
                    role="listitem" aria-posinset={windowed.start+index+1} aria-setsize={notes.length} style={windowed.virtual?{height:windowed.row}:undefined}
                  >
                    <button
                      type="button"
                      className="qj-note-main"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => onSelectNote(note.id)}
                    >
                      <div className="qj-note-title-row">
                        <span className="qj-note-title ellipsis">{titleText}</span>
                      </div>
                      <div className={classNames('qj-note-excerpt', !excerpt && 'qj-excerpt-empty')}>
                        {excerpt || '（空白笔记）'}
                      </div>
                      <div className="qj-note-meta">
                        <span className="qj-meta-time">
                          <Clock size={11} /> 删除于 {fmtRelative(deletedAt, now)}
                        </span>
                        <span className="qj-note-folder">
                          <Folder size={10} /> {folderNameOf(note)}
                        </span>
                      </div>
                    </button>
                    <div className="qj-trash-item-actions">
                      <button
                        type="button"
                        className="btn sm"
                        title={`恢复「${titleText}」`}
                        onClick={() => onRestoreNote(note.id)}
                      >
                        <RotateCcw size={13} /> 恢复
                      </button>
                      <button
                        type="button"
                        className="btn sm danger"
                        title={`彻底删除「${titleText}」`}
                        onClick={() => onRequestPurge(note.id)}
                      >
                        <Trash2 size={13} /> 彻底删除
                      </button>
                    </div>
                  </div>
                );
              })
            : windowed.visible.map((note,index) => {
                const active = note.id === activeId;
                const titleText = note.title || '未命名笔记';
                const excerpt = makeExcerpt(note.content, searching ? q : '', 92);
                const noteTags = (note.tags || []).filter(Boolean);
                return (
                  <div
                    key={note.id}
                    className={classNames('qj-note-item', active && 'active')}
                    role="listitem" aria-posinset={windowed.start+index+1} aria-setsize={notes.length} style={windowed.virtual?{height:windowed.row}:undefined}
                  >
                    <button
                      type="button"
                      className="qj-note-main"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => onSelectNote(note.id)}
                    >
                      <div className="qj-note-title-row">
                        {note.pinned && (
                          <Pin size={12} className="qj-pin-mark" aria-label="已置顶" />
                        )}
                        <span className="qj-note-title ellipsis">
                          {note.title ? (
                            <Highlighted text={note.title} query={searching ? q : ''} />
                          ) : (
                            '未命名笔记'
                          )}
                        </span>
                      </div>
                      <div className={classNames('qj-note-excerpt', !excerpt && 'qj-excerpt-empty')}>
                        {excerpt ? (
                          <Highlighted text={excerpt} query={searching ? q : ''} />
                        ) : (
                          '（空白笔记）'
                        )}
                      </div>
                      <div className="qj-note-meta">
                        <span className="qj-meta-time">
                          <Clock size={11} /> {fmtRelative(note.updatedAt, now)}
                        </span>
                        {showFolderOnItems && (
                          <span className="qj-note-folder">
                            <Folder size={10} /> {folderNameOf(note)}
                          </span>
                        )}
                        {noteTags.slice(0, 2).map((t) => (
                          <span key={t} className="qj-note-tag" title={`标签：${t}`}>
                            #{t}
                          </span>
                        ))}
                        {noteTags.length > 2 && (
                          <span className="qj-note-tag">+{noteTags.length - 2}</span>
                        )}
                      </div>
                    </button>
                    <div className="qj-note-item-actions">
                      <button
                        type="button"
                        className={classNames('qj-item-act', note.pinned && 'active')}
                        title={note.pinned ? '取消置顶' : '置顶'}
                        aria-label={note.pinned ? `取消置顶「${titleText}」` : `置顶「${titleText}」`}
                        aria-pressed={!!note.pinned}
                        onClick={() => onTogglePin(note.id)}
                      >
                        <Pin size={13} />
                      </button>
                      <button
                        type="button"
                        className="qj-item-act danger"
                        title="移到回收站"
                        aria-label={`将「${titleText}」移到回收站`}
                        onClick={() => onRequestTrash(note.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
          {windowed.after>0&&<div aria-hidden style={{flex:'0 0 '+windowed.after+'px'}}/>}
        </div>
      )}

      {!trashMode && (
        <div className="qj-list-foot">
          <Pin size={11} />
          <span>置顶优先 · 按最近更新排序</span>
          {searching && <span className="qj-list-foot-scope">· 搜索范围为全部笔记</span>}
        </div>
      )}
    </section>
  );
}
