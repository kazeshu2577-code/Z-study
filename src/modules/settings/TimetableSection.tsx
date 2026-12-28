/* 设置 · 课程表：只展示学期/节次摘要并跳转课程表模块，避免两处编辑冲突 */

import { ArrowRight, CalendarDays, Clock, Info, Settings2 } from 'lucide-react';
import { useApp } from '../../state/store';
import { fmtDate, parseYmd, weekNumber } from '../../lib/logic';
import { classNames } from '../../components/ui';
import { SettingRow, SettingsSection } from './controls';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export default function TimetableSection() {
  const tt = useApp((s) => s.data.settings.timetable);
  const courseCount = useApp((s) => s.data.courses.length);
  const setView = useApp((s) => s.setView);

  const periods = tt.periods || [];
  const first = periods[0];
  const last = periods[periods.length - 1];
  const startDate = parseYmd(tt.semesterStart);
  const week = weekNumber(tt.semesterStart, Date.now());
  const startLabel = startDate
    ? `${fmtDate(startDate.getTime())}（周${WEEKDAYS[startDate.getDay()]}）`
    : '未设置（按当前日期推算）';
  const rangeLabel = first && last ? `${first.start} – ${last.end}` : '—';
  const weekLabel = tt.semesterStart ? `第 ${week} 周` : '未设置';

  return (
    <SettingsSection
      id="timetable"
      icon={<CalendarDays size={17} />}
      title="课程表"
      desc="学期与节次摘要；详细设置由课程表模块统一维护"
    >
      <div className="card pad qj-card">
        <div className="qj-tt-grid">
          <div className="qj-tt-cell">
            <span className="qj-tt-num">{weekLabel}</span>
            <span className="qj-tt-label">当前教学周</span>
          </div>
          <div className="qj-tt-cell">
            <span className="qj-tt-num">{tt.totalWeeks} 周</span>
            <span className="qj-tt-label">学期总周数</span>
          </div>
          <div className="qj-tt-cell">
            <span className="qj-tt-num">{periods.length} 节</span>
            <span className="qj-tt-label">每日节次</span>
          </div>
          <div className="qj-tt-cell">
            <span className="qj-tt-num">{courseCount} 门</span>
            <span className="qj-tt-label">已录入课程</span>
          </div>
        </div>

        <div className="qj-rows qj-tt-rows">
          <SettingRow
            icon={<CalendarDays size={15} />}
            label="学期开始日"
            desc="第 1 周的周一；未设置时周次按当前日期推算。"
          >
            <span className="qj-val">{startLabel}</span>
          </SettingRow>
          <SettingRow
            icon={<Clock size={15} />}
            label="节次时间范围"
            desc={`共 ${periods.length} 节；当前首节 ${first?.start || '—'}，末节 ${last?.end || '—'}。`}
          >
            <span className="qj-val">{rangeLabel}</span>
          </SettingRow>
          <SettingRow
            icon={<Settings2 size={15} />}
            label="周末显示"
            desc="课程表网格是否显示周六、周日。"
          >
            <span className={classNames('badge', tt.showWeekend && 'accent')}>
              {tt.showWeekend ? '显示周末' : '仅工作日'}
            </span>
          </SettingRow>
        </div>

        <div className="qj-tt-cta">
          <div className="qj-tip">
            <Info size={13} />
            <span>
              节次起止时间、学期开始日、总周数、周末显示，以及课程的增删改与导入导出，均由「课程表」模块统一维护。为避免两处配置冲突，这里只展示摘要，不重复编辑。
            </span>
          </div>
          <button type="button" className="btn primary" onClick={() => setView('timetable')}>
            <CalendarDays size={14} /> 前往课程表设置 <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </SettingsSection>
  );
}
