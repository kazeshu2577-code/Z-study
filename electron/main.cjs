/* Z-study · Electron 主进程：窗口、托盘、文件数据、提醒调度、备份与同步 */
'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  Tray,
  Menu,
  Notification,
  clipboard,
  nativeImage,
  protocol,
  net,
  powerMonitor,
  globalShortcut,
  screen,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const crypto = require('node:crypto');
const { execFile, spawn } = require('node:child_process');
const { buildContextMenuTemplate } = require('./context-menu.cjs');
const { createCompanionPacks } = require('./companionPacks.cjs');
const { createDiagnostics } = require('./diagnostics.cjs');

const { pathToFileURL, fileURLToPath } = require('node:url');

app.setName('Z-study 2');

// 对比版使用独立数据目录，避免测试新功能时改动原版 Z-study 的学习数据。
const USERDATA =
  !app.isPackaged && process.env.ZS_TEST
    ? path.join(__dirname, process.env.ZS_TEST === 'clean' ? '../build/test-clean' : '../build/test-profile')
    : path.join(app.getPath('appData'), 'Z-study-v1.3.0');
try {
  fs.mkdirSync(USERDATA, { recursive: true });
} catch {
  /* ignore */
}
app.setPath('userData', USERDATA);
const storage51=require('./storage51.cjs');
const DATA_DIR=(()=>{
  try{return storage51.mediaRoot(USERDATA)}
  catch(e){
    dialog.showErrorBox('无法连接资料库','请接入存放电子书与素材的磁盘后重新启动。程序将退出，以保护现有资料。\n'+String(e?.message||e))
    app.exit(1)
    throw e
  }
})();
const ASSETS_DIR = path.join(DATA_DIR, 'assets');
const BOOKS_DIR = path.join(DATA_DIR, 'books');
const DEFAULT_BACKUPS_DIR = path.join(USERDATA,'data','backups');
const DATA_FILE = path.join(USERDATA,'data','data.json');
const CONFIG_FILE = path.join(USERDATA, 'config.json');
const RUNTIME_FILE = path.join(USERDATA, 'runtime.json');
const GRAPHICS4 = path.join(USERDATA, 'graphics4.json');
const requested4 = readJsonSync(GRAPHICS4, {}).mode || 'auto';
const primaryMarker = path.join(USERDATA, 'sqlite-primary-v3');
let primary = fs.existsSync(primaryMarker);
function markPrimary() {
  if (!primary) {
    fs.writeFileSync(primaryMarker, 'study.sqlite');
    primary = true;
  }
}
function backgroundKind() {
  if (!primary) return readJsonSync(DATA_FILE, {}).settings?.background?.kind;
  let db;
  try {
    db = new (require('node:sqlite').DatabaseSync)(path.join(USERDATA, 'study.sqlite'), { readOnly: true });
    return JSON.parse(
      db.prepare("SELECT json FROM fields WHERE section='settings' AND name='background'").get()?.json ||
        '{}',
    ).kind;
  } catch {
    return 'video';
  } finally {
    db?.close();
  }
}
const light4 = requested4 === 'lite' || (requested4 === 'auto' && backgroundKind() !== 'video');
if (light4) app.disableHardwareAcceleration();

const MIME = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.pdf': 'application/pdf',
  '.epub': 'application/epub+zip',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.js': 'text/javascript; charset=utf-8',
};

let win = null;
let tray = null;
let isQuitting = false;
let config = {
  syncFolder: '',
  closeToTray: true,
  autoLaunch: false,
  focusMode: false,
  /** 备份位置：空 = C 盘默认（数据目录内 backups/）；否则为绝对路径（如 E:\Z-study-v1.3.0\Backups） */
  backupDir: '',
  windowBounds: { width: 1380, height: 880 },
};
try {
  ensureDirs();
} catch {
  /* ignore */
}
let prevSeenAt = 0;
let startedAt = Date.now();
let runtimeTimer = null;
let schedulerTimer = null;
let syncTimer = null;



/* ---------------------------------------------------------------- utils */

function ensureDirs() {
  for (const d of [DATA_DIR, ASSETS_DIR, BOOKS_DIR]) {
    fs.mkdirSync(d, { recursive: true });
  }
  try {
    fs.mkdirSync(backupsDir(), { recursive: true });
  } catch {
    /* ignore */
  }
}

/* 备份位置：
 * - backupDir 为空 → C 盘默认（数据目录内 backups/）；
 * - 选择其它磁盘（D / E / F …）→ <盘符>:\Z-study-v1.3.0\Backups；也支持任意自定义文件夹；
 * - 配置的磁盘当前不存在（如移动盘拔掉）时，本次运行临时回退到默认目录并在设置页提示，
 *   避免备份写入失败；用户重新选择可用磁盘/路径即可恢复。 */
function backupDirForDrive(letter) {
  const l = String(letter || '').toLowerCase();
  if (!/^[a-z]$/.test(l)) return '';
  if (l === 'c') return DEFAULT_BACKUPS_DIR;
  return path.join(l.toUpperCase() + ':\\', 'Z-study-v1.3.0', 'Backups');
}

