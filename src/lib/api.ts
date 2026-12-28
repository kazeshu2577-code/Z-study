import type { ChangeSet } from '../state/delta';
export type CommitResult = {
  generation: number;
  media?: {
    assets: Data['assets'];
    covers: Array<{ id: string; coverUrl?: string }>;
    ink: Array<{ id: string; drawing?: string; pages4?: string[] }>;
  };
};
/* 渲染进程 ↔ Electron 主进程的桥接契约（由 preload 暴露为 window.qj） */

import type { AssetMeta, BookFormat, Reminder, Settings, Data } from '../types';

export interface ImportedBookFile {
  fileName: string;
  format: BookFormat;
  size: number;
  title: string;
  url: string;
}

export interface RuntimeInfo {
  lastSeenAt: number;
  startedAt: number;
  appVersion: string;
  dataDir: string;
  backupDir?: string;
  backupDrive?: string;
  syncFolder: string;
  platform: string;
}

export interface SyncResult {
  action: 'push' | 'pull' | 'none' | 'error';
  at: number;
  detail: string;
}

export interface BackupInfo {
  path: string;
  size: number;
}

export interface BackupStorageState {
  /** 当前实际使用的备份目录 */
  dir: string;
  /** 设置中的备份目录（可能所在磁盘当前不可用） */
  configuredDir: string;
  /** 设置中的备份目录所在磁盘是否可用 */
  configuredAvailable: boolean;
  /** 设置中的盘符（小写，如 c / d / e） */
  drive: string;
  /** 是否自定义了路径（不是默认的 C 盘数据目录内 backups/） */
  custom: boolean;
  /** C 盘默认备份目录（数据目录内 backups/） */
  defaultDir: string;
  /** 当前电脑上检测到的磁盘盘符（小写，如 ['c','d','e']） */
  availableDrives: string[];
}

export interface BackupDriveResult {
  ok: boolean;
  dir?: string;
  /** 切换位置时搬过去的已有备份份数 */
  moved?: number;
  error?: string;
}

export interface RestoreResult {
  ok: boolean;
  summary?: { notes: number; books: number; courses: number; reminders: number; folders: number };
  error?: string;
}

export interface TranslateRequest {
  text: string;
  /** 目标语言代码：zh-CN / zh-TW / en / ja / ko / de / fr / es / ru */
  target: string;
}

export interface TranslateResult {
  ok: boolean;
  text?: string;
  provider?: string;
  error?: string;
  /** 原文过长被截断（只翻译前 12000 字） */
  truncated?: boolean;
}

export interface OcrResult {
  ok: boolean;
  text?: string;
  error?: string;
  /** 使用的 OCR 语言引擎（如 zh-Hans-CN / en-US） */
  lang?: string;
  /** 命中本地 OCR 缓存（不重新识别） */
  mathText?: string;
  fromCache?: boolean;
  context?: OcrContext | null;
}

export interface VoiceCastProfile {
  id: string;
  name: string;
  desc: string;
  alternateLabel?: string;
  hasAlternate?: boolean;
  trained?: boolean;
  fixed?: boolean;
}

export interface VoiceCloneStatus {
  available: boolean;
  refReady: boolean;
  cast?: string[];
  castProfiles?: VoiceCastProfile[];
  trained?: string[];
  castReady?: boolean;
  voiceBank?: boolean;
  refName?: string;
  refText?: string;
  message?: string;
  workerReady?: boolean;
}

export interface VoiceCloneSetupResult extends VoiceCloneStatus {
  ok: boolean;
  error?: string;
}

export interface VoiceCloneResult {
  mood?: string;
  ok: boolean;
  audioBase64?: string;
  durationSec?: number;
  error?: string;
}

export interface VoiceCloneInstallerResult {
  ok: boolean;
  path?: string;
  error?: string;
  alreadyInstalled?: boolean;
}

export interface WallpaperEntry {
  path: string;
  name: string;
  kind: 'image' | 'video' | 'scene';
  size: number;
  /** 缩略图（data URL），可能为空 */
  thumb?: string;
  note?: string;
  /** 图片分辨率（场景壁纸的 DSH 高清帧 / preview 预览等） */
  width?: number;
  height?: number;
  /** 分辨率过低、放大后可能发糊 */
  lowRes?: boolean;
  /** Scene 实时渲染入口：Wallpaper Engine 的 project.json 内容（title / properties 等） */
  project?: unknown;
}

