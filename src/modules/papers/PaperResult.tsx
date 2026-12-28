import { RichText } from '../../components/RichText';
import { printPaper } from '../../Practice';

import { ask, jump } from '../../study';
/* Z-study · 试卷中心（v2.4）：AI 出卷结果、作答、自动判分、自评与错题回顾 */
import { ArrowLeft, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { classNames } from '../../components/ui';
import {
  extractLetters,
  isObjectiveQuestion,
  optionLetter,
  QUESTION_TYPES,
  QUESTION_TYPE_META,
  questionAnswerGiven,
} from '../../exams';
import {questionSource} from '../../lib/studySignals';
import { fmtDateTime } from '../../lib/logic';
import type { ExamPaper, PaperAttempt, PaperQuestion } from '../../types';
import { answerText, correctText, scorePct, clockOf } from '../../modules/papers/PaperFormat';
export function PaperResult({
  attempt,
  setMode,
  setAttemptId,
  startAttempt,
  paper,
  setSelfScore,
}: {
  attempt: PaperAttempt | null;
  setMode: (mode: 'overview' | 'answering' | 'result') => void;
  setAttemptId: (id: string | null) => void;
  startAttempt: () => void;
  paper: ExamPaper;
  setSelfScore: (q: PaperQuestion, value: string) => void;
}) {
  return attempt ? (
    <>
      <div className="paper-detail-head">
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => {
            setMode('overview');
            setAttemptId(null);
          }}
        >
          <ArrowLeft size={14} /> 返回试卷概览
        </button>
        <div className="grow" />
        <button type="button" className="btn sm primary" onClick={startAttempt}>
          <RotateCcw size={13} /> 再做一次
        </button>
      </div>
      <section className="card pad paper-result-hero">
        <div className="paper-result-copy">
          <div className="papers-eyebrow">
            <CheckCircle2 size={14} /> 作答结果
          </div>
          <h2>{paper.title}</h2>
          <div className="z-row">
            {QUESTION_TYPES.map((t) => {
              const seconds = (attempt.snapshot || paper).questions
                .filter((q) => q.type === t)
                .reduce((a, q) => a + (attempt.times4?.[q.id] || 0), 0);
              return seconds ? (
                <small key={t}>
                  {QUESTION_TYPE_META[t].label} {clockOf(seconds)}
                </small>
              ) : null;
            })}
          </div>
          <div className="muted small">
            {fmtDateTime(attempt.submittedAt)} · 用时 {clockOf(attempt.durationSec)}（建议 {paper.durationMin}{' '}
            分钟）
          </div>
          <div className="paper-result-note">
            {!attempt.snapshot && '旧记录按已有题面显示。'}
            得分 {attempt.totalScore} / {attempt.maxScore}（{scorePct(attempt.totalScore, attempt.maxScore)}
            %）· 客观题自动判分；简答 / 解答题请对照参考答案自评。
            <br />
            错题已收录到「错题本」。
          </div>
        </div>
        <div className="paper-score-big">
          <b>{attempt.totalScore}</b>
          <span>/ {attempt.maxScore}</span>
        </div>
      </section>

      <details className="card pad">
        <summary>交卷草稿与历史题面</summary>
        <pre>{attempt.scratch}</pre>
        {(attempt.pages4?.some(Boolean) ? attempt.pages4 : [attempt.drawing]).map(
          (image, index) =>
            image && (
              <details key={index} open>
                <summary>手写草稿 · 第 {index + 1} 页</summary>
                <img loading="lazy" width="100%" alt={'草稿 ' + (index + 1)} src={image} />
              </details>
            ),
        )}
        <button className="btn" onClick={() => printPaper(attempt.snapshot || paper, true)}>
          导出本次题面与解析
        </button>
      </details>
      <div className="paper-result-list">
        {(attempt.snapshot || paper).questions.map((q, i) => {
          const got = attempt.scores?.[q.id] ?? 0;
          const userAns = attempt.answers?.[q.id] || '';
          const objective = isObjectiveQuestion(q);
          const ok = objective ? questionAnswerGiven(q, userAns) : null;
          const answered = !!userAns.trim();
          return (
            <section
              className={classNames(
                'card pad paper-result-q',
                ok === true && 'is-ok',
                ok === false && 'is-bad',
              )}
              key={q.id}
            >
              <div className="paper-q-head">
                <span className="paper-qnum">{i + 1}</span>
                <span className="paper-badge">{QUESTION_TYPE_META[q.type].label}</span>
                <span className="muted small">{q.score} 分</span>
                <div className="grow" />
                {ok === true && (
                  <span className="paper-judge ok">
                    <CheckCircle2 size={14} /> 正确
                  </span>
                )}
                {ok === false && (
                  <span className="paper-judge bad">
                    <XCircle size={14} /> {answered ? '错误' : '未作答'}
                  </span>
                )}
                {ok === null && <span className="paper-judge muted">自评 · 得 {got} 分</span>}
              </div>
              <div className="paper-stem">
                <RichText text={q.stem} />
              </div>
              {q.options && (
                <ol className="paper-options-preview">
                  {q.options.map((o, j) => (
                    <li
                      key={j}
                      className={classNames(
                        extractLetters(q.answer).includes(optionLetter(j)) && 'paper-correct-opt',
                      )}
                    >
                      <b>{optionLetter(j)}.</b> <RichText text={o} inline />
                    </li>
                  ))}
                </ol>
              )}
              <div className="z-row">
                {q.origin && (
                  <button className="btn sm" onClick={() => jump(q.origin!)}>
                    资料 · {q.origin.label}
                  </button>
                )}
                <small>本题操作约 {attempt.times4?.[q.id] || 0} 秒</small>
                <button
                  className="btn sm"
                  onClick={() =>
                    ask(
                      questionSource(paper,q,attempt),
                      '逐步检查我的思路。列出首个错误、每步得分和另一种解法，满分 ' +
                        q.score +
                        '，指出缺少的条件。',
                    )
                  }
                >
                  AI 分步检查
                </button>
              </div>
              <div className="paper-result-answers">
                <div>
                  <b>你的答案：</b>
                  <RichText text={answerText(q, userAns)} inline />
                </div>
                <div>
                  <b>参考答案：</b>
                  <RichText text={correctText(q)} inline />
                </div>
              </div>
              {q.explanation && (
                <div className="paper-explain">
                  <b>解析</b>
                  <RichText text={q.explanation} />
                </div>
              )}
              {attempt.reflections?.[q.id]?.map((v,i)=><details key={i} className="paper-explain"><summary>本次作答反思 · {i+1}</summary><RichText text={v}/></details>)}
              {ok === null && (
                <label className="paper-self-score">
                  <button
                    className="btn sm"
                    onClick={() =>
                      ask(
                        questionSource(paper,q,attempt),
                        '请按满分 ' + q.score + ' 分给出评分建议、依据与漏掉的步骤，由我最终确认。',
                      )
                    }
                  >
                    AI 辅助批改
                  </button>{' '}
                  自评得分{' '}
                  <input
                    type="number"
                    min={0}
                    max={q.score}
                    step={1}
                    value={got}
                    onChange={(e) => setSelfScore(q, e.target.value)}
                  />{' '}
                  / {q.score} 分
                  <span className="muted small">（对照参考答案，给自己打分后会自动更新总分）</span>
                </label>
              )}
            </section>
          );
        })}
      </div>
    </>
  ) : (
    <section className="card pad papers-empty">
      <p>作答记录不存在。</p>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setMode('overview');
          setAttemptId(null);
        }}
      >
        返回试卷概览
      </button>
    </section>
  );
}
