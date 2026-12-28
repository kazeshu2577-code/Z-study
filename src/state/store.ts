import { delta, rebase } from './delta';
import type { CommitResult } from '../lib/api';
/* 全局状态：数据、视图、提示、保存与提醒调度。所有模块通过 updateData 修改持久化数据。 */

import { Immer } from 'immer';
// Keep untouched branches referentially stable for Zustand selectors and PDF effects.
const patcher = new Immer({ autoFreeze: false });
import { create } from 'zustand';
import type { Data, ViewKey } from '../types';
import { DATA_VERSION } from '../types';
import { computeMissed, defaultData, seedData, stripPresetContent, uid } from '../lib/logic';
import { api } from '../lib/api';

export type ToastKind = 'info' | 'success' | 'error' | 'warning';

export interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
}

interface AppState {
  data: Data;
  loaded: boolean;
  view: ViewKey;
  selectedNoteId: string | null;
  toasts: ToastItem[];
  saveState: 'idle' | 'saving' | 'saved';
  bootError: string | null;
  /** 数据目录（展示用） */
  dataDir: string;
  lastReminderEvent: { id: string; at: number; title: string } | null;

  init: () => Promise<void>;
  reloadFromDisk: (reason?: string) => Promise<void>;
  setView: (v: ViewKey) => void;
  setSelectedNoteId: (id: string | null) => void;
  toast: (message: string, kind?: ToastKind) => void;
  dismissToast: (id: string) => void;
  updateData: (mutator: (draft: Data) => void, opts?: { silent?: boolean }) => void;
  replaceData: (data: Data) => void;
  setSaveState: (s: 'idle' | 'saving' | 'saved') => void;
  toggleFocusMode: () => void;
  /** 计算并标记错过的提醒，返回条数 */
  markMissed: (from: number, to: number, silent?: boolean) => number;
  notifyReminderFired: (p: { id: string; at: number; title: string }) => void;
}

let lastPresetCleanup = false;

function normalizeData(raw: any): Data {
  lastPresetCleanup = false;
  const base = defaultData();
  if (!raw || typeof raw !== 'object') return base;
  const merged: Data = {
    ...base,
    ...raw,
    version: DATA_VERSION,
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      background: { ...base.settings.background, ...(raw.settings?.background || {}) },
      focus: { ...base.settings.focus, ...(raw.settings?.focus || {}) },
      editor: { ...base.settings.editor, ...(raw.settings?.editor || {}) },
      reminders: { ...base.settings.reminders, ...(raw.settings?.reminders || {}) },
      sync: { ...base.settings.sync, ...(raw.settings?.sync || {}) },
      timetable: { ...base.settings.timetable, ...(raw.settings?.timetable || {}) },
      ui: { ...base.settings.ui, ...(raw.settings?.ui || {}) },
    },
    assets: raw.assets && typeof raw.assets === 'object' ? raw.assets : {},
    folders: Array.isArray(raw.folders) ? raw.folders : [],
    notes: Array.isArray(raw.notes) ? raw.notes : [],
    books: (Array.isArray(raw.books) ? raw.books : []).map((b: any) => ({
      ...b,
      bookmarks: Array.isArray(b?.bookmarks) ? b.bookmarks : [],
      highlights: Array.isArray(b?.highlights) ? b.highlights : [],
    })),
    courses: Array.isArray(raw.courses) ? raw.courses : [],
    reminders: Array.isArray(raw.reminders) ? raw.reminders : [],
    studySessions: Array.isArray(raw.studySessions)
      ? raw.studySessions.map((s: Data['studySessions'][number]) =>
          raw.version < 3 && !s.endedAt ? { ...s, endedAt: s.startedAt + (s.actualMinutes || 0) * 60000 } : s,
        )
      : [],
    goals: Array.isArray(raw.goals) ? raw.goals : [],
    links: Array.isArray(raw.links) ? raw.links : [],
    reviews: Array.isArray(raw.reviews) ? raw.reviews : [],
    recaps: Array.isArray(raw.recaps) ? raw.recaps : [],
    exams: Array.isArray(raw.exams) ? raw.exams : [],
    flashcards: Array.isArray(raw.flashcards) ? raw.flashcards : [],
    papers: Array.isArray(raw.papers) ? raw.papers : [],
    paperAttempts: Array.isArray(raw.paperAttempts) ? raw.paperAttempts : [],
  };
  // v1.0.2：清理旧版本自动写入的示例（预设）内容；用户自己创建的内容不受影响
  const stripped = stripPresetContent(merged);
  lastPresetCleanup = stripped.changed;
  return merged;
}

/* ------------- 持久化（防抖 + 同步兜底） ------------- */

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingData: Data | null = null;
let scheduleTimer: ReturnType<typeof setTimeout> | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;

