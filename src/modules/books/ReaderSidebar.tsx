import {Toc4,tree4} from '../../Toc4'
import {cardDraft} from '../../study'
/* 电子书模块 · 阅读器侧栏：目录 / 书签 / 高亮 */

import { useMemo, useState } from 'react';
import {
  Bookmark, BookmarkPlus, ChevronDown, ChevronRight, Highlighter, ListTree, Trash2, X,
} from 'lucide-react';
import type { Book } from '../../types';
import { fmtDateTime } from '../../lib/logic';
import { classNames } from '../../components/ui';
import {
  locationCaption, type OutlineNode, type SidebarTab,
} from './types';
import { sortBookmarksFor } from './utils';

const TAB_META: Array<{ key: SidebarTab; label: string; icon: typeof ListTree }> = [
  { key: 'toc', label: '目录', icon: ListTree },
  { key: 'bookmarks', label: '书签', icon: Bookmark },
  { key: 'highlights', label: '高亮', icon: Highlighter },
];

function tocEmptyText(book: Book): { title: string; desc: string } {
  if (book.format === 'pdf') return { title: '这份 PDF 没有内置目录', desc: '可以点击工具栏的「书签」记录阅读位置，或用高亮摘录重点。' };
  if (book.format === 'epub') return { title: '这本书没有可用目录', desc: '可以使用上一章 / 下一章翻阅，并用书签记录位置。' };
  if (book.format === 'txt') return { title: 'TXT 文本暂无目录', desc: '纯文本没有章节结构，可以用书签和摘录记录阅读位置。' };
  return { title: '没有识别到标题', desc: '在 Markdown 中使用 # 一、## 1.1 这样的标题后，这里会自动生成目录。' };
}

