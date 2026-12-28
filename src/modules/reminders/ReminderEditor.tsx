/* 新建 / 编辑提醒弹窗：标题、日期时间（本地时区）、重复规则、类型与关联课程、备注 */

import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellPlus,
  CalendarDays,
  Clock,
  GraduationCap,
  Info,
  Pencil,
  Plus,
  Repeat,
  Save,
  Timer,
} from 'lucide-react';
import type { Course, Reminder, RepeatRule } from '../../types';
import { Field, Modal, Segmented, classNames } from '../../components/ui';
import { useApp } from '../../state/store';
import { useAutoFocus, useNow } from '../../lib/hooks';
import { nextOccurrence, reminderStep, uid } from '../../lib/logic';
import {
  combineDateTime,
  countdownOf,
  courseSummary,
  dateInputValue,
  defaultDueAt,
  fmtWhen,
  nextMondayAt,
  normRepeat,
  normalizeRepeatDue,
  timeInputValue,
  tomorrowAt,
  type ReminderPreset,
} from './reminderUtils';

export interface ReminderEditorProps {
  mode: 'create' | 'edit';
  reminder?: Reminder;
  preset?: ReminderPreset;
  courses: Course[];
  onClose: () => void;
  onGoTimetable: () => void;
}

interface FormState {
  title: string;
  note: string;
  date: string;
  time: string;
  repeat: RepeatRule;
  kind: 'task' | 'course';
  courseId: string;
}

interface InitialState {
  form: FormState;
  initialDueAt: number;
  initialRepeat: RepeatRule;
}

function buildInitial(mode: 'create' | 'edit', reminder?: Reminder, preset?: ReminderPreset): InitialState {
  const now = Date.now();
  if (mode === 'edit' && reminder) {
    const repeat: RepeatRule = normRepeat(reminder.repeat);
    // 重复提醒回填「下一次 occurrence」，非重复回填原定时间
    const rawDue = repeat === 'none' ? reminder.dueAt : nextOccurrence({ dueAt: reminder.dueAt, repeat }, now);
    // 输入框精度到分钟：initialDueAt 与回填值对齐，避免秒/毫秒导致「没改时间却被判为改期」
    const due = Math.floor(rawDue / 60000) * 60000;
    const kind: 'task' | 'course' = reminder.kind === 'course' || (!reminder.kind && reminder.courseId) ? 'course' : 'task';
    return {
      form: {
        title: reminder.title || '',
        note: reminder.note || '',
        date: dateInputValue(due),
        time: timeInputValue(due),
        repeat,
        kind,
        courseId: reminder.courseId || '',
      },
      initialDueAt: due,
      initialRepeat: repeat,
    };
  }
  const due = Math.floor((preset?.dueAt ?? defaultDueAt(now)) / 60000) * 60000;
  const repeat: RepeatRule = preset?.repeat ?? 'none';
  const kind: 'task' | 'course' = preset?.kind ?? 'task';
  return {
    form: {
      title: preset?.title ?? '',
      note: preset?.note ?? '',
      date: dateInputValue(due),
      time: timeInputValue(due),
      repeat,
      kind,
      courseId: '',
    },
    initialDueAt: due,
    initialRepeat: repeat,
  };
}

const FORM_ID = 'rem-editor-form';

