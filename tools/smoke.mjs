// 冒烟测试：以自检模式启动已构建的应用，在渲染进程执行 JS 并截图。
// 用法: node tools/smoke.mjs --name home --jsfile tools/js/home.js --wait 4500
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}

const name = arg('name', 'shot');
const jsFile = arg('jsfile', '');
const wait = arg('wait', '4500');
let js = arg('js', '');
if (jsFile) js = fs.readFileSync(path.resolve(root, jsFile), 'utf8');
if (!js) js = 'JSON.stringify({ title: document.title })';

const outDir = path.join(root, 'build', 'shots');
fs.mkdirSync(outDir, { recursive: true });
const shot = path.join(outDir, name + '.png');

const exe = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
if (path.dirname(shot) !== outDir) throw Error('Invalid test name');
fs.rmSync(shot, { force: true });
const env = {
  ...process.env,
  QJ_BACKUP_OPEN: path.join(root, 'build', 'test-profile', 'test.qjpack'),
  QJ_BACKUP_SAVE: path.join(root, 'build', 'test-profile', 'test.qjpack'),
  QJ_READABLE_SAVE: path.join(root, 'build', 'test-profile', 'readable51.zip'),
  ZS_TEST: process.argv.includes('--clean-profile') ? 'clean' : '1',
  QJ_SMOKE: '1',
  QJ_SMOKE_WAIT: String(wait),
  QJ_SMOKE_SHOT: shot,
  QJ_SMOKE_JS: js,
};
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(exe, ['.'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let stdout = '';
let stderr = '';
child.stdout.on('data', (d) => {
  stdout += d.toString();
});
child.stderr.on('data', (d) => {
  stderr += d.toString();
});

const timer = setTimeout(() => {
  try {
    child.kill();
  } catch {
    /* ignore */
  }
  console.log('SMOKE_TIMEOUT');
  process.exit(2);
}, 420000);

child.on('error', (error) => {
  console.error('SMOKE_LAUNCH_FAILED', error.message);
  clearTimeout(timer);
  process.exitCode = 1;
});
child.on('close', (code) => {
  clearTimeout(timer);
  const lines = stdout.split(/\r?\n/).filter((l) => l.startsWith('SMOKE_RESULT:'));
  if (lines.length) {
    console.log(lines[lines.length - 1]);
  } else {
    console.log('SMOKE_NO_RESULT exit=' + code);
    if (stderr) console.log('STDERR_TAIL:\n' + stderr.split(/\r?\n/).slice(-12).join('\n'));
    const extra = stdout
      .split(/\r?\n/)
      .filter((l) => !l.startsWith('SMOKE_RESULT:'))
      .slice(-8);
    if (extra.length) console.log('STDOUT_TAIL:\n' + extra.join('\n'));
  }
  const interesting = stdout
    .split(/\r?\n/)
    .filter((l) => /^\[reminder\]|^RENDERER_ERR|^SMOKE_TIMEOUT|^\[sync\]|^\[notify\]/.test(l))
    .slice(-20);
  if (interesting.length) console.log('LOGS:\n' + interesting.join('\n'));
  console.log('SHOT ' + shot + ' exists=' + fs.existsSync(shot));
  let report;
  try {
    report = JSON.parse(lines.at(-1)?.slice('SMOKE_RESULT:'.length) || 'null');
  } catch { console.error('SMOKE_BAD_REPORT'); }
  const passed = code === 0 && report?.ok === true && report.result !== false && report.result?.ok !== false && fs.existsSync(shot) && !/^RENDERER_ERR/m.test(stdout);
  process.exitCode = passed ? 0 : 1;
});
