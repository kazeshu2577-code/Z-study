/* Z-study · 试卷中心（v2.4）：AI 出卷结果、作答、自动判分、自评与错题回顾 */
import { extractLetters } from '../../exams';
import type { PaperQuestion } from '../../types';
export function answerText(q: PaperQuestion, raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '（未作答）';
  if (q.type === 'single' || q.type === 'multiple') {
    const letters = extractLetters(s);
    if (letters) {
      return [...letters].map((l) => `${l}. ${q.options?.[l.charCodeAt(0) - 65] || ''}`.trim()).join('；');
    }
  }
  return s;
}

export function correctText(q: PaperQuestion): string {
  return answerText(q, q.answer || '（AI 未提供答案）');
}

export function scorePct(score: number, max: number): number {
  return max > 0 ? Math.round((score / max) * 100) : 0;
}

export function clockOf(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/* ============================================================ 列表 */