export interface WallpaperScanResult {
  canceled: boolean;
  folder?: string;
  /** 自动发现时可能命中多个 Steam 库的 Wallpaper Engine 目录 */
  folders?: string[];
  entries?: WallpaperEntry[];
  error?: string;
}

export interface ClipboardContent {
  text: string;
  html: string;
}

export interface OcrContext {
  refresh?: boolean;
  bookId?: string;
  page?: number;
  source?: string;
}

export interface OcrCacheEntry {
  hash: string;
  text: string;
  lang: string;
  savedAt: number;
  context: OcrContext | null;
}

export interface RuntimeItem {
  key: string;
  label: string;
  path: string;
  size: number;
}

export interface RuntimeComponent {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface RuntimeStats {
  items: RuntimeItem[];
  components: RuntimeComponent[];
  missingCount: number;
  cleanable: number;
  dshFrames: number;
  ts: number;
}

export interface RuntimeCleanupResult {
  freed: number;
  removed: Array<{ key: string; label: string; freed: number }>;
}

export interface RuntimeQuickStatus {
  missingCount: number;
  dshFrames: number;
}

export interface CompanionPoseClip {
  label?: string;
  group?: string;
  image?: string;
  blink?: string;
  video?: string;
  loop?: boolean;
  renderScale?: number;
  renderOffset?: [number, number];
  variants?: CompanionPoseClip[];
}

export interface CompanionPackManifest {
  schema?: string;
  id: string;
  name: string;
  subtitle?: string;
  version?: string;
  kind: 'mesh2d' | 'video' | 'hybrid';
  anchor?: string;
  preview?: string;
  builtin?: boolean;
  poseCount?: number;
  baseUrl?: string;
  poses: Record<string, CompanionPoseClip>;
}

export interface OcrInstallerResult {
  ok: boolean;
  error?: string;
  path?: string;
  script?: string;
  mode?: 'math' | 'rapid';
}

export interface QjApi {
  professionalDefault?: boolean;
  visible4(cb: (b: boolean) => void): () => void;
  graphics4(mode?: string): Promise<{ mode: string; active: string }>;
  sky4(lat: number, lon: number): Promise<string>;
  audio4(op: string, payload?: any): Promise<string>;
  resources4(release?: boolean): Promise<{ mem: number; voice: boolean; ocr: boolean; cache: number }>;
  float4(): Promise<void>;
  onSession43(cb: (minutes: number) => void): () => void;
  onFloat4(cb: (text: string) => void): () => void;
  listDaily(): Promise<string[]>;
  recover4(date: string, id: string): Promise<string>;
  readDaily(name: string): Promise<Data>;
  removeRuntime(key: string): Promise<boolean>;
  mentorVector(options: {
    texts: string[];
    query: string;
    build?: boolean;
    reset?: boolean;
    finish?: boolean;
    clear?: boolean;
  }): Promise<{ scores: (number | null)[]; added: number }>;
  loadData(): Promise<{
    generation: number;
    preferences?: Record<string, string>;
    data: Data | null;
    dataDir: string;
    syncFolder: string;
  }>;
  saveData(data: ChangeSet): Promise<CommitResult>;
  /** 同步落盘（退出前兜底） */
  saveDataSync(data: ChangeSet): CommitResult | null;

  /** 素材导入：从系统文件选择（图片/视频）或从 dataURL（粘贴图片） */
  pickAsset(kind: 'image' | 'video' | 'audio' | 'any'): Promise<AssetMeta | null>;
  importAssetData(dataUrl: string, name?: string): Promise<AssetMeta>;
  /** 从本地路径导入素材（壁纸文件夹扫描后使用） */
  importAssetPath(filePath: string, name?: string): Promise<AssetMeta>;
  /** 选择 / 扫描壁纸文件夹，返回其中的图片与视频壁纸（Wallpaper Engine 项目会解析 project.json） */
  scanWallpaperFolder(folder?: string): Promise<WallpaperScanResult>;
  /** 读取系统剪贴板的纯文本与 HTML（教务系统课表导入用） */
  clipboardPng(): Promise<string>;
  readClipboard(): Promise<ClipboardContent>;
  deleteDataFile(relPath: string): Promise<void>;

  pickBook(): Promise<ImportedBookFile | null>;

