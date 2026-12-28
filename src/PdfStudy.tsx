import { bookNote } from './lib/bookNote';
import { OcrMode } from './OcrMode';
import { useState,useRef,useEffect } from 'react';
import { Search,Layers,Sparkles,ClipboardList } from 'lucide-react';
import { ask,cardDraft,cardPrompt,state,say,update,addNote,emit } from './study';
import type { Book } from './types';
import { Modal } from './components/ui';

export function PdfStudy({
  book,
  page,
  count,
  read,
  current,
  notePage,
  go,
}: {
  book: Book;
  page: number;
  count: number;
  read: (p: number, ocr: boolean) => Promise<string>;
  current: () => Promise<string>;
  notePage:(p:number)=>Promise<string>;
  go: (p: number) => void;
}) {
  const [show, Show] = useState(false),
    [q, Q] = useState(''),
    [busy, B] = useState(''),
    [ocr, O] = useState(false),
    [results, R] = useState<{ page: number; text: string }[]>([]);
  const [precise,setPrecise]=useState(false)
  const [rangeOpen, setRangeOpen] = useState(false),
    [r1, setR1] = useState(''),
    [r2, setR2] = useState(''),
    [rBusy, setRBusy] = useState(''),
    [rErr, setRErr] = useState('');
  const generation = useRef(0),
    cache = useRef(new Map<number, string>());
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  useEffect(()=>{
    const reset=(e:Event)=>{if((e as CustomEvent).detail===book.id){generation.current++;cache.current.clear();B('');R([])}};
    window.addEventListener('zs:pdf-cache-ready',reset);
    return ()=>window.removeEventListener('zs:pdf-cache-ready',reset);
  },[book.id]);
  async function search() {
    const token = ++generation.current,
      term = q.trim().toLowerCase().replace(/\s/g, '');
    R([]);
    let failed = 0,
      empty = 0;
    for (let i = 1; i <= count && token === generation.current; i++) {
      B(i + ' / ' + count);
      try {
        let text = book.ocrTexts?.[i] || cache.current.get(i);
        if (!text) {
          text = await read(i, ocr);
          if (text) cache.current.set(i, text);
          else empty++;
        }
        if (token !== generation.current) return;
        text = text.replace(/\s/g, '');
        const index = text.toLowerCase().indexOf(term);
        if (index >= 0) {
          const part = text.slice(Math.max(index - 26, 0), index + term.length + 48);
          R((r) => [...r, { page: i, text: part }]);
        }
      } catch {
        failed++;
      }
      if (i % 10 === 0) await new Promise((r) => setTimeout(r, 1));
    }
    if (token === generation.current) {
      B('');
      say('检索完成 · ' + empty + ' 页无文字 · ' + failed + ' 页失败');
    }
  }
  const [savingNote,SavingNote]=useState(false)
  async function usePage(kind: string) {
    if(kind==='note'){
      if(savingNote)return
      SavingNote(true)
    }
    const p = page,
      sel = window.getSelection();
    const selected = sel?.anchorNode?.parentElement?.closest('.qj-pdf-textlayer') ? sel.toString() : '';
    try {
      const text = kind==='note'?(selected?bookNote(selected):await notePage(p)):selected || (await current());
      if (!text?.trim()) return say('此页没有识别出文字，请先校对 OCR');
      const label = book.title + ' · 第 ' + p + ' 页';
      const subject = state().data.links.find((l) => l.book === book.id)?.subject;
      const s = { book: book.id, location: String(p), text, label, subject };
      if (kind === 'card') cardDraft(s, '这段内容的核心结论是什么？');
      if (kind === 'note') {
        const id = addNote(label, '> ' + label + '\n\n' + text, subject);
        update((d) => {
            const l = d.links.find((x) => x.note === id);
            if(!l){ d.links.push({id:'source-'+id,book:book.id,location:String(p),subject:subject||'',note:id,updatedAt:Date.now()});return }
            l.book = book.id;
            l.location = String(p);
          });
        say('已保存摘录笔记');
      }
      if (kind === 'ai') ask(s, cardPrompt);
      if (kind === 'exam') emit('study:papergen', { source: s });
    } catch (e) {
      say(String(e));
    }finally{if(kind==='note')SavingNote(false)}
  }
  function openRange() {
    setR1(String(Math.max(1, page)));
    setR2(String(Math.max(1, page)));
    setRErr('');
    setRBusy('');
    setRangeOpen(true);
  }
  const readVersion=useRef(0)
  useEffect(()=>()=>{readVersion.current++},[book.id])
  async function rangeExam() {
    if (rBusy) return;
    const a = Number(r1), b = Number(r2);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1 || a > count || b > count || a > b) {
      setRErr(`请输入 1–${count} 之间的起止页码，开始页不能大于结束页。`);
      return;
    }
    const version=++readVersion.current; setRErr('');
    const cancelled=()=>readVersion.current!==version
    let text='',failed=0,used=0
    setRBusy('准备读取…')
    try {
      const {readPdfExamRange}=await import('./lib/bookExamText')
      const result=await readPdfExamRange(book,a,b,p=>{
        if(!cancelled())setRBusy('第 '+p.page+' / '+b+' 页 · 已复用 '+p.cachedPages+' 页')
      },cancelled,undefined,precise)
      text=result.text
      used=result.pagesWithText
      failed=result.emptyPages
    }catch(e){
      if(!cancelled())setRErr(e instanceof Error?e.message:String(e))
      return
    } finally {
      if(!cancelled())setRBusy('');
    }
    if(cancelled())return
    if(failed && used && !confirm('有 '+failed+' 页未读到文字，继续使用其余页面吗？'))return
    if (!used) {
      setRErr('这些页没有可用文字。请先确认页码，或对该页做 OCR 并校对后再试。');
      return;
    }

    const subject = state().data.links.find((l) => l.book === book.id)?.subject;
    setRangeOpen(false);
    emit('study:papergen', {
      source: {
        book: book.id,
        location: `${a}-${b}`,
        label: `${book.title} · 第 ${a}–${b} 页`,
        text,
        subject,
      },
    });
    if (failed) say(`出卷材料已收集：${used} 页有文字，${failed} 页没有可用文字`);
  }
  return (
    <>
    <div className="z-pdf">
      <div className="z-row">
        <button className="btn sm" onClick={() => Show(!show)}>
          <Search size={13} />
          全文搜索
        </button>
        <button className="btn sm" onMouseDown={(e) => e.preventDefault()} onClick={() => usePage('card')}>
          <Layers size={13} />
          选区 / 本页制卡
        </button>
        <button className="btn sm" onMouseDown={(e) => e.preventDefault()} onClick={() => usePage('ai')}>
          <Sparkles size={13} />
          AI 自测
        </button>
        <button className="btn sm" onMouseDown={(e) => e.preventDefault()} onClick={() => usePage('exam')} title="根据选中的文字或当前页，让 AI 生成一份可作答的试卷">
          <ClipboardList size={13} />
          AI 出卷
        </button>
        <button className="btn sm" onClick={openRange} title="选择连续页码，把多页文字交给 AI 出卷">
          范围出卷
        </button>
        <button className="btn sm" onMouseDown={(e) => e.preventDefault()} disabled={savingNote} onClick={() => usePage('note')}>
          {savingNote?'正在排版…':'存入笔记'}
        </button>
      </div>
      {show && (
        <div className="z-stack">
          <form
            className="z-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) {
                generation.current++;
                B('');
              } else if (q.trim()) void search();
            }}
          >
            <input
              className="input"
              autoFocus
              value={q}
              placeholder="搜索整本 PDF"
              onChange={(e) => Q(e.target.value)}
            />
            <label>
              <input type="checkbox" checked={ocr} onChange={(e) => O(e.target.checked)} /> 扫描页也做 OCR（较慢）
            </label>
            <button className="btn sm" disabled={!busy && (!count || !q.trim())}>
              {busy ? '停止 ' + busy : '搜索'}
            </button>
            {results.length} 页
          </form>
          <div style={{ maxHeight: 170, overflow: 'auto' }}>
            {results.map((h) => (
              <button
                className="z-tile"
                key={h.page}
                onClick={() => {
                  go(h.page);
                  Show(false);
                }}
              >
                第 {h.page} 页　{h.text}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
    <Modal
      open={rangeOpen}
      narrow
      title="按页码范围出卷"
      subtitle="收集连续几页的文字后，进入 AI 出卷窗口；还可以再删改材料。"
      onClose={() => { if (!rBusy) setRangeOpen(false); }}
      footer={
        <>
          <button type="button" className="btn" onClick={() => {readVersion.current++;setRangeOpen(false)}}>取消</button>
          <button type="button" className="btn primary" onClick={() => void rangeExam()} disabled={!!rBusy}>
            {rBusy ? rBusy : '收集并出卷'}
          </button>
        </>
      }
    >
      <div className="z-stack">
        <div className="z-row">
          <label>起始页 <input className="input" type="number" min={1} max={count} value={r1} onChange={(e) => setR1(e.target.value)} style={{ width: 90 }} /></label>
          <label>结束页 <input className="input" type="number" min={1} max={count} value={r2} onChange={(e) => setR2(e.target.value)} style={{ width: 90 }} /></label>
          <span className="muted small">全书共 {count} 页</span><button className="btn sm" disabled={!!rBusy} onClick={()=>{setR1("1");setR2(String(count))}}>选全书</button>
        </div>
        <OcrMode precise={precise} set={setPrecise} disabled={!!rBusy}/>
        {rErr && <div className="notice warn">{rErr}</div>}
      </div>
    </Modal>
    </>
  );
}
