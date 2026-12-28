import {FocusSuggestions} from './FocusSuggestions';
import { recap } from './Subjects';
import { Landscape } from '../../Landscape';
import { Follow, Agenda } from '../../Studio';
import { useEffect, useState } from 'react';
import { ArrowRight, Plus, Check, BookMarked, Trash2, Pencil, Compass, Star } from 'lucide-react';
import { useApp } from '../../state/store';
import { GoalDialog, type GoalDraft } from '../../GoalDialog';
import type { StudyGoal } from '../../types';
import { ConfirmDialog } from '../../components/ui';
import { useNow } from '../../lib/hooks';
import { uid, ymd, fmtDateTime, nextOccurrence, DAY_MS, startOfDay } from '../../lib/logic';
import {
  say,
  state,
  update,
  emit,
  jump,
  goal,
  goalSource,
  removeGoal,
  setPrimary,
  sameGoal,
  plan,
  schedule,
  days,
} from '../../study';
import { due } from './Shared';
import { openSubject } from './Subjects';
export function Today() {
  const data = useApp((s) => s.data),
    now = useNow(3000),
    day = ymd(now),
    [title, T] = useState(''),
    [subject, S] = useState(''),
    [mins, M] = useState(25);
  const [draft, edit] = useState<GoalDraft>(),
    [deleting, remove] = useState<StudyGoal>(),
    [all, showAll] = useState(false);
  const goals = data.goals.filter((g) => !g.dismissed).sort((a, b) => a.day.localeCompare(b.day));
  const tasks = goals.filter((g) => g.day === day || (g.day < day && !g.done)),
    pending = tasks.filter((g) => !g.done),
    cards = due(data.flashcards, Date.now());
  const pinned = pending.find((g) => g.focusDay === day);
  const reviewFirst = cards.length > 0 && !pending.length;
  const current = reviewFirst ? undefined : pinned || pending[0];
  const shown = all ? goals : tasks;
  const next = days(8, now)
    .flatMap((t) => schedule(data, t))
    .find((x) => x.end > now);
  const sessions = data.studySessions.filter((s) => s.endedAt && ymd(s.endedAt) === day);
  const active = data.studySessions.some((s) => !s.endedAt),
    total = sessions.reduce((n, s) => n + (s.actualMinutes || 0), 0);
  const reminders = data.reminders
    .filter((r) => !r.done)
    .map((r) => ({ ...r, dueAt: r.missed ? r.dueAt : nextOccurrence(r, now) }))
    .filter((r) => r.dueAt < startOfDay(now) + DAY_MS)
    .sort((a, b) => a.dueAt - b.dueAt);
  const suggested = reviewFirst
    ? '复习 ' + cards.length + ' 张知识卡'
    : current?.title || reminders[0]?.title || (next ? '预习 · ' + next.c.name : '自主学习');
  const changeTask = () =>
    edit({ kind: 'switch', selected: current?.id, suggestion: current || reviewFirst ? '' : suggested });
  function start(label: string, item?: StudyGoal, minutes = item?.minutes || mins) {
    if (item?.resource && !Follow(item.resource)) return;
    if (active) return say('请先结束当前计时');
    update((d) =>
      d.studySessions.unshift({
        id: uid('s'),
        title: label,
        startedAt: Date.now(),
        plannedMinutes: minutes,
        sourceType: 'custom',
        sourceId: item?.id,
      }),
    );
  }
  const [override, setOverride] = useState<{ id: string; value: number }>();
  const selectedMinutes = current?.minutes
    ? override?.id === current.id
      ? override.value
      : current.minutes
    : mins;
  useEffect(() => setOverride(undefined), [current?.id, current?.minutes]);
  const done = tasks.length - pending.length;
  const book = data.books
    .filter((b) => !b.deletedAt)
    .sort((a, b) => (b.lastReadAt || 0) - (a.lastReadAt || 0))[0];
  return (
    <div className="z-stack">
      {draft && (
        <GoalDialog
          draft={draft}
          close={() => edit(undefined)}
          onSaved={(when) => showAll(when > day || (when < day && draft.kind === 'edit' && draft.item.done))}
        />
      )}
      {deleting && (
        <ConfirmDialog
          open
          danger
          title="移除任务"
          message={'移除「' + deleting.title + '」？已记录的学习时长会保留。'}
          confirmText="移除"
          onClose={() => remove(undefined)}
          onConfirm={() => {
            update((d) => removeGoal(d, deleting.id));
            remove(undefined);
          }}
        />
      )}
      <div className="z-hero" data-step="today">
        <Landscape done={!!tasks.length && done === tasks.length} />
        <div className="goal-head">
          <div className="z-small">
            {day}　/　今日学习中心{pinned ? '　·　今日首选' : ''}
          </div>
          <h2>
            <button
              className="goal-hero-title"
              title={current ? '编辑当前任务' : '更换任务'}
              onClick={() => (current ? edit({ kind: 'edit', item: current }) : changeTask())}
            >
              {suggested} <Pencil size={17} />
            </button>
          </h2>
          <div className="z-row">
            <button
              className="btn"
              onClick={() =>
                reviewFirst ? state().setView('review') : start(suggested, current, selectedMinutes)
              }
              disabled={!reviewFirst && active}
            >
              {reviewFirst
                ? '开始复习'
                : active
                  ? '计时中'
                  : current?.resource
                    ? '打开资料并计时'
                    : '开始今日学习'}{' '}
              <ArrowRight size={15} />
            </button>
            <select
              aria-label="专注时长"
              value={selectedMinutes}
              onChange={(e) =>
                current?.minutes
                  ? setOverride({ id: current.id, value: +e.target.value })
                  : M(+e.target.value)
              }
            >
              {Array.from(new Set([5, 15, 25, 45, 60, 90, selectedMinutes, current?.minutes || 25]))
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={m}>
                    {m} 分钟
                  </option>
                ))}
            </select>
            {reviewFirst && (
              <button onClick={() => start(suggested)} className="btn" disabled={active}>
                开始计时
              </button>
            )}
            <button className="btn" onClick={changeTask}>
              更换任务
            </button>
            {pinned && (
              <button className="goal-reset" onClick={() => update((d) => setPrimary(d, undefined, day))}>
                恢复自动推荐
              </button>
            )}
          </div>
        </div>
        <div
          className="z-ring"
          style={{
            background: 'conic-gradient(#f4d79e ' + (100 * done) / (tasks.length || 1) + '%,#ffffff38 0)',
          }}
        >
          <div>
            <b>{tasks.length ? done + ' / ' + tasks.length : '—'}</b>
            {tasks.length ? '目标完成' : '今日待规划'}
          </div>
        </div>
      </div>
      <Agenda />
      <FocusSuggestions now={now} start={active?undefined:(label)=>start(label,undefined,5)}/>
      <div className="z-cols">
        <section className="card pad z-stack">
          <div className="row-between">
            <h3 className="section-title">
              <Check size={17} /> {all ? '全部计划' : '今日目标'}
            </h3>
            <span className="badge accent">
              已学 {Math.floor(total)} 分钟 · {sessions.length} 次
            </span>
          </div>
          <div className="z-row goal-tabs">
            <button aria-pressed={!all} onClick={() => showAll(false)}>
              今天 {tasks.length}
            </button>
            <button aria-pressed={all} onClick={() => showAll(true)}>
              全部计划 {goals.length}
            </button>
          </div>
          <form
            className="z-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              if (goals.some((g) => sameGoal(g, { title, subject, day }))) return say('今天已有这项任务');
              update((d) => goal(d, title, subject, day));
              showAll(false);
              T('');
            }}
          >
            <input
              className="input"
              placeholder="今天想掌握什么？"
              value={title}
              onChange={(e) => T(e.target.value)}
            />
            <input
              className="input"
              style={{ maxWidth: 130 }}
              list="z-subjects"
              value={subject}
              onChange={(e) => S(e.target.value)}
              placeholder="关联课程"
            />
            <button className="btn primary" disabled={!title.trim()}>
              <Plus size={15} />
              添加
            </button>
          </form>
          {shown.length > 0 ? (
            <div className="goal-list">
              {shown.map((g) => {
                const src = goalSource(g);
                return (
                  <div key={g.id} className="z-row z-item goal-row">
                    <input
                      type="checkbox"
                      checked={g.done}
                      aria-label={g.title}
                      onChange={() =>
                        update((d) => {
                          const item = d.goals.find((v) => v.id === g.id)!;
                          item.done = !item.done;
                          delete item.focusDay;
                          item.updatedAt = Date.now();
                        })
                      }
                    />
                    <button
                      className="goal-title grow"
                      title="编辑任务"
                      onClick={() => edit({ kind: 'edit', item: g })}
                    >
                      <span style={{ textDecoration: g.done ? 'line-through' : '' }}>
                        {pinned?.id === g.id && <Star size={14} fill="currentColor" />} {g.title}
                      </span>
                      <small>
                        {[
                          g.day !== day ? g.day : all ? '今天' : '',
                          g.subject,
                          g.minutes ? g.minutes + ' 分钟' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </button>
                    {g.subject && (
                      <button className="btn sm" onClick={() => openSubject(g.subject)}>
                        资料
                      </button>
                    )}
                    {!g.done && g.day <= day && (
                      <button
                        className="btn sm"
                        disabled={active}
                        onClick={() =>
                          start(g.title, g, current?.id === g.id ? selectedMinutes : g.minutes || mins)
                        }
                      >
                        计时
                      </button>
                    )}
                    {src?.title.startsWith('复盘 ·') && (
                      <button className="btn sm" onClick={() => recap(g.subject || src.subject, src.day)}>
                        写复盘
                      </button>
                    )}
                    <button className="btn sm" onClick={() => edit({ kind: 'edit', item: g })}>
                      <Pencil size={13} />
                      编辑
                    </button>
                    <button className="icon-btn" title="移除任务" onClick={() => remove(g)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="muted">
              {!all && goals.some((g) => g.day > day)
                ? '今天还没有目标。打开「全部计划」可以提前安排后面的任务。'
                : '写下今天的目标，或从课表生成七天计划。'}
            </div>
          )}
          {reminders.map((r) => (
            <button className="btn" key={r.id} onClick={() => state().setView('reminders')}>
              {fmtDateTime(r.dueAt)}　{r.title}
            </button>
          ))}
          <div className="z-row">
            <button
              className="btn sm"
              onClick={() => {
                update((d) => plan(d));
                state().setView('subjects');
              }}
            >
              生成七天计划
            </button>
            <button className="btn sm" onClick={() => emit('study:draft', { prompt: '', answer: '' })}>
              新建卡片
            </button>
            <button className="btn sm" onClick={() => state().setView('reminders')}>
              任务提醒
            </button>
            <button className="btn sm" onClick={() => state().setView('lab')}>
              学习报告
            </button>
          </div>
        </section>
        <section className="card pad z-stack">
          <h3 className="section-title">
            <BookMarked size={17} /> 接着学
            <button className="btn ghost sm goal-help" onClick={() => emit('qj:open-onboarding')}>
              <Compass size={15} />
              新手引导
            </button>
          </h3>
          {next && (
            <button className="z-tile" onClick={() => openSubject(next.c.name)}>
              <b>{next.c.name}</b>
              <small>
                {next.start <= now ? '上课中' : fmtDateTime(next.start)} · {next.c.location}
              </small>
            </button>
          )}
          {book && (
            <button className="z-tile" onClick={() => jump({ book: book.id, text: '', label: book.title })}>
              {book.coverUrl && <img src={book.coverUrl} alt="" />}
              <b>{book.title}</b>
              <small>
                继续阅读 ·{' '}
                {book.progress?.page
                  ? '第 ' + book.progress.page + ' 页'
                  : Math.round((book.progress?.percent || 0) * 100) + '%'}
              </small>
            </button>
          )}
          {!book && (
            <button className="z-tile" onClick={() => state().setView('books')}>
              <b>打开电子书</b>
              <small>从书库选一本书，或导入自己的教材</small>
            </button>
          )}
          {cards.length > 0 && (
            <button className="z-tile" onClick={() => state().setView('review')}>
              <b>间隔复习　{cards.length} 张到期</b>
              <small>卡片库 · 易忘卡片　Ctrl + Shift + R</small>
            </button>
          )}
          {data.paperAttempts.length > 0 && (
            <button className="z-tile" onClick={() => state().setView('mistakes')}>
              <b>错题重练</b>
              <small>回顾试卷中尚未掌握的题目</small>
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
