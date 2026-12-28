import type { Data, Settings } from '../../types';

export type Pref = NonNullable<Settings['companion']>;
export const defaults: Pref = {
  enabled: true,
  size: 100,
  quietInFocus: true,
  lateNightCare: true,
  reducedMotion: false,
  docked: 'none',
};

export const clamp = (v: number, max = 1) => (Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);
export const MIN_SIZE = 40,
  MAX_SIZE = 300;
export const sizePercent = (n: number) =>
  Number.isFinite(n) ? Math.max(MIN_SIZE, Math.round(clamp(n, MAX_SIZE))) : 100;

const legacy = { sm: 68, md: 100, lg: 134 };
type Stored = Omit<Partial<Pref>, 'size'> & { size?: number | keyof typeof legacy };

export function prefs(source?: Stored): Pref {
  const { enabled, quietInFocus, lateNightCare, reducedMotion, docked, x, y, size, packId } = {
    ...defaults,
    ...source,
  };
  const out: Pref = {
    enabled,
    quietInFocus,
    lateNightCare,
    reducedMotion,
    x,
    y,
    docked: ['left', 'right'].includes(docked) ? docked : 'none',
    size: typeof size === 'number' ? sizePercent(size) : Object.hasOwn(legacy, size) ? legacy[size] : 100,
  };
  if (typeof packId === 'string' && packId.trim()) out.packId = packId.trim();
  return out;
}

export function position(p: Pref, width: number, height: number) {
  const h = Math.max(1, Math.min((196 * p.size) / 100, height - 40, ((width - 44) * 990) / 1060)),
    w = (h * 1060) / 990;
  const dx = width - w,
    dy = height - h;
  return {
    w,
    h,
    x: p.x === undefined ? Math.max(0, dx - 24) : clamp(p.x) * dx,
    y: p.y === undefined ? Math.max(0, dy - 30) : clamp(p.y) * dy,
  };
}

export function dropPosition(
  x: number,
  y: number,
  w: number,
  h: number,
  width: number,
  height: number,
): Pick<Pref, 'x' | 'y' | 'docked'> {
  const dx = Math.max(1, width - w),
    dy = Math.max(1, height - h);
  const docked = x < 12 ? 'left' : x > dx - 12 ? 'right' : 'none';
  return {
    docked,
    x: clamp((docked === 'left' ? 22 : docked === 'right' ? dx - 22 : x) / dx),
    y: clamp(y / dy),
  };
}

export const phrases = {
  hello: '欢迎回来呀，我是大肥鱼。',
  read: '我陪你，再读一页吧。',
  idea: '这个知识点，记下来啦！',
  shy: '哎呀，呆毛都要被你戳乱了。',
  pout: '呜……再一直戳我，大肥鱼要鼓起腮帮子啦！',
  cheer: '别急，我们一步一步来。',
  happy: '答对啦！你看，你会的。',
  celebrate: '太棒啦！给你撒一把深海小星星！',
  focus: '辛苦啦，起来活动一下吧。',
  done: '今天的任务，全部完成啦！',
  night: '夜深啦，早点休息哦。',
  sleep: '呼呼……小蓝鲸也要眯一小会儿啦……',
  great: '考得真棒，给你一颗小星星！',
  rest: '喝口水，让眼睛也休息一下。',
  snack: '咔嚓咔嚓～补充一点小鱼干能量！',
  think: '换个角度想想，怎么样？',
  write: '沙沙沙……这一条重点我帮你记在小本子上啦！',
  lookup: '举起放大镜仔细瞧瞧，马上帮你找到答案～',
  curious: '嗯？这个地方有点意思，我们一起看看！',
  pet: '嘿嘿……摸头的话，大肥鱼会变得更聪明哦～',
};

