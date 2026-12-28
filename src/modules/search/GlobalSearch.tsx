import { jump } from '../../study';
import type { Source } from '../../types';
/* 全局搜索（v1.1）：笔记全文 + 电子书标题/摘录/书签 + OCR 文字缓存 + 课表/提醒 */

import { useEffect,useMemo,useRef,useState } from 'react';
import { BookOpen,CalendarDays,FileText,Loader2,NotebookPen,ScanText,Search,X } from 'lucide-react';
import { Modal } from '../../components/ui';
import { useApp } from '../../state/store';
import { api,type OcrCacheEntry } from '../../lib/api';
import { plainText } from '../../lib/markdown';
import { courseWeekLabel } from '../../lib/logic';
import { dayLabel,periodRangeText } from '../timetable/timetableUtils';

interface GlobalSearchProps {
  onClose: () => void;
}

function snippet(text: string, q: string, around = 42): string {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  const idx = q ? clean.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (idx < 0) return clean.length > around * 2 ? clean.slice(0, around * 2) + '…' : clean;
  const start = Math.max(0, idx - around);
  const end = Math.min(clean.length, idx + q.length + around);
  return (start > 0 ? '…' : '') + clean.slice(start, end) + (end < clean.length ? '…' : '');
}

function Hi({ text, q }: { text: string; q: string }) {
  if (!q.trim()) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark>{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export default function GlobalSearch({ onClose }: GlobalSearchProps) {
  const [query, setQuery] = useState('');
  const [ocrHits, setOcrHits] = useState<OcrCacheEntry[]>([]);
  const [found, setFound] = useState<Awaited<ReturnType<ReturnType<typeof api>['searchMaterials']>>>([]);
  const saveState = useApp((s) => s.saveState);
  const [ids, setIds] = useState<string[]>([]);
  const [pages, setPages] = useState<Source[]>([]);
  const [busyPages, setBusyPages] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const data = useApp((s) => s.data);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const q = query.trim();
    setFound([]);
    setOcrHits([]);
    setIds([]);
    setPages([]);
    setBusyPages(false);
    if (q.length < 1) {
      setOcrHits([]);
      setOcrBusy(false);
      return undefined;
    }
    let alive = true;
    setOcrBusy(true);
    const t = window.setTimeout(() => {
      setBusyPages(true);
      void import('../../lib/library4')
        .then((m) => m.findIndexedPages(data, q, () => alive))
        .then((rows) => {
          if (alive) setPages(rows);
        })
        .catch(() => {})
        .finally(() => {
          if (alive) setBusyPages(false);
        });
      void api()
        .findNotes(q)
        .then((rows) => {
          if (alive) setIds(rows);
        })
        .catch(() => {});
      void api()
        .searchMaterials(q)
        .then((rows) => {
          if (alive) setFound(rows);
        })
        .catch(() => {});
      api()
        .searchOcrCache(q)
        .then((rows) => {
          if (alive) {
            setOcrHits(rows);
            setOcrBusy(false);
          }
        })
        .catch(() => {
          if (alive) {
            setOcrHits([]);
            setOcrBusy(false);
          }
        });
    }, 220);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [query, saveState, data.notes, data.flashcards, data.papers, data.paperAttempts]);

  const q = query.trim();
  const ql = q.toLowerCase();

  const noteHits = useMemo(() => {
    if (!q) return [];
    const out: Array<{ id: string; title: string; snippet: string }> = [];
    const matches = new Set(ids.slice(0, 30));
    for (const n of data.notes)
      if (!n.deletedAt && matches.has(n.id)) {
        const at = Math.max(0, n.content.toLowerCase().indexOf(ql) - 90);
        out.push({
          id: n.id,
          title: n.title || '未命名笔记',
          snippet: snippet(plainText(n.content.slice(at, at + 300), 300), q),
        });
      }
    return out;
  }, [ids, q, ql, data.notes]);

  const bookHits = useMemo(() => {
    if (!q) return [];
    const out: Array<{ bookId: string; page?: number; title: string; text: string; kind: string }> = [];
    for (const b of data.books) {
      if (b.deletedAt) continue;
      if ((b.title || '').toLowerCase().includes(ql)) {
        out.push({ bookId: b.id, title: b.title, text: '电子书标题', kind: '书名' });
      }
      for (const h of b.highlights || []) {
        if ((h.text || '').toLowerCase().includes(ql) || (h.note || '').toLowerCase().includes(ql)) {
          const p = parseInt(h.location, 10);
          out.push({
            bookId: b.id,
            page: Number.isFinite(p) ? p : undefined,
            title: b.title,
            text: snippet(`${h.text}${h.note ? ' — ' + h.note : ''}`, q),
            kind: '摘录',
          });
        }
      }
      for (const bm of b.bookmarks || []) {
        if ((bm.label || '').toLowerCase().includes(ql)) {
          const p = parseInt(bm.location, 10);
          out.push({
            bookId: b.id,
            page: Number.isFinite(p) ? p : undefined,
            title: b.title,
            text: snippet(bm.label, q),
            kind: '书签',
          });
        }
      }
      if (out.length >= 30) break;
    }
    return out;
  }, [q, ql, data.books]);

  const courseHits = useMemo(() => {
    if (!q) return [];
    return data.courses
      .filter((c) => `${c.name} ${c.teacher || ''} ${c.location || ''}`.toLowerCase().includes(ql))
      .slice(0, 12);
  }, [q, ql, data.courses]);

  const reminderHits = useMemo(() => {
    if (!q) return [];
    return data.reminders.filter((r) => `${r.title} ${r.note || ''}`.toLowerCase().includes(ql)).slice(0, 12);
  }, [q, ql, data.reminders]);

  const total =
    pages.length +
    found.length +
    noteHits.length +
    bookHits.length +
    ocrHits.length +
    courseHits.length +
    reminderHits.length;

  const openNote = (id: string) => {
    useApp.getState().setView('notes');
    useApp.getState().setSelectedNoteId(id);
    onClose();
  };

  const openBook = (bookId: string, page?: number) => {
    const st = useApp.getState();
    if (page && page > 0) {
      st.updateData((d) => {
        const b = d.books.find((x) => x.id === bookId);
        if (!b) return;
        const totalPages = b.progress?.totalPages || 0;
        b.progress = {
          location: String(page),
          page,
          totalPages: totalPages || undefined,
          percent: totalPages ? Math.min(1, page / totalPages) : 0,
          updatedAt: Date.now(),
        };
      });
    }
    st.setView('books');
    window.setTimeout(
      () => window.dispatchEvent(new CustomEvent('qj:open-book', { detail: { id: bookId } })),
      90,
    );
    onClose();
  };

  return (
    <Modal
      open
      wide
      className="qj-gs-modal"
      title="全局搜索"
      subtitle="笔记正文 · 电子书摘录/书签 · OCR 文字 · 课表 · 提醒（Ctrl + Shift + K）"
      icon={<Search size={17} />}
      onClose={onClose}
      footer={
        <button type="button" className="btn" onClick={onClose}>
          关闭
        </button>
      }
    >
      <div className="qj-gs-inputwrap">
        <Search size={16} />
        <input
          ref={inputRef}
          className="qj-gs-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索笔记、书页、复习卡、试卷、错题、课程和提醒…"
          aria-label="全局搜索关键词"
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
          }}
        />
        {query ? (
          <button type="button" className="icon-btn sm" onClick={() => setQuery('')} title="清空">
            <X size={14} />
          </button>
        ) : null}
        {ocrBusy || busyPages ? <Loader2 size={14} className="qj-spin qj-gs-busy" /> : null}
      </div>

      {!q ? (
        <div className="qj-gs-empty">
          <Search size={26} />
          <div>输入关键词开始搜索</div>
          <div className="small muted">
            可搜笔记全文、复习卡、试卷与错题、电子书标题与摘录、OCR 文字、课表和提醒。
          </div>
        </div>
      ) : total === 0 && !ocrBusy && !busyPages ? (
        <div className="qj-gs-empty">
          <div>没有找到「{query}」相关内容</div>
          <div className="small muted">
            试试更短的关键词；OCR 文字需要先在某页用过「朗读本页 / 翻译本页 / 识别文字」才会进缓存。
          </div>
        </div>
      ) : (
        <div className="qj-gs-results">
          {noteHits.length > 0 && (
            <section className="qj-gs-group">
              <div className="qj-gs-gtitle">
                <FileText size={14} /> 笔记 <span>{noteHits.length}</span>
              </div>
              {noteHits.map((n) => (
                <button key={n.id} type="button" className="qj-gs-item" onClick={() => openNote(n.id)}>
                  <span className="qj-gs-icon">
                    <NotebookPen size={15} />
                  </span>
                  <span className="grow">
                    <span className="qj-gs-title">
                      <Hi text={n.title} q={q} />
                    </span>
                    <span className="qj-gs-sub">
                      <Hi text={n.snippet} q={q} />
                    </span>
                  </span>
                </button>
              ))}
            </section>
          )}
          {found.length > 0 && (
            <section className="qj-gs-group">
              <div className="qj-gs-gtitle">
                学习资料 <span>{found.length}</span>
              </div>
              {found.map((hit, i) => (
                <button
                  type="button"
                  key={i}
                  className="qj-gs-item"
                  onClick={() => {
                    const s = useApp.getState();
                    if (hit.kind === 'books') return openBook(hit.id, hit.page);
                    if (hit.kind === 'flashcards') {
                      sessionStorage.setItem('review43', hit.id);
                      s.setView('review');
                      window.dispatchEvent(new Event('review43'));
                    } else if (hit.kind === 'paperAttempts') {
                      sessionStorage.setItem('wrong43', hit.stem || '');
                      s.setView('mistakes');
                      window.dispatchEvent(new Event('wrong43'));
                    } else {
                      if (s.view === 'papers')
                        window.dispatchEvent(new CustomEvent('paper4', { detail: hit.id }));
                      else {
                        sessionStorage.setItem('z3.paper', hit.id);
                        s.setView('papers');
                      }
                    }
                    onClose();
                  }}
                >
                  <span className="badge accent">
                    {{ papers: '试卷', paperAttempts: '错题', flashcards: '复习卡', books: '书页' }[hit.kind]}
                  </span>
                  <span className="grow">
                    <span className="qj-gs-title">
                      <Hi text={hit.title || '无标题'} q={q} />
                      {hit.page ? ' · 第 ' + hit.page + ' 页' : ''}
                    </span>
                    <span className="qj-gs-sub">
                      <Hi text={snippet(hit.text, q)} q={q} />
                    </span>
                  </span>
                </button>
              ))}
            </section>
          )}
          {pages.length > 0 && (
            <section className="qj-gs-group">
              <div className="qj-gs-gtitle">
                已索引书页 <span>{pages.length}</span>
              </div>
              {pages.map((p, i) => (
                <button
                  key={i}
                  className="qj-gs-item"
                  onClick={() => {
                    onClose();
                    jump(p);
                  }}
                >
                  <span className="grow">
                    <span className="qj-gs-title">{p.label}</span>
                    <span className="qj-gs-sub">
                      <Hi text={snippet(p.text, q)} q={q} />
                    </span>
                  </span>
                </button>
              ))}
            </section>
          )}
          {bookHits.length > 0 && (
            <section className="qj-gs-group">
              <div className="qj-gs-gtitle">
                <BookOpen size={14} /> 电子书 <span>{bookHits.length}</span>
              </div>
              {bookHits.map((b, i) => (
                <button
                  key={`${b.bookId}-${i}`}
                  type="button"
                  className="qj-gs-item"
                  onClick={() => openBook(b.bookId, b.page)}
                >
                  <span className="qj-gs-icon">
                    <BookOpen size={15} />
                  </span>
                  <span className="grow">
                    <span className="qj-gs-title">
                      <Hi text={b.title} q={q} /> <span className="badge accent">{b.kind}</span>
                      {b.page ? <span className="muted small"> 第 {b.page} 页</span> : null}
                    </span>
                    <span className="qj-gs-sub">
                      <Hi text={b.text} q={q} />
                    </span>
                  </span>
                </button>
              ))}
            </section>
          )}
          {ocrHits.length > 0 && (
            <section className="qj-gs-group">
              <div className="qj-gs-gtitle">
                <ScanText size={14} /> OCR 文字缓存 <span>{ocrHits.length}</span>
              </div>
              {ocrHits.map((o) => {
                const b = o.context?.bookId ? data.books.find((x) => x.id === o.context?.bookId) : undefined;
                return (
                  <button
                    key={o.hash}
                    type="button"
                    className="qj-gs-item"
                    disabled={!b}
                    onClick={() => {
                      if (b) {
                        openBook(b.id, o.context?.page);
                      }
                    }}
                    title={b ? '打开对应的书页' : 'OCR 缓存（未关联到电子书）'}
                  >
                    <span className="qj-gs-icon">
                      <ScanText size={15} />
                    </span>
                    <span className="grow">
                      <span className="qj-gs-title">
                        {b ? `《${b.title}》` : 'OCR 文字'}
                        {o.context?.page ? ` · 第 ${o.context.page} 页` : ''}
                      </span>
                      <span className="qj-gs-sub">
                        <Hi text={snippet(o.text, q)} q={q} />
                      </span>
                    </span>
                  </button>
                );
              })}
            </section>
          )}
          {courseHits.length > 0 && (
            <section className="qj-gs-group">
              <div className="qj-gs-gtitle">
                <CalendarDays size={14} /> 课程 <span>{courseHits.length}</span>
              </div>
              {courseHits.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="qj-gs-item"
                  onClick={() => {
                    useApp.getState().setView('timetable');
                    onClose();
                  }}
                >
                  <span className="qj-gs-icon">
                    <CalendarDays size={15} />
                  </span>
                  <span className="grow">
                    <span className="qj-gs-title">
                      <Hi text={c.name} q={q} />
                    </span>
                    <span className="qj-gs-sub">
                      {dayLabel(c.day)} · {periodRangeText(c.startPeriod, c.endPeriod)} · {courseWeekLabel(c)}
                      {c.teacher ? ` · ${c.teacher}` : ''}
                      {c.location ? ` · ${c.location}` : ''}
                    </span>
                  </span>
                </button>
              ))}
            </section>
          )}
          {reminderHits.length > 0 && (
            <section className="qj-gs-group">
              <div className="qj-gs-gtitle">
                <CalendarDays size={14} /> 提醒 <span>{reminderHits.length}</span>
              </div>
              {reminderHits.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="qj-gs-item"
                  onClick={() => {
                    useApp.getState().setView('reminders');
                    onClose();
                  }}
                >
                  <span className="qj-gs-icon">
                    <CalendarDays size={15} />
                  </span>
                  <span className="grow">
                    <span className="qj-gs-title">
                      <Hi text={r.title} q={q} />
                    </span>
                    <span className="qj-gs-sub">
                      {r.note || ''}
                      {r.done ? ' · 已完成' : ''}
                    </span>
                  </span>
                </button>
              ))}
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}