let inFlight: Data | null = null;
let baseline: Data | null = null,
  generation = 0,
  writing = false,
  serial = 0;
function resetBase(data: Data | null, epoch: number) {
  serial++;
  inFlight = null;
  baseline = data;
  generation = epoch;
  pendingData = null;
  writing = false;
  if (saveTimer) clearTimeout(saveTimer);
  if (syncTimer) clearTimeout(syncTimer);
  if (scheduleTimer) clearTimeout(scheduleTimer);
}
function committed(data: Data, { generation: next, media }: CommitResult) {
  generation = next;
  baseline = data;
  if (media) {
    // Keep newer edits made while the main process was writing attachments.
    const mapMedia = (source: Data) =>
      patcher.produce(source, (d: Data) => {
        Object.assign(d.assets, media.assets);
        for (const b of media.covers) {
          const book = d.books.find((x) => x.id === b.id);
          if (book && b.coverUrl && book.coverUrl === data.books.find((x) => x.id === b.id)?.coverUrl)
            book.coverUrl = b.coverUrl;
        }
        for (const page of media.ink) {
          const i = source.paperAttempts.findIndex((x) => x.id === page.id);
          const prev = data.paperAttempts.find((x) => x.id === page.id);
          if (i < 0 || !prev) continue;
          const a = d.paperAttempts[i];
          if (page.drawing && a.drawing === prev.drawing) a.drawing = page.drawing;
          if (page.pages4 && source.paperAttempts[i].pages4 === prev.pages4) a.pages4 = page.pages4;
        }
      });
    baseline = mapMedia(data);
    const live = useApp.getState().data;
    const next = live === data ? baseline : mapMedia(live);
    if (pendingData === live) pendingData = next;
    useApp.setState({ data: next });
  }
  if (!pendingData) useApp.setState({ saveState: 'saved' });
}
async function sendPending() {
  if (writing || !pendingData) return;
  const current = pendingData,
    token = ++serial;
  writing = true;
  inFlight = current;
  pendingData = null;
  useApp.setState({ saveState: 'saving' });
  let failed = false;
  try {
    const result = await api().saveData(delta(baseline, current, generation));
    if (token === serial) committed(current, result);
  } catch (err) {
    if (token !== serial) return;
    failed = true;
    pendingData ??= current;
    useApp.setState({ saveState: 'idle' });
    useApp.getState().toast('保存失败，编辑仍在窗口中。请检查数据库和磁盘空间。', 'error');
    console.error('[save]', err);
  } finally {
    if (token === serial) {
      writing = false;
      inFlight = null;
      if (!failed && pendingData) void sendPending();
    }
  }
}
function schedulePush(data: Data, immediate = false): void {
  pendingData = data;
  if (saveTimer) clearTimeout(saveTimer);
  if (immediate && !generation) flushPendingSave();
  else if (immediate) void sendPending();
  else saveTimer = setTimeout(sendPending, 350);
  if (baseline?.settings !== data.settings || baseline?.reminders !== data.reminders) {
    // 提醒调度：防抖更久一点
    if (scheduleTimer) clearTimeout(scheduleTimer);
    scheduleTimer = setTimeout(() => {
      void api()
        .setReminderSchedule({ reminders: data.reminders, settings: data.settings })
        .catch(() => undefined);
    }, 500);
  }
  // 自动同步（若启用）
  if (data.settings.sync.auto && data.settings.sync.folder) {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      void api()
        .syncNow()
        .then((r) => {
          if (r.action === 'error') console.warn('[sync]', r.detail);
        })
        .catch(() => undefined);
    }, 2500);
  }
}

export function flushPendingSave(): void {
  if (!pendingData && !writing) return;
  let current = pendingData || useApp.getState().data;
  if (saveTimer) clearTimeout(saveTimer);
  serial++;
  writing = false;
  try {
    // The async transaction may already have landed, even when its reply has not.
    if (inFlight && inFlight !== current) {
      const result = api().saveDataSync(delta(baseline, inFlight, generation));
      if (!result) throw Error('保存失败');
      committed(inFlight, result);
      current = pendingData || useApp.getState().data;
    }
    inFlight = null;
    const result = api().saveDataSync(delta(baseline, current, generation));
    if (!result) throw Error('保存失败');
    pendingData = null;
    committed(current, result);
  } catch {
    pendingData = current;
    useApp.getState().toast('写入失败，请勿关闭窗口', 'error');
  }
}

/* ------------- store ------------- */

const initial = defaultData();

