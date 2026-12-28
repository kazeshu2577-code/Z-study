import { useCallback,useEffect,useMemo,useState } from 'react';
import type { ChangeEvent } from 'react';
import {
AlertTriangle,
ArrowDownUp,
CalendarDays,
CalendarRange,
ChevronLeft,
ChevronRight,
Eye,
EyeOff,
Info,
LocateFixed,
MousePointerClick,
Pencil,
Plus,
RotateCcw,
Settings2,
SlidersHorizontal,
Upload,
} from 'lucide-react';
import type { Course,Period,TimetableSettings } from '../../types';
import {
courseOccursInWeek,
defaultTimetableSettings,
minutesOf,weekNumber,
weekdayIndex
} from '../../lib/logic';
import { useNow } from '../../lib/hooks';
import { useApp } from '../../state/store';
import { ConfirmDialog,EmptyState,Switch,classNames,useOutsideClick } from '../../components/ui';
import TimetableGrid from './TimetableGrid';
import CourseFormModal from './CourseFormModal';
import TimetableSettingsModal from './TimetableSettingsModal';
import ImportExportModal from './ImportExportModal';
import NextClassBanner from './NextClassBanner';
import type { ActualFormat } from './courseIO';
import type { PeriodTime } from './jwImport';
import {
MAX_TOTAL_WEEKS,
clampWeek,
currentWeekInfo,
effectiveSemesterStart,
nearestOccurringWeek,
normalizePeriods,
normalizeSemesterStart,
normalizeTotalWeeks,
weekRangeLabel,
weekStartTs,
type AddPrefill,
} from './timetableUtils';
import './timetable.css';

const SHOW_WEEKS_KEY = 'qj.timetable.showWeeks';

interface CourseModalState {
  editing: Course | null;
  prefill: AddPrefill | null;
  nonce: number;
}

