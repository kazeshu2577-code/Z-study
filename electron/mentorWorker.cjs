'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  readline = require('node:readline');
const { spawn } = require('node:child_process');
module.exports = function mentorWorker({
  app,
  ipcMain,
  USERDATA,
  moodLocation,
  voiceRuntimePython,
  mathOcrPython,
}) {
  const cache = path.join(USERDATA, 'mentor-vectors-v1.sqlite');
  let child,
    waiting,
    timer,
    clearing = false;
  const stop = () => {
    clearTimeout(timer);
    const proc = child;
    child = undefined;
    if (waiting) {
      waiting.reject(Error('本地向量服务已退出'));
      waiting = undefined;
    }
    proc?.kill();
  };
  function start() {
    const dir = moodLocation();
    const bundled = path.join(
      app.getPath('appData'),
      'Z-study-v1.3.0',
      'voice-runtime',
      'venv',
      'Scripts',
      'python.exe',
    );
    const python = [voiceRuntimePython(), mathOcrPython(), ...(!app.isPackaged ? [bundled] : [])].find(
      (p) =>
        p &&
        fs.existsSync(p) &&
        ['onnxruntime', 'tokenizers', 'numpy'].every((lib) =>
          fs.existsSync(path.resolve(path.dirname(p), '..', 'Lib', 'site-packages', lib)),
        ),
    );
    if (!python || !dir.source) throw Error('缺少本机语义运行环境');
    const script = fs.readFileSync(path.join(__dirname, 'mentor_vectors.py'), 'utf8');
    const proc = spawn(python, ['-I', '-B', '-u', '-X', 'utf8', '-c', script, dir.dir, cache], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    child = proc;
    const failed = () => {
      if (child === proc) stop();
    };
    proc.on('error', failed);
    proc.once('exit', failed);
    proc.stdin.on('error', failed);
    proc.stderr.resume();
    readline.createInterface({ input: proc.stdout }).on('line', (line) => {
      if (child !== proc || !waiting) return;
      try {
        const v = JSON.parse(line);
        if (v.error) throw Error('计算失败');
        clearTimeout(timer);
        waiting.resolve(v);
        waiting = undefined;
        timer = setTimeout(stop, 120000);
      } catch {
        failed();
      }
    });
  }
  app.on('before-quit', stop);
  ipcMain.handle('mentor:vector', async (_, request) => {
    if (clearing) throw Error('索引正在清理');
    if (request.clear) {
      clearing = true;
      try {
        stop();
        // TerminateProcess returns before Windows has released the SQLite handles.
        for (const suffix of ['-journal', '-wal', '-shm', '']) {
          for (let attempt = 0; ; attempt++) {
            try {
              await fs.promises.unlink(cache + suffix);
              break;
            } catch (error) {
              if (error.code === 'ENOENT') break;
              if (attempt >= 12 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
              await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
            }
          }
        }
        return { scores: [], added: 0 };
      } finally {
        clearing = false;
      }
    }
    if (waiting) throw Error('服务忙');
    if (
      !Array.isArray(request.texts) ||
      request.texts.length > 64 ||
      request.texts.some((t) => typeof t !== 'string' || t.length > 1200) ||
      typeof request.query !== 'string' ||
      request.query.length > 2000
    )
      throw Error('输入过长');
    if (!child) start();
    clearTimeout(timer);
    return new Promise((resolve, reject) => {
      waiting = { resolve, reject };
      timer = setTimeout(stop, 90000);
      child.stdin.write(JSON.stringify(request) + '\n');
    });
  });
  return stop;
};