function isDriveAvailable(letter) {
  return /^[a-z]$/i.test(String(letter || '')) && fs.existsSync(String(letter).toUpperCase() + ':\\');
}

function configuredBackupsDir() {
  return config.backupDir || DEFAULT_BACKUPS_DIR;
}

function backupsDir() {
  const target = configuredBackupsDir();
  const root = path.parse(target).root;
  if (root && fs.existsSync(root)) return target;
  return DEFAULT_BACKUPS_DIR;
}

/** 当前电脑上检测到的磁盘盘符（C..Z，小写） */
function listAvailableDrives() {
  const out = [];
  for (let code = 67; code <= 90; code += 1) {
    const letter = String.fromCharCode(code);
    try {
      if (fs.existsSync(letter + ':\\')) out.push(letter.toLowerCase());
    } catch {
      /* ignore */
    }
  }
  return out;
}

function readJsonSync(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonSync(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
  fs.renameSync(tmp, file);
}

function saveConfig() {
  try {
    writeJsonSync(CONFIG_FILE, config);
  } catch (e) {
    console.warn('[config] save failed', e.message);
  }
}

function loadConfig() {
  const c = readJsonSync(CONFIG_FILE, null);
  if (c && typeof c === 'object') Object.assign(config, c);
  if (typeof config.backupDir !== 'string') config.backupDir = '';
  // v1.0.2 及以前只存了 backupDrive（'c' / 'd'）：把旧设置迁移到 backupDir
  if (!config.backupDir && config.backupDrive === 'd') config.backupDir = backupDirForDrive('d');
  if (config.backupDrive !== undefined) delete config.backupDrive;
}

function safeJoin(base, rel) {
  const full = path.resolve(base, rel);
  const root = path.resolve(base);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('path escapes data dir');
  return full;
}

function randomName(ext) {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 16) + (ext || '');
}

const companionPacks = createCompanionPacks({ app, DATA_DIR:path.join(USERDATA,'data'), safeJoin, MIME });

/* ---------------------------------------------------------------- protocol */

const registerProtocol=require('./protocol.cjs')({protocol,companionPacks,DATA_DIR,MIME,safeJoin});

/* ---------------------------------------------------------------- data io */

const { archive, merge } = require('./archive.cjs');
let instance;
function library() {
  return (instance ||= archive(USERDATA));
}
function readDataFileSafe() {
  const saved = library().load();
  if (saved) return saved;
  if (primary) throw Error('主数据库缺失，已停止写入。请从最近的完整备份恢复。');
  if (!fs.existsSync(DATA_FILE)) return null;
  const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(data?.notes)) throw Error('数据文件异常，请恢复备份');
  return data;
}
const BOOK_HISTORY = path.join(USERDATA, 'book-history4');
const safeTitle4 = (name) => typeof name === 'string' && /^[a-zA-Z0-9_-]+\.(pdf|epub|txt|md)$/i.test(name);
function keepBooks4(folder, files) {
  const keep = new Set();
  for (const f of files.slice(0, 14)) {
    const snap = readJsonSync(path.join(folder, f), null);
    if (!Array.isArray(snap?.books)) return;
    for (const b of snap.books) if (safeTitle4(b.fileName)) keep.add(b.fileName);
  }
  fs.mkdirSync(BOOK_HISTORY, { recursive: true });
  for (const name of keep) {
    const original = path.join(BOOKS_DIR, name),
      target = path.join(BOOK_HISTORY, name);
    if (!fs.existsSync(target) && fs.existsSync(original) && fs.lstatSync(original).isFile()) {
      try {
        fs.linkSync(original, target);
      } catch {
        try {
          fs.copyFileSync(original, target, fs.constants.COPYFILE_EXCL);
        } catch (e) {
          console.warn('book snapshot', e.code);
        }
      }
    }
  }
  for (const name of fs.readdirSync(BOOK_HISTORY))
    if (safeTitle4(name) && !keep.has(name)) fs.unlinkSync(path.join(BOOK_HISTORY, name));
}
let lastDaily = '';
function dailySnapshot() {
  const k = new Date().toLocaleDateString('sv-SE');
  if (lastDaily === k || (!primary && !fs.existsSync(DATA_FILE))) return;
  try {
    const folder = path.join(USERDATA, 'daily-v3');
    fs.mkdirSync(folder, { recursive: true });
    const f = path.join(folder, k + '.json');
    if (!fs.existsSync(f)) {
      const old = readDataFileSafe();
      if (!old) return;
      writeJsonSync(f, old);
    }
    lastDaily = k;
    const files = fs
      .readdirSync(folder)
      .filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n))
      .sort()
      .reverse();
    for (const entry of files.slice(14)) fs.unlinkSync(path.join(folder, entry));
    keepBooks4(folder, files);
  } catch (e) {
    console.warn('daily backup', e);
  }
}
const { externalize } = require('./attachments.cjs');
function writeDataAtomic(data) {
  dailySnapshot();
  ensureDirs();
  const moved = externalize(data, ASSETS_DIR);
  library().save(data);
  markPrimary();
  return moved;
}
const {
  exportBackup,
  backupCurrentData,
  setBackupDrive,
  setBackupFolder,
  exportReadableBackup,
  importBackup,
  syncNow, isBusy,
} = require('./backups.cjs')({
  USERDATA,
  DATA_DIR,
  DEFAULT_BACKUPS_DIR,
  readDataFileSafe,
  ensureDirs,
  backupsDir,
  config,
  saveConfig,
  writeDataAtomic,
  readJsonSync,
  writeJsonSync,
  backupDirForDrive,
  isDriveAvailable,
  safeJoin,
  merge,
  generation:()=>library().revision(),
  getWindow: () => win,
});
const voiceService = require('./voiceService.cjs')({
  USERDATA,
  moodLocation: () => moodLocation(),
  releaseOcr: (delay) => ocrService.release(delay),
});
const {
  voiceRuntimeDir,
  voiceRuntimePython,
  voiceCloneStatus,
  ensureVoiceWorker,
  voiceCloneSetup,
  voiceCloneSpeak,
  voiceCloneOpenInstaller,
  ocrRuntimeOpenInstaller,
} = voiceService;
const ocrService = require('./ocrService.cjs')({
  USERDATA,
  BOOKS_DIR,
  library,
  config,
  voiceRuntimeDir,
  voiceRuntimePython,
  releaseVoice: (delay) => voiceService.release(delay),
});
const {
  rapidOcrAvailable,
  mathOcrAvailable,
  ocrResultCache,
  OCR_CACHE_DIR,
  noteMath,
  pageCache41,
  searchOcrCache,
  mathOcrPython,
  ocrImage,
} = ocrService;
const { moodLocation, runtimeComponents, runtimeStats, runtimeQuickStatus, cleanRuntimeCaches } =
  require('./runtimeService.cjs')({
    USERDATA,
    DATA_DIR,
    ASSETS_DIR,
    BOOKS_DIR,
    library,
    voiceRuntimeDir,
    voiceCloneStatus,
    mathOcrAvailable,
    rapidOcrAvailable,
    OCR_CACHE_DIR,
    ocrResultCache,
    pageCache41,
    noteMath,
  });

