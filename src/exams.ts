/* Z-study · 试卷（v2.4）：AI 出卷解析、客观题判分、试卷 / 作答工具。
 * 这些工具只做纯数据转换，不调用网络；真正的 AI 请求在 ExamGenDialog 中由用户点击触发。 */

import { uid } from './lib/logic';
import type {
ExamPaper,
PaperAttempt,
PaperQuestion,
PaperQuestionType,
Source,
} from './types';

export const QUESTION_TYPE_META: Record<PaperQuestionType, { label: string; short: string }> = {
  single: { label: '单选题', short: '单选' },
  multiple: { label: '多选题', short: '多选' },
  judge: { label: '判断题', short: '判断' },
  fill: { label: '填空题', short: '填空' },
  short: { label: '简答题', short: '简答' },
  essay: { label: '解答题', short: '解答' },
};

export const QUESTION_TYPES: PaperQuestionType[] = ['single', 'multiple', 'judge', 'fill', 'short', 'essay'];
export const OPTION_LETTERS = 'ABCDEFGH';

export function optionLetter(i: number): string {
  return OPTION_LETTERS[i] || String(i + 1);
}

export function isChoiceType(type: PaperQuestionType): boolean {
  return type === 'single' || type === 'multiple';
}

export function isObjectiveQuestion(q: Pick<PaperQuestion, 'type'>): boolean {
  return q.type === 'single' || q.type === 'multiple' || q.type === 'judge' || q.type === 'fill';
}

/** 清理选项前缀：“A. …” / “A、…” / “A) …” → 去掉前缀，UI 自己渲染字母 */
export function cleanOptionText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/^\s*[A-Ha-h]\s*[.．、:：)）]\s*/, '')
    .trim();
}

export function extractLetters(raw: string): string {
  const out: string[] = [];
  for (const ch of String(raw || '').toUpperCase()) {
    if (OPTION_LETTERS.includes(ch) && !out.includes(ch)) out.push(ch);
  }
  return out.sort().join('');
}

export function normalizeJudge(raw: string): string {
  const s = String(raw || '').trim().toLowerCase().replace(/[\s。.，,]/g, '');
  if (['对', '正确', 'true', 't', '√', 'yes', 'y', '是', '1'].includes(s)) return '对';
  if (['错', '错误', 'false', 'f', '×', 'x', 'no', 'n', '否', '0'].includes(s)) return '错';
  return '';
}

