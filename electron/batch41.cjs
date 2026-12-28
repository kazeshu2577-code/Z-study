const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

// One in-flight page. A stuck engine falls back to the single-image recognizer.
module.exports = function batchWorker(root) {
  let child,
    pending,
    idle,
    queue = Promise.resolve(),
    disabled = false;
  function stop(proc = child) {
    if (!proc || proc !== child) return;
    child = null;
    clearTimeout(idle);
    pending?.('');
    proc.kill();
  }
  function start() {
    const script = path.join(root, 'batch41.ps1');
    fs.writeFileSync(script, fs.readFileSync(path.join(__dirname, 'batch41.ps1')));
    const proc = (child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
    ));
    for (const s of [proc, proc.stdin, proc.stdout]) s.on('error', () => stop(proc));
    proc.on('exit', () => stop(proc));
    const lines = readline.createInterface({ input: proc.stdout, crlfDelay: Infinity });
    lines.on('line', (line) => {
      if (child !== proc) return;
      try {
        if (Array.isArray(JSON.parse(line).results)) return pending?.(line);
      } catch {}
      stop(proc);
    });
    return proc;
  }
  async function recognize(file) {
    if (disabled) return '';
    clearTimeout(idle);
    const proc = child || start();
    return new Promise((resolve) => {
      const timer = setTimeout(() => stop(proc), 30000);
      pending = (answer) => {
        clearTimeout(timer);
        pending = null;
        if (answer) idle = setTimeout(() => stop(proc), 30000);
        else disabled = true;
        resolve(answer);
      };
      proc.stdin.write(file + '\n');
    });
  }
  return {
    run(file) {
      queue = queue
        .then(() => recognize(file))
        .catch(() => {
          stop();
          return '';
        });
      return queue;
    },
    close() {
      disabled = true;
      stop();
    },
  };
};
