import { generatePaper } from './modules/papers/generatePaper';

/* Z-study · AI 出卷（v2.4）：从当前笔记 / 电子书页 / 已存摘录生成结构化试卷。
 * 只有用户点「生成试卷」才会请求已配置的 AI 接口；AI 返回先在编辑器里校对，确认后才写入数据。 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  ClipboardList,
  FilePlus2,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { Modal } from './components/ui';
import { useApp } from './state/store';
import { api } from './lib/api';
import { loadAiConfig } from './lib/aiConfig';
import { portions } from './lib/coverage';
import AdvancedExam from './AdvancedExam';
import { OcrMode } from './OcrMode';
import {pageNumbers} from './lib/pdfQuality';
import { countPdfPages, readPdfExamRange, type BookRangeResult } from './lib/bookExamText';
import { readBookText } from './modules/books/io';
import PaperEditor from './PaperEditor';
import { bookMaterialFromData, totalScoreOf } from './exams';
import type { Book, ExamPaper, Source } from './types';

export interface ExamGenRequest {
  source?: Source;
}

import { type GenSource, DIFFICULTIES, STYLES, fromContext } from './modules/papers/ExamPrompt';
export { paperPrompt } from './modules/papers/ExamPrompt';

export default function ExamGenDialog({
  request,
  onClose,
}: {
  request: ExamGenRequest;
  onClose: () => void;
}) {
  const data = useApp((s) => s.data);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);
  const cfg = useMemo(() => loadAiConfig(), []);
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(cfg.baseUrl.trim());
  const [savedKey, setSavedKey] = useState<boolean | null>(null);

  const initial = useMemo(() => fromContext(request.source), [request.source]);
  const [src, setSrc] = useState<GenSource | null>(initial);
  const [material, setMaterial] = useState(initial?.text || '');
  const [label, setLabel] = useState(initial?.label || '');
  const [subject, setSubject] = useState(initial?.subject || '');
  const [choice, setChoice] = useState('');
  const [picking, setPicking] = useState(!initial);
  const [materialSearch, setMaterialSearch] = useState('');
  const [bookPickId, setBookPickId] = useState<string | null>(null);
  const [pageStart, setPageStart] = useState('1');
  const [pageEnd, setPageEnd] = useState('1');
  const [bookTotal, setBookTotal] = useState(0);
  const [precise, setPrecise] = useState(false);
  const [reading, setReading] = useState(false);
  const [readProgress, setReadProgress] = useState('');
  const [bookError, setBookError] = useState('');
  const readSeq = useRef(0);
  const pause=useRef(false);
  const [paused,setPaused]=useState(false);
  const [partial,partialResult]=useState<{key:string;result:BookRangeResult}|null>(null);
  const sourceKey=JSON.stringify([bookPickId,pageStart,pageEnd,precise]);
  const incomplete=partial?.key===sourceKey?partial.result:undefined;

  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState('标准');
  const [styleId, setStyleId] = useState('auto');
  const [minutes, setMinutes] = useState(45);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<ExamPaper | null>(null);
  const [notice, setNotice] = useState('');
  const [deep, Deep] = useState(false),
    stop = useRef(false);
  const batches = useMemo(() => portions(material.trim()).length, [material]);
  const aliveRef = useRef(true);
  useEffect(
    () => () => {
      aliveRef.current = false;
      readSeq.current++;
    },
    [],
  );

  useEffect(() => {
    let valid = true;
    api()
      .keyStatus(cfg.baseUrl, null, cfg.profile)
      .then((v) => {
        if (valid) setSavedKey(v);
      })
      .catch(() => {
        if (valid) setSavedKey(false);
      });
    return () => {
      valid = false;
    };
  }, [cfg.baseUrl]);

  const liveNotes = useMemo(() => data.notes.filter((n) => !n.deletedAt), [data.notes]);
  const liveBooks = useMemo(() => data.books.filter((b) => !b.deletedAt), [data.books]);
  const allNotes = useMemo(() => {
    const joined = liveNotes
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((n) => String(n.content || '').trim())
      .map((n) => `《${n.title || '未命名笔记'}》\n${n.content}`)
      .join('\n\n');
    return joined;
  }, [liveNotes]);
  const bookExcerpts = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of liveBooks) map.set(b.id, bookMaterialFromData(b));
    return map;
  }, [liveBooks]);
  const searchTerm = materialSearch.trim().toLowerCase();
  const visibleNotes = useMemo(
    () =>
      liveNotes
        .filter((n) => String(n.content || '').trim())
        .filter(
          (n) =>
            !searchTerm ||
            String(n.title || '')
              .toLowerCase()
              .includes(searchTerm) ||
            String(n.content || '')
              .toLowerCase()
              .includes(searchTerm),
        )
        .slice()
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [liveNotes, searchTerm],
  );
  const visibleBooks = useMemo(
    () =>
      liveBooks.filter(
        (b) =>
          !searchTerm ||
          `${b.title || ''} ${b.author || ''} ${bookExcerpts.get(b.id) || ''}`
            .toLowerCase()
            .includes(searchTerm),
      ),
    [liveBooks, searchTerm, bookExcerpts],
  );
  const pickedBook = bookPickId ? liveBooks.find((b) => b.id === bookPickId) || null : null;
  const pickedBookExcerpt = pickedBook ? bookExcerpts.get(pickedBook.id) || '' : '';

  function applyChoice(key: string) {
    setChoice(key);
    if (!key) return;
    setError('');
    setNotice('');
    setDraft(null);
    if (key.startsWith('book:')) {
      chooseBook(key.slice(5));
      return;
    }
    // 换到笔记或自拟材料时，取消还没回来的电子书读取
    readSeq.current++;
    setBookPickId(null);
    setBookTotal(0);
    setBookError('');
    setReadProgress('');
    setReading(false);
    if (key === 'all-notes') {
      setSrc({ label: `全部笔记（${liveNotes.length} 篇）`, subject: '', text: allNotes, kind: 'notes' });
      setLabel(`全部笔记（${liveNotes.length} 篇）`);
      setSubject('');
      setMaterial(allNotes);
      setPicking(false);
      return;
    }
    if (key.startsWith('note:')) {
      const n = liveNotes.find((x) => x.id === key.slice(5));
      if (!n) return;
      const subj = data.links.find((l) => l.note === n.id)?.subject || '';
      setSrc({
        label: `笔记《${n.title || '未命名'}》`,
        subject: subj,
        text: n.content || '',
        kind: 'note',
        noteId: n.id,
      });
      setLabel(`笔记《${n.title || '未命名'}》`);
      setSubject(subj);
      setMaterial(n.content || '');
      setPicking(false);
      return;
    }
    if (key === 'manual') {
      setSrc({ label: '自拟材料', subject: '', text: '', kind: 'manual' });
      setLabel('自拟材料');
      setSubject('');
      setMaterial('');
      setPicking(false);
    }
  }

  /** 选中一本电子书：不要求事先有摘录，先显示起止页码，让用户从原书读取。 */
  function chooseBook(id: string) {
    const b = liveBooks.find((x) => x.id === id);
    if (!b) return;
    readSeq.current++;
    setBookPickId(id);
    setSrc(null);
    setPicking(true);
    setBookError('');
    setReadProgress('');
    setReading(false);
    setDraft(null);
    setError('');
    setNotice('');
    const total = Number(b.progress?.totalPages) || 0;
    setBookTotal(total);
    const current = Number(b.progress?.page) || 0;
    const start = current >= 1 ? Math.min(current, total || current) : 1;
    setPageStart(String(start));
    setPageEnd(String(start));
    setSubject(data.links.find((l) => l.book === b.id)?.subject || '');
  }

  function useBookExcerpt(b: Book) {
    const ex = (bookExcerpts.get(b.id) || '').trim();
    if (ex.length < 30) {
      setBookError(
        '这本书目前没有已保存的高亮摘录或 OCR 文字。PDF 可以直接输入起止页码读取原书；其他格式请在阅读器里点「AI 出卷」。',
      );
      return;
    }
    readSeq.current++;
    const subj = data.links.find((l) => l.book === b.id)?.subject || subject || '';
    setBookPickId(b.id);
    setBookError('');
    setReadProgress('');
    setReading(false);
    setSrc({
      label: `《${b.title || '未命名'}》 · 摘录与 OCR`,
      subject: subj,
      text: ex,
      kind: 'book',
      bookId: b.id,
      location: 'excerpt',
    });
    setLabel(`《${b.title || '未命名'}》 · 摘录与 OCR`);
    setSubject(subj);
    setMaterial(ex);
    setPicking(false);
    setDraft(null);
    setError('');
    setNotice(`已使用《${b.title || '未命名'}》保存的摘录 / OCR 文字（${ex.length} 字）。`);
  }

  /** 从软件数据里的原书读取起止页（PDF 缺文字层时自动 OCR）。 */
  async function loadBookRange(usePartial=false) {
    const b = pickedBook;
    if (!b || reading) return;
    const token = ++readSeq.current;
    pause.current=false;setPaused(false);
    setReading(true);
    setBookError('');
    setReadProgress('正在准备读取…');
    setError('');
    setNotice('');
    const subj = data.links.find((l) => l.book === b.id)?.subject || subject || '';
    try {
      if (b.format === 'pdf') {
        const total = bookTotal || Number(b.progress?.totalPages) || 0;
        const a = Number(pageStart);
        const z = Number(pageEnd);
        if (!Number.isInteger(a) || !Number.isInteger(z) || a < 1 || z < 1 || a > z) {
          throw new Error('请输入有效的起始页和结束页（起始页不能大于结束页，且都要是正整数）。');
        }
        if (total && (a > total || z > total)) {
          throw new Error(`页码超出范围：这本电子书共 ${total} 页。`);
        }
        setReadProgress('正在打开 PDF…');
        const res = usePartial&&incomplete ? incomplete : await readPdfExamRange(
          b,
          a,
          z,
          (p) => {
            if (token !== readSeq.current) return;
            setReadProgress(
              (p.stage === 'ocr' ? (precise ? '公式精读' : '快速识别') : '正在读取') +
                ' · 第 ' +
                p.page +
                ' / ' +
                z +
                ' 页 · 已复用 ' +
                p.cachedPages +
                ' 页',
            );
          },
          () => token !== readSeq.current,
          undefined,
          precise,
          undefined,
          {retry:incomplete?.failedPages,checkpoint:async()=>{
             while(pause.current&&token===readSeq.current)await new Promise(r=>setTimeout(r,150));
          }},
        );
        if (token !== readSeq.current) return;
        if(!usePartial&&res.failedPages.length){
          partialResult({key:sourceKey,result:res});setReadProgress('');
          return;
        }
        partialResult(null);
        if (!res.text.trim() || res.text.replace(/\s/g, '').length < 30) {
          throw new Error('所选页没有读到可用文字。请确认页码，或换几页试试（扫描页会自动 OCR）。');
        }
        setBookTotal(res.totalPages);
        const lbl = `《${b.title || '未命名'}》 · 第 ${a}–${z} 页`;
        setLabel(lbl);
        setSubject(subj);
        setSrc({
          label: lbl,
          subject: subj,
          text: res.text,
          kind: 'book',
          bookId: b.id,
          location: `${a}-${z}`,
        });
        setMaterial(res.text);
        setPicking(false);
        setDraft(null);
        const bits = [`${res.pagesWithText} 页有文字`];
        if (res.cachedPages) bits.push('复用 ' + res.cachedPages + ' 页缓存');
        if (res.ocrPages) bits.push(`${res.ocrPages} 页来自 OCR`);
        if (res.mathPages) bits.push(res.mathPages+' 页含公式排版');
        if(res.failedPages.length)bits.push('已跳过 '+res.failedPages.length+' 页');
        if(res.emptyPages>res.failedPages.length)bits.push((res.emptyPages-res.failedPages.length)+' 页无文字');
        setNotice(
          `已读取《${b.title || '未命名'}》第 ${a}–${z} 页：${bits.join('，')}。可以继续修改正文、选题型和题量。`,
        );
        setReadProgress('');
      } else if (b.format === 'txt' || b.format === 'md') {
        setReadProgress('正在读取全文…');
        const raw = await readBookText(b.fileName);
        if (token !== readSeq.current) return;
        const txt = raw;
        if (txt.trim().length < 30) throw new Error('这本电子书没有可用文字。');
        const lbl = `《${b.title || '未命名'}》 · 全文`;
        setLabel(lbl);
        setSubject(subj);
        setSrc({ label: lbl, subject: subj, text: txt, kind: 'book', bookId: b.id, location: 'full' });
        setMaterial(txt);
        setPicking(false);
        setDraft(null);
        setNotice(`已读取《${b.title || '未命名'}》全文（${txt.length} 字）。`);
        setReadProgress('');
      } else {
        const ex = (bookExcerpts.get(b.id) || '').trim();
        if (ex.length >= 30) {
          useBookExcerpt(b);
        } else {
          throw new Error(
            'EPUB 没有固定页码，且这本书还没有已保存的摘录 / OCR 文字。请打开这本书，在阅读器工具栏点「AI 出卷」按当前页出题；或先保存高亮摘录后再从试卷中心选。',
          );
        }
      }
    } catch (e: any) {
      if (token === readSeq.current) {
        setBookError(String(e?.message || e));
        setReadProgress('');
      }
    } finally {
      if (token === readSeq.current) setReading(false);
    }
  }

  async function generate() {
    if (busy || !src) return;
    if (!count) {
      setError('请设置 1–50 题');
      return;
    }
    const clean = material.trim();
    if (clean.length < 30) {
      setError('材料太短了：至少需要 30 字才能出题。请补充材料或换一份笔记 / 电子书。');
      return;
    }
    if (!cfg.apiKey && !local && savedKey === false) {
      setError(
        '还没有配置 AI 接口或 API Key。请先关闭本窗口，打开顶栏 AI 学习助手 → 配置 AI，填入 DeepSeek 等 OpenAI 兼容接口和 Key。',
      );
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    setDraft(null);
    try {
      stop.current = false;
      const check = () => {
        if (stop.current || !aliveRef.current) throw Error('已停止后续请求');
      };
      const paper = await generatePaper(
        { cfg, deep, clean, src, count, difficulty, styleId, minutes, label, subject },
        check,
        setNotice,
      );
      if(request.source&&src===initial){
        const source=request.source
        paper.questions=paper.questions.map(q=>({...q,origin:{...source,text:'',topic:source.topic||q.origin?.topic}}))
      }
      setDraft(paper);
      setNotice(
        `AI 生成了 ${paper.questions.length} 题，合计 ${totalScoreOf(paper)} 分。请先校对题干、选项和答案，再保存。`,
      );
    } catch (e: any) {
      if (!aliveRef.current) return;
      setError(String(e?.message || e));
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  }

  function saveDraft() {
    if (!draft) return;
    if (!draft.title.trim()) {
      setError('请填写试卷标题。');
      return;
    }
    if (!draft.questions.length) {
      setError('试卷至少需要一道题。');
      return;
    }
    const bad = draft.questions.findIndex((q) => !q.stem.trim());
    if (bad >= 0) {
      setError(`第 ${bad + 1} 题缺少题干。`);
      return;
    }
    const now = Date.now();
    const paper: ExamPaper = { ...draft, title: draft.title.trim(), updatedAt: now };
    updateData((d) => {
      d.papers.unshift(paper);
    });
    toast(`已保存试卷《${paper.title.slice(0, 24)}》到「试卷」`, 'success');
    onClose();
    window.setTimeout(() => {
      try {
        useApp.getState().setView('papers');
      } catch {
        /* ignore */
      }
    }, 10);
  }

  function regenerate() {
    setDraft(null);
    void generate();
  }

  const [advanced, Advanced] = useState(false);
  const [working, Working] = useState(false);
  const [visited, Visited] = useState(false);
  const chosen = src;

  return (
    <Modal
      open
      wide
      icon={<ClipboardList size={18} />}
      closeOnBackdrop={!advanced}
      title={draft ? '校对 AI 试卷' : 'AI 生成试卷'}
      subtitle={
        draft
          ? 'AI 可能出错：请检查题干、答案与分值；保存后可在「试卷」页作答。'
          : '从笔记或电子书中选材料，让 AI 按题型和难度出一份试卷。只有点「生成试卷」才会发送材料。'
      }
      onClose={() => {
        if (working) return;
        stop.current = true;
        onClose();
      }}
      footer={
        advanced ? (
          <button className="btn" disabled={working} onClick={onClose}>
            关闭
          </button>
        ) : draft ? (
          <>
            <button type="button" className="btn" onClick={() => setDraft(null)} disabled={busy}>
              返回设置
            </button>
            <button type="button" className="btn" onClick={regenerate} disabled={busy}>
              {busy ? <Loader2 size={13} className="qj-spin" /> : <RefreshCw size={13} />} 重新生成
            </button>
            <button type="button" className="btn primary" onClick={saveDraft}>
              <Check size={14} /> 保存到试卷中心
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              取消
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => void generate()}
              disabled={busy || reading || !src || material.trim().length < 30}
            >
              {busy || reading ? <Loader2 size={14} className="qj-spin" /> : <Sparkles size={14} />}{' '}
              {busy ? 'AI 正在命题…' : reading ? '正在读取材料…' : '生成试卷'}
            </button>
          </>
        )
      }
    >
      {!draft && (
        <div className="z-row" style={{ marginBottom: 12 }}>
          <button
            className={'btn sm ' + (!advanced ? 'primary' : '')}
            disabled={working}
            onClick={() => Advanced(false)}
          >
            快速出卷
          </button>
          <button
            className={'btn sm ' + (advanced ? 'primary' : '')}
            disabled={busy || reading}
            onClick={() => {
              Advanced(true);
              Visited(true);
            }}
          >
            高级选项 · 多资料与原卷
          </button>
        </div>
      )}
      {visited && (
        <div hidden={!advanced}>
          <AdvancedExam
            seed={
              chosen
                ? { label: chosen.label, text: material, book: chosen.bookId, location: chosen.location }
                : undefined
            }
            done={onClose}
            working={Working}
          />
        </div>
      )}
      <div hidden={advanced}>
        {draft ? (
          <div className="z-stack">
            {notice && (
              <div className="notice accent tt-notice">
                <Check size={14} /> {notice}
              </div>
            )}
            {error && (
              <div className="notice warn tt-notice">
                <TriangleAlert size={14} /> {error}
              </div>
            )}
            <PaperEditor value={draft} onChange={setDraft} />
            <div className="muted small">
              保存后可到「试卷」页开始答题；客观题提交后自动判分，简答 / 解答题可对照参考答案自评。
            </div>
          </div>
        ) : (
          <div className="z-stack paper-gen">
            {!src || picking ? (
              <div className="paper-source-box">
                <div className="paper-source-title">
                  <FilePlus2 size={15} /> 选择出题材料
                </div>
                <div className="paper-source-search">
                  <Search size={14} />
                  <input
                    className="input"
                    value={materialSearch}
                    onChange={(e) => setMaterialSearch(e.target.value)}
                    placeholder="搜索笔记标题 / 正文、电子书书名…"
                    aria-label="搜索笔记或电子书"
                  />
                  {materialSearch && (
                    <button type="button" className="btn sm ghost" onClick={() => setMaterialSearch('')}>
                      清除
                    </button>
                  )}
                </div>
                <select
                  className="input"
                  value={choice}
                  onChange={(e) => applyChoice(e.target.value)}
                  aria-label="选择出题材料"
                >
                  <option value="">— 选择一份笔记，或一本电子书 —</option>
                  {visibleNotes.length > 0 && (
                    <optgroup label={`笔记（${visibleNotes.length} 篇）`}>
                      {visibleNotes.map((n) => (
                        <option key={n.id} value={'note:' + n.id}>
                          笔记 · {n.title || '未命名'}（{String(n.content || '').length} 字）
                        </option>
                      ))}
                      {!searchTerm && liveNotes.filter((n) => String(n.content || '').trim()).length > 1 && (
                        <option value="all-notes">全部笔记（{liveNotes.length} 篇）</option>
                      )}
                    </optgroup>
                  )}
                  {visibleBooks.length > 0 && (
                    <optgroup label={`电子书（${visibleBooks.length} 本，选择后可输入起止页码从原书读取）`}>
                      {visibleBooks.map((b) => {
                        const total = Number(b.progress?.totalPages) || 0;
                        const ex = (bookExcerpts.get(b.id) || '').length;
                        return (
                          <option key={b.id} value={'book:' + b.id}>
                            《{b.title || '未命名'}》 · {b.format.toUpperCase()}
                            {total ? ` · ${total} 页` : ''}
                            {ex ? ` · 有 ${ex} 字摘录` : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                </select>
                {visibleNotes.length === 0 && visibleBooks.length === 0 && (
                  <div className="muted small">
                    {searchTerm
                      ? '没有匹配的笔记或电子书，换个关键词试试。'
                      : '还没有可用的笔记正文或电子书，请先写笔记或导入电子书。'}
                  </div>
                )}

                {pickedBook && (
                  <div className="paper-book-range">
                    <div className="paper-source-title">
                      <BookOpen size={15} /> {pickedBook.title || '未命名'}
                      <span className="muted small">
                        · {pickedBook.format.toUpperCase()}
                        {bookTotal ? ` · 共 ${bookTotal} 页` : ''}
                      </span>
                    </div>
                    {pickedBook.format === 'pdf' ? (
                      <>
                        <div className="paper-range-row">
                          <label>
                            起始页
                            <input
                              className="input"
                              type="number"
                              min={1}
                              max={bookTotal || undefined} disabled={reading}
                              value={pageStart}
                              onChange={(e) => {
                                setPageStart(e.target.value);
                                setBookError('');
                              }}
                            />
                          </label>
                          <span className="paper-range-to">至</span>
                          <label>
                            结束页
                            <input
                              className="input"
                              type="number"
                              min={1}
                              max={bookTotal || undefined} disabled={reading}
                              value={pageEnd}
                              onChange={(e) => {
                                setPageEnd(e.target.value);
                                setBookError('');
                              }}
                            />
                          </label>
                          <button
                            className="btn sm"
                            disabled={reading}
                            onClick={async () => {
                              const id = ++readSeq.current;
                              setReading(true);
                              setBookError('');
                              try {
                                const n = bookTotal || (await countPdfPages(pickedBook));
                                if (id === readSeq.current) {
                                  setBookTotal(n);
                                  setPageStart('1');
                                  setPageEnd(String(n));
                                }
                              } catch {
                                if (id === readSeq.current)
                                  setBookError('无法读取全书页数，请确认文件可打开。');
                              } finally {
                                if (id === readSeq.current) setReading(false);
                              }
                            }}
                          >
                            全书 {bookTotal ? bookTotal + ' 页' : ''}
                          </button>
                          {reading && (
                            <button
                              className="btn sm"
                              onClick={() => {
                                readSeq.current++;
                                setReading(false);
                                setReadProgress('已取消');
                              }}
                            >
                              取消读取
                            </button>
                          )}
                          {reading&&readProgress&&<button className="btn sm" type="button" onClick={()=>{pause.current=!pause.current;setPaused(pause.current)}}>{paused?'继续读取':'暂停读取'}</button>}
                        </div>
                        <div className="paper-source-actions">
                          <button
                            type="button"
                            className="btn primary sm"
                            onClick={() => void loadBookRange()}
                            disabled={reading}
                          >
                            {reading ? <Loader2 size={13} className="qj-spin" /> : <BookOpen size={13} />}
                            {reading ? (paused?'已请求暂停':'正在读取所选页…') : incomplete?'重试失败页':'读取所选页'}
                          </button>
                          {incomplete&&!reading&&<>
                            <span role="alert" className="muted small">第 {pageNumbers(incomplete.failedPages)} 页识别失败，已保留其余 {incomplete.pagesWithText} 页。{incomplete.lastError}</span>
                            {incomplete.text.trim().length>=30&&<button type="button" className="btn sm" onClick={()=>void loadBookRange(true)}>跳过失败页，使用已读材料</button>}
                          </>}
                          {pickedBookExcerpt.length >= 30 && (
                            <button
                              type="button"
                              className="btn sm"
                              onClick={() => useBookExcerpt(pickedBook)}
                              disabled={reading}
                            >
                              使用已保存摘录 / OCR（{pickedBookExcerpt.length} 字）
                            </button>
                          )}
                        </div>
                        <div className="muted small">
                          <OcrMode precise={precise} set={setPrecise} disabled={reading || busy} />
                        </div>
                      </>
                    ) : pickedBook.format === 'txt' || pickedBook.format === 'md' ? (
                      <>
                        <div className="paper-source-actions">
                          <button
                            type="button"
                            className="btn primary sm"
                            onClick={() => void loadBookRange()}
                            disabled={reading}
                          >
                            {reading ? <Loader2 size={13} className="qj-spin" /> : <BookOpen size={13} />}
                            {reading ? '正在读取全文…' : '读取全文'}
                          </button>
                          {pickedBookExcerpt.length >= 30 && (
                            <button
                              type="button"
                              className="btn sm"
                              onClick={() => useBookExcerpt(pickedBook)}
                              disabled={reading}
                            >
                              使用已保存摘录 / OCR（{pickedBookExcerpt.length} 字）
                            </button>
                          )}
                        </div>
                        <div className="muted small">TXT / Markdown 没有固定页码，将直接读取全文。</div>
                      </>
                    ) : (
                      <div className="muted small">
                        EPUB 没有固定页码，请打开这本书，在阅读器里点「AI 出卷」按当前页出题。
                        {pickedBookExcerpt.length >= 30 && (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => useBookExcerpt(pickedBook)}
                            disabled={reading}
                            style={{ marginLeft: 8 }}
                          >
                            使用已保存摘录 / OCR（{pickedBookExcerpt.length} 字）
                          </button>
                        )}
                      </div>
                    )}
                    {reading && (
                      <div className="notice accent tt-notice">
                        <Loader2 size={14} className="qj-spin" /> {readProgress || '正在读取…'}
                      </div>
                    )}
                    {bookError && (
                      <div className="notice warn tt-notice">
                        <TriangleAlert size={14} /> {bookError}
                      </div>
                    )}
                  </div>
                )}

                <div className="paper-source-actions">
                  <button type="button" className="btn sm" onClick={() => applyChoice('manual')}>
                    直接粘贴材料
                  </button>
                  <span className="muted small">
                    现在会列出全部电子书：PDF 直接输入起止页码，从原书文字层 / OCR
                    读取；不再要求先保存过摘录。
                  </span>
                </div>
              </div>
            ) : (
              <div className="paper-source-chosen">
                <div className="paper-source-title">
                  <FilePlus2 size={15} /> 出题材料 · {label || src.label}
                </div>
                <div className="paper-source-actions">
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      setPicking(true);
                      setSrc(null);
                      setChoice('');
                      setBookPickId(null);
                      setBookError('');
                      setReadProgress('');
                      setReading(false);
                      readSeq.current++;
                      setError('');
                      setNotice('');
                    }}
                  >
                    更换材料
                  </button>
                  {src.kind === 'book' && src.bookId && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        const b = liveBooks.find((x) => x.id === src.bookId);
                        if (!b) return;
                        const total = Number(b.progress?.totalPages) || bookTotal || 0;
                        setBookPickId(b.id);
                        setBookTotal(total);
                        const m = /^(\d+)(?:-(\d+))?$/.exec(src.location || '');
                        const start = m ? m[1] : String(b.progress?.page || 1);
                        setPageStart(start);
                        setPageEnd(m && m[2] ? m[2] : start);
                        setPicking(true);
                        setChoice('book:' + b.id);
                        setBookError('');
                        setReadProgress('');
                        setReading(false);
                        setError('');
                        setNotice('');
                      }}
                    >
                      改页码 / 重新读取
                    </button>
                  )}
                  <span className="muted small">
                    来源：
                    {src.kind === 'note'
                      ? '笔记'
                      : src.kind === 'book'
                        ? '电子书'
                        : src.kind === 'notes'
                          ? '全部笔记'
                          : '自拟材料'}
                  </span>
                </div>
              </div>
            )}

            {!draft && notice && (
              <div className="notice accent tt-notice">
                <Check size={14} /> {notice}
              </div>
            )}

            {src && !picking && (
              <>
                <div className="paper-gen-fields">
                  <label>
                    <span>材料标题（写入试卷来源）</span>
                    <input
                      className="input"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      maxLength={100}
                      placeholder="如：概率论 · 第 6 章笔记"
                    />
                  </label>
                  <label>
                    <span>科目 / 标签（可选）</span>
                    <input
                      className="input"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="如：概率论"
                    />
                  </label>
                </div>
                <label>
                  {busy && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        stop.current = true;
                        setNotice('等待当前请求结束，已取消后续步骤');
                      }}
                    >
                      停止后续请求
                    </button>
                  )}
                  <span>
                    生成时发送至 {local ? '本机模型' : cfg.baseUrl} · {deep && batches > 1 ? batches + 1 : 1}{' '}
                    次请求
                  </span>
                  {batches > 1 && (
                    <span className="note30">
                      <select
                        className="input"
                        value={deep ? 'full' : 'sample'}
                        disabled={busy}
                        onChange={(e) => Deep(e.target.value === 'full')}
                      >
                        <option value="sample">均匀取样 · 本机从全文抽取约 1.6 万字，可能遗漏细节</option>
                        <option value="full">分批提炼 · 发送全部正文，再用考点摘要命题，可能增加费用</option>
                      </select>
                    </span>
                  )}
                  <span>材料正文（生成前可删改） · {material.trim().length} 字</span>
                  <textarea
                    className="input paper-material"
                    rows={5}
                    value={material}
                    disabled={busy}
                    onChange={(e) => setMaterial(e.target.value)}
                    placeholder="从上面选笔记 / 电子书后会在这里显示正文；也可以直接粘贴或编辑。"
                  />
                </label>
                <div className="paper-gen-options">
                  <label>
                    <span>题量</span>
                    <input
                      className="input"
                      type="number"
                      min="1"
                      max="50"
                      value={count || ''}
                      onChange={(e) => setCount(Math.max(0, Math.min(50, Math.trunc(+e.target.value))))}
                      onBlur={() => setCount(count || 1)}
                    />
                  </label>
                  <label>
                    <span>难度</span>
                    <select
                      className="input"
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value)}
                    >
                      {DIFFICULTIES.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>题型</span>
                    <select className="input" value={styleId} onChange={(e) => setStyleId(e.target.value)}>
                      {STYLES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>考试时长</span>
                    <select
                      className="input"
                      value={minutes}
                      onChange={(e) => setMinutes(Number(e.target.value))}
                    >
                      {[30, 45, 60, 90].map((n) => (
                        <option key={n} value={n}>
                          {n} 分钟
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="paper-gen-ai-line">
                  <Bot size={14} />
                  <span>
                    将使用 AI 接口 <b>{cfg.baseUrl}</b> · 模型 <b>{cfg.model}</b>
                    。参考答案、解析与题目一起生成；保存前可逐题修改。
                  </span>
                </div>
                {error && (
                  <div className="notice warn tt-notice">
                    <TriangleAlert size={14} /> {error}
                  </div>
                )}
                {busy && (
                  <div className="notice accent tt-notice">
                    <Loader2 size={14} className="qj-spin" /> {notice || '正在处理材料…'}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
