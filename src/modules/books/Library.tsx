/* 电子书模块 · 书库视图：继续阅读、搜索/筛选/排序、网格卡片与空状态 */

import { useMemo, useState } from 'react';
import {
  ArrowUpDown, BookOpen, LibraryBig, LoaderCircle, Search, Sparkles, Upload, X,
} from 'lucide-react';
import type { Book, BookFormat } from '../../types';
import { useNow } from '../../lib/hooks';
import { fmtRelative } from '../../lib/logic';
import { classNames, EmptyState } from '../../components/ui';
import { BookCard, BookCover } from './BookCard';
import { FORMAT_META } from './types';
import { clamp01, titleInitial } from './utils';

type FormatFilter = 'all' | BookFormat;
type SortKey = 'recent' | 'added' | 'title';

const FORMAT_FILTERS: Array<{ key: FormatFilter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'pdf', label: 'PDF' },
  { key: 'epub', label: 'EPUB' },
  { key: 'txt', label: 'TXT' },
  { key: 'md', label: 'Markdown' },
];

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'recent', label: '最近阅读' },
  { key: 'added', label: '最近导入' },
  { key: 'title', label: '按书名' },
];

export interface LibraryProps {
  books: Book[];
  importing: boolean;
  onImport: () => void;
  onOpen: (id: string) => void;
  onEdit: (book: Book) => void;
  onDelete: (book: Book) => void;
}

