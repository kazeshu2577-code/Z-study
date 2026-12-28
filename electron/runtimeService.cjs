'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  crypto = require('node:crypto');
const fsp = require('node:fs/promises'),
  { app } = require('electron');
module.exports = function runtimeService({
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
}) {
  function dirSizeSafe(dir) {
    let total = 0;
    try {
      if (!fs.existsSync(dir)) return 0;
      const st = fs.statSync(dir);
      if (st.isFile()) return st.size;
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) total += dirSizeSafe(full);
        else if (ent.isFile()) {
          try {
            total += fs.statSync(full).size;
          } catch {
            /* ignore */
          }
        }
      }
    } catch {
      /* ignore */
    }
    return total;
  }

  async function dirSizeAsync(dir) {
    try {
      const st = await fsp.stat(dir);
      if (st.isFile()) return st.size;
      let total = 0;
      const ents = await fsp.readdir(dir, { withFileTypes: true });
      for (const ent of ents) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) total += await dirSizeAsync(full);
        else if (ent.isFile()) {
          try {
            total += (await fsp.stat(full)).size;
          } catch {
            /* ignore */
          }
        }
      }
      return total;
    } catch {
      return 0;
    }
  }

  function moodLocation() {
    const bundled = path.join(
      app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'resources'),
      'mood-v1',
    );
    const hasModel = (dir) => {
      try {
        return (
          fs.statSync(path.join(dir, 'model_quantized.onnx')).size === 118308126 &&
          fs.statSync(path.join(dir, 'tokenizer.json')).size === 17082913
        );
      } catch {
        return false;
      }
    };
    if (hasModel(bundled)) return { dir: bundled, source: '随程序提供' };
    const local = path.join(voiceRuntimeDir(), 'mood-v1');
    return { dir: local, source: hasModel(local) ? '沿用本机文件' : '' };
  }

  function runtimeComponents() {
    const voice = voiceCloneStatus();
    const mood = moodLocation();
    const libs = path.join(voiceRuntimeDir(), 'venv', 'Lib', 'site-packages');
    const hasPitch = [libs, path.join(voiceRuntimeDir(), 'cast-v2', 'packages')].some((folder) => {
      try {
        return fs.readdirSync(folder).some((f) => /^parselmouth.*\.pyd$/i.test(f));
      } catch {
        return false;
      }
    });
    const prosody =
      voice.available &&
      hasPitch &&
      ['onnxruntime', 'tokenizers'].every((k) => fs.existsSync(path.join(libs, k, '__init__.py')));
    const rt = voiceRuntimeDir();
    const ocrVenv = path.join(rt, 'ocr-venv');
    const framesDir = path.join(app.getPath('home'), '.dsh-wallpaper-engine', 'cache', 'frames');
    let dshFrames = 0;
    try {
      dshFrames = fs.readdirSync(framesDir).filter((f) => f.endsWith('.png')).length;
    } catch {
      /* ignore */
    }
    const components = [
      {
        key: 'voiceClone',
        label: '声纹克隆（F5-TTS）',
        ok: voice.available,
        detail:
          '用于声纹克隆朗读；缺少时自动回落系统语音。点下方「安装声纹克隆…」打开安装窗口（需要 Python 3.11–3.13 + NVIDIA 显卡；约 6.5 GB）。',
      },
      {
        key: 'moodModel',
        label: '本地多语言语义模型 · MiniLM',
        ok: !!mood.source,
        detail: mood.source
          ? mood.source + '（约 129 MB），用于理解前后句。开启克隆朗读的「上下文语调」时自动加载。'
          : '模型文件缺失或不完整。请重新获取完整的 3.0 便携版。',
      },
      {
        key: 'prosody',
        label: '上下文语调依赖',
        ok: prosody,
        detail: prosody
          ? '已检测到 ONNX Runtime、Tokenizers 和 Praat。切换到克隆朗读后可在声音设置里调节强度。'
          : voice.available
            ? '缺少语义推理或语调处理组件。联网补装后重启应用。'
            : '请先安装上方的声纹克隆环境，语调依赖会一同安装。',
      },
      {
        key: 'voicePacks',
        label: '本机扩展声线',
        ok: !!(voice.castReady || voice.voiceBank),
        detail:
          '可用角色 ' +
          voice.cast.length +
          '/5' +
          ' · 微调权重 ' +
          voice.trained.length +
          '/3 · 英文预设' +
          (voice.voiceBank ? '已就绪' : '未配置') +
          '。这些本机资源不随便携版分发。',
      },
      {
        key: 'mathOcr',
        label: '高精度公式 OCR（Pix2Text）',
        ok: mathOcrAvailable(),
        detail:
          '用于扫描版数学页的公式识别；缺少时回退 RapidOCR / Windows OCR。点「安装 Pix2Text…」自动创建 ocr-venv（约 1.7 GB，首次模型约 1 GB；需要 Python 3.11–3.13）。',
      },
      {
        key: 'rapidOcr',
        label: 'RapidOCR 增强识别',
        ok: rapidOcrAvailable(),
        detail:
          '普通中文 / 数学扫描页增强识别。可点「安装 RapidOCR…」单独安装（约 200 MB）；安装 Pix2Text 或声纹克隆环境时也会一并提供。',
      },
      {
        key: 'dshFrames',
        label: 'DSH 场景壁纸抓帧缓存（可选 · 非运行环境）',
        ok: dshFrames > 0,
        detail:
          dshFrames > 0
            ? '发现 ' + dshFrames + ' 张 1920×1233 高清场景静帧。'
            : '不是需要下载的运行环境：它只是 DSH 的 Wallpaper Engine 插件缓存过的高清静帧。没有也不影响使用——实时 Scene（WebGL）与低清预览图仍可用；想要高清静态帧时，在 DSH 里显示一次对应场景壁纸即可生成。',
      },
    ];
    return { components, dshFrames };
  }

  /** v1.2.1：异步统计目录占用，不再同步阻塞主进程（大目录 9GB 递归扫描改为逐层 await） */
  async function dirSizeBreakdown(dir) {
    let total = 0;
    const children = {};
    try {
      const ents = await fsp.readdir(dir, { withFileTypes: true });
      for (const ent of ents) {
        const full = path.join(dir, ent.name);
        const sz = ent.isDirectory()
          ? await dirSizeAsync(full)
          : ent.isFile()
            ? await (async () => {
                try {
                  return (await fsp.stat(full)).size;
                } catch {
                  return 0;
                }
              })()
            : 0;
        total += sz;
        children[ent.name] = sz;
      }
    } catch {
      /* ignore */
    }
    return { total, children };
  }

  let runtimeStatsCache = { at: 0, data: null };
  const RUNTIME_STATS_CACHE_FILE = path.join(USERDATA, 'runtime-size-v2.json');

  /** 缓存只保存“体积”这类慢数据；组件是否可用 / 文案 / DSH 帧数每次都重新 existsSync 检查，避免升级后显示旧状态 */
  function attachFreshRuntimeComponents(data) {
    if (!data) return data;
    const { components, dshFrames } = runtimeComponents();
    return {
      ...data,
      components,
      dshFrames,
      missingCount: components.filter((x) => !x.ok && !['dshFrames', 'voicePacks'].includes(x.key)).length,
      ts: Date.now(),
    };
  }

  function readRuntimeStatsDiskCache() {
    try {
      const c = JSON.parse(fs.readFileSync(RUNTIME_STATS_CACHE_FILE, 'utf8'));
      if (c && c.data && c.data.items && Date.now() - c.at < 24 * 3600 * 1000) return c;
    } catch {
      /* ignore */
    }
    return null;
  }

  function writeRuntimeStatsDiskCache(at, data) {
    try {
      fs.writeFileSync(RUNTIME_STATS_CACHE_FILE, JSON.stringify({ at, data }), 'utf8');
    } catch {
      /* ignore */
    }
  }

  /** v1.2.1：异步统计目录占用（单次遍历，不再同步阻塞主进程/不再重复扫嵌套目录），结果缓存 12 秒 */
  async function runtimeStats(force) {
    if (!force && runtimeStatsCache.data && Date.now() - runtimeStatsCache.at < 10 * 60 * 1000)
      return attachFreshRuntimeComponents(runtimeStatsCache.data);
    if (!force) {
      const disk = readRuntimeStatsDiskCache();
      if (disk) {
        runtimeStatsCache = { at: disk.at, data: disk.data };
        return attachFreshRuntimeComponents(disk.data);
      }
    }
    const rt = voiceRuntimeDir();
    const { components, dshFrames } = runtimeComponents();
    const [rtScan, dataScan, ocrCacheSize, ocrTmpSize] = await Promise.all([
      dirSizeBreakdown(rt),
      dirSizeBreakdown(DATA_DIR),
      dirSizeAsync(OCR_CACHE_DIR),
      dirSizeAsync(path.join(USERDATA, 'ocr-tmp')),
    ]);
    const items = [
      {
        key: 'voiceRuntime',
        label: 'voice-runtime（声纹克隆环境 + 模型 + OCR 环境）',
        path: rt,
        size: rtScan.total,
      },
      {
        key: 'ocrVenv',
        label: '公式 OCR 运行环境（ocr-venv）',
        path: path.join(rt, 'ocr-venv'),
        size: rtScan.children['ocr-venv'] || 0,
      },
      {
        key: 'hfCache',
        label: 'F5-TTS 模型缓存（hf-cache）',
        path: path.join(rt, 'hf-cache'),
        size: rtScan.children['hf-cache'] || 0,
      },
      { key: 'ocrCache', label: 'OCR 文字缓存（ocr-cache）', path: OCR_CACHE_DIR, size: ocrCacheSize },
      { key: 'data', label: '数据目录（笔记 / 设置 / 课程表 / 提醒）', path: DATA_DIR, size: dataScan.total },
      {
        key: 'assets',
        label: '素材（壁纸 / 图片）',
        path: ASSETS_DIR,
        size: dataScan.children['assets'] || 0,
      },
      { key: 'books', label: '电子书', path: BOOKS_DIR, size: dataScan.children['books'] || 0 },
    ];
    const cleanable = (rtScan.children['tmp'] || 0) + ocrTmpSize + ocrCacheSize;
    const result = {
      items,
      components,
      missingCount: components.filter((x) => !x.ok && !['dshFrames', 'voicePacks'].includes(x.key)).length,
      cleanable,
      dshFrames,
      ts: Date.now(),
    };
    runtimeStatsCache = { at: Date.now(), data: result };
    writeRuntimeStatsDiskCache(runtimeStatsCache.at, result);
    return result;
  }

  /** v1.2.1：启动时只做 existsSync 检查（不扫盘），用于缺环境提示 */
  function runtimeQuickStatus() {
    const { components, dshFrames } = runtimeComponents();
    return {
      missingCount: components.filter((x) => !x.ok && !['dshFrames', 'voicePacks'].includes(x.key)).length,
      dshFrames,
    };
  }

  function cleanRuntimeCaches(scope) {
    const targets = [
      { key: 'voiceTmp', label: 'voice-runtime 临时目录', path: path.join(voiceRuntimeDir(), 'tmp') },
      { key: 'ocrTmp', label: 'OCR 临时图片', path: path.join(USERDATA, 'ocr-tmp') },
      { key: 'ocrCache', label: 'OCR 文字缓存', path: OCR_CACHE_DIR },
    ];
    let total = 0;
    const removed = [];
    for (const t of targets) {
      if ((t.key === 'ocrCache') !== (scope === 'ocr')) continue;
      const before = dirSizeSafe(t.path);
      try {
        fs.rmSync(t.path, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
      const after = dirSizeSafe(t.path);
      const freed = Math.max(0, before - after);
      total += freed;
      removed.push({ key: t.key, label: t.label, freed });
    }
    if (scope === 'ocr') {
      library().corpus.clear();
      ocrResultCache.clear();
      pageCache41.clear();
      noteMath.clear();
    }
    runtimeStatsCache = { at: 0, data: null };
    return { freed: total, removed };
  }

  return { moodLocation, runtimeComponents, runtimeStats, runtimeQuickStatus, cleanRuntimeCaches };
};
