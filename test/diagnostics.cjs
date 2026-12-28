'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const { sanitizeText, createDiagnostics } = require('../electron/diagnostics.cjs');

async function main() {
  // 1. Secret & path redaction unit tests
  const sample = [
    'OpenAI key: sk-proj-abcDEF1234567890xyz',
    'Header: Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secret',
    'Query: api_key=my_super_secret_token_999&foo=bar',
    'Win path: C:\\Users\\AliceSecret\\Desktop\\notes.md',
    'Posix path: /Users/BobHidden/Documents/book.pdf and /home/CarolHidden/app',
    `Current home: ${path.join(os.homedir(), 'Z-study', 'secret.txt')}`,
  ].join('\n');

  const clean = sanitizeText(sample);
  assert(!clean.includes('sk-proj-abcDEF1234567890xyz'), 'sk- API key must be redacted');
  assert(!clean.includes('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'), 'Bearer token must be redacted');
  assert(!clean.includes('my_super_secret_token_999'), 'api_key value must be redacted');
  assert(!clean.includes('AliceSecret'), 'Windows username must be redacted');
  assert(!clean.includes('BobHidden'), 'macOS username must be redacted');
  assert(!clean.includes('CarolHidden'), 'Linux username must be redacted');
  assert(clean.includes('<HOME>'), 'Current homedir should be replaced with <HOME>');
  assert(clean.includes('[REDACTED_KEY]'), 'sk- key should become [REDACTED_KEY]');
  assert(clean.includes('[REDACTED]'), 'Bearer/api_key should become [REDACTED]');

  // 2. Log rotation + sanitized diagnostics ZIP export test
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zstudy-diag-test-'));
  try {
    const diag = createDiagnostics({
      USERDATA: tmpDir,
      maxBytes: 220,
      getAppInfo: () => ({
        appVersion: '5.1.1',
        isPackaged: false,
        graphicsMode: 'lite',
        hardwareAccelerated: false,
        sqlitePrimary: true,
      }),
      getDisplays: () => [{ width: 1920, height: 1080, scaleFactor: 1.25 }],
      getRuntimeStatus: () => ({ missingCount: 0, dshFrames: 0 }),
      getCompanionSummary: () => [{ id: 'whale-maid', kind: 'hybrid', builtin: true, poseCount: 20 }],
    });

    diag.writeLog(
      'ERROR',
      'renderer:test',
      'Failed request with sk-liveSecretKey9876543210',
      'at C:\\Users\\PrivatePerson\\AppData\\Roaming\\Z-study\\foo.js\nAuthorization: Bearer topSecretToken123456',
    );
    diag.writeLog('WARN', 'main:test', 'Second log line to trigger rotation beyond 220 bytes '.repeat(4));
    diag.writeLog('INFO', 'main:test', 'Post-rotation healthy entry');

    assert(fs.existsSync(diag.logFile), 'zstudy.log should exist');
    assert(fs.existsSync(diag.prevFile), 'zstudy.prev.log should exist after rotation');

    const rawCombined =
      fs.readFileSync(diag.logFile, 'utf8') + '\n' + fs.readFileSync(diag.prevFile, 'utf8');
    assert(!rawCombined.includes('sk-liveSecretKey9876543210'), 'Active/rotated logs must not leak API key');
    assert(!rawCombined.includes('PrivatePerson'), 'Active/rotated logs must not leak username');
    assert(!rawCombined.includes('topSecretToken123456'), 'Active/rotated logs must not leak Bearer token');

    const zipPath = path.join(tmpDir, 'out', 'diagnostics.zip');
    const res = await diag.buildDiagnosticsZip(zipPath);
    assert.equal(res.ok, true);
    assert(res.size > 100, 'Diagnostics ZIP should be non-empty');
    assert(fs.existsSync(zipPath), 'Diagnostics ZIP file must exist on disk');

    const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
    assert(zip.file('system-info.json'), 'ZIP must include system-info.json');
    assert(zip.file('logs/zstudy.log'), 'ZIP must include logs/zstudy.log');
    assert(zip.file('logs/zstudy.prev.log'), 'ZIP must include logs/zstudy.prev.log');

    const sysJsonText = await zip.file('system-info.json').async('string');
    const sysInfo = JSON.parse(sysJsonText);
    assert.equal(sysInfo.app.version, '5.1.1');
    assert.equal(sysInfo.app.graphicsMode, 'lite');
    assert.equal(sysInfo.app.sqlitePrimary, true);
    assert.equal(sysInfo.displays[0].scaleFactor, 1.25);
    assert.equal(sysInfo.companion[0].poseCount, 20);
    assert(typeof sysInfo.privacyNote === 'string' && sysInfo.privacyNote.includes('不含笔记正文'));

    const allZipText = [
      sysJsonText,
      await zip.file('logs/zstudy.log').async('string'),
      await zip.file('logs/zstudy.prev.log').async('string'),
    ].join('\n');
    assert(!allZipText.includes('sk-liveSecretKey9876543210'), 'ZIP must not leak API key');
    assert(!allZipText.includes('PrivatePerson'), 'ZIP must not leak Windows username');
    assert(!allZipText.includes('topSecretToken123456'), 'ZIP must not leak Bearer token');

    console.log('test/diagnostics.cjs PASS (redaction + rotation + sanitized ZIP verified)');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