export const useApp = create<AppState>((set, get) => ({
  data: initial,
  loaded: false,
  view: 'home',
  selectedNoteId: null,
  toasts: [],
  saveState: 'idle',
  bootError: null,
  dataDir: '',
  lastReminderEvent: null,

  init: async () => {
    try {
      const res = await api().loadData();
      let data: Data;
      let firstRun = false;
      let cleanedPresets = false;
      if (res.data) {
        data = normalizeData(res.data);
        cleanedPresets = lastPresetCleanup || res.data.version < DATA_VERSION;
      } else {
        firstRun = true;
        data = seedData();
      }
      if (res.preferences && !localStorage.getItem('zs.preferencesImported')) {
        for (const [key, value] of Object.entries(res.preferences))
          if (/^qj[-.]/.test(key) && !localStorage.getItem(key)) localStorage.setItem(key, value);
        localStorage.setItem('zs.preferencesImported', '1');
      }
      const prevSeen = (await api().getRuntime()).lastSeenAt || 0;
      resetBase(firstRun ? null : cleanedPresets ? res.data : data, res.generation);
      set({ data, loaded: true, dataDir: res.dataDir });
      // 每次启动都把提醒调度交给主进程（后台提醒依赖它）
      void api()
        .setReminderSchedule({ reminders: data.reminders, settings: data.settings })
        .catch(() => undefined);
      if (firstRun) {
        schedulePush(data, true);
      } else if (cleanedPresets) {
        // 把清理后的数据写回磁盘，避免示例内容在下次启动时再次出现
        schedulePush(data, true);
      }
      if (!firstRun && prevSeen > 0) {
        // 应用未运行期间错过的提醒
        get().markMissed(prevSeen, Date.now(), true);
      }
    } catch (e: any) {
      console.error('[init] failed', e);
      set({ bootError: String(e?.message || e), loaded: true });
    }
  },

  reloadFromDisk: async (reason = 'reload') => {
    try {
      const res = await api().loadData();
      if (!res.data) return;
      const data = normalizeData(res.data);
      const next =
        reason === 'sync' && baseline && (writing || pendingData)
          ? rebase(baseline, get().data, data, () => uid('note'))
          : data;
      resetBase(lastPresetCleanup ? res.data : data, res.generation);
      set({ data: next, dataDir: res.dataDir });
      if (lastPresetCleanup || next !== data) schedulePush(next, true);
      void api()
        .setReminderSchedule({ reminders: next.reminders, settings: next.settings })
        .catch(() => undefined);
      if (reason === 'sync') get().toast('已从同步文件夹拉取最新数据', 'success');
    } catch (e) {
      console.error('[reload] failed', e);
    }
  },

  setView: (v) => set({ view: v }),
  setSelectedNoteId: (id) => set({ selectedNoteId: id }),

  toast: (message, kind = 'info') => {
    const id = uid('t');
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, kind }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  updateData: (mutator, opts) => {
    const cur = get().data;
    const draft = patcher.produce(cur, (d: Data) => {
      mutator(d);
      d.updatedAt = Date.now();
    });
    set({ data: draft });
    if (!opts?.silent) schedulePush(draft);
  },

  replaceData: (data) => {
    set({ data });
    schedulePush(data, true);
  },

  setSaveState: (s) => set({ saveState: s }),

  toggleFocusMode: () => {
    const cur = get().data;
    const next = !cur.settings.focusMode;
    get().updateData((d) => {
      d.settings.focusMode = next;
    });
    void api()
      .setFocusMode(next)
      .catch(() => undefined);
  },

  markMissed: (from, to, silent = false) => {
    const cur = get().data;
    const missed = computeMissed(cur.reminders, from, to);
    if (missed.length === 0) return 0;
    const ids = new Set(missed.map((m) => `${m.reminder.id}@${m.at}`));
    get().updateData((d) => {
      for (const m of missed) {
        const r = d.reminders.find((x) => x.id === m.reminder.id);
        if (!r) continue;
        r.lastFiredAt = Math.max(r.lastFiredAt || 0, m.at);
        r.missed = true;
      }
    });
    if (!silent) {
      const first = missed[0].reminder.title;
      get().toast(
        missed.length === 1 ? `错过了一条提醒：${first}` : `错过了 ${missed.length} 条提醒（如「${first}」）`,
        'warning',
      );
    }
    void ids;
    return missed.length;
  },

  notifyReminderFired: (p) => {
    set({ lastReminderEvent: p });
    const cur = get().data;
    const r = cur.reminders.find((x) => x.id === p.id);
    if (r) {
      get().updateData((d) => {
        const rr = d.reminders.find((x) => x.id === p.id);
        if (rr) {
          rr.lastFiredAt = Math.max(rr.lastFiredAt || 0, p.at);
          rr.missed = false;
        }
      });
    }
  },
}));

/* 退出前同步落盘，避免最后一次编辑丢失 */
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    flushPendingSave();
  });
}
