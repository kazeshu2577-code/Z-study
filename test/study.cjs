const fs = require('node:fs'),
  path = require('node:path'),
  test = require('node:test'),
  assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    file,
  );
const { archive, merge, syncFiles } = require('../electron/archive.cjs');
const { rate, goal, parsePairs, makeCard, plan } = require('../src/study.ts');
const { defaultData } = require('../src/lib/logic.ts');
const { anki, markdown, ics, parseFiles } = require('../src/exchange.ts');
const dir = fs.mkdtempSync(path.join(__dirname, '../build/case-'));
test('历史版本与中英文搜索，保存失败后回滚', () => {
  const db = archive(dir);
  const d = defaultData();
  d.notes.push({ id: 'n', title: '黎曼积分', content: '连续函数可积 Math' });
  db.save(d);
  for (const q of ['黎曼', '连续函数', '数', 'math']) assert.deepEqual(db.find(q), ['n']);
  d.notes[0].content = '新文本';
  assert.throws(() =>
    db.save(d, () => {
      throw Error('test');
    }),
  );
  assert.equal(db.history('n').length, 0);
  assert.deepEqual(db.find('连续函数'), ['n']);
  db.save(d);
  db.save(d);
  assert.equal(db.history('n').length, 1);
  assert.deepEqual(db.find('连续函数'), []);
  db.close();
});
test('双端修改保留两篇，单端修改及删除正常合并', () => {
  const d = defaultData();
  d.notes = [{ id: '1', content: 'old' }, { id: '2' }, { id: '3' }];
  const a = structuredClone(d),
    b = structuredClone(d);
  a.notes[0].content = 'A';
  b.notes[0].content = 'B';
  b.notes[1].content = 'C';
  a.notes.pop();
  const { result, conflicts } = merge(a, b, d);
  assert.equal(conflicts.length, 1);
  assert.deepEqual(
    result.notes.map((n) => n.content),
    ['A', 'B', 'C'],
  );
  assert.equal(result.notes[1].conflictOf, '1');
  assert.equal(merge(result, result, result).conflicts.length, 0);
});
test('同步附件校验及路径限制', () => {
  const a = path.join(dir, 'one'),
    b = path.join(dir, 'two');
  const d = defaultData();
  d.books.push({ fileName: 'a.pdf' });
  fs.mkdirSync(path.join(a, 'books'), { recursive: true });
  const f = path.join(a, 'books', 'a.pdf');
  fs.writeFileSync(f, '123');
  syncFiles(a, b, d);
  fs.writeFileSync(f, '456');
  assert.throws(() => syncFiles(a, b, d), /冲突/);
  d.books[0].fileName = '../other';
  assert.throws(() => syncFiles(a, b, d), /非法/);
});
test('间隔与七天计划去重', () => {
  const d = defaultData(),
    c = makeCard('q', 'a'),
    now = Date.now();
  d.flashcards.push(c);
  plan(d);
  plan(d);
  assert.equal(d.goals.length, 1);
  rate(c, 0, now);
  assert.equal(c.lapses, 1);
  assert.equal(c.dueAt, now + 600000);
  rate(c, 2, now);
  assert.equal(c.intervalDays, 1);
  rate(c, 2, now);
  assert.equal(c.intervalDays, 3);
});
test('AI 草稿只保留完整问答', () => {
  assert.deepEqual(parsePairs('test [{"q":"q","a":"a"},{"q":"q"}]'), [{ q: 'q', a: 'a' }]);
  assert.deepEqual(parsePairs('异常回答'), []);
});
test('Markdown ZIP、Anki 文本与 ICS 往返', async () => {
  const d = defaultData(),
    dueAt = +new Date('2027-03-04T12:35');
  d.notes = [{ title: '课堂', content: '# 课' }];
  d.flashcards = [makeCard('大小', 'x<2\n> y & z')];
  d.reminders = [{ id: 'a', dueAt, title: '复习,微积分', repeat: 'weekly' }];
  const r = await parseFiles([
    new File([await markdown(d)], 'notes.zip'),
    new File([anki(d)], 'cards.txt'),
    new File([ics(d)], 'calendar.ics'),
  ]);
  assert.equal(r.notes[0].content, d.notes[0].content);
  assert.equal(r.flashcards[0].answer, d.flashcards[0].answer);
  assert.equal(r.reminders[0].dueAt, dueAt);
  assert.equal(r.reminders[0].title, d.reminders[0].title);
  assert.equal(r.reminders[0].repeat, 'weekly');
});

