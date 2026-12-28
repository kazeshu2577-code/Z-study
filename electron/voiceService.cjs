'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  crypto = require('node:crypto');
const { spawn } = require('node:child_process'),
  { shell } = require('electron');
module.exports = function voiceService({ USERDATA, moodLocation, releaseOcr }) {
  /* ---------------------------------------------------------------- 声纹克隆（本地 F5-TTS，实验） */

  let voiceWorker = null;
  let voiceWorkerReady = false;
  let voiceWorkerStarting = null;
  let voiceReqSeq = 0;
  const voicePending = new Map();
  let voiceWorkerStderrTail = '';

  function voiceRuntimeDir() {
    return path.join(USERDATA, 'voice-runtime');
  }
  function voiceRuntimePython() {
    return path.join(voiceRuntimeDir(), 'venv', 'Scripts', 'python.exe');
  }
  function voiceWorkerScriptPath() {
    return path.join(voiceRuntimeDir(), 'voice_clone_worker.py');
  }
  function voiceRefDir() {
    return path.join(voiceRuntimeDir(), 'ref');
  }
  function voiceMetaFile() {
    return path.join(USERDATA, 'voice-clone.json');
  }

  function readVoiceMeta() {
    try {
      return JSON.parse(fs.readFileSync(voiceMetaFile(), 'utf8')) || {};
    } catch {
      return {};
    }
  }
  function writeVoiceMeta(patch) {
    const next = Object.assign({}, readVoiceMeta(), patch || {});
    try {
      fs.writeFileSync(voiceMetaFile(), JSON.stringify(next), 'utf8');
    } catch {
      /* ignore */
    }
    return next;
  }

  function voiceEnginePresent() {
    const lib = path.join(voiceRuntimeDir(), 'venv', 'Lib', 'site-packages');
    return (
      fs.existsSync(voiceRuntimePython()) &&
      fs.existsSync(path.join(lib, 'f5_tts', 'api.py')) &&
      fs.existsSync(path.join(lib, 'torch', '__init__.py'))
    );
  }
  function readCastProfiles() {
    const dir = path.join(voiceRuntimeDir(), 'cast-v2');
    const fitDir = path.join(voiceRuntimeDir(), 'cast-fit-v1');
    try {
      const map = JSON.parse(fs.readFileSync(path.join(dir, 'map.json'), 'utf8'));
      if (!map || typeof map !== 'object') return [];
      const profiles = [];
      for (const [id, entry] of Object.entries(map)) {
        if (!/^[a-z0-9-]+$/i.test(id) || !entry?.text) continue;
        if (!fs.existsSync(path.join(dir, id + '.wav'))) continue;
        const trained = fs.existsSync(path.join(fitDir, id + '.safetensors'));
        const hasAlternate =
          fs.existsSync(path.join(dir, 'alternate', id + '.wav')) ||
          fs.existsSync(path.join(fitDir, id + '-alternate.wav'));
        profiles.push({
          id,
          name: String(entry.name || id),
          desc: String(entry.desc || '本地扩展声线'),
          alternateLabel: String(entry.alternateLabel || '变体声线'),
          hasAlternate,
          trained,
          fixed: Boolean(entry.fixed),
        });
      }
      return profiles;
    } catch {
      return [];
    }
  }
  const spokenCache = new Map();
  let cacheBytes = 0,
    lastUse = Date.now(),
    idleLimit = 10;
  setInterval(() => {
    if (
      !voiceWorker ||
      !voiceWorkerReady ||
      voicePending.size ||
      !idleLimit ||
      Date.now() - lastUse < idleLimit * 60000
    )
      return;
    voiceWorkerReady = false;
    voiceWorker.kill();
  }, 30000).unref();
  function voiceCloneStatus() {
    const castProfiles = readCastProfiles();
    const cast = castProfiles.map((p) => p.id);
    const available = voiceEnginePresent();
    const meta = readVoiceMeta();
    const refReady = !!(meta.refPath && fs.existsSync(meta.refPath));
    let message = '';
    if (!available) message = '本机还没有安装声纹克隆运行环境（F5-TTS + PyTorch CUDA）';
    else if (!refReady) message = '引擎已就绪：请选择参考音频并填写参考文本';
    else message = '引擎已就绪：可以使用声纹克隆朗读';
    return {
      available,
      refReady,
      trained: castProfiles.filter((p) => p.trained).map((p) => p.id),
      cast,
      castProfiles,
      castReady: cast.length > 0,
      voiceBank: ['voices-v1.0.bin', 'kokoro-v1.0.int8.onnx', 'packages'].every((k) =>
        fs.existsSync(path.join(voiceRuntimeDir(), 'voices-v1', k)),
      ),
      refName: meta.refName || '',
      refText: meta.refText || '',
      message,
      workerReady: !!voiceWorkerReady,
    };
  }

  function ensureVoiceWorker() {
    lastUse = Date.now();
    if (voiceWorker && voiceWorkerReady) return Promise.resolve();
    if (voiceWorkerStarting) return voiceWorkerStarting;
    const promise = new Promise((resolve, reject) => {
      const py = voiceRuntimePython();
      if (!fs.existsSync(py)) {
        reject(new Error('本机还没有安装声纹克隆运行环境（voice-runtime）'));
        return;
      }
      try {
        for (const file of ['expression.py', 'voice_adapter.py']) {
          const code = fs.readFileSync(path.join(__dirname, file), 'utf8');
          const dest = path.join(voiceRuntimeDir(), file);
          if (!fs.existsSync(dest) || fs.readFileSync(dest, 'utf8') !== code)
            fs.writeFileSync(dest, code, 'utf8');
        }
        const src = path.join(__dirname, 'voice_clone_worker.py');
        const dst = voiceWorkerScriptPath();
        const code = fs.readFileSync(src, 'utf8');
        let cur = '';
        try {
          cur = fs.readFileSync(dst, 'utf8');
        } catch {
          /* 首次 */
        }
        if (cur !== code) fs.writeFileSync(dst, code, 'utf8');
      } catch (e) {
        reject(new Error('无法准备克隆 worker 脚本：' + ((e && e.message) || e)));
        return;
      }
      const env = Object.assign({}, process.env, {
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
        NO_PROXY: 'localhost,127.0.0.1',
        no_proxy: 'localhost,127.0.0.1',
        ZS_MOOD: moodLocation().dir,
        HF_HOME: path.join(voiceRuntimeDir(), 'hf-cache'),
        HF_HUB_DISABLE_SYMLINKS_WARNING: '1',
      });
      let child;
      try {
        child = spawn(py, [voiceWorkerScriptPath()], {
          cwd: voiceRuntimeDir(),
          env,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (e) {
        reject(e);
        return;
      }
      voiceWorker = child;
      voiceWorkerReady = false;
      voiceWorkerStderrTail = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          child.kill();
        } catch {
          /* ignore */
        }
        reject(new Error('声纹克隆模型加载超时（180 秒）'));
      }, 180000);
      const failStart = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          child.kill();
        } catch {
          /* ignore */
        }
        reject(err);
      };
      let buf = '';
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          let msg = null;
          try {
            msg = JSON.parse(line);
          } catch {
            continue;
          }
          if (msg.event === 'ready') {
            voiceWorkerReady = true;
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve();
            }
          } else if (msg.event === 'fatal') {
            failStart(new Error(msg.error || '声纹克隆模型加载失败'));
          } else if (msg.id && voicePending.has(msg.id)) {
            const pend = voicePending.get(msg.id);
            voicePending.delete(msg.id);
            pend.resolve(msg);
          }
        }
      });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (d) => {
        voiceWorkerStderrTail = (voiceWorkerStderrTail + d).slice(-4000);
      });
      child.on('error', (err) => {
        failStart(err);
      });
      child.on('exit', () => {
        voiceWorker = null;
        voiceWorkerReady = false;
        if (!settled)
          failStart(
            new Error(
              '声纹克隆 worker 意外退出' +
                (voiceWorkerStderrTail ? '：' + voiceWorkerStderrTail.slice(-300) : ''),
            ),
          );
        for (const [, pend] of voicePending) pend.reject(new Error('声纹克隆 worker 已退出'));
        voicePending.clear();
      });
      if (child.stdin)
        child.stdin.on('error', () => {
          /* ignore */
        });
    });
    voiceWorkerStarting = promise;
    promise
      .catch(() => {})
      .finally(() => {
        if (voiceWorkerStarting === promise) voiceWorkerStarting = null;
      });
    return promise;
  }

  async function voiceCloneSetup(payload) {
    try {
      let buf = null;
      if (payload && payload.dataUrl) {
        const m = /^data:audio\/wav;base64,([\s\S]+)$/.exec(String(payload.dataUrl));
        if (!m) return { ok: false, error: '参考音频必须是 wav 数据' };
        buf = Buffer.from(m[1], 'base64');
      } else if (payload && payload.path) {
        buf = fs.readFileSync(payload.path);
      }
      if (!buf || !buf.length) return { ok: false, error: '没有参考音频数据' };
      fs.mkdirSync(voiceRefDir(), { recursive: true });
      const refPath = path.join(voiceRefDir(), 'reference.wav');
      fs.writeFileSync(refPath, buf);
      const name = String((payload && payload.name) || '参考音频').slice(0, 80);
      writeVoiceMeta({
        refPath,
        refName: name,
        refText: String((payload && payload.refText) || ''),
        updatedAt: Date.now(),
      });
      return Object.assign({ ok: true }, voiceCloneStatus());
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  async function voiceCloneSpeak(payload) {
    try {
      const text = String((payload && payload.text) || '').trim();
      if (!text) return { ok: false, error: '没有可朗读的文字' };
      const meta = readVoiceMeta();
      const refPath = meta.refPath && fs.existsSync(meta.refPath) ? meta.refPath : '';
      const refText = String((payload && payload.refText) || meta.refText || '').trim();
      const speaker = String(payload?.speaker || '');
      const preset =
        !!speaker &&
        (castInventory().includes(speaker) ||
          (['af_heart', 'af_bella', 'am_michael', 'am_puck', 'bf_emma', 'bm_george'].includes(speaker) &&
            voiceCloneStatus().voiceBank));
      if (speaker && !preset) return { ok: false, error: '该预设未安装，请检查声音资源包' };
      if (!preset && !refPath) return { ok: false, error: '请先配置原声或选择预设' };
      if (!preset && !refText) return { ok: false, error: '请先填写参考音频的文本内容' };
      lastUse = Date.now();
      idleLimit = [0, 5, 10, 20, 30].includes(payload?.idle) ? payload.idle : 10;
      const key = crypto
        .createHash('sha256')
        .update(JSON.stringify([payload, !preset && refText, !preset && fs.statSync(refPath).mtimeMs]))
        .digest('hex');
      if (spokenCache.has(key)) return spokenCache.get(key);
      releaseOcr(60000);
      await ensureVoiceWorker();
      if (!voiceWorker) return { ok: false, error: '声纹克隆 worker 未启动' };
      const id = 'vc' + ++voiceReqSeq;
      const outDir = path.join(voiceRuntimeDir(), 'tmp');
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, id + '.wav');
      const result = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          voicePending.delete(id);
          reject(new Error('语音克隆超时（180 秒）'));
        }, 180000);
        voicePending.set(id, {
          resolve: (r) => {
            clearTimeout(timer);
            resolve(r);
          },
          reject: (e) => {
            clearTimeout(timer);
            reject(e);
          },
        });
        try {
          voiceWorker.stdin.write(
            JSON.stringify({
              id,
              text,
              refAudio: refPath,
              refText,
              out: outPath,
              speed: Number((payload && payload.speed) || 1),
              englishSpeed: Number(payload?.englishSpeed || 1),
              before: String(payload?.before || '').slice(-180),
              after: String(payload?.after || '').slice(0, 140),
              trained: payload?.trained !== false,
              alternate: payload?.alternate === true,
              strength: Number(payload?.strength || 1),
              pitch: Number(payload?.pitch || 1),
              expressive: payload?.expressive !== false,
              speaker: String(payload?.speaker || ''),
            }) + '\n',
          );
        } catch (e) {
          voicePending.delete(id);
          clearTimeout(timer);
          reject(e);
        }
      });
      if (!result.ok) return { ok: false, error: result.error || '克隆语音合成失败' };
      if (!fs.existsSync(outPath)) return { ok: false, error: '克隆语音文件没有生成' };
      const audioBase64 = fs.readFileSync(outPath).toString('base64');
      try {
        fs.unlinkSync(outPath);
      } catch {
        /* ignore */
      }
      lastUse = Date.now();
      const entry = { ok: true, audioBase64, mood: result.mood, durationSec: result.dur || 0 };
      if (!spokenCache.has(key) && audioBase64.length < 8000000) {
        spokenCache.set(key, entry);
        cacheBytes += audioBase64.length;
        while (cacheBytes > 12000000) {
          const first = spokenCache.keys().next().value;
          cacheBytes -= spokenCache.get(first).audioBase64.length;
          spokenCache.delete(first);
        }
      }
      return entry;
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  function voiceCloneOpenInstaller(repair = false) {
    try {
      const patch = repair === true && voiceEnginePresent();
      if (!patch && voiceEnginePresent()) return { ok: true, alreadyInstalled: true };
      const rt = voiceRuntimeDir();
      fs.mkdirSync(rt, { recursive: true });
      const code = fs.readFileSync(path.join(__dirname, 'voice_clone_setup.ps1'), 'utf8');
      const ps1 = path.join(rt, 'setup-voice-clone.ps1');
      fs.writeFileSync(ps1, code, 'utf8');
      const cmd = path.join(rt, 'install-voice-clone.cmd');
      const lines = [
        '@echo off',
        'chcp 65001 >nul',
        'cd /d "%~dp0"',
        'echo.',
        'echo === Z-study local voice-clone runtime installer ===',
        'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-voice-clone.ps1"' +
          (patch ? ' -ProsodyOnly' : ''),
        'echo.',
        'echo Finished with exit code %errorlevel%.',
        'pause',
        '',
      ];
      fs.writeFileSync(cmd, lines.join('\r\n'), 'utf8');
      void shell.openPath(cmd).then((err) => {
        if (err) console.warn('[voice-clone] open installer failed:', err);
      });
      return { ok: true, path: cmd, script: ps1 };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  /** 打开 Pix2Text / RapidOCR 的 OCR 运行环境安装窗口（安装脚本随应用打包，写入 voice-runtime 后运行） */
  function ocrRuntimeOpenInstaller(mode) {
    try {
      const m = mode === 'rapid' ? 'rapid' : 'math';
      const rt = voiceRuntimeDir();
      fs.mkdirSync(rt, { recursive: true });
      const code = fs.readFileSync(path.join(__dirname, 'ocr_runtime_setup.ps1'), 'utf8');
      const ps1 = path.join(rt, 'ocr_runtime_setup.ps1');
      fs.writeFileSync(ps1, code, 'utf8');
      const cmd = path.join(rt, m === 'rapid' ? 'install-rapidocr.cmd' : 'install-pix2text-ocr.cmd');
      const lines = [
        '@echo off',
        'chcp 65001 >nul',
        'cd /d "%~dp0"',
        'echo.',
        'echo === Z-study OCR runtime installer (' +
          (m === 'rapid' ? 'RapidOCR only' : 'Pix2Text high-precision formula OCR') +
          ') ===',
        'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0ocr_runtime_setup.ps1" -Mode ' + m,
        'echo.',
        'echo Finished with exit code %errorlevel%.',
        'pause',
        '',
      ];
      fs.writeFileSync(cmd, lines.join('\r\n'), 'utf8');
      // 冒烟测试环境只验证脚本写出，不真正弹出安装窗口
      if (!process.env.QJ_SMOKE) {
        void shell.openPath(cmd).then((err) => {
          if (err) console.warn('[ocr-runtime] open installer failed:', err);
        });
      }
      return { ok: true, path: cmd, script: ps1, mode: m };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  return {
    voiceRuntimeDir,
    voiceRuntimePython,
    voiceCloneStatus,
    ensureVoiceWorker,
    voiceCloneSetup,
    voiceCloneSpeak,
    voiceCloneOpenInstaller,
    ocrRuntimeOpenInstaller,
    close() {
      voiceWorker?.kill();
    },
    get busy() {
      return !!voiceWorker;
    },
    get ready() {
      return voiceWorkerReady;
    },
    get bytes() {
      return cacheBytes;
    },
    clear() {
      spokenCache.clear();
      cacheBytes = 0;
    },
    release(delay = 0) {
      if (voiceWorkerReady && !voicePending.size && voiceWorker && Date.now() - lastUse >= delay) {
        voiceWorkerReady = false;
        voiceWorker.kill();
      }
    },
  };
};
