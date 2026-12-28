import { Fragment, useMemo } from 'react';
import type { CSSProperties } from 'react';
import { AlertTriangle, Coffee, MapPin, Plus, User } from 'lucide-react';
import type { Course, Period } from '../../types';
import { courseWeekLabel, minutesOf, weekdayIndex } from '../../lib/logic';
import { classNames } from '../../components/ui';
import {
  buildGridRows,
  dayDateTs,
  dayLabel,
  fmtShortDate,
  lanePositionStyle,
  layoutDayCourses,
  periodRangeText,
  periodTimeRange,
  safeCourseColor,
  type LaidOutCourse,
} from './timetableUtils';

export interface TimetableGridProps {
  periods: Period[];
  /** 所选周内实际出现的全部课程（含周末课程；由网格按 showWeekend 过滤显示） */
  weekCourses: Course[];
  selectedWeek: number;
  /** 所选周的周一零点时间戳 */
  weekStart: number;
  showWeekend: boolean;
  showWeeks: boolean;
  /** 所选周是否就是“现实中的本周” */
  isRealCurrentWeek: boolean;
  now: number;
  onEdit: (course: Course) => void;
  onAddAt: (day: number, startPeriod: number) => void;
}

interface CardItem extends LaidOutCourse {
  day: number;
  col: number;
  startRow: number;
  endRow: number;
}

function courseTimeBounds(periods: Period[], start: number, end: number): { start: number; end: number } | null {
  const a = periods.find((p) => p.index === start);
  const b = periods.find((p) => p.index === end) || a;
  if (!a || !b) return null;
  return { start: minutesOf(a.start), end: minutesOf(b.end) };
}

