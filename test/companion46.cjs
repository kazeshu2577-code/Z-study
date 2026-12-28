const fs = require('node:fs'),
  test = require('node:test'),
  assert = require('node:assert/strict'),
  ts = require('typescript');
require.extensions['.ts'] = (m, f) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(f, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    f,
  );
const {
  defaults,
  prefs,
  position,
  dropPosition,
  nightKey,
  phrases,
  response,
} = require('../src/modules/companion/model.ts');
test('位置随窗口缩放，边缘收起和恢复位置均在屏幕内', () => {
  assert.equal(dropPosition(-80, 10, 100, 200, 840, 570).docked, 'left');
  assert.equal(dropPosition(771, 520, 100, 200, 840, 570).docked, 'right');
  for (const size of [40, 68, 100, 134, 217, 300])
    for (const [width, height] of [
      [1900, 1120],
      [680, 480],
      [390, 600],
    ]) {
      const { x, y, w, h } = position({ ...defaults, size, x: 0.9, y: 0.96 }, width, height);
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
    }
  assert.equal(prefs({ size: 'bad' }).size, 100);
  for (const [size, v] of [
    ['sm', 68],
    ['md', 100],
    ['lg', 134],
    [0, 40],
    [157.9, 158],
    [800, 300],
    [NaN, 100],
  ])
    assert.equal(prefs({ size }).size, v);
  const p = prefs({ size: 'lg', muted: false, volume: 40 });
  assert.ok(!('muted' in p || 'volume' in p));
  assert.equal(position(prefs({ size: 300 }), 1800, 1080).h, 588);
});
test('跨午夜只算一次，凌晨五点后停止', () => {
  const d = (day, h, m = 0) => nightKey(new Date(2026, 6, day, h, m));
  assert.equal(d(2, 23, 29), '');
  assert.ok(d(2, 23, 30));
  assert.equal(d(2, 23, 30), d(3, 4, 59));
  assert.equal(d(3, 5), '');
});
const base = { goals: [], flashcards: [], reviews: [], paperAttempts: [] };
test('以实际复习评分和交卷成绩选择动作，不为撤销评分发奖励', () => {
  function rate(...grades) {
    const reviews = grades.map((grade) => ({ grade }));
    return response({ ...base, reviews: reviews.slice(0, -1) }, { ...base, reviews });
  }
  assert.equal(rate(2, 3, 2), 'happy');
  assert.equal(rate(1, 1, 2), undefined);
  assert.equal(rate(0, 0), 'cheer');
  assert.equal(response({ ...base, reviews: [{}] }, base), undefined);
  for (const [score, line] of [
    [17, 'great'],
    [5, 'cheer'],
    [15, 'rest'],
  ])
    assert.equal(response(base, { ...base, paperAttempts: [{ totalScore: score, maxScore: 20 }] }), line);
});
test('今日任务、制卡和整库导入相互独立', () => {
  const g = { day: '2026-01-02', id: 'g', done: false };
  assert.equal(response({ ...base, goals: [g] }, { ...base, goals: [{ ...g, done: true }] }, g.day), 'done');
  assert.equal(response(base, { ...base, flashcards: [{}] }), 'idea');
  assert.equal(response(base, { ...base, notes: [], books: [], reviews: [], flashcards: [{}] }), undefined);
});
test('大肥鱼使用文字和动作', () => {
  assert.match(phrases.hello, /大肥鱼/);
  assert.ok(!fs.existsSync('public/whale/hello.ogg'));
});
