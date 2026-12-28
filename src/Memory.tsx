import { fsrs, createEmptyCard } from 'ts-fsrs';
import { useState } from 'react';
import type { Data, Flashcard } from './types';
const engine = fsrs();
const enabled = () => localStorage.getItem('z3.fsrs') !== 'off';
function predict(c: Flashcard, g: number, logs: Data['reviews'], now: number) {
  let mem = c.memory || createEmptyCard(new Date(c.createdAt));
  if (!c.memory && c.reps)
    for (const r of logs
      .filter((x) => x.card === c.id && x.grade >= 0 && x.grade <= 3)
      .sort((a, b) => a.at - b.at))
      mem = engine.next(mem, new Date(r.at), (r.grade + 1) as 1 | 2 | 3 | 4).card;
  return engine.next(mem, new Date(now), (g + 1) as 1 | 2 | 3 | 4).card;
}
export function applyMemory(c: Flashcard, g: number, logs: Data['reviews']) {
  if (!enabled()) {
    delete c.memory;
    return false;
  }
  const now = Date.now();
  try {
    const m = predict(c, g, logs, now);
    c.memory = JSON.parse(JSON.stringify(m));
    c.intervalDays = m.scheduled_days;
    c.reps++;
    if (!g) c.lapses++;
    c.dueAt = m.due.getTime();
    c.updatedAt = now;
    return true;
  } catch {
    delete c.memory;
    return false;
  }
}
export function recall(c: Flashcard) {
  if (!enabled() || !c.memory) return '';
  try {
    return ' · 预计记住 ' + Math.round(100 * engine.retrievability(c.memory, new Date())) + '%';
  } catch {
    return '';
  }
}
export function preview(c: Flashcard, g: number, logs: Data['reviews']) {
  if (!enabled()) return '';
  try {
    const t = Date.now(),
      m = predict(c, g, logs, t);
    return m.scheduled_days
      ? m.scheduled_days + ' 天'
      : Math.max(1, Math.round((m.due.getTime() - t) / 60000)) + ' 分钟';
  } catch {
    return '';
  }
}
export function MemoryPanel({ cards }: { cards: Flashcard[] }) {
  const [on, set] = useState(enabled);
  return (
    <div className="memory30">
      <label>
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            localStorage.setItem('z3.fsrs', e.target.checked ? 'on' : 'off');
            set(e.target.checked);
            window.dispatchEvent(new Event('memory30'));
          }}
        />{' '}
        FSRS 调度
      </label>
      　未来 7 天预计到期 {cards.filter((c) => c.dueAt > Date.now() && c.dueAt <= Date.now() + 604800000).length}{' '}
      张　·　反复遗忘 {cards.filter((c) => c.lapses >= 3).length} 张
    </div>
  );
}
