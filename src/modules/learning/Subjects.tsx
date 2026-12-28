import { useState } from 'react';
import { Pencil, ClipboardList } from 'lucide-react';
import { useApp } from '../../state/store';
import { GoalDialog } from '../../GoalDialog';
import type { StudyGoal } from '../../types';
import { Modal } from '../../components/ui';
import { useNow } from '../../lib/hooks';
import { uid, ymd, fmtTime, fmtDateTime, DAY_MS, startOfDay } from '../../lib/logic';
import type { Note } from '../../types';
import { say, state, update, subjects, jump, plan, schedule, sourceNote, addNote, days } from '../../study';

let selected = '';
export function openSubject(name: string) {
  selected = name;
  state().setView('subjects');
}
export function recap(subject: string, day: string) {
  const r = state().data.recaps.find((r) => r.subject === subject && ymd(r.at) === day);
  const note =
    (r?.note && state().data.notes.some((n) => n.id === r.note && !n.deletedAt) ? r.note : null) ||
    addNote(
      day + ' · ' + subject + ' 复盘',
      '## 核心概念\n\n## 还不理解的地方\n\n## 自测与下一步\n',
      subject,
    );
  update((d) => {
    if (r) {
      const x = d.recaps.find((x) => x.id === r.id)!;
      x.note = note;
      x.updatedAt = Date.now();
    } else
      d.recaps.push({ id: uid('rc'), at: +new Date(day + 'T12:00'), subject, note, updatedAt: Date.now() });
  });
  jump(sourceNote(note));
}

