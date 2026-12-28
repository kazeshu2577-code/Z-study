/* Z-study · 一键工程质量门禁（npm run verify / npm run verify:full） */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const FULL = args.has('--full');
const GUARDRAILS_ONLY = args.has('--guardrails-only');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';

// Frozen allowlist of legacy version-suffixed files inherited from v4.x/v5.1.1.
// Do NOT add new entries here; place new modules under domain names per AGENTS.md.
const LEGACY_VERSION_FILES = new Set([
  'electron/batch41.cjs',
  'electron/batch41.ps1',
  'electron/media51.cjs',
  'electron/pages41.cjs',
  'electron/storage51.cjs',
  'electron/syncAssets511.cjs',
  'electron/transfer51.cjs',
  'src/desk51.css',
  'src/lib/desk51.ts',
  'src/lib/jobs4.ts',
  'src/lib/library4.ts',
  'src/lib/pages4.ts',
  'src/lib/review43.ts',
  'src/modules/guide/tour51.css',
  'src/modules/learning/knowledge51.css',
  'src/modules/learning/Knowledge51.tsx',
  'src/modules/notes/Preview51.tsx',
  'src/modules/settings/Desk51.tsx',
  'src/modules/settings/storage51.css',
  'src/modules/settings/Storage51.tsx',
  'src/Style4.tsx',
  'src/System4.tsx',
  'src/Toc4.tsx',
  'src/v4.css',
]);

const TECH_NUMBER_BASENAMES = new Set(['base64', 'sha256', 'sha512', 'utf8', 'md5', 'i18n']);

const PRIVACY_SCAN_DIRS = ['src', 'electron', 'tools', 'test', 'build', 'docs', '.github', 'public'];
const PRIVACY_SCAN_ROOT_FILES = ['AGENTS.md', 'README.md', 'LICENSE-ASSETS.md', 'package.json', 'vite.config.mts', 'tsconfig.json'];
const FORBIDDEN_REPO_EXTS = new Set([
  '.sqlite',
  '.db',
  '.qjpack',
  '.pyc',
  '.wav',
  '.mp3',
  '.ogg',
  '.m4a',
  '.flac',
  '.safetensors',
  '.pem',
  '.key',
  '.env',
]);
const TEXT_SCAN_EXTS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.cjs',
  '.mjs',
  '.mts',
  '.json',
  '.md',
  '.txt',
  '.css',
  '.html',
  '.ps1',
  '.py',
  '.yml',
  '.yaml',
]);
const PRIVACY_CONTENT_EXEMPT = new Set([
  'electron/diagnostics.cjs',
  'test/diagnostics.cjs',
  'tools/verify.mjs',
]);

function collectPrivacyCandidates() {
  const res = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.status === 0 && typeof res.stdout === 'string') {
    return res.stdout
      .split('\0')
      .filter(Boolean)
      .filter((rel) => fs.existsSync(path.join(ROOT, rel)));
  }
  const fallback = [];
  for (const dir of PRIVACY_SCAN_DIRS) {
    for (const rel of walkFiles(dir)) {
      if (/^(?:public\/pdfjs\/|build\/(?:test-|album-test-|case-|regression51-|index511-|shots\/))/.test(rel)) {
        continue;
      }
      fallback.push(rel);
    }
  }
  for (const rel of PRIVACY_SCAN_ROOT_FILES) {
    if (fs.existsSync(path.join(ROOT, rel))) fallback.push(rel);
  }
  return fallback;
}

function checkPrivacyGuardrails(errors) {
  const candidates = collectPrivacyCandidates();

  const secretRules = [
    {
      label: 'hardcoded Windows user path',
      re: /[A-Za-z]:\\+Users\\+(?!<USER>|<user>|<你>|<真实用户名>|张三|Alice|Bob|Carol|User\b|username\b|YourName\b|example\b)[^\\\s"'`>)\]]+/gi,
    },
    {
      label: 'hardcoded POSIX user path',
      re: /(?:^|[\s"'`(=])\/(?:Users|home)\/(?!<USER>|<user>|<你>|<真实用户名>|alice|bob|carol|user\b|username\b|yourname\b|example\b)[^/\s"'`>)\]]+/gi,
    },
    {
      label: 'GitHub token',
      re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
    },
    {
      label: 'API secret key (sk-...)',
      re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g,
    },
    {
      label: 'private key block',
      re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g,
    },
  ];

  for (const rel of candidates) {
    const ext = path.extname(rel).toLowerCase();
    const base = path.basename(rel).toLowerCase();
    if (FORBIDDEN_REPO_EXTS.has(ext) || base === '.env' || base.startsWith('.env.')) {
      errors.push(`Forbidden private/binary artifact in workspace "${rel}" (violates AGENTS.md §1.2).`);
      continue;
    }
    if (!TEXT_SCAN_EXTS.has(ext) || PRIVACY_CONTENT_EXEMPT.has(rel)) continue;
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const rule of secretRules) {
      rule.re.lastIndex = 0;
      const m = rule.re.exec(text);
      if (m) {
        errors.push(`Potential privacy leak (${rule.label}) in "${rel}" — sanitize before commit/push (AGENTS.md §1.2).`);
      }
    }
  }
}

function walkFiles(relDir, out = []) {
  const absDir = path.join(ROOT, relDir);
  if (!fs.existsSync(absDir)) return out;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = `${relDir}/${entry.name}`;
    if (entry.isDirectory()) walkFiles(rel, out);
    else out.push(rel);
  }
  return out;
}

function runCmd(label, cmd, cmdArgs) {
  console.log(`\n=== [${label}] ${cmd} ${cmdArgs.join(' ')} ===`);
  const t0 = Date.now();
  const isWinBatch = process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(cmd);
  const res = isWinBatch
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', [cmd, ...cmdArgs].join(' ')], {
        cwd: ROOT,
        stdio: 'inherit',
      })
    : spawnSync(cmd, cmdArgs, { cwd: ROOT, stdio: 'inherit' });
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  if (res.status !== 0) {
    throw new Error(`${label} failed with exit code ${res.status ?? 1} (${sec}s)`);
  }
  console.log(`PASS [${label}] (${sec}s)`);
}

