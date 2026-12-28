import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Info,
  LocateFixed,
  Plus,
  Settings2,
  Trash2,
} from 'lucide-react';
import type { Course, Period, TimetableSettings } from '../../types';
import { fmtDuration, minutesOf, startOfWeek, uid, weekNumber, ymd } from '../../lib/logic';
import { Field, Modal, Switch, classNames } from '../../components/ui';
import {
  MAX_TOTAL_WEEKS,
  MIN_TOTAL_WEEKS,
  addMinutes,
  effectiveSemesterStart,
  isHm,
  normalizeSemesterStart,
} from './timetableUtils';

export interface TimetableSettingsModalProps {
  timetable: TimetableSettings;
  /** 规整后的当前节次（用于打开弹窗时初始化） */
  periods: Period[];
  /** 生效中的总周数 */
  totalWeeks: number;
  courses: Course[];
  now: number;
  onClose: () => void;
  onSave: (next: TimetableSettings, info: { affectedCourses: number }) => void;
}

interface PeriodDraft {
  id: string;
  start: string;
  end: string;
}

interface SettingsErrors {
  date?: string;
  total?: string;
  periods?: Record<string, string>;
}

function validatePeriods(draft: PeriodDraft[]): Record<string, string> {
  const errs: Record<string, string> = {};
  if (draft.length === 0) return errs;
  let prevEnd: number | null = null;
  let prevLabel = '';
  draft.forEach((p, i) => {
    const label = `第 ${i + 1} 节`;
    const startOk = isHm(p.start);
    const endOk = isHm(p.end);
    if (!startOk) {
      errs[p.id] = `${label}：请填写有效的开始时间（HH:MM）`;
    } else if (!endOk) {
      errs[p.id] = `${label}：请填写有效的结束时间（HH:MM）`;
    } else if (minutesOf(p.end) <= minutesOf(p.start)) {
      errs[p.id] = `${label}：结束时间需晚于开始时间`;
    } else if (prevEnd != null && minutesOf(p.start) < prevEnd) {
      errs[p.id] = `${label}：开始时间不能早于${prevLabel}的结束时间`;
    }
    if (endOk) {
      prevEnd = minutesOf(p.end);
      prevLabel = label;
    } else {
      prevEnd = null;
      prevLabel = label;
    }
  });
  return errs;
}

