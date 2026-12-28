/* Z-study · 试卷编辑器：AI 生成后校对 / 保存前修订 / 已保存试卷再编辑共用 */
import { useState } from 'react';
import { Plus,Trash2 } from 'lucide-react';
import {
defaultScoreForType,
extractLetters,
isChoiceType,
newQuestion,
normalizeJudge,
optionLetter,
QUESTION_TYPE_META,
QUESTION_TYPES,
totalScoreOf
} from './exams';
import type { ExamPaper,PaperQuestion,PaperQuestionType } from './types';

export interface PaperEditorProps {
  value: ExamPaper;
  onChange: (p: ExamPaper) => void;
}

export default function PaperEditor({ value, onChange }: PaperEditorProps) {
  const [newType, setNewType] = useState<PaperQuestionType>('short');
  const patch = (p: Partial<ExamPaper>) => onChange({ ...value, ...p, updatedAt: Date.now() });
  const patchQ = (id: string, p: Partial<PaperQuestion>) =>
    patch({ questions: value.questions.map((q) => (q.id === id ? { ...q, ...p } : q)) });
  const removeQ = (id: string) => patch({ questions: value.questions.filter((q) => q.id !== id) });
  const addQ = () => patch({ questions: [...value.questions, newQuestion(newType)] });

  return (
    <div className="paper-edit z-stack">
      <div className="paper-edit-meta">
        <label>
          <span>试卷标题</span>
          <input className="input" value={value.title} onChange={(e) => patch({ title: e.target.value })} maxLength={120} />
        </label>
        <label>
          <span>科目 / 标签</span>
          <input
            className="input"
            value={value.subject || ''}
            placeholder="如：概率论"
            onChange={(e) => patch({ subject: e.target.value.trim() || undefined })}
          />
        </label>
        <label>
          <span>考试时长（分钟）</span>
          <input
            className="input"
            type="number"
            min={5}
            max={300}
            value={value.durationMin}
            onChange={(e) => patch({ durationMin: Math.max(5, Math.min(300, Number(e.target.value) || 45)) })}
          />
        </label>
        <div className="paper-edit-total">
          <span>共 <b>{value.questions.length}</b> 题</span>
          <span>合计 <b>{totalScoreOf(value)}</b> 分</span>
        </div>
      </div>
      <label>
        <span>考试说明（可选）</span>
        <textarea
          className="input"
          rows={2}
          value={value.instructions || ''}
          placeholder="如：闭卷独立完成，先做完再对照答案。"
          onChange={(e) => patch({ instructions: e.target.value })}
        />
      </label>

      {value.questions.map((q, idx) => (
        <QuestionEditor
          key={q.id}
          q={q}
          index={idx}
          onPatch={(p) => patchQ(q.id, p)}
          onRemove={() => removeQ(q.id)}
        />
      ))}

      <div className="paper-add-q">
        <span className="muted small">添加题目：</span>
        <select className="input" value={newType} onChange={(e) => setNewType(e.target.value as PaperQuestionType)}>
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>{QUESTION_TYPE_META[t].label}</option>
          ))}
        </select>
        <button type="button" className="btn sm" onClick={addQ}>
          <Plus size={13} /> 添加一题
        </button>
      </div>
    </div>
  );
}