function readAsarPaths(asarPath) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const pre = Buffer.alloc(16);
    fs.readSync(fd, pre, 0, 16, 0);
    const jsonLen = pre.readUInt32LE(12);
    const jsonBuf = Buffer.alloc(jsonLen);
    fs.readSync(fd, jsonBuf, 0, jsonLen, 16);
    const header = JSON.parse(jsonBuf.toString('utf8'));
    const paths = new Set();
    const visit = (node, prefix) => {
      if (!node || !node.files) return;
      for (const [name, child] of Object.entries(node.files)) {
        const next = prefix ? `${prefix}/${name}` : name;
        if (child.files) visit(child, next);
        else paths.add(next);
      }
    };
    visit(header, '');
    return paths;
  } finally {
    fs.closeSync(fd);
  }
}

function checkGuardrails() {
  console.log('\n=== [Gate 1: Engineering Guardrails] ===');
  const errors = [];
  const warnings = [];

  // 1. Required charter, licenses, docs, and style config files
  const requiredFiles = [
    'LICENSE',
    'LICENSE-ASSETS.md',
    'AGENTS.md',
    'docs/CONTRACT.md',
    'docs/RELEASE_CHECKLIST.md',
    '.editorconfig',
    '.prettierrc.json',
    'vite.config.mts',
    'electron/diagnostics.cjs',
    'src/components/ErrorBoundary.tsx',
    'test/diagnostics.cjs',
    'public/companion/whale-maid/NOTICE.md',
  ];
  for (const rel of requiredFiles) {
    if (!fs.existsSync(path.join(ROOT, rel))) {
      errors.push(`Missing required engineering file: ${rel}`);
    }
  }

  // 2. Diagnostics & ErrorBoundary wiring checks
  const mainTsx = fs.readFileSync(path.join(ROOT, 'src/main.tsx'), 'utf8');
  if (!mainTsx.includes('ErrorBoundary')) {
    errors.push('src/main.tsx must wrap <App /> with <ErrorBoundary>');
  }
  const preloadCjs = fs.readFileSync(path.join(ROOT, 'electron/preload.cjs'), 'utf8');
  if (!preloadCjs.includes('exportDiagnostics') || !preloadCjs.includes('reportError')) {
    errors.push('electron/preload.cjs must expose exportDiagnostics and reportError');
  }
  const mainCjs = fs.readFileSync(path.join(ROOT, 'electron/main.cjs'), 'utf8');
  if (!mainCjs.includes("require('./diagnostics.cjs')") || !mainCjs.includes("'diagnostics:export'")) {
    errors.push('electron/main.cjs must wire diagnostics.cjs and register diagnostics:export IPC');
  }

  // 3. Companion invariants (no voice assets; complete 20 poses / 27 WebP / 7 WebM)
  if (fs.existsSync(path.join(ROOT, 'public/whale/hello.ogg'))) {
    errors.push('Forbidden voice asset detected: public/whale/hello.ogg (violates AGENTS.md §1.4)');
  }
  const packDir = path.join(ROOT, 'public/companion/whale-maid');
  const manifestPath = path.join(packDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    errors.push('Missing built-in companion manifest: public/companion/whale-maid/manifest.json');
  } else {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const poses = Object.entries(manifest.poses || {});
    if (poses.length < 20) {
      errors.push(`Expected >= 20 built-in whale-maid poses, found ${poses.length}`);
    }
    for (const [poseId, pose] of poses) {
      for (const field of ['image', 'blink', 'video']) {
        if (pose[field] && !fs.existsSync(path.join(packDir, pose[field]))) {
          errors.push(`Missing companion asset for pose "${poseId}" (${field}): ${pose[field]}`);
        }
      }
    }
    const packFiles = walkFiles('public/companion/whale-maid');
    const webpCount = packFiles.filter((f) => f.endsWith('.webp')).length;
    const webmCount = packFiles.filter((f) => f.endsWith('.webm')).length;
    if (webpCount < 27) errors.push(`Expected >= 27 companion .webp assets, found ${webpCount}`);
    if (webmCount < 7) errors.push(`Expected >= 7 companion .webm clips, found ${webmCount}`);
  }

  // 4. Ban newly added version-suffixed files outside frozen allowlist
  const codeFiles = [...walkFiles('src'), ...walkFiles('electron')];
  for (const rel of codeFiles) {
    if (!/\d+\.(?:ts|tsx|cjs|js|css|ps1)$/i.test(rel)) continue;
    const stem = path.basename(rel, path.extname(rel)).toLowerCase();
    if (TECH_NUMBER_BASENAMES.has(stem)) continue;
    if (!LEGACY_VERSION_FILES.has(rel)) {
      errors.push(
        `New version-suffixed file "${rel}" is forbidden by AGENTS.md §2.1 — use a domain name instead.`,
      );
    }
  }

  // 5. Soft file-size monitor (report informational count of files > 700 lines)
  const oversized = [];
  for (const rel of codeFiles) {
    if (!/\.(?:ts|tsx|cjs|js)$/i.test(rel) || rel.endsWith('.min.js')) continue;
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/).length;
    if (lines > 700) oversized.push(`${rel} (${lines} lines)`);
  }
  if (oversized.length > 0) {
    warnings.push(
      `Files over 700-line soft cap (${oversized.length} legacy files; extract submodules before expanding): ${oversized.join(', ')}`,
    );
  }

  // 6. Open-source privacy & secret leak guardrails (AGENTS.md §1.2)
  checkPrivacyGuardrails(errors);

  for (const w of warnings) console.log(`INFO: ${w}`);
  if (errors.length > 0) {
    for (const e of errors) console.error(`FAIL: ${e}`);
    throw new Error(`Engineering guardrails failed (${errors.length} issue(s))`);
  }
  console.log('PASS [Gate 1: Engineering Guardrails]');
}

