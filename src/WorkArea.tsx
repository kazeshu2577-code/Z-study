import { RichText } from './components/RichText';
import { useRef } from 'react';
import { flushPendingSave } from './state/store';
import { renderMarkdown } from './lib/markdown';
import { followRef } from './modules/notes/NoteCommands';
import { useMemo,useState,useEffect,useLayoutEffect,lazy,Suspense,type ReactNode } from 'react';
import { Modal } from './components/ui';
import { control } from './lib/jobs4';
import {
Columns2,
PanelTop,
PictureInPicture2,X,
FileText,
BookOpen,
ClipboardList,
Activity
} from 'lucide-react';
import { useApp } from './state/store';
import { Follow } from './Studio';
import { api } from './lib/api';
import { say,update,emit,addNote } from './study';
import { read4,write4,useJobs } from './lib/jobs4';
import { usePro } from './Mode';
function SideNote({ note }: { note: import('./types').Note }) {
  const [draft, setDraft] = useState(note.content),
    [reading, setReading] = useState(false);
  const pending = useRef<string | undefined>(undefined),
    timer = useRef<number | undefined>(undefined);
  function commit() {
    clearTimeout(timer.current);
    const text = pending.current;
    if (text === undefined) return;
    pending.current = undefined;
    update((data) => {
      const item = data.notes.find((v) => v.id === note.id && !v.deletedAt);
      if (item && text !== item.content) {
        item.content = text;
        item.updatedAt = Date.now();
      }
    });
  }
  useEffect(() => {
    if (pending.current === undefined) setDraft(note.content);
  }, [note.content]);
  useLayoutEffect(() => {
    function save() {
      commit();
      flushPendingSave();
    }
    window.addEventListener('beforeunload', save);
    return () => {
      window.removeEventListener('beforeunload', save);
      commit();
    };
  }, [note.id]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', alignItems: 'stretch' }}>
      <button style={{ alignSelf: 'flex-end' }} className="btn sm" onClick={() => setReading(!reading)}>
        {reading ? '编辑' : '预览'}
      </button>
      {reading ? (
        <div
          className="md-body qj-md pad"
          onClick={followRef}
          dangerouslySetInnerHTML={{ __html: renderMarkdown(draft) }}
        />
      ) : (
        <textarea
          className="textarea"
          style={{ flex: 1, minHeight: 0 }}
          placeholder="边读边记，自动保存到笔记"
          value={draft}
          onBlur={commit}
          onChange={(e) => {
            setDraft(e.target.value);
            pending.current = e.target.value;
            clearTimeout(timer.current);
            timer.current = window.setTimeout(commit, 300);
          }}
        />
      )}
    </div>
  );
}
const Reader = lazy(() => import('./modules/books/ReaderView').then((m) => ({ default: m.ReaderView })));
export function Tools4() {
  const pro = usePro();
  const [show, S] = useState(false);
  const jobs = useJobs(),
    num = jobs.filter((x) => ['等待', '进行中', '暂停'].includes(x.status)).length;
  useEffect(
    () =>
      api().onFloat4((text) => {
        addNote('随手记 · ' + new Date().toLocaleDateString(), text);
        say('已保存悬浮笔记');
      }),
    [],
  );
  return (
    <div className="tools4">
      <button className="icon-btn" data-desk="split" title="分屏工作区" onClick={() => emit('split4')}>
        <Columns2 size={16} />
      </button>
      <button className="icon-btn" data-desk="float" title="置顶小窗 · 计时与笔记" onClick={() => api().float4()}>
        <PictureInPicture2 size={16} />
      </button>
      <button className="icon-btn" title="任务与隐私" onClick={() => S(true)}>
        <Activity size={16} />
        {num || ''}
      </button>
      {show && (
        <Modal open title="任务队列" onClose={() => S(false)}>
          <div className="z-stack">
            {jobs.length
              ? jobs.map((j) => (
                  <div key={j.id} className="z-row">
                    {j.name} · {j.status}　{j.detail}{' '}
                    {['暂停', '进行中'].includes(j.status) && (
                      <button className="btn" onClick={() => control(j)}>
                        {j.status === '暂停' ? '继续' : '暂停'}
                      </button>
                    )}
                    {['等待', '暂停', '进行中'].includes(j.status) && (
                      <button className="btn" onClick={() => control(j, true)}>
                        取消
                      </button>
                    )}
                  </div>
                ))
              : '暂无任务'}
            <button
              className="btn sm"
              onClick={() => {
                S(false);
                useApp.getState().setView(pro ? 'system' : 'settings');
              }}
            >
              {pro ? '查看资源和隐私' : '打开设置'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
export function WorkArea({ children, guide }: { children: ReactNode; guide: boolean }) {
  const d = useApp((s) => s.data),
    view = useApp((s) => s.view),
    note = useApp((s) => s.selectedNoteId);
  const restore = localStorage.getItem('z3.restore') === '1';
  const [id, I] = useState(''),
    [tabs, T] = useState<string[]>(restore ? read4('tabs', []) : []),
    [open, O] = useState<boolean>(restore && read4('split', false)),
    [side, S] = useState(read4('side', '')),
    [vertical, V] = useState(read4('vertical', false)),
    [size, Z] = useState(read4('ratio', 43)),
    [theme, A] = useState<'light' | 'sepia' | 'dark'>('sepia');
  useLayoutEffect(() => {
    const handler = (e: Event) => I((e as CustomEvent).detail);
    const split = () => O((x) => !x);
    window.addEventListener('item4', handler);
    window.addEventListener('split4', split);
    return () => {
      window.removeEventListener('item4', handler);
      window.removeEventListener('split4', split);
    };
  }, []);
  const cur =
    view === 'notes' && note
      ? 'n:' + note
      : (view === 'books' && id.startsWith('b:')) || (view === 'papers' && id.startsWith('p:'))
        ? id
        : '';
  const names = useMemo(
    () =>
      new Map([
        ...d.notes.filter((n) => !n.deletedAt).map((n) => ['n:' + n.id, n.title || '无标题']),
        ...d.books.filter((n) => !n.deletedAt).map((n) => ['b:' + n.id, n.title]),
        ...d.papers.map((p) => ['p:' + p.id, p.title]),
      ] as [string, string][]),
    [d.notes, d.books, d.papers],
  );
  useEffect(() => {
    if (!guide && cur) T((a) => (a.includes(cur) ? a : [...a.slice(-11), cur]));
  }, [cur, guide]);
  useEffect(() => {
    if (!guide) {
      if(localStorage.getItem('z3.restore')==='1') {
        write4('tabs', tabs);
        write4('split', open);
        write4('side', side);
      }
      write4('vertical', vertical);
      write4('ratio', size);
    }
  }, [tabs, open, side, vertical, size, guide]);
  useEffect(() => {
    document
      .querySelector<HTMLElement>('.tabs4 [data-on=true]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [cur, tabs]);
  const active = tabs.filter((x) => names.has(x)),
    show = open && !guide;
  const b = d.books.find((b) => 'b:' + b.id === side && !b.deletedAt),
    n = d.notes.find((n) => 'n:' + n.id === side && !n.deletedAt),
    p = d.papers.find((p) => 'p:' + p.id === side);
  function follow(k: string) {
    if (view === 'papers' && k.startsWith('p:')) emit('paper4', k.slice(2));
    else Follow(k);
  }
  function close(k: string) {
    T(tabs.filter((x) => x !== k));
    if (cur === k) {
      const next = active.filter((x) => x !== k).pop();
      if (next) follow(next);
      else useApp.getState().setView('home');
    }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!guide && e.ctrlKey && e.key === 'Tab' && active.length) {
        e.preventDefault();
        follow(active[(active.indexOf(cur) + (e.shiftKey ? -1 : 1) + active.length) % active.length]);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <>
      {active.length > 0 && !guide && (
        <div className="tabs4">
          {active.map((k) => {
            const Icon = k.startsWith('n:') ? FileText : k.startsWith('p:') ? ClipboardList : BookOpen;
            return (
              <span
                key={k}
                data-on={k === cur}
                onAuxClick={(e) => {
                  if (e.button === 1) close(k);
                }}
              >
                <button title={names.get(k)} onClick={() => follow(k)}>
                  <Icon size={14} />
                  <span>{names.get(k)}</span>
                </button>
                <button title="关闭标签" onClick={() => close(k)}>
                  <X size={13} />
                </button>
              </span>
            );
          })}
        </div>
      )}
      <div className="work4" data-vertical={vertical} data-split={show}>
        {children}
        {show && (
          <>
            <div
              role="separator"
              aria-label="拖动调整分屏"
              aria-orientation={vertical ? 'horizontal' : 'vertical'}
              className="divider4"
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  const r = e.currentTarget.parentElement!.getBoundingClientRect();
                  Z(
                    Math.min(
                      68,
                      Math.max(
                        26,
                        100 *
                          (vertical ? (r.bottom - e.clientY) / r.height : (r.right - e.clientX) / r.width),
                      ),
                    ),
                  );
                }
              }}
            />
            <aside className="split4" style={{ flexBasis: size + '%' }}>
              <div className="z-row">
                <select className="input" value={side} onChange={(e) => S(e.target.value)}>
                  <option value="">选择另一份资料</option>
                  {Array.from(names).map(([k, t]) => (
                    <option key={k} value={k}>
                      {k[0] === 'n' ? '笔记' : k[0] === 'p' ? '试卷' : '书'}　{t}
                    </option>
                  ))}
                </select>
                <button
                  title="新建分屏笔记"
                  className="btn sm"
                  onClick={() => S('n:' + addNote('随读 · ' + new Date().toLocaleDateString(), ''))}
                >
                  ＋
                </button>
                <button title="切换上下或左右" className="icon-btn" onClick={() => V(!vertical)}>
                  {vertical ? <Columns2 size={15} /> : <PanelTop size={15} />}
                </button>
                <button title="关闭分屏" className="icon-btn" onClick={() => O(false)}>
                  <X size={15} />
                </button>
              </div>
              <div className="pane4">
                {cur === side && side ? (
                  <p>这份资料已在主窗口打开，请选择其他资料。</p>
                ) : n ? (
                  <SideNote key={n.id} note={n} />
                ) : p ? (
                  <div className="pad">
                    {p.questions.map((q, i) => (
                      <article key={q.id}>
                        <b>
                          {i + 1}. <RichText text={q.stem} inline />
                        </b>
                        {q.options?.map((opt, i) => (
                          <RichText key={i} text={String.fromCharCode(65 + i) + '. ' + opt} />
                        ))}
                        <details>
                          <summary>查看解析</summary>
                          <RichText text={q.answer} />
                          <RichText text={q.explanation} />
                        </details>
                      </article>
                    ))}
                  </div>
                ) : b ? (
                  <Suspense fallback="载入中">
                    <Reader
                      key={b.id}
                      book={b}
                      readerTheme={theme}
                      onCycleTheme={() =>
                        A(theme === 'sepia' ? 'dark' : theme === 'dark' ? 'light' : 'sepia')
                      }
                      onClose={() => S('')}
                      onEditMeta={() => follow(side)}
                    />
                  </Suspense>
                ) : (
                  <div className="empty4">
                    <BookOpen size={29} />
                    <b>并排阅读，边学边记</b>选择电子书、笔记或试卷，拖动分隔线调整大小。
                  </div>
                )}
              </div>
            </aside>
          </>
        )}
      </div>
    </>
  );
}
