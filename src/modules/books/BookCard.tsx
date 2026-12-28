/* 电子书模块 · 封面与书库卡片（含操作菜单：打开 / 编辑信息 / 删除） */

import { useEffect, useRef, useState } from 'react';
import { BookOpen, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import type { Book } from '../../types';
import { fmtRelative } from '../../lib/logic';
import { classNames } from '../../components/ui';
import { FORMAT_META } from './types';
import { clamp01, coverTitle, titleInitial } from './utils';

export function BookCover({
  book,
  showBadge = true,
  showPercent = true,
  className,
}: {
  book: Book;
  showBadge?: boolean;
  showPercent?: boolean;
  className?: string;
}) {
  const fmt = FORMAT_META[book.format];
  const pct = Math.round(clamp01(book.progress?.percent || 0) * 100);
  return (
    <div className={classNames('qj-cover', className)} data-format={book.format}>
      {book.coverUrl ? (
        <img className="qj-cover-img" src={book.coverUrl} alt="" loading="lazy" draggable={false} />
      ) : (
        <div className="qj-cover-ph">
          <div className="qj-ph-top">
            <span className="qj-ph-brand">Z-study 藏书</span>
          </div>
          <div className="qj-ph-title serif">{coverTitle(book.title)}</div>
          <div className="qj-ph-foot">{book.author || 'Z-STUDY · LIBRARY'}</div>
          <span className="qj-ph-watermark" aria-hidden>
            {titleInitial(book.title)}
          </span>
        </div>
      )}
      {book.coverUrl && <span className="qj-cover-veil" aria-hidden />}
      {showBadge && <span className={`qj-fmt-badge qj-fmt-${book.format}`}>{fmt.label}</span>}
      {showPercent && pct > 0 && <span className="qj-cover-pct">已读 {pct}%</span>}
    </div>
  );
}

export interface BookCardProps {
  book: Book;
  now: number;
  onOpen: (id: string) => void;
  onEdit: (book: Book) => void;
  onDelete: (book: Book) => void;
}

export function BookCard({ book, now, onOpen, onEdit, onDelete }: BookCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (t && menuRef.current?.contains(t)) return;
      if (t && moreRef.current?.contains(t)) return;
      setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const pct = Math.round(clamp01(book.progress?.percent || 0) * 100);
  const fmt = FORMAT_META[book.format];
  const close = () => setMenuOpen(false);

  return (
    <article className={classNames('qj-card', menuOpen && 'menu-open')} data-format={book.format}>
      <div className="qj-cover-wrap">
        <button
          type="button"
          className="qj-cover-btn"
          onClick={() => onOpen(book.id)}
          title={`打开《${book.title}》`}
          aria-label={`打开 ${book.title}`}
        >
          <BookCover book={book} />
        </button>
        <button
          ref={moreRef}
          type="button"
          className={classNames('qj-card-more', menuOpen && 'active')}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
          }}
          title="更多操作"
          aria-label="更多操作"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <MoreHorizontal size={17} />
        </button>
        {menuOpen && (
          <div className="qj-card-menu" role="menu" ref={menuRef} aria-label={`${book.title} 的操作`}>
            <button type="button" role="menuitem" className="qj-menu-item" onClick={() => { close(); onOpen(book.id); }}>
              <BookOpen size={15} /> 打开阅读
            </button>
            <button type="button" role="menuitem" className="qj-menu-item" onClick={() => { close(); onEdit(book); }}>
              <Pencil size={14} /> 编辑书名 / 作者
            </button>
            <div className="qj-menu-sep" />
            <button type="button" role="menuitem" className="qj-menu-item danger" onClick={() => { close(); onDelete(book); }}>
              <Trash2 size={14} /> 删除书籍
            </button>
          </div>
        )}
      </div>

      <div className="qj-card-info">
        <button type="button" className="qj-card-title" onClick={() => onOpen(book.id)} title={book.title}>
          {book.title || '未命名书籍'}
        </button>
        <div className="qj-card-author" title={book.author || '未知作者'}>
          {book.author || '未知作者'}
        </div>
        <div className="qj-card-bar" title={`阅读进度 ${pct}%`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="qj-card-meta">
          <span className="qj-card-pct">{pct > 0 ? `已读 ${pct}%` : '尚未阅读'}</span>
          <span className="qj-card-time">
            {book.lastReadAt ? `${fmtRelative(book.lastReadAt, now)}读过` : `导入于 ${fmtRelative(book.addedAt, now)}`}
          </span>
        </div>
        <div className="qj-card-foot">
          <span className={`qj-fmt-dot qj-fmt-${book.format}`} aria-hidden />
          <span className="qj-card-format" title={book.pdfProfile51?'基于 '+book.pdfProfile51.samples+' 页抽样 · 共 '+book.pdfProfile51.pages+' 页':undefined}>{fmt.long}{book.pdfProfile51?' · '+book.pdfProfile51.kind:''}</span>
          {book.highlights.length > 0 && (
            <>
              <span className="qj-card-sep">·</span>
              <span>{book.highlights.length} 条高亮</span>
            </>
          )}
          {book.bookmarks.length > 0 && (
            <>
              <span className="qj-card-sep">·</span>
              <span>{book.bookmarks.length} 个书签</span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export default BookCard;