export function Library({ books, importing, onImport, onOpen, onEdit, onDelete }: LibraryProps) {
  const now = useNow(30000);
  const [search, setSearch] = useState('');
  const [format, setFormat] = useState<FormatFilter>('all');
  const [sort, setSort] = useState<SortKey>('recent');

  const counts = useMemo(() => {
    const c: Record<FormatFilter, number> = { all: books.length, pdf: 0, epub: 0, txt: 0, md: 0 };
    for (const b of books) c[b.format] += 1;
    return c;
  }, [books]);

  const stats = useMemo(() => {
    let reading = 0;
    let done = 0;
    for (const b of books) {
      const p = b.progress?.percent || 0;
      if (p >= 0.985) done += 1;
      else if (p > 0.01) reading += 1;
    }
    return { reading, done };
  }, [books]);

  const featured = useMemo(() => {
    const list = books
      .filter((b) => (b.progress?.percent || 0) > 0.01)
      .sort((a, b) => (b.lastReadAt || 0) - (a.lastReadAt || 0));
    return list[0] || null;
  }, [books]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = books.filter((b) => {
      if (format !== 'all' && b.format !== format) return false;
      if (!q) return true;
      return `${b.title || ''} ${b.author || ''} ${b.fileName || ''}`.toLowerCase().includes(q);
    });
    list.sort((a, b) => {
      if (sort === 'title') return (a.title || '').localeCompare(b.title || '', 'zh-Hans-CN');
      if (sort === 'added') return b.addedAt - a.addedAt;
      const ta = a.lastReadAt || 0;
      const tb = b.lastReadAt || 0;
      if (tb !== ta) return tb - ta;
      return b.addedAt - a.addedAt;
    });
    return list;
  }, [books, search, format, sort]);

  const hasFilter = !!search.trim() || format !== 'all';
  const clearFilter = () => {
    setSearch('');
    setFormat('all');
  };

  const featuredPct = Math.round(clamp01(featured?.progress?.percent || 0) * 100);
  const featuredDone = featuredPct >= 98;
  const featuredPage =
    featured?.progress?.page && featured.progress.totalPages
      ? `第 ${featured.progress.page} / ${featured.progress.totalPages} 页`
      : '';

  return (
    <div className="page qj-lib-page">
      <div className="page-head qj-lib-head">
        <div>
          <h2 className="page-title">电子书</h2>
          <div className="page-sub">
            {books.length === 0
              ? '把想读的书收进来，PDF / EPUB / TXT / Markdown 都能安静地读'
              : `共 ${books.length} 本 · 在读 ${stats.reading} 本 · 已读完 ${stats.done} 本`}
          </div>
        </div>
        <div className="page-actions qj-lib-actions">
          <div className="search-box qj-lib-search">
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索书名、作者…"
              aria-label="搜索书籍"
              spellCheck={false}
            />
            {search && (
              <button type="button" className="qj-search-clear" onClick={() => setSearch('')} title="清空搜索" aria-label="清空搜索">
                <X size={13} />
              </button>
            )}
          </div>
          <div className="qj-lib-sort" title="排序方式">
            <ArrowUpDown size={14} />
            <select
              className="select qj-sort-select"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              aria-label="排序方式"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="btn primary qj-import-btn" onClick={onImport} disabled={importing}>
            {importing ? <LoaderCircle size={15} className="qj-spin" /> : <Upload size={15} />}
            {importing ? '正在导入…' : '导入电子书'}
          </button>
        </div>
      </div>

      {featured && (
        <section className="qj-continue rise" aria-label="继续阅读">
          <div className="qj-continue-cover">
            <BookCover book={featured} showBadge={false} showPercent={false} />
          </div>
          <div className="qj-continue-main">
            <div className="qj-continue-eyebrow">
              <BookOpen size={13} /> {featuredDone ? '再次阅读' : '继续阅读'}
            </div>
            <div className="qj-continue-title serif" title={featured.title}>
              {featured.title || '未命名书籍'}
            </div>
            <div className="qj-continue-sub">
              {featured.author && <span>{featured.author}</span>}
              {featuredPage && <span>{featuredPage}</span>}
              <span>{featuredDone ? '已读完' : `已读 ${featuredPct}%`}</span>
              {featured.lastReadAt && <span>上次阅读 {fmtRelative(featured.lastReadAt, now)}</span>}
            </div>
            <div className="qj-continue-bar" aria-hidden>
              <span style={{ width: `${featuredPct}%` }} />
            </div>
          </div>
          <div className="qj-continue-side">
            <button type="button" className="btn primary" onClick={() => onOpen(featured.id)}>
              <BookOpen size={15} /> {featuredDone ? '重新阅读' : '继续阅读'}
            </button>
            <span className="qj-continue-hint">{featuredDone ? '从头再读一遍' : '接着上次停下的位置'}</span>
          </div>
          <span className="qj-continue-art serif" aria-hidden>
            {titleInitial(featured.title)}
          </span>
        </section>
      )}

      {books.length > 0 && (
        <div className="qj-lib-filters">
          <div className="qj-lib-chips" role="tablist" aria-label="按格式筛选">
            {FORMAT_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={format === f.key}
                className={classNames('chip qj-lib-chip', format === f.key && 'active')}
                onClick={() => setFormat(f.key)}
                disabled={f.key !== 'all' && counts[f.key] === 0}
              >
                {f.label}
                <span className="qj-chip-count">{counts[f.key]}</span>
              </button>
            ))}
          </div>
          <div className="qj-lib-count">
            {hasFilter ? `筛选出 ${filtered.length} 本` : `全部 ${books.length} 本`}
          </div>
        </div>
      )}

      {books.length === 0 ? (
        <div className="qj-lib-empty rise">
          <EmptyState
            icon={<LibraryBig size={24} />}
            title="书库还是空的"
            desc={
              <span>
                导入 PDF、EPUB、TXT 或 Markdown 文件，开始安静地读一本书。
                <br />
                电子书只保存在本机数据目录，不会上传到任何地方。
              </span>
            }
            action={
              <button type="button" className="btn primary lg" onClick={onImport} disabled={importing}>
                {importing ? <LoaderCircle size={16} className="qj-spin" /> : <Upload size={16} />}
                {importing ? '正在导入…' : '导入第一本书'}
              </button>
            }
          />
          <div className="qj-lib-formats">
            {(Object.keys(FORMAT_META) as BookFormat[]).map((f) => (
              <div key={f} className="qj-lib-format-card">
                <span className={`qj-fmt-dot qj-fmt-${f}`} aria-hidden />
                <div>
                  <div className="qj-lib-format-name">{FORMAT_META[f].long}</div>
                  <div className="qj-lib-format-hint">{FORMAT_META[f].hint}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="qj-lib-tip">
            <Sparkles size={13} /> 一次导入一本；想导入多本，重复点击「导入电子书」即可。
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={22} />}
          title="没有找到匹配的书籍"
          desc={
            search.trim()
              ? `没有找到与「${search.trim()}」匹配的电子书，换个关键词或清空筛选试试。`
              : '当前格式筛选下还没有书籍，切换到「全部」看看。'
          }
          action={
            <button type="button" className="btn" onClick={clearFilter}>
              <X size={14} /> 清空搜索与筛选
            </button>
          }
        />
      ) : (
        <div className="qj-lib-grid" role="list" aria-label="书库">
          {filtered.map((b) => (
            <div key={b.id} role="listitem">
              <BookCard book={b} now={now} onOpen={onOpen} onEdit={onEdit} onDelete={onDelete} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Library;
