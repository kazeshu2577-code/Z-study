/* 电子书模块 · 阅读器顶部工具栏（通用部分：返回、标题、书签、主题、侧栏切换） */

import type { ReactNode } from 'react';
import {
  ArrowLeft, Bookmark, BookmarkPlus, Coffee, Highlighter, ListTree, Moon, Pencil, Sun,
} from 'lucide-react';
import { classNames } from '../../components/ui';
import { FORMAT_META, READER_THEME_LABEL, type ReaderChromeProps, type SidebarTab } from './types';

const TABS: Array<{ key: SidebarTab; label: string; icon: typeof ListTree }> = [
  { key: 'toc', label: '目录', icon: ListTree },
  { key: 'bookmarks', label: '书签', icon: Bookmark },
  { key: 'highlights', label: '高亮', icon: Highlighter },
];

function ThemeIcon({ theme }: { theme: ReaderChromeProps['readerTheme'] }) {
  if (theme === 'dark') return <Moon size={16} />;
  if (theme === 'sepia') return <Coffee size={16} />;
  return <Sun size={16} />;
}

export function ReaderTopBar({
  chrome,
  center,
  right,
}: {
  chrome: ReaderChromeProps;
  center?: ReactNode;
  right?: ReactNode;
}) {
  const { book, onBack, sidebarOpen, sidebarTab, onSidebarTab, onAddBookmark, onEditMeta, readerTheme, onCycleTheme } = chrome;
  const fmt = FORMAT_META[book.format];
  const subParts = [book.author, chrome.chapter].filter(Boolean);

  return (
    <header className="qj-rtop">
      <div className="qj-rtop-left">
        <button type="button" className="icon-btn qj-rtop-back" onClick={onBack} title="返回书库 (Esc)" aria-label="返回书库">
          <ArrowLeft size={18} />
        </button>
        <div className="qj-rtop-titlewrap">
          <div className="qj-rtop-title" title={book.title}>
            {book.title || '未命名书籍'}
          </div>
          <div className="qj-rtop-sub" title={subParts.join(' · ')}>
            <span className={`qj-fmt-badge qj-fmt-${book.format}`}>{fmt.label}</span>
            {subParts.length > 0 && <span className="qj-rtop-subtext">{subParts.join(' · ')}</span>}
          </div>
        </div>
      </div>

      <div className="qj-rtop-center">{center}</div>

      <div className="qj-rtop-right">
        {right}
        <button type="button" className="icon-btn" onClick={onEditMeta} title="编辑书名与作者" aria-label="编辑书名与作者">
          <Pencil size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onCycleTheme}
          title={`阅读底色：${READER_THEME_LABEL[readerTheme]}（点击切换）`}
          aria-label="切换阅读底色"
        >
          <ThemeIcon theme={readerTheme} />
        </button>
        <button type="button" className="qj-rbtn qj-rbtn-accent" onClick={onAddBookmark} title="为当前位置添加书签">
          <BookmarkPlus size={15} />
          <span className="qj-rbtn-label">书签</span>
        </button>
        <span className="qj-rtop-sep" aria-hidden />
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = sidebarOpen && sidebarTab === t.key;
          const count = t.key === 'bookmarks' ? book.bookmarks.length : t.key === 'highlights' ? book.highlights.length : 0;
          return (
            <button
              key={t.key}
              type="button"
              className={classNames('icon-btn qj-rtop-tab', active && 'active')}
              onClick={() => onSidebarTab(t.key)}
              title={`${t.label}${count ? `（${count}）` : ''}`}
              aria-label={t.label}
              aria-pressed={active}
            >
              <Icon size={16} />
              {count > 0 && <span className="qj-rtop-tab-count">{count > 99 ? '99+' : count}</span>}
            </button>
          );
        })}
      </div>
    </header>
  );
}