export const phrasePools: Partial<Record<Line, string[]>> = {
  hello: ['欢迎回来呀，我是大肥鱼。', '今天也在知识的深海里慢慢游吧～', '大肥鱼报道！随时准备陪你学习！'],
  read: ['我陪你，再读一页吧。', '嘘……这一段写得很精彩，我们慢慢看。', '翻开书页的时候，心也会静下来呢。'],
  idea: ['这个知识点，记下来啦！', '叮咚！呆毛天线接收到一条重点！', '好主意！快趁热收进卡片里吧～'],
  shy: ['哎呀，呆毛都要被你戳乱了。', '呜哇……别、别这样一直盯着我看啦！', '脸都要热起来了，快继续学习吧～'],
  pout: ['呜……再一直戳我，大肥鱼要鼓起腮帮子啦！', '哼，不理你啦……除非你给我看今天的复习进度！'],
  cheer: ['别急，我们一步一步来。', '把难题拆成小块，大肥鱼陪你一口口吃掉！', '深呼吸，你比自己想的更厉害哦！'],
  happy: ['答对啦！你看，你会的。', '小鲸鱼玩偶都要开心得转圈圈啦！', '太稳啦！保持这个节奏继续冲～'],
  celebrate: ['太棒啦！给你撒一把深海小星星！', '今天表现满分，大肥鱼为你鼓掌！'],
  rest: ['喝口水，让眼睛也休息一下。', '来杯温温的海盐红茶，放松一下肩膀吧～'],
  snack: ['咔嚓咔嚓～补充一点小鱼干能量！', '学累了吃块小饼干，大脑马上满血复活！'],
  think: ['换个角度想想，怎么样？', '嗯……让我托腮推演一下这步逻辑……'],
  write: ['沙沙沙……这一条重点我帮你记在小本子上啦！', '好记性不如烂笔头，大肥鱼也在认真做笔记哦～'],
  lookup: ['举起放大镜仔细瞧瞧，马上帮你找到答案～', '让我翻翻深海图书馆的资料库……'],
  curious: ['嗯？这个地方有点意思，我们一起看看！', '歪头观察中……今天准备先攻克哪一科呀？'],
  pet: [
    '嘿嘿……摸头的话，大肥鱼会变得更聪明哦～',
    '呜咪～再多摸两下，呆毛都要开心得打圈圈啦！',
    '好暖和呀，摸完头我们继续一起加油吧！',
    '蹭蹭手心～今天也要元气满满地学习哦！',
  ],
  sleep: ['呼呼……小蓝鲸也要眯一小会儿啦……', '抱紧小鲸鱼抱枕，养足精神再出发～'],
};

export type Line = keyof typeof phrases;
export type Reaction = Line | 'welcome' | 'waiting' | 'stats' | 'landing';
export type Motion =
  | Reaction
  | 'idle'
  | 'curious'
  | 'drift'
  | 'notebook'
  | 'study'
  | 'write'
  | 'math'
  | 'lookup'
  | 'drag';

export const clickable: Line[] = ['hello', 'read', 'write', 'happy', 'idea', 'cheer', 'think', 'lookup', 'rest', 'snack', 'curious'];

export interface QuickActionItem {
  id: Motion;
  label: string;
  reaction?: Reaction;
}

export const QUICK_ACTIONS: QuickActionItem[] = [
  { id: 'hello', label: '打招呼', reaction: 'hello' },
  { id: 'happy', label: '抱鲸开心', reaction: 'happy' },
  { id: 'celebrate', label: '撒花庆祝', reaction: 'celebrate' },
  { id: 'cheer', label: '加油打气', reaction: 'cheer' },
  { id: 'study', label: '陪我读书', reaction: 'read' },
  { id: 'write', label: '认真笔记', reaction: 'write' },
  { id: 'think', label: '托腮思考', reaction: 'think' },
  { id: 'lookup', label: '放大镜查', reaction: 'lookup' },
  { id: 'idea', label: '灵光一闪', reaction: 'idea' },
  { id: 'curious', label: '歪头好奇', reaction: 'curious' },
  { id: 'rest', label: '端茶休息', reaction: 'rest' },
  { id: 'snack', label: '吃小鱼干', reaction: 'snack' },
  { id: 'shy', label: '害羞捧脸', reaction: 'shy' },
  { id: 'pout', label: '委屈嘟嘴', reaction: 'pout' },
  { id: 'sleep', label: '抱枕打盹', reaction: 'sleep' },
];

