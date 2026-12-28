import { uid, ymd, weekdayIndex, weekNumber, coursesForWeek, startOfDay, minutesOf, DAY_MS } from './lib/logic';
import { useApp } from './state/store';
import type { Source, Data, Flashcard, StudyGoal } from './types';
export const state = () => useApp.getState();
export const update = (fn: (d: Data) => void) => state().updateData(fn);
export const say = (s: string) => state().toast(s);
export const emit = (name: string, detail?: unknown) => window.dispatchEvent(new CustomEvent(name, { detail }));
export const cardDraft = (source: Source, prompt = '', answer = source.text) =>
  emit('study:draft', { source, prompt, answer });
export const ask = (source: Source, prompt = '') => emit('study:ask', { source, prompt });
export const subjects = (d: Data) =>
  Array.from(
    new Set(
      [
        ...d.courses.map((c) => c.name),
        ...d.links.map((l) => l.subject),
        ...d.flashcards.map((c) => c.subject || ''),
        ...d.goals.filter((g) => !g.dismissed).map((g) => g.subject),
      ].filter(Boolean),
    ),
  );
export function sourceNote(id: string): Source {
  const d = state().data,
    n = d.notes.find((n) => n.id === id);
  return {
    label: n?.title || '未命名笔记',
    note: id,
    text: n?.content || '',
    subject: d.links.find((l) => l.note === id)?.subject,
  };
}
export function jump(s: Source) {
  const a = state();
  if(s.paperId&&s.questionId&&s.attemptId){
    const attempt=a.data.paperAttempts.find(t=>t.id===s.attemptId&&t.paperId===s.paperId);
    const paper=attempt?.snapshot||a.data.papers.find(p=>p.id===s.paperId);
    const q=paper?.questions.find(t=>t.id===s.questionId);
    if(attempt&&q&&(attempt.scores[q.id]??q.score)<q.score){
      sessionStorage.setItem('zstudy.wrong51',JSON.stringify([s.attemptId,s.questionId]));
      a.setView('mistakes');emit('zstudy.wrong51');return;
    }
    if(paper&&q&&a.data.papers.some(p=>p.id===s.paperId)){
      sessionStorage.setItem('z3.paper',s.paperId);a.setView('papers');return;
    }
    if(!s.book&&!s.note)return say('原题已移除，仍可查看摘录');
  }
  if (s.note) {
    if (!a.data.notes.some((n) => n.id === s.note && !n.deletedAt)) return say('原笔记已移除，仍可查看摘录');
    a.setSelectedNoteId(s.note);
    a.setView('notes');
  } else if (s.book) {
    if (!a.data.books.some((b) => b.id === s.book && !b.deletedAt)) return say('书籍已移除，仍可查看摘录');
    sessionStorage.setItem('open4',JSON.stringify({id:s.book,location:s.location}))
    a.setView('books');
    setTimeout(() => emit('qj:open-book', { id: s.book, location: s.location }), 90);
  }
}
export function makeCard(prompt: string, answer: string, source?: Source, subject = ''): Flashcard {
  const now = Date.now();
  return {
    id: uid('fc'),
    prompt: prompt.trim(),
    answer: answer.trim(),
    createdAt: now,
    updatedAt: now,
    dueAt: now,
    intervalDays: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    sourceNoteId: source?.note,
    sourceBookId: source?.book,
    source: source && { ...source, text: source.text.slice(0, 9000) },
    subject: subject || source?.subject,
  };
}
export function interval(c: Flashcard, g: number) {
  if (!g) return 0;
  const d = c.intervalDays;
  return Math.min(
    3650,
    g === 1
      ? Math.max(1, Math.round(d * 1.2))
      : g === 2
        ? !d
          ? 1
          : d === 1
            ? 3
            : Math.round(d * c.ease)
        : !d
          ? 4
          : Math.ceil(d * c.ease * 1.4),
  );
}
export function rate(c: Flashcard, g: number, now: number) {
  c.intervalDays = interval(c, g);
  c.ease = Math.min(3, Math.max(1.3, c.ease + [-0.2, -0.15, 0, 0.15][g]));
  c.reps++;
  if (!g) c.lapses++;
  c.updatedAt = now;
  const next = new Date(now);
  next.setDate(next.getDate() + c.intervalDays);
  c.dueAt = g ? next.getTime() : now + 600000;
}
export function schedule(d: Data, t: number) {
  const tt = d.settings.timetable,
    week = weekNumber(tt.semesterStart, t);
  if (week < 1 || week > tt.totalWeeks) return [];
  return coursesForWeek(d.courses, week, weekdayIndex(t)).map((c) => {
    const time = (i: number, k: 'start' | 'end') =>
      startOfDay(t) + minutesOf(tt.periods.find((p) => p.index === i)?.[k] || '') * 60000;
    const start = time(c.startPeriod, 'start'),
      end = time(c.endPeriod, 'end');
    return { c, start, end, id: c.id + '-' + ymd(t) };
  });
}
type GoalInput = Pick<StudyGoal, 'title' | 'subject' | 'day' | 'minutes'>;
export function goalSource(g: StudyGoal) {
  if (g.planSource) return g.planSource;
  // Compatibility with plans generated before origins were stored.
  const { title, subject, day } = g;
  if (title === '复盘 · ' + subject || title === '考前练习 · ' + subject || title === '完成到期卡片复习')
    return { title, subject, day };
}
export function sameGoal(a: GoalInput, b: GoalInput) {
  return a.day === b.day && a.title === b.title.trim() && a.subject === b.subject.trim();
}
export function goal(d: Data, title: string, subject = '', day = ymd(Date.now())) {
  const input = { title: title.trim(), subject: subject.trim(), day };
  if (!input.title || d.goals.some((g) => !g.dismissed && sameGoal(g, input))) return;
  const g: StudyGoal = { id: uid('g'), ...input, done: false, updatedAt: Date.now() };
  d.goals.push(g);
  return g;
}
export function plannedGoal(d: Data, title: string, subject: string, day = ymd(Date.now())) {
  const source = { title, subject, day };
  if (
    d.goals.some((g) => {
      const prev = goalSource(g);
      return prev && sameGoal(prev, source);
    })
  )
    return;
  const g = goal(d, title, subject, day);
  if (g) g.planSource = source;
}
export function setPrimary(d: Data, id?: string, today = ymd(Date.now())) {
  for (const item of d.goals) {
    const pin = item.id === id && !item.done && !item.dismissed && item.day <= today;
    if (!pin && item.focusDay !== today) continue;
    item.focusDay = pin ? today : undefined;
    item.updatedAt = Date.now();
  }
}
export function reviseGoal(d: Data, id: string, input: GoalInput, today = ymd(Date.now())) {
  const g = d.goals.find((v) => v.id === id && !v.dismissed);
  if (
    !g ||
    !input.title.trim() ||
    !input.day ||
    d.goals.some((v) => v.id !== id && !v.dismissed && sameGoal(v, input))
  )
    return false;
  g.planSource = goalSource(g);
  g.title = input.title.trim();
  g.subject = input.subject.trim();
  g.day = input.day;
  g.minutes = input.minutes;
  if (g.day > today || g.done) delete g.focusDay;
  g.updatedAt = Date.now();
  for (const session of d.studySessions) if (!session.endedAt && session.sourceId === id) session.title = g.title;
  return true;
}
export function removeGoal(d: Data, id: string) {
  const g = d.goals.find((v) => v.id === id);
  if (!g) return;
  const origin = goalSource(g);
  if (!origin) {
    d.goals = d.goals.filter((v) => v.id !== id);
    return;
  }
  g.planSource = origin;
  g.dismissed = true;
  delete g.focusDay;
  g.updatedAt = Date.now();
}
export function addNote(title: string, content: string, subject = '') {
  const id = uid('n'),
    now = Date.now();
  update((d) => {
    d.notes.unshift({
      id,
      title,
      content,
      folderId: null,
      createdAt: now,
      updatedAt: now,
      tags: subject ? [subject] : [],
    });
    if (subject) d.links.push({ id: uid('link'), subject, note: id, updatedAt: now });
  });
  return id;
}
export const days = (n: number, now = Date.now()) =>
  Array.from({ length: n }, (_, i) => startOfDay(now) + i * DAY_MS);
