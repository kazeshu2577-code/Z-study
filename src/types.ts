/* Z-study · 数据模型契约 —— 所有模块共享，改动需同步 store / electron / 文档 */

export type ID = string;

/** 导入到数据目录的素材（背景图、笔记图片等） */
export interface AssetMeta {
  id: string;
  /** 数据目录 assets/ 下的文件名 */
  fileName: string;
  /** 原文件名，用于展示 */
  name: string;
  mime: string;
  size: number;
  createdAt: number;
}

export interface Folder {
  id: ID;
  name: string;
  parentId: ID | null;
  createdAt: number;
  order: number;
}

export interface Note {
  studySources?: Source[];
  id: ID;
  folderId: ID | null;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  /** 非空表示在回收站中（时间戳） */
  deletedAt?: number | null;
  pinned?: boolean;
  color?: string | null;
  conflictOf?:string;
  tags?: string[];
}

export interface Bookmark {
  id: string;
  label: string;
  /** 阅读位置：CFI（epub）/ 页码字符串（pdf/txt） */
  location: string;
  createdAt: number;
}

export interface Highlight {
  id: string;
  text: string;
  note?: string;
  color: string;
  /** cfi 或 页码 */
  location: string;
  /** PDF 高亮矩形（相对页面，0..1），[x, y, w, h][] */
  rects?: number[][];
  createdAt: number;
}

export type BookFormat = 'pdf' | 'epub' | 'txt' | 'md';

export type Entry4={title:string;loc:string;level:number}
export interface Book {
  pdfProfile51?:{kind:import('./lib/pdfQuality').PdfClass;samples:number;pages:number};
  toc4?:Entry4[]; useToc4?:boolean;
  id: ID;
  title: string;
  author?: string;
  format: BookFormat;
  /** 数据目录 books/ 下的文件名 */
  fileName: string;
  size: number;
  addedAt: number;
  lastReadAt?: number;
  /** 封面（dataURL 或 qj:// 链接） */
  coverUrl?: string;
  progress?: {
    location: string;
    percent: number;
    page?: number;
    totalPages?: number;
    updatedAt: number;
  };
  bookmarks: Bookmark[];
  highlights: Highlight[];
  /** OCR 校对文字：页码字符串 → 用户确认 / 修改后的本页文字（优先级高于自动 OCR） */
  ocrTexts?: Record<string, string>;
  deletedAt?: number | null;
}

export interface Period {
  /** 第几节课（1 起） */
  index: number;
  start: string; // "08:00"
  end: string; // "08:45"
}

export type WeekParity = 'all' | 'odd' | 'even';

export interface Course {
  id: ID;
  name: string;
  teacher?: string;
  location?: string;
  color: string;
  note?: string;
  /** 星期：1=周一 … 7=周日 */
  day: number;
  startPeriod: number;
  endPeriod: number;
  weeksStart: number;
  weeksEnd: number;
  parity: WeekParity;
}

export interface TimetableSettings {
  periods: Period[];
  /** 第 1 周周一日期 YYYY-MM-DD；未设置时按当前日期推算 */
  semesterStart?: string;
  totalWeeks: number;
  showWeekend: boolean;
}

export type RepeatRule = 'none' | 'daily' | 'weekly';

export interface Reminder {
  id: ID;
  title: string;
  note?: string;
  /** 首次触发时间戳 */
  dueAt: number;
  repeat: RepeatRule;
  kind?: 'task' | 'course';
  courseId?: ID | null;
  done?: boolean;
  doneAt?: number | null;
  /** 最近一次已触发的 occurrence 时间戳 */
  lastFiredAt?: number | null;
  createdAt: number;
  /** 是否已被标记为“错过” */
  missed?: boolean;
}

/** 一次有明确目标的学习会话，用于记录真实学习投入。 */
export interface StudySession {
  id: ID;
  title: string;
  startedAt: number;
  endedAt?: number | null;
  pausedAt?:number; pausedMs?:number;
  plannedMinutes: number;
  actualMinutes?: number;
  completed?: boolean;
  sourceType?: 'note' | 'book' | 'course' | 'custom';
  sourceId?: ID | null;
}

/** 轻量间隔重复卡片。评分后由前端计算下一次复习时间。 */
export interface Flashcard {
  figureId?:string; clipId?:string;
  memory?:any;
  id: ID;
  prompt: string;
  answer: string;
  dueAt: number;
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
  createdAt: number;
  updatedAt: number;
  source?:Source; subject?:string; archived?:boolean;
  sourceNoteId?: ID | null;
  sourceBookId?: ID | null;
  tags?: string[];
}

export type BgKind = 'none' | 'image' | 'video';

export interface BackgroundSettings {
  kind: BgKind;
  assetId?: string | null;
  /** 真实 WebGL 场景壁纸：assetId 指向 assets 里的 scene.pkg，kind 记为 video（动态背景） */
  sceneRealtime?: boolean;
  /** Wallpaper Engine 的 project.json（title / properties 等），供 webwallgl 场景渲染用 */
  sceneProject?: unknown;
  /** 实时场景壁纸帧率（15 / 24 / 30，默认 24） */
  sceneFps?: number;
  /** 0..1 深色遮罩强度 */
  overlayOpacity: number;
  /** 模糊 px */
  blur: number;
  /** 亮度 0..1（1 为原图） */
  brightness: number;
  /** 自动根据图片亮度调整遮罩 */
  autoContrast: boolean;
  /** 自动对比度计算出的图片平均亮度 0..1 */
  luminance?: number;
  videoMuted?: boolean;
  /** 背景定位 */
  position?: 'center' | 'top' | 'bottom';
}