export default function TimetableGrid({
  periods,
  weekCourses,
  selectedWeek,
  weekStart,
  showWeekend,
  showWeeks,
  isRealCurrentWeek,
  now,
  onEdit,
  onAddAt,
}: TimetableGridProps) {
  const days = useMemo(() => (showWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5]), [showWeekend]);

  const plannedRows = useMemo(() => {
    const out: Array<{ row: ReturnType<typeof buildGridRows>[number]; gridRow: number }> = [];
    let r = 2; // 第 1 行留给星期表头
    for (const row of buildGridRows(periods)) {
      out.push({ row, gridRow: r });
      r += 1;
    }
    return out;
  }, [periods]);

  const periodRow = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of plannedRows) {
      if (p.row.type === 'period') m.set(p.row.period.index, p.gridRow);
    }
    return m;
  }, [plannedRows]);

  const today = weekdayIndex(now);
  const date = new Date(now);
  const nowMinutes = date.getHours() * 60 + date.getMinutes();
  const isTodayCol = (day: number) => isRealCurrentWeek && day === today;

  const maxPeriod = periods.length;

  const cards = useMemo<CardItem[]>(() => {
    const byDay = new Map<number, Course[]>();
    const originalById = new Map<string, Course>();
    for (const c of weekCourses) {
      if (!days.includes(c.day)) continue;
      const s = c.startPeriod;
      if (!Number.isFinite(s) || s < 1 || s > maxPeriod) continue;
      if (!periodRow.has(s)) continue;
      const e = Math.min(Math.max(Number.isFinite(c.endPeriod) ? c.endPeriod : s, s), maxPeriod);
      // 用夹紧后的节次区间做泳道布局；展示/编辑仍用原课程
      const shadow: Course = { ...c, endPeriod: e };
      originalById.set(c.id, c);
      const list = byDay.get(c.day);
      if (list) list.push(shadow);
      else byDay.set(c.day, [shadow]);
    }

    const out: CardItem[] = [];
    for (const day of days) {
      const list = byDay.get(day);
      if (!list || list.length === 0) continue;
      const col = days.indexOf(day) + 2;
      for (const laid of layoutDayCourses(list)) {
        const original = originalById.get(laid.course.id) || laid.course;
        const startRow = periodRow.get(laid.course.startPeriod);
        const endRow = periodRow.get(laid.course.endPeriod);
        if (startRow == null || endRow == null) continue;
        out.push({ ...laid, course: original, day, col, startRow, endRow });
      }
    }
    return out;
  }, [weekCourses, days, periods, periodRow, maxPeriod]);

  const gridStyle: CSSProperties = {
    gridTemplateColumns: `76px repeat(${days.length}, minmax(0, 1fr))`,
    minWidth: days.length >= 7 ? 880 : 660,
  };

  return (
    <div className="tt-grid" style={gridStyle} role="grid" aria-label={`第 ${selectedWeek} 周课表`}>
      {/* 表头 */}
      <div className="tt-corner" style={{ gridColumn: 1, gridRow: 1 }}>
        <span className="tt-corner-label">节次</span>
        <span className="tt-corner-sub">第 {selectedWeek} 周</span>
      </div>
      {days.map((day) => {
        const dts = dayDateTs(weekStart, day);
        const todayCell = isTodayCol(day);
        return (
          <div
            key={`head-${day}`}
            className={classNames('tt-day-head', todayCell && 'is-today', (day === 6 || day === 7) && 'is-weekend')}
            style={{ gridColumn: days.indexOf(day) + 2, gridRow: 1 }}
          >
            <div className="tt-day-name">
              {dayLabel(day)}
              {todayCell && <span className="tt-today-tag">今天</span>}
            </div>
            <div className="tt-day-date">{fmtShortDate(dts)}</div>
          </div>
        );
      })}

      {/* 节次行：时间轴 + 空白格（点击快速添加）+ 午休/晚间分隔 */}
      {plannedRows.map(({ row, gridRow }) => {
        if (row.type === 'break') {
          return (
            <div key={`break-${gridRow}`} className="tt-break" style={{ gridRow, gridColumn: '1 / -1' }} aria-hidden>
              <span>
                <Coffee size={10} /> {row.label}
              </span>
            </div>
          );
        }
        const period = row.period;
        return (
          <Fragment key={`row-${period.index}`}>
            <div
              className="tt-period"
              style={{ gridRow, gridColumn: 1 }}
              title={`第 ${period.index} 节 · ${period.start}–${period.end}`}
            >
              <span className="tt-period-idx">{period.index}</span>
              <span className="tt-period-time">
                <span className="start">{period.start}</span>
                <span className="end">{period.end}</span>
              </span>
            </div>
            {days.map((day) => {
              const todayCell = isTodayCol(day);
              const label = `${dayLabel(day)} 第 ${period.index} 节（${period.start}–${period.end}）`;
              return (
                <button
                  key={`cell-${day}-${period.index}`}
                  type="button"
                  className={classNames('tt-cell', todayCell && 'is-today')}
                  style={{ gridRow, gridColumn: days.indexOf(day) + 2 }}
                  onClick={() => onAddAt(day, period.index)}
                  title={`${label} · 点击添加课程`}
                  aria-label={`${label}，点击添加课程`}
                >
                  <span className="tt-slot-plus">
                    <Plus size={13} />
                  </span>
                </button>
              );
            })}
          </Fragment>
        );
      })}

      {/* 课程卡片：按 day / startPeriod..endPeriod 定位；冲突课程并排 */}
      {cards.map((item) => {
        const c = item.course;
        const color = safeCourseColor(c.color);
        const pos = lanePositionStyle(item.lane, item.lanes);
        const single = item.startRow === item.endRow;
        const todayCell = isTodayCol(item.day);
        const bounds = courseTimeBounds(periods, c.startPeriod, Math.min(Math.max(c.endPeriod, c.startPeriod), maxPeriod));
        const ongoing = todayCell && bounds != null && nowMinutes >= bounds.start && nowMinutes < bounds.end;
        const timeRange = periodTimeRange(periods, c.startPeriod, Math.min(Math.max(c.endPeriod, c.startPeriod), maxPeriod));
        const title = [
          c.name,
          `${dayLabel(c.day)} · ${periodRangeText(c.startPeriod, c.endPeriod)}${timeRange ? `（${timeRange}）` : ''}`,
          `周次：${courseWeekLabel(c)}`,
          c.location ? `地点：${c.location}` : '',
          c.teacher ? `教师：${c.teacher}` : '',
          c.note ? `备注：${c.note}` : '',
          item.conflict ? '与同时间段的其他课程冲突（已并排显示）' : '',
          ongoing ? '正在进行中' : '',
          '点击编辑课程',
        ]
          .filter(Boolean)
          .join('\n');

        const style = {
          '--c': color,
          gridColumn: item.col,
          gridRow: `${item.startRow} / ${item.endRow + 1}`,
          width: pos.width,
          marginLeft: pos.marginLeft,
        } as CSSProperties;

        return (
          <button
            key={c.id}
            type="button"
            className={classNames(
              'tt-card',
              single && 'is-single',
              item.lanes > 1 && 'is-narrow',
              item.conflict && 'is-conflict',
              ongoing && 'is-ongoing',
            )}
            style={style}
            onClick={() => onEdit(c)}
            title={title}
            aria-label={`${c.name}，${dayLabel(c.day)} ${periodRangeText(c.startPeriod, c.endPeriod)}，${courseWeekLabel(c)}，点击编辑`}
          >
            <div className="tt-card-top">
              <span className="tt-card-name">{c.name}</span>
              <span className="tt-card-flags">
                {ongoing && (
                  <span className="tt-card-live">
                    <i className="tt-live-dot" aria-hidden /> 进行中
                  </span>
                )}
                {item.conflict && <AlertTriangle size={11} className="tt-card-warn" aria-label="时间冲突" />}
              </span>
            </div>
            {single ? (
              <>
                {(c.location || c.teacher) && (
                  <div className="tt-card-meta tt-card-meta-single">
                    {c.location ? <MapPin size={10} /> : <User size={10} />}
                    <span className="ellipsis">{[c.location, c.teacher].filter(Boolean).join(' · ')}</span>
                  </div>
                )}
                {showWeeks && <div className="tt-card-weeks">{courseWeekLabel(c)}</div>}
              </>
            ) : (
              <>
                {c.location && (
                  <div className="tt-card-meta tt-card-meta-loc">
                    <MapPin size={10.5} />
                    <span className="ellipsis">{c.location}</span>
                  </div>
                )}
                {c.teacher && (
                  <div className="tt-card-meta tt-card-meta-teacher">
                    <User size={10.5} />
                    <span className="ellipsis">{c.teacher}</span>
                  </div>
                )}
                {showWeeks && <div className="tt-card-weeks">{courseWeekLabel(c)}</div>}
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
