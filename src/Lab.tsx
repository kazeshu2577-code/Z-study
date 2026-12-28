import { Report } from './Studio';
import { useState } from 'react';
import { useApp } from './state/store';
import { api } from './lib/api';
import { DAY_MS,fmtDateTime,startOfDay } from './lib/logic';
import { jump,update,say,subjects,sourceNote } from './study';
import { anki,ics,markdown,parseFiles } from './exchange';
import { saveAiConfig } from './lib/aiConfig';
import { Modal } from './components/ui';
import type { Data } from './types';
function download(name: string, content: string | Blob) {
  const el = document.createElement('a');
  el.href = URL.createObjectURL(
    typeof content === 'string' ? new Blob([content], { type: 'text/plain;charset=utf-8' }) : content,
  );
  el.download = name;
  el.click();
  setTimeout(() => URL.revokeObjectURL(el.href), 30000);
}
export function Exchange() {
  const [pending, P] = useState<Awaited<ReturnType<typeof parseFiles>>>();
  return (
    <section className="card pad z-stack">
      <h3>导入与导出</h3>
      <small>
        Obsidian / Notion 使用 Markdown 文件或 ZIP（仅正文）。Anki 使用制表符分隔的文本。ICS
        导入为本地提醒，支持简单每日、每周重复，其他规则仅取首场，命名时区按本地时间处理。
      </small>
      <input
        type="file"
        multiple
        accept=".md,.markdown,.txt,.tsv,.zip,.ics"
        onChange={async (e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          try {
            P(await parseFiles(files));
          } catch (e) {
            say(String(e));
          }
        }}
      />
      {pending && (
        <Modal
          open
          title="确认导入"
          onClose={() => P(undefined)}
          footer={
            <button
              className="btn primary"
              onClick={() => {
                let count = 0;
                update((d) => {
                  for (const n of pending.notes)
                    if (!d.notes.some((v) => v.title === n.title && v.content === n.content)) {
                      d.notes.push(n);
                      count++;
                    }
                  for (const c of pending.flashcards)
                    if (!d.flashcards.some((v) => v.prompt === c.prompt && v.answer === c.answer)) {
                      d.flashcards.push(c);
                      count++;
                    }
                  for (const r of pending.reminders)
                    if (!d.reminders.some((v) => v.title === r.title && v.dueAt === r.dueAt)) {
                      d.reminders.push(r);
                      count++;
                    }
                });
                P(undefined);
                say('已新增 ' + count + ' 条，跳过重复项');
              }}
            >
              确认追加
            </button>
          }
        >
          {pending.notes.length} 篇笔记 · {pending.flashcards.length} 张卡片 · {pending.reminders.length} 条提醒
          <pre>
            {[
              ...pending.notes.map((n) => n.title),
              ...pending.flashcards.map((c) => c.prompt),
              ...pending.reminders.map((r) => fmtDateTime(r.dueAt) + ' ' + r.title),
            ]
              .slice(0, 16)
              .join('\n')}
          </pre>
        </Modal>
      )}
      <Exports />
    </section>
  );
}
function Exports() {
  const d = useApp((s) => s.data);
  return (
    <div className="z-row">
      <button className="btn sm" onClick={() => download('Z-study-Anki.txt', anki(d))}>
        Anki 文本
      </button>
      <button className="btn sm" onClick={async () => download('Z-study-Markdown.zip', await markdown(d))}>
        Markdown ZIP
      </button>
      <button className="btn sm" onClick={() => download('Z-study.ics', ics(d))}>
        课表与提醒 ICS
      </button>
    </div>
  );
}
export function Models() {
  const [loading, L] = useState(false);
  async function activate(name: string, load: boolean) {
    L(true);
    E('处理中…');
    try {
      await api().activateModel(name, load);
      E(name + (load ? ' 已加载，空闲 10 分钟后释放' : ' 已释放'));
    } catch (e) {
      E(String(e));
    } finally {
      L(false);
    }
  }
  const [models, M] = useState<{ name: string; size: number }[]>([]),
    [msg, E] = useState('');
  return (
    <section className="card pad z-stack">
      <h3>本地模型</h3>
      <label>
        <input
          type="checkbox"
          defaultChecked={localStorage.getItem('zs.prewarm') === '1'}
          onChange={(e) => localStorage.setItem('zs.prewarm', e.target.checked ? '1' : '0')}
        />{' '}
        启动后预热克隆模型（默认进入书架后加载，节省显存）
      </label>
      <small>
        识别本机 Ollama 已安装的模型，选用后作为 AI 助手默认模型。OCR 与声音组件可在运行环境中按需安装。
      </small>
      <div className="z-row">
        <button
          className="btn"
          onClick={async () => {
            try {
              const list = await api().models();
              M(list);
              E(list.length ? '' : '未找到本地模型');
            } catch {
              E('未连接到本机 Ollama，请确认服务已启动。');
            }
          }}
        >
          检测 Ollama
        </button>
        <button
          className="btn"
          onClick={() => {
            useApp.getState().setView('settings');
            setTimeout(()=>{const el=document.getElementById('qj-sec-runtime');const group=el?.closest('details');if(group)group.open=true;(group||el)?.scrollIntoView()},120);
          }}
        >
          管理运行环境
        </button>
      </div>
      {msg}
      {models.map((m) => (
        <div key={m.name} className="z-row">
          <button
            className="btn grow"
            onClick={() => {
              saveAiConfig({ profile:'local',model: m.name, baseUrl: 'http://127.0.0.1:11434/v1', apiKey: '' });
              say('已选用 ' + m.name);
            }}
          >
            {m.name} · {(m.size / 1e9).toFixed(2)} GB　选用
          </button>
          <button className="btn sm" disabled={loading} onClick={() => activate(m.name, true)}>
            预热
          </button>
          <button className="btn sm" disabled={loading} onClick={() => activate(m.name, false)}>
            释放
          </button>
        </div>
      ))}
    </section>
  );
}
export function Graph({ d }: { d: Data }) {
  const [tag, T] = useState('');
  const notes = d.notes.filter((n) => !n.deletedAt),
    tags = Array.from(new Set(notes.flatMap((n) => n.tags || [])));
  const [center,setCenter]=useState(''),[page,setPage]=useState(0)
  const focus=notes.find(n=>n.id===center)
  const related=notes.filter(n=>(!tag||n.tags?.includes(tag))&&(!focus||n.id===focus.id||(focus.title&&n.content.includes('[['+focus.title+']]'))||(n.title&&focus.content.includes('[['+n.title+']]'))))
  const others=related.filter(n=>n.id!==focus?.id)
  const last=Math.max(0,Math.ceil(others.length/12)-1),pos=Math.min(last,page)
  const nodes = [...(focus?[focus]:[]),...others.slice(12*pos,12*pos+12)]
    .map((n, i, a) => ({
      n,
      x: 255 + 181 * Math.cos((2 * Math.PI * i) / a.length),
      y: 155 + 124 * Math.sin((2 * Math.PI * i) / a.length),
    }));
  return (
    <section className="card pad z-stack">
      <h3>笔记链接</h3>
      <small>在笔记中写入 [[标题]] 建立链接。选择中心笔记查看直接引用和反向引用，点击节点打开。</small>
      <div className="z-row"><select className="input" style={{flex:1}} value={center} onChange={e=>{setCenter(e.target.value);setPage(0)}}><option value="">全部笔记</option>{notes.map(n=><option key={n.id} value={n.id}>{n.title||'未命名'}</option>)}</select>
      <button className="btn sm" disabled={!pos} onClick={()=>setPage(pos-1)}>上一组</button>{pos+1} / {last+1}
      <button className="btn sm" disabled={pos===last} onClick={()=>setPage(pos+1)}>下一组</button></div>
      <select className="input" value={tag} onChange={(e) => {T(e.target.value);setPage(0)}}>
        <option value="">全部标签</option>
        {tags.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      {nodes.length > 0 && (
        <svg viewBox="0 0 510 315">
          {nodes.map((a) =>
            nodes
              .filter((b) => b !== a && b.n.title && a.n.content.includes('[[' + b.n.title + ']]'))
              .map((b) => (
                <line
                  key={a.n.id + b.n.id}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="var(--accent)"
                  strokeOpacity=".55"
                />
              )),
          )}
          {nodes.map(({ x, y, n }) => (
            <g key={n.id} style={{ cursor: 'pointer' }} onClick={() => jump(sourceNote(n.id))}>
              <title>{n.title}</title>
              <circle cx={x} cy={y} r="7" fill="var(--accent)" />
              <text x={x} y={y + 22} fontSize="12" fill="var(--ink)" textAnchor="middle">
                {n.title.slice(0, 9) || '未命名'}
              </text>
            </g>
          ))}
        </svg>
      )}
    </section>
  );
}
export default function Lab() {
  const d = useApp((s) => s.data),
    [range, R] = useState(7),
    from = startOfDay(Date.now()) - (range - 1) * DAY_MS;
  const reviews = d.reviews.filter((r) => r.at >= from),
    sessions = d.studySessions.filter((s) => s.endedAt && s.endedAt >= from);
  const groups = Array.from(new Set([...subjects(d), '自主复习']));
  return (
    <div className="page">
      <section className="card pad z-stack">
        <div className="row-between">
          <h2>学习报告</h2>
          <select className="input" style={{ width: 130 }} value={range} onChange={(e) => R(+e.target.value)}>
            {[7, 30, 90].map((n) => (
              <option key={n} value={n}>
                最近 {n} 天
              </option>
            ))}
          </select>
        </div>
        <Report d={d} from={from}/><div className="z-row">
          <b>专注 {Math.floor(sessions.reduce((t, s) => t + (s.actualMinutes || 0), 0))} 分钟</b> ·{' '}
          {sessions.length} 次学习 · {reviews.length} 次自测 · 忘记 {reviews.filter((r) => r.grade === 0).length}{' '}
          次
        </div>
        <small>掌握率按所选时间段内自评「记住」或「轻松」的次数占比计算，样本少时仅供参考。</small>
        {groups.map((s) => {
          const cards = d.flashcards.filter((c) => !c.archived && (c.subject || '自主复习') === s);
          const ids = new Set(cards.map((c) => c.id)),
            r = reviews.filter((v) => ids.has(v.card)),
            score = r.length ? Math.round((r.filter((v) => v.grade >= 2).length / r.length) * 100) : 0;
          return cards.length ? (
            <div className="z-row" key={s}>
              <b>{s}</b>
              <progress className="grow" value={score} max={100} />
              {r.length ? score + '%' : '待测'} · {r.length} 次 ·{' '}
              {cards.filter((c) => c.dueAt <= Date.now()).length} 张待复习
            </div>
          ) : null;
        })}
        <details>
          <summary>学习明细</summary>
          {sessions.map((s) => (
            <p key={s.id}>
              {fmtDateTime(s.startedAt)}　{s.title}　{Math.floor((s.actualMinutes || 0) * 60)} 秒
            </p>
          ))}
        </details>
      </section>
    </div>
  );
}
