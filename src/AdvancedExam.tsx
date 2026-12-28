import { OcrMode } from './OcrMode';
import { useMemo, useState } from 'react';
import { useApp } from './state/store';
import { api } from './lib/api';
import { useJobs, control, chat4, endpoint, fail4, job, read4, write4 } from './lib/jobs4';
import { ranges4, pages4 } from './lib/pages4';
import { sample } from './lib/coverage';
import { uid } from './lib/logic';
import { paperPrompt } from './ExamGenDialog';
import { parseAIExam, extractJsonFromAI } from './exams';
import { say, update } from './study';
import { useEffect, type ReactNode } from 'react';
function Panel({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  return (
    <section className="z-stack">
      {children}
      <div className="z-row">{footer}</div>
    </section>
  );
}
import PaperEditor from './PaperEditor';
import type { Source, ExamPaper } from './types';
const base = {
  style: '期末考试',
  subject: '',
  easy: 30,
  hard: 20,
  count: 12,
  minutes: 60,
  weak: true,
  avoid: true,
  focus: '',
  name: '默认',
};
export default function AdvancedExam({
  done,
  working,
  seed,
}: {
  done: () => void;
  working: (v: boolean) => void;
  seed?: Source;
}) {
  const [precise, setPrecise] = useState(false);
  const t = useJobs().find(
    (x) => ['多资料组卷', '读取出题资料'].includes(x.name) && ['进行中', '暂停', '等待'].includes(x.status),
  );
  const d = useApp((s) => s.data);
  const [preview, Preview] = useState(false);
  const [importing, J] = useState(false),
    [busy, B] = useState(false),
    [msg, M] = useState(''),
    [source, S] = useState(''),
    [range, R] = useState(''),
    [sources, L] = useState<Source[]>(() => (seed?.text.trim() ? [seed] : [])),
    [templates, U] = useState<(typeof base)[]>(read4('templates', [])),
    [cfg, C] = useState(base),
    [paper, P] = useState<ExamPaper>();
  useEffect(() => working(busy), [busy, working]);
  const change = (p: Partial<typeof base>) => C({ ...cfg, ...p });
  async function local(pick = false) {
    B(true);
    M('');
    try {
      if (source.startsWith('n:') && !pick) {
        const n = d.notes.find((x) => x.id === source.slice(2))!;
        L([...sources, { note: n.id, label: n.title, text: n.content }]);
        return;
      }
      let b = d.books.find((x) => x.id === source.slice(2));
      if (pick) {
        const file = await api().pickBook();
        if (!file) return;
        b = {
          ...file,
          title: file.title || file.fileName,
          id: uid('b'),
          addedAt: Date.now(),
          size: file.size || 0,
          bookmarks: [],
          highlights: [],
        };
        const item = b;
        update((d) => {
          d.books.unshift(item);
        });
        J(true);
        S('b:' + b.id);
        R('');
      }
      if (!b) throw Error('请先选择资料');
      const book = b,
        parts: Source[] = [];
      await job('读取出题资料', async (step) => {
        const spans = !pick && range.trim() ? ranges4(range) : undefined;
        for (const [a, z] of (book.format === 'pdf' ? undefined : spans) ?? [[1, Number.MAX_SAFE_INTEGER]]) {
          await pages4(
            book,
            async (info) => {
              await step(info);
              if (info) M(info);
            },
            async (p) => {
              parts.push({
                book: book.id,
                location: p.loc,
                label: book.title + ' · ' + (book.format === 'pdf' ? '第 ' + p.no + ' 页' : '片段 ' + p.no),
                text: p.text,
              });
            },
            a,
            z,
            precise,
            spans,
          );
        }
      });
      L((prev) => [...prev, ...parts]);
      M('已读取 ' + parts.length + ' 段，尚未发送。');
    } catch (e) {
      M(fail4(e));
    } finally {
      B(false);
    }
  }
  const pieces = useMemo(
    () =>
      sources.flatMap((x, i) => {
        const a = [];
        for (let j = 0; j < x.text.length; j += 11000)
          a.push('【材料 ' + (i + 1) + '】' + x.label + '\n' + x.text.slice(j, j + 11000));
        return a;
      }),
    [sources],
  );
  const batches = useMemo(() => {
    const batches: string[] = [];
    for (const piece of pieces) {
      if (batches.length && batches[batches.length - 1].length + piece.length < 12500)
        batches[batches.length - 1] += '\n' + piece;
      else batches.push(piece);
    }
    return batches;
  }, [pieces]);
  const recent = d.paperAttempts.slice(0, 8).flatMap((a) => {
    const p = a.snapshot || d.papers.find((p) => p.id === a.paperId);
    return p && (!cfg.subject || p.subject === cfg.subject)
      ? p.questions.map((q) => ({ stem: q.stem, wrong: a.scores[q.id] < q.score }))
      : [];
  });
  const instructions = [
    '风格 ' + cfg.style + '，按知识点比例 ' + cfg.focus,
    '基础 ' + cfg.easy + '%，中等 ' + (100 - cfg.easy - cfg.hard) + '%，拔高 ' + cfg.hard + '%。',
    cfg.avoid
      ? '避免重复近期题干 ' +
        recent
          .slice(0, 15)
          .map((x) => x.stem.slice(0, 100))
          .join(' / ')
      : '',
    cfg.weak
      ? '加强这些失分点的变式练习 ' +
        recent
          .filter((x) => x.wrong)
          .slice(0, 8)
          .map((x) => x.stem.slice(0, 90))
          .join(' / ')
      : '',
  ].join('\n');
  async function build() {
    B(true);
    M('');
    try {
      const label = importing ? '原卷识别' : cfg.style;
      const result = await job('多资料组卷', async (step) => {
        const all: ExamPaper[] = [],
          notes: string[] = [];
        async function generate(input: string) {
          const prompt = paperPrompt(
            { label, subject: cfg.subject, text: input, kind: 'mixed' },
            cfg.count,
            '分档',
            'auto',
            cfg.minutes,
            input,
          );
          const out = await chat4(
            prompt.system +
              '\n每题必须额外提供 source 字段，为实际依据的【材料 编号】中的整数。' +
              (importing
                ? '覆盖先前的题量及分值要求。逐题转录原题，保留选项和原分值，忽略页眉。缺失的答案和解析注明待核对。'
                : instructions),
            prompt.user,
          );
          await step();
          const exam = parseAIExam(out, {
            title: label,
            sourceLabel: label,
            sourceKind: 'mixed',
            subject: cfg.subject,
            durationMin: cfg.minutes,
          });
          const raw = extractJsonFromAI(out),
            a = Array.isArray(raw) ? raw : raw.questions || raw.paper?.questions || [];
          if (a.length === exam.questions.length)
            exam.questions.forEach((q, i) => {
              const n = Number(a[i]?.source),
                src = sources[n - 1];
              if (src && input.includes('【材料 ' + n + '】')) q.origin = { ...src, text: '' };
            });
          all.push(exam);
        }
        for (const [i, batch] of batches.entries()) {
          const info = '第 ' + (i + 1) + ' / ' + batches.length + ' 批';
          M(info);
          await step(info);
          if (importing || batches.length === 1) await generate(batch);
          else
            notes.push(
              sample(
                await chat4('分材料提炼考点，每一项保留原【材料 编号】，保留关键公式和条件。', batch),
                Math.max(450, Math.floor(13000 / batches.length)),
              ),
            );
        }
        if (!importing && batches.length > 1) {
          await step('生成试题');
          await generate(sample(notes.join('\n')));
        }
        const p = all[0],
          used = new Set(cfg.avoid && !importing ? recent.map((x) => x.stem.trim()) : []);
        p.questions = all
          .flatMap((x) => x.questions)
          .filter((x) => {
            if (!importing && cfg.avoid && used.has(x.stem.trim())) return false;
            used.add(x.stem.trim());
            return true;
          });
        if (!p.questions.length) throw Error('无有效新题，请调整选材');
        p.durationMin = cfg.minutes;
        p.subject = cfg.subject || p.subject;
        return p;
      });
      P(result);
      M('识别到 ' + result.questions.length + ' 题。请校对原文、分值、出处和解析，尤其是跨页题。');
    } catch (e) {
      M(fail4(e));
    } finally {
      B(false);
    }
  }
  return (
    <Panel
      footer={
        <>
          {busy && t && (
            <button className="btn" onClick={() => control(t, true)}>
              取消任务
            </button>
          )}

          {paper ? (
            <>
              <button className="btn" onClick={() => P(undefined)}>
                返回选材
              </button>
              <button
                className="btn primary"
                disabled={
                  !paper.title.trim() || !paper.questions.length || paper.questions.some((q) => !q.stem.trim())
                }
                onClick={() => {
                  update((d) => {
                    d.papers.unshift(paper);
                  });
                  done();
                  say('已保存试卷');
                }}
              >
                保存试卷
              </button>
            </>
          ) : (
            <button
              className="btn primary"
              disabled={
                !pieces.length ||
                busy ||
                cfg.easy < 0 ||
                cfg.hard < 0 ||
                cfg.easy + cfg.hard > 100 ||
                cfg.minutes < 5 ||
                cfg.count < 1 ||
                cfg.count > 50
              }
              onClick={build}
            >
              发送并{importing ? '转录' : '出卷'} · {batches.length + Number(!importing && batches.length > 1)}{' '}
              次
            </button>
          )}
        </>
      }
    >
      <div className="z-stack desk4">
        <span role="status">{msg}</span>
        {paper ? (
          <PaperEditor value={paper} onChange={P} />
        ) : (
          <fieldset className="z-stack" disabled={busy}>
            <div className="z-row">
              <button className={'btn ' + (!importing ? 'primary' : '')} onClick={() => J(false)}>
                多资料组卷
              </button>
              <button className={'btn ' + (importing ? 'primary' : '')} onClick={() => J(true)}>
                按原题转录
              </button>
              <button className="btn" onClick={() => local(true)}>
                导入 PDF 原卷到书库
              </button>
            </div>
            <div className="z-row">
              <select className="input" value={source} onChange={(e) => S(e.target.value)}>
                <option value="">选择资料</option>
                {d.books
                  .filter((x) => !x.deletedAt)
                  .map((x) => (
                    <option key={x.id} value={'b:' + x.id}>
                      书 · {x.title}
                    </option>
                  ))}
                {d.notes
                  .filter((x) => !x.deletedAt)
                  .map((x) => (
                    <option key={x.id} value={'n:' + x.id}>
                      笔记 · {x.title}
                    </option>
                  ))}
              </select>
              <input
                className="input"
                value={range}
                disabled={source.startsWith('n:')}
                onChange={(e) => R(e.target.value)}
                placeholder="页码 2-6, 10, 18-23，空为全书"
              />
              <button className="btn" onClick={() => local()}>
                加入材料
              </button>
            </div>
            {!source.startsWith('n:') && <OcrMode precise={precise} set={setPrecise} disabled={busy} />}
            <small>PDF 按实际页码，其他书按片段。原卷转录会将材料分批发送，长文组卷先分批提炼。</small>
            <details onToggle={(e) => Preview(e.currentTarget.open)}>
              <summary>预览材料 · {sources.length} 段</summary>
              <div className="scroll4">
                {preview &&
                  sources.map((x, i) => (
                    <div key={i}>
                      <button className="btn sm" onClick={() => L(sources.filter((_, j) => i !== j))}>
                        移除
                      </button>{' '}
                      {x.label}
                      <p>{x.text}</p>
                    </div>
                  ))}
              </div>
            </details>
            <div className="z-row">
              <input
                className="input"
                placeholder="学科"
                value={cfg.subject}
                onChange={(e) => change({ subject: e.target.value })}
              />
              <label>
                时长{' '}
                <input
                  type="number"
                  min={5}
                  style={{ width: 70 }}
                  value={cfg.minutes}
                  onChange={(e) => change({ minutes: +e.target.value })}
                />{' '}
                分钟
              </label>
            </div>
            {!importing && (
              <>
                <div className="z-row">
                  <select
                    className="input"
                    value={cfg.style}
                    onChange={(e) => change({ style: e.target.value })}
                  >
                    {['期末考试', '考研', '竞赛', '随堂测验'].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                  {(['count', 'easy', 'hard'] as const).map((k, i) => (
                    <label key={k}>
                      {['题量', '基础 %', '拔高 %'][i]}{' '}
                      <input
                        style={{ width: 63 }}
                        type="number"
                        min={i ? 0 : 1}
                        max={i ? 100 : 50}
                        value={cfg[k]}
                        onChange={(e) => change({ [k]: +e.target.value })}
                      />
                    </label>
                  ))}
                  中等 {100 - cfg.easy - cfg.hard}%
                </div>
                <input
                  className="input"
                  placeholder="知识点权重，例如 极限 40%，导数 60%"
                  value={cfg.focus}
                  onChange={(e) => change({ focus: e.target.value })}
                />
                <div className="z-row">
                  <label>
                    <input
                      type="checkbox"
                      checked={cfg.avoid}
                      onChange={(e) => change({ avoid: e.target.checked })}
                    />{' '}
                    避开近期题干
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={cfg.weak}
                      onChange={(e) => change({ weak: e.target.checked })}
                    />{' '}
                    加强错题变式
                  </label>
                </div>
                <div className="z-row">
                  <input
                    className="input"
                    value={cfg.name}
                    onChange={(e) => change({ name: e.target.value })}
                  />
                  <button
                    className="btn"
                    onClick={() => {
                      const a = [cfg, ...templates.filter((x) => x.name !== cfg.name)];
                      U(a);
                      write4('templates', a);
                    }}
                  >
                    保存模板
                  </button>
                  {templates.map((x) => (
                    <button key={x.name} className="btn sm" onClick={() => C(x)}>
                      {x.name}
                    </button>
                  ))}
                </div>
                <details>
                  <summary>查看出题要求和附带的历史题干</summary>
                  <pre>{instructions}</pre>
                </details>
              </>
            )}
            <small>{endpoint()} · 选中材料及勾选的题干会发送到该接口，模型的题量与比例可能有偏差。</small>
          </fieldset>
        )}
      </div>
    </Panel>
  );
}