const { deleteArchived, plannedGoal, removeGoal, reviseGoal, setPrimary } = require('../src/study.ts');
const { splitSpeechText, pickVoice, detectSpeechLang } = require('../src/modules/books/speechText.ts');
const { normalizeMathForSpeech } = require('../src/modules/books/mathSpeech.ts');
test('旧计划改名改期后不会重建，不改变历史时长', () => {
  const d = defaultData();
  const day = '2030-01-02';
  const g = goal(d, '复盘 · 英语', '英语', day);
  d.studySessions = [
    { sourceId: g.id, title: '历史', endedAt: 1 },
    { sourceId: g.id, title: g.title },
  ];
  setPrimary(d, g.id, day);
  assert.equal(g.focusDay, day);
  assert.ok(reviseGoal(d, g.id, { title: '听英语', subject: '英语', day: '2030-01-03', minutes: 45 }, day));
  plannedGoal(d, '复盘 · 英语', '英语', day);
  assert.equal(d.goals.length, 1);
  assert.equal(g.minutes, 45);
  assert.equal(g.focusDay, undefined);
  assert.deepEqual(
    d.studySessions.map((v) => v.title),
    ['历史', '听英语'],
  );
  removeGoal(d, g.id);
  plannedGoal(d, '复盘 · 英语', '英语', day);
  assert.equal(d.goals.filter((g) => !g.dismissed).length, 0);
});
test('只清理选定的已归档卡片及复习记录', () => {
  const d = defaultData();
  d.flashcards = ['one', 'two', 'three'].map((id, i) => ({ id, archived: i < 2 }));
  d.reviews = d.flashcards.map((c) => ({ card: c.id }));
  assert.equal(deleteArchived(d, ['one', 'three']), 1);
  assert.deepEqual(
    d.flashcards.map((c) => c.id),
    ['two', 'three'],
  );
  assert.deepEqual(
    d.reviews.map((c) => c.card),
    ['two', 'three'],
  );
});
test('希腊字母、数学字体、LaTeX 和短公式可独立朗读', () => {
  for (const [s, t] of [
    ['𝛼', '阿尔法'],
    ['ϑ', '西塔'],
    ['\\beta', '贝塔'],
    ['Σ', '大写西格玛'],
    ['π', '派'],
    ['∑', '求和'],
    ['α + β', '阿尔法 加 贝塔'],
    ['θ²', '西塔 的平方'],
    ['∇', '梯度'],
  ]) {
    assert.equal(normalizeMathForSpeech(s), t);
    assert.equal(detectSpeechLang(splitSpeechText(s)[0]), 'zh');
  }
});
test('英文保持单词和小数，英汉混排分开选音色', () => {
  const text = 'The limit is 3.14. This is an example.';
  assert.equal(splitSpeechText(text).join(' '), text);
  assert.deepEqual(splitSpeechText('你好。This is a test. 再见。').map(detectSpeechLang), ['zh', 'en', 'zh']);
  assert.ok(splitSpeechText('English '.repeat(50), 47).every((t) => /^(English ?)+$/.test(t)));
  const voices = [
    { lang: 'zh-CN', voiceURI: 'Huihui' },
    { lang: 'en-US', voiceURI: 'Zira' },
  ];
  assert.equal(pickVoice(voices, 'en', 'Huihui', '').voiceURI, 'Zira');
  assert.equal(pickVoice(voices.slice(0, 1), 'en', 'Huihui', ''), undefined);
});

test('英文数学短句使用英语读法，合并跨行单词', () => {
  assert.equal(splitSpeechText('The an-\nswer is π.').join(' ').replace(' .', '.'), 'The answer is pi.');
});

const { narrationPlan } = require('../src/modules/books/speechText.ts');
test('开启同音色后，整句英文和混读走同一个克隆引擎', () => {
  for (const input of [
    'The derivative measures the rate of change. Let us look at an example.',
    '今天我们学习the rate of change，也就是变化率。How fast is it changing?',
    '阿尔法',
    'α',
    '你好，世界。',
  ]) {
    const segments = narrationPlan(input, true, true, 1.1, 1);
    assert.ok(segments.length && segments.every((p) => p.clone));
    if (input.includes('rate of change')) assert.ok(segments[0].text.includes('the rate of change'));
  }
  const [mixed] = narrationPlan('今天我们学习the rate of change，也就是变化率。', true, true);
  assert.equal(mixed.text, '今天我们学习 the rate of change，也就是变化率。');
  assert.match(narrationPlan('The answer is 3.14.', true, true)[0].text, /three point one four/);
});
test('不启用克隆或选择单独英语音色时仍支持系统语音', () => {
  const text = '你好。How are you today?';
  assert.equal(
    narrationPlan(text, false, true).some((p) => p.clone),
    false,
  );
  const split = narrationPlan(text, true, false);
  assert.deepEqual(
    split.map((p) => p.clone),
    [true, false],
  );
});
test('长篇英文在词边界拆分，慢速时按更短的段落合成', () => {
  const text = "Don't split this word. ".repeat(80);
  const normal = narrationPlan(text, true, true);
  const slow = narrationPlan(text, true, true, 1, 0.65);
  assert.ok(normal.length > 1 && slow.length > normal.length);
  assert.equal(normal.map((p) => p.text).join(' '), text.trim());
});

test('自动语调隔开中文问题和感叹句', () => {
  const lines = ['这是重点。', '你准备好了吗？', '太好了！', '注意，这一步非常关键。'];
  assert.deepEqual(
    narrationPlan(lines.join(''), true, true, 1, 0.9, true).map((x) => x.text),
    lines,
  );
});
test('上下文区分相邻中英文陈述句，不漏读重复句', () => {
  const lines = ['She cheered.', 'It was all over.', '她失落地低下了头。', '我们终于到了。'];
  assert.deepEqual(
    narrationPlan(lines.join(' '), true, true, 1, 0.9, true).map((x) => x.text),
    lines,
  );
  const example = narrationPlan('Dr. Li checked the answer. It is 3.14.', true, true, 1, 0.9, true);
  assert.equal(example[0].text, 'Dr. Li checked the answer.');
  assert.equal(example[1].text, 'It is three point one four.');
});
