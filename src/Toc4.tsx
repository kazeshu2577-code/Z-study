import {pageNumbers} from './lib/pdfQuality';
import { useState } from 'react';
import { ListTree, X } from 'lucide-react';
import { Modal } from './components/ui';
import { update, say } from './study';
import type { Book, Entry4 } from './types';
import { job, useJobs, control, chat4, endpoint, fail4, jsonPart } from './lib/jobs4';
import { pages4, entries4, type Page4 } from './lib/pages4';
import type { OutlineNode } from './modules/books/types';

export function tree4(book: Book, original: OutlineNode[]) {
  if (!book.useToc4 || !book.toc4?.length) return original;
  const tree: OutlineNode[] = [];
  for (const [i, e] of book.toc4.entries()) {
    const item = { id: 'smart' + i, label: e.title, location: e.loc };
    if (e.level === 2 && tree.length) (tree[tree.length - 1].children ??= []).push(item);
    else tree.push(item);
  }
  return tree;
}
export function Toc4({ book, go }: { book: Book; go: (s: string) => void }) {
  const [show, S] = useState(false),
    [rows, R] = useState<Entry4[]>([]),
    [pages, P] = useState<Page4[]>([]),
    [busy, B] = useState(false),
    [msg, M] = useState(''),
    [style, D] = useState('章节 + 小节');
  const locations = new Map(pages.map((x) => [x.loc, x.no])),
    targets = new Map(pages.map((x) => [x.no, x.loc]));
  const [peek, Peek] = useState(false);
  const [suggestions,offer]=useState<Entry4[]>([]);
  const current = useJobs().find(
    (t) => t.name.endsWith(' · ' + book.title) && ['等待', '暂停', '进行中'].includes(t.status),
  );
  const pdf = book.format === 'pdf';
  const format = (loc: string) =>
    pdf ? '第 ' + loc + ' 页' : book.format === 'epub' ? loc : Math.round(Number(loc) * 100) + '%';
  function patch(i: number, val: Partial<Entry4>) {
    R(rows.map((r, j) => (i === j ? { ...r, ...val } : r)));
  }
  function save(data?: Entry4[]) {
    update((d) => {
      const b = d.books.find((b) => b.id === book.id)!;
      if (data)
        b.toc4 = pages.length
          ? [...data].sort((a, b) => (locations.get(a.loc) || 0) - (locations.get(b.loc) || 0))
          : data;
      b.useToc4 = data ? true : !b.useToc4;
    });
    S(false);
    P([]);
    if (data) say('目录已保存，可随时切回原目录');
  }
  async function scan() {
    B(true);
    M('准备本地读取');
    try {
      const a: Page4[] = [];
      const stats=await job('目录分析 · ' + book.title, (step) =>
        pages4(
          book,
          async (s) => {
            await step(s);
            if (s) M(s);
          },
          async (p) => {
            a.push({ ...p, text: p.text.slice(0, 220).replace(/\s+/g, ' ') });
          },
        ),
      );
      if (!a.length) throw Error(stats?.lastError||'没有提取到文字，请检查 OCR 组件或文件。');
      P(a);
      M('提取完成，尚未发送。'+(stats?'已复用 '+stats.cachedPages+' 页，空白 '+(stats.emptyPages-stats.failedPages.length)+' 页。':'')+(stats?.failedPages.length?'第 '+pageNumbers(stats.failedPages)+' 页读取失败。请在智能预处理中重试这些页后重新提取。':'可核对每段的开头。'));
    } catch (e) {
      M(fail4(e));
    } finally {
      B(false);
    }
  }
  async function generate() {
    B(true);
    try {
      const draft: Entry4[] = [];
      await job('AI 目录 · ' + book.title, async (step) => {
        for (let i = 0; i < pages.length; i += 48) {
          const group = pages.slice(i, i + 48),
            info = '正在整理目录 ' + (i / 48 + 1) + ' / ' + Math.ceil(pages.length / 48);
          M(info);
          await step(info);
          const output = await chat4(
            '根据有序片段开头重建教材目录，保留原章节号与原语言。只给章节起点，略过重复页眉、页脚、连续正文。无明显标题时按主题命名。仅返回 JSON 数组，每项 {"n":片段编号,"title":"标题","level":1}。需要的层次为' +
              style +
              '，小节用 level 2。无起点可返回空数组。',
            group.map((p) => p.no + ' ' + p.text).join('\n'),
          );
          await step();
          draft.push(...entries4(jsonPart(output), group));
        }
      });
      if (!draft.length) throw Error('没有有效章节，原目录已保留。可手工添加。');
      R(draft);
      M('生成 ' + draft.length + ' 项，请核对起点和层级后保存。');
    } catch (e) {
      M(fail4(e));
    } finally {
      B(false);
    }
  }
  const close = () => {
    if (!busy) {
      S(false);
      P([]);
    }
  };
  return (
    <div className="toc4">
      <button
        className="btn sm"
        onClick={() => {
          S(true);
          offer([])
          if(pdf)void import('./lib/library4').then(m=>m.preparedInfo(book)).then(v=>offer(v?.headings||[])).catch(()=>{})
          R(book.toc4 || []);
          M('');
        }}
      >
        <ListTree size={14} />
        AI 创建目录
      </button>
      {book.toc4?.length ? (
        <button className="btn sm ghost" onClick={() => save()}>
          {book.useToc4 ? '切回原目录' : '使用自建目录'}
        </button>
      ) : null}
      {show && (
        <Modal
          wide
          open
          closeOnBackdrop={false}
          onClose={close}
          title="智能目录"
          subtitle={book.title}
          footer={
            <>
              <button className="btn" disabled={busy} onClick={close}>
                取消
              </button>
              <button
                className="btn primary"
                disabled={busy || !rows.length || rows.some((x) => !x.title.trim() || !x.loc)}
                onClick={() => save(rows)}
              >
                保存为自建目录
              </button>
            </>
          }
        >
          <div className="z-stack">
            <p>
              先在本机提取每页或文本片段的前 220 字。扫描页使用快速识别，与出卷共用缓存。中途取消后再次提取会复用已识别页。原书与内置目录始终保留。
              {!pdf && book.format !== 'epub' ? '文本书按阅读比例定位，可能有偏差。' : ''}
            </p>
            <div className="z-row">
              {suggestions.length>0&&<button className="btn" disabled={busy} onClick={()=>{
                const merged=[...rows]
                for(const h of suggestions)if(!merged.some(x=>x.loc===h.loc||x.title===h.title))merged.push(h)
                R(merged.sort((a,b)=>Number(a.loc)-Number(b.loc)))
                M('已合入本机候选标题。请核对层级和页码后保存。')
              }}>合入预处理标题 · {suggestions.length}</button>}
              <button className="btn" disabled={busy} onClick={scan}>
                本地分析全书
              </button>
              <select
                className="input"
                style={{ width: 154 }}
                value={style}
                onChange={(e) => D(e.target.value)}
              >
                <option>章节 + 小节</option>
                <option>只保留主章节</option>
              </select>
              {pages.length > 0 && (
                <button className="btn primary" onClick={generate} disabled={busy}>
                  发送至 AI · {Math.ceil(pages.length / 48)} 次
                </button>
              )}
            </div>
            {busy && current && (
              <div className="z-row">
                {current.status !== '等待' && (
                  <button className="btn sm" onClick={() => control(current)}>
                    {current.status === '暂停' ? '继续' : '暂停'}
                  </button>
                )}
                <button className="btn sm" onClick={() => control(current, true)}>
                  停止处理
                </button>
              </div>
            )}
            <small>{endpoint()}</small>
            <div role="status">{msg}</div>
            {pages.length > 0 && (
              <details onToggle={(e) => Peek(e.currentTarget.open)}>
                <summary>查看将发送的 {pages.length} 段文字</summary>
                <div className="scroll4">
                  {peek &&
                    pages.map((p) => (
                      <p key={p.no}>
                        {p.no}　{p.text}
                      </p>
                    ))}
                </div>
              </details>
            )}
            {rows.length > 0 && (
              <small>点击「章 / 节」切换层级。数字表示起始页或片段编号，按位置排序保存。</small>
            )}
            <div className="scroll4">
              {rows.map((r, i) => (
                <div className="tocRow4" key={i}>
                  <button className="btn sm" onClick={() => patch(i, { level: r.level === 2 ? 1 : 2 })}>
                    {r.level === 1 ? '章' : '节'}
                  </button>
                  <input
                    aria-label="标题"
                    className="input"
                    value={r.title}
                    onChange={(e) => patch(i, { title: e.target.value })}
                  />
                  {pages.length ? (
                    <input
                      className="input"
                      type="number"
                      min={1}
                      title={pdf ? '页码' : '片段编号'}
                      aria-label="起始位置"
                      key={r.loc + '-' + i}
                      defaultValue={locations.get(r.loc)}
                      onBlur={(e) => {
                        const loc = targets.get(+e.target.value);
                        if (loc) patch(i, { loc });
                        else {
                          e.target.value = String(locations.get(r.loc) || '');
                          M('请输入预览中有文字的页码或片段编号');
                        }
                      }}
                    />
                  ) : (
                    <small>{format(r.loc)}</small>
                  )}
                  <button
                    className="btn sm"
                    disabled={busy}
                    onClick={() => {
                      go(r.loc);
                      M('已定位到 ' + format(r.loc));
                    }}
                  >
                    定位
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="移除"
                    onClick={() => R(rows.filter((_, j) => j !== i))}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
            {pages.length > 0 && (
              <button className="btn" onClick={() => R([...rows, { title: '', loc: pages[0].loc, level: 1 }])}>
                添加章节
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