function QuestionEditor({
  q,
  index,
  onPatch,
  onRemove,
}: {
  q: PaperQuestion;
  index: number;
  onPatch: (p: Partial<PaperQuestion>) => void;
  onRemove: () => void;
}) {
  const choice = isChoiceType(q.type);
  const options = q.options || [];
  const setOption = (i: number, v: string) => onPatch({ options: options.map((o, j) => (j === i ? v : o)) });
  const addOption = () => onPatch({ options: [...options, ''] });
  const removeOption = (i: number) => onPatch({ options: options.filter((_, j) => j !== i) });
  const changeType = (type: PaperQuestionType) => {
    let nextOptions = q.options;
    if (isChoiceType(type) && (!nextOptions || nextOptions.length < 2)) nextOptions = ['', '', '', ''];
    if (!isChoiceType(type)) nextOptions = undefined;
    let answer = q.answer || '';
    if (type === 'single') answer = extractLetters(answer).slice(0, 1) || answer;
    if (type === 'multiple') answer = extractLetters(answer) || answer;
    if (type === 'judge' && !normalizeJudge(answer)) answer = '对';
    onPatch({ type, options: nextOptions, answer, score: Number(q.score) || defaultScoreForType(type) });
  };

  return (
    <section className="paper-q-edit" aria-label={`第 ${index + 1} 题`}>
      <div className="paper-q-edit-head">
        <b>第 {index + 1} 题</b>
        <select className="input paper-type-select" value={q.type} onChange={(e) => changeType(e.target.value as PaperQuestionType)}>
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>{QUESTION_TYPE_META[t].label}</option>
          ))}
        </select>
        <label className="paper-score-edit">
          分值 <input className="input" type="number" min={1} max={100} value={q.score}
            onChange={(e) => onPatch({ score: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} />
        </label>
        <div className="grow" />
        <button type="button" className="btn sm ghost" onClick={onRemove} title="删除这道题" aria-label={`删除第 ${index + 1} 题`}>
          <Trash2 size={13} /> 移除
        </button>
      </div>
      <label>
        <span>题干</span>
        <textarea className="input" rows={2} value={q.stem} onChange={(e) => onPatch({ stem: e.target.value })} placeholder="输入题干…" />
      </label>
      {choice && (
        <div className="paper-opts-edit">
          <span className="paper-field-label">选项</span>
          {options.map((opt, i) => (
            <div className="paper-opt-row" key={i}>
              <span className="paper-opt-letter">{optionLetter(i)}</span>
              <input
                className="input"
                value={opt}
                placeholder={`选项 ${optionLetter(i)}`}
                onChange={(e) => setOption(i, e.target.value)}
              />
              <button
                type="button"
                className="icon-btn sm"
                title={`删除选项 ${optionLetter(i)}`}
                aria-label={`删除选项 ${optionLetter(i)}`}
                onClick={() => removeOption(i)}
                disabled={options.length <= 2}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          <button type="button" className="btn sm ghost" onClick={addOption}>
            <Plus size={12} /> 添加选项
          </button>
        </div>
      )}
      <div className="paper-answer-edit">
        {q.type === 'judge' ? (
          <label>
            <span>答案</span>
            <select className="input" value={normalizeJudge(q.answer) || '对'} onChange={(e) => onPatch({ answer: e.target.value })}>
              <option value="对">对</option>
              <option value="错">错</option>
            </select>
          </label>
        ) : q.type === 'single' || q.type === 'multiple' ? (
          <label>
            <span>答案</span>
            <input
              className="input"
              value={q.answer}
              placeholder={q.type === 'single' ? '如 A' : '如 AC'}
              onChange={(e) => onPatch({ answer: extractLetters(e.target.value) })}
            />
          </label>
        ) : q.type === 'fill' ? (
          <label>
            <span>参考答案（多个答案可用 | 分隔）</span>
            <input className="input" value={q.answer} placeholder="如：0.5 | 1/2" onChange={(e) => onPatch({ answer: e.target.value })} />
          </label>
        ) : (
          <label>
            <span>参考答案 / 评分要点</span>
            <textarea className="input" rows={3} value={q.answer} placeholder="输入参考答案或关键得分点…" onChange={(e) => onPatch({ answer: e.target.value })} />
          </label>
        )}
        <label>
          <span>解析（可选）</span>
          <textarea className="input" rows={2} value={q.explanation || ''} placeholder="为什么是这个答案 / 易错点…" onChange={(e) => onPatch({ explanation: e.target.value })} />
        </label>
      </div>
    </section>
  );
}
