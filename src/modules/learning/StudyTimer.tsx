import { useEffect } from 'react';
import { Timer, Pause, Play } from 'lucide-react';
import { api } from '../../lib/api';
import { useNow } from '../../lib/hooks';
import type { StudySession } from '../../types';
import { say, state, update } from '../../study';

const elapsed = (s: StudySession, now: number) =>
  Math.min(s.plannedMinutes * 60000, Math.max(0, (s.pausedAt || now) - s.startedAt - (s.pausedMs || 0)));
function finish(id: string) {
  const s = state().data.studySessions.find((s) => s.id === id);
  if (!s || s.endedAt) return;
  const now = Date.now(),
    ms = elapsed(s, now),
    done = ms >= s.plannedMinutes * 60000;
  update((d) => {
    const x = d.studySessions.find((t) => t.id === id)!;
    x.completed = done;
    x.endedAt = done ? s.startedAt + ms + (s.pausedMs || 0) : now;
    x.actualMinutes = Math.floor(ms / 1000) / 60;
  });
  const timeText = Math.floor(ms / 60000) + ' 分 ' + Math.floor((ms / 1000) % 60) + ' 秒';
  say(
    done
      ? `学习任务时间到：「${s.title}」已学习 ${s.plannedMinutes} 分钟，已记录 ${timeText}`
      : '已记录 ' + timeText,
  );
  if (done) {
    if (state().data.settings.reminders.notify) {
      void api().showNotification(
        '学习任务时间到',
        `「${s.title}」已经学习 ${s.plannedMinutes} 分钟，起来活动一下吧。`,
      );
    }
    window.dispatchEvent(
      new CustomEvent('study:finished', {
        detail: { id: s.id, title: s.title, minutes: s.plannedMinutes, at: now },
      }),
    );
  }
}
export function Live({ s }: { s: StudySession }) {
  const now = useNow(1000),
    left = Math.ceil((s.plannedMinutes * 60000 - elapsed(s, now)) / 1000);
  useEffect(() => {
    if (left <= 0) finish(s.id);
  }, [left, s.id]);
  return (
    <div className="z-live">
      <Timer size={16} />
      <span className="ellipsis">{s.title}</span>
      <strong>
        {String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}
      </strong>
      <button
        className="btn sm"
        onClick={() =>
          update((d) => {
            const item = d.studySessions.find((t) => t.id === s.id)!;
            if (item.pausedAt) {
              item.pausedMs = (item.pausedMs || 0) + Date.now() - item.pausedAt;
              delete item.pausedAt;
            } else item.pausedAt = Date.now();
          })
        }
      >
        {s.pausedAt ? (
          <>
            <Play size={13} />
            继续
          </>
        ) : (
          <>
            <Pause size={13} />
            暂停
          </>
        )}
      </button>
      <button className="btn sm" onClick={() => finish(s.id)}>
        结束并记录
      </button>
    </div>
  );
}
