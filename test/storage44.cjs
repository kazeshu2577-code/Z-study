const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'),
  fs = require('node:fs'),
  ts = require('typescript');
const { archive } = require('../electron/archive.cjs');
require.extensions['.ts'] = (m, f) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(f, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    f,
  );
const { collections, delta, rebase } = require('../src/state/delta.ts');
const { ranker } = require('../src/lib/hybrid.ts');
function data(n = 3) {
  const d = {
    ...Object.fromEntries(collections.map((k) => [k, []])),
    version: 10,
    updatedAt: 1,
    assets: { a: { id: 'a' } },
    settings: { theme: 'day', focus: { minutes: 25 } },
  };
  d.notes = Array.from({ length: n }, (_, i) => ({
    id: 'n' + i,
    title: 'example ' + i,
    content: 'chapter ' + i,
    tags: [],
  }));
  return d;
}
function open(t) {
  const root = path.resolve('build');
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, 'db44-'));
  let db = archive(dir);
  t.after(() => {
    db.close();
    if (path.dirname(dir) === root && path.basename(dir).startsWith('db44-'))
      fs.rmSync(dir, { recursive: true });
  });
  return {
    db,
    reopen() {
      db.close();
      db = archive(dir);
      return db;
    },
  };
}
test('1000 篇笔记仅修改一行，无排序和其他分区写入，重开仍一致', (t) => {
  const { db, reopen } = open(t),
    a = data(1000);
  db.save(a);
  const b = { ...a, notes: a.notes.slice() };
  b.notes[122] = { ...b.notes[122], content: 'integral calculus' };
  const p = delta(a, b, db.generation());
  assert.equal(p.groups.notes.put.length, 1);
  assert.ok(!p.groups.notes.order && JSON.stringify(p).length < 400);
  assert.deepEqual(p.values, {});
  db.patch(p);
  assert.deepEqual(db.find('integral'), ['n122']);
  assert.deepEqual(
    db.history('n122').map((n) => n.content),
    ['chapter 122'],
  );
  assert.deepEqual(db.history('n123'), []);
  assert.deepEqual(reopen().load(), b);
});
test('首次建库、全分区、增删改序、独立设置和附件', (t) => {
  const { db } = open(t),
    a = data();
  db.patch(delta(null, a, 0));
  assert.deepEqual(db.load(), a);
  const b = {
    ...a,
    notes: [a.notes[2], a.notes[1], { ...a.notes[0], id: 'new' }],
    assets: { b: { id: 'b' } },
    settings: { focus: a.settings.focus, accent: 'red' },
    updatedAt: 10,
  };
  for (const k of collections.slice(1)) b[k] = [{ id: 'item', questions: [], snapshot: { questions: [] } }];
  const p = delta(a, b, 1);
  assert.deepEqual(p.values.settings, { drop: ['theme'], put: { accent: 'red' } });
  db.patch(p);
  assert.deepEqual(db.load(), b);
  assert.deepEqual(db.find('chapter 0'), ['new']);
  db.patch(delta(b, a, 1));
  assert.deepEqual(db.load(), a);
});
test('非法顺序导致全文索引、历史和内容一起回滚，恢复后拒绝旧窗口写入', (t) => {
  const { db } = open(t),
    a = data();
  db.save(a);
  const b = { ...a, notes: [{ ...a.notes[0], content: 'rollback example' }] };
  const p = delta(a, b, db.generation());
  p.groups.notes.order = ['bad'];
  assert.throws(() => db.patch(p));
  assert.deepEqual(db.find('rollback'), []);
  assert.deepEqual(db.history('n0'), []);
  assert.deepEqual(db.load(), a);
  db.save(a);
  assert.throws(() => db.patch(delta(a, b, 1)), /重新载入/);
  assert.deepEqual(db.load(), a);
});
test('同步期间保留新笔记、两份冲突正文和本地偏好', () => {
  const a = data(),
    local = {
      ...a,
      notes: [{ ...a.notes[0], content: 'local' }, ...a.notes.slice(1)],
      settings: { ...a.settings, theme: 'dark' },
    };
  const remote = structuredClone(a);
  remote.notes[0].content = 'remote';
  remote.notes.push({ id: 'added' });
  const b = rebase(a, local, remote, () => 'copy');
  assert.equal(b.settings.theme, 'dark');
  assert.equal(b.notes.find((n) => n.id === 'copy').content, 'remote');
  assert.equal(b.notes.find((n) => n.id === 'n0').content, 'local');
  assert.ok(b.notes.find((n) => n.id === 'added'));
});
test('语义与关键词按名次融合，过滤低分和重复来源，缺模型可检索', () => {
  const r = ranker('速度', ['速度']),
    p = { label: '运动', note: 'a', text: '速度的变化' },
    q = { label: 'English', note: 'b', text: 'velocity' };
  r.keyword(p);
  r.keyword(q);
  assert.equal(r.results()[0].via, '关键词');
  r.similarity(q, 0.7);
  r.similarity(p, 0.6);
  r.similarity(q, 0.4);
  r.similarity({ ...q, note: 'c' }, 0.1);
  assert.deepEqual(
    r.results().map((x) => x.via),
    ['混合', '语义'],
  );
});

test('Windows 延迟释放向量缓存时等待重试，清理中阻止新写入', async (t) => {
  const dir = fs.mkdtempSync(path.resolve('build', 'clear44-'));
  const cache = path.join(dir, 'mentor-vectors-v1.sqlite');
  t.after(() => {
    if (path.dirname(dir) === path.resolve('build') && path.basename(dir).startsWith('clear44-'))
      fs.rmSync(dir, { recursive: true, force: true });
  });
  fs.writeFileSync(cache, 'fixture');
  const unlink = fs.promises.unlink;
  let attempts = 0,
    run;
  t.mock.method(fs.promises, 'unlink', async (file) => {
    if (file === cache && ++attempts === 1) throw Object.assign(Error('busy'), { code: 'EPERM' });
    return unlink(file);
  });
  require('../electron/mentorWorker.cjs')({
    app: { on() {} },
    USERDATA: dir,
    ipcMain: {
      handle(_, fn) {
        run = fn;
      },
    },
  });
  const cleared = run(null, { clear: true });
  await assert.rejects(run(null, { query: 'abc', texts: [] }), /正在清理/);
  await cleared;
  assert.equal(attempts, 2);
  assert.ok(!fs.existsSync(cache));
});