  /** 备份 / 恢复（整包 .qjpack） */
  exportBackup(): Promise<BackupInfo | null>;
  importBackup(): Promise<RestoreResult | null>;
  /** 导出可读备份（Markdown 笔记 + 课程表 / 提醒 / 摘录的 zip） */
  exportReadableBackup(data: Data): Promise<{ path: string; size: number } | null>;
  /** 备份位置（自动备份 / 导出数据包默认目录）：C 盘或 D 盘 */
  getBackupState(): Promise<BackupStorageState>;
  /** 切换备份到某个磁盘（盘符，如 'c' / 'd' / 'e'）；磁盘不存在时返回 { ok:false, error } */
  setBackupDrive(drive: string): Promise<BackupDriveResult>;
  /** 直接设置备份文件夹路径（如 E:\\Z-study-v1.3.0\\Backups）；路径所在磁盘不存在时返回 { ok:false, error } */
  setBackupFolder(folder: string): Promise<BackupDriveResult>;
  /** 弹出系统文件夹选择框并设为备份位置；取消返回 { canceled: true } */
  pickBackupFolder(): Promise<BackupDriveResult | { canceled: true }>;

  /** 电子书划词/整页翻译（联网：主进程请求在线翻译服务，Google 优先、MyMemory 兜底） */
  translateText(payload: TranslateRequest): Promise<TranslateResult>;
  /** AI 学习助手（用户主动点击才联网；OpenAI 兼容 /chat/completions，DeepSeek 默认） */
  history(id: string): Promise<import('../types').Note[]>;
  searchMaterials(
    q: string,
  ): Promise<Array<{ kind: string; id: string; title: string; text: string; stem?: string; page?: number }>>;
  findNotes(q: string): Promise<string[]>;
  keyStatus(url: string, key: string | null, profile?: string): Promise<boolean>;
  activateModel(model: string, load: boolean): Promise<boolean>;
  models(): Promise<{ name: string; size: number }[]>;
  onDelta(cb: (chunk: { id: string; delta: string }) => void): () => void;
  stopAI(id: string): Promise<void>;
  aiChat(payload: {
    profile?: string;
    requestId?: string;
    stream?: boolean;
    image?: string;
    baseUrl: string;
    model: string;
    apiKey: string;
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  }): Promise<{ ok: boolean; text?: string; error?: string }>;
  /** 扫描版 PDF：把当前页渲染成图片后交给系统 OCR（Windows 自带 OCR，离线）识别文字 */
  noteSource(text: string): Promise<string>;
  cachedPages(
    book: { id: string; fileName: string },
    start: number,
    end: number,
    precise: boolean,
  ): Promise<{ key: string; pages: Record<number, string>; mathPages?: Record<number,string>; totalPages?:number; size?:number; blank?:number[] }>;
  savePages(
    book: { id: string; fileName: string },
    key: string,
    rows: { page: number; text: string; fast: boolean; mathText?:string; totalPages?:number; scanned?:boolean; blank?:boolean }[],
  ): Promise<void | number[]>;
  ocrImage(dataUrl: string, context?: OcrContext): Promise<OcrResult>;
  /** 在持久化 OCR 缓存里搜索文字（全文搜索用） */
  searchOcrCache(query: string): Promise<OcrCacheEntry[]>;
  /** 运行环境占用 / 组件检测 */
  runtimeStats(force?: boolean): Promise<RuntimeStats>;
  /** 轻量组件自检（只 existsSync，不扫目录；用于启动提示） */
  runtimeQuickStatus(): Promise<RuntimeQuickStatus>;
  /** 一键清理临时文件与 OCR 缓存 */
  ocrDevice(device?: string): Promise<string>;
  runtimeCleanup(scope?: 'temp' | 'ocr'): Promise<RuntimeCleanupResult>;
  /** 打开运行环境目录（voiceRuntime / ocrVenv / ocrCache / hfCache …） */
  runtimeOpen(key: string): Promise<boolean>;
  /** 打开 OCR 运行环境安装窗口：rapid（轻量 RapidOCR）或 math（Pix2Text 高精度公式 OCR） */
  ocrRuntimeOpenInstaller(mode: 'math' | 'rapid'): Promise<OcrInstallerResult>;
  /** 本地声纹克隆（F5-TTS）：运行环境与参考音频状态 */
  englishVoices(): Promise<string[]>;
  englishSpeech(text: string, voice: string, rate: number): Promise<string>;
  voiceCloneStatus(): Promise<VoiceCloneStatus>;
  /** 保存声纹参考音频（wav data URL 或本地路径）与参考文本 */
  voiceCloneSetup(payload: {
    dataUrl?: string;
    path?: string;
    name?: string;
    refText?: string;
  }): Promise<VoiceCloneSetupResult>;
  /** 用参考音频的音色克隆朗读一段文字，返回 wav base64 */
  voiceCloneSpeak(payload: {
    text: string;
    refText?: string;
    speed?: number;
    englishSpeed?: number;
    pitch?: number;
    idle?: number;
    trained?: boolean;
    alternate?: boolean;
    expressive?: boolean;
    before?: string;
    after?: string;
    strength?: number;
    speaker?: string;
  }): Promise<VoiceCloneResult>;
  /** 提前在后台加载声纹克隆模型，减少第一次朗读等待 */
  voiceCloneWarm(): Promise<{ ok: boolean; workerReady?: boolean; error?: string }>;
  /** 打开声纹克隆运行环境安装窗口（应用内置安装脚本，不需要另外发 zip） */
  voiceCloneOpenInstaller(repair?: boolean): Promise<VoiceCloneInstallerResult>;