export default function TimetableSettingsModal({
  timetable,
  periods,
  totalWeeks,
  courses,
  now,
  onClose,
  onSave,
}: TimetableSettingsModalProps) {
  const [startDate, setStartDate] = useState<string>(() => effectiveSemesterStart(timetable.semesterStart, now));
  const [totalInput, setTotalInput] = useState<string>(() => String(totalWeeks));
  const [showWeekend, setShowWeekend] = useState<boolean>(() => timetable.showWeekend !== false);
  const [draft, setDraft] = useState<PeriodDraft[]>(() =>
    periods.map((p) => ({ id: uid('p'), start: p.start, end: p.end })),
  );
  const [errors, setErrors] = useState<SettingsErrors>({});
  const listEndRef = useRef<HTMLDivElement | null>(null);

  /* ---------- 校验与预览 ---------- */
  const previewStart = normalizeSemesterStart(startDate);
  const totalTrim = totalInput.trim();
  const totalNum = /^\d+$/.test(totalTrim) ? Number(totalTrim) : NaN;
  const totalValid = Number.isInteger(totalNum) && totalNum >= MIN_TOTAL_WEEKS && totalNum <= MAX_TOTAL_WEEKS;

  let previewText: string;
  if (!previewStart) {
    previewText = '请选择学期开始日期后查看周次预览。';
  } else if (!totalValid) {
    previewText = `第 1 周从 ${previewStart}（周一）开始；请填写 ${MIN_TOTAL_WEEKS}–${MAX_TOTAL_WEEKS} 的总周数。`;
  } else {
    const w = weekNumber(previewStart, now);
    const state = w < 1 ? '尚未开学' : w > totalNum ? '已超出本学期周数' : `是第 ${w} 周`;
    previewText = `第 1 周从 ${previewStart}（周一）开始，共 ${totalNum} 周；按当前设置，今天${state}。`;
  }

  const newCount = draft.length;
  const affectedList = courses.filter(
    (c) => c.startPeriod > newCount || c.endPeriod > newCount || c.startPeriod < 1 || c.endPeriod < 1,
  );
  const affectedNames =
    affectedList.length > 0
      ? affectedList
          .slice(0, 3)
          .map((c) => `「${c.name}」`)
          .join('、') + (affectedList.length > 3 ? ' 等' : '')
      : '';

  const periodErrors = validatePeriods(draft);

  /* ---------- 交互 ---------- */
  const clearError = (key: 'date' | 'total') => {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const updatePeriod = (id: string, field: 'start' | 'end', value: string) => {
    setDraft((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
    setErrors((prev) => {
      if (!prev.periods || !prev.periods[id]) return prev;
      const next = { ...prev.periods };
      delete next[id];
      return { ...prev, periods: next };
    });
  };

  const removePeriod = (id: string) => {
    setDraft((prev) => (prev.length <= 1 ? prev : prev.filter((p) => p.id !== id)));
    setErrors((prev) => {
      if (!prev.periods) return prev;
      const next = { ...prev.periods };
      delete next[id];
      return { ...prev, periods: next };
    });
  };

  const addPeriod = () => {
    setDraft((prev) => {
      const last = prev[prev.length - 1];
      let start = '08:00';
      let end = '08:45';
      if (last) {
        start = isHm(last.end) ? addMinutes(last.end, 10) : '08:00';
        end = addMinutes(start, 45);
      }
      return [...prev, { id: uid('p'), start, end }];
    });
    window.setTimeout(() => {
      listEndRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 50);
  };

  const useThisMonday = () => {
    setStartDate(ymd(startOfWeek(now)));
    clearError('date');
  };

  const handleSave = () => {
    const dateErr = previewStart ? undefined : '请选择合法的学期开始日期（YYYY-MM-DD）';
    let totalErr: string | undefined;
    if (!/^\d+$/.test(totalTrim) || !Number.isInteger(totalNum) || totalNum < MIN_TOTAL_WEEKS || totalNum > MAX_TOTAL_WEEKS) {
      totalErr = `总周数需为 ${MIN_TOTAL_WEEKS}–${MAX_TOTAL_WEEKS} 的整数`;
    }
    const hasPeriodErr = Object.keys(periodErrors).length > 0;
    if (dateErr || totalErr || hasPeriodErr || draft.length === 0) {
      setErrors({ date: dateErr, total: totalErr, periods: periodErrors });
      return;
    }
    const safeStart = previewStart as string;
    const nextPeriods: Period[] = draft.map((p, i) => ({
      index: i + 1,
      start: p.start.trim(),
      end: p.end.trim(),
    }));
    const next: TimetableSettings = {
      periods: nextPeriods,
      semesterStart: safeStart,
      totalWeeks: totalNum,
      showWeekend,
    };
    onSave(next, { affectedCourses: affectedList.length });
  };

  const periodErrorCount = Object.keys(periodErrors).length;

  const content = (
    <div className="tt-form tt-settings-form">
      <div className="tt-settings-grid">
        <Field
          label="学期开始日期（第 1 周）"
          hint="以周一为一周的开始；如果选择非周一，会自动对齐到该日期所在周的周一。"
        >
          <div className="tt-start-edit">
            <input
              type="date"
              className={classNames('input', errors.date && 'is-invalid')}
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                clearError('date');
              }}
              aria-label="学期开始日期"
              aria-invalid={!!errors.date}
            />
            <button type="button" className="btn sm" onClick={useThisMonday} title="把学期开始设为本周一">
              <LocateFixed size={13} /> 本周一
            </button>
          </div>
          {errors.date && (
            <div className="tt-field-error">
              <AlertTriangle size={12} /> {errors.date}
            </div>
          )}
        </Field>

        <Field
          label="学期总周数"
          hint={`范围 ${MIN_TOTAL_WEEKS}–${MAX_TOTAL_WEEKS} 周；顶部周次选择与课程周次范围都以此为准。`}
        >
          <div className="tt-total-edit">
            <input
              type="number"
              className={classNames('input', errors.total && 'is-invalid')}
              min={MIN_TOTAL_WEEKS}
              max={MAX_TOTAL_WEEKS}
              step={1}
              value={totalInput}
              onChange={(e) => {
                setTotalInput(e.target.value);
                clearError('total');
              }}
              aria-label="学期总周数"
              aria-invalid={!!errors.total}
            />
            <span className="muted small">周</span>
          </div>
          {errors.total && (
            <div className="tt-field-error">
              <AlertTriangle size={12} /> {errors.total}
            </div>
          )}
        </Field>

        <div style={{ gridColumn: '1 / -1' }}>
          <Switch
            checked={showWeekend}
            onChange={setShowWeekend}
            label="显示周末（周六、周日）"
            desc="关闭后课表只显示周一至周五；周末课程仍会保留，可随时重新显示。"
          />
        </div>
      </div>

      <div className="tt-settings-preview">
        <Info size={14} />
        <span>{previewText}</span>
      </div>

      <div className="tt-period-section">
        <div className="tt-period-head">
          <div className="grow">
            <div className="tt-section-label">
              <Clock size={14} /> 节次与时间
            </div>
            <div className="hint">
              共 {draft.length} 节，按顺序自动编号。删除中间节次后，其后的节次序号会前移，已排课程会跟随节次序号；删除末尾节次可能使部分课程超出范围。
            </div>
          </div>
          <button type="button" className="btn sm" onClick={addPeriod}>
            <Plus size={13} /> 添加节次
          </button>
        </div>

        <div className="tt-period-list">
          {draft.map((p, i) => {
            const rowErr = periodErrors[p.id];
            const startOk = isHm(p.start);
            const endOk = isHm(p.end);
            const dur = startOk && endOk && minutesOf(p.end) > minutesOf(p.start)
              ? fmtDuration(minutesOf(p.end) - minutesOf(p.start))
              : '—';
            return (
              <div key={p.id} className="tt-period-item">
                <div className={classNames('tt-period-row', rowErr && 'is-error')}>
                  <span className="tt-period-row-no">
                    <b>{i + 1}</b>
                    <span className="muted">节</span>
                  </span>
                  <input
                    type="time"
                    className="tt-time-input"
                    value={p.start}
                    onChange={(e) => updatePeriod(p.id, 'start', e.target.value)}
                    aria-label={`第 ${i + 1} 节开始时间`}
                    aria-invalid={!!rowErr}
                  />
                  <span className="tt-time-sep">–</span>
                  <input
                    type="time"
                    className="tt-time-input"
                    value={p.end}
                    onChange={(e) => updatePeriod(p.id, 'end', e.target.value)}
                    aria-label={`第 ${i + 1} 节结束时间`}
                    aria-invalid={!!rowErr}
                  />
                  <span className="tt-period-dur" title="单节时长">
                    {dur}
                  </span>
                  <button
                    type="button"
                    className="icon-btn sm danger"
                    onClick={() => removePeriod(p.id)}
                    disabled={draft.length <= 1}
                    title={draft.length <= 1 ? '至少保留一节' : `删除第 ${i + 1} 节`}
                    aria-label={`删除第 ${i + 1} 节`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                {rowErr && (
                  <div className="tt-field-error tt-period-row-error">
                    <AlertTriangle size={12} /> {rowErr}
                  </div>
                )}
              </div>
            );
          })}
          <div ref={listEndRef} />
        </div>

        {periodErrorCount > 0 && (
          <div className="notice warn tt-notice" style={{ marginTop: 10 }}>
            <AlertTriangle size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
            <div>
              有 <b>{periodErrorCount}</b> 处节次时间需要修正，请检查标红的行：{Object.values(periodErrors)[0]}
            </div>
          </div>
        )}
        <div className="hint tt-period-tip">
          时间格式为 HH:MM（24 小时制）；每节结束时间需晚于开始时间，相邻节次的开始时间不能早于上一节的结束时间（可相等）。
        </div>
      </div>

      {affectedList.length > 0 && (
        <div className="notice warn tt-notice" style={{ marginTop: 12 }}>
          <AlertTriangle size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
          <div>
            保存后，有 <b>{affectedList.length}</b> 门课程引用了被移除的节次（超出第 1–{draft.length} 节）
            {affectedNames ? `：${affectedNames}` : ''}。这些课程可能无法在课表中完整显示，可稍后到课表中编辑它们，或恢复节次。
          </div>
        </div>
      )}
    </div>
  );

  return (
    <Modal
      open
      title="课表设置"
      subtitle="节次与时间 · 学期开始日期 · 总周数 · 周末显示"
      icon={<Settings2 size={17} />}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn primary" onClick={handleSave}>
            <Settings2 size={14} /> 保存设置
          </button>
        </>
      }
    >
      {content}
    </Modal>
  );
}
