/* 课表增强（v1.1）：下一节课倒计时 + 一键设上课提醒 */

import { useMemo, useState } from 'react';
import { AlarmClock, BellPlus, CalendarClock, CheckCircle2, Clock } from 'lucide-react';
import { useApp } from '../../state/store';
import { useNow } from '../../lib/hooks';
import { courseOccursInWeek, courseWeekLabel, uid, weekNumber, weekdayIndex } from '../../lib/logic';
import { effectiveSemesterStart, normalizePeriods, normalizeTotalWeeks, periodRangeText } from './timetableUtils';

function fmtGap(ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  if (totalMin < 1) return '不到 1 分钟';
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d} 天${h ? ' ' + h + ' 小时' : ''}`;
  if (h > 0) return `${h} 小时${m ? ' ' + m + ' 分钟' : ''}`;
  return `${m} 分钟`;
}

export default function NextClassBanner() {
  const data = useApp((s) => s.data);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);
  const now = useNow(15000);
  const [reminded, setReminded] = useState(false);

  const info = useMemo(() => {
    const tt = data.settings.timetable;
    const periods = normalizePeriods(tt.periods);
    const totalWeeks = normalizeTotalWeeks(tt.totalWeeks);
    const showWeekend = tt.showWeekend !== false;
    const startStr = effectiveSemesterStart(tt.semesterStart, now);
    const pMap = new Map(periods.map((p) => [p.index, p]));
    let next: { course: (typeof data.courses)[number]; startTs: number; endTs: number; week: number; gap: number } | null = null;
    let ongoing: { course: (typeof data.courses)[number]; startTs: number; endTs: number; week: number; left: number } | null = null;
    const base = new Date(now);
    base.setHours(0, 0, 0, 0);
    for (let off = 0; off < 8; off += 1) {
      const d = new Date(base);
      d.setDate(d.getDate() + off);
      const day = weekdayIndex(d.getTime());
      if (!showWeekend && (day === 6 || day === 7)) continue;
      const wk = weekNumber(startStr, d.getTime());
      if (wk < 1 || wk > totalWeeks) continue;
      for (const c of data.courses) {
        if (c.day !== day || !courseOccursInWeek(c, wk)) continue;
        const p1 = pMap.get(c.startPeriod);
        const p2 = pMap.get(c.endPeriod);
        if (!p1) continue;
        const [h1, m1] = p1.start.split(':').map(Number);
        const startTs = new Date(d).setHours(h1 || 0, m1 || 0, 0, 0);
        let endTs = startTs + 45 * 60000;
        if (p2) {
          const [h2, m2] = p2.end.split(':').map(Number);
          endTs = new Date(d).setHours(h2 || 0, m2 || 0, 0, 0);
        }
        if (startTs > now) {
          if (!next || startTs < next.startTs) next = { course: c, startTs, endTs, week: wk, gap: startTs - now };
        } else if (now < endTs) {
          if (!ongoing || startTs < ongoing.startTs) ongoing = { course: c, startTs, endTs, week: wk, left: endTs - now };
        }
      }
    }
    return { next, ongoing };
  }, [data.settings.timetable, data.courses, now]);

  const item = info.ongoing || info.next;
  if (!item) return null;
  const isOngoing = !!info.ongoing;
  const c = item.course;

  const remind = () => {
    if (!info.next) return;
    const dueAt = Math.max(Date.now() + 1000, info.next.startTs - 15 * 60000);
    const exists = data.reminders.some((r) => !r.done && r.kind === 'course' && r.courseId === c.id && Math.abs(r.dueAt - dueAt) < 2 * 60000);
    if (exists) {
      toast('这节课的提醒已经存在了', 'info');
      return;
    }
    updateData((d) => {
      d.reminders.push({
        id: uid('r'),
        title: `上课：${c.name}`,
        note: [c.location, c.teacher].filter(Boolean).join(' · ') || undefined,
        dueAt,
        repeat: 'none',
        kind: 'course',
        courseId: c.id,
        done: false,
        createdAt: Date.now(),
      });
    });
    setReminded(true);
    toast(`已设提醒：上课前 15 分钟（${new Date(dueAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}）`, 'success');
  };

  return (
    <div className={`tt-next-class ${isOngoing ? 'ongoing' : ''}`}>
      <div className="tt-next-ico">
        {isOngoing ? <Clock size={18} /> : <CalendarClock size={18} />}
      </div>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="tt-next-line">
          <b>{isOngoing ? '正在上课' : '下一节课'}</b>
          <span className="tt-next-name">{c.name}</span>
          <span className="tt-next-meta">{['一', '二', '三', '四', '五', '六', '日'][c.day - 1] ? `周${['一', '二', '三', '四', '五', '六', '日'][c.day - 1]}` : ''} · {periodRangeText(c.startPeriod, c.endPeriod)} · {courseWeekLabel(c)}</span>
        </div>
        <div className="tt-next-sub">
          {[c.location, c.teacher].filter(Boolean).join(' · ') || '地点 / 教师未填写'} ·{' '}
          {isOngoing
            ? `还有 ${fmtGap(info.ongoing!.left)} 下课`
            : `${new Date(info.next!.startTs).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} 上课 · 还有 ${fmtGap(info.next!.gap)}`}
        </div>
      </div>
      {!isOngoing && (
        <button type="button" className={`btn sm ${reminded ? '' : 'primary'}`} onClick={remind} title="创建一条上课前 15 分钟的一次性提醒">
          {reminded ? <CheckCircle2 size={13} /> : <BellPlus size={13} />} {reminded ? '已设提醒' : '提醒我 · 提前 15 分钟'}
        </button>
      )}
      {isOngoing && <AlarmClock size={16} className="muted" />}
    </div>
  );
}