export function Subjects() {
  const [editing, edit] = useState<StudyGoal>();
  const d = useApp((s) => s.data),
    now = useNow(15000),
    opts = subjects(d);
  const [sub, S] = useState(selected || opts[0] || ''),
    [resource, R] = useState(''),
    [pos, P] = useState(''),
    [date, D] = useState(''),
    [conflict, F] = useState<Note>(),
    [merged, M] = useState('');
  const main = d.notes.find((n) => n.id === conflict?.conflictOf);
  const links = d.links.filter((l) => l.subject === sub),
    week = days(7, now);
  const items = [
    ...d.notes
      .filter((n) => !n.deletedAt)
      .map((n) => ({ id: n.id, name: '笔记 · ' + (n.title || '未命名') })),
    ...d.books.filter((b) => !b.deletedAt).map((b) => ({ id: b.id, name: '教材 · ' + b.title })),
  ];
  const book = d.books.find((b) => b.id === resource);
  function attach() {
    if (!resource || !sub.trim()) return;
    if (
      links.some(
        (l) => (l.note || l.book) === resource && (!book || l.location === (pos || book.progress?.location)),
      )
    )
      return say('此资料已经关联');
    if (
      book?.format === 'pdf' &&
      pos &&
      (!/^[1-9]\d*$/.test(pos) || Number(pos) > (book.progress?.totalPages || Infinity))
    )
      return say('请填写有效页码');
    update((x) =>
      x.links.push({
        id: uid('link'),
        subject: sub,
        ...(book ? { book: resource, location: pos || book.progress?.location } : { note: resource }),
        updatedAt: Date.now(),
      }),
    );
    R('');
    P('');
  }
  return (
    <div className="page">
      {d.notes
        .filter((n) => n.conflictOf && !n.deletedAt)
        .map((n) => (
          <section className="card pad row-between" key={n.id}>
            {n.title}
            <button
              className="btn"
              onClick={() => {
                F(n);
                M(d.notes.find((o) => o.id === n.conflictOf)?.content || '');
              }}
            >
              对照合并
            </button>
          </section>
        ))}
      {conflict && (
        <Modal
          open
          wide
          title="同步冲突 · 对照两版"
          onClose={() => F(undefined)}
          footer={
            <>
              <button
                className="btn"
                onClick={() => {
                  update((x) => {
                    delete x.notes.find((n) => n.id === conflict.id)!.conflictOf;
                  });
                  F(undefined);
                }}
              >
                保留两篇
              </button>
              <button
                disabled={!main}
                className="btn primary"
                onClick={() => {
                  update((x) => {
                    const a = x.notes.find((n) => n.id === main?.id)!,
                      b = x.notes.find((n) => n.id === conflict.id)!;
                    a.content = merged;
                    a.updatedAt = Date.now();
                    b.deletedAt = Date.now();
                    delete b.conflictOf;
                  });
                  F(undefined);
                }}
              >
                保存合并，副本移入回收站
              </button>
            </>
          }
        >
          <div className="z-cols">
            <label>
              {main?.title} · 可编辑
              <textarea className="textarea" rows={13} value={merged} onChange={(e) => M(e.target.value)} />
            </label>
            <label>
              另一端
              <textarea className="textarea" rows={13} readOnly value={conflict.content} />
              <button className="btn" onClick={() => M(merged + '\n\n' + conflict.content)}>
                追加到左侧
              </button>
            </label>
          </div>
        </Modal>
      )}
      <section className="card pad z-stack">
        <div className="row-between">
          {editing && <GoalDialog draft={{ kind: 'edit', item: editing }} close={() => edit(undefined)} />}
          <h2>未来七天</h2>
          <button
            className="btn primary"
            onClick={() => {
              update((x) => plan(x));
              say('已按课程、考试和到期卡片更新计划');
            }}
          >
            按课表生成计划
          </button>
        </div>
        <div className="z-week">
          {week.map((t) => (
            <div key={t} className="z-tile">
              <b>
                {ymd(t).slice(5)} 周{'日一二三四五六'[new Date(t).getDay()]}
              </b>
              {schedule(d, t).map(({ c, id, start, end }) => (
                <button
                  key={id}
                  className="z-class"
                  style={{ borderColor: c.color }}
                  onClick={() => S(c.name)}
                >
                  <small>
                    {fmtTime(start)}
                    {now >= start && now < end ? ' 上课中' : ''}
                  </small>
                  {c.name}
                </button>
              ))}
              {d.reminders
                .filter((r) => !r.done && ymd(r.dueAt) === ymd(t))
                .map((r) => (
                  <button className="goal-week" key={r.id} onClick={() => state().setView('reminders')}>
                    提醒 · {fmtTime(r.dueAt)} {r.title}
                  </button>
                ))}
              {d.goals
                .filter((g) => !g.dismissed && g.day === ymd(t))
                .map((g) => (
                  <button className="goal-week" key={g.id} onClick={() => edit(g)} title="编辑任务">
                    {g.done ? '✓ ' : '○ '}
                    {g.title} <Pencil size={11} />
                  </button>
                ))}
              {d.exams
                .filter((e) => e.day === ymd(t))
                .map((e) => (
                  <b key={e.id}>考试 · {e.subject}</b>
                ))}
            </div>
          ))}
        </div>
      </section>
      <div className="z-cols">
        <section className="card pad z-stack">
          <h3>课程资料</h3>
          <div className="z-row">
            <input
              className="input"
              list="z-subjects"
              placeholder="输入或选择课程"
              value={sub}
              onChange={(e) => S(e.target.value)}
            />
            <button className="btn" disabled={!sub} onClick={() => recap(sub, ymd(now))}>
              写复盘
            </button>
          </div>
          <div className="z-row">
            <select
              className="input"
              value={resource}
              onChange={(e) => {
                R(e.target.value);
                P('');
              }}
            >
              <option value="">选择笔记或教材</option>
              {items.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            {book?.format === 'pdf' && (
              <input className="input" placeholder="起始页" value={pos} onChange={(e) => P(e.target.value)} />
            )}
            <button className="btn primary" disabled={!resource || !sub.trim()} onClick={attach}>
              关联
            </button>
          </div>
          {links.map((l) => (
            <div key={l.id} className="z-row">
              <button className="btn grow" onClick={() => jump({ ...l, label: sub, text: '' })}>
                {items.find((i) => i.id === (l.note || l.book))?.name || '资料已移除'}{' '}
                {l.location && /^\d+$/.test(l.location) ? ' · ' + l.location + ' 页' : ''}
              </button>
              <button
                className="btn sm"
                onClick={() =>
                  update((x) => {
                    x.links = x.links.filter((v) => v.id !== l.id);
                  })
                }
              >
                解除关联
              </button>
            </div>
          ))}
          {d.goals
            .filter((g) => !g.dismissed && g.subject === sub && sub && !g.done)
            .map((g) => (
              <div className="z-row" key={g.id}>
                <input
                  type="checkbox"
                  checked={g.done}
                  onChange={() =>
                    update((x) => {
                      const t = x.goals.find((t) => t.id === g.id)!;
                      t.done = true;
                      delete t.focusDay;
                      t.updatedAt = Date.now();
                    })
                  }
                />{' '}
                <button className="goal-title grow" onClick={() => edit(g)}>
                  {g.day}　{g.title} <Pencil size={12} />
                </button>
              </div>
            ))}
          {!links.length && <small>选择教材页码或笔记，课前、课后都能从这里直接打开。</small>}
          <div className="z-row">
            <input className="input" type="date" value={date} onChange={(e) => D(e.target.value)} />
            <button
              className="btn"
              disabled={!date || !sub}
              onClick={() =>
                update((x) => {
                  if (!x.exams.some((e) => e.subject === sub && e.day === date))
                    x.exams.push({ id: uid('exam'), subject: sub, day: date, updatedAt: Date.now() });
                  plan(x);
                })
              }
            >
              添加考试
            </button>
          </div>
          {d.exams.map((e) => (
            <div className="row-between" key={e.id}>
              {e.day}　{e.subject}　{Math.ceil((+new Date(e.day + 'T00:00') - startOfDay(now)) / DAY_MS)} 天
              <button
                className="btn sm"
                onClick={() =>
                  update((x) => {
                    x.exams = x.exams.filter((v) => v.id !== e.id);
                  })
                }
              >
                移除
              </button>
            </div>
          ))}
          <div className="z-row" style={{ marginTop: 4 }}>
            <button className="btn sm" onClick={() => useApp.getState().setView('papers')}>
              <ClipboardList size={13} /> 试卷中心 · AI 出卷
            </button>
            <small>用笔记或电子书生成试卷，作答后自动判分并回顾错题</small>
          </div>
        </section>
        <section className="card pad z-stack">
          <h3>课后复盘</h3>
          <small>上课结束后自动加入今日目标。打开复盘可记录重点并制卡。</small>
          {d.recaps
            .slice()
            .reverse()
            .slice(0, 25)
            .map((r) => (
              <button className="z-tile" key={r.id} onClick={() => recap(r.subject, ymd(r.at))}>
                {r.subject} · {fmtDateTime(r.at)}　{r.note ? '查看笔记' : '写复盘'}
              </button>
            ))}
          {opts.map((v) => (
            <button className={'btn ' + (v === sub ? 'primary' : '')} key={v} onClick={() => S(v)}>
              {v} · {d.links.filter((l) => l.subject === v).length} 份资料
            </button>
          ))}
        </section>
      </div>
    </div>
  );
}