function OutlineTree({
  nodes,
  depth,
  onJump,
  collapsed,
  onToggle,
}: {
  nodes: OutlineNode[];
  depth: number;
  onJump: (location: string) => void;
  collapsed: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="qj-outline-tree">
      {nodes.map((node) => {
        const hasChildren = !!node.children && node.children.length > 0;
        const isCollapsed = !!collapsed[node.id];
        const clickable = !!node.location;
        return (
          <div key={node.id} className="qj-outline-node">
            <div className="qj-outline-row" style={{ paddingLeft: depth * 14 }}>
              {hasChildren ? (
                <button
                  type="button"
                  className="qj-outline-caret"
                  onClick={() => onToggle(node.id)}
                  aria-label={isCollapsed ? '展开' : '收起'}
                  title={isCollapsed ? '展开' : '收起'}
                >
                  {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                </button>
              ) : (
                <span className="qj-outline-dot" aria-hidden />
              )}
              <button
                type="button"
                className="qj-outline-label"
                onClick={() => clickable && onJump(node.location)}
                disabled={!clickable}
                title={node.label}
              >
                {node.label || '未命名章节'}
              </button>
            </div>
            {hasChildren && !isCollapsed && (
              <OutlineTree
                nodes={node.children!}
                depth={depth + 1}
                onJump={onJump}
                collapsed={collapsed}
                onToggle={onToggle}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export interface ReaderSidebarProps {
  book: Book;
  tab: SidebarTab;
  onTab: (t: SidebarTab) => void;
  onClose: () => void;
  outline: OutlineNode[];
  outlineLoaded: boolean;
  onJump: (location: string, highlightId?: string) => void;
  onDeleteBookmark: (id: string) => void;
  onDeleteHighlight: (id: string) => void;
  onAddBookmark: () => void;
}

export function ReaderSidebar({
  book,
  tab,
  onTab,
  onClose,
  outline:original,
  outlineLoaded,
  onJump,
  onDeleteBookmark,
  onDeleteHighlight,
  onAddBookmark,
}: ReaderSidebarProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const bookmarks = useMemo(() => sortBookmarksFor(book, book.bookmarks), [book]);
  const highlights = useMemo(() => [...book.highlights].sort((a, b) => b.createdAt - a.createdAt), [book.highlights]);
  const outline=tree4(book,original)
  const counts: Record<SidebarTab, number> = {
    toc: outline.length,
    bookmarks: bookmarks.length,
    highlights: highlights.length,
  };
  const emptyToc = tocEmptyText(book);

  return (
    <aside className="qj-side" aria-label="阅读导航">
      <div className="qj-side-head">
        <div className="qj-side-tabs" role="tablist" aria-label="阅读导航">
          {TAB_META.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={classNames('qj-side-tab', tab === t.key && 'active')}
                onClick={() => onTab(t.key)}
                title={t.label}
              >
                <Icon size={14} />
                <span>{t.label}</span>
                {counts[t.key] > 0 && <span className="qj-side-tab-count">{counts[t.key]}</span>}
              </button>
            );
          })}
        </div>
        <button type="button" className="icon-btn sm qj-side-close" onClick={onClose} title="收起侧栏" aria-label="收起侧栏">
          <X size={15} />
        </button>
      </div>

      <div className="qj-side-body">
        {tab === 'toc' && (
          <div className="qj-side-panel" role="tabpanel">
            <Toc4 book={book} go={onJump}/>
            {!outlineLoaded && !book.useToc4 ? (
              <div className="qj-side-empty">
                <div className="qj-side-empty-title">正在读取目录…</div>
              </div>
            ) : outline.length === 0 ? (
              <div className="qj-side-empty">
                <div className="qj-side-empty-icon"><ListTree size={20} /></div>
                <div className="qj-side-empty-title">{emptyToc.title}</div>
                <div className="qj-side-empty-desc">{emptyToc.desc}</div>
              </div>
            ) : (
              <OutlineTree
                nodes={outline}
                depth={0}
                onJump={(loc) => onJump(loc)}
                collapsed={collapsed}
                onToggle={(id) => setCollapsed((c) => ({ ...c, [id]: !c[id] }))}
              />
            )}
          </div>
        )}

        {tab === 'bookmarks' && (
          <div className="qj-side-panel" role="tabpanel">
            {bookmarks.length === 0 ? (
              <div className="qj-side-empty">
                <div className="qj-side-empty-icon"><Bookmark size={20} /></div>
                <div className="qj-side-empty-title">还没有书签</div>
                <div className="qj-side-empty-desc">读到有意思的地方时，点一下工具栏的「书签」，就能把当前位置记下来。</div>
                <button type="button" className="btn sm primary" onClick={onAddBookmark}>
                  <BookmarkPlus size={14} /> 添加当前位置书签
                </button>
              </div>
            ) : (
              <div className="qj-side-list">
                {bookmarks.map((bm) => (
                  <div key={bm.id} className="qj-side-item qj-bm-item">
                    <button type="button" className="qj-side-item-main" onClick={() => onJump(bm.location)} title={`跳转到：${bm.label}`}>
                      <span className="qj-bm-pin"><Bookmark size={13} /></span>
                      <span className="qj-side-item-text">
                        <span className="qj-side-item-title">{bm.label || locationCaption(book, bm.location)}</span>
                        <span className="qj-side-item-meta">{fmtDateTime(bm.createdAt)}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn sm danger qj-side-del"
                      onClick={() => onDeleteBookmark(bm.id)}
                      title="删除书签"
                      aria-label="删除书签"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'highlights' && (
          <div className="qj-side-panel" role="tabpanel">
            {highlights.length === 0 ? (
              <div className="qj-side-empty">
                <div className="qj-side-empty-icon"><Highlighter size={20} /></div>
                <div className="qj-side-empty-title">还没有高亮摘录</div>
                <div className="qj-side-empty-desc">
                  {book.format === 'pdf' || book.format === 'epub'
                    ? '在正文中拖选文字，松开后在浮动条里选择颜色，就能高亮并自动摘录到这里。'
                    : '选中正文里的文字，在弹出的浮动条里选择颜色，就能把这段摘录保存到这里。'}
                </div>
              </div>
            ) : (
              <div className="qj-side-list">
                {highlights.map((h) => (
                  <div key={h.id} className="qj-side-item qj-hl-item"><button className="btn sm" onClick={()=>cardDraft({label:book.title+" · "+locationCaption(book,h.location),book:book.id,location:h.location,text:h.text},h.note||"回忆这段摘录")}>制卡</button>
                    <button
                      type="button"
                      className="qj-side-item-main qj-hl-main"
                      onClick={() => onJump(h.location, h.id)}
                      title="跳转到高亮位置"
                    >
                      <span className="qj-hl-bar" style={{ background: h.color }} aria-hidden />
                      <span className="qj-side-item-text">
                        <span className="qj-hl-quote">{h.text || '（空摘录）'}</span>
                        {h.note && <span className="qj-hl-note">{h.note}</span>}
                        <span className="qj-side-item-meta">
                          {locationCaption(book, h.location)} · {fmtDateTime(h.createdAt)}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn sm danger qj-side-del"
                      onClick={() => onDeleteHighlight(h.id)}
                      title="删除高亮"
                      aria-label="删除高亮"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
