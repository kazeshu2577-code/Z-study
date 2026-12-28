import { useState } from 'react';
import { CalendarDays, Pencil, Timer, Star } from 'lucide-react';
import { useApp } from './state/store';
import { Modal } from './components/ui';
import { ymd } from './lib/logic';
import { goal, goalSource, reviseGoal, sameGoal, say, setPrimary, update } from './study';
import type { StudyGoal } from './types';

export type GoalDraft =
  | { kind: 'edit'; item: StudyGoal }
  | { kind: 'switch'; suggestion: string; selected?: string };
export function GoalDialog({
  draft,
  close,
  onSaved,
}: {
  draft: GoalDraft;
  close: () => void;
  onSaved?: (day: string) => void;
}) {
  const data = useApp((s) => s.data);
  const today = ymd(Date.now()),
    tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const choosing = draft.kind === 'switch';
  const [id, choose] = useState(choosing ? draft.selected || '' : draft.item.id);
  const options = data.goals.filter((g) => !g.dismissed && !g.done).sort((a, b) => a.day.localeCompare(b.day));
  const original = choosing ? options.find((g) => g.id === id) : draft.item;
  const [title, T] = useState(choosing ? draft.suggestion : draft.item.title);
  const [subject, S] = useState(choosing ? '' : draft.item.subject);
  const [day, D] = useState(choosing ? today : draft.item.day);
  const [resource, Resource] = useState(original?.resource || '');
  const [duration, M] = useState(String(original?.minutes || ''));
  const [primary, Pin] = useState(choosing || original?.focusDay === today);
  const selecting = choosing && !!id;
  const input = {
    title: selecting ? original?.title || '' : title.trim(),
    subject: selecting ? original?.subject || '' : subject.trim(),
    day,
    minutes: duration ? Number(duration) : undefined,
  };
  const current = data.goals.find((g) => g.id === id && !g.dismissed);
  const origin = original && goalSource(original);
  const later = !!(selecting && original && original.day > today);
  if (selecting && !later && original) input.day = original.day;
  const problem =
    id && (!current || current.updatedAt !== original?.updatedAt)
      ? '任务已变更，请关闭后重新打开。'
      : !input.title
        ? '请输入任务名称'
        : !day
          ? '请选择计划日期'
          : duration && (!Number.isInteger(+duration) || +duration < 1 || +duration > 240)
            ? '专注时长请填写 1 至 240 的整数'
            : data.goals.some((g) => !g.dismissed && g.id !== id && sameGoal(g, input))
              ? '当天已有同名同课程的任务，请选择已有任务或修改名称。'
              : '';
  const running = id && data.studySessions.some((s) => !s.endedAt && s.sourceId === id);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (problem || document.querySelector('.quest30')) return;
    update((d) => {
      let target = id;
      if (id) {
        if (!reviseGoal(d, id, input, today)) return;
      } else {
        const added = goal(d, input.title, input.subject, day);
        if (!added) return;
        added.minutes = input.minutes;
        target = added.id;
      }
      const entry = d.goals.find((g) => g.id === target);
      if (entry) entry.resource = resource || undefined;
      if (primary && day <= today && !original?.done) setPrimary(d, target, today);
      else if (original?.focusDay === today) setPrimary(d, undefined, today);
    });
    onSaved?.(input.day);
    close();
    say(choosing ? '已更换今日任务' : day > today ? '已安排到 ' + day + '，可在全部计划中查看' : '任务已更新');
  }
  return (
    <Modal
      open
      onClose={close}
      closeOnBackdrop={false}
      title={choosing ? '更换任务' : '编辑任务'}
      icon={choosing ? <Star size={18} /> : <Pencil size={18} />}
      subtitle={choosing ? '选择今天想先做的事，或直接写下新任务。' : '保留完成状态和已结束的计时记录。'}
      footer={
        <>
          <button data-cancel-goal className="btn ghost" onClick={close}>
            取消
          </button>
          <button
            className="btn primary"
            type="submit"
            form="goal-form"
            disabled={!!problem || !!document.querySelector('.quest30')}
          >
            {choosing ? (later ? '移到今天并设为首选' : '设为今日首选') : '保存修改'}
          </button>
        </>
      }
    >
      <form id="goal-form" className="z-stack goal-form" onSubmit={submit}>
        {choosing && (
          <label>
            选择任务
            <select
              className="input"
              value={id}
              onChange={(e) => {
                choose(e.target.value);
                Resource(options.find((o) => o.id === e.target.value)?.resource || '');
                M(String(options.find((o) => o.id === e.target.value)?.minutes || ''));
              }}
            >
              <option value="">＋ 新建今日任务</option>
              {options.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.day === today ? '今天' : g.day}　{g.title}
                  {g.subject ? '　· ' + g.subject : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {!selecting && (
          <>
            <label>
              任务名称
              <input
                className="input"
                name="title"
                autoFocus
                placeholder="例如，完成三道极限练习题"
                value={title}
                onChange={(e) => T(e.target.value)}
              />
            </label>
            <label>
              关联课程
              <input
                className="input"
                name="subject"
                list="z-subjects"
                value={subject}
                onChange={(e) => S(e.target.value)}
                placeholder="选填，可选择或输入课程名"
              />
            </label>
          </>
        )}
        {!choosing && (
          <div>
            <label htmlFor="goal-date">
              <CalendarDays size={14} /> 计划日期
            </label>
            <div className="z-row">
              <input
                type="date"
                id="goal-date"
                name="day"
                required
                className="input"
                value={day}
                onChange={(e) => D(e.target.value)}
              />
              <button type="button" className="btn sm" onClick={() => D(today)}>
                今天
              </button>
              <button type="button" className="btn sm" onClick={() => D(ymd(tomorrow))}>
                明天
              </button>
            </div>
          </div>
        )}
        <label>
          <Timer size={14} /> 专注时长（分钟）
          <input
            name="minutes"
            className="input"
            placeholder="留空跟随首页时长"
            value={duration}
            onChange={(e) => M(e.target.value)}
            type="number"
            min="1"
            max="240"
          />
        </label>
        {!choosing && !original?.done && day <= today && (
          <label className="z-row">
            <input type="checkbox" name="primary" checked={primary} onChange={(e) => Pin(e.target.checked)} />
            设为今日首选，在首页优先显示
          </label>
        )}
        <label>
          开始时打开
          <select className="input" value={resource} onChange={(e) => Resource(e.target.value)}>
            <option value="">仅计时</option>
            <option value="review">间隔复习</option>
            <option value="mistakes">错题本</option>
            {data.books
              .filter((b) => !b.deletedAt)
              .map((b) => (
                <option key={b.id} value={'b:' + b.id}>
                  电子书 · {b.title}
                </option>
              ))}
            {data.notes
              .filter((n) => !n.deletedAt)
              .map((n) => (
                <option key={n.id} value={'n:' + n.id}>
                  笔记 · {n.title}
                </option>
              ))}
            {data.papers.map((p) => (
              <option key={p.id} value={'p:' + p.id}>
                试卷 · {p.title}
              </option>
            ))}
          </select>
        </label>
        {later && <small>这会将 {original?.day} 的任务提前到今天，不会复制一份。</small>}
        {origin && (
          <small>
            原计划为 {origin.day} 的「{origin.title}」。重新生成计划时会保留你的调整。
          </small>
        )}
        {running && <small>正在计时，改名立即生效，新时长从下次开始使用。</small>}
        {problem && (
          <div role="alert" style={{ color: 'var(--danger)' }}>
            {problem}
          </div>
        )}
      </form>
    </Modal>
  );
}