export default function TimetableView() {
  const data = useApp((s) => s.data);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);
  const now = useNow(30000);

  const ttRaw = data.settings.timetable;
  const courses = data.courses;

  const periods = useMemo(() => normalizePeriods(ttRaw.periods), [ttRaw.periods]);
  const totalWeeks = useMemo(() => normalizeTotalWeeks(ttRaw.totalWeeks), [ttRaw.totalWeeks]);
  const effectiveStart = useMemo(() => effectiveSemesterStart(ttRaw.semesterStart, now), [ttRaw.semesterStart, now]);
  const showWeekend = ttRaw.showWeekend !== false;

  const weekInfo = useMemo(() => currentWeekInfo(effectiveStart, now, totalWeeks), [effectiveStart, now, totalWeeks]);
  const rawCurrentWeek = weekInfo.raw;
  const currentWeek = weekInfo.clamped;
  const inTerm = weekInfo.inTerm;

  const [selectedWeek, setSelectedWeek] = useState<number>(() => currentWeek);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [showWeeks, setShowWeeks] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SHOW_WEEKS_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [courseModal, setCourseModal] = useState<CourseModalState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ieOpen, setIeOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const displayRef = useOutsideClick<HTMLDivElement>(() => setDisplayOpen(false));

  /* 总周数变化时夹紧所选周 */
  useEffect(() => {
    setSelectedWeek((w) => clampWeek(w, totalWeeks));
  }, [totalWeeks]);

  /* 首页快捷操作：qj:add-course 打开新增弹窗 */
  const openAdd = useCallback((prefill?: AddPrefill | null) => {
    setDisplayOpen(false);
    setCourseModal((prev) => ({ editing: null, prefill: prefill ?? null, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    const handler = () => openAdd(null);
    window.addEventListener('qj:add-course', handler);
    return () => window.removeEventListener('qj:add-course', handler);
  }, [openAdd]);

  /* 供设置模块「跳到课程表设置」使用（可选事件；不触发也不影响） */
  useEffect(() => {
    const openSettings = () => {
      setDisplayOpen(false);
      setSettingsOpen(true);
    };
    window.addEventListener('qj:timetable-settings', openSettings);
    return () => window.removeEventListener('qj:timetable-settings', openSettings);
  }, []);

  useEffect(() => {
    if (!displayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDisplayOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [displayOpen]);

  const openEdit = useCallback((course: Course) => {
    setDisplayOpen(false);
    setCourseModal((prev) => ({ editing: course, prefill: null, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  /* ---------------- 派生数据 ---------------- */

  const isRealCurrentWeek = inTerm && selectedWeek === rawCurrentWeek;
  const termLabel = rawCurrentWeek < 1 ? '尚未开学' : rawCurrentWeek > totalWeeks ? '学期已结束' : '';
  const today = weekdayIndex(now);
  const todayVisible = showWeekend || today <= 5;

  const weekStart = useMemo(() => weekStartTs(effectiveStart, selectedWeek), [effectiveStart, selectedWeek]);
  const weekRange = useMemo(() => weekRangeLabel(weekStart), [weekStart]);
  const weekOptions = useMemo(() => Array.from({ length: totalWeeks }, (_, i) => i + 1), [totalWeeks]);

  const weekCourses = useMemo(
    () => courses.filter((c) => courseOccursInWeek(c, selectedWeek)),
    [courses, selectedWeek],
  );

  const todayCount = useMemo(
    () => (isRealCurrentWeek && todayVisible ? weekCourses.filter((c) => c.day === today).length : 0),
    [isRealCurrentWeek, todayVisible, weekCourses, today],
  );

  const hiddenWeekendCount = useMemo(
    () => (showWeekend ? 0 : weekCourses.filter((c) => c.day === 6 || c.day === 7).length),
    [showWeekend, weekCourses],
  );

  const problemCourses = useMemo(
    () =>
      weekCourses.filter(
        (c) =>
          c.day < 1 ||
          c.day > 7 ||
          c.startPeriod < 1 ||
          c.startPeriod > periods.length ||
          c.endPeriod > periods.length ||
          c.endPeriod < c.startPeriod,
      ),
    [weekCourses, periods.length],
  );

  const termSummary = inTerm
    ? `当前第 ${rawCurrentWeek} 教学周`
    : rawCurrentWeek < 1
      ? '尚未开学'
      : `学期已结束（共 ${totalWeeks} 周）`;

  /* ---------------- 周次切换 ---------------- */

  const goPrev = () => setSelectedWeek((w) => clampWeek(w - 1, totalWeeks));
  const goNext = () => setSelectedWeek((w) => clampWeek(w + 1, totalWeeks));

  const goCurrent = () => {
    setSelectedWeek(currentWeek);
    if (!inTerm) {
      toast(
        rawCurrentWeek < 1
          ? `尚未开学，已定位到第 1 周（第 1 周从 ${effectiveStart} 开始）`
          : `学期已结束，已定位到第 ${totalWeeks} 周`,
        'info',
      );
    }
  };

  const handleWeekSelect = (e: ChangeEvent<HTMLSelectElement>) => {
    const w = Number(e.target.value);
    if (Number.isFinite(w)) setSelectedWeek(clampWeek(w, totalWeeks));
  };

  /* ---------------- 学期开始日期（工具条直接编辑） ---------------- */

  const handleStartChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!raw) return;
    const norm = normalizeSemesterStart(raw);
    if (!norm) {
      toast('日期格式不正确，请重新选择', 'error');
      return;
    }
    if (ttRaw.semesterStart !== norm) {
      updateData((d) => {
        d.settings.timetable.semesterStart = norm;
      });
    }
    const curRaw = weekNumber(norm, now);
    setSelectedWeek(clampWeek(curRaw, totalWeeks));
    if (curRaw < 1) {
      toast(`学期开始已设为 ${norm}（周一），当前尚未开学`, 'success');
    } else if (curRaw > totalWeeks) {
      toast(`学期开始已设为 ${norm}（周一），当前已超出本学期 ${totalWeeks} 周`, 'success');
    } else {
      toast(`学期开始已设为 ${norm}（周一），当前为第 ${curRaw} 周`, 'success');
    }
  };

  /* ---------------- 显示设置 ---------------- */

  const handleShowWeekend = (v: boolean) => {
    if (v === showWeekend) return;
    updateData((d) => {
      d.settings.timetable.showWeekend = v;
    });
    toast(v ? '已显示周末' : '已隐藏周末（周末课程仍会保留）', 'info');
  };

  const handleShowWeeks = (v: boolean) => {
    setShowWeeks(v);
    try {
      localStorage.setItem(SHOW_WEEKS_KEY, v ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  /* ---------------- 课程保存 / 删除 ---------------- */

  const handleCourseSaved = (course: Course, mode: 'create' | 'edit', conflictCount: number) => {
    const wasWeekendHidden = !showWeekend && course.day > 5;
    updateData((d) => {
      const idx = d.courses.findIndex((c) => c.id === course.id);
      if (idx >= 0) d.courses[idx] = course;
      else d.courses.push(course);
      if (wasWeekendHidden) d.settings.timetable.showWeekend = true;
    });

    // 如果保存后的课程在所选周不出现，切到最近的、它能出现的周，避免“保存后看不到”
    let switchedTo: number | null = null;
    let outOfTerm = false;
    if (!courseOccursInWeek(course, selectedWeek)) {
      const best = nearestOccurringWeek(course, selectedWeek, totalWeeks);
      if (best != null && best !== selectedWeek) {
        switchedTo = best;
        setSelectedWeek(best);
      } else if (best == null) {
        outOfTerm = true;
      }
    }

    const parts: string[] = [
      mode === 'create' ? `已添加课程「${course.name}」` : `已更新课程「${course.name}」`,
    ];
    if (conflictCount > 0) parts.push(`保留 ${conflictCount} 处时间冲突`);
    if (wasWeekendHidden) parts.push('已自动开启周末显示');
    if (switchedTo != null) parts.push(`已切换到第 ${switchedTo} 周`);
    if (outOfTerm) parts.push('该课程周次超出当前学期总周数，暂不会显示；可在「课表设置」中调整总周数');
    toast(parts.join('；'), conflictCount > 0 ? 'warning' : 'success');
    setCourseModal(null);
  };

  const handleCourseDeleted = (course: Course) => {
    updateData((d) => {
      d.courses = d.courses.filter((c) => c.id !== course.id);
    });
    toast(`已删除课程「${course.name}」`, 'success');
    setCourseModal(null);
  };

  /* ---------------- 课表设置保存 ---------------- */

  const handleSettingsSave = (next: TimetableSettings, info: { affectedCourses: number }) => {
    const startChanged = effectiveStart !== next.semesterStart;
    const totalChanged = totalWeeks !== next.totalWeeks;
    updateData((d) => {
      d.settings.timetable = next;
    });
    setSettingsOpen(false);

    const affected = info.affectedCourses;
    if (startChanged) {
      const raw = weekNumber(next.semesterStart, now);
      setSelectedWeek(clampWeek(raw, next.totalWeeks));
      if (affected > 0) {
        toast(`课表设置已保存；有 ${affected} 门课程引用了已移除的节次，请到课表中调整`, 'warning');
      } else if (raw < 1) {
        toast(`课表设置已保存；当前尚未开学（第 1 周从 ${next.semesterStart} 开始）`, 'success');
      } else if (raw > next.totalWeeks) {
        toast(`课表设置已保存；当前已超出本学期 ${next.totalWeeks} 周`, 'success');
      } else {
        toast(`课表设置已保存，已定位到当前第 ${raw} 周`, 'success');
      }
      return;
    }
    if (totalChanged) {
      setSelectedWeek((w) => clampWeek(w, next.totalWeeks));
    }
    if (affected > 0) {
      toast(`课表设置已保存；有 ${affected} 门课程引用了已移除的节次，请到课表中调整`, 'warning');
    } else {
      toast('课表设置已保存', 'success');
    }
  };

  /* ---------------- 导入 ---------------- */

  const handleImport = (
    items: Course[],
    meta: { skipped: number; maxWeek: number; format: ActualFormat; autoPeriods?: PeriodTime[] },
  ) => {
    if (items.length === 0) return;
    const extended = meta.maxWeek > totalWeeks;
    const nextTotal = Math.min(MAX_TOTAL_WEEKS, Math.max(totalWeeks, meta.maxWeek));
    // 教务系统行标题里的上下课时间（如 08:30–09:15）→ 自动写回「课表设置 → 节次时间」
    const auto = meta.autoPeriods || [];
    let nextPeriods: Period[] | null = null;
    let timeChanged = 0;
    if (auto.length > 0) {
      const byIndex = new Map(auto.map((p) => [p.index, p]));
      const maxIdx = Math.max(periods.length, ...auto.map((p) => p.index));
      const candidate: Period[] = Array.from({ length: maxIdx }, (_, i) => {
        const old = periods[i] || { index: i + 1, start: '08:00', end: '08:45' };
        const ov = byIndex.get(i + 1);
        return ov ? { index: i + 1, start: ov.start, end: ov.end } : { index: i + 1, start: old.start, end: old.end };
      });
      let clockOk = true;
      for (let i = 0; i < candidate.length; i += 1) {
        const p = candidate[i];
        if (!/^\d{2}:\d{2}$/.test(p.start) || !/^\d{2}:\d{2}$/.test(p.end) || minutesOf(p.end) <= minutesOf(p.start)) { clockOk = false; break; }
        if (i > 0 && minutesOf(p.start) < minutesOf(candidate[i - 1].end)) { clockOk = false; break; }
      }
      if (clockOk) {
        timeChanged = candidate.filter((p, i) => !periods[i] || periods[i].start !== p.start || periods[i].end !== p.end).length;
        nextPeriods = candidate;
      }
    }
    updateData((d) => {
      d.courses.push(...items.map((c) => ({ ...c })));
      const cur = normalizeTotalWeeks(d.settings.timetable.totalWeeks);
      if (meta.maxWeek > cur) d.settings.timetable.totalWeeks = Math.min(MAX_TOTAL_WEEKS, meta.maxWeek);
      if (nextPeriods) d.settings.timetable.periods = nextPeriods;
    });
    const parts = [`已导入 ${items.length} 门课程`];
    if (timeChanged > 0) parts.push(`已按教务系统时间更新 ${timeChanged} 个节次时间`);
    if (meta.skipped > 0) parts.push(`跳过 ${meta.skipped} 门冲突课程`);
    if (extended) parts.push(`学期总周数已扩展为 ${nextTotal} 周`);
    // 若当前所选周本来没有课、导入的课程也不在本周出现，则跳到最近的出现周，避免“导入后看不到”
    const existingInSelected = courses.some((c) => courseOccursInWeek(c, selectedWeek));
    const importedInSelected = items.some((c) => courseOccursInWeek(c, selectedWeek));
    if (!existingInSelected && !importedInSelected) {
      const first = items[0];
      const best = nearestOccurringWeek(first, selectedWeek, nextTotal);
      if (best != null && best !== selectedWeek) {
        setSelectedWeek(best);
        parts.push(`已切换到第 ${best} 周`);
      }
    }
    toast(parts.join('，'), 'success');
    setIeOpen(false);
  };

  /* ---------------- 一键恢复初始状态 ---------------- */

  const resetTimetable = () => {
    updateData((d) => {
      d.courses = [];
      d.settings.timetable = defaultTimetableSettings();
    });
    try {
      localStorage.setItem(SHOW_WEEKS_KEY, '1');
    } catch {
      /* ignore */
    }
    setShowWeeks(true);
    setSelectedWeek(1);
    setDisplayOpen(false);
    setSettingsOpen(false);
    setIeOpen(false);
    setResetOpen(false);
    toast('课表已恢复初始状态：课程已清空，课表设置已恢复默认', 'success');
  };

  /* ---------------- 渲染 ---------------- */

  return (
    <div className="page tt-page">
      <div className="page-head">
        <div>
          <h2 className="page-title">课程表</h2>
          <div className="page-sub">
            {termSummary} · 共 {courses.length} 门课程 · 学期开始 {effectiveStart}（周一）
          </div>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setDisplayOpen(false);
              setIeOpen(true);
            }}
          >
            <ArrowDownUp size={15} /> 导入 / 导出
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setDisplayOpen(false);
              setSettingsOpen(true);
            }}
          >
            <Settings2 size={15} /> 课表设置
          </button>
          <button type="button" className="btn" onClick={() => setResetOpen(true)} title="清空全部课程并把课表设置恢复为初始默认">
            <RotateCcw size={15} /> 恢复初始状态
          </button>
          <button type="button" className="btn primary" onClick={() => openAdd(null)}>
            <Plus size={15} /> 新增课程
          </button>
        </div>
      </div>

      <NextClassBanner />

      {/* 工具条：周次切换 + 学期开始日期 + 显示设置 */}
      <section className="card tt-toolbar" aria-label="周次与显示设置">
        <div className="tt-week-nav">
          <button
            type="button"
            className="icon-btn tt-nav-btn"
            onClick={goPrev}
            disabled={selectedWeek <= 1}
            title="上一周"
            aria-label="上一周"
          >
            <ChevronLeft size={17} />
          </button>
          <div className="tt-week-info">
            <div className="tt-week-title">
              <span className="serif">第 {selectedWeek} 周</span>
              {isRealCurrentWeek ? (
                <span className="badge accent">本周</span>
              ) : termLabel ? (
                <span className="badge warn">{termLabel}</span>
              ) : (
                <span className="badge">非本周</span>
              )}
            </div>
            <div className="tt-week-sub">
              {weekRange} · {weekCourses.length} 门课
              {isRealCurrentWeek && todayVisible ? (todayCount > 0 ? ` · 今日 ${todayCount} 门` : ' · 今日无课') : ''}
            </div>
          </div>
          <button
            type="button"
            className="icon-btn tt-nav-btn"
            onClick={goNext}
            disabled={selectedWeek >= totalWeeks}
            title="下一周"
            aria-label="下一周"
          >
            <ChevronRight size={17} />
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={goCurrent}
            disabled={selectedWeek === currentWeek}
            title={inTerm ? `回到当前第 ${currentWeek} 周` : '回到当前周（已按学期范围定位）'}
          >
            <LocateFixed size={13} /> 回到本周
          </button>
          <select
            className="select tt-week-select"
            value={selectedWeek}
            onChange={handleWeekSelect}
            aria-label="选择周次"
            title="直接选择周次（1–总周数）"
          >
            {weekOptions.map((w) => (
              <option key={w} value={w}>
                第 {w} 周
              </option>
            ))}
          </select>
        </div>

        <div className="tt-toolbar-right">
          <label className="tt-start-field" title="学期开始日期（第 1 周周一，周一起算）；修改后周次会重新计算">
            <CalendarRange size={15} />
            <span className="tt-start-label">开学日期</span>
            <input
              type="date"
              className="tt-date-input"
              value={effectiveStart}
              onChange={handleStartChange}
              aria-label="学期开始日期"
            />
          </label>

          <div className="tt-display-wrap" ref={displayRef}>
            <button
              type="button"
              className={classNames('btn sm ghost tt-display-btn', displayOpen && 'is-open')}
              onClick={() => setDisplayOpen((o) => !o)}
              aria-haspopup="dialog"
              aria-expanded={displayOpen}
              title="显示设置"
            >
              <SlidersHorizontal size={14} /> 显示设置
            </button>
            {displayOpen && (
              <div className="tt-popover" role="dialog" aria-label="显示设置">
                <div className="tt-popover-title">
                  <SlidersHorizontal size={13} /> 显示设置
                </div>
                <Switch
                  checked={showWeekend}
                  onChange={handleShowWeekend}
                  label="显示周末"
                  desc="在网格中显示周六、周日两列"
                />
                <Switch
                  checked={showWeeks}
                  onChange={handleShowWeeks}
                  label="卡片显示周次"
                  desc="在课程卡片底部显示周次范围与单双周"
                />
                <button
                  type="button"
                  className="tt-link-btn"
                  onClick={() => {
                    setDisplayOpen(false);
                    setSettingsOpen(true);
                  }}
                >
                  <Settings2 size={13} /> 更多课表设置（节次、总周数、学期开始）
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 提示条 */}
      {courses.length > 0 && (hiddenWeekendCount > 0 || problemCourses.length > 0 || weekCourses.length === 0) && (
        <div className="tt-notices">
          {hiddenWeekendCount > 0 && (
            <div className="notice tt-notice">
              <EyeOff size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <div>
                当前隐藏了周末，第 {selectedWeek} 周有 <b>{hiddenWeekendCount}</b> 门周末课程未显示。
              </div>
              <button type="button" className="btn sm" onClick={() => handleShowWeekend(true)}>
                <Eye size={13} /> 显示周末
              </button>
            </div>
          )}
          {problemCourses.length > 0 && (
            <div className="notice warn tt-notice">
              <AlertTriangle size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <div>
                有 <b>{problemCourses.length}</b> 门课程的节次或星期超出了当前设置（共 {periods.length} 节），无法完整显示。
              </div>
              <button type="button" className="btn sm" onClick={() => setSettingsOpen(true)}>
                <Settings2 size={13} /> 调整节次
              </button>
            </div>
          )}
          {weekCourses.length === 0 && (
            <div className="notice accent tt-notice">
              <Info size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <div>第 {selectedWeek} 周没有课程安排。可以点击空白格快速添加，或切换到其他周查看。</div>
              <div className="tt-notice-actions">
                {selectedWeek !== currentWeek && (
                  <button type="button" className="btn sm" onClick={goCurrent}>
                    <LocateFixed size={13} /> 回到本周
                  </button>
                )}
                <button type="button" className="btn sm" onClick={() => openAdd(null)}>
                  <Plus size={13} /> 新增课程
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 空状态 / 周课表 */}
      {courses.length === 0 ? (
        <section className="card tt-empty-card">
          <EmptyState
            icon={<CalendarDays size={24} />}
            title="课表还是空的"
            desc="添加第一门课程，或导入已有的 JSON / CSV 课表文件。"
            action={
              <div className="tt-empty-actions">
                <button type="button" className="btn primary" onClick={() => openAdd(null)}>
                  <Plus size={15} /> 新增课程
                </button>
                <button type="button" className="btn" onClick={() => setIeOpen(true)}>
                  <Upload size={15} /> 导入课表
                </button>
              </div>
            }
          />
        </section>
      ) : (
        <section className="card tt-board" aria-label="周课表">
          <div className="tt-board-scroll">
            <TimetableGrid
              periods={periods}
              weekCourses={weekCourses}
              selectedWeek={selectedWeek}
              weekStart={weekStart}
              showWeekend={showWeekend}
              showWeeks={showWeeks}
              isRealCurrentWeek={isRealCurrentWeek}
              now={now}
              onEdit={openEdit}
              onAddAt={(day, startPeriod) => openAdd({ day, startPeriod })}
            />
          </div>
          <div className="tt-board-foot">
            <span>
              <MousePointerClick size={12} /> 点击空白格快速添加
            </span>
            <span>
              <Pencil size={12} /> 点击课程卡片编辑 / 删除
            </span>
            <span>
              <AlertTriangle size={12} /> 冲突课程并排显示
            </span>
            <span className="grow" />
            <span className="tt-board-count">
              第 {selectedWeek} 周 · {weekCourses.length} 门课
            </span>
          </div>
        </section>
      )}

      {/* 弹窗 */}
      {courseModal && (
        <CourseFormModal
          key={courseModal.nonce}
          editing={courseModal.editing}
          prefill={courseModal.prefill}
          courses={courses}
          periods={periods}
          totalWeeks={totalWeeks}
          showWeekend={showWeekend}
          now={now}
          onClose={() => setCourseModal(null)}
          onSaved={handleCourseSaved}
          onDeleted={handleCourseDeleted}
        />
      )}
      {settingsOpen && (
        <TimetableSettingsModal
          timetable={ttRaw}
          periods={periods}
          totalWeeks={totalWeeks}
          courses={courses}
          now={now}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSettingsSave}
        />
      )}
      {ieOpen && (
        <ImportExportModal
          courses={courses}
          periodsCount={periods.length}
          totalWeeks={totalWeeks}
          onClose={() => setIeOpen(false)}
          onImport={handleImport}
        />
      )}
      <ConfirmDialog
        open={resetOpen}
        title="恢复课表初始状态？"
        message={
          <>
            将清空全部 <b>{courses.length}</b> 门课程，并把课表设置恢复为初始默认（节次时间、总周数 20 周、显示周末、学期开始日期、显示周次），恢复成第一次使用时的空白课表。
            <br />
            <b>此操作不可撤销。</b>
          </>
        }
        confirmText="清空并恢复"
        danger
        onConfirm={resetTimetable}
        onClose={() => setResetOpen(false)}
      />
    </div>
  );
}