export function normalizeFillText(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^(答|答案|answer)\s*[:：]\s*/i, '')
    .replace(/[\s\u3000]+/g, '')
    .replace(/[，。,.；;、!?！？"'“”‘’（）()【】\[\]]/g, '')
    .toLowerCase();
}

export function normalizeQuestionType(raw: unknown): PaperQuestionType {
  const s = String(raw ?? '').trim().toLowerCase();
  if (/(多选|多项|multiple|multi|checkbox)/.test(s)) return 'multiple';
  if (/(单选|单项|选择|single|choice|radio)/.test(s)) return 'single';
  if (/(判断|是非|true|false|judge|tf)/.test(s)) return 'judge';
  if (/(填空|fill|blank)/.test(s)) return 'fill';
  if (/(论述|解答|计算|证明|大题|essay|calc|calculation|proof|long)/.test(s)) return 'essay';
  if (/(简答|问答|short|answer|qa)/.test(s)) return 'short';
  return 'single';
}

export function defaultScoreForType(type: PaperQuestionType): number {
  return ({ single: 3, multiple: 4, judge: 2, fill: 3, short: 6, essay: 10 } as const)[type];
}

export function newQuestion(type: PaperQuestionType = 'short'): PaperQuestion {
  return {
    id: uid('pq'),
    type,
    stem: '',
    options: isChoiceType(type) ? ['', '', '', ''] : undefined,
    answer: '',
    explanation: '',
    score: defaultScoreForType(type),
  };
}

export function totalScoreOf(paper: Pick<ExamPaper, 'questions'>): number {
  return paper.questions.reduce((n, q) => n + (Number(q.score) || 0), 0);
}

/** 把 AI 返回的杂乱题型/选项/答案规整成可判分、可编辑的 PaperQuestion。 */
export function normalizeQuestionFromAI(raw: unknown, _index: number): PaperQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const stem = String(r.stem || r.question || r.title || r.prompt || r.content || '').trim();
  if (!stem) return null;
  let options: string[] = [];
  if (Array.isArray(r.options)) options = r.options.map(cleanOptionText).filter(Boolean);
  else if (r.options && typeof r.options === 'object') options = Object.values(r.options as Record<string, unknown>).map(cleanOptionText).filter(Boolean);
  const rawAnswer = r.answer ?? r.answers ?? r.answer_key ?? r.correct_answer ?? '';
  const answerText = Array.isArray(rawAnswer) ? rawAnswer.join('') : String(rawAnswer ?? '');
  let type = normalizeQuestionType(r.type || r.questionType || r.kind);
  // 有 2 个以上选项但没写 type：按单选处理；没选项却写了 type=single：降级为简答，避免无选项题目
  if (!r.type && options.length >= 2 && (r.questionType || r.kind) === undefined) type = 'single';
  if (isChoiceType(type) && options.length < 2) type = 'short';

  let answer = '';
  if (type === 'single') {
    let letters = extractLetters(answerText);
    if (!letters) {
      // AI 偶尔直接返回正确选项原文：尝试按选项文本反查
      const t = String(answerText).trim();
      const idx = options.findIndex((o) => o === t || cleanOptionText(t) === o);
      if (idx >= 0) letters = optionLetter(idx);
    }
    answer = letters.slice(0, 1) || String(answerText).trim();
  } else if (type === 'multiple') {
    const letters = extractLetters(answerText);
    answer = letters || String(answerText).trim();
  } else if (type === 'judge') {
    answer = normalizeJudge(answerText) || String(answerText).trim();
  } else {
    answer = String(answerText).trim();
  }

  let score = Number(r.score ?? r.points ?? r.marks);
  if (!Number.isFinite(score) || score <= 0) score = defaultScoreForType(type);
  score = Math.max(1, Math.round(score));
  const explanation = String(r.explanation || r.analysis || r.rationale || r.solution || '').trim();
  return {
    id: uid('pq'),
    type,
    stem:
      stem
        .replace(
          /^\s*(?:第\s*\d+\s*题\s*[.、：:]?\s*|[（(]\s*\d+\s*[)）]\s*|\d+\s*(?:[.．]\s+|、\s*|：\s*|:\s*))/,
          '',
        )
        .trim() || stem,
    options: isChoiceType(type) ? options : undefined,
    answer,
    explanation,
    score,
  };
}