const { translateText } = require('./translation.cjs');

const diagnostics = createDiagnostics({
  USERDATA,
  getAppInfo: () => ({
    appVersion: app.getVersion(),
    isPackaged: app.isPackaged,
    graphicsMode: requested4,
    hardwareAccelerated: !light4,
    sqlitePrimary: primary,
  }),
  getDisplays: () => {
    try {
      return screen.getAllDisplays().map((d) => ({
        width: d.size?.width,
        height: d.size?.height,
        scaleFactor: d.scaleFactor,
      }));
    } catch {
      return [];
    }
  },
  getRuntimeStatus: () => {
    try {
      return runtimeQuickStatus();
    } catch {
      return null;
    }
  },
  getCompanionSummary: () => {
    try {
      return companionPacks.listPacks().map((p) => ({
        id: p.id,
        kind: p.kind,
        builtin: !!p.builtin,
        poseCount: p.poses ? Object.keys(p.poses).length : 0,
      }));
    } catch {
      return null;
    }
  },
});
diagnostics.installGlobalHooks(app);

/* ---------------------------------------------------------------- reminder scheduler */

const {schedulerTick,setSchedule,resumeSchedule}=require('./scheduler.cjs')({getWindow:()=>win,showWindow,Notification});

/* ---------------------------------------------------------------- runtime heartbeat */

function readPrevRuntime() {
  const r = readJsonSync(RUNTIME_FILE, null);
  prevSeenAt = r && Number(r.lastSeenAt) ? Number(r.lastSeenAt) : 0;
}

let startupChecks;
function writeRuntime() {
  if (!startupChecks) {
    const status = voiceCloneStatus();
    startupChecks = {
      ready: runtimeComponents()
        .components.filter((c) => c.ok)
        .map((c) => c.key),
      refReady: status.refReady,
    };
  }
  try {
    writeJsonSync(RUNTIME_FILE, {
      lastSeenAt: Date.now(),
      startedAt,
      appVersion: app.getVersion(),
      startupChecks,
    });
  } catch {
    /* ignore */
  }
}

/* ---------------------------------------------------------------- window & tray */