export function pickPhrase(kind: Reaction, seed = 0): string {
  if (kind === 'welcome') return '我是大肥鱼，今天也陪你一起学习呀～';
  if (kind === 'waiting') return '举起放大镜，正在帮你翻资料……';
  if (kind === 'landing' || kind === 'stats') return '';
  const pool = phrasePools[kind];
  if (pool && pool.length > 0) return pool[Math.abs(seed) % pool.length];
  return phrases[kind];
}

export function response(prev: Data, now: Data, day: string): Line | undefined {
  // Replacing the whole database (import or sync) is not a learning achievement.
  if (prev.notes !== now.notes && prev.books !== now.books && prev.reviews !== now.reviews) return;
  if (now.paperAttempts.length === prev.paperAttempts.length + 1) {
    const a = now.paperAttempts[0];
    if (a?.maxScore > 0)
      return a.totalScore / a.maxScore >= 0.85 ? 'great' : a.totalScore / a.maxScore < 0.6 ? 'cheer' : 'rest';
  }
  if (now.goals !== prev.goals) {
    const due = now.goals.filter((g) => !g.dismissed && g.day <= day);
    if (
      due.length &&
      due.every((g) => g.done) &&
      prev.goals.some((g) => !g.done && !g.dismissed && g.day <= day && due.some((n) => n.id === g.id))
    )
      return 'done';
  }
  if (now.reviews.length === prev.reviews.length + 1) {
    const last = now.reviews.slice(-3);
    if (last.length === 3 && last.every((r) => r.grade >= 2)) return 'happy';
    if (last.length >= 2 && last.slice(-2).every((r) => r.grade === 0)) return 'cheer';
  }
  if (now.flashcards.length > prev.flashcards.length) return 'idea';
}

export function nightKey(d: Date) {
  if (d.getHours() < 5) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 23, 45);
  if (d.getHours() * 60 + d.getMinutes() < 1410) return '';
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
}

function dayKeyFromMs(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => (n < 10 ? '0' + n : '' + n);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function shiftDayKey(day: string, deltaDays: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays, 12, 0, 0);
  return dayKeyFromMs(dt.getTime());
}

/** Calculate consecutive study days ending today (or yesterday if user hasn't started yet today). */
export function studyStreak(sessions: Data['studySessions'], today: string): number {
  const days = new Set<string>();
  for (const s of sessions || []) {
    if (!s || !Number.isFinite(s.startedAt)) continue;
    const mins =
      s.actualMinutes ??
      (s.endedAt ? Math.max(0, (s.endedAt - s.startedAt - (s.pausedMs || 0)) / 60000) : 1);
    if (mins >= 1) days.add(dayKeyFromMs(s.startedAt));
  }
  if (!days.size) return 0;
  let cursor = days.has(today) ? today : shiftDayKey(today, -1);
  if (!days.has(cursor)) return 0;
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = shiftDayKey(cursor, -1);
  }
  return streak;
}

/** Compute live Pomodoro progress (0..1) and remaining minutes for the active unpaused session. */
export function activeFocusRing(
  sessions: Data['studySessions'],
  now = Date.now(),
): { active: boolean; paused: boolean; progress: number; remainMin: number; title: string } {
  const cur = (sessions || []).find((s) => s && !s.endedAt);
  if (!cur) return { active: false, paused: false, progress: 0, remainMin: 0, title: '' };
  const totalMs = Math.max(60000, (cur.plannedMinutes || 25) * 60000);
  const endRef = cur.pausedAt || now;
  const elapsed = Math.max(0, endRef - cur.startedAt - (cur.pausedMs || 0));
  const progress = clamp(elapsed / totalMs, 1);
  const remainMin = Math.max(0, Math.ceil((totalMs - elapsed) / 60000));
  return {
    active: true,
    paused: !!cur.pausedAt,
    progress,
    remainMin,
    title: cur.title || '专注学习',
  };
}
