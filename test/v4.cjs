const fs = require('node:fs'),
  ts = require('typescript'),
  test = require('node:test'),
  assert = require('node:assert/strict');
require.extensions['.ts'] = (mod, f) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(f, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    f,
  );
const { ranges4, entries4 } = require('../src/lib/pages4.ts');
const { tokens4 } = require('../src/lib/library4.ts');
const { job } = require('../src/lib/jobs4.ts');
const album = require('../electron/album.cjs');
test('overlapping non-contiguous ranges', () => {
  assert.deepEqual(ranges4('22,1-8，5至9, 18-20,21'), [
    [1, 9],
    [18, 22],
  ]);
});
test('reject bad or backwards pages', () => {
  for (const s of ['-1', '0-20', '10-8', '2-', '1.1', 'abc']) assert.throws(() => ranges4(s));
});
test('only actual anchors survive, titles deduplicated and sorted', () => {
  const b = [
    { no: 1, loc: 'ch1.xhtml' },
    { no: 8, loc: 'ch8.xhtml' },
  ];
  const a = entries4(
    [
      { n: 8, title: 'B', level: 2 },
      { n: 1, title: 'A' },
      { n: 8, title: 'B' },
      { n: 9, title: 'bad' },
      { title: 'bad' },
    ],
    b,
  );
  assert.deepEqual(
    a.map((x) => x.loc),
    ['ch1.xhtml', 'ch8.xhtml'],
  );
  assert.equal(a[1].level, 2);
});
test('Chinese and multilingual tokenization', () => {
  assert.deepEqual(tokens4('微积分 Integral β'), ['微积', '积分', 'integral', 'β']);
});
test('resource queue recovers after a failed job', async () => {
  const a = [];
  await Promise.allSettled([
    job('A', async () => {
      a.push(1);
      await new Promise((r) => setTimeout(r, 20));
      a.push(2);
      throw Error();
    }),
    job('B', async () => {
      a.push(3);
    }),
  ]);
  assert.deepEqual(a, [1, 2, 3]);
});
test('streaming WAV, chapter timestamps and captions', async () => {
  let invoke;
  const win = { webContents: {} };
  const dir = fs.mkdtempSync('build/album-test-');
  album(
    { handle: (_, f) => (invoke = (op, p) => f({ sender: win.webContents }, op, p)) },
    { showOpenDialog: async () => ({ filePaths: [dir] }) },
    () => win,
  );
  const out = await invoke('begin');
  await invoke('append', { pcm: new Uint8Array(48000), text: '第一章', chapter: true });
  await invoke('append', { pcm: new Uint8Array(24000), text: 'Hello' });
  await invoke('end');
  const wav = fs.readFileSync(out + '/朗读.wav');
  assert.equal(wav.length, 72044);
  assert.equal(wav.readUInt32LE(40), 72000);
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.match(fs.readFileSync(out + '/逐句字幕.srt', 'utf8'), /00:00:01,000 --> 00:00:01,500/);
  assert.match(fs.readFileSync(out + '/章节.txt', 'utf8'), /第一章/);
});
