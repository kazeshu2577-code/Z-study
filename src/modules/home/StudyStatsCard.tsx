/* 学习统计 + 番茄钟（v1.1）：最近 7 天笔记 / 待办 / 专注记录，本地 localStorage 保存，不联网 */

import { useMemo } from 'react';
import { BarChart3,Flame } from 'lucide-react';
import { useApp } from '../../state/store';
import { plainText } from '../../lib/markdown';

const SESSION_KEY = 'qj-study-sessions';

interface FocusSession {
  at: number;
  minutes: number;
}

function loadSessions(): FocusSession[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(SESSION_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((x) => x && Number.isFinite(x.at) && Number.isFinite(x.minutes)).slice(-300);
  } catch {
    return [];
  }
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayLabel(ts: number): string {
  return ['日', '一', '二', '三', '四', '五', '六'][new Date(ts).getDay()];
}

export default function StudyStatsCard() {
  const data = useApp((s) => s.data);
  const sessions = useMemo(
    () => [
      ...loadSessions(),
      ...data.studySessions
        .filter((s) => s.endedAt)
        .map((s) => ({ at: s.endedAt!, minutes: Math.floor(s.actualMinutes || 0) })),
    ],
    [data.studySessions],
  );
  const stats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (6 - i));
      return d;
    });
    const dayStats = days.map((d) => {
      const key = dayKey(d.getTime());
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      const from = d.getTime();
      const to = next.getTime();
      const notes = data.notes.filter((n) => !n.deletedAt && n.updatedAt >= from && n.updatedAt < to).length;
      const done = data.reminders.filter((r) => r.done && r.doneAt && r.doneAt >= from && r.doneAt < to).length;
      const focus = sessions.filter((s) => s.at >= from && s.at < to).reduce((sum, s) => sum + s.minutes, 0);
      return {
        key,
        label: dayLabel(d.getTime()),
        date: `${d.getMonth() + 1}/${d.getDate()}`,
        notes,
        done,
        focus,
        score: notes * 2 + done + focus / 5,
      };
    });
    const maxScore = Math.max(1, ...dayStats.map((d) => d.score));
    const weekFocus = dayStats.reduce((sum, d) => sum + d.focus, 0);
    const weekNotes = dayStats.reduce((sum, d) => sum + d.notes, 0);
    const weekDone = dayStats.reduce((sum, d) => sum + d.done, 0);
    // 连续活跃天数（今天或昨天有活动开始倒推）
    const activeKeys = new Set<string>();
    for (const n of data.notes) if (!n.deletedAt) activeKeys.add(dayKey(n.updatedAt));
    for (const r of data.reminders) if (r.done && r.doneAt) activeKeys.add(dayKey(r.doneAt));
    for (const s of sessions) activeKeys.add(dayKey(s.at));
    let streak = 0;
    const cursor = new Date(today);
    if (!activeKeys.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
    while (activeKeys.has(dayKey(cursor.getTime()))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    const totalChars = data.notes
      .filter((n) => !n.deletedAt)
      .reduce((sum, n) => sum + plainText(n.content || '').length, 0);
    return { dayStats, maxScore, weekFocus, weekNotes, weekDone, streak, totalChars };
  }, [data.notes, data.reminders, sessions]);

  return (
    <section className="card pad qj-study-stats">
      <div className="row-between" style={{ marginBottom: 10 }}>
        <h3 className="section-title">
          <BarChart3 size={17} /> 学习统计 <span className="badge accent">最近 7 天</span>
        </h3>
        <span className="muted small">
          笔记 {stats.totalChars.toLocaleString()} 字 · 连续活跃 {stats.streak} 天
        </span>
      </div>

      <div className="qj-ss-body">
        <div className="qj-ss-chart" aria-label="最近 7 天学习活动">
          {stats.dayStats.map((d) => (
            <div
              key={d.key}
              className="qj-ss-col"
              title={`笔记 ${d.notes} 篇 · 完成待办 ${d.done} 条 · 专注 ${d.focus} 分钟`}
            >
              <div className="qj-ss-barwrap">
                <div
                  className="qj-ss-bar"
                  style={{ height: `${Math.max(4, Math.round((d.score / stats.maxScore) * 100))}%` }}
                />
              </div>
              <div className="qj-ss-daylabel">{d.label}</div>
            </div>
          ))}
        </div>

        <div className="qj-ss-side">
          <div className="qj-ss-chips">
            <span className="qj-ss-chip">
              <Flame size={13} /> 本周专注 <b>{stats.weekFocus}</b> 分钟
            </span>
            <span className="qj-ss-chip">
              本周笔记 <b>{stats.weekNotes}</b> 篇
            </span>
            <span className="qj-ss-chip">
              完成待办 <b>{stats.weekDone}</b> 条
            </span>
          </div>
          <button className="btn" onClick={() => useApp.getState().setView('lab')}>
            查看学习报告
          </button>
        </div>
      </div>
    </section>
  );
}
