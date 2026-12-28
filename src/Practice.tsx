import { RichText } from './components/RichText';
import { renderMarkdown } from './lib/markdown';
import { useEffect, useRef, useState } from 'react';
import { ask, jump, makeCard, say, update } from './study';
import { useApp } from './state/store';
import { questionAnswerGiven, isObjectiveQuestion } from './exams';
import type { Data, ExamPaper, PaperQuestion } from './types';
import katex from 'katex';
import {mistakesOf,questionSource} from './lib/studySignals';
import {VerifyVariant} from './modules/learning/VerifyVariant';
export {mistakesOf};
export function Mistakes() {
  const d = useApp((s) => s.data),
    [target,targetSet]=useState<[string,string]>(),
    [status, setStatus] = useState('due'),
    [filter, F] = useState(''),
    [index, I] = useState(0),
    [reason, R] = useState('');
  useEffect(() => {
    function find() {
      const focus=sessionStorage.getItem('zstudy.wrong51');
      if(focus){
        sessionStorage.removeItem('zstudy.wrong51');
        targetSet(JSON.parse(focus));
        setStatus('all');F('');R('');I(0);return;
      }
      const stem = sessionStorage.getItem('wrong43');
      if (stem !== null) {
        sessionStorage.removeItem('wrong43');
        setStatus('all');
        targetSet(undefined);F(stem);
        R('');
        I(0);
      }
    }
    find();
    window.addEventListener('wrong43', find);
    window.addEventListener('zstudy.wrong51',find);
    return () => {window.removeEventListener('wrong43', find);window.removeEventListener('zstudy.wrong51',find)};
  }, []);
  const all = mistakesOf(d).filter(
    ({ p, q, log }) =>
      (!target||q.id===target[1]&&log.some(a=>a.id===target[0]))&&
      (p.title + p.subject + q.stem).toLowerCase().includes(filter.toLowerCase()) &&
      (status === 'all' || !!log[0].retries?.[q.id]?.mastered === (status === 'done')) &&
      (!reason || log[0].reasons?.[q.id] === reason),
  );
  useEffect(() => {
    if (index && index >= all.length) I(Math.max(0, index - 12));
  }, [index, all.length]);
  const options = ['概念不清', '计算失误', '审题错误', '遗忘', '漏答'];
  return (
    <div className="page">
      <section className="card pad z-stack" data-step="mistakes">
        <div className="row-between">
          <h2>错题本 · {all.length} 题</h2>
          {target?<button className="btn sm" onClick={()=>targetSet(undefined)}>清除定位 · 查看全部</button>:<small>按历次交卷记录合并同一道题</small>}
        </div>
        <div className="z-row">
          <select
            aria-label="掌握状态"
            className="input"
            style={{ width: 115 }}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              I(0);
            }}
          >
            <option value="due">待巩固</option>
            <option value="done">已掌握</option>
            <option value="all">全部</option>
          </select>
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder="查题干、试卷或科目"
            value={filter}
            onChange={(e) => {
              F(e.target.value);
              I(0);
            }}
          />
          <select
            className="input"
            style={{ width: 140 }}
            value={reason}
            onChange={(e) => {
              R(e.target.value);
              I(0);
            }}
          >
            <option value="">全部错因</option>
            {options.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        {!all.length && <p>没有匹配的错题。提交试卷后，客观题失分和已自评的主观错题会出现在这里。</p>}
        {all.slice(index, index + 12).map((item) => (
          <Retry key={item.key} focusId={target?.[0]} p={item.p} q={item.q} log={item.log} options={options} />
        ))}
        <div className="z-row">
          <button className="btn" disabled={!index} onClick={() => I(index - 12)}>
            上一页
          </button>
          {index / 12 + 1} / {Math.max(1, Math.ceil(all.length / 12))}
          <button className="btn" disabled={index + 12 >= all.length} onClick={() => I(index + 12)}>
            下一页
          </button>
        </div>
      </section>
    </div>
  );
}
function Retry({
  p,
  q,
  log,
  focusId,
  options,
}: {
  p: ExamPaper;
  q: PaperQuestion;
  log: Data['paperAttempts'];
  focusId?:string;
  options: string[];
}) {
  const [ans, A] = useState(''),
    [shown, S] = useState(false);
  const tries = log
    .map((x) => x.retries?.[q.id])
    .reduce((n, r) => ({ count: n.count + (r?.count || 0), correct: n.correct + (r?.correct || 0) }), {
      count: 0,
      correct: 0,
    });
  function check() {
    if (!shown && ans.trim() && isObjectiveQuestion(q))
      update((d) => {
        const item = d.paperAttempts.find((a) => a.id === log[0].id);
        if (!item) return;
        const r = ((item.retries ??= {})[q.id] ??= { count: 0, correct: 0, last: 0 });
        r.count++;
        item.updatedAt = Date.now();
        if (questionAnswerGiven(q, ans)) {
          r.correct++;
          r.streak = (r.streak || 0) + 1;
        } else r.streak = 0;
        r.mastered = r.streak >= 2;
        const signal=r.mastered?'mastered':r.streak?'correct':'miss'
        queueMicrotask(()=>window.dispatchEvent(new CustomEvent('study:practice51',{detail:signal})))
        if (r.mastered) queueMicrotask(() => say('连续答对两次，已移入「已掌握」'));
        r.last = Date.now();
      });
    S(!shown);
  }
  const latest = log.find(x=>x.id===focusId)||log[0],
    answer = q.answer + '\n' + (q.explanation || '');
  const prompt = [q.stem, ...(q.options || []).map((v, i) => String.fromCharCode(65 + i) + '. ' + v)].join(
    '\n',
  );
  const source=questionSource(p,q,latest);
  return (
    <article className="note30 z-stack">
      <div className="row-between">
        <small>
          {p.title} · 历史失分 {log.length} 次{' '}
          {tries.count > 0 && ' · 重练答对 ' + tries.correct + '/' + tries.count + ' 次'}{' '}
          {latest.snapshot ? '' : ' · 旧记录按当前题面显示'}
        </small>
        <button
          className="btn sm"
          onClick={() =>
            update((d) => {
              const item = d.paperAttempts.find((a) => a.id === latest.id);
              if (!item) return;
              const retry = ((item.retries ??= {})[q.id] ??= { count: 0, correct: 0, last: 0 });
              item.updatedAt = Date.now();
              retry.mastered = !retry.mastered;
              retry.streak = 0;
              retry.last = Date.now();
            })
          }
        >
          {latest.retries?.[q.id]?.mastered ? '恢复练习' : '标为已掌握'}
        </button>
        <select
          style={{ width: 154 }}
          className="input"
          value={latest.reasons?.[q.id] || ''}
          onChange={(e) => {
            const v = e.target.value;
            update((d) => {
              const a = d.paperAttempts.find((t) => t.id === latest.id)!;
              a.reasons = { ...a.reasons, [q.id]: v };
              a.updatedAt = Date.now();
            });
          }}
        >
          <option value="">标记最近错因</option>
          {options.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <RichText text={prompt} />
      <details>
       <summary>知识点与反思 · {source.topic||'未标注'} · {log.reduce((n,t)=>n+(t.reflections?.[q.id]?.length||0),0)} 条</summary>
       <input className="input" placeholder="知识点，例如分部积分" maxLength={55} key={latest.id} defaultValue={source.topic||''} onBlur={e=>{const v=e.currentTarget.value.trim();if((source.topic||'')===v)return;update(d=>{const a=d.paperAttempts.find(t=>t.id===latest.id);if(!a)return;(a.topics??={})[q.id]=v;a.updatedAt=Date.now()})}}/>
       {log.map(t=>t.reflections?.[q.id]?.map((v,i)=><div key={t.id+'-'+i} className="z-tile"><small>{new Date(t.submittedAt).toLocaleString()} · AI 反思</small><RichText text={v}/><button className="btn sm ghost" onClick={()=>update(d=>{const a=d.paperAttempts.find(x=>x.id===t.id);if(a?.reflections?.[q.id]?.[i]===v){a.reflections[q.id].splice(i,1);a.updatedAt=Date.now()}})}>移除此条</button></div>))}
       <button className="btn sm" onClick={()=>ask(source,'找出我的首个错误，给出纠正方法和下次作答前的一条自检提示。')}>AI 分析错因</button>
      </details>
      <VerifyVariant key={latest.id} source={source} attempt={latest} original={q.stem}/>
      <div className="z-row">
        <input
          style={{ flex: 1 }}
          className="input"
          placeholder={q.options ? '输入选项字母，如 AC' : '先独立作答'}
          value={ans}
          onChange={(e) => {
            A(e.target.value);
            S(false);
          }}
        />
        <button className="btn primary" onClick={check}>
          {shown ? '隐藏解析' : ans ? '核对答案' : '查看答案'}
        </button>
        {(source.book || source.note) && (
          <button className="btn" onClick={() => jump({...source,paperId:undefined})}>
            回到资料
          </button>
        )}
      </div>
      {shown && (
        <>
          <b>
            {ans && isObjectiveQuestion(q) ? (questionAnswerGiven(q, ans) ? '答对了 · ' : '再看一步 · ') : ''}
            参考答案　
            <RichText text={q.answer} inline />
          </b>
          <RichText text={q.explanation} />
          <details>
            <summary>历史回答</summary>
            {log.map((a) => (
              <p key={a.id}>
                {new Date(a.submittedAt).toLocaleDateString()}　
                <RichText text={a.answers[q.id] || '未答'} inline />　{a.scores[q.id]}/{q.score}
              </p>
            ))}
          </details>
          <div className="z-row">
            <button
              className="btn"
              onClick={() => {
                let added = false;
                update((d) => {
                  if (!d.flashcards.some((c) => !c.archived && c.prompt === prompt)) {
                    d.flashcards.unshift(makeCard(prompt, answer, source, p.subject));
                    added = true;
                  }
                });
                say(added ? '已加入间隔复习' : '复习库已有这道题');
              }}
            >
              加入间隔复习
            </button>
            <button className="btn" onClick={() => ask(source, '用同一个知识点出一道新题，先不给答案。')}>
              自由追问变式
            </button>
          </div>
        </>
      )}
    </article>
  );
}
export async function printPaper(p: ExamPaper, solutions: boolean) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:-300vw;width:800px;height:1000px';
  document.body.append(frame);
  const d = frame.contentDocument!;
  d.title = p.title;
  const styles = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map(
    (link) =>
      new Promise<void>((resolve) => {
        const copy = d.createElement('link');
        copy.rel = 'stylesheet';
        copy.href = link.href;
        copy.onload = copy.onerror = () => resolve();
        d.head.append(copy);
      }),
  );
  const css = d.createElement('style');
  css.textContent =
    'html,body{display:block!important;height:auto!important;overflow:visible!important;color:#111!important;background:white!important;font:16px/1.8 serif!important}p{margin:.2em 0}.katex-display{overflow:visible!important}div{overflow-wrap:anywhere}';
  d.head.append(css);
  const h = d.createElement('h2');
  h.textContent = p.title;
  d.body.append(h);
  for (const [i, q] of p.questions.entries()) {
    const el = d.createElement('div');
    el.style.cssText = 'break-inside:avoid;margin-bottom:38px';
    el.innerHTML = [
      i + 1 + '. ' + q.stem + ' （' + q.score + ' 分）',
      ...(q.options || []).map((s, j) => String.fromCharCode(65 + j) + '. ' + s),
      solutions ? '参考答案 ' + q.answer + '\n' + (q.explanation || '') : '',
    ]
      .map((line) => renderMarkdown(line, true))
      .join('');
    d.body.append(el);
  }
  await Promise.all(styles);
  void d.body.offsetHeight;
  await d.fonts.ready;
  for (const eq of d.querySelectorAll<HTMLElement>('.katex-display>.katex')) {
    if (eq.scrollWidth > d.body.clientWidth) eq.style.fontSize = d.body.clientWidth / eq.scrollWidth + 'em';
  }
  frame.contentWindow?.print();
  setTimeout(() => frame.remove(), 2000);
}
export function Scratch({
  value,
  change,
  image,
  draw,
}: {
  value: string;
  change: (s: string) => void;
  image: string;
  draw: (s: string) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (image) {
      const img = new Image();
      img.onload = () => ref.current?.getContext('2d')?.drawImage(img, 0, 0);
      img.src = image;
    }
  }, []);
  return (
    <details>
      <summary>草稿纸 · 手写与公式</summary>
      <textarea
        className="input"
        value={value}
        placeholder="记录推导，可用 LaTeX 写公式"
        onChange={(e) => change(e.target.value)}
      />
      <div
        style={{ overflow: 'auto' }}
        dangerouslySetInnerHTML={{
          __html: katex.renderToString(value.slice(0, 2000), {
            throwOnError: false,
            maxExpand: 200,
            maxSize: 10,
          }),
        }}
      />
      <canvas
        ref={ref}
        style={{ background: 'white', touchAction: 'none', width: '100%', border: '1px solid var(--line)' }}
        width="1100"
        height="230"
        onPointerDown={(e) => {
          const c = e.currentTarget;
          c.setPointerCapture(e.pointerId);
          const g = c.getContext('2d')!;
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(
            (e.nativeEvent.offsetX * c.width) / c.clientWidth,
            (e.nativeEvent.offsetY * c.height) / c.clientHeight,
          );
        }}
        onPointerMove={(e) => {
          const c = e.currentTarget;
          if (!c.hasPointerCapture(e.pointerId)) return;
          const g = c.getContext('2d')!;
          g.lineTo(
            (e.nativeEvent.offsetX * c.width) / c.clientWidth,
            (e.nativeEvent.offsetY * c.height) / c.clientHeight,
          );
          g.stroke();
        }}
        onPointerUp={(e) => draw(e.currentTarget.toDataURL())}
      />
      <button
        className="btn sm"
        onClick={() => {
          ref.current!.getContext('2d')!.clearRect(0, 0, 1100, 230);
          draw('');
        }}
      >
        清空手写
      </button>
    </details>
  );
}