function checkAsarBundle() {
  const asarPath = path.join(ROOT, 'release/win-unpacked/resources/app.asar');
  if (!fs.existsSync(asarPath)) {
    console.log('\nINFO: release/win-unpacked/resources/app.asar not present; skipping ASAR check.');
    return;
  }
  console.log('\n=== [Gate 5b: Packed app.asar Integrity] ===');
  const packed = readAsarPaths(asarPath);
  const mustHave = [
    'electron/main.cjs',
    'electron/preload.cjs',
    'electron/diagnostics.cjs',
    'electron/storage51.cjs',
    'electron/companionPacks.cjs',
    'dist/index.html',
    'dist/companion/whale-maid/manifest.json',
  ];
  const missing = mustHave.filter((p) => !packed.has(p));
  if (missing.length > 0) {
    throw new Error(`app.asar missing required entries: ${missing.join(', ')}`);
  }
  if (packed.has('dist/whale/hello.ogg')) {
    throw new Error('app.asar unexpectedly contains dist/whale/hello.ogg');
  }
  const packedWebp = [...packed].filter(
    (p) => p.startsWith('dist/companion/whale-maid/') && p.endsWith('.webp'),
  ).length;
  const packedWebm = [...packed].filter(
    (p) => p.startsWith('dist/companion/whale-maid/') && p.endsWith('.webm'),
  ).length;
  if (packedWebp < 27 || packedWebm < 7) {
    throw new Error(
      `app.asar companion assets incomplete: webp=${packedWebp} (need >=27), webm=${packedWebm} (need >=7)`,
    );
  }
  console.log(`PASS [Gate 5b: app.asar Integrity] (webp=${packedWebp}, webm=${packedWebm}, diagnostics.cjs present)`);
}

function main() {
  const started = Date.now();
  checkGuardrails();
  if (GUARDRAILS_ONLY) return;

  runCmd('Gate 2: TypeScript Typecheck', NPM, ['run', 'typecheck']);
  runCmd('Gate 3: Unit Test Suite', NPM, ['test']);
  runCmd('Gate 4: Production Build', NPM, ['run', 'build']);

  if (FULL) {
    runCmd('Gate 5a: Electron 9-Stage E2E Smoke', process.execPath, ['tools/e2e-smoke.mjs']);
    checkAsarBundle();
  }

  const totalSec = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`\nALL VERIFICATION GATES PASSED (${FULL ? 'FULL' : 'STANDARD'}, ${totalSec}s)`);
}

try {
  main();
} catch (err) {
  console.error(`\nVERIFY FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
