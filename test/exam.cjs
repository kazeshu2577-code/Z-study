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
const E = require('../src/exams.ts');
const { defaultData } = require('../src/lib/logic.ts');
const { merge } = require('../electron/archive.cjs');

const meta = {
  title: '概率论小测 · AI 试卷',
  subject: '概率论',
  sourceLabel: '概率论笔记',
  sourceKind: 'note',
  durationMin: 45,
};

test('AI 试卷 JSON：去代码围栏、规整题型/选项前缀/答案并保留解析和分值', () => {
  const raw = '```json\n' + JSON.stringify({
    title: '概率论第 6 章小测',
    subject: '概率论',
    durationMin: 30,
    instructions: '闭卷完成。',
    questions: [
      { type: '单选题', stem: '1. 抛一枚均匀硬币，正面朝上的概率是？', options: ['A. 1/4', 'B. 1/2', 'C. 1', 'D. 0'], answer: 'B', explanation: '两种等可能结果。', score: 5 },
      { type: '多选题', stem: '下列哪些是概率的基本性质？', options: ['A. 非负性', 'B. 规范性', 'C. 可列可加性', 'D. 单调递减'], answer: ['A', 'C', 'B'], explanation: '公理化定义。', score: 5 },
      { type: '判断题', stem: '条件概率一定不小于无条件概率。', answer: '错误', explanation: '不一定。', score: 5 },
      { type: '填空题', stem: '若 P(A)=0.5，则 P(A^c)=___。', answer: '0.5 | 1/2', explanation: '对立事件。', score: 5 },
      { type: '简答题', stem: '简述条件概率的定义。', answer: 'P(A|B)=P(AB)/P(B), P(B)>0', explanation: '定义。', score: 20 },
      { type: '解答题', stem: '证明全概率公式。', answer: '按 B 划分样本空间后利用可列可加性。', explanation: '证明略。', score: 60 },
    ],
  }) + '\n```';
  const paper = E.parseAIExam(raw, meta);
  assert.equal(paper.title, '概率论第 6 章小测');
  assert.equal(paper.subject, '概率论');
  assert.equal(paper.durationMin, 30);
  assert.equal(paper.questions.length, 6);
  assert.equal(E.totalScoreOf(paper), 100);
  assert.equal(paper.questions[0].type, 'single');
  assert.equal(paper.questions[0].options[0], '1/4');
  assert.match(paper.questions[0].stem, /^抛一枚/);
  assert.equal(paper.questions[0].answer, 'B');
  assert.equal(paper.questions[1].type, 'multiple');
  assert.equal(paper.questions[1].answer, 'ABC');
  assert.equal(paper.questions[2].type, 'judge');
  assert.equal(paper.questions[2].answer, '错');
  assert.equal(paper.questions[3].type, 'fill');
  assert.equal(paper.questions[4].type, 'short');
  assert.equal(paper.questions[5].type, 'essay');
  assert.equal(paper.questions[5].score, 60);
  assert.equal(paper.instructions, '闭卷完成。');
  assert.equal(paper.sourceKind, 'note');
  assert.ok(paper.questions.every((q) => q.id && q.id.startsWith('pq')));
});

test('客观题判分：单选/多选/判断/填空；主观题需自评', () => {
  const single = { id: '1', type: 'single', stem: 's', options: ['a', 'b', 'c', 'd'], answer: 'B', score: 3 };
  assert.equal(E.gradeQuestion(single, 'b'), 3);
  assert.equal(E.gradeQuestion(single, 'A'), 0);
  assert.equal(E.gradeQuestion(single, ''), 0);
  const multi = { id: '2', type: 'multiple', stem: 's', options: ['a', 'b', 'c'], answer: 'AC', score: 4 };
  assert.equal(E.gradeQuestion(multi, 'CA'), 4);
  assert.equal(E.gradeQuestion(multi, 'A'), 0);
  assert.equal(E.gradeQuestion(multi, 'ABC'), 0);
  const judge = { id: '3', type: 'judge', stem: 's', answer: '对', score: 2 };
  assert.equal(E.gradeQuestion(judge, '正确'), 2);
  assert.equal(E.gradeQuestion(judge, '错'), 0);
  const fill = { id: '4', type: 'fill', stem: 's', answer: '0.5 | 1/2', score: 3 };
  assert.equal(E.gradeQuestion(fill, ' 1/2 '), 3);
  assert.equal(E.gradeQuestion(fill, '0.5'), 3);
  assert.equal(E.gradeQuestion(fill, '0.51'), 0);
  assert.equal(E.gradeQuestion({ id: '44', type: 'fill', stem: 's', answer: '负二项', score: 3 }, '负二项分布'), 3);
  assert.equal(E.gradeQuestion({ id: '5', type: 'short', stem: 's', answer: '参考', score: 5 }, '随便写'), null);
});

test('整卷判分：客观题自动分 + 主观题自评更新总分', () => {
  const p = {
    id: 'paper-1', title: 't', sourceLabel: 's', sourceKind: 'note', createdAt: 1, updatedAt: 1, durationMin: 20,
    questions: [
      { id: 'q1', type: 'single', stem: 'q', options: ['a', 'b'], answer: 'A', score: 10 },
      { id: 'q2', type: 'judge', stem: 'q', answer: '错', score: 5 },
      { id: 'q3', type: 'short', stem: 'q', answer: '要点', score: 15 },
    ],
  };
  const answers = { q1: 'A', q2: '对', q3: '我的答案' };
  const scores = E.gradeAttempt(p, answers);
  assert.deepEqual(scores, { q1: 10, q2: 0 });
  assert.equal(E.attemptTotal(scores), 10);
  scores.q3 = 12;
  assert.equal(E.attemptTotal(scores), 22);
});

test('异常 AI JSON 给出清楚错误', () => {
  assert.throws(() => E.parseAIExam('不是 JSON', meta), /有效 JSON/);
  assert.throws(() => E.parseAIExam('{"title":"空卷","questions":[]}', meta), /没有返回题目/);
});

test('电子书材料只取已保存的摘录 + OCR，并做长度上限', () => {
  const book = {
    id: 'b1', title: '概率论', format: 'pdf', fileName: 'x.pdf', size: 1, addedAt: 1,
    bookmarks: [], highlights: [{ id: 'h1', text: '条件概率定义', color: '#fff', location: '3', createdAt: 1 }],
    ocrTexts: { '4': '全概率公式', '2': '样本空间' },
  };
  const m = E.bookMaterialFromData(book);
  assert.match(m, /条件概率定义/);
  assert.match(m, /第 2 页/);
  assert.match(m, /全概率公式/);
  assert.ok(m.length < 18100);
});

test('新试卷数据可随同步合并并默认存在', () => {
  const d = defaultData();
  assert.deepEqual(d.papers, []);
  assert.deepEqual(d.paperAttempts, []);
  const a = structuredClone(d), b = structuredClone(d);
  a.papers.push({ id: 'p1', title: '本地', updatedAt: 20 });
  b.papers.push({ id: 'p1', title: '远端更新', updatedAt: 30 });
  const { result } = merge(a, b, d);
  assert.equal(result.papers.length, 1);
  assert.equal(result.papers[0].title, '远端更新');
});