function showWindow() {
  if (!win || win.isDestroyed()) {
    createWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  try {
    win.flashFrame(false);
  } catch {
    /* ignore */
  }
}

/** 可靠的系统提示：桌面通知 + 窗口闪烁；窗口在托盘时再用托盘气泡兜底。 */
function displaySystemNotification(rawTitle, rawBody) {
  const title = String(rawTitle || 'Z-study');
  const body = String(rawBody || '');
  let shown = false;
  try {
    if (Notification.isSupported()) {
      const n = new Notification({
        title,
        body,
        icon: path.join(__dirname, '..', 'build', 'icon.png'),
        silent: false,
      });
      n.on('click', () => showWindow());
      n.show();
      shown = true;
    }
  } catch (e) {
    console.warn('[notify] failed', e && e.message);
  }
  const windowHidden = !win || win.isDestroyed() || !win.isVisible();
  if (process.platform === 'win32' && tray) {
    if (!shown || windowHidden) {
      try {
        tray.displayBalloon({ iconType: 'info', title, content: body, noSound: false });
        shown = true;
      } catch (e) {
        console.warn('[notify] balloon failed', e && e.message);
      }
    }
  }
  if (win && !win.isDestroyed()) {
    try {
      if (!win.isFocused()) win.flashFrame(true);
    } catch {
      /* ignore */
    }
  }
  if (!shown) {
    try {
      const options = {
        type: 'info',
        title,
        message: body || title,
        buttons: ['知道了'],
      };
      if (win && !win.isDestroyed()) void dialog.showMessageBox(win, options);
      else void dialog.showMessageBox(options);
    } catch {
      /* ignore */
    }
  }
  return shown;
}

function createTray() {
  try {
    const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
    let img = nativeImage.createFromPath(iconPath);
    if (img.isEmpty()) return;
    img = img.resize({ width: 32, height: 32 });
    tray = new Tray(img);
    tray.setToolTip('Z-study 5.1.1 · 学习中心');
    rebuildTrayMenu();
    tray.on('click', () => showWindow());
    tray.on('double-click', () => showWindow());
    tray.on('balloon-click', () => showWindow());
  } catch (e) {
    console.warn('[tray] failed', e.message);
  }
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: '打开 Z-study', click: () => showWindow() },
    { type: 'separator' },
    {
      label: '专注模式',
      type: 'checkbox',
      checked: !!config.focusMode,
      click: (item) => {
        config.focusMode = item.checked;
        saveConfig();
        if (win && !win.isDestroyed()) win.webContents.send('focus:toggle');
      },
    },
    { type: 'separator' },
    {
      label: '退出 Z-study',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createWindow() {
  const bounds = config.windowBounds || { width: 1380, height: 880 };
  win = new BrowserWindow({
    width: bounds.width || 1380,
    height: bounds.height || 880,
    x: bounds.x,
    y: bounds.y,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    title: 'Z-study 5.1.1 · 学习中心',
    backgroundColor: '#f4f2ec',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      additionalArguments: fs.existsSync(path.join(USERDATA, 'professional-default')) ? ['--zstudy-pro'] : [],
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      // 学习倒计时在窗口最小化 / 收起到托盘时也必须准时归零并触发系统提示
      backgroundThrottling: false,
    },
  });
  win.setMenu(null);
  for (const event of ['show', 'hide', 'minimize', 'restore'])
    win.on(event, () => {
      if (!win || win.isDestroyed()) return;
      const visible = event === 'show' || event === 'restore';
      win.webContents.send('visible4', visible);
      if (!visible) {
        voiceService.clear();
        voiceService.release(45000);
        ocrService.release();
      }
    });
  win.once('ready-to-show', () => {
    if (!process.argv.includes('--hidden')) showWindow();
  });
  win.on('close', (e) => {
    if (!isQuitting && config.closeToTray) {
      e.preventDefault();
      win.hide();
      return;
    }
    // closeToTray=false：关闭窗口即退出应用
    if (!isQuitting && !config.closeToTray) isQuitting = true;
    config.windowBounds = (() => {
      const b = win.getBounds();
      return { x: b.x, y: b.y, width: b.width, height: b.height };
    })();
    saveConfig();
  });
  win.on('resize', debounceSaveBounds);
  win.on('move', debounceSaveBounds);
  win.on('focus', () => {
    try {
      win.flashFrame(false);
    } catch {
      /* ignore */
    }
  });

  // 自检模式下把渲染层错误打到 stdout，便于定位
  if (process.env.QJ_SMOKE) {
    win.webContents.on('console-message', (event, level, message) => {
      const lv = typeof level === 'number' ? level : (event && event.level) || 0;
      const msg = message || (event && event.message) || '';
      if (lv === 'error'||lv >= 3) console.log('RENDERER_ERR[' + lv + '] ' + String(msg).slice(0, 600));
      else if(lv==='warning'||lv===2)console.log('RENDERER_WARN[' + lv + '] ' + String(msg).slice(0, 600));
    });
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://') && !url.startsWith('http://localhost')) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F12' && input.shift) {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  // 右键菜单：笔记 / 输入框以及阅读器里选中的文字都支持剪切、复制、粘贴、全选
  win.webContents.on('context-menu', (_event, params) => {
    try {
      const items = buildContextMenuTemplate(params);
      if (!items.length) return;
      Menu.buildFromTemplate(items).popup({ window: win });
    } catch (e) {
      console.warn('[context-menu] failed', e && e.message);
    }
  });

  const devUrl = process.env.QJ_DEV_URL;
  if (devUrl) win.loadURL(devUrl);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  return win;
}

let boundsTimer = null;
function debounceSaveBounds() {
  if (boundsTimer) clearTimeout(boundsTimer);
  boundsTimer = setTimeout(() => {
    if (!win || win.isDestroyed()) return;
    const b = win.getBounds();
    config.windowBounds = { x: b.x, y: b.y, width: b.width, height: b.height };
    saveConfig();
  }, 800);
}

/* ---------------------------------------------------------------- IPC */

function registerIpc() {
storage51.connect({ipcMain,dialog,USERDATA,DATA_DIR,library,config,saveConfig,backupsDir,isBusy,exportBackup,getWindow:()=>win})
  const { english } = require('./english.cjs');
  ipcMain.handle('speech:english', (_, text, voice, rate) => english(text, voice, rate));
  ipcMain.handle('speech:english-voices', () => english());
  ipcMain.handle('runtime:remove', async (_, key) => {
    if (!['voiceClone', 'mathOcr'].includes(key)) throw Error('组件不可移除');
    const voice = key === 'voiceClone',
      target = path.join(voiceRuntimeDir(), voice ? 'venv' : 'ocr-venv');
    if ((voice && voiceService.busy) || (!voice && ocrService.busy))
      throw Error('组件正在使用，请重启后再操作');
    if (fs.realpathSync.native(target).toLowerCase() !== path.resolve(target).toLowerCase())
      throw Error('路径不匹配');
    const answer = await dialog.showMessageBox({
      type: 'warning',
      buttons: ['取消', '移至回收站'],
      cancelId: 0,
      defaultId: 0,
      message: '移除' + (voice ? '声纹克隆环境及其中的语调依赖' : '高精度公式识别环境') + '？',
      detail: target + '\n会影响依赖它的功能。保留学习记录、声线和模型缓存。',
    });
    if (answer.response !== 1) return false;
    await shell.trashItem(target);
    return true;
  });
  require('./album.cjs')(ipcMain, dialog, () => win);
  ipcMain.handle('graphics4', (_, mode) => {
    if (['auto', 'lite', 'gpu'].includes(mode)) writeJsonSync(GRAPHICS4, { mode });
    return { active: light4 ? '轻量' : '硬件加速', mode: readJsonSync(GRAPHICS4, {}).mode || 'auto' };
  });
  ipcMain.handle('sky4', async (_, lat, lon) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
      throw Error('经纬度无效');
    const r = await fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=' +
        lat.toFixed(1) +
        '&longitude=' +
        lon.toFixed(1) +
        '&current=weather_code',
      { signal: AbortSignal.timeout(9000), redirect: 'error' },
    );
    const n = (await r.json()).current?.weather_code;
    if (!Number.isInteger(n)) throw Error('天气暂不可用');
    return n >= 51 ? '雨' : n >= 3 ? '雾' : '晴';
  });
  ipcMain.handle('resources4', (_, release) => {
    if (release) {
      voiceService.clear();
      voiceService.release();
      ocrService.release();
    }
    return {
      mem: Math.round(app.getAppMetrics().reduce((n, p) => n + p.memory.workingSetSize, 0) / 1024),
      voice: voiceService.ready,
      ocr: ocrService.ready,
      cache: Math.round(voiceService.bytes / 1048576),
    };
  });
  let floating;
  ipcMain.handle('float4', () => {
    if (floating && !floating.isDestroyed()) {
      floating.show();
      floating.focus();
      return;
    }
    floating = new BrowserWindow({
      alwaysOnTop: true,
      width: 365,
      height: 355,
      minWidth: 300,
      minHeight: 245,
      autoHideMenuBar: true,
      title: '随手记',
      webPreferences: {
        preload: path.join(__dirname, 'float.cjs'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    floating.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    floating.webContents.on('will-navigate', (e) => e.preventDefault());
    floating.loadFile(path.join(__dirname, 'float.html'));
  });
  ipcMain.handle('float4-session', (e, minutes) => {
    if (
      !floating ||
      floating.isDestroyed() ||
      e.sender !== floating.webContents ||
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 180 ||
      !win ||
      win.isDestroyed()
    )
      return false;
    win.webContents.send('float4-session', minutes);
    return true;
  });
  ipcMain.handle('float4-note', (e, text) => {
    if (
      !floating ||
      floating.isDestroyed() ||
      e.sender !== floating.webContents ||
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > 30000 ||
      !win ||
      win.isDestroyed()
    )
      return false;
    win.webContents.send('float4-note', text);
    return true;
  });
  ipcMain.handle('recover4', async (e, date, id) => {
    if (e.sender !== win?.webContents || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}\.json$/.test(date))
      throw Error('无效快照');
    const b = readJsonSync(path.join(USERDATA, 'daily-v3', date), null)?.books?.find((x) => x.id === id);
    if (!safeTitle4(b?.fileName)) throw Error('书籍不在快照中');
    let src = path.join(BOOK_HISTORY, b.fileName);
    if (!fs.existsSync(src)) src = path.join(BOOKS_DIR, b.fileName);
    if (!fs.existsSync(src) || !fs.lstatSync(src).isFile()) throw Error('原文件已不存在，请使用完整备份');
    const name = randomName(path.extname(b.fileName));
    await fsp.copyFile(src, path.join(BOOKS_DIR, name), fs.constants.COPYFILE_EXCL);
    return name;
  });
  ipcMain.handle('daily:list', () => {
    const dir = path.join(USERDATA, 'daily-v3');
    return fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n))
          .sort()
          .reverse()
      : [];
  });
  ipcMain.handle('daily:read', (_, file) => {
    if (typeof file !== 'string' || !/^\d{4}-\d{2}-\d{2}\.json$/.test(file)) throw Error('日期无效');
    const d = JSON.parse(fs.readFileSync(path.join(USERDATA, 'daily-v3', file), 'utf8'));
    if (!Array.isArray(d.notes) || !Array.isArray(d.books)) throw Error('快照不完整');
    return d;
  });
  require('./dataIpc.cjs')({
    ipcMain,
    library,
    readDataFileSafe,
    dailySnapshot,
    readJsonSync,
    writeDataAtomic,
    USERDATA,
    ASSETS_DIR,
    DATA_DIR,
    config,
    markPrimary,
  });
  /* ---------- 壁纸文件夹扫描（v1.0.14） ---------- */

  require('./wallpaper.cjs')({
    ipcMain,
    getWindow: () => win,
    importAssetFromPath,
    randomName,
    ensureDirs,
    ASSETS_DIR,
  });

  ipcMain.handle('asset:delete', async (_e, relPath) => {
    if(typeof relPath!=='string'||!/^books\/[^/\\:]+$/i.test(relPath))throw Error('无效的教材位置')
    const full = safeJoin(BOOKS_DIR, relPath.slice(6));
    await fsp.rm(full,{force:true})
  });

  ipcMain.handle('book:pick', async () => {
    const fixture=!app.isPackaged && process.env.ZS_TEST && process.env.QJ_SMOKE && process.env.ZS_SAMPLE_PDF
    const r = fixture ? {canceled:false,filePaths:[path.join(__dirname,'../build/',fixture==='mixed'?'mixed51.pdf':'probability51.pdf')]} : await dialog.showOpenDialog(win, {
      title: '导入电子书',
      properties: ['openFile'],
      filters: [{ name: '电子书', extensions: ['pdf', 'epub', 'txt', 'md'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const src = r.filePaths[0];
    const ext = path.extname(src).toLowerCase();
    const format = ext === '.pdf' ? 'pdf' : ext === '.epub' ? 'epub' : ext === '.md' ? 'md' : 'txt';
    const fileName = randomName(ext);
    ensureDirs();
    await fsp.copyFile(src, path.join(BOOKS_DIR, fileName));
    const st = await fsp.stat(path.join(BOOKS_DIR,fileName));
    return {
      fileName,
      format,
      size: st.size,
      title: path.basename(src, path.extname(src)),
      url: `qj://media/books/${encodeURIComponent(fileName)}`,
    };
  });

  ipcMain.handle('backup:export', async () => exportBackup());
  ipcMain.handle('backup:export-readable', async (_e, data) => exportReadableBackup(data));
  ipcMain.handle('runtime:stats', async (_e, force) => runtimeStats(Boolean(force)));
  ipcMain.handle('runtime:quick-status', async () => runtimeQuickStatus());
  ipcMain.handle('ocr:device', (_event, device) => {
    if (device === 'auto' || device === 'cpu') {
      config.mathDevice = device;
      saveConfig();
    }
    return config.mathDevice === 'cpu' ? 'cpu' : 'auto';
  });
  ipcMain.handle('runtime:cleanup', async (_event, scope) => cleanRuntimeCaches(scope));
  ipcMain.handle('runtime:open', async (_e, key) => {
    const map = {
      voiceRuntime: voiceRuntimeDir(),
      ocrVenv: path.join(voiceRuntimeDir(), 'ocr-venv'),
      ocrCache: OCR_CACHE_DIR,
      data: DATA_DIR,
      assets: ASSETS_DIR,
      books: BOOKS_DIR,
      hfCache: path.join(voiceRuntimeDir(), 'hf-cache'),
      dshFrames: path.join(app.getPath('home'), '.dsh-wallpaper-engine', 'cache', 'frames'),
    };
    const target = map[key];
    if (!target) return false;
    try {
      fs.mkdirSync(target, { recursive: true });
      await shell.openPath(target);
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('runtime:ocr-open-installer', async (_e, mode) => ocrRuntimeOpenInstaller(mode));
  ipcMain.handle('backup:import', async () => importBackup());

  ipcMain.handle('backup:state', async () => {
    const configuredDir = configuredBackupsDir();
    const root = path.parse(configuredDir).root;
    const letterMatch = /^([a-zA-Z]):/.exec(configuredDir);
    const drive = letterMatch ? letterMatch[1].toLowerCase() : 'c';
    const standardDir = backupDirForDrive(drive);
    const custom = !!(
      config.backupDir &&
      (!standardDir || path.resolve(configuredDir).toLowerCase() !== path.resolve(standardDir).toLowerCase())
    );
    return {
      dir: backupsDir(),
      configuredDir,
      configuredAvailable: !!root && fs.existsSync(root),
      drive,
      custom,
      defaultDir: DEFAULT_BACKUPS_DIR,
      availableDrives: listAvailableDrives(),
    };
  });

  ipcMain.handle('backup:set-drive', async (_e, drive) => setBackupDrive(drive));
  ipcMain.handle('backup:set-folder', async (_e, folder) => setBackupFolder(folder));
  ipcMain.handle('backup:pick-folder', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: '选择备份文件夹',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (r.canceled || !r.filePaths[0]) return { canceled: true };
    return setBackupFolder(r.filePaths[0]);
  });

  ipcMain.handle('translate:text', async (_e, payload) => translateText(payload));
  ipcMain.handle('study:history', (_, id) => library().history(id));
  ipcMain.handle('study:search', (_, q) => library().corpus.query(q));
  ipcMain.handle('study:find', (_, q) => library().find(q));
  require('./assistant.cjs')({ ipcMain, USERDATA, readJsonSync, writeJsonSync });

  ipcMain.handle('ocr:note-source', (_e, text) => noteMath.recover(text));
  ipcMain.handle('ocr:pages41', (_e, ...args) => pageCache41.load(...args));
  ipcMain.handle('ocr:save41', (_e, ...args) => pageCache41.save(...args));
  ipcMain.handle('ocr:image', async (_e, dataUrl, context) => ocrImage(dataUrl, context));
  ipcMain.handle('ocr:cache-search', async (_e, query) => searchOcrCache(query));
  ipcMain.handle('voice:clone-status', async () => voiceCloneStatus());
  ipcMain.handle('voice:clone-warm', async () => {
    try {
      await ensureVoiceWorker();
      return { ok: true, workerReady: true };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle('voice:clone-setup', async (_e, payload) => voiceCloneSetup(payload));
  ipcMain.handle('voice:clone-speak', async (_e, payload) => voiceCloneSpeak(payload));
  ipcMain.handle('voice:clone-open-installer', async (_e, repair) => voiceCloneOpenInstaller(repair));

  ipcMain.handle('sync:pick-folder', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: '选择同步文件夹（可用网盘同步目录）',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    config.syncFolder = r.filePaths[0];
    config.lastSyncAt = config.lastSyncAt || null;
    saveConfig();
    return config.syncFolder;
  });

  ipcMain.handle('sync:set-folder', async (_e, folder) => {
    config.syncFolder = folder || '';
    saveConfig();
  });

  ipcMain.handle('sync:now', async () => syncNow('manual'));

  ipcMain.handle('sync:state', async () => ({
    folder: config.syncFolder || '',
    lastSyncAt: config.lastSyncAt || null,
    lastResult: config.lastResult || '',
  }));

  ipcMain.handle('open:data-dir', async () => {
    await shell.openPath(DATA_DIR);
  });
  ipcMain.handle('open:folder', async (_e, folder) => {
    if (
      typeof folder !== 'string' ||
      !path.isAbsolute(folder) ||
      folder.startsWith('\\\\') ||
      !fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()
    )
      throw Error('请选择本机文件夹');
    await shell.openPath(folder);
  });

  ipcMain.handle('runtime:get', async () => ({
    lastSeenAt: prevSeenAt,
    startedAt,
    appVersion: app.getVersion(),
    dataDir: DATA_DIR,
    backupDir: backupsDir(),
    backupDrive: ((path.parse(configuredBackupsDir()).root || 'C:\\').charAt(0) || 'C').toLowerCase(),
    syncFolder: config.syncFolder || '',
    platform: process.platform,
  }));

  ipcMain.handle('schedule:set', async (_e, payload) => {
    if (!payload) return;
    setSchedule(payload.reminders, payload.settings);
  });

  ipcMain.handle('autoLaunch:set', async (_e, on) => {
    config.autoLaunch = !!on;
    saveConfig();
    try {
      app.setLoginItemSettings({
        openAtLogin: !!on,
        path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath,
        args: ['--hidden'],
      });
    } catch (e) {
      console.warn('[autolaunch]', e.message);
    }
  });

  ipcMain.handle('closeToTray:set', async (_e, on) => {
    config.closeToTray = !!on;
    saveConfig();
  });

  ipcMain.handle('focus:set', async (_e, on) => {
    config.focusMode = !!on;
    saveConfig();
    rebuildTrayMenu();
  });

  ipcMain.handle('notify:show', async (_e, title, body) => {
    return displaySystemNotification(title, body);
  });

  ipcMain.handle('notify:test', async () => {
    return displaySystemNotification(
      'Z-study · 通知测试',
      '后台通知工作正常，关闭窗口或最小化到托盘后也会继续提醒你。',
    );
  });

  ipcMain.handle('app:info', async () => ({
    version: app.getVersion(),
    dataDir: DATA_DIR,
    platform: process.platform,
    userData: USERDATA,
  }));

  ipcMain.handle('companion:packs', async () => companionPacks.listPacks());
  ipcMain.handle('companion:import', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: '选择角色包文件夹（支持 Z-study 清单或白龙娘透明 WebM 素材清单）',
      properties: ['openDirectory'],
    });
    if (r.canceled || !r.filePaths[0]) return { canceled: true };
    return companionPacks.importPackFolder(r.filePaths[0]);
  });
  ipcMain.handle('companion:remove', async (_e, packId) => companionPacks.removePack(packId));

  ipcMain.handle('diagnostics:log', async (_e, payload) => {
    diagnostics.writeLog(
      'ERROR',
      payload?.source || 'renderer',
      payload?.message || 'Unknown renderer error',
      payload?.detail || '',
    );
  });
  ipcMain.handle('diagnostics:export', async () => {
    try {
      return await diagnostics.exportWithDialog({ app, dialog, getWindow: () => win });
    } catch (e) {
      diagnostics.writeLog('ERROR', 'diagnostics:export', e?.message || String(e), e?.stack || '');
      return { ok: false, error: String(e?.message || e) };
    }
  });
}

async function importAssetFromPath(src) {
  const ext=path.extname(src).toLowerCase();
  return storage51.ingest(ASSETS_DIR,src,ext,path.basename(src),MIME[ext]||'application/octet-stream')
}

/* ---------------------------------------------------------------- app lifecycle */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());

  app.whenReady().then(() => {
    ensureDirs();
    loadConfig();
    readPrevRuntime();
    startedAt = Date.now();
    if (process.platform === 'win32') app.setAppUserModelId('com.zstudy.desktop2');
    registerProtocol();
    registerIpc();
    require('./mentorWorker.cjs')({
      app,
      ipcMain,
      USERDATA,
      moodLocation,
      voiceRuntimePython,
      mathOcrPython,
    });
    createWindow();
    createTray();
    writeRuntime();
    runtimeTimer = setInterval(writeRuntime, 5000);
    schedulerTimer = setInterval(schedulerTick, 3000);
    syncTimer = setInterval(() => {
      if (!config.syncFolder) return;
      // 以渲染层写入 settings.sync.auto 为准（关闭自动同步后不再定时同步）
      if (library().field('settings', 'sync')?.auto === false) return;
      void syncNow('auto');
    }, 45000);

    powerMonitor.on('resume',resumeSchedule);

    // v1.1 快捷入口：全局快捷键 → 快速笔记 / 全局搜索
    try {
      if (
        !globalShortcut.register('CommandOrControl+Alt+N', () => {
          showWindow();
          if (win && !win.isDestroyed()) win.webContents.send('quick:note');
        })
      )
        globalShortcut.register('CommandOrControl+Alt+Shift+N', () => {
          showWindow();
          win?.webContents.send('quick:note');
        });
      if (
        !globalShortcut.register('CommandOrControl+Alt+K', () => {
          showWindow();
          if (win && !win.isDestroyed()) win.webContents.send('quick:search');
        })
      )
        globalShortcut.register('CommandOrControl+Alt+Shift+K', () => {
          showWindow();
          win?.webContents.send('quick:search');
        });
    } catch {
      /* ignore */
    }

    if (!app.isPackaged && process.env.QJ_SMOKE) runSmoke();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    try {
      globalShortcut.unregisterAll();
    } catch {
      /* ignore */
    }
    writeRuntime();
    try {
      ocrService.close();
      voiceService.close();
    } catch {
      /* ignore */
    }
  });
  app.on('will-quit', () => instance?.close());
  app.on('window-all-closed', () => {
    // 关闭到托盘时窗口不会真正关闭（close 事件已拦截）；
    // 走到这里说明用户选择了"关闭即退出"或从托盘退出，直接退出应用。
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else showWindow();
  });
}

/* ---------------------------------------------------------------- smoke (verification) */

async function runSmoke() {
  try {
    await new Promise((r) => {
      if (win.webContents.isLoading()) win.webContents.once('did-finish-load', r);
      else r(null);
    });
    await new Promise((r) => setTimeout(r, Number(process.env.QJ_SMOKE_WAIT || 3500)));
    const js = process.env.QJ_SMOKE_JS;
    let result = null;
    if (js) {
      result = await win.webContents.executeJavaScript(js, true);
    }
    const outShot = process.env.QJ_SMOKE_SHOT;
    if (outShot) {
      const img = await win.webContents.capturePage();
      await fsp.mkdir(path.dirname(outShot), { recursive: true });
      await fsp.writeFile(outShot, img.toPNG());
    }
    console.log('SMOKE_RESULT:' + JSON.stringify({ ok: true, result }));
  } catch (e) {
    console.log('SMOKE_RESULT:' + JSON.stringify({ ok: false, error: String((e && e.stack) || e) }));
  } finally {
    setTimeout(() => {
      isQuitting = true;
      app.quit();
    }, 400);
  }
}