export function plan(d: Data, now = Date.now()) {
  for (const t of days(7, now)) {
    for (const { c, end } of schedule(d, t)) if (end > now) plannedGoal(d, '复盘 · ' + c.name, c.name, ymd(t));
    const count = d.flashcards.filter(
      (c) => !c.archived && c.dueAt < t + DAY_MS && (t === startOfDay(now) || c.dueAt >= t),
    ).length;
    if (count) plannedGoal(d, '完成到期卡片复习', '', ymd(t));
    for (const e of d.exams)
      if (e.day >= ymd(t) && e.day <= ymd(t + 7 * DAY_MS))
        plannedGoal(d, '考前练习 · ' + e.subject, e.subject, ymd(t));
  }
}
export function parsePairs(raw: string) {
  try {
    const arr = JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1));
    return (Array.isArray(arr) ? arr : [])
      .filter((o) => typeof o?.q === 'string' && o.q.trim() && typeof o.a === 'string' && o.a.trim())
      .slice(0, 30) as { q: string; a: string }[];
  } catch {
    return [];
  }
}
export const cardPrompt =
  '依据材料出 3 道独立自测题，每题只考一个知识点。只输出 JSON 数组 [{"q":"问题","a":"答案与思路"}]，数学公式用 $ 包围。';

export function deleteArchived(d: Data, ids: string[]) {
  const selected = new Set(ids);
  const targets = new Set(d.flashcards.filter((c) => c.archived && selected.has(c.id)).map((c) => c.id));
  d.flashcards = d.flashcards.filter((c) => !targets.has(c.id));
  d.reviews = d.reviews.filter((r) => !targets.has(r.card));
  return targets.size;
}
export function explainSelection(book: Data['books'][number], text: string, location?: string) {
  if (!text.trim()) return;
  const label = book.title + (book.format === 'pdf' && location ? ' · 第 ' + location + ' 页' : ' · 选区');
  ask(
    {
      book: book.id,
      label,
      location,
      text,
      subject: state().data.links.find((l) => l.book === book.id)?.subject,
    },
    '请用中文解释选中内容。先用一句话说清核心意思，再结合上下文逐步讲解。遇到公式请说明符号读法、含义与推导，遇到外文请先准确翻译并解释关键术语。最后举一个简短例子。如果识别有歧义，请标明不确定的地方。',
  );
}
