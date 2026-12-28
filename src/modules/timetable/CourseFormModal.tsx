import { useMemo, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Palette,
  Pencil,
  Save,
  Trash2,
} from 'lucide-react';
import type { Course, Period, WeekParity } from '../../types';
import {
  courseWeekLabel,
  findCourseConflicts,
  overlapWeeksText,
  uid,
} from '../../lib/logic';
import type { Conflict } from '../../lib/logic';
import { ConfirmDialog, Field, Modal, Segmented, classNames } from '../../components/ui';
import {
  COURSE_PALETTE,
  DAY_NAMES,
  DEFAULT_COURSE_COLOR,
  MAX_COURSE_NAME,
  safeCourseColor,
  dayLabel,
  defaultAddPrefill,
  nextPaletteColor,
  normalizeHexColor,
  periodRangeText,
  periodTimeRange,
  weekSummaryLabel,
  type AddPrefill,
} from './timetableUtils';

interface FormState {
  name: string;
  teacher: string;
  location: string;
  day: number;
  startPeriod: number;
  endPeriod: number;
  weeksStart: number;
  weeksEnd: number;
  parity: WeekParity;
  color: string;
  note: string;
}

type FormErrorKey = 'name' | 'day' | 'periods' | 'weeks' | 'color';
type FormErrors = Partial<Record<FormErrorKey, string>>;

export interface CourseFormModalProps {
  editing: Course | null;
  prefill: AddPrefill | null;
  courses: Course[];
  periods: Period[];
  totalWeeks: number;
  showWeekend: boolean;
  now: number;
  onClose: () => void;
  onSaved: (course: Course, mode: 'create' | 'edit', conflictCount: number) => void;
  onDeleted: (course: Course) => void;
}

function buildInitialForm(
  editing: Course | null,
  prefill: AddPrefill | null,
  periods: Period[],
  totalWeeks: number,
  showWeekend: boolean,
  courses: Course[],
  now: number,
): FormState {
  const maxP = Math.max(1, periods.length);
  if (editing) {
    return {
      name: editing.name || '',
      teacher: editing.teacher || '',
      location: editing.location || '',
      day: editing.day >= 1 && editing.day <= 7 ? editing.day : 1,
      startPeriod: Number.isFinite(editing.startPeriod) ? editing.startPeriod : 1,
      endPeriod: Number.isFinite(editing.endPeriod) ? editing.endPeriod : 1,
      weeksStart: Number.isFinite(editing.weeksStart) ? editing.weeksStart : 1,
      weeksEnd: Number.isFinite(editing.weeksEnd) ? editing.weeksEnd : totalWeeks,
      parity: editing.parity === 'odd' || editing.parity === 'even' ? editing.parity : 'all',
      color: safeCourseColor(editing.color),
      note: editing.note || '',
    };
  }
  const fallback = defaultAddPrefill(periods, now, showWeekend);
  const day = prefill?.day && prefill.day >= 1 && prefill.day <= 7 ? prefill.day : fallback.day;
  let start = prefill?.startPeriod ?? fallback.startPeriod;
  start = Math.min(maxP, Math.max(1, start));
  let end = prefill?.endPeriod ?? (prefill?.startPeriod != null ? Math.min(maxP, start + 1) : fallback.endPeriod);
  end = Math.min(maxP, Math.max(start, end));
  return {
    name: '',
    teacher: '',
    location: '',
    day,
    startPeriod: start,
    endPeriod: end,
    weeksStart: 1,
    weeksEnd: Math.max(1, Math.min(totalWeeks, 16)),
    parity: 'all',
    color: nextPaletteColor(courses.map((c) => c.color)),
    note: '',
  };
}

