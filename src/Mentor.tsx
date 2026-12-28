import { RichText } from './components/RichText';
import AnswerSave from './modules/ai/AnswerSave';
import {useMemo, useState } from 'react';
import { BookOpen, ArrowUpRight, Sparkles, Library, Trash2 } from 'lucide-react';
import { useApp } from './state/store';
import { search4, index4, clear4 } from './lib/library4';
import { job, chat4, endpoint, fail4, read4, write4 } from './lib/jobs4';
import { jump, say } from './study';
import { Follow } from './Studio';
import { learningSignals } from './lib/studySignals';
import { useJobs } from './lib/jobs4';
import type { Hit } from './lib/hybrid';
type Pair = { q: string; a: string; hits: Hit[] };
export default function Mentor({onClose}:{onClose?:()=>void}={}) {
  const d = useApp((s) => s.data),
    [q, Q] = useState(''),
    [hits, H] = useState<Hit[]>([]),
    [dialog, D] = useState<Pair[]>([]),
    [mode, T] = useState(0),
    [busy, B] = useState(false),
    [msg, M] = useState(''),
    [profile, P] = useState(read4('profile', '')),
    [memory, W] = useState<string[]>(read4('memories', [])),
    [use, U] = useState(false),
    [last, L] = useState(read4('indexed', ''));
  const active = useJobs().find((t) => t.status === '进行中');
  const signals=useMemo(()=>learningSignals(d,Date.now()),[d.papers,d.paperAttempts,d.flashcards]);
  const errors=signals.filter(x=>x.actionable).slice(0,12).map(x=>[x.title,x.state,x.detail].join(' · '));
  const summary =
    '已复习 ' + d.reviews.length + ' 次，已交卷 ' + d.paperAttempts.length + ' 次。\n' + errors.join('\n');
  function remember(v: string[]) {
    W(v);
    write4('memories', v);
  }
  function open(h: Hit) {
    onClose?.();
    if (h.card) {
      sessionStorage.setItem('review43', h.card);
      useApp.getState().setView('review');
      window.dispatchEvent(new Event('review43'));
    } else if (h.note || h.book) jump(h);
    else if (h.paper) Follow('p:' + h.paper);
    else useApp.getState().setView('review');
  }
  async function run(fn: () => Promise<void>) {
    B(true);
    M('');
    try {
      await fn();
    } catch (e) {
      M(fail4(e));
    } finally {
      B(false);
    }
  }
  const payload = [
    use ? '学习档案\n' + [profile, summary, ...memory].join('\n').slice(0, 2400) : '',
    ...dialog.slice(-3).map((x) => '学生 ' + x.q.slice(0, 800) + '\n导师 ' + x.a.slice(0, 1000)),
    ...hits.map((h, i) => '[' + (i + 1) + '] ' + h.label + '\n' + h.text),
    '当前发言 ' + q,
  ]
    .filter(Boolean)
    .join('\n\n');
  const answer = () =>
    run(async () => {
      const a = await job('导师对话', async (step) => {
        await step('等待回答');
        return chat4(
          (mode
            ? '采用费曼教学法。学生向你讲解，指出一个具体理解漏洞，每次只追问一个问题，要求反例或推导。如果要求总结，给出理解报告与待巩固概念。'
            : '作为私人导师帮助学生。') +
            '仅据当前提供的资料标注数字引用如 [1]，资料不足要明确说明，通用建议单列。',
          payload,
        );
      });
      D([...dialog, { q, a, hits }].slice(-12));
      Q('');
    });
  return (
    <div className="page desk4">
      <div className="head4">
        <div>
          <small>LIBRARY　/　01</small>
          <h2>导师模式</h2>
        </div>
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const n = await job('增量更新书库', (s) => index4(d, s));
              const v = new Date().toLocaleString();
              L(v);
              write4('indexed', v);
              M(
                '已更新 ' +
                  n.count +
                  ' 本书。' +
                  (n.available
                    ? '已检查 ' + n.visited + ' 段，新增 ' + n.added + ' 段本地向量。'
                    : '本机语义环境不可用，仍可检索关键词。'),
              );
            })
          }
        >
          <Library size={16} />
          更新本地索引
        </button>
      </div>
      <div className="columns4">
        <section className="card pad z-stack">
          <div className="z-row">
            {['资料问答', '费曼练习'].map((x, i) => (
              <button
                className={'btn ' + (i === mode ? 'primary' : 'ghost')}
                key={x}
                onClick={() => T(i)}
                disabled={busy}
              >
                {x}
              </button>
            ))}
            <button
              className="btn ghost"
              disabled={busy}
              onClick={() => {
                D([]);
                H([]);
                Q('');
              }}
            >
              清空对话
            </button>
          </div>
          {dialog.map((v, i) => (
            <article className="exchange4" key={i} data-answer51>
              <RichText text={v.q} />
              <div data-content51><RichText text={v.a} /></div>
              <div className="z-row">
                {v.hits.map((h, j) => (
                  <button key={j} className="btn sm" onClick={() => open(h)}>
                    [{j + 1}] {h.label}
                    <ArrowUpRight size={13} />
                  </button>
                ))}
              </div>
              <div className="z-row">
                <AnswerSave onClose={onClose} source={v.hits.length===1?v.hits[0]:{label:'导师练习',text:v.hits.map(h=>h.label).join('\n')||v.a}} question={v.q} reply={v.a}/>
                <button
                  className="btn sm"
                  onClick={() => remember([...memory, ('问 ' + v.q + ' 答 ' + v.a).slice(0, 350)].slice(-20))}
                >
                  记入档案
                </button>
              </div>
            </article>
          ))}
          <textarea
            className="textarea"
            rows={5}
            value={q}
            onChange={(e) => Q(e.target.value)}
            placeholder={
              mode
                ? '试着用自己的话解释一个概念，例如为什么导数表示瞬时变化率。'
                : '输入关键词或问题，在教材、个人笔记和错题中查找依据。'
            }
          />
          <div className="z-row">
            <button
              className="btn"
              disabled={!q.trim() || busy}
              onClick={() =>
                run(async () => {
                  const a = await job('检索资料', (s) => search4(d, q, s));
                  H(a.hits);
                  M(
                    (a.available ? '本地混合检索' : '语义环境不可用，已用关键词') +
                      ' · 找到 ' +
                      a.hits.length +
                      ' 段，可逐条移除。' +
                      (a.missing ? '部分书页还没有向量，请更新本地索引。' : ''),
                  );
                })
              }
            >
              <BookOpen size={15} />
              先查资料
            </button>
            {mode === 1 && (
              <button className="btn" onClick={() => Q('请总结我目前的理解、具体漏洞和待复习问题。')}>
                准备总结
              </button>
            )}
            <button className="btn primary" disabled={busy || !q.trim()} onClick={answer}>
              <Sparkles size={15} />
              发送给 AI
            </button>
          </div>
          <small>
            本地检索会结合关键词和语义。首次使用或教材变化后请更新索引。仅点击发送后才会将核对过的材料交给{' '}
            {endpoint()}。
          </small>
          <details>
            <summary>查看发送文本 · {payload.length} 字符</summary>
            <pre>{payload}</pre>
          </details>
          <span role="status">{busy ? active?.detail || '等待处理…' : msg}</span>
          {hits.map((h, i) => (
            <article key={i} className="note30">
              <div className="row-between">
                <button className="btn sm" onClick={() => open(h)}>
                  [{i + 1}] {h.label} · {h.via}
                </button>
                <button className="icon-btn" onClick={() => H(hits.filter((_, j) => i !== j))}>
                  <Trash2 size={14} />
                </button>
              </div>
              <details>
                <summary>
                  {h.text.slice(0, 110)}
                  {h.text.length > 110 ? '…' : ''}
                </summary>
                <RichText text={h.text} />
              </details>
            </article>
          ))}
        </section>
        <aside className="card pad z-stack">
          <h3>学习档案</h3>
          <small>错误与次数随学习记录更新。偏好和手动保留的问答仅存本机。</small>
          <textarea
            rows={4}
            className="textarea"
            placeholder="例如，先让我推导，再举一个反例。"
            value={profile}
            onChange={(e) => {
              P(e.target.value);
              write4('profile', e.target.value);
            }}
          />
          <label>
            <input type="checkbox" checked={use} onChange={(e) => U(e.target.checked)} /> 附上档案和近期失分
          </label>
          <details>
            <summary>查看薄弱点与知识点掌握情况</summary>
            <small>根据本地失分、重练、变式和卡片记录整理。样本少时标为待验证。仅在勾选附上档案时发送待巩固摘要。</small>
            {!signals.length&&<p>还没有足够记录。完成一次复习或错题重练后再来看看。</p>}
            {signals.slice(0,30).map(s=><div className="z-tile" key={s.key}>
             <b>{s.state} · {s.title}</b><small>{s.detail}</small>
             <button className="btn sm" onClick={()=>{if(s.source){onClose?.();jump(s.source)}else if(s.card)open({card:s.card,label:s.title,text:'',score:1,via:'关键词'})}}>去练习</button>
            </div>)}
          </details>
          {memory.map((x, i) => (
            <div key={i}>
              <textarea
                className="textarea"
                rows={3}
                value={x}
                onChange={(e) => remember(memory.map((y, j) => (i === j ? e.target.value : y)))}
              />
              <button className="btn sm" onClick={() => remember(memory.filter((_, j) => j !== i))}>
                移除
              </button>
            </div>
          ))}
          <hr />
          <h3>资料索引</h3>
          <small>
            {last ? '最近更新 ' + last : '首次使用请更新书库索引'}
            。本机按关键词与连续汉字匹配。删除的书会在下次更新时清掉索引。
          </small>
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await job('清除索引', () => clear4());
                L('');
                write4('indexed', '');
                H([]);
                say('已清除书籍索引');
              })
            }
          >
            清除本地索引
          </button>
        </aside>
      </div>
    </div>
  );
}
