const fs = require('node:fs'),
  ts = require('typescript'),
  test = require('node:test'),
  assert = require('node:assert/strict');
for (const ext of ['.ts', '.tsx'])
  require.extensions[ext] = (mod, f) =>
    mod._compile(
      ts.transpileModule(fs.readFileSync(f, 'utf8'), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
        },
      }).outputText,
      f,
    );
const { sample, portions, digest } = require('../src/lib/coverage.ts');
const { applyMemory, preview, recall } = require('../src/Memory.tsx');
const long = '甲'.repeat(15999) + '🌲' + '\n乙。'.repeat(20000) + '尾段';
test('long range bounded sample covers both ends', () => {
  const s = sample(long);
  assert(s.startsWith('甲') && s.endsWith('尾段') && s.length <= 16000);
});
test('batch extraction preserves surrogate pairs and all characters', async () => {
  let parts = [];
  const result = await digest(long, async (s) => {
    parts.push(s);
    return '要点';
  });
  assert.equal(parts.join(''), long);
  assert(parts.every((s) => s.length <= 16000 && !/[\uD800-\uDBFF]$/.test(s)));
  assert.equal(parts.length, portions(long).length);
  assert(result.includes('要点'));
});
test('empty digest halts early', async () => {
  let n = 0;
  await assert.rejects(() =>
    digest(long, async () => {
      n++;
      return '';
    }),
  );
  assert.equal(n, 1);
});
test('FSRS history, grade, JSON roundtrip and switch', () => {
  global.localStorage = { getItem: () => null };
  let c = { id: 'a', reps: 1, lapses: 0, createdAt: Date.now() - 180000000 };
  assert(applyMemory(c, 2, [{ card: 'a', grade: 2, at: Date.now() - 86400000 }]));
  assert.equal(c.memory.reps, 2);
  c = JSON.parse(JSON.stringify(c));
  assert(preview(c, 0, []));
  assert(recall(c).includes('%'));
  assert(applyMemory(c, 0, []));
  assert.equal(c.lapses, 1);
  assert(c.dueAt > Date.now());
  global.localStorage.getItem = () => 'off';
  assert(!applyMemory(c, 1, []));
  assert(!c.memory);
});
