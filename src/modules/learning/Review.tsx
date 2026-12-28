import Knowledge51 from './Knowledge51';
import { limitQueue } from '../../lib/review43';
import { MemoryPanel, preview, recall, applyMemory } from '../../Memory';
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../state/store';
import { assetUrlById } from '../../lib/api';
import { ConfirmDialog } from '../../components/ui';
import { useNow } from '../../lib/hooks';
import { uid, fmtDateTime, startOfDay } from '../../lib/logic';
import type { Flashcard } from '../../types';
import {
  say,
  state,
  update,
  subjects,
  emit,
  ask,
  jump,
  deleteArchived,
  sourceNote,
  cardDraft,
  interval,
  rate,
  cardPrompt,
} from '../../study';
import { Md, due } from './Shared';
export function Review() {
  const [insights,showInsights]=useState(false);
  const [, refreshMemory] = useState(0);
  useEffect(() => {
    const refresh = () => refreshMemory((x) => x + 1);
    window.addEventListener('memory30', refresh);
    return () => window.removeEventListener('memory30', refresh);
  }, []);
  const [lastGrade, setLastGrade] = useState<{
    card: Flashcard;
    review: string;
    response: string;
    stamp: number;
  }>();
  const [limits, setLimits] = useState(() =>
    ['new', 'review'].map((k) => Math.max(0, Number(localStorage.getItem('zstudy.daily.' + k)) || 0)),
  );
  const [purge, confirmPurge] = useState<Flashcard[]>([]);
  const d = useApp((s) => s.data),
    now = useNow(2000),
    [tab, B] = useState('到期'),
    [subject, S] = useState(''),
    [q, Q] = useState(''),
    [open, O] = useState(''),
    [chosen, C] = useState(''),
    [answer, A] = useState(''),
    [n, N] = useState(0);
  const all = d.flashcards.filter(
    (c) =>
      (!subject || subject === c.subject) && (c.prompt + c.answer).toLowerCase().includes(q.toLowerCase()),
  );
  const live = all.filter((c) => !c.archived),
    unlimited = due(live, now),
    queue = limitQueue(unlimited, d.reviews, startOfDay(now), limits);
  useEffect(() => {
    function select() {
      const id = sessionStorage.getItem('review43');
      if (id) {
        sessionStorage.removeItem('review43');
        Q('');
        S('');
        B('全部');
        C(id);
        O('');
        A('');
      }
    }
    select();
    window.addEventListener('review43', select);
    return () => window.removeEventListener('review43', select);
  }, []);
  const list =
    tab === '已归档'
      ? all.filter((c) => c.archived)
      : tab === '易忘卡片'
        ? live.filter((c) => c.lapses)
        : live;
  const card = chosen ? live.find((c) => c.id === chosen) : tab === '到期' ? queue[0] : undefined;
  const revealed = !!card && open === card.id;
  const recent = d.notes
    .filter((n) => !n.deletedAt && n.content.trim())
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const source = card?.source || (card?.sourceNoteId ? sourceNote(card.sourceNoteId) : undefined);
  function undoRating() {
    if (!lastGrade) return;
    const { card, review, response, stamp } = lastGrade;
    const current = state().data;
    const target = current.flashcards.find((c) => c.id === card.id);
    if (!target || target.updatedAt !== stamp || target.archived || current.reviews.at(-1)?.id !== review) {
      setLastGrade(undefined);
      say('卡片或评分已变更，无法撤销');
      return;
    }
    update((data) => {
      data.reviews.pop();
      data.flashcards[data.flashcards.findIndex((c) => c.id === card.id)] = card;
    });
    setLastGrade(undefined);
    S('');
    Q('');
    B('到期');
    C(card.id);
    O(card.id);
    A(response);
    N(Math.max(0, n - 1));
  }
  function grade(g: number) {
    if (!card || !revealed) return;
    const review = uid('r');
    update((x) => {
      const c = x.flashcards.find((v) => v.id === card.id)!;
      if (!applyMemory(c, g, x.reviews)) rate(c, g, Date.now());
      x.reviews.push({ id: review, card: c.id, at: c.updatedAt, grade: g });
    });
    setLastGrade({ card, review, response: answer, stamp: state().data.reviews.at(-1)!.at });
    O('');
    C('');
    A('');
    N(n + 1);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        lastGrade &&
        e.ctrlKey &&
        e.key.toLowerCase() === 'z' &&
        !e.shiftKey &&
        !e.repeat &&
        !document.querySelector('.modal-backdrop') &&
        !(e.target as Element)?.closest?.('input,textarea,select,[contenteditable=true]')
      ) {
        e.preventDefault();
        undoRating();
        return;
      }
      if (
        !card ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector('.modal-backdrop') ||
        (e.target as Element)?.closest?.('input,textarea,select,button')
      )
        return;
      if (e.code === 'Space' && !revealed) {
        e.preventDefault();
        O(card.id);
      }
      if (/^[1-4]$/.test(e.key)) grade(+e.key - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <div className="page">
      <section className="card pad z-stack">
        <div className="row-between">
          <h2 data-step="review">知识卡片</h2>
          {insights&&<Knowledge51 onClose={()=>showInsights(false)}/>}
          <div className="z-row">
            <button className="btn" onClick={()=>showInsights(true)}>掌握情况</button>
            <button
              className="btn"
              onClick={() =>
                recent
                  ? cardDraft(sourceNote(recent.id), '回忆「' + (recent.title || '最近笔记') + '」的要点')
                  : say('请先写一篇有内容的笔记')
              }
            >
              从最近笔记制卡
            </button>
            <button
              className="btn"
              onClick={() =>
                recent
                  ? ask(sourceNote(recent.id), cardPrompt)
                  : ask({ label: '自选主题', text: '' }, '请先填写主题。' + cardPrompt)
              }
            >
              AI 自测
            </button>
            <button className="btn primary" onClick={() => emit('study:draft', { prompt: '', answer: '' })}>
              <Plus size={14} />
              新建卡片
            </button>
          </div>
        </div>
        <div className="z-row">
          {purge.length > 0 && (
            <ConfirmDialog
              open
              danger
              title={purge.length === 1 ? '彻底删除卡片？' : '彻底删除这 ' + purge.length + ' 张归档卡片？'}
              message={
                (purge.length === 1 ? '「' + purge[0].prompt.slice(0, 80) + '」' : '已选中的归档卡片') +
                '及对应复习记录将从当前资料库移除，无法撤销。原笔记、书籍和已有备份会保留。'
              }
              confirmText="确认彻底删除"
              onClose={() => confirmPurge([])}
              onConfirm={() => {
                let count = 0;
                update((data) => {
                  count = deleteArchived(
                    data,
                    purge.map((c) => c.id),
                  );
                });
                confirmPurge([]);
                say('已彻底删除 ' + count + ' 张归档卡片');
              }}
            />
          )}
          <MemoryPanel cards={live} />
          {lastGrade && (
            <button className="btn sm" title="Ctrl + Z" onClick={undoRating}>
              撤销评分
            </button>
          )}
          <details>
            <summary>每日上限</summary>
            <div className="z-row">
              {['新卡', '复习'].map((label, i) => (
                <label key={i}>
                  {label}{' '}
                  <input
                    className="input"
                    style={{ width: 72 }}
                    type="number"
                    min={0}
                    max={9999}
                    value={limits[i]}
                    onChange={(e) => {
                      const value = Math.min(9999, Math.max(0, Math.floor(+e.target.value)));
                      setLimits(limits.map((n, j) => (i === j ? value : n)));
                      localStorage.setItem('zstudy.daily.' + (i ? 'review' : 'new'), String(value));
                    }}
                  />
                </label>
              ))}
              <small>0 不限，按不同卡片计数。当天重学不重复计数，可从全部主动加练。</small>
            </div>
          </details>
          {['到期', '全部', '易忘卡片', '已归档'].map((v, i) => (
            <button
              className={'btn ' + (tab === v ? 'primary' : '')}
              key={v}
              onClick={() => {
                B(v);
                C('');
                O('');
                A('');
              }}
            >
              {v}{' '}
              {[queue.length, live.length, live.filter((c) => c.lapses).length, all.length - live.length][i]}
            </button>
          ))}
          <select
            className="input"
            value={subject}
            onChange={(e) => {
              S(e.target.value);
              C('');
              O('');
              A('');
            }}
          >
            <option value="">全部课程</option>
            {subjects(d).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <input
            className="input"
            value={q}
            placeholder="搜索问题或答案"
            onChange={(e) => {
              Q(e.target.value);
              C('');
              O('');
              A('');
            }}
          />
        </div>
      </section>
      {tab === '已归档' && list.length > 0 && (
        <div className="card pad row-between">
          <span>当前显示 {list.length} 张归档卡片</span>
          <button className="btn sm" style={{ color: 'var(--danger)' }} onClick={() => confirmPurge(list)}>
            {subject || q ? '删除筛选结果' : '清空归档'}
          </button>
        </div>
      )}
      {card ? (
        <section className="card pad z-study z-stack" key={card.id}>
          <div className="row-between">
            <span className="badge accent">
              {card.subject || '自主复习'} · 已完成 {n} 次 {recall(card)}
            </span>
            <button className="btn sm" onClick={() => emit('study:draft', { ...card, card })}>
              编辑
            </button>
          </div>
          <Md text={card.prompt} />
          {card.figureId && d.assets[card.figureId] && (
            <img
              style={{ maxHeight: 360, maxWidth: '100%', objectFit: 'contain' }}
              src={assetUrlById(d.assets, card.figureId)}
              alt="题图"
            />
          )}
          {card.clipId && d.assets[card.clipId] && (
            <audio controls preload="none" key={card.id} src={assetUrlById(d.assets, card.clipId)} />
          )}
          {!revealed ? (
            <>
              <textarea
                className="textarea"
                rows={4}
                placeholder="先凭记忆回答（可选）"
                value={answer}
                onChange={(e) => A(e.target.value)}
              />
              <button
                className="btn primary"
                onClick={(e) => {
                  O(card.id);
                  e.currentTarget.blur();
                }}
              >
                显示答案　Space
              </button>
            </>
          ) : (
            <>
              {answer && <div>你的回答　{answer}</div>}
              <div className="z-tile">
                <Md text={card.answer} />
              </div>
              {source && (
                <details>
                  <summary>来源 · {source.label}</summary>
                  <pre>{source.text}</pre>
                  {source.paperId&&<button className="btn sm" onClick={()=>jump(source)}>返回原题</button>}
                  {(source.book || source.note) && (
                    <button className="btn" onClick={() => jump({...source,paperId:undefined})}>
                      返回原文
                    </button>
                  )}
                </details>
              )}
              <div className="z-row">
                <button
                  className="btn sm"
                  onClick={() =>
                    ask(
                      source || { label: '卡片', text: card.answer },
                      '根据题目「' +
                        card.prompt +
                        '」与参考答案「' +
                        card.answer +
                        '」' +
                        (answer
                          ? '给我的回答评分，指出遗漏并出一道变式题。我的回答：' + answer
                          : '出一道变式题并逐步解释。'),
                    )
                  }
                >
                  AI 反馈与变式
                </button>
              </div>
              <div className="z-row">
                {['忘记', '困难', '记住', '轻松'].map((v, i) => (
                  <button
                    key={v}
                    className={'btn grow ' + (i === 2 ? 'primary' : '')}
                    onClick={() => grade(i)}
                  >
                    {i + 1} {v} · {preview(card, i, d.reviews) || (i ? interval(card, i) + ' 天' : '10 分钟')}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="card pad z-stack">
          {tab === '到期' ? (
            <>
              <h3>{n ? '本轮已完成 ' + n + ' 次复习' : '暂无到期卡片'}</h3>
              <p>
                {unlimited.length && !queue.length
                  ? '今日已达到上限，可在「全部」中继续练习，或调整「每日上限」。'
                  : live.length
                    ? '下次复习 · ' + fmtDateTime(Math.min(...live.map((c) => c.dueAt)))
                    : '从笔记选区、电子书摘录或 AI 自测制作第一张卡片。'}
              </p>
            </>
          ) : list.length ? (
            list.map((c) => (
              <div key={c.id} className="z-row z-item">
                <div className="grow">
                  <b>{c.prompt}</b>
                  <small>
                    {c.subject}　复习 {c.reps} 次 · 遗忘 {c.lapses} 次 · {fmtDateTime(c.dueAt)}
                  </small>
                </div>
                {!c.archived && (
                  <button className="btn sm" onClick={() => C(c.id)}>
                    练习
                  </button>
                )}
                <button className="btn sm" onClick={() => emit('study:draft', { ...c, card: c })}>
                  编辑
                </button>
                <button
                  className="btn sm"
                  onClick={() =>
                    update((d) => {
                      const x = d.flashcards.find((a) => a.id === c.id)!;
                      x.archived = !x.archived;
                      x.updatedAt = Date.now();
                    })
                  }
                >
                  {c.archived ? '恢复' : '归档'}
                </button>
                {c.archived && (
                  <button
                    className="btn sm"
                    style={{ color: 'var(--danger)' }}
                    onClick={() => confirmPurge([c])}
                  >
                    <Trash2 size={14} />
                    彻底删除
                  </button>
                )}
              </div>
            ))
          ) : (
            '还没有符合条件的卡片'
          )}
        </section>
      )}
    </div>
  );
}
