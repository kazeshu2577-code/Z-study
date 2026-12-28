import { RichText } from '../../components/RichText';
import { Scratch, printPaper } from '../../Practice';

/* Z-study · 试卷中心（v2.4）：AI 出卷结果、作答、自动判分、自评与错题回顾 */
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePenLine,
  ListChecks,
  Play,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../state/store';
import { ConfirmDialog, classNames } from '../../components/ui';
import {
  attemptTotal,
  extractLetters,
  gradeAttempt,
  optionLetter,
  QUESTION_TYPE_META,
  totalScoreOf,
} from '../../exams';
import { fmtDateTime, uid } from '../../lib/logic';
import type { ExamPaper, PaperAttempt, PaperQuestion } from '../../types';
import { correctText, clockOf } from '../../modules/papers/PaperFormat';
import { PaperResult } from '../../modules/papers/PaperResult';
export function PaperDetail({
  paper,
  attempts,
  allAttempts,
  onBack,
  onEdit,
  onDelete,
}: {
  paper: ExamPaper;
  attempts: PaperAttempt[];
  allAttempts: PaperAttempt[];
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const updateData = useApp((s) => s.updateData);
  const draftKey = 'z3.exam.' + paper.id;
  const loadDraft = () => {
    try {
      return JSON.parse(localStorage.getItem(draftKey) || 'null');
    } catch {
      return null;
    }
  };
  const [sheets, Sheets] = useState<string[]>(['']),
    [sheet, Sheet] = useState(0);
  const [active4, Active] = useState(0),
    clock4 = useRef<Record<string, number>>({});
  const [resume, Resume] = useState(loadDraft);
  const [scratch, Ink] = useState(''),
    [drawing, Draw] = useState(''),
    [flags, Flag] = useState<string[]>([]);
  const [mode, setMode] = useState<'overview' | 'answering' | 'result'>('overview');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [startedAt, setStartedAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [showAnswers, setShowAnswers] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmAgain, setConfirmAgain] = useState(false);
  const [saved, Saved] = useState(true);
  const submitRef = useRef<() => void>(() => undefined);
  const maxScore = totalScoreOf(paper);
  const attempt = attemptId ? allAttempts.find((a) => a.id === attemptId) || null : null;

  useEffect(() => {
    if (mode !== 'answering') return undefined;
    const t = window.setInterval(
      () =>
        setSecondsLeft(Math.max(0, Math.ceil((startedAt + paper.durationMin * 60000 - Date.now()) / 1000))),
      500,
    );
    return () => window.clearInterval(t);
  }, [mode, startedAt]);
  useEffect(() => {
    if (mode !== 'answering') {
      if (document.fullscreenElement === document.documentElement) void document.exitFullscreen();
      return;
    }
    const t = window.setInterval(() => {
      const q = paper.questions[active4];
      if (q && document.hasFocus()) clock4.current[q.id] = (clock4.current[q.id] || 0) + 1;
    }, 1000);
    return () => clearInterval(t);
  }, [mode, active4, paper.id]);
  useEffect(
    () => () => {
      if (document.fullscreenElement === document.documentElement) void document.exitFullscreen();
    },
    [],
  );

  useEffect(() => {
    if (mode !== 'answering') return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          startedAt,
          answers,
          scratch,
          drawing,
          sheets,
          sheet,
          clock4: clock4.current,
          flags,
          version: paper.updatedAt,
        }),
      );
      Saved(true);
    } catch {
      Saved(false);
    }
  }, [mode, answers, flags, scratch, drawing, startedAt, sheet, sheets]);
  function discard() {
    localStorage.removeItem(draftKey);
    Resume(null);
    Ink('');
    Draw('');
    Flag([]);
  }
  const doSubmit = () => {
    const now = Date.now();
    const scores = gradeAttempt(paper, answers);
    const a: PaperAttempt = {
      id: uid('pa'),
      paperId: paper.id,
      snapshot: JSON.parse(JSON.stringify(paper)),
      scratch,
      drawing,
      pages4: sheets.map((s, j) => (j === sheet ? drawing : s)),
      times4: { ...clock4.current },
      startedAt: startedAt || now,
      submittedAt: now,
      durationSec: Math.max(0, Math.round((now - (startedAt || now)) / 1000)),
      answers: { ...answers },
      scores,
      totalScore: attemptTotal(scores),
      maxScore,
      updatedAt: now,
    };
    updateData((d) => {
      d.paperAttempts.unshift(a);
    });
    discard();
    setAttemptId(a.id);
    setMode('result');
    setConfirmSubmit(false);
  };
  submitRef.current = doSubmit;

  useEffect(() => {
    if (mode === 'answering' && startedAt && secondsLeft === 0) {
      submitRef.current();
    }
  }, [mode, startedAt, secondsLeft]);

  const startAttempt = () => {
    if (resume && !confirm('开始新作答会覆盖未交卷草稿，继续吗？')) return;
    discard();
    setAnswers({});
    clock4.current = {};
    Sheets(['']);
    Sheet(0);
    Active(0);
    setStartedAt(Date.now());
    setSecondsLeft(Math.max(1, paper.durationMin) * 60);
    setAttemptId(null);
    setShowAnswers(false);
    setMode('answering');
  };

  const setAnswer = (qid: string, value: string) => setAnswers((a) => ({ ...a, [qid]: value }));
  const toggleMulti = (qid: string, letter: string) => {
    setAnswers((a) => {
      const cur = extractLetters(a[qid] || '');
      const set = new Set([...cur]);
      if (set.has(letter)) set.delete(letter);
      else set.add(letter);
      return { ...a, [qid]: [...set].sort().join('') };
    });
  };
  const answeredCount = paper.questions.filter((q) => String(answers[q.id] || '').trim()).length;

  const setSelfScore = (q: PaperQuestion, raw: string) => {
    if (!attempt) return;
    const n = Math.max(0, Math.min(q.score, Number(raw) || 0));
    updateData((d) => {
      const a = d.paperAttempts.find((x) => x.id === attempt.id);
      if (!a) return;
      a.scores = { ...a.scores, [q.id]: n };
      a.totalScore = attemptTotal(a.scores);
      a.updatedAt = Date.now();
    });
  };

  const overview = mode === 'overview' && (
    <>
      <div className="paper-detail-head">
        <button type="button" className="btn sm ghost" onClick={onBack}>
          <ArrowLeft size={14} /> 返回试卷列表
        </button>
        <div className="grow" />
        <button type="button" className="btn sm" onClick={onEdit}>
          <FilePenLine size={13} /> 编辑试卷
        </button>
        <button type="button" className="btn sm ghost" onClick={onDelete}>
          <Trash2 size={13} /> 删除
        </button>
      </div>
      <section className="card pad paper-detail-hero">
        <div className="paper-detail-title-row">
          <h2>{paper.title}</h2>
          <div className="paper-card-badges">
            {paper.subject && <span className="paper-badge accent">{paper.subject}</span>}
            <span className="paper-badge">{paper.questions.length} 题</span>
            <span className="paper-badge">{maxScore} 分</span>
            <span className="paper-badge">
              <Clock size={11} /> {paper.durationMin} 分钟
            </span>
          </div>
        </div>
        <div className="paper-detail-meta">
          来源：{paper.sourceLabel} · {fmtDateTime(paper.createdAt)}
        </div>
        {paper.instructions && <div className="paper-instructions">{paper.instructions}</div>}
        {resume && (
          <div className="note30">
            {resume.version !== paper.updatedAt
              ? '试卷已修改，草稿仅供查阅'
              : '检测到未交卷草稿 · 计时持续，到时恢复会自动交卷'}{' '}
            <button
              className="btn"
              disabled={resume.version !== paper.updatedAt}
              onClick={() => {
                Sheets(resume.sheets || ['']);
                Sheet(resume.sheet || 0);
                clock4.current = resume.clock4 || {};
                setStartedAt(resume.startedAt);
                setAnswers(resume.answers);
                Ink(resume.scratch || '');
                Draw(resume.drawing || '');
                Flag(resume.flags || []);
                setSecondsLeft(
                  Math.max(0, Math.ceil((resume.startedAt + paper.durationMin * 60000 - Date.now()) / 1000)),
                );
                setMode('answering');
              }}
            >
              继续答题
            </button>
            <details>
              <summary>草稿内容</summary>
              {Object.entries(resume.answers).map(([key, v]) => (
                <p key={key}>
                  {key} · {String(v)}
                </p>
              ))}
              {resume.scratch}
            </details>
          </div>
        )}
        <div className="paper-detail-actions">
          <button className="btn" onClick={() => printPaper(paper, showAnswers)}>
            打印 / PDF
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={startAttempt}
            disabled={!paper.questions.length}
          >
            <Play size={15} /> {attempts.length ? '重新作答' : '开始答题'}
          </button>
          <button type="button" className="btn" onClick={() => setShowAnswers((v) => !v)}>
            {showAnswers ? '隐藏参考答案' : '查看参考答案与解析'}
          </button>
        </div>
      </section>

      <section className="card pad paper-outline">
        <h3>
          <ListChecks size={16} /> 试卷题目
        </h3>
        {paper.questions.map((q, i) => (
          <div className="paper-outline-q" key={q.id}>
            <div className="paper-outline-head">
              <span className="paper-qnum">{i + 1}</span>
              <span className="paper-badge">{QUESTION_TYPE_META[q.type].short}</span>
              <span className="muted small">{q.score} 分</span>
            </div>
            <div className="paper-outline-stem">
              <RichText text={q.stem} />
            </div>
            {q.options && (
              <ol className="paper-options-preview">
                {q.options.map((o, j) => (
                  <li key={j}>
                    <b>{optionLetter(j)}.</b> <RichText text={o} inline />
                  </li>
                ))}
              </ol>
            )}
            {showAnswers && (
              <div className="paper-outline-answer">
                <div>
                  <b>答案：</b>
                  <RichText text={correctText(q)} inline />
                </div>
                {q.explanation && (
                  <div>
                    <b>解析：</b>
                    <RichText text={q.explanation} />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </section>

      {attempts.length > 0 && (
        <section className="card pad paper-history">
          <h3>
            <ClipboardList size={16} /> 作答记录
          </h3>
          {attempts.map((a) => (
            <div className="paper-history-row" key={a.id}>
              <span className="paper-history-score">
                {a.totalScore}
                <em> / {a.maxScore}</em>
              </span>
              <span>{fmtDateTime(a.submittedAt)}</span>
              <span className="muted small">用时 {clockOf(a.durationSec)}</span>
              <div className="grow" />
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setAttemptId(a.id);
                  setMode('result');
                }}
              >
                查看结果
              </button>
            </div>
          ))}
        </section>
      )}
    </>
  );

  const answering = mode === 'answering' && (
    <>
      <div className="paper-exam-bar">
        <button type="button" className="btn sm ghost" onClick={() => setConfirmAgain(true)}>
          <ArrowLeft size={14} /> 放弃作答
        </button>
        <button
          className="btn sm"
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : document.documentElement.requestFullscreen()
          }
        >
          切换全屏
        </button>
        <div className="paper-exam-info">
          <span className="paper-exam-title">{paper.title}</span>
          <span className="muted small">
            已答 {answeredCount} / {paper.questions.length}
          </span>
        </div>
        <span className={classNames('paper-timer', secondsLeft <= 60 && 'warn')}>
          <Clock size={15} /> {clockOf(secondsLeft)}
        </span>
        <button
          type="button"
          className="btn primary"
          onClick={() => (answeredCount < paper.questions.length ? setConfirmSubmit(true) : doSubmit())}
        >
          <CheckCircle2 size={14} /> 交卷
        </button>
      </div>
      <div className="card pad z-stack">
        <div className="z-row">
          {paper.questions.map((q, i) => (
            <button
              key={q.id}
              className={'btn sm ' + (answers[q.id]?.trim() ? 'primary' : '')}
              onClick={() => {
                Active(i);
                document.getElementById('item' + i)?.scrollIntoView({ block: 'center' });
              }}
            >
              {i + 1}
              {flags.includes(q.id) ? ' ★' : ''}
            </button>
          ))}
          <small>{saved ? '本机自动暂存' : '草稿保存失败，请勿关闭'}</small>
        </div>
        <div className="z-row">
          草稿纸{' '}
          {sheets.map((s, j) => (
            <button
              className={'btn sm ' + (sheet === j ? 'primary' : '')}
              key={j}
              onClick={() => {
                if (sheet === j) return;
                Sheets(sheets.map((x, k) => (k === sheet ? drawing : x)));
                Draw(s);
                Sheet(j);
              }}
            >
              {j + 1}
            </button>
          ))}
          <button
            className="btn sm"
            onClick={() => {
              Sheets([...sheets.map((x, j) => (j === sheet ? drawing : x)), '']);
              Sheet(sheets.length);
              Draw('');
            }}
          >
            ＋ 新页
          </button>
        </div>
        <Scratch key={sheet} value={scratch} change={Ink} image={drawing} draw={Draw} />
      </div>
      <div className="paper-answer-sheet">
        {paper.questions.map((q, i) => (
          <section
            onPointerDown={() => Active(i)}
            onFocus={() => Active(i)}
            id={'item' + i}
            className="card pad paper-question"
            key={q.id}
            aria-label={`第 ${i + 1} 题`}
          >
            <div className="paper-q-head">
              <span className="paper-qnum">{i + 1}</span>
              <span className="paper-badge">{QUESTION_TYPE_META[q.type].label}</span>
              <span className="muted small">{q.score} 分</span>
            </div>
            <button
              className="btn sm"
              onClick={() => Flag(flags.includes(q.id) ? flags.filter((k) => k !== q.id) : [...flags, q.id])}
            >
              {flags.includes(q.id) ? '★ 已标记' : '☆ 标记'}
            </button>
            <div className="paper-stem">
              <RichText text={q.stem} />
            </div>
            {(q.type === 'single' || q.type === 'multiple') && (
              <div className="paper-answer-options">
                {(q.options || []).map((opt, j) => {
                  const letter = optionLetter(j);
                  const checked =
                    q.type === 'single'
                      ? extractLetters(answers[q.id] || '') === letter
                      : extractLetters(answers[q.id] || '').includes(letter);
                  return (
                    <label key={j} className={classNames('paper-option', checked && 'checked')}>
                      <input
                        type={q.type === 'single' ? 'radio' : 'checkbox'}
                        name={'paper-' + q.id}
                        checked={checked}
                        onChange={() =>
                          q.type === 'single' ? setAnswer(q.id, letter) : toggleMulti(q.id, letter)
                        }
                      />
                      <span className="paper-opt-letter">{letter}</span>
                      <RichText text={opt} inline />
                    </label>
                  );
                })}
              </div>
            )}
            {q.type === 'judge' && (
              <div className="paper-answer-options paper-judge-options">
                {['对', '错'].map((v) => (
                  <label key={v} className={classNames('paper-option', answers[q.id] === v && 'checked')}>
                    <input
                      type="radio"
                      name={'paper-' + q.id}
                      checked={answers[q.id] === v}
                      onChange={() => setAnswer(q.id, v)}
                    />
                    <span>{v}</span>
                  </label>
                ))}
              </div>
            )}
            {q.type === 'fill' && (
              <input
                className="input paper-fill-input"
                value={answers[q.id] || ''}
                onChange={(e) => setAnswer(q.id, e.target.value)}
                placeholder="输入答案…"
              />
            )}
            {(q.type === 'short' || q.type === 'essay') && (
              <textarea
                className="input paper-essay-input"
                rows={q.type === 'essay' ? 5 : 3}
                value={answers[q.id] || ''}
                onChange={(e) => setAnswer(q.id, e.target.value)}
                placeholder="写下你的解答…"
              />
            )}
          </section>
        ))}
        <div className="paper-submit-row">
          <button
            type="button"
            className="btn primary"
            onClick={() => (answeredCount < paper.questions.length ? setConfirmSubmit(true) : doSubmit())}
          >
            <CheckCircle2 size={14} /> 交卷
          </button>
          <span className="muted small">未答的客观题会判为错误；简答 / 解答题交卷后可对照参考答案自评。</span>
        </div>
      </div>
    </>
  );

  const result =
    mode === 'result' ? (
      <PaperResult {...{ attempt, setMode, setAttemptId, startAttempt, paper, setSelfScore }} />
    ) : null;

  return (
    <div className="z-stack papers-page paper-detail">
      {mode === 'overview' && overview}
      {mode === 'answering' && answering}
      {mode === 'result' && result}

      <ConfirmDialog
        open={confirmSubmit}
        title="还有题目没答完"
        message={`已答 ${answeredCount} / ${paper.questions.length} 题。未答的客观题会判错；确定现在交卷吗？`}
        confirmText="仍然交卷"
        onClose={() => setConfirmSubmit(false)}
        onConfirm={doSubmit}
      />
      <ConfirmDialog
        open={confirmAgain}
        danger
        title="放弃本次作答？"
        message="当前填写的内容不会保存。"
        confirmText="放弃作答"
        onClose={() => setConfirmAgain(false)}
        onConfirm={() => {
          discard();
          setConfirmAgain(false);
          setMode('overview');
          setAnswers({});
        }}
      />
    </div>
  );
}
