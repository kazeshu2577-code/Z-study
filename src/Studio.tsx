import { Modal } from './components/ui';
import { useState } from 'react';
import { useApp } from './state/store';
import {
ask,
emit,
update,
state,
jump,
say,
days,
sourceNote,
schedule,
reviseGoal,
subjects
} from './study';
import { ymd,DAY_MS } from './lib/logic';
import type { Data,ViewKey } from './types';
import { mistakesOf } from './Practice';
import { isObjectiveQuestion } from './exams';
import { Network,PanelLeft,Pin,Settings2 } from 'lucide-react';
import { usePro } from './Mode';
import { lazy } from 'react';
import { Appearance4 } from './Style4';
export function Follow(r: string) {
  const d = state().data,
    id = r.slice(2);
  if (r === 'review' || r === 'mistakes' || r === 'papers') {
    state().setView(r);
    return true;
  }
  if (r.startsWith('b:') && d.books.some((b) => !b.deletedAt && b.id === id)) {
    jump({ book: id, label: '', text: '' });
    return true;
  }
  if (r.startsWith('n:') && d.notes.some((b) => !b.deletedAt && b.id === id)) {
    jump(sourceNote(id));
    return true;
  }
  if (r.startsWith('p:') && d.papers.some((p) => p.id === id)) {
    sessionStorage.setItem('z3.paper', id);
    state().setView('papers');
    return true;
  }
  say('资料已移除，请编辑任务重新绑定');
  return false;
}
const prefs = (k: string) => localStorage.getItem('z3.' + k) || '';
const save = (k: string, v: string) => localStorage.setItem('z3.' + k, v);
const Graph=lazy(()=>import('./Lab').then(m=>({default:m.Graph})))
export function Rail({
  items,
  view,
  counts,
}: {
  items: readonly any[];
  view: ViewKey;
  counts: Record<string, any>;
}) {
  const pro=usePro()
  const [mini, M] = useState(prefs('mini') === '1'),
    [editing, E] = useState(false),
    [list, L] = useState(prefs('nav').split(',')),
    [hidden, H] = useState(prefs('hidden42').split(',')),
    [pins, P] = useState(prefs('pins').split(','));
  const edit=pro&&editing
  const order = [...new Set([...(pro?list:[]),'home','books','notes','mentor','papers','review','subjects','settings'])].filter((k) =>
    items.some((i) => i.key === k),
  );
  function toggle(k: string, v: string[], set: (v: string[]) => void, id: string) {
    const next = v.includes(id) ? v.filter((a) => a !== id) : [...v, id];
    set(next);
    save(k, next.join(','));
  }
  const sections = [
    ['常用', pro?pins:[]],
    ['', ['home']],
    ['学习', ['books','notes','mentor']],
    ['练习', ['papers','review']],
    ['管理', ['subjects','settings']],
  ] as const;
  return (
    <>
      <div className="railTools" data-mini={mini && !edit}>
        <button
          className="icon-btn"
          title="展开或收起导航"
          onClick={() => {
            save('mini', mini ? '0' : '1');
            M(!mini);
            E(false);
          }}
        >
          <PanelLeft size={17} />
        </button>
        <button className="icon-btn" title="自定义导航" onClick={() => E(!edit)}>
          <Settings2 size={17} />
        </button>
      </div>
      <nav className="nav">
        {edit && <small>组内拖动排序，图钉置顶，勾选显示。</small>}
        {sections.map(([group, ids]) => {
          const groupKeys = order.filter(
            (k) =>
              ids.some((id) => id === k) &&
              (!pro||group === '常用' || !pins.includes(k)) &&
              (!pro||edit || !hidden.includes(k) || view === k),
          );
          return groupKeys.length ? (
            <div key={group}>
              {group&&<div className="nav-label">{group}</div>}
              {groupKeys.map((k) => {
                const n = items.find((i) => i.key === k),
                  Icon = n.icon;
                return (
                  <div
                    key={k}
                    className="navrow"
                    draggable={edit}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', k)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      const from = e.dataTransfer.getData('text/plain');
                      if (!edit || !groupKeys.includes(from)) return;
                      const result = order.filter((id) => id !== from);
                      result.splice(order.indexOf(k), 0, from);
                      L(result);
                      save('nav', result.join(','));
                    }}
                  >
                    {edit && (
                      <input
                        type="checkbox"
                        aria-label={'显示' + n.label}
                        checked={!hidden.includes(k)}
                        disabled={['settings', 'home'].includes(k)}
                        onChange={() => toggle('hidden42', hidden, H, k)}
                      />
                    )}
                    <button
                      data-nav={k}
                      title={n.label}
                      className={'nav-item ' + (view === k ? 'active' : '')}
                      onClick={() => k==='mentor'?emit('study:ask'):state().setView(k as ViewKey)}
                    >
                      <Icon size={17} />
                      <span>{n.label}</span>
                      {!edit && counts[k] ? <span className="nav-extra">{counts[k]}</span> : null}
                    </button>
                    {edit && (
                      <button
                        className="icon-btn"
                        title="固定到常用"
                        onClick={() => toggle('pins', pins, P, k)}
                      >
                        <Pin size={15} fill={pins.includes(k) ? 'currentColor' : 'none'} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null;
        })}
      </nav>
    </>
  );
}
export function Design() {
  const [skin, K] = useState(prefs('skin'));
  return (
    <section className="card pad z-stack" data-step="design">
      <div className="row-between">
        <h2>空间风格</h2>
        <button className="btn sm" onClick={() => emit('qj:open-onboarding')}>
          开始新手任务
        </button>
      </div>
      <div className="z-row">
        {['青岚', '墨夜', '纸笺', '琉璃', '跟随原设置'].map((v, i) => (
          <button
            key={v}
            className="btn"
            aria-pressed={skin === v}
            onClick={() => {
              K(v);
              save('skin', v);
              document.documentElement.dataset.skin = v;
              update((d) => {
                d.settings.theme = i === 1 ? 'dark' : i > 2 ? 'auto' : 'light';
                if (i < 4) d.settings.accent = ['qing', 'dai', 'jin', 'zi'][i];
              });
            }}
          >
            <span style={{ color: ['#348875', '#6078ca', '#b4813e', '#9873d4'][i] }}>●</span>
            {v}
          </button>
        ))}
      </div>
      <label>
        快速前往快捷键　Ctrl + Shift +{' '}
        <select
          defaultValue={prefs('cmd') || 'p'}
          onChange={(e) => {
            save('cmd', e.target.value);
            update(() => {});
          }}
        >
          {['p', 'j', 'u'].map((v) => (
            <option key={v} value={v}>
              {v.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          defaultChecked={prefs('restore') === '1'}
          onChange={(e) => save('restore', e.target.checked ? '1' : '0')}
        />{' '}
        下次启动回到上次的学习模块和阅读位置
      </label>
      <Appearance4 />
      <small>导航栏上方可收起、排序、隐藏入口。原壁纸仍可在外观设置中调整。</small>
    </section>
  );
}
export function Agenda() {
  const d = useApp((s) => s.data),
    [limit, B] = useState(60),
    [open, O] = useState(false);
  const today = ymd(Date.now()),
    late = d.goals.filter((g) => !g.dismissed && !g.done && g.day < today);
  const week = days(7).map((t) => ({
    day: ymd(t),
    free:
      limit -
      d.goals
        .filter((g) => g.day === ymd(t) && !g.done && !g.dismissed)
        .reduce((a, g) => a + (g.minutes || 25), 0),
    lessons: schedule(d, t).length,
  }));
  const score = (s: string) =>
    d.flashcards.filter((c) => s && c.subject === s && !c.archived && c.dueAt <= Date.now()).length +
    (d.exams.some((e) => e.subject === s && e.day >= today && e.day <= week[6].day) ? 100 : 0);
  const moves = late
    .sort((a, b) => score(b.subject) - score(a.subject))
    .map((g) => {
      const slot = week
        .filter(
          (w) =>
            w.free >= (g.minutes || 25) &&
            !d.goals.some(
              (x) => x.day === w.day && x.subject === g.subject && x.title === g.title && !x.dismissed,
            ),
        )
        .sort((a, b) => a.lessons - b.lessons)[0];
      if (slot) slot.free -= g.minutes || 25;
      return { g, day: slot?.day };
    });
  if(!late.length)return null
  return (
    <div className="agenda30">
      <div className="z-row">
        {!!late.length && (
          <button className="btn sm" onClick={() => O(!open)}>
            重排逾期任务 · {late.length}
          </button>
        )}

      </div>
      {open && (
        <div className="card pad z-stack">
          <label>
            每天可自学{' '}
            <input
              type="number"
              style={{ width: 90 }}
              className="input"
              min={1}
              max={1440}
              value={limit}
              onChange={(e) => B(Math.min(1440, Math.max(0, +e.target.value)))}
            />{' '}
            分钟
          </label>
          优先安排临考课程、到期卡多的科目和课少的日期。
          {moves.map(({ g, day }) => (
            <div key={g.id}>
              {g.title}　→　{day || '本周空间不足，暂不变动'}
            </div>
          ))}
          <button
            className="btn primary"
            onClick={() => {
              update((x) =>
                moves.forEach(({ g, day }) => {
                  if (day) reviseGoal(x, g.id, { ...g, day }, today);
                }),
              );
              O(false);
            }}
          >
            确认调整
          </button>
        </div>
      )}
    </div>
  );
}
export function Atlas() {
  const [links,Links]=useState(false)
  const d = useApp((s) => s.data),
    [topic, T] = useState(''),
    [search, F] = useState('');
  const nodes = [
    ...new Set(
      [
        ...subjects(d),
        ...d.flashcards.map((c) => c.subject),
        ...d.papers.map((c) => c.subject),
        ...d.notes.filter((n) => !n.deletedAt).flatMap((n) => n.tags || []),
      ].filter(Boolean),
    ),
  ] as string[];
  const t = topic || nodes[0] || '',
    match = (s: string) => !search || s.toLowerCase().includes(search.toLowerCase());
  const notes = d.notes.filter(
    (n) =>
      !n.deletedAt &&
      match(n.title + n.content) &&
      (n.tags?.includes(t) || d.links.some((l) => l.note === n.id && l.subject === t)),
  );
  const books = d.books.filter(
    (b) => !b.deletedAt && match(b.title) && d.links.some((l) => l.book === b.id && l.subject === t),
  );
  const cards = d.flashcards.filter((c) => !c.archived && match(c.prompt) && c.subject === t);
  const wrong = mistakesOf(d).filter((m) => m.p.subject === t && match(m.q.stem));
  return (
    <div className="page">
      <section className="card pad z-stack">
        <div className="z-row"><h2>知识图谱</h2><button className={'btn sm '+(!links?'primary':'')} onClick={()=>Links(false)}>主题资料</button><button className={'btn sm '+(links?'primary':'')} onClick={()=>Links(true)}>笔记链接</button></div>
        {links?<Graph d={d}/>:<>
        <p>按已关联的课程、笔记标签与科目探索资料。在「课程与计划」添加关联。</p>
        <div className="z-row">
          {nodes.map((s) => (
            <button key={s} className={'btn sm ' + (s === t ? 'primary' : '')} onClick={() => T(s)}>
              {s}
            </button>
          ))}
        </div>
        <input
          className="input"
          placeholder="在当前主题查找知识点"
          value={search}
          onChange={(e) => F(e.target.value)}
        />
        {t && (
          <>
            <div className="hub30">
              <Network size={20} /> {t}
            </div>
            <div className="branches30">
              <section>
                <h3>教材与笔记</h3>
                {books.map((b) => (
                  <button key={b.id} onClick={() => Follow('b:' + b.id)}>
                    {b.title}
                  </button>
                ))}
                {notes.map((n) => (
                  <button key={n.id} onClick={() => Follow('n:' + n.id)}>
                    {n.title}
                  </button>
                ))}
              </section>
              <section>
                <h3>记忆 · {cards.length}</h3>
                {cards.map((c) => (
                  <button
                    key={c.id}
                    onClick={() =>
                      ask(
                        c.source || { label: t, text: c.prompt + '\n' + c.answer },
                        '解释这个知识点，并给出与当前课程的联系。',
                      )
                    }
                  >
                    {c.dueAt <= Date.now() ? '待复习' : '已排期'} · {c.prompt}
                  </button>
                ))}
              </section>
              <section>
                <h3>易错点 · {wrong.length}</h3>
                {wrong.map((m) => (
                  <button key={m.key} onClick={() => state().setView('mistakes')}>
                    {m.q.stem}
                  </button>
                ))}
              </section>
            </div>
            <button
              className="btn"
              onClick={() =>
                ask(
                  {
                    label: t,
                    text: [
                      ...notes.map((n) => n.title + ' ' + n.content.slice(0, 360)),
                      ...cards.map((c) => c.prompt),
                      ...wrong.map((m) => m.q.stem),
                    ].join('\n'),
                  },
                  '梳理知识点关系并建议学习顺序，标注依据。',
                )
              }
            >
              用本主题笔记和错题向 AI 提问
            </button>
          </>
        )}
        </>}
      </section>
    </div>
  );
}
export function Report({ d, from }: { d: Data; from: number }) {
  const runs = d.paperAttempts.filter((a) => a.submittedAt >= from);
  const qs = runs.flatMap(
    (a) =>
      (a.snapshot || d.papers.find((p) => p.id === a.paperId))?.questions
        .filter(isObjectiveQuestion)
        .map((q) => ({ id: a.paperId + q.id, ok: a.scores[q.id] === q.score })) || [],
  );
  const wrong = qs.filter((x) => !x.ok),
    repeat = wrong.length - new Set(wrong.map((q) => q.id)).size;
  const tasks = d.goals.filter((g) => !g.dismissed && g.day >= ymd(from) && g.day <= ymd(Date.now()));
  const times = [0, 0, 0, 0],
    minutes = new Map<string, number>();
  for (const s of d.studySessions)
    if (s.endedAt && s.endedAt >= from) {
      times[Math.floor(new Date(s.startedAt).getHours() / 6)] += s.actualMinutes || 0;
      minutes.set(ymd(s.endedAt), (minutes.get(ymd(s.endedAt)) || 0) + (s.actualMinutes || 0));
    }
  return (
    <div className="note30 z-stack">
      <div className="z-row">
        <b>客观题正确率 {qs.length ? Math.round(100 * (1 - wrong.length / qs.length)) + '%' : '—'}</b> ·
        重复失分 {repeat} 次 · 完成计划 {tasks.filter((g) => g.done).length}/{tasks.length}
      </div>
      <div className="z-row">
        {days(Math.round((Date.now() - from) / DAY_MS + 0.5), from)
          .filter((t) => t <= Date.now())
          .map((t) => (
            <span
              key={t}
              title={ymd(t) + ' · ' + (minutes.get(ymd(t)) || 0) + ' 分钟'}
              style={{
                background: 'var(--accent)',
                width: 14,
                height: 14,
                borderRadius: 4,
                opacity: Math.min(1, 0.1 + (minutes.get(ymd(t)) || 0) / 90),
              }}
            />
          ))}
      </div>
      <small>
        按日专注热力图　·　凌晨 / 上午 / 下午 / 晚间（按开始时间）　{times.map(Math.round).join(' / ')} 分钟
      </small>
      <div className="z-row">
        最近考试{' '}
        {runs
          .slice(0, 12)
          .reverse()
          .map((a) => (
            <b key={a.id} title={a.snapshot?.title}>
              {Math.round((100 * a.totalScore) / Math.max(a.maxScore, 1))}%　
            </b>
          ))}
      </div>
      <button
        className="btn sm"
        onClick={() =>
          ask(
            {
              label: '学习复盘',
              text:
                '计划完成 ' +
                tasks.filter((g) => g.done).length +
                '/' +
                tasks.length +
                '，客观题 ' +
                qs.length +
                '，其中错误 ' +
                wrong.length +
                '，重复失分 ' +
                repeat +
                '。各时段分钟 ' +
                times.join(','),
            },
            '结合这段学习记录生成复盘和下一周的学习建议。',
          )
        }
      >
        生成阶段复盘
      </button>
    </div>
  );
}
export function Commands({ items, close }: { items: readonly any[]; close: () => void }) {
  const [q, Q] = useState('');
  const d = useApp((s) => s.data);
  const choices = [
    ...items.map((n) => ({ label: '前往 · ' + n.label, run: () => n.key==='mentor'?emit('study:ask'):state().setView(n.key) })),
    { label: '新手任务', run: () => emit('qj:open-onboarding') },
    { label: '使用说明', run: () => emit('qj:open-manual') },
    ...d.books
      .filter((b) => !b.deletedAt)
      .map((b) => ({ label: '阅读 · ' + b.title, run: () => Follow('b:' + b.id) })),
    ...d.notes
      .filter((n) => !n.deletedAt)
      .map((n) => ({ label: '笔记 · ' + n.title, run: () => Follow('n:' + n.id) })),
  ];
  const shown = choices.filter((n) => n.label.toLowerCase().includes(q.toLowerCase())).slice(0, 30);
  return (
    <Modal title="快速前往" open narrow onClose={close}>
      <div className="z-stack">
        <input
          className="input"
          autoFocus
          placeholder="搜索命令、书籍、笔记…"
          value={q}
          onChange={(e) => Q(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && shown[0]) {
              close();
              shown[0].run();
            }
          }}
        />
        {shown.map((n, i) => (
          <button
            key={i}
            className="btn"
            onClick={() => {
              close();
              n.run();
            }}
          >
            {n.label}
          </button>
        ))}
      </div>
    </Modal>
  );
}