  /** 同步文件夹 */
  pickFolder(): Promise<string | null>;
  setSyncFolder(folder: string): Promise<void>;
  syncNow(): Promise<SyncResult>;
  getSyncState(): Promise<{ folder: string; lastSyncAt: number | null; lastResult: string }>;

  openDataDir(): Promise<void>;
  openFolder(folder: string): Promise<void>;

  getRuntime(): Promise<RuntimeInfo>;
  setReminderSchedule(payload: { reminders: Reminder[]; settings: Settings }): Promise<void>;
  setAutoLaunch(on: boolean): Promise<void>;
  setCloseToTray(on: boolean): Promise<void>;
  setFocusMode(on: boolean): Promise<void>;
  showNotification(title: string, body: string): Promise<boolean>;
  testNotification(): Promise<boolean>;

  onReminderDue(cb: (p: { id: string; at: number; title: string }) => void): () => void;
  onResume(cb: (p: { from: number; to: number }) => void): () => void;
  onDataChanged(cb: (p: { reason: string }) => void): () => void;
  onOpenSettings(cb: (p: { tab?: string }) => void): () => void;
  onFocusToggle(cb: () => void): () => void;
  /** 全局快捷键 Ctrl+Alt+N：快速笔记 */
  onQuickNote(cb: () => void): () => void;
  /** 全局快捷键 Ctrl+Alt+K：全局搜索 */
  onQuickSearch(cb: () => void): () => void;

  /** 学习陪伴角色包管理（内置 2.5D 高精立绘 + 外部透明 WebM 桌宠包导入） */
  companionPacks?(): Promise<CompanionPackManifest[]>;
  companionImport?(): Promise<{ canceled?: boolean; ok?: boolean; pack?: CompanionPackManifest; error?: string }>;
  companionRemove?(packId: string): Promise<{ ok: boolean; error?: string }>;

  /** 渲染进程异常上报与脱敏诊断日志导出 */
  reportError?(payload: { source?: string; message: string; detail?: string }): Promise<void>;
  exportDiagnostics?(): Promise<DiagnosticsExportResult>;
}

export interface DiagnosticsExportResult {
  ok: boolean;
  canceled?: boolean;
  path?: string;
  size?: number;
  error?: string;
}

declare global {
  interface Window {
    qj: QjApi;
  }
}

export function api(): QjApi {
  if (typeof window === 'undefined' || !window.qj) {
    throw new Error('Z-study 需要桌面客户端（Electron）中运行');
  }
  return window.qj;
}

export function assetUrl(fileName: string): string {
  return `qj://media/assets/${encodeURIComponent(fileName)}`;
}

export function bookUrl(fileName: string): string {
  return `qj://media/books/${encodeURIComponent(fileName)}`;
}

/** 通过 assetId 取 URL（找不到则返回空串） */
export function assetUrlById(assets: Record<string, AssetMeta>, assetId?: string | null): string {
  if (!assetId) return '';
  const a = assets[assetId];
  return a ? assetUrl(a.fileName) : '';
}

export function dataUrlToFile(dataUrl: string, name: string): File {
  const [head, b64] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] || 'application/octet-stream';
  const bin = atob(b64 || '');
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: mime });
}
