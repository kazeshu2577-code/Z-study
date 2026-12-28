// Z-study 5.1.1 端到端冒烟回归脚本（供 `npm run test:e2e` 调用）
// 覆盖：首次引导 → 66页PDF预处理与Range流式加载 → 316篇笔记虚拟列表与公式渲染 → 重启现场恢复
//       → 首页补弱与掌握情况 → 设置/存储去重/增量与轻量备份 → 沉浸阅读 → 大肥鱼混合动画与降级
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const keepTemp = process.argv.includes('--keep');

function runStep(label, args, extraEnv = {}, program = process.execPath) {
  const start = Date.now();
  process.stdout.write(`\n[e2e] ▶ ${label} ... `);
  const res = spawnSync(program, args, {
    windowsHide: true,
    cwd: root,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8',
    timeout: 240000,
  });
  const sec = ((Date.now() - start) / 1000).toFixed(1);
  if (res.status !== 0) {
    console.log(`FAIL (${sec}s)`);
    if (res.stdout) console.log(res.stdout.trim());
    if (res.stderr) console.error(res.stderr.trim());
    throw new Error(`E2E stage failed: ${label}`);
  }
  const summary = (res.stdout || '')
    .split(/\r?\n/)
    .find((l) => l.startsWith('SMOKE_RESULT:'));
  console.log(`PASS (${sec}s)${summary ? ' ' + summary.slice('SMOKE_RESULT:'.length, 140) : ''}`);
}

const cleanDir = path.join(root, 'build', 'test-clean');
const profileDir = path.join(root, 'build', 'test-profile');

try {
  fs.rmSync(cleanDir, { recursive: true, force: true });
  fs.rmSync(profileDir, { recursive: true, force: true });

  runStep('Generate 66-page PDF fixture', ['test/pdf-fixture51.mjs']);

  const stages = [
    ['1/9 Fresh interactive tour', ['tools/smoke.mjs', '--name', 'e2e-tour', '--jsfile', 'test/tour51.js', '--wait', '3000', '--clean-profile'], {}],
    ['2/9 PDF classification, Range 206 & smart prep', ['tools/smoke.mjs', '--name', 'e2e-pdf', '--jsfile', 'test/pdf51.js', '--wait', '3000'], { ZS_SAMPLE_PDF: '1' }],
    ['3/9 Seed 316 notes, exam attempt & flashcards', ['tools/smoke.mjs', '--name', 'e2e-seed', '--jsfile', 'test/seed51.js', '--wait', '2400'], {}],
    ['4/9 Weak-spot suggestions & mastery dashboard', ['tools/smoke.mjs', '--name', 'e2e-knowledge', '--jsfile', 'test/knowledge51.js', '--wait', '2600'], {}],
    ['5/9 Windowed notes, KaTeX & outline jump', ['tools/smoke.mjs', '--name', 'e2e-notes', '--jsfile', 'test/notes51.js', '--wait', '2600'], {}],
    ['6/9 Workspace reopen & anchor resume', ['tools/smoke.mjs', '--name', 'e2e-resume', '--jsfile', 'test/resume51.js', '--wait', '2800'], {}],
    ['7/9 Settings, storage51 dedup & delta/light backups', ['tools/smoke.mjs', '--name', 'e2e-settings', '--jsfile', 'test/settings51.js', '--wait', '2600'], {}],
    ['8/9 Immersive PDF reader & candidate TOC', ['tools/smoke.mjs', '--name', 'e2e-reader', '--jsfile', 'test/reader51.js', '--wait', '2600'], {}],
    ['9/9 Companion hybrid WebM, fallback & reduced motion', ['tools/smoke.mjs', '--name', 'e2e-companion', '--jsfile', 'test/expressions47.js', '--wait', '2200'], {}],
  ];

  for (const [label, args, env] of stages) {
    runStep(label, args, env);
  }
  runStep('PDF edits, undo and semantic recovery', ['test/index511.cjs'], {}, path.join(root, 'node_modules/electron/dist/electron.exe'));
  runStep('Local AI privacy, notes and variants', ['test/ai-local51.mjs', 'ai-privacy511', 'ai-flow51', 'variant51']);
  console.log('All 9 core and 4 additional checks passed.');
} finally {
  if (!keepTemp) {
    fs.rmSync(cleanDir, { recursive: true, force: true });
    fs.rmSync(profileDir, { recursive: true, force: true });
    fs.rmSync(path.join(root, 'build', 'probability51.pdf'), { force: true });
    const shotsDir = path.join(root, 'build', 'shots');
    if (fs.existsSync(shotsDir)) {
      for (const f of fs.readdirSync(shotsDir)) {
        if (f.startsWith('e2e-')) fs.rmSync(path.join(shotsDir, f), { force: true });
      }
    }
  }
}
