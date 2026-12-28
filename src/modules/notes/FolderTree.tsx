import { useMemo, type CSSProperties, type ReactNode } from 'react';
import {
  ChevronRight,
  Files,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderTree as FolderTreeIcon,
  Inbox,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Folder as FolderType } from '../../types';
import { classNames } from '../../components/ui';
import {
  buildFolderTree,
  type FolderCounts,
  type FolderTreeNode,
  type NoteFilter,
} from './noteUtils';

export interface FolderTreeProps {
  folders: FolderType[];
  counts: FolderCounts;
  filter: NoteFilter;
  trashMode: boolean;
  collapsed: Set<string>;
  onToggleCollapse: (id: string) => void;
  onSelectFilter: (filter: NoteFilter) => void;
  onSelectTrash: () => void;
  onCreateFolder: (parentId: string | null) => void;
  onRenameFolder: (folder: FolderType) => void;
  onDeleteFolder: (folder: FolderType) => void;
}

export default function FolderTree({
  folders,
  counts,
  filter,
  trashMode,
  collapsed,
  onToggleCollapse,
  onSelectFilter,
  onSelectTrash,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
}: FolderTreeProps) {
  const tree = useMemo(() => buildFolderTree(folders), [folders]);

  const renderNode = (node: FolderTreeNode, depth: number): ReactNode => {
    const f = node.folder;
    const hasChildren = node.children.length > 0;
    const expanded = !collapsed.has(f.id);
    const active = !trashMode && filter === f.id;
    const style: CSSProperties = { paddingLeft: 4 + depth * 14 };
    return (
      <div key={f.id}>
        <div className={classNames('qj-tree-row', active && 'active')} style={style}>
          {hasChildren ? (
            <button
              type="button"
              className="qj-tree-caret"
              title={expanded ? '折叠' : '展开'}
              aria-label={expanded ? `折叠 ${f.name}` : `展开 ${f.name}`}
              aria-expanded={expanded}
              onClick={() => onToggleCollapse(f.id)}
            >
              <ChevronRight size={13} className={classNames('qj-caret', expanded && 'open')} />
            </button>
          ) : (
            <span className="qj-tree-caret qj-tree-caret-empty" aria-hidden />
          )}
          <button
            type="button"
            className="qj-tree-label"
            title={f.name}
            aria-current={active ? 'true' : undefined}
            onClick={() => onSelectFilter(f.id)}
          >
            {expanded && hasChildren ? <FolderOpen size={15} /> : <Folder size={15} />}
            <span className="qj-tree-name ellipsis">{f.name}</span>
          </button>
          <span className="qj-tree-count" title={`${counts.byFolder[f.id] ?? 0} 篇笔记（含子文件夹）`}>
            {counts.byFolder[f.id] ?? 0}
          </span>
          <span className="qj-tree-actions">
            <button
              type="button"
              className="qj-tree-act"
              title="新建子文件夹"
              aria-label={`在「${f.name}」下新建子文件夹`}
              onClick={() => onCreateFolder(f.id)}
            >
              <FolderPlus size={13} />
            </button>
            <button
              type="button"
              className="qj-tree-act"
              title="重命名"
              aria-label={`重命名「${f.name}」`}
              onClick={() => onRenameFolder(f)}
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              className="qj-tree-act danger"
              title="删除文件夹"
              aria-label={`删除「${f.name}」`}
              onClick={() => onDeleteFolder(f)}
            >
              <Trash2 size={13} />
            </button>
          </span>
        </div>
        {hasChildren && expanded && (
          <div className="qj-tree-children">{node.children.map((c) => renderNode(c, depth + 1))}</div>
        )}
      </div>
    );
  };

  return (
    <aside className="qj-pane qj-tree-pane" aria-label="笔记文件夹">
      <div className="qj-pane-head">
        <div className="qj-pane-title">
          <FolderTreeIcon size={15} /> 文件夹
        </div>
        <button
          type="button"
          className="icon-btn sm"
          title="新建文件夹"
          aria-label="新建文件夹"
          onClick={() => onCreateFolder(null)}
        >
          <FolderPlus size={15} />
        </button>
      </div>

      <div className="qj-tree-scroll">
        <div className="qj-tree-section">
          <div className={classNames('qj-tree-row', !trashMode && filter === 'all' && 'active')}>
            <span className="qj-tree-caret qj-tree-caret-empty" aria-hidden />
            <button
              type="button"
              className="qj-tree-label"
              title="全部笔记"
              aria-current={!trashMode && filter === 'all' ? 'true' : undefined}
              onClick={() => onSelectFilter('all')}
            >
              <Files size={15} />
              <span className="qj-tree-name ellipsis">全部笔记</span>
            </button>
            <span className="qj-tree-count" title={`${counts.all} 篇未删除笔记`}>
              {counts.all}
            </span>
          </div>
          <div className={classNames('qj-tree-row', !trashMode && filter === 'uncategorized' && 'active')}>
            <span className="qj-tree-caret qj-tree-caret-empty" aria-hidden />
            <button
              type="button"
              className="qj-tree-label"
              title="未分类（未放入任何文件夹的笔记）"
              aria-current={!trashMode && filter === 'uncategorized' ? 'true' : undefined}
              onClick={() => onSelectFilter('uncategorized')}
            >
              <Inbox size={15} />
              <span className="qj-tree-name ellipsis">未分类</span>
            </button>
            <span className="qj-tree-count" title={`${counts.uncategorized} 篇未分类笔记`}>
              {counts.uncategorized}
            </span>
          </div>
        </div>

        <div className="qj-tree-heading">
          <span>我的文件夹</span>
          <span className="qj-tree-heading-line" />
        </div>

        {tree.length === 0 ? (
          <div className="qj-tree-empty">
            <Folder size={19} />
            <div>还没有文件夹</div>
            <button type="button" className="btn sm" onClick={() => onCreateFolder(null)}>
              <Plus size={12} /> 新建文件夹
            </button>
          </div>
        ) : (
          <div className="qj-tree-nodes" role="tree" aria-label="文件夹树">
            {tree.map((n) => renderNode(n, 0))}
          </div>
        )}
      </div>

      <div className="qj-tree-foot">
        <button
          type="button"
          className={classNames('qj-trash-btn', trashMode && 'active')}
          title="回收站"
          aria-current={trashMode ? 'true' : undefined}
          onClick={onSelectTrash}
        >
          <Trash2 size={15} />
          <span>回收站</span>
          <span className="qj-tree-count">{counts.trash}</span>
        </button>
      </div>
    </aside>
  );
}