export function extractJsonFromAI(raw: string): any {
  let s = String(raw || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const tryParse = (t: string): any => {
    try { return JSON.parse(t); } catch { return null; }
  };
  let obj = tryParse(s);
  if (obj) return obj;
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) {
    obj = tryParse(s.slice(start, end + 1));
    if (obj) return obj;
    // 常见小毛病：尾逗号
    obj = tryParse(s.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1'));
    if (obj) return obj;
  }
  throw new Error('AI 返回的内容不是有效 JSON（可能是输出被截断或格式跑偏，请重试）');
}

export interface PaperGenMeta {
  title: string;
  subject?: string;
  sourceLabel: string;
  sourceKind: ExamPaper['sourceKind'];
  sourceNoteId?: string;
  sourceBookId?: string;
  sourceLocation?: string;
  durationMin: number;
  instructions?: string;
}

/** 解析 AI 出的试卷；返回可直接保存的 ExamPaper（题目 id 已生成）。 */
export function parseAIExam(raw: string, meta: PaperGenMeta): ExamPaper {
  let obj = extractJsonFromAI(raw);
  if (Array.isArray(obj)) obj = { questions: obj };
  if (obj && obj.paper && typeof obj.paper === 'object' && !obj.questions) obj = obj.paper;
  if (!obj || typeof obj !== 'object') throw new Error('AI 返回的不是试卷对象');
  const list = obj.questions || obj.items || obj.problems || obj.test || [];
  if (!Array.isArray(list) || !list.length) throw new Error('AI 没有返回题目（JSON 里缺少 questions）');
  const questions: PaperQuestion[] = [];
  list.forEach((rawQ: unknown, i: number) => {
    const q = normalizeQuestionFromAI(rawQ, i);
    if (q) questions.push(q);
  });
  if (!questions.length) throw new Error('AI 返回的题目缺少题干，无法生成试卷');
  const duration = Number(obj.durationMin || obj.duration || meta.durationMin);
  const now = Date.now();
  const title = String(obj.title || '').trim() || meta.title;
  const subject = String(obj.subject || meta.subject || '').trim() || undefined;
  const instructions = String(obj.instructions || meta.instructions || '').trim() ||
    `共 ${questions.length} 题，考试时间 ${Number.isFinite(duration) && duration > 0 ? Math.round(duration) : meta.durationMin} 分钟。请先独立作答，再查看答案与解析。`;
  return {
    id: uid('paper'),
    title: title.slice(0, 120),
    subject,
    sourceLabel: meta.sourceLabel,
    sourceKind: meta.sourceKind,
    sourceNoteId: meta.sourceNoteId,
    sourceBookId: meta.sourceBookId,
    sourceLocation: meta.sourceLocation,
    createdAt: now,
    updatedAt: now,
    durationMin: Number.isFinite(duration) && duration > 0 ? Math.max(5, Math.round(duration)) : meta.durationMin,
    instructions,
    questions,
  };
}

export function questionAnswerGiven(q: PaperQuestion, raw: string): boolean {
  if (q.type === 'single') return !!extractLetters(q.answer)[0] && extractLetters(q.answer)[0] === extractLetters(raw)[0];
  if (q.type === 'multiple') {
    const a = extractLetters(q.answer);
    const b = extractLetters(raw);
    return !!a && !!b && a === b;
  }
  if (q.type === 'judge') {
    const a = normalizeJudge(q.answer);
    const b = normalizeJudge(raw);
    return !!a && a === b;
  }
  if (q.type === 'fill') {
    const user = normalizeFillText(raw);
    if (!user) return false;
    const alts = String(q.answer || '')
      .split(/[|｜；;]/)
      .map(normalizeFillText)
      .filter(Boolean);
    return alts.some(
      (a) =>
        a === user ||
        (a.length >= 4 && user.includes(a)) ||
        (/[\u3400-\u9fff]/.test(a) && a.length >= 2 && user.includes(a)),
    );
  }
  return false;
}

/** 客观题判分：返回分值；主观题返回 null（需自评）。 */
export function gradeQuestion(q: PaperQuestion, raw: string): number | null {
  if (!isObjectiveQuestion(q)) return null;
  return questionAnswerGiven(q, raw) ? Number(q.score) || 0 : 0;
}

export function gradeAttempt(paper: ExamPaper, answers: Record<string, string>): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const q of paper.questions) {
    const g = gradeQuestion(q, answers[q.id] || '');
    if (g !== null) scores[q.id] = g;
  }
  return scores;
}

export function attemptTotal(scores: Record<string, number>): number {
  return Math.round(Object.values(scores).reduce((n, v) => n + (Number(v) || 0), 0) * 10) / 10;
}

export function bestAttempt(attempts: PaperAttempt[], paperId: string): PaperAttempt | undefined {
  return attempts
    .filter((a) => a.paperId === paperId)
    .slice()
    .sort((a, b) => b.totalScore - a.totalScore || b.submittedAt - a.submittedAt)[0];
}

export function attemptsOf(attempts: PaperAttempt[], paperId: string): PaperAttempt[] {
  return attempts.filter((a) => a.paperId === paperId).slice().sort((a, b) => b.submittedAt - a.submittedAt);
}

/** 从当前数据里取可用于出卷的材料。电子书只使用已保存的高亮摘录 + OCR 校对文字。 */
export function bookMaterialFromData(book: import('./types').Book): string {
  const parts: string[] = [];
  if (book.highlights?.length) {
    parts.push(
      book.highlights
        .slice()
        .sort((a, b) => (a.location || '').localeCompare(b.location || ''))
        .map((h) => `【摘录 · ${h.location || '位置'}】${h.text}${h.note ? '\n笔记：' + h.note : ''}`)
        .join('\n\n'),
    );
  }
  const ocr = Object.entries(book.ocrTexts || {})
    .filter(([, t]) => String(t || '').trim())
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([p, t]) => `【第 ${p} 页 · OCR】\n${String(t).trim()}`)
    .join('\n\n');
  if (ocr) parts.push(ocr);
  return parts.join('\n\n');
}

export function sourceToLabel(source: Source | undefined, fallback = '未命名材料'): string {
  return (source?.label || fallback).slice(0, 100);
}