export interface FocusSettings {
  hideSidebar: boolean;
  dimBackground: boolean;
  pauseMedia: boolean;
  hideTopbar: boolean;
}

export interface ReminderSettings {
  notify: boolean;
  tray: boolean;
  closeToTray: boolean;
  autoLaunch: boolean;
  /** 提前提醒分钟数 */
  leadMinutes: number;
}

export interface SyncSettings {
  /** 同步文件夹（可为网盘同步目录，如 OneDrive / 百度网盘同步空间） */
  folder: string;
  auto: boolean;
  lastSyncAt: number | null;
  lastResult?: string;
}

export interface UiSettings {
  sidebarCollapsed: boolean;
}

export interface EditorSettings {
  fontSize: number;
  lineHeight: number;
  mode: 'split' | 'edit' | 'preview';
}

export interface Settings {
  companion?: {
    enabled:boolean; size:number;
    quietInFocus:boolean; lateNightCare:boolean; reducedMotion:boolean;
    docked:'none'|'left'|'right'; x?:number; y?:number;
    packId?:string;
  }
  theme: 'light' | 'dark' | 'auto';
  accent: string;
  focusMode: boolean;
  /** 是否已经看过首次启动的新手引导（完成或跳过都算） */
  onboardingDone: boolean;
  background: BackgroundSettings;
  focus: FocusSettings;
  editor: EditorSettings;
  reminders: ReminderSettings;
  sync: SyncSettings;
  timetable: TimetableSettings;
  ui: UiSettings;
}

export const DATA_VERSION = 3;

export type Source={ paperId?:string; questionId?:string; attemptId?:string; topic?:string; label:string; text:string; note?:string; book?:string; location?:string; subject?:string }
export interface StudyGoal {
 batch4?:string;
 resource?:string;
 id:string; title:string; day:string; done:boolean; subject:string; updatedAt:number;
 minutes?:number; focusDay?:string; dismissed?:boolean;
  planSource?:{title:string;subject:string;day:string};
}
export type PaperQuestionType = 'single' | 'multiple' | 'judge' | 'fill' | 'short' | 'essay';
export interface PaperQuestion {
  origin?:Source;
  id: string;
  type: PaperQuestionType;
  stem: string;
  /** single / multiple 专用；选项不含 A./B. 前缀 */
  options?: string[];
  /** single: 字母(如 A)；multiple: 字母串(如 AC)；judge: 对/错；fill: 参考答案；short/essay: 参考答案 */
  answer: string;
  explanation?: string;
  score: number;
}
export interface ExamPaper {
  id: string;
  title: string;
  subject?: string;
  sourceLabel: string;
  sourceKind: 'note' | 'book' | 'notes' | 'manual' | 'mixed';
  sourceNoteId?: string;
  sourceBookId?: string;
  sourceLocation?: string;
  createdAt: number;
  updatedAt: number;
  durationMin: number;
  instructions?: string;
  questions: PaperQuestion[];
}
export interface PaperAttempt {
  reflections?:Record<string,string[]>;
  variants?:Record<string,{at:number;stem:string;correct:boolean;response:string;answer:string;explanation:string}[]>;
  topics?:Record<string,string>;
  times4?:Record<string,number>;pages4?:string[];
  retries?:Record<string,{count:number,correct:number,last:number,streak?:number,mastered?:boolean}>;snapshot?:ExamPaper; scratch?:string; drawing?:string; reasons?:Record<string,string>;
  id: string;
  paperId: string;
  startedAt: number;
  submittedAt: number;
  durationSec: number;
  /** 题目 id → 用户答案 */
  answers: Record<string, string>;
  /** 题目 id → 得分（客观题自动判，主观题自评后也会写入） */
  scores: Record<string, number>;
  totalScore: number;
  maxScore: number;
  updatedAt: number;
}
export interface Data {
  preferenceCopies?:Array<{id:string;updatedAt:number;values:Record<string,string>}>
  goals:StudyGoal[];
  links:{id:string;subject:string;note?:string;book?:string;location?:string;updatedAt:number}[];
  reviews:{id:string;at:number;card:string;grade:number}[];
  recaps:{id:string;at:number;subject:string;note?:string;updatedAt:number}[];
  exams:{id:string;subject:string;day:string;updatedAt:number}[];
  /** AI 生成的试卷；只保存在本机数据里，不随便携版分发 */
  papers: ExamPaper[];
  paperAttempts: PaperAttempt[];

  version: number;
  updatedAt: number;
  settings: Settings;
  assets: Record<string, AssetMeta>;
  folders: Folder[];
  notes: Note[];
  books: Book[];
  courses: Course[];
  reminders: Reminder[];
  studySessions: StudySession[];
  flashcards: Flashcard[];
}

export type ViewKey = 'mentor'|'sound'|'system'| 'mistakes'|'atlas'| 'review'|'papers'|'subjects'|'lab'| 'home' | 'notes' | 'books' | 'timetable' | 'reminders' | 'settings';
