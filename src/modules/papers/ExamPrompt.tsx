/* Z-study · AI 出卷（v2.4）：从当前笔记 / 电子书页 / 已存摘录生成结构化试卷。
 * 只有用户点「生成试卷」才会请求已配置的 AI 接口；AI 返回先在编辑器里校对，确认后才写入数据。 */

import type { ExamPaper, Source } from '../../types';
export type GenSource = {
  label: string;
  subject: string;
  text: string;
  kind: ExamPaper['sourceKind'];
  noteId?: string;
  bookId?: string;
  location?: string;
};

export const DIFFICULTIES = ['基础', '标准', '挑战'];
export const STYLES = [
  { id: 'auto', label: '自动搭配（选择、判断、填空、简答等）' },
  { id: 'objective', label: '客观题为主（约 70% 选择 / 判断 / 填空）' },
  { id: 'subjective', label: '含解答题（至少 2 道简答 / 解答）' },
];

export function fromContext(src: Source | undefined): GenSource | null {
  if (!src || !String(src.text || '').trim()) return null;
  return {
    label: (src.label || '当前材料').slice(0, 100),
    subject: src.subject || '',
    text: String(src.text || ''),
    kind: src.book ? 'book' : src.note ? 'note' : 'manual',
    noteId: src.note,
    bookId: src.book,
    location: src.location,
  };
}

export function paperPrompt(
  src: GenSource,
  count: number,
  difficulty: string,
  styleId: string,
  minutes: number,
  material: string,
): { system: string; user: string } {
  const styleText = STYLES.find((s) => s.id === styleId)?.label || STYLES[0].label;
  const materialText = material.trim();
  const clipped = materialText;
  const system = [
    '你是 Z-study 学习软件里的命题老师。请只根据用户提供的学习材料出一份自测试卷，帮助用户检验理解，不要编造材料中没有的条件或结论。',
    '只输出一个严格合法的 JSON 对象，不要 markdown 代码块、不要前言和结尾说明。',
    'JSON 结构：',
    '{"title":"试卷标题","subject":"科目(可空)","durationMin":45,"instructions":"考试说明","questions":[',
    '  {"type":"single","stem":"题干","options":["选项1","选项2","选项3","选项4"],"answer":"A","explanation":"解析","score":3},',
    '  {"type":"multiple","stem":"题干","options":["选项1","选项2","选项3","选项4"],"answer":"AC","explanation":"解析","score":4},',
    '  {"type":"judge","stem":"题干","answer":"对","explanation":"解析","score":2},',
    '  {"type":"fill","stem":"题干","answer":"参考答案","explanation":"解析","score":3},',
    '  {"type":"short","stem":"题干","answer":"参考答案 / 评分要点","explanation":"解析","score":6},',
    '  {"type":"essay","stem":"题干","answer":"参考答案 / 解题步骤","explanation":"解析","score":10}',
    ']}',
    '规则：',
    '- type 只能是 single、multiple、judge、fill、short、essay。',
    '- options 只用于 single / multiple；选项文本不要带 A. / B. 这样的前缀；至少 2 个选项。',
    '- single 的 answer 是一个大写字母；multiple 的 answer 是多个大写字母，如 AC；judge 的 answer 只能是 对 或 错。',
    '- short / essay 的 answer 要写清参考答案或评分要点；每道题都要有 explanation（简短解析）。',
    '- 题干不要写“第1题”这样的题号，由程序自动编号。',
    '- 各题 score 为正整数，所有题目 score 之和为 100。',
    `- 尽量生成 ${count} 题，覆盖不同章节，解析标明材料提供的页码，缺少页码时不要编造。难度为${difficulty}。`,
  ].join('\n');
  const user = [
    `请根据下面的材料出一份「${src.label}」试卷。`,
    `题量约 ${count} 题；难度：${difficulty}；题型：${styleText}；考试时长 ${minutes} 分钟。`,
    '',
    '【学习材料】',
    clipped,
  ].join('\n');
  return { system, user };
}
