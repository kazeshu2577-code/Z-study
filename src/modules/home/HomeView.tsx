import { Today } from '../../Learning';
import { useMemo,useState } from 'react';
import {
AlarmClock,
AlertTriangle,
ArrowRight,
BellRing,
BookOpen,
CalendarDays,ChevronRight,
Clock,
FilePlus2,GraduationCap,
NotebookPen,
Plus,Sparkles,Upload
} from 'lucide-react';
import { useApp } from '../../state/store';
import { useNow } from '../../lib/hooks';
import {
courseWeekLabel,
coursesForWeek,
fmtDateTime,
fmtRelative,
fmtTime,
nextOccurrence,
weekNumber,
weekdayIndex,
DAY_MS,
} from '../../lib/logic';
import { plainText } from '../../lib/markdown';
import StudyStatsCard from './StudyStatsCard';
import './home.css';

export default function HomeView() {
  const data = useApp((s) => s.data);
  const setView = useApp((s) => s.setView);
  const setSelectedNoteId = useApp((s) => s.setSelectedNoteId);
  const now = useNow(30000);
  const { notes, folders, books, courses, reminders, settings } = data;
  const tt = settings.timetable;

  const week = weekNumber(tt.semesterStart, now);
  const today = weekdayIndex(now);

  const todayCourses = useMemo(() => coursesForWeek(courses, week, today), [courses, week, today]);
  const upcoming = useMemo(() => {
    return reminders
      .filter((r) => !r.done)
      .map((r) => ({ r, at: nextOccurrence(r, now) }))
      .filter((x) => x.at >= now || x.r.missed)
      .sort((a, b) => Number(a.r.missed ? 0 : 1) - Number(b.r.missed ? 0 : 1) || a.at - b.at)
      .slice(0, 4);
  }, [reminders, now]);
  const missed = useMemo(() => reminders.filter((r) => r.missed && !r.done), [reminders]);
  const recentNotes = useMemo(
    () =>
      notes
        .filter((n) => !n.deletedAt && (n.title.trim() || n.content.trim()))
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 4),
    [notes],
  );
  const reading = useMemo(
    () =>
      books
        .filter((b) => !b.deletedAt && b.progress && b.progress.percent > 0.01)
        .sort((a, b) => (b.lastReadAt || 0) - (a.lastReadAt || 0))
        .slice(0, 4),
    [books],
  );
  const folderName = (id: string | null) => folders.find((f) => f.id === id)?.name || '';

  const newNote = () => {
    setView('notes');
    setTimeout(() => window.dispatchEvent(new CustomEvent('qj:new-note')), 80);
  };
  const openBook = (id: string) => {
    setView('books');
    setTimeout(() => window.dispatchEvent(new CustomEvent('qj:open-book', { detail: id })), 80);
  };

  const [layout,Layout]=useState<{order:number[],hidden:number[],wide:number[]}>(()=>JSON.parse(localStorage.getItem('z3.home')||'null')||{order:[0,2,1,3,4],hidden:[],wide:[]})
  const [custom,Custom]=useState(false)
  function change(p:Partial<typeof layout>){const next={...layout,...p};Layout(next);localStorage.setItem('z3.home',JSON.stringify(next))}
  function widget(i:number){return {draggable:custom,style:{order:layout.order.indexOf(i),gridColumn:layout.wide.includes(i)?'1/-1':undefined,display:layout.hidden.includes(i)?'none':undefined,cursor:custom?'grab':''},onDragStart:(e:React.DragEvent)=>e.dataTransfer.setData('widget',String(i)),onDragOver:(e:React.DragEvent)=>e.preventDefault(),onDrop:(e:React.DragEvent)=>{if(!custom||!e.dataTransfer.getData('widget'))return;const from=+e.dataTransfer.getData('widget'),order=layout.order.filter(k=>k!==from);if(!layout.order.includes(from))return;order.splice(layout.order.indexOf(i),0,from);change({order})}}}
  return (
    <div className="page">
      <Today />
      {missed.length > 0 && (
        <div className="notice warn rise" style={{ alignItems: 'center' }}>
          <AlertTriangle size={16} style={{ flex: '0 0 auto', marginTop: 2 }} />
          <div className="grow">
            有 <b>{missed.length}</b> 条提醒在软件未运行/休眠期间被错过：
            {missed
              .slice(0, 2)
              .map((m) => `「${m.title}」`)
              .join('、')}
            {missed.length > 2 ? ' 等' : ''}。可以到「提醒」里查看并处理。
          </div>
          <button className="btn sm" onClick={() => setView('reminders')}>
            去处理 <ArrowRight size={13} />
          </button>
        </div>
      )}

      <details className="adv42" style={{marginTop:0}}><summary>更多概览 · 课程、提醒和最近资料</summary><div className="z-row"><button className="btn sm ghost" onClick={()=>Custom(!custom)}>{custom?'完成布局':'自定义概览'}</button>
      {custom&&<><small>拖动下方卡片排序</small>{['课程','笔记','提醒','阅读','快捷'].map((v,i)=><button key={v} className="btn sm" onClick={()=>{const hidden=layout.hidden.filter(k=>k!==i),wide=layout.wide.filter(k=>k!==i);if(layout.wide.includes(i))hidden.push(i);else if(!layout.hidden.includes(i))wide.push(i);change({hidden,wide})}}>{v} · {layout.hidden.includes(i)?'隐藏':layout.wide.includes(i)?'整行':'半行'}</button>)}</>}</div>
      <div className="home-grid grid30" data-editing={custom}>
        <div className="home-col">
          {/* 今日课程 */}
          <section className="card pad" {...widget(0)}>
            <div className="row-between" style={{ marginBottom: 10 }}>
              <h3 className="section-title">
                <GraduationCap size={17} /> 今日课程 <span className="badge accent">{weekdayLabel(today)}</span>
              </h3>
              <button className="section-more" onClick={() => setView('timetable')}>
                完整课表 <ChevronRight size={13} style={{ verticalAlign: '-2px' }} />
              </button>
            </div>
            {todayCourses.length === 0 ? (
              <div className="home-empty-line">
                今天没有排课。
                {courses.length === 0
                  ? '还没有课程？去课程表里添加，或从 JSON / CSV 导入。'
                  : '不妨安排一段自主复习，或者读几页书。'}
                {courses.length === 0 && (
                  <button className="btn sm" style={{ marginLeft: 10 }} onClick={() => setView('timetable')}>
                    <Plus size={13} /> 去添加课程
                  </button>
                )}
              </div>
            ) : (
              <div className="home-list">
                {todayCourses.map((c) => (
                  <div key={c.id} className="home-list-item" onClick={() => setView('timetable')}>
                    <span className="home-course-bar" style={{ background: c.color || 'var(--accent)' }} />
                    <span className="time-chip">{periodRange(tt.periods, c.startPeriod, c.endPeriod)}</span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 13.5,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {c.name}
                      </div>
                      <div className="muted small ellipsis">
                        {[c.location, c.teacher].filter(Boolean).join(' · ') || '—'} · {courseWeekLabel(c)}
                      </div>
                    </div>
                    <ChevronRight size={15} className="muted" />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 最近笔记 */}
          <section className="card pad" {...widget(1)}>
            <div className="row-between" style={{ marginBottom: 12 }}>
              <h3 className="section-title">
                <NotebookPen size={17} /> 最近笔记
              </h3>
              <button className="section-more" onClick={() => setView('notes')}>
                全部笔记 <ChevronRight size={13} style={{ verticalAlign: '-2px' }} />
              </button>
            </div>
            {recentNotes.length === 0 ? (
              <div className="home-empty-line">
                还没有笔记。
                <button className="btn sm" style={{ marginLeft: 8 }} onClick={newNote}>
                  <Plus size={13} /> 写第一篇
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                {recentNotes.map((n) => (
                  <button
                    key={n.id}
                    className="home-note-card"
                    onClick={() => {
                      setSelectedNoteId(n.id);
                      setView('notes');
                    }}
                  >
                    <div className="note-title">{n.title || '未命名笔记'}</div>
                    <div className="note-excerpt">{plainText(n.content, 72) || '（空白笔记）'}</div>
                    <div className="note-meta">
                      <Clock size={11} /> {fmtRelative(n.updatedAt, now)}
                      {folderName(n.folderId) && (
                        <>
                          <span>·</span>
                          <span>{folderName(n.folderId)}</span>
                        </>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="home-col">
          {/* 即将到来 */}
          <section className="card pad" {...widget(2)}>
            <div className="row-between" style={{ marginBottom: 10 }}>
              <h3 className="section-title">
                <AlarmClock size={17} /> 即将到来
              </h3>
              <button className="section-more" onClick={() => setView('reminders')}>
                全部提醒 <ChevronRight size={13} style={{ verticalAlign: '-2px' }} />
              </button>
            </div>
            {upcoming.length === 0 ? (
              <div className="home-empty-line">
                暂时没有待办提醒。
                <button
                  className="btn sm"
                  style={{ marginLeft: 8 }}
                  onClick={() => {
                    setView('reminders');
                    setTimeout(() => window.dispatchEvent(new CustomEvent('qj:add-reminder')), 80);
                  }}
                >
                  <Plus size={13} /> 新建提醒
                </button>
              </div>
            ) : (
              <div className="home-list">
                {upcoming.map(({ r, at }) => (
                  <div key={r.id} className="home-list-item" onClick={() => setView('reminders')}>
                    <span
                      className={r.missed ? 'badge danger' : r.kind === 'course' ? 'badge accent' : 'badge'}
                      style={{ flex: '0 0 auto' }}
                    >
                      {r.missed ? '已错过' : r.kind === 'course' ? '课程' : '任务'}
                    </span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 13,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {r.title}
                      </div>
                      <div className="muted small ellipsis">
                        {r.missed ? `原定 ${fmtDateTime(at)}` : fmtWhen(at, now)}
                        {r.repeat !== 'none' ? ` · ${r.repeat === 'daily' ? '每天' : '每周'}重复` : ''}
                      </div>
                    </div>
                    <ChevronRight size={15} className="muted" />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 继续阅读 */}
          <section className="card pad" {...widget(3)}>
            <div className="row-between" style={{ marginBottom: 12 }}>
              <h3 className="section-title">
                <BookOpen size={17} /> 继续阅读
              </h3>
              <button className="section-more" onClick={() => setView('books')}>
                书库 <ChevronRight size={13} style={{ verticalAlign: '-2px' }} />
              </button>
            </div>
            {reading.length === 0 ? (
              <div className="home-empty-line">
                书库还是空的。导入 PDF / EPUB / TXT，开始阅读。
                <button
                  className="btn sm"
                  style={{ marginLeft: 8 }}
                  onClick={() => {
                    setView('books');
                    setTimeout(() => window.dispatchEvent(new CustomEvent('qj:import-book')), 80);
                  }}
                >
                  <Upload size={13} /> 导入电子书
                </button>
              </div>
            ) : (
              <div className="book-strip">
                {reading.map((b) => (
                  <button key={b.id} className="book-strip-item" onClick={() => openBook(b.id)} title={b.title}>
                    <div className="book-strip-cover">
                      {b.coverUrl ? (
                        <img src={b.coverUrl} alt="" />
                      ) : (
                        <span className="book-placeholder">{b.title.slice(0, 4)}</span>
                      )}
                    </div>
                    <div className="book-strip-title">{b.title}</div>
                    <div className="book-strip-progress">
                      <span style={{ width: `${Math.round((b.progress?.percent || 0) * 100)}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 快捷操作 */}
          <section className="card pad" {...widget(4)}>
            <h3 className="section-title" style={{ marginBottom: 12 }}>
              <Sparkles size={17} /> 快捷操作
            </h3>
            <div className="quick-actions">
              <button className="quick-action" onClick={newNote}>
                <FilePlus2 size={16} /> 新建笔记
              </button>
              <button
                className="quick-action"
                onClick={() => {
                  setView('books');
                  setTimeout(() => window.dispatchEvent(new CustomEvent('qj:import-book')), 80);
                }}
              >
                <Upload size={16} /> 导入电子书
              </button>
              <button
                className="quick-action"
                onClick={() => {
                  setView('timetable');
                  setTimeout(() => window.dispatchEvent(new CustomEvent('qj:add-course')), 80);
                }}
              >
                <CalendarDays size={16} /> 添加课程
              </button>
              <button
                className="quick-action"
                onClick={() => {
                  setView('reminders');
                  setTimeout(() => window.dispatchEvent(new CustomEvent('qj:add-reminder')), 80);
                }}
              >
                <BellRing size={16} /> 新建提醒
              </button>
            </div>
          </section>
        </div>
      </div>
      <StudyStatsCard /></details>
    </div>
  );
}

function weekdayLabel(day: number): string {
  return `周${['', '一', '二', '三', '四', '五', '六', '日'][day] || ''}`;
}

function periodRange(
  periods: Array<{ index: number; start: string; end: string }>,
  from: number,
  to: number,
): string {
  const a = periods.find((p) => p.index === from);
  const b = periods.find((p) => p.index === to) || a;
  if (!a || !b) return `第${from}-${to}节`;
  return `${a.start}–${b.end}`;
}

function fmtWhen(ts: number, now: number): string {
  const d = new Date(ts);
  const t = new Date(now);
  const sameDay =
    d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate();
  if (sameDay) return `今天 ${fmtTime(ts)}`;
  if (ts < now) return fmtDateTime(ts);
  if (ts - now < DAY_MS && new Date(now + DAY_MS).getDate() === d.getDate()) return `明天 ${fmtTime(ts)}`;
  return fmtDateTime(ts);
}
