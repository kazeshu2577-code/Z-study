/* 电子书模块 · 入口视图：书库 + 阅读器覆盖层 + 导入 / 删除 / 编辑元数据 / 跨模块事件 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import type { Book } from '../../types';
import { useApp } from '../../state/store';
import { api } from '../../lib/api';
import { uid } from '../../lib/logic';
import { ConfirmDialog, Field, Modal } from '../../components/ui';
import {job} from '../../lib/jobs4';
import { Library } from './Library';
import { ReaderView } from './ReaderView';
import { FORMAT_META, READER_THEME_ORDER, type ReaderTheme } from './types';
import { formatBytes, titleFromFileName, truncate } from './utils';
import './books.css';

const READER_THEME_KEY = 'qj.books.readerTheme';

function readStoredReaderTheme(): ReaderTheme | null {
  try {
    const v = localStorage.getItem(READER_THEME_KEY);
    if (v === 'light' || v === 'sepia' || v === 'dark') return v;
  } catch {
    /* ignore */
  }
  return null;
}

/** 跟随应用当前主题（未手动选择阅读底色时） */
function defaultReaderTheme(): ReaderTheme {
  try {
    const t = useApp.getState().data.settings.theme;
    if (t === 'dark') return 'dark';
    if (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    /* ignore */
  }
  return 'light';
}

export default function BooksView() {
  const data = useApp((s) => s.data);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);

  const books = useMemo(() => data.books.filter((b) => !b.deletedAt), [data.books]);

  const [openBookId, setOpenBookId] = useState<string | null>(()=>localStorage.getItem('z3.restore')==='1'&&!document.querySelector('.quest30')&&localStorage.getItem('z4.tour')?localStorage.getItem('z3.book'):null)
  useEffect(()=>{if(openBookId&&localStorage.getItem('z3.restore')==='1'&&!document.querySelector('.quest30'))localStorage.setItem('z3.book',openBookId)},[openBookId])
  const [importing, setImporting] = useState(false);
  const importingRef = useRef(false);
  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [readerTheme, setReaderTheme] = useState<ReaderTheme | null>(() => readStoredReaderTheme());



  const effectiveTheme = readerTheme ?? defaultReaderTheme();

  const openBook = useMemo(
    () => (openBookId ? data.books.find((b) => b.id === openBookId && !b.deletedAt) || null : null),
    [openBookId, data.books],
  );
  const editBook = useMemo(
    () => (editTargetId ? data.books.find((b) => b.id === editTargetId) || null : null),
    [editTargetId, data.books],
  );

  /* 若正在阅读的书被外部删除/同步移除，则自动退出阅读器 */
  useEffect(() => {
    if (openBookId && !openBook) setOpenBookId(null);
  }, [openBookId, openBook]);

  /* ------------------------------ 导入 ------------------------------ */
  const handleImport = useCallback(async () => {
    if (importingRef.current) return;
    importingRef.current = true;
    setImporting(true);
    try {
      const picked = await api().pickBook();
      if (!picked) return;
      const title = (picked.title || titleFromFileName(picked.fileName)).trim() || '未命名书籍';
      const id = uid('b');
      updateData((d) => {
        d.books.unshift({
          id,
          title,
          format: picked.format,
          fileName: picked.fileName,
          size: picked.size || 0,
          addedAt: Date.now(),
          bookmarks: [],
          highlights: [],
        });
      });
      toast(`已导入《${truncate(title, 24)}》`, 'success');
      if(picked.format==='pdf'){
        const b=useApp.getState().data.books.find(b=>b.id===id)
        if(b)void job('识别 PDF 类型 · '+title,async step=>{
          const {inspectPdfBook}=await import('../../lib/bookExamText')
          const info=await inspectPdfBook(b,async message=>{
            await step(message)
            if(!useApp.getState().data.books.some(x=>x.id===b.id&&x.fileName===b.fileName&&!x.deletedAt))throw Error('教材已移除')
          })
          updateData(d=>{const target=d.books.find(x=>x.id===id&&x.fileName===b.fileName&&!x.deletedAt);if(target)target.pdfProfile51=info})
        }).catch(()=>{/* the original PDF remains readable even when protected */})
      }
    } catch (e) {
      console.error('[books] import failed', e);
      toast(`导入失败：${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      importingRef.current = false;
      setImporting(false);
    }
  }, [updateData, toast]);

  /* ------------------------------ 跨模块事件 ------------------------------ */
  useEffect(() => {
    const onOpenBook = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      let id = '';
      if (typeof detail === 'string') id = detail;
      else if (detail && typeof detail === 'object' && typeof (detail as { id?: unknown }).id === 'string') {
        id = (detail as { id: string }).id;
      }
      if (!id) return;
      const b = useApp.getState().data.books.find((x) => x.id === id && !x.deletedAt);
      if(b){sessionStorage.removeItem('open4');if(detail?.location&&document.querySelector('.content [data-book4="'+b.id+'"]')){window.dispatchEvent(new CustomEvent('seek4',{detail}));return}if(detail?.location)sessionStorage.setItem("jump:"+b.id,detail.location);setOpenBookId(b.id)}
      else toast('没有找到这本书，可能已被删除', 'warning');
    };
    const onImportBook = () => {
      void handleImport();
    };
    const pending=sessionStorage.getItem('open4')
    if(pending){sessionStorage.removeItem('open4');onOpenBook(new CustomEvent('open',{detail:JSON.parse(pending)}))}
    window.addEventListener('qj:open-book', onOpenBook);
    window.addEventListener('qj:import-book', onImportBook);
    return () => {
      window.removeEventListener('qj:open-book', onOpenBook);
      window.removeEventListener('qj:import-book', onImportBook);
    };
  }, [handleImport, toast]);

  /* ------------------------------ 打开 / 返回 ------------------------------ */
  useEffect(()=>{window.dispatchEvent(new CustomEvent('item4',{detail:openBookId?'b:'+openBookId:''}))},[openBookId])
  const handleOpen = useCallback((id: string) => {
    setOpenBookId(id);
  }, []);

  const handleCloseReader = useCallback(() => {
    localStorage.removeItem('z3.book')
    setOpenBookId(null);
  }, []);

  /* ------------------------------ 阅读底色 ------------------------------ */
  const cycleReaderTheme = useCallback(() => {
    setReaderTheme((cur) => {
      const base = cur ?? defaultReaderTheme();
      const idx = READER_THEME_ORDER.indexOf(base);
      const next = READER_THEME_ORDER[(idx + 1) % READER_THEME_ORDER.length];
      try {
        localStorage.setItem(READER_THEME_KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  /* ------------------------------ 删除 ------------------------------ */
  const requestDelete = useCallback((book: Book) => {
    setDeleteTarget(book);
  }, []);

  const confirmDelete = useCallback(() => {
    const target = deleteTarget;
    if (!target) return;
    const id = target.id;
    updateData((d) => {
      d.books = d.books.filter((b) => b.id !== id);
    });
    if (openBookId === id) setOpenBookId(null);
    void import('../../lib/library4').then(m=>m.clearBookIndex(id)).catch(()=>{});
    localStorage.removeItem('z4.prep51.'+id+'.'+target.fileName)
    if(useApp.getState().data.books.some(b=>b.fileName===target.fileName)){setDeleteTarget(null);return}
    void api()
      .deleteDataFile(`books/${target.fileName}`)
      .catch((e) => {
        console.warn('[books] delete file failed', e);
        toast('书籍已从书库移除，但本机文件删除失败，可稍后在数据目录手动清理', 'warning');
      });
    toast(`已删除《${truncate(target.title || '未命名书籍', 20)}》`, 'success');
    setDeleteTarget(null);
  }, [deleteTarget, openBookId, updateData, toast]);

  /* ------------------------------ 编辑书名 / 作者 ------------------------------ */
  const requestEdit = useCallback((book: Book) => {
    setEditTargetId(book.id);
  }, []);

  const requestEditById = useCallback((bookId: string) => {
    setEditTargetId(bookId);
  }, []);

  useEffect(() => {
    if (!editTargetId) return;
    const b = useApp.getState().data.books.find((x) => x.id === editTargetId);
    setEditTitle(b?.title || '');
    setEditAuthor(b?.author || '');
  }, [editTargetId]);

  const saveEdit = useCallback(() => {
    const id = editTargetId;
    if (!id) return;
    const title = editTitle.trim() || '未命名书籍';
    const author = editAuthor.trim();
    updateData((d) => {
      const b = d.books.find((x) => x.id === id);
      if (!b) return;
      b.title = title;
      if (author) b.author = author;
      else delete b.author;
    });
    setEditTargetId(null);
    toast('已更新书籍信息', 'success');
  }, [editTargetId, editTitle, editAuthor, updateData, toast]);

  const closeEdit = useCallback(() => setEditTargetId(null), []);

  return (
    <>
      {!openBook&&<Library
        books={books}
        importing={importing}
        onImport={() => {
          void handleImport();
        }}
        onOpen={handleOpen}
        onEdit={requestEdit}
        onDelete={requestDelete}
      />}

      {openBook && (
        <ReaderView
          key={openBook.id}
          book={openBook}
          onClose={handleCloseReader}
          onEditMeta={requestEditById}
          readerTheme={effectiveTheme}
          onCycleTheme={cycleReaderTheme}
        />
      )}

      <Modal
        open={!!editBook}
        title="编辑书籍信息"
        subtitle="书名与作者会显示在书库卡片与阅读器顶部"
        icon={<Pencil size={17} />}
        narrow
        onClose={closeEdit}
        footer={
          <>
            <button type="button" className="btn ghost" onClick={closeEdit}>
              取消
            </button>
            <button type="button" className="btn primary" onClick={saveEdit}>
              <Check size={15} /> 保存
            </button>
          </>
        }
      >
        <div className="col gap-12 qj-edit-form">
          <Field label="书名">
            <input
              className="input"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="输入书名"
              maxLength={160}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  saveEdit();
                }
              }}
            />
          </Field>
          <Field label="作者" hint="留空则显示「未知作者」；首次打开 EPUB / PDF 时，会自动读取文件元数据里的作者补全此处。">
            <input
              className="input"
              value={editAuthor}
              onChange={(e) => setEditAuthor(e.target.value)}
              placeholder="例如：费孝通"
              maxLength={80}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  saveEdit();
                }
              }}
            />
          </Field>
          {editBook && (
            <div className="qj-edit-meta">
              <span className={`qj-fmt-badge qj-fmt-${editBook.format}`}>{FORMAT_META[editBook.format].label}</span>
              <span>{formatBytes(editBook.size)}</span>
              <span className="qj-edit-meta-dot">·</span>
              <span className="ellipsis" title={editBook.fileName}>
                {editBook.fileName}
              </span>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="删除电子书"
        danger
        confirmText="删除书籍"
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
        message={
          deleteTarget ? (
            <>
              确定要删除《<b>{deleteTarget.title || '未命名书籍'}</b>》吗？
              <br />
              将同时移除它的阅读进度、<b>{deleteTarget.bookmarks.length}</b> 个书签与 <b>{deleteTarget.highlights.length}</b> 条高亮摘录，
              并删除数据目录 <code>books/</code> 下的书籍文件。已进入每日快照的书籍仍会在保留期内留存。当日新书可能无法找回。
            </>
          ) : null
        }
      />
    </>
  );
}
