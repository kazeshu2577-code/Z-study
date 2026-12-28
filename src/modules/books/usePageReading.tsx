/* 电子书模块 · PDF 阅读引擎（pdfjs-dist：分页 canvas 渲染 + 文本层选区高亮 + 目录/跳转） */

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { useApp } from '../../state/store';
import { bookNote, recoverBookNote } from '../../lib/bookNote';
import type { EngineProps } from './types';
import {inspectPage} from '../../lib/bookExamText';
import { uid } from '../../lib/logic';
import { type PdfDoc } from './pdfSupport';

export function usePageReading({
  docRef,
  pageNumRef,
  book,
  bookIdRef,
  pageNum,
  onSpeakText,
  onTranslateText,
  status,
  numPages,
  numPagesRef,
  setPageNum,
}: {
  docRef: React.RefObject<PdfDoc | null>;
  pageNumRef: React.RefObject<number>;
  book: EngineProps['book'];
  bookIdRef: React.RefObject<string>;
  pageNum: number;
  onSpeakText: EngineProps['onSpeakText'];
  onTranslateText: EngineProps['onTranslateText'];
  status: string;
  numPages: number;
  numPagesRef: React.RefObject<number>;
  setPageNum: (page: number) => void;
}) {
  /* ------------------------------ 本页文字（朗读 / 翻译） ------------------------------ */
  const toast = useApp((s) => s.toast);

  const ocrPageCacheRef = useRef<Map<number, string>>(new Map());
  const ocrInflightRef = useRef<Map<number, Promise<string>>>(new Map());
  const autoNextFromRef = useRef<number | null>(null);
  const [ocrDialog, setOcrDialog] = useState<{ page: number; text: string; loading: boolean } | null>(null);

  const getPageText = useCallback(async (): Promise<string> => {
    const doc = docRef.current;
    if (!doc) return '';
    try {
      const page = await doc.getPage(pageNumRef.current);
      const tc = await page.getTextContent();
      const native=await inspectPage(page,tc);
      return native.scan?'':native.text;
    } catch {
      return '';
    }
  }, []);

  /* 把当前页按较高清晰度渲染成图片（用于扫描页 OCR） */
  const renderPageImageForOcr = useCallback(async (pageNo?: number): Promise<string> => {
    const doc = docRef.current;
    if (!doc) return '';
    try {
      const page = await doc.getPage(pageNo ?? pageNumRef.current);
      const base = page.getViewport({ scale: 1 });
      // 放大到约 2400px 宽再识别（字体更大，OCR 对小号正文的识别更准确）
      const scale = Math.max(2.0, Math.min(4.0, 2400 / Math.max(1, base.width)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, viewport, background: '#ffffff' }).promise;
      const dataUrl = canvas.toDataURL('image/png');
      canvas.width = 0;
      canvas.height = 0;
      return dataUrl;
    } catch (e) {
      console.warn('[pdf] ocr render failed', e);
      return '';
    }
  }, []);

  /** 同一页的 OCR 共享同一个在途 Promise（朗读与翻译不会重复识别） */
  const runOcrPage = useCallback(
    (pageNo: number): Promise<string> => {
      const cached = ocrPageCacheRef.current.get(pageNo);
      if (cached) return Promise.resolve(cached);
      const inflight = ocrInflightRef.current.get(pageNo);
      if (inflight) return inflight;
      const p = (async () => {
        const meta = { id: book.id, fileName: book.fileName,smart:true };
        const cache = await api()
          .cachedPages(meta, pageNo, pageNo, false)
          .catch(() => null);
        if (cache?.pages[pageNo]) return cache.pages[pageNo];
        const dataUrl = await renderPageImageForOcr(pageNo);
        if (!dataUrl) throw new Error('无法把这一页渲染成图片，OCR 失败');
        const res = await api().ocrImage(dataUrl, {
          bookId: bookIdRef.current,
          page: pageNo,
          source: 'page',
        });
        if (!res.ok || !res.text) throw new Error(res.error || '未识别到文字');
        if (cache)
          await api()
            .savePages(meta, cache.key, [{ page: pageNo, text: res.text, fast: false,scanned:true,mathText:res.mathText,totalPages:numPagesRef.current }])
            .catch(() => {});
        ocrPageCacheRef.current.set(pageNo, res.text);
        return res.text;
      })();
      const tracked = p.finally(() => {
        ocrInflightRef.current.delete(pageNo);
      });
      ocrInflightRef.current.set(pageNo, tracked);
      return tracked;
    },
    [renderPageImageForOcr, book.id, book.fileName],
  );

  useEffect(()=>{
    const reset=(e:Event)=>{if((e as CustomEvent).detail===book.id)ocrPageCacheRef.current.clear();};
    window.addEventListener('zs:pdf-cache-ready',reset);
    return ()=>window.removeEventListener('zs:pdf-cache-ready',reset);
  },[book.id]);
  // The speech path reads plain text from either cache tier, never raw LaTeX.
  useEffect(() => {
    if (status !== 'ready' || !numPages) return;
    let stopped = false;
    const timer = window.setTimeout(async () => {
      const meta={id:book.id,fileName:book.fileName,smart:true};
      const hit = await api()
        .cachedPages(meta, pageNum, Math.min(pageNum + 1, numPages), false)
        .catch(() => null);
      if (!stopped && hit)
        for (const [p, text] of Object.entries(hit.pages)) ocrPageCacheRef.current.set(Number(p), text);
    }, 600);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [status, book.id, book.fileName, pageNum, numPages]);
  /* 取当前页文字；若没有文字层（扫描版 PDF），自动调用系统 OCR 后再返回 */
  const getPageTextWithOcr = useCallback(
    async (forceOcr = false): Promise<string> => {
      const freshBook = useApp.getState().data.books.find((b) => b.id === bookIdRef.current);
      const savedOcr = freshBook?.ocrTexts?.[String(pageNumRef.current)];
      if (!forceOcr && savedOcr && savedOcr.trim().length >= 1) return savedOcr;
      const p=pageNumRef.current;
      if(!forceOcr){
        const meta={id:book.id,fileName:book.fileName,smart:true};
        const cached=ocrPageCacheRef.current.get(p)||(await api().cachedPages(meta,p,p,false).catch(()=>null))?.pages[p];
        if(pageNumRef.current!==p)return '';
        if(cached)return cached;
        const direct=await getPageText();
        if(pageNumRef.current!==p)return '';
        if(direct)return direct;
      }
      try {
        toast(
          '这一页没有文字层（可能是扫描页），正在识别文字…（数学内容会用高精度公式 OCR，首次约需 1–2 分钟）',
          'info',
        );
        const text = await runOcrPage(p);
        if(pageNumRef.current!==p)return '';
        toast(`已识别扫描页文字（${text.length} 字），继续处理…`, 'success');
        return text;
      } catch (e: any) {
        toast(`扫描页文字识别失败：${String(e?.message || e)}`, 'error');
        return '';
      }
    },
    [book.id,book.fileName,getPageText, runOcrPage, toast],
  );

  const speakPage = useCallback(() => {
    void getPageTextWithOcr().then((t) => {
      if (t) {
        autoNextFromRef.current = pageNumRef.current;
        onSpeakText(t, `PDF · 第 ${pageNumRef.current} 页`);
      }
    });
  }, [getPageTextWithOcr, onSpeakText]);

  const translatePage = useCallback(() => {
    void getPageTextWithOcr().then((t) => {
      if (t) onTranslateText(t, `PDF · 第 ${pageNumRef.current} 页`);
    });
  }, [getPageTextWithOcr, onTranslateText]);

  /* 朗读自然结束（qj:speech-finished）→ 若「读完自动下一页」开启，则翻到下一页继续朗读 */
  useEffect(() => {
    const onFinished = () => {
      const from = autoNextFromRef.current;
      autoNextFromRef.current = null;
      if (!from) return;
      let enabled = true;
      try {
        enabled = window.localStorage.getItem('qj-speech-autonext') !== '0';
      } catch {
        /* ignore */
      }
      if (!enabled) return;
      if (from !== pageNumRef.current) return;
      const total = numPagesRef.current || 0;
      if (from >= total) return;
      setPageNum(from + 1);
      window.setTimeout(() => {
        if (pageNumRef.current === from + 1) speakPage();
      }, 500);
    };
    window.addEventListener('qj:speech-finished', onFinished);
    return () => window.removeEventListener('qj:speech-finished', onFinished);
  }, [speakPage]);

  /* ---------- OCR 文字校对（v1.1）：查看 / 修改本页识别文字 → 存回 book.ocrTexts / 存为笔记 ---------- */
  async function notePage(p: number, force = false) {
    const saved = useApp.getState().data.books.find((b) => b.id === book.id)?.ocrTexts?.[String(p)];
    if (!force && saved?.trim()) return (await recoverBookNote(saved)) || bookNote(saved);
    if (!force) {
      const meta = { id: book.id, fileName: book.fileName,smart:true };
      const hit = await api()
        .cachedPages(meta, p, p, true)
        .catch(() => null);
      if(pageNumRef.current!==p)return '';
      if(hit?.mathPages?.[p])return bookNote(hit.mathPages[p],true);
      const text = hit?.pages[p];
      if (text) {
        const rich = await recoverBookNote(text);
        if (rich) return rich;
        if (!/分之|根号|次方|下标|[α-ωΑ-Ω∑∫∂√^_=]/u.test(text)) return bookNote(text, true);
      }
      if(!text){
        const direct=await getPageText();
        if(pageNumRef.current!==p)return '';
        if(direct)return bookNote(direct);
      }
    }
    toast('正在从原页提取笔记，保留段落与数学公式…', 'info');
    const data = await renderPageImageForOcr(p);
    if (!data) throw Error('无法读取原页');
    const r = await api().ocrImage(data, { bookId: book.id, page: p, source: 'math-note', refresh: force });
    if (!r.ok || !r.text) throw Error(r.error || '无法识别此页');
    const meta={id:book.id,fileName:book.fileName,smart:true,math:true};
    const cache=await api().cachedPages(meta,p,p,true).catch(()=>null);
    if(cache)await api().savePages(meta,cache.key,[{page:p,text:r.text,mathText:r.mathText,scanned:true,fast:false,totalPages:numPagesRef.current}]).catch(()=>{});
    ocrPageCacheRef.current.set(p,r.text);
    if (!r.mathText) toast('本页仅识别到普通文本，请核对数学符号。', 'warning');
    return bookNote(r.mathText || r.text, true);
  }
  const openOcrDialog = useCallback(() => {
    const p = pageNumRef.current;
    setOcrDialog({ page: p, text: '', loading: true });
    void notePage(p)
      .catch((e) => {
        toast(String(e), 'error');
        return '';
      })
      .then((t) => {
        setOcrDialog((prev) => (prev && prev.page === p ? { ...prev, text: t || '', loading: false } : prev));
      });
  }, [book.id, book.fileName, getPageText, renderPageImageForOcr, toast]);

  const saveOcrText = useCallback(
    (page: number, text: string) => {
      useApp.getState().updateData((d) => {
        const b = d.books.find((x) => x.id === bookIdRef.current);
        if (!b) return;
        if (!b.ocrTexts) b.ocrTexts = {};
        if (text.trim()) b.ocrTexts[String(page)] = text.trim();
        else delete b.ocrTexts[String(page)];
      });
      toast('已保存校对文字，这一页的朗读 / 翻译会优先使用它', 'success');
    },
    [toast],
  );

  const createOcrNote = useCallback(
    (page: number, text: string) => {
      const now = Date.now();
      useApp.getState().updateData((d) => {
        d.notes.unshift({
          id: uid('n'),
          folderId: null,
          title: `《${book.title}》第 ${page} 页 · OCR 文字`,
          content: bookNote(text),
          createdAt: now,
          updatedAt: now,
          tags: ['OCR'],
        });
        d.links.push({
          id: uid('l'),
          book: book.id,
          location: String(page),
          note: d.notes[0].id,
          subject: '',
          updatedAt: now,
        });
      });
      toast('已把识别文字保存为一篇新笔记，可到「笔记」查看', 'success');
    },
    [book.id, book.title, toast],
  );

  return {
    toast,
    ocrPageCacheRef,
    autoNextFromRef,
    ocrDialog,
    setOcrDialog,
    runOcrPage,
    getPageTextWithOcr,
    speakPage,
    translatePage,
    notePage,
    openOcrDialog,
    saveOcrText,
    createOcrNote,
  };
}
