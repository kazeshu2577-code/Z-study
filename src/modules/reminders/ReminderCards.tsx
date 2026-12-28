/* 提醒卡片：已错过卡片、待办行、已完成行、徽标 */

import type { CSSProperties } from 'react';
import {
  AlarmClockOff,
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  GraduationCap,
  Pencil,
  Plus,
  Repeat,
  Timer,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { Course, Reminder } from '../../types';
import { fmtTime } from '../../lib/logic';
import { classNames } from '../../components/ui';
import { SnoozeMenu } from './SnoozeMenu';
import {
  countdownOf,
  elapsedSince,
  fmtDayLabel,
  fmtWhen,
  missedOccurrenceAt,
  normRepeat,
  repeatLabel,
  type SnoozeKey,
} from './reminderUtils';

export interface ReminderHandlers {
  complete: (r: Reminder) => void;
  ack: (r: Reminder) => void;
  snooze: (r: Reminder, key: SnoozeKey) => void;
  skip: (r: Reminder) => void;
  edit: (r: Reminder) => void;
  remove: (r: Reminder) => void;
  undo: (r: Reminder) => void;
}

/* ---------------- 徽标 ---------------- */

export function ReminderBadges({ r, course }: { r: Reminder; course?: Course }) {
  const isCourse = r.kind === 'course' || !!r.courseId;
  const rep = normRepeat(r.repeat);
  return (
    <>
      {rep !== 'none' && (
        <span className="rem-badge repeat" title={rep === 'daily' ? '每天重复' : '每周重复'}>
          <Repeat size={11} strokeWidth={2.4} /> {repeatLabel(rep)}
        </span>
      )}
      {isCourse &&
        (course ? (
          <span
            className="rem-badge course"
            title={`关联课程：${course.name}`}
            style={{ '--rem-course': course.color || 'var(--accent)' } as CSSProperties}
          >
            <GraduationCap size={11} strokeWidth={2.2} /> {course.name}
          </span>
        ) : (
          <span className="rem-badge course" title={r.courseId ? '关联的课程已不存在' : '课程提醒'}>
            <GraduationCap size={11} strokeWidth={2.2} /> 课程{r.courseId ? ' · 已删除' : ''}
          </span>
        ))}
    </>
  );
}

/* ---------------- 已错过卡片 ---------------- */

export function MissedCard({
  r,
  course,
  now,
  flash,
  handlers,
}: {
  r: Reminder;
  course?: Course;
  now: number;
  flash?: boolean;
  handlers: ReminderHandlers;
}) {
  const at = missedOccurrenceAt(r, now);
  return (
    <article
      className={classNames('rem-missed-card', flash && 'is-flash')}
      data-reminder-id={r.id}
      data-state="missed"
    >
      <div className="rem-missed-icon" aria-hidden="true">
        <AlarmClockOff size={19} />
      </div>
      <div className="rem-main">
        <div className="rem-title-row">
          <h4 className="rem-title">{r.title}</h4>
          <span className="rem-badge missed">
            <AlarmClockOff size={11} strokeWidth={2.4} /> 已错过
          </span>
          <ReminderBadges r={r} course={course} />
        </div>
        {r.note && <div className="rem-note">{r.note}</div>}
        <div className="rem-meta">
          <span className="rem-missed-when">
            <CalendarClock size={13} /> 原定 {fmtWhen(at, now)}
          </span>
          <span className="rem-missed-ago">
            <Clock size={12} /> {elapsedSince(at, now)}
          </span>
        </div>
        <div className="rem-missed-actions">
          <button
            type="button"
            className="btn sm primary"
            data-rem-action="complete"
            onClick={() => handlers.complete(r)}
            title={normRepeat(r.repeat) === 'none' ? '标记为已完成' : '完成本次并推进到下一次'}
          >
            <Check size={13} strokeWidth={2.6} /> 标记完成
          </button>
          <SnoozeMenu
            r={r}
            now={now}
            onSnooze={(k) => handlers.snooze(r, k)}
            onSkip={() => handlers.skip(r)}
          />
          <button
            type="button"
            className="btn sm ghost"
            data-rem-action="ack"
            onClick={() => handlers.ack(r)}
            title="清除错过提示，保留为待办（不改时间）"
          >
            <CheckCheck size={13} /> 知道了
          </button>
          <span className="rem-actions-spacer" />
          <button
            type="button"
            className="icon-btn sm"
            data-rem-action="edit"
            onClick={() => handlers.edit(r)}
            title="编辑提醒"
            aria-label="编辑提醒"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            className="icon-btn sm danger"
            data-rem-action="delete"
            onClick={() => handlers.remove(r)}
            title="删除提醒"
            aria-label="删除提醒"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </article>
  );
}

/* ---------------- 待办 / 即将到来行 ---------------- */

export function TodoCard({
  r,
  nextAt,
  course,
  now,
  flash,
  handlers,
}: {
  r: Reminder;
  nextAt: number;
  course?: Course;
  now: number;
  flash?: boolean;
  handlers: ReminderHandlers;
}) {
  const cd = countdownOf(nextAt, now);
  const overdue = cd.tone === 'overdue';
  const soon = cd.tone === 'soon';
  const repeat = normRepeat(r.repeat) !== 'none';
  return (
    <article
      className={classNames('rem-todo', overdue && 'is-overdue', soon && 'is-soon', flash && 'is-flash')}
      data-reminder-id={r.id}
      data-state="todo"
    >
      <button
        type="button"
        className="rem-check"
        data-rem-action="complete"
        onClick={() => handlers.complete(r)}
        title={repeat ? '完成本次并推进到下一次' : '标记完成'}
        aria-label={repeat ? `完成本次并推进到下一次：${r.title}` : `标记完成：${r.title}`}
      >
        <Check size={14} strokeWidth={2.8} />
      </button>
      <div className="rem-time" aria-hidden="true">
        <div className="rem-time-main">{fmtTime(nextAt)}</div>
        <div className="rem-time-day">{fmtDayLabel(nextAt, now)}</div>
      </div>
      <div className="rem-main">
        <div className="rem-title-row">
          <h4 className="rem-title">{r.title}</h4>
          <ReminderBadges r={r} course={course} />
          {flash && (
            <span className="rem-badge live">
              <BellRing size={11} strokeWidth={2.4} /> 刚刚提醒
            </span>
          )}
        </div>
        {r.note && <div className="rem-note">{r.note}</div>}
        <div className="rem-meta">
          <span className={classNames('rem-countdown', overdue && 'overdue', soon && 'soon')}>
            {overdue ? <AlertTriangle size={12} /> : <Timer size={12} />} {cd.text}
          </span>
          {overdue && <span className="rem-when">原定 {fmtWhen(nextAt, now)}</span>}
        </div>
      </div>
      <div className="rem-actions">
        <SnoozeMenu
          r={r}
          now={now}
          subtle
          label="稍后提醒"
          onSnooze={(k) => handlers.snooze(r, k)}
          onSkip={() => handlers.skip(r)}
        />
        <button
          type="button"
          className="icon-btn sm"
          data-rem-action="edit"
          onClick={() => handlers.edit(r)}
          title="编辑提醒"
          aria-label="编辑提醒"
        >
          <Pencil size={14} />
        </button>
        <button
          type="button"
          className="icon-btn sm danger"
          data-rem-action="delete"
          onClick={() => handlers.remove(r)}
          title="删除提醒"
          aria-label="删除提醒"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </article>
  );
}

/* ---------------- 已完成行 ---------------- */

export function DoneRow({
  r,
  course,
  now,
  handlers,
}: {
  r: Reminder;
  course?: Course;
  now: number;
  handlers: ReminderHandlers;
}) {
  const doneAt = r.doneAt ?? r.dueAt;
  return (
    <div className="rem-done-row" data-reminder-id={r.id} data-state="done">
      <span className="rem-done-check" aria-hidden="true">
        <Check size={12} strokeWidth={3} />
      </span>
      <div className="rem-main">
        <div className="rem-done-title">{r.title}</div>
        <div className="rem-done-meta">
          完成于 {fmtWhen(doneAt, now)}
          {normRepeat(r.repeat) !== 'none' && <> · {repeatLabel(normRepeat(r.repeat))}</>}
          {course && <> · {course.name}</>}
        </div>
      </div>
      <button
        type="button"
        className="btn sm ghost rem-undo-btn"
        data-rem-action="undo"
        onClick={() => handlers.undo(r)}
        title="撤销完成，放回待办"
      >
        <Undo2 size={13} /> 撤销
      </button>
      <button
        type="button"
        className="icon-btn sm danger"
        data-rem-action="delete"
        onClick={() => handlers.remove(r)}
        title="删除提醒"
        aria-label="删除提醒"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

/* ---------------- 空待办提示（有提醒但待办为空） ---------------- */

export function ClearedNotice({
  hasMissed,
  onCreate,
}: {
  hasMissed: boolean;
  onCreate: () => void;
}) {
  return (
    <div className="card rem-clear">
      <div className="rem-clear-icon" aria-hidden="true">
        {hasMissed ? <Clock size={21} /> : <CheckCircle2 size={22} />}
      </div>
      <div className="grow">
        <div className="rem-clear-title">{hasMissed ? '待办里暂时没有其他提醒' : '待办已全部完成'}</div>
        <div className="rem-clear-desc">
          {hasMissed
            ? '可以先处理上面的已错过提醒，或者新建一条新的提醒。'
            : '做得不错。可以新建一条提醒，安排接下来的学习任务。'}
        </div>
      </div>
      <button type="button" className="btn sm" data-rem-action="create" onClick={onCreate}>
        <Plus size={13} /> 新建提醒
      </button>
    </div>
  );
}
