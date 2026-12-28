const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { archive, syncFiles } = require('../electron/archive.cjs'),
  { externalize, repairAssets } = require('../electron/attachments.cjs');
const { consume } = require('../electron/assistantStream.cjs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    file,
  );
const { clozeCards, limitQueue } = require('../src/lib/review43.ts');
function fixture(t) {
  const root = fs.mkdtempSync(path.resolve(__dirname, '../build/suite43-'));
  const db = archive(root);
  t.after(() => {
    db.close();
    fs.rmSync(root, { force: true, recursive: true });
  });
  return { db, root };
}
test('补登记插图，忽略缺失文件与越界引用，同步文件内容', (t) => {
  const { root } = fixture(t),
    dir = path.join(root, 'assets');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, '1234.png'), 'fixture');
  const d = {
    books: [],
    assets: {},
    notes: [
      {
        content:
          '![](qj://media/assets/1234.png) ![](qj://media/assets/../outside.png) ![](qj://media/assets/missing.jpg)',
      },
    ],
  };
  assert.equal(repairAssets(d, dir), true);
  assert.equal(repairAssets(d, dir), false);
  assert.deepEqual(Object.keys(d.assets), ['1234']);
  syncFiles(root, path.join(root, 'dest'), d);
  assert.equal(fs.readFileSync(path.join(root, 'dest/assets/1234.png'), 'utf8'), 'fixture');
});
test('封面、多页手写内容迁移可重复，保留空页及重复引用', (t) => {
  const { root } = fixture(t),
    dir = path.join(root, 'assets');
  const a = 'data:image/png;base64,YQ==',
    b = 'data:image/png;base64,Yg==';
  const d = { books: [{ coverUrl: a }], paperAttempts: [{ drawing: b, pages4: [a, '', b] }] };
  assert.ok(externalize(d, dir));
  assert.ok(!externalize(d, dir));
  const item = d.paperAttempts[0];
  assert.deepEqual(item.pages4, [d.books[0].coverUrl, '', item.drawing]);
  assert.equal(Object.keys(d.assets).length, 2);
  assert.equal(fs.readFileSync(path.join(dir, path.basename(item.drawing)), 'utf8'), 'b');
});
test('短时间输入不重复写历史，大段删除前保留现场并限 50 条', (t) => {
  const { db } = fixture(t),
    note = { id: 'n', content: '长'.repeat(300) };
  const save = () => db.save({ notes: [note] });
  save();
  for (let i = 0; i < 22; i++) {
    note.content = 'a' + note.content;
    save();
  }
  assert.equal(db.history('n').length, 1);
  note.content = '';
  save();
  assert.equal(db.history('n')[0].content.length, 322);
  for (let i = 0; i < 55; i++) {
    note.content = String(i % 2).repeat(240);
    save();
  }
  assert.equal(db.history('n').length, 50);
});
test('全文索引覆盖笔记末尾、试卷、错题、复习卡、保存的书页与 OCR，删除和清理后不残留', async (t) => {
  const { db, root } = fixture(t);
  const text = '高阶微分',
    paper = { id: 'p', title: 'test', questions: [{ id: 'q', score: 1, stem: text }] };
  const card = { id: 'c', prompt: text };
  db.save({
    notes: [{ id: 'n', content: 'abc'.repeat(500) + text }],
    papers: [paper],
    paperAttempts: [{ id: 'a', snapshot: paper, scores: { q: 0 } }],
    flashcards: [card],
    books: [{ id: 'b', ocrTexts: { 1: text } }],
  });
  assert.deepEqual(db.find(text), ['n']);
  for (const term of [text, '微分', '分'])
    assert.deepEqual(
      db.corpus
        .query(term)
        .map((r) => r.kind)
        .sort(),
      ['books', 'flashcards', 'paperAttempts', 'papers'],
    );
  fs.mkdirSync(path.join(root, 'ocr-cache'));
  fs.writeFileSync(path.join(root, 'ocr-cache', 'f'.repeat(40) + '.json'), JSON.stringify({ text }));
  assert.equal((await db.corpus.searchOcr(text)).length, 1);
  db.save({ flashcards: [{ ...card, archived: true }] });
  assert.equal(db.corpus.query(text).length, 0);
  db.corpus.clear();
  assert.equal(db.corpus.query(text, true).length, 0);
});
test('流式数据可横跨 UTF-8 字节和 CRLF 分隔符，忽略非正文增量', async () => {
  const bytes = Buffer.from(
    ': hi\r\n\r\ndata: {"choices":[{"delta":{"content":"你好"}}]}\r\n\r\ndata: {"choices":[{"delta":{"role":"assistant"}}]}\n\ndata: [DONE]\n\n',
  );
  async function* chunks() {
    for (const x of bytes) yield Uint8Array.of(x);
  }
  let answer = '';
  assert.equal(
    await consume(
      chunks(),
      (v) => (answer += v),
      () => {},
    ),
    '你好',
  );
  assert.equal(answer, '你好');
});
test('多重挖空按编号分组，每日上限允许当日重学', () => {
  const rows = clozeCards('{{c1::甲}}与{{c1::乙}}和{{c2::丙}}', '解释');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].prompt, '【　】与【　】和丙');
  const cards = [
    { id: '1', reps: 1 },
    { id: '2', reps: 0 },
    { id: '3', reps: 2 },
    { id: '4', reps: 3 },
  ];
  assert.deepEqual(
    limitQueue(cards, [{ card: '1', at: 12 }], 10, [1, 1]).map((c) => c.id),
    ['1', '3'],
  );
  assert.equal(limitQueue(cards, [], 10, [0, 0]).length, 4);
});

test('显式偏好副本在同步时保留双方内容，不影响设备的本机设置', () => {
  const { merge } = require('../electron/archive.cjs');
  const local = {
    settings: { local: true },
    preferenceCopies: [{ id: 'one', values: { 'z3.fsrs': 'off' } }],
  };
  const remote = { preferenceCopies: [{ id: 'two', values: { 'z3.lexicon': 'alpha' } }] };
  const { result } = merge(local, remote);
  assert.equal(result.preferenceCopies.length, 2);
  assert.deepEqual(result.settings, local.settings);
});