export default function CourseFormModal({
  editing,
  prefill,
  courses,
  periods,
  totalWeeks,
  showWeekend,
  now,
  onClose,
  onSaved,
  onDeleted,
}: CourseFormModalProps) {
  const [form, setForm] = useState<FormState>(() =>
    buildInitialForm(editing, prefill, periods, totalWeeks, showWeekend, courses, now),
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [pending, setPending] = useState<Course | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const maxP = Math.max(1, periods.length);
  // 正常数据下不会超出；这里对异常旧数据做上限保护，避免下拉框渲染过多选项
  const periodOptionMax = Math.min(60, Math.max(maxP, editing?.startPeriod ?? 0, editing?.endPeriod ?? 0, 1));
  const weekOptionMax = Math.min(60, Math.max(totalWeeks, editing?.weeksStart ?? 0, editing?.weeksEnd ?? 0, 1));

  const periodOptions = useMemo(
    () => Array.from({ length: periodOptionMax }, (_, i) => i + 1),
    [periodOptionMax],
  );
  const weekOptions = useMemo(() => Array.from({ length: weekOptionMax }, (_, i) => i + 1), [weekOptionMax]);

  const periodOptionLabel = (n: number): string => {
    const p = periods.find((x) => x.index === n);
    return p ? `第 ${n} 节 · ${p.start}–${p.end}` : `第 ${n} 节（当前无此节次）`;
  };

  const patch = (partial: Partial<FormState>, clear?: FormErrorKey) => {
    setForm((prev) => ({ ...prev, ...partial }));
    if (clear) {
      setErrors((prev) => {
        if (!prev[clear]) return prev;
        const next = { ...prev };
        delete next[clear];
        return next;
      });
    }
  };

  const validate = (): FormErrors => {
    const errs: FormErrors = {};
    const name = form.name.trim();
    if (!name) errs.name = '请填写课程名称';
    else if (name.length > MAX_COURSE_NAME) errs.name = `课程名称最多 ${MAX_COURSE_NAME} 字`;

    if (!Number.isInteger(form.day) || form.day < 1 || form.day > 7) {
      errs.day = '请选择星期（周一至周日）';
    }

    const start = form.startPeriod;
    const end = form.endPeriod;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < 1 || start > maxP || end > maxP) {
      errs.periods = `节次需在当前范围内（第 1–${maxP} 节），请重新选择`;
    } else if (end < start) {
      errs.periods = '结束节不能早于开始节';
    }

    const ws = form.weeksStart;
    const we = form.weeksEnd;
    if (!Number.isInteger(ws) || !Number.isInteger(we) || ws < 1 || we < 1 || ws > weekOptionMax || we > weekOptionMax) {
      errs.weeks = `周次需在当前范围内（第 1–${weekOptionMax} 周）`;
    } else if (we < ws) {
      errs.weeks = '结束周不能早于起始周';
    }

    if (!normalizeHexColor(form.color)) {
      errs.color = '颜色格式不正确，请从色板中选择或重新自定义';
    }
    return errs;
  };

  const buildCandidate = (): Course => ({
    id: editing?.id || uid('c'),
    name: form.name.trim(),
    teacher: form.teacher.trim() || undefined,
    location: form.location.trim() || undefined,
    color: normalizeHexColor(form.color) || DEFAULT_COURSE_COLOR,
    note: form.note.trim() || undefined,
    day: form.day,
    startPeriod: form.startPeriod,
    endPeriod: form.endPeriod,
    weeksStart: form.weeksStart,
    weeksEnd: form.weeksEnd,
    parity: form.parity,
  });

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const candidate = buildCandidate();
    const found = findCourseConflicts(courses, candidate, editing?.id);
    if (found.length > 0) {
      setPending(candidate);
      setConflicts(found);
      return;
    }
    onSaved(candidate, editing ? 'edit' : 'create', 0);
  };

  const cancelConflict = () => {
    setConflicts(null);
    setPending(null);
  };

  const saveDespiteConflict = () => {
    if (!pending) return;
    const count = conflicts?.length ?? 0;
    onSaved(pending, editing ? 'edit' : 'create', count);
    setConflicts(null);
    setPending(null);
  };

  const timeRange = periodTimeRange(periods, form.startPeriod, form.endPeriod);
  const selectedColor = normalizeHexColor(form.color) || DEFAULT_COURSE_COLOR;
  const showWeekendHint = form.day > 5 && !showWeekend;

  return (
    <>
      <Modal
        open={!conflicts && !confirmDelete}
        title={editing ? '编辑课程' : '新增课程'}
        subtitle={editing ? '修改课程信息；保存前会再次检测时间冲突' : '填写课程信息；保存前会自动检测时间冲突'}
        icon={editing ? <Pencil size={17} /> : <CalendarPlus size={17} />}
        onClose={onClose}
        footer={
          <>
            {editing && (
              <button type="button" className="btn danger tt-foot-left" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={14} /> 删除课程
              </button>
            )}
            <button type="button" className="btn ghost" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn primary" onClick={() => handleSubmit()}>
              <Save size={14} /> {editing ? '保存修改' : '保存课程'}
            </button>
          </>
        }
      >
        <form
          id="tt-course-form"
          className="tt-form"
          onSubmit={handleSubmit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          noValidate
        >
          <div className="tt-form-grid">
            <Field label={<>课程名称 <span className="tt-req">*</span></>} style={{ gridColumn: '1 / -1' }}>
              <input
                className={classNames('input', errors.name && 'is-invalid')}
                value={form.name}
                onChange={(e) => patch({ name: e.target.value }, 'name')}
                placeholder="如：高等数学"
                maxLength={MAX_COURSE_NAME}
                autoFocus
                aria-invalid={!!errors.name}
              />
              {errors.name && <div className="tt-field-error">{errors.name}</div>}
            </Field>

            <Field label="教师">
              <input
                className="input"
                value={form.teacher}
                onChange={(e) => patch({ teacher: e.target.value })}
                placeholder="如：李老师（可选）"
                maxLength={40}
              />
            </Field>
            <Field label="地点">
              <input
                className="input"
                value={form.location}
                onChange={(e) => patch({ location: e.target.value })}
                placeholder="如：教三 201（可选）"
                maxLength={60}
              />
            </Field>

            <Field label="星期" style={{ gridColumn: '1 / -1' }}>
              <div className="tt-day-pills" role="group" aria-label="选择星期">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={classNames('tt-day-pill', form.day === d && 'active')}
                    aria-pressed={form.day === d}
                    onClick={() => patch({ day: d }, 'day')}
                  >
                    {DAY_NAMES[d]}
                  </button>
                ))}
              </div>
              {errors.day && <div className="tt-field-error">{errors.day}</div>}
              {showWeekendHint && (
                <div className="hint tt-form-hint">当前隐藏了周末；保存这门周末课程后会自动开启「显示周末」。</div>
              )}
            </Field>

            <Field label="开始节">
              <select
                className={classNames('select', errors.periods && 'is-invalid')}
                value={form.startPeriod}
                onChange={(e) => patch({ startPeriod: Number(e.target.value) }, 'periods')}
                aria-invalid={!!errors.periods}
              >
                {periodOptions.map((n) => (
                  <option key={n} value={n}>
                    {periodOptionLabel(n)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="结束节">
              <select
                className={classNames('select', errors.periods && 'is-invalid')}
                value={form.endPeriod}
                onChange={(e) => patch({ endPeriod: Number(e.target.value) }, 'periods')}
                aria-invalid={!!errors.periods}
              >
                {periodOptions.map((n) => (
                  <option key={n} value={n}>
                    {periodOptionLabel(n)}
                  </option>
                ))}
              </select>
            </Field>
            {errors.periods && (
              <div className="tt-field-error tt-span-2" style={{ gridColumn: '1 / -1' }}>
                <AlertTriangle size={12} /> {errors.periods}
              </div>
            )}

            <Field label="起始周">
              <select
                className={classNames('select', errors.weeks && 'is-invalid')}
                value={form.weeksStart}
                onChange={(e) => patch({ weeksStart: Number(e.target.value) }, 'weeks')}
                aria-invalid={!!errors.weeks}
              >
                {weekOptions.map((w) => (
                  <option key={w} value={w}>
                    第 {w} 周
                  </option>
                ))}
              </select>
            </Field>
            <Field label="结束周">
              <select
                className={classNames('select', errors.weeks && 'is-invalid')}
                value={form.weeksEnd}
                onChange={(e) => patch({ weeksEnd: Number(e.target.value) }, 'weeks')}
                aria-invalid={!!errors.weeks}
              >
                {weekOptions.map((w) => (
                  <option key={w} value={w}>
                    第 {w} 周
                  </option>
                ))}
              </select>
            </Field>
            {errors.weeks && (
              <div className="tt-field-error tt-span-2" style={{ gridColumn: '1 / -1' }}>
                <AlertTriangle size={12} /> {errors.weeks}
              </div>
            )}

            <Field
              label="单双周"
              style={{ gridColumn: '1 / -1' }}
              hint={`当前设置：${weekSummaryLabel({ weeksStart: form.weeksStart, weeksEnd: form.weeksEnd, parity: form.parity })}（可在「课表设置」中调整学期总周数：当前 ${totalWeeks} 周）`}
            >
              <Segmented<WeekParity>
                value={form.parity}
                options={[
                  { value: 'all', label: '每周', title: '每周都上' },
                  { value: 'odd', label: '单周', title: '仅单周（第 1、3、5… 周）' },
                  { value: 'even', label: '双周', title: '仅双周（第 2、4、6… 周）' },
                ]}
                onChange={(v) => patch({ parity: v })}
              />
            </Field>

            <Field label="课程颜色" style={{ gridColumn: '1 / -1' }}>
              <div className="tt-palette" role="group" aria-label="课程颜色">
                {COURSE_PALETTE.map((p) => {
                  const active = p.color.toLowerCase() === selectedColor.toLowerCase();
                  return (
                    <button
                      key={p.color}
                      type="button"
                      className={classNames('tt-swatch', active && 'active')}
                      style={{ background: p.color, '--sw': p.color } as CSSProperties}
                      title={p.name}
                      aria-label={`${p.name} ${p.color}`}
                      aria-pressed={active}
                      onClick={() => patch({ color: p.color }, 'color')}
                    >
                      {active && <Check size={13} strokeWidth={3} />}
                    </button>
                  );
                })}
                <label className="tt-custom-color" title="自定义颜色">
                  <Palette size={14} />
                  <span>自定义</span>
                  <input
                    type="color"
                    value={selectedColor}
                    aria-label="自定义课程颜色"
                    onChange={(e) => patch({ color: normalizeHexColor(e.target.value) || DEFAULT_COURSE_COLOR }, 'color')}
                  />
                  <span className="tt-color-hex">{selectedColor.toUpperCase()}</span>
                </label>
              </div>
              {errors.color && (
                <div className="tt-field-error">
                  <AlertTriangle size={12} /> {errors.color}
                </div>
              )}
            </Field>

            <Field label="备注" style={{ gridColumn: '1 / -1' }}>
              <textarea
                className="textarea tt-note-input"
                value={form.note}
                onChange={(e) => patch({ note: e.target.value })}
                placeholder="如：周三习题课、实验预习要求等（可选）"
                rows={2}
                maxLength={300}
              />
            </Field>
          </div>

          <div className="tt-form-preview">
            <span className="tt-preview-dot" style={{ background: selectedColor }} />
            <span className="tt-preview-label">时间预览</span>
            <span>
              {dayLabel(form.day)} · {periodRangeText(form.startPeriod, form.endPeriod)}
              {timeRange ? `（${timeRange}）` : ''} · {weekSummaryLabel({ weeksStart: form.weeksStart, weeksEnd: form.weeksEnd, parity: form.parity })}
            </span>
            {form.name.trim() && <span className="muted">· {form.name.trim()}</span>}
          </div>
          <div className="hint tt-form-hint" style={{ marginTop: 8 }}>
            提示：同一时段的课程允许并存（冲突时会先提醒确认）；保存前会与现有 {courses.length} 门课程逐一比对。
            {periods.length > 0 && ` 当前课表共 ${periods.length} 节（${periods[0].start}–${periods[periods.length - 1].end}）。`}
          </div>
        </form>
      </Modal>

      {/* 冲突警告对话框 */}
      <Modal
        open={!!conflicts}
        title="检测到课程时间冲突"
        subtitle="请确认是否仍然保存"
        icon={<AlertTriangle size={18} />}
        onClose={cancelConflict}
        footer={
          <>
            <button type="button" className="btn ghost" onClick={cancelConflict} title="取消并返回编辑">
              取消
            </button>
            <button type="button" className="btn primary" onClick={saveDespiteConflict} title="仍然保存：冲突课程将并存显示">
              <AlertTriangle size={14} /> 仍然保存
            </button>
          </>
        }
      >
        {pending && conflicts && (
          <div className="tt-conflict-body">
            <div className="notice warn tt-notice">
              <AlertTriangle size={16} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <div>
                「<b>{pending.name}</b>」与下面 <b>{conflicts.length}</b> 门课程在时间上重叠。继续保存后，冲突课程会在课表中
                <b>并排显示</b>（同一格内同时存在，可分别点击编辑），不会阻止保存。
                <br />
                请确认是否<b>仍然保存</b>；或点击「取消」返回编辑修改时间安排。
              </div>
            </div>

            <div className="tt-conflict-candidate">
              <span className="tt-preview-dot" style={{ background: safeCourseColor(pending.color) }} />
              <span className="tt-conflict-candidate-name">{pending.name}</span>
              <span className="muted small">
                {dayLabel(pending.day)} · {periodRangeText(pending.startPeriod, pending.endPeriod)}
                {periodTimeRange(periods, pending.startPeriod, pending.endPeriod)
                  ? `（${periodTimeRange(periods, pending.startPeriod, pending.endPeriod)}）`
                  : ''}{' '}
                · {courseWeekLabel(pending)}
              </span>
            </div>

            <div className="tt-conflict-list">
              {conflicts.map((c, idx) => (
                <div className="tt-conflict-item" key={`${c.other.id}-${idx}`}>
                  <span className="tt-conflict-dot" style={{ background: safeCourseColor(c.other.color) }} />
                  <div className="grow">
                    <div className="tt-conflict-name">
                      {c.other.name}
                      <span className="badge warn">冲突课程</span>
                    </div>
                    <div className="tt-conflict-meta">
                      <span>
                        <b>星期</b> {dayLabel(c.other.day)}
                      </span>
                      <span>
                        <b>重叠节次</b> {periodRangeText(c.periodStart, c.periodEnd)}
                      </span>
                      <span>
                        <b>重叠周次</b> {overlapWeeksText(c)}
                      </span>
                    </div>
                    <div className="tt-conflict-meta">
                      <span>
                        <b>教室</b> {c.other.location || '未填写'}
                      </span>
                      <span>
                        <b>教师</b> {c.other.teacher || '未填写'}
                      </span>
                      <span>
                        <b>该课程周次</b> {courseWeekLabel(c.other)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="tt-conflict-footnote">
              <AlertTriangle size={13} /> 课程允许并存：仍要保存时，重叠的课程会并排显示在同一格中，都能点击编辑。
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="删除课程"
        message={
          editing ? (
            <>
              确定要删除课程「<b>{editing.name}</b>」吗？
              <br />
              该课程为 {dayLabel(editing.day)} {periodRangeText(editing.startPeriod, editing.endPeriod)} · {courseWeekLabel(editing)}。
              删除后无法撤销，需要重新添加或从备份恢复。
            </>
          ) : (
            ''
          )
        }
        confirmText="删除课程"
        cancelText="取消"
        danger
        onConfirm={() => {
          if (editing) onDeleted(editing);
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  );
}