export function ReminderEditor({ mode, reminder, preset, courses, onClose, onGoTimetable }: ReminderEditorProps) {
  const [initial] = useState<InitialState>(() => buildInitial(mode, reminder, preset));
  const [form, setForm] = useState<FormState>(initial.form);
  const [errors, setErrors] = useState<{ title?: string; when?: string }>({});
  const [titleAuto, setTitleAuto] = useState(false);
  const now = useNow(15000);
  const titleRef = useAutoFocus<HTMLInputElement>();
  const dateRef = useRef<HTMLInputElement | null>(null);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);

  const linkedCourse = useMemo(() => courses.find((c) => c.id === form.courseId), [courses, form.courseId]);
  const danglingCourseId = form.courseId && !linkedCourse ? form.courseId : '';
  const titleHint =
    titleAuto && linkedCourse && form.title === linkedCourse.name
      ? '已按所选课程自动填入标题，可继续修改。'
      : undefined;

  /* ---------------- 输入事件 ---------------- */

  const onTitleChange = (v: string) => {
    setForm((f) => ({ ...f, title: v }));
    setTitleAuto(false);
    if (errors.title) setErrors((e) => ({ ...e, title: undefined }));
  };

  const onDateChange = (v: string) => {
    setForm((f) => ({ ...f, date: v }));
    if (errors.when) setErrors((e) => ({ ...e, when: undefined }));
  };

  const onTimeChange = (v: string) => {
    setForm((f) => ({ ...f, time: v }));
    if (errors.when) setErrors((e) => ({ ...e, when: undefined }));
  };

  const onRepeatChange = (v: RepeatRule) => setForm((f) => ({ ...f, repeat: v }));

  const onKindChange = (k: 'task' | 'course') => {
    setForm((f) => ({ ...f, kind: k, courseId: k === 'course' ? f.courseId : '' }));
    if (k !== 'course') setTitleAuto(false);
  };

  const onCourseChange = (id: string) => {
    const c = courses.find((x) => x.id === id);
    // 选择课程后标题默认填课程名（用户之后仍可修改）
    setForm((f) => ({ ...f, courseId: id, title: c ? c.name : f.title }));
    setTitleAuto(!!c);
    if (c && errors.title) setErrors((e) => ({ ...e, title: undefined }));
  };

  const applyTs = (ts: number) => {
    setForm((f) => ({ ...f, date: dateInputValue(ts), time: timeInputValue(ts) }));
    if (errors.when) setErrors((e) => ({ ...e, when: undefined }));
  };

  /* ---------------- 实时预览 ---------------- */

  const preview = useMemo(() => {
    if (!form.date || !form.time) {
      return { tone: 'idle' as 'idle' | 'ok' | 'warn', text: '选择日期与时间后，这里会预览提醒时间。' };
    }
    const ts = combineDateTime(form.date, form.time);
    if (ts == null) {
      return { tone: 'warn' as const, text: '日期或时间格式无效，请重新选择。' };
    }
    if (ts <= now) {
      if (form.repeat !== 'none') {
        const target = normalizeRepeatDue(ts, form.repeat, now);
        return {
          tone: 'idle' as const,
          text: `所选时间已过；重复提醒将从未来的下一次开始：${fmtWhen(target, now)}。`,
        };
      }
      return { tone: 'warn' as const, text: '这个时间已经过去，保存后会直接显示为「已到时间」。' };
    }
    return { tone: 'ok' as const, text: `将于 ${fmtWhen(ts, now)} 提醒 · ${countdownOf(ts, now).text}` };
  }, [form.date, form.time, form.repeat, now]);

  /* ---------------- 保存 ---------------- */

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = form.title.trim();
    const nextErrors: { title?: string; when?: string } = {};
    if (!title) nextErrors.title = '请填写提醒标题';
    let due = 0;
    if (!form.date) nextErrors.when = '请选择提醒日期';
    else if (!form.time) nextErrors.when = '请选择提醒时间';
    else {
      const parsed = combineDateTime(form.date, form.time);
      if (parsed == null) nextErrors.when = '日期或时间无效，请重新选择';
      else due = parsed;
    }
    if (nextErrors.title || nextErrors.when) {
      setErrors(nextErrors);
      if (nextErrors.title) titleRef.current?.focus();
      else dateRef.current?.focus();
      return;
    }

    const nowMs = Date.now();
    const repeat = form.repeat;
    const kind = form.kind;
    const courseId = kind === 'course' ? form.courseId || null : null;
    const note = form.note.trim();

    if (mode === 'edit' && reminder) {
      const scheduleChanged = due !== initial.initialDueAt || repeat !== initial.initialRepeat;
      let finalDue = due;
      let normalized = false;
      if (scheduleChanged && repeat !== 'none') {
        finalDue = normalizeRepeatDue(due, repeat, nowMs);
        normalized = finalDue !== due;
      }
      const out = { missing: false };
      updateData((d) => {
        const r = d.reminders.find((x) => x.id === reminder.id);
        if (!r) {
          out.missing = true;
          return;
        }
        r.title = title;
        r.note = note || undefined;
        r.kind = kind;
        r.courseId = courseId;
        if (scheduleChanged) {
          r.repeat = repeat;
          if (repeat === 'none') {
            r.dueAt = finalDue;
            r.done = false;
            r.doneAt = null;
            if (finalDue > nowMs) {
              // 改到未来：清除错过标记，主进程会按新时间重新触发
              r.missed = false;
            } else if (r.missed) {
              // 仍改到过去且原本已错过：原定时间与新时间保持一致
              r.lastFiredAt = finalDue;
            }
          } else {
            r.dueAt = finalDue;
            r.missed = false;
            r.done = false;
            r.doneAt = null;
            // 防御极端数据：避免 lastFiredAt 压住新的 dueAt
            if ((r.lastFiredAt ?? 0) >= finalDue) {
              r.lastFiredAt = Math.max(0, finalDue - reminderStep(repeat));
            }
          }
        }
      });
      if (out.missing) {
        toast('这条提醒已不存在，可能已被删除', 'warning');
        onClose();
        return;
      }
      toast(normalized ? `已保存修改，下一次：${fmtWhen(finalDue, nowMs)}` : '已保存修改', 'success');
      onClose();
      return;
    }

    /* 新建 */
    const finalDue = normalizeRepeatDue(due, repeat, nowMs);
    const normalized = finalDue !== due;
    const fresh: Reminder = {
      id: uid('r'),
      title,
      note: note || undefined,
      dueAt: finalDue,
      repeat,
      kind,
      courseId,
      createdAt: nowMs,
    };
    updateData((d) => {
      d.reminders.push(fresh);
    });
    if (normalized) {
      toast(`已创建提醒，将从未来的下一次开始：${fmtWhen(finalDue, nowMs)}`, 'success');
    } else if (due <= nowMs) {
      toast('已创建提醒；该时间已过，会显示为「已到时间」', 'warning');
    } else {
      toast(`已创建提醒：${fmtWhen(finalDue, nowMs)}`, 'success');
    }
    onClose();
  };

  const PreviewIcon = preview.tone === 'warn' ? AlertTriangle : preview.tone === 'ok' ? Clock : Info;

  return (
    <Modal
      open
      title={mode === 'edit' ? '编辑提醒' : '新建提醒'}
      subtitle={
        mode === 'edit'
          ? '修改后立即生效，并同步到后台提醒调度。'
          : '到点会通过系统通知与界面提示提醒你；关闭窗口后在托盘也会继续守候。'
      }
      icon={mode === 'edit' ? <Pencil size={18} /> : <BellPlus size={18} />}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" data-rem-action="cancel" onClick={onClose}>
            取消
          </button>
          <button type="submit" form={FORM_ID} className="btn primary" data-rem-action="save">
            {mode === 'edit' ? (
              <>
                <Save size={15} /> 保存修改
              </>
            ) : (
              <>
                <Plus size={15} /> 创建提醒
              </>
            )}
          </button>
        </>
      }
    >
      <form id={FORM_ID} className="rem-form" data-rem-editor={mode} onSubmit={handleSubmit} noValidate>
        {/* 标题 */}
        <Field
          label={
            <span>
              标题 <span className="rem-req">*</span>
            </span>
          }
          hint={titleHint}
        >
          <input
            ref={titleRef}
            id="rem-title"
            className="input"
            type="text"
            value={form.title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="例如：提交高等数学作业"
            maxLength={120}
            aria-label="提醒标题"
            aria-required="true"
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? 'rem-title-error' : undefined}
          />
          {errors.title && (
            <span className="rem-form-error" id="rem-title-error" role="alert">
              <AlertTriangle size={12} /> {errors.title}
            </span>
          )}
        </Field>

        {/* 日期与时间 */}
        <Field label="日期与时间">
          <div className="rem-form-row">
            <div className="rem-form-subfield">
              <span className="rem-sub-label">
                <CalendarDays size={13} /> 日期
              </span>
              <input
                ref={dateRef}
                id="rem-date"
                className="input"
                type="date"
                value={form.date}
                onChange={(e) => onDateChange(e.target.value)}
                aria-label="提醒日期"
                aria-invalid={!!errors.when}
                aria-describedby={errors.when ? 'rem-when-error' : undefined}
              />
            </div>
            <div className="rem-form-subfield">
              <span className="rem-sub-label">
                <Clock size={13} /> 时间
              </span>
              <input
                id="rem-time"
                className="input"
                type="time"
                value={form.time}
                onChange={(e) => onTimeChange(e.target.value)}
                aria-label="提醒时间"
                aria-invalid={!!errors.when}
                aria-describedby={errors.when ? 'rem-when-error' : undefined}
              />
            </div>
          </div>
          {errors.when && (
            <span className="rem-form-error" id="rem-when-error" role="alert">
              <AlertTriangle size={12} /> {errors.when}
            </span>
          )}
          <div className="rem-form-quick">
            <span className="rem-quick-label">快捷</span>
            <button
              type="button"
              className="chip"
              data-rem-quick="1h"
              onClick={() => applyTs(Date.now() + 60 * 60 * 1000)}
            >
              <Timer size={12} /> 1 小时后
            </button>
            <button
              type="button"
              className="chip"
              data-rem-quick="tomorrow9"
              onClick={() => applyTs(tomorrowAt(Date.now(), 9, 0))}
            >
              <CalendarDays size={12} /> 明天 09:00
            </button>
            <button
              type="button"
              className="chip"
              data-rem-quick="nextMonday9"
              onClick={() => applyTs(nextMondayAt(Date.now(), 9, 0))}
            >
              <CalendarDays size={12} /> 下周一 09:00
            </button>
          </div>
          <div className={classNames('rem-form-preview', preview.tone === 'ok' && 'ok', preview.tone === 'warn' && 'warn')}>
            <PreviewIcon size={13} />
            <span>{preview.text}</span>
          </div>
        </Field>

        {/* 重复规则 */}
        <Field
          label="重复规则"
          hint={
            form.repeat === 'none'
              ? '只提醒一次；完成后会进入「已完成」，可撤销。'
              : '完成后会自动推进到下一次，不会堆积重复项；也可在列表中「稍后 → 跳过本次」。'
          }
        >
          <Segmented<RepeatRule>
            value={form.repeat}
            onChange={onRepeatChange}
            options={[
              { value: 'none', label: '不重复' },
              { value: 'daily', label: '每天' },
              { value: 'weekly', label: '每周' },
            ]}
          />
        </Field>

        {/* 类型 */}
        <Field label="类型">
          <Segmented<'task' | 'course'>
            value={form.kind}
            onChange={onKindChange}
            options={[
              { value: 'task', label: '任务' },
              { value: 'course', label: '课程' },
            ]}
          />
        </Field>

        {/* 关联课程 */}
        {form.kind === 'course' && (
          <Field
            label="关联课程（可选）"
            hint={
              courses.length === 0 ? (
                <>
                  还没有课程，可先到「课程表」添加。
                  <button type="button" className="rem-link-btn" onClick={onGoTimetable}>
                    去课程表
                  </button>
                </>
              ) : (
                '选择课程后，标题会自动填为课程名，仍可继续修改；关联后列表中会显示课程徽标。'
              )
            }
          >
            <select
              id="rem-course"
              className="select"
              value={form.courseId}
              onChange={(e) => onCourseChange(e.target.value)}
              aria-label="关联课程"
            >
              <option value="">不关联课程（仅标记为课程）</option>
              {danglingCourseId && <option value={danglingCourseId}>（原关联课程已删除）</option>}
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.teacher ? ` · ${c.teacher}` : ''}
                </option>
              ))}
            </select>
            {linkedCourse && (
              <div className="rem-course-info">
                <span
                  className="rem-course-swatch"
                  style={{ background: linkedCourse.color || 'var(--accent)' }}
                  aria-hidden="true"
                />
                <span className="rem-course-name">
                  <GraduationCap size={12} /> {linkedCourse.name}
                </span>
                <span className="rem-course-meta">{courseSummary(linkedCourse)}</span>
              </div>
            )}
          </Field>
        )}

        {/* 备注 */}
        <Field label="备注" hint="选填，例如作业范围、要带的东西、复习要点。">
          <textarea
            id="rem-note"
            className="textarea rem-note-input"
            rows={2}
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            placeholder="补充说明（可选）"
            maxLength={500}
            aria-label="备注"
          />
        </Field>

        {form.repeat !== 'none' && (
          <div className="rem-form-footnote">
            <Repeat size={12} />
            <span>
              重复提醒的「本次」：未到点时为本次时间，已到点时为最近一次到点的时间。完成或跳过后，都会推进到下一次。
            </span>
          </div>
        )}
      </form>
    </Modal>
  );
}
