import {likelyHeading,formulaWarning} from './pdfQuality';
import type { Data, Source,Book,Entry4 } from '../types';
import { pages4 } from './pages4';
import type { Step } from './jobs4';
import { ranker, type Passage } from './hybrid';
import { api } from './api';
let dbPromise: Promise<IDBDatabase> | undefined;
function db() {
  return (dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('local-sources-v4', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pages');
    r.onerror = () => reject(r.error);
    r.onsuccess = () => resolve(r.result);
  }));
}
function tx(db: IDBDatabase, fn: (s: IDBObjectStore) => void) {
  return new Promise<void>((resolve, reject) => {
    const t = db.transaction('pages', 'readwrite');
    t.oncomplete = () => resolve();
    t.onabort = () => reject(t.error);
    fn(t.objectStore('pages'));
  });
}
export async function clear4() {
  await api().mentorVector({ texts: [], query: '', clear: true });
  await tx(await db(), (s) => s.clear());
}
function stamp(b:Book){return [b.fileName, b.size, b.addedAt, JSON.stringify(b.ocrTexts || {})].join(':')}
function stamps(d: Data) {
  return new Map(
    d.books
      .filter((b) => !b.deletedAt)
      .map((b) => [b.id, stamp(b)]),
  );
}
async function cached(db: IDBDatabase) {
  return new Promise<Map<string, string>>((resolve, reject) => {
    const a = new Map<string, string>(),
      r = db.transaction('pages').objectStore('pages').openCursor(IDBKeyRange.bound('!', '!\uffff'));
    r.onsuccess = () => {
      const c = r.result;
      if (c) {
        a.set(String(c.key).slice(1), c.value);
        c.continue();
      } else resolve(a);
    };
    r.onerror = () => reject(r.error);
  });
}
const keys = (id: string) => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
// A file replacement invalidates all its pages. User OCR belongs to individual
// pages. Keep the 5.1.0 tag format so existing full and partial indexes survive.
const filePrefix = (b: Book) => [b.fileName, b.size, b.addedAt, ''].join(':');
function sameFile(b: Book, tag?: string) {
  return !!tag && (b.format === 'pdf' ? tag.startsWith(filePrefix(b)) : tag === stamp(b));
}
function corrections(tag: string, b: Book): Record<string, string> {
  if (!tag.startsWith(filePrefix(b))) return {};
  try { return JSON.parse(tag.slice(filePrefix(b).length)) || {}; }
  catch { return {}; }
}
function changedEdits(previous: Record<string,string>, b: Book) {
  const now = b.ocrTexts || {};
  return [...new Set([...Object.keys(previous), ...Object.keys(now)])]
    .filter(k => previous[k] !== now[k] && Number.isSafeInteger(+k) && +k > 0);
}
type Original = { text:string; warning:boolean };
type PageIndex = Original & { page:number; original?: Original };
type Digest = {tag:string; headings:Entry4[]; warnings:number[]};
const prefix=(id:string,from=0)=>IDBKeyRange.bound(['pdf51',id,from],['pdf51',id,Number.MAX_SAFE_INTEGER]);
function lookup<T>(request:IDBRequest<T>){
 return new Promise<T>((resolve,reject)=>{
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
}
const read=(store:IDBDatabase)=>store.transaction('pages').objectStore('pages');
async function digest(store:IDBDatabase,id:string){
 return (await lookup(read(store).get('~'+id))) as Digest|undefined
}
async function cachedOriginal(b:Book, page:number):Promise<Original|undefined>{
  try {
    const meta = {id:b.id, fileName:b.fileName, smart:true, math:false};
    const result = await api().cachedPages(meta,page,page,false);
    const text = result.pages[page];
    if (text !== undefined || result.blank?.includes(page))
      return {text:text||'',warning:formulaWarning(result.mathPages?.[page]||text||'')};
  } catch { /* A cleared cache must never resurrect a removed correction. */ }
}
function pageRow(page:number,text:string,math?:string):PageIndex {
  return {page,text,warning:formulaWarning(math||text)};
}
const rowAt = (store:IDBDatabase,id:string,page:number):Promise<PageIndex|undefined> =>
  lookup(read(store).get(['pdf51',id,page]));
function outline(old?: Digest){
  const headings=new Map((old?.headings||[]).map(h=>[h.loc,h]));
  const warnings=new Set(old?.warnings||[]);
  return {
    update(row:PageIndex){
      const loc=String(row.page), heading=likelyHeading(row.text);
      if(heading) headings.set(loc,{...heading,loc});
      else headings.delete(loc);
      if(row.warning) warnings.add(row.page);
      else warnings.delete(row.page);
    },
    snapshot(tag:string):Digest{
      return {tag,headings:[...headings.values()].sort((a,b)=>Number(a.loc)-Number(b.loc)).slice(0,2000),
        warnings:[...warnings].sort((a,b)=>a-b)};
    }
  };
}
// Resolve only edited pages, preserving the original for undo. Read-only searches
// and TOC previews do not need to wait for or trigger a full re-index.
async function revisions(store:IDBDatabase,b:Book,old:Digest){
  const prior=corrections(old.tag,b);
  const rows:PageIndex[]=[];
  for(const loc of changedEdits(prior,b)){
    const page=Number(loc), row=await rowAt(store,b.id,page);
    const current=b.ocrTexts?.[loc]?.trim();
    const original=prior[loc] ? row?.original : row && {text:row.text,warning:row.warning};
    if(current) rows.push({...pageRow(page,current),original});
    else if(row){
      const raw=original || await cachedOriginal(b,page);
      rows.push(raw ? {page,...raw} : pageRow(page,''));
    }
  }
  return rows;
}
export async function preparedInfo(b:Book){
 const store=await db(), existing=await digest(store,b.id);
 if(!existing||!sameFile(b,existing.tag))return;
 const tag=stamp(b);
 if(existing.tag===tag)return existing;
 const info=outline(existing);
 for(const row of await revisions(store,b,existing))info.update(row);
 return info.snapshot(tag);
}
export async function clearBookIndex(id:string){
 await tx(await db(),s=>{s.delete('!'+id);s.delete(keys(id));s.delete('~'+id);s.delete(prefix(id))})
}
function* chunks(text:string){
 for(let start=0;start<text.length;start+=670)yield text.slice(start,start+760)
}
export async function prepareIndex(book:Book,step:Step){
 const store=await db(),tag=stamp(book),old=await digest(store,book.id);
 const existing=old&&sameFile(book,old.tag)?old:undefined;
 let reset=!existing;
 const info=outline(existing);
 let batch:PageIndex[]=[];
 const changed=new Set<number>(),visited=new Set<number>();
 if(existing && existing.tag!==tag){
   const edits=await revisions(store,book,existing);
   for(const row of edits){info.update(row);changed.add(row.page)}
   // Commit the updated page rows and their stamp as a single unit, including
   // edits outside the requested range. An interrupted job can't mark stale rows current.
   await tx(store,s=>{
     for(const row of edits)s.put(row,['pdf51',book.id,row.page]);
     s.put(info.snapshot(tag),'~'+book.id);
   });
 }
 async function flush(){
  if(!batch.length)return;
  const write=batch;
  const prev=reset?[]:await Promise.all(write.map(x=>rowAt(store,book.id,x.page)));
  const difference=write.filter((x,i)=>{
    const before=prev[i];
    if(book.ocrTexts?.[x.page]) x.original=before?.original;
    return !before||before.text!==x.text||before.warning!==x.warning;
  });
  if(difference.length)await tx(store,s=>{
   if(reset)s.delete(prefix(book.id));
   for(const row of difference)s.put(row,['pdf51',book.id,row.page]);
   s.put(info.snapshot(tag),'~'+book.id);
  });
  difference.forEach(row=>changed.add(row.page));
  reset=false; batch=[];
 }
 async function push(page:number,text:string,math?:string){
  visited.add(page);
  const corrected=book.ocrTexts?.[page]?.trim();
  const row=pageRow(page,corrected||text,corrected?undefined:math);
  info.update(row);
  batch.push(row);
  if(batch.length>=12)await flush();
 }
 async function vectors(){
  await flush();
  let texts:string[]=[],added=0;
  const add=async()=>{
   if(!texts.length)return true;
   try{
     // The worker caches by model version and exact text. An unchanged page
     // might never have been embedded, or its vectors might have been cleared.
     const result=await api().mentorVector({texts,query:'',build:true});
     added+=result.added; texts=[];return true;
   }catch{return false}
  };
  const pages=[...new Set([...visited,...changed])];
  for(let i=0;i<pages.length;i+=24){
   await step('本机语义索引 · '+Math.min(i+24,pages.length)+' / '+pages.length);
   const rows=await Promise.all(pages.slice(i,i+24).map(n=>rowAt(store,book.id,n)));
   for(const row of rows)for(const text of chunks(row?.text||'')){
    texts.push(text.replace(/[\uD800-\uDFFF]/gu,'�'));
    if(texts.length===48&&!await add())return {ready:false,added};
   }
  }
  return {ready:await add(),added};
 }
 return {push,flush,vectors,summary:()=>{
   const value=info.snapshot(tag);
   return {warnings:value.warnings,titles:value.headings.length,changed:changed.size};
 }};
}
export async function index4(d: Data, step: Step) {
  const store = await db(),
    before = await cached(store),
    now = stamps(d);
  const current = new Map(d.books.filter(b=>!b.deletedAt).map(b=>[b.id,b]));
  for (const [id, tag] of before)
    if (!current.has(id) || !sameFile(current.get(id)!,tag))
      await tx(store, (s) => {
        s.delete('!' + id);
        s.delete(keys(id));
      });
  let count = 0;
  for (const b of d.books) {
    if (b.deletedAt) continue;
    const previous = before.get(b.id);
    if (previous && sameFile(b, previous)) {
      // On undo a legacy full index may only have the edited text. Recover
      // just those pages from the book if the OCR cache was cleared.
      if (previous !== now.get(b.id)) {
        const removed = changedEdits(corrections(previous,b),b).filter(k=>!b.ocrTexts?.[k]);
        if (removed.length) {
          const partial = await prepareIndex(b,step);
          for (const loc of removed) {
            const n=Number(loc);
            if((await rowAt(store,b.id,n))?.text)continue;
            await pages4(b,step,p=>partial.push(p.no,p.text),n,n);
          }
          await partial.flush();
        }
      }
      continue;
    }
    await step(b.title);
    await tx(store, (s) => s.delete(keys(b.id)));
    let batch: Source[] = [],
      i = 0;
    const flush = async () => {
      if (batch.length) {
        await tx(store, (s) => {
          for (const source of batch) s.put(source, [b.id, ++i]);
        });
        batch = [];
      }
    };
    try {
      const scanResult=await pages4(b, step, async (p) => {
        for (let k = 0; k < p.text.length; k += 670) {
          batch.push({
            book: b.id,
            label: b.title + ' · ' + (b.format === 'pdf' ? '第 ' + p.no + ' 页' : '片段 ' + p.no),
            location: p.loc,
            text: p.text.slice(k, k + 760),
          });
          if (batch.length >= 32) await flush();
        }
      });
      await flush();
      await step();
      if(scanResult?.failedPages.length){
        await tx(store, (s) => s.delete(keys(b.id)));
        await step(b.title+' 有 '+scanResult.failedPages.length+' 页识别失败，已跳过本书。请在智能预处理中重试');
        continue;
      }
      if (i) {
        await tx(store, (s) => s.put(now.get(b.id), '!' + b.id));
        count++;
      }
    } catch (e) {
      await tx(store, (s) => s.delete(keys(b.id)));
      throw e;
    }
  }
  const status = await scan(d, '', step);
  return { count, ...status };
}
export function tokens4(q: string) {
  const terms = q.toLowerCase().match(/[\p{Script=Han}]+|[\p{L}\p{N}]+/gu) || [];
  return [
    ...new Set(
      terms.flatMap((t) =>
        /\p{Script=Han}/u.test(t) && t.length > 2
          ? Array.from({ length: t.length - 1 }, (_, i) => t.slice(i, i + 2))
          : [t],
      ),
    ),
  ].slice(0, 50);
}
async function* live(d: Data): AsyncGenerator<Passage> {
  for (const n of d.notes)
    if (!n.deletedAt) yield { note: n.id, label: n.title || '未命名笔记', text: n.content || n.title };
  for (const c of d.flashcards)
    if (!c.archived)
      yield { card: c.id, label: '复习卡 · ' + (c.subject || ''), text: c.prompt + '\n' + c.answer };
  for (const p of d.papers)
    for (const x of p.questions)
      yield {
        label: p.title,
        paper: p.id,
        question: x.id,
        text: [x.stem, ...(x.options || []), x.answer, x.explanation].join(' '),
      };
  for (const a of d.paperAttempts) {
    const p = a.snapshot || d.papers.find((p) => p.id === a.paperId);
    if (p)
      for (const x of p.questions)
        if (a.scores[x.id] < x.score)
          yield {
            question: x.id,
            label: '错题 · ' + p.title,
            paper: p.id,
            text: x.stem + ' 我的回答 ' + (a.answers[x.id] || '未答') + ' 参考 ' + x.answer,
          };
  }
}
async function* pages(d: Data, step: Step, active=()=>true) {
  const store=await db(), before=await cached(store)
  for(const book of d.books){
    if(book.deletedAt||!active())continue
    const id=book.id, full=before.get(id), overlay=new Set<string>();
    const source = (location:string,text:string):Source =>
      ({book:id,location,label:book.title+' · 第 '+location+' 页',text});
    const part=book.format==='pdf'?await digest(store,id):undefined;
    if(part && sameFile(book,part.tag)){
      const edits=part.tag===stamp(book)?[]:await revisions(store,book,part);
      const patch=new Map(edits.map(row=>[row.page,row]));
      let from=0;
      while(active()){
        const batch:PageIndex[]=await lookup(read(store).getAll(prefix(id,from),16));
        for(const original of batch){
          const row=patch.get(original.page)||original;
          patch.delete(row.page);
          const location=String(row.page);
          if(row.text)overlay.add(location);
          for(const text of chunks(row.text))yield source(location,text);
          from=row.page+1;
        }
        if(batch.length<16)break;
        await step();
      }
      for(const row of patch.values()){
        overlay.add(String(row.page));
        for(const text of chunks(row.text))yield source(String(row.page),text);
      }
    }
    if(!full||!sameFile(book,full))continue;
    // Whole-book indexes from earlier versions use the same page numbers.
    // Shadow all old chunks of a corrected page exactly once.
    if(book.format==='pdf' && full!==stamp(book)){
      for(const loc of changedEdits(corrections(full,book),book)){
        if(overlay.has(loc))continue;
        overlay.add(loc);
        const value=book.ocrTexts?.[loc]?.trim() || (await cachedOriginal(book,Number(loc)))?.text || '';
        for(const text of chunks(value))yield source(loc,text);
      }
    }
    for(let n=0;active();n+=128){
      await step('本地检索 · '+n+' 段')
      const rows:Source[]=await lookup(read(store).getAll(IDBKeyRange.bound([id,n+1],[id,Number.MAX_SAFE_INTEGER]),128))
      for(const r of rows)if(!overlay.has(r.location||''))yield r
      if(rows.length<128)break
    }
  }
}

export async function search4(d: Data, q: string, step: Step) {
  return scan(d, q.trim(), step);
}
async function scan(d: Data, q: string, step: Step) {
  const rank = ranker(q, tokens4(q));
  let available = true,
    added = 0,
    visited = 0,
    missing = 0;
  const build = !q;
  let batch: Passage[] = [];
  async function flush(isLive: boolean, finish = false) {
    const rows = batch;
    batch = [];
    if (!available) {
      visited += rows.length;
      if (visited % 240 === 0) await step('关键词检索 · ' + visited + ' 段');
      return;
    }
    await step((build ? '建立向量索引' : '本地混合检索') + ' · ' + visited + ' 段');
    try {
      const result = await api().mentorVector({
        texts: rows.map((r) => r.text.replace(/[\uD800-\uDFFF]/gu, '�')),
        query: q.slice(0, 1800).replace(/[\uD800-\uDFFF]/gu, '�'),
        build: build || isLive,
        reset: build && !visited,
        finish,
      });
      visited += rows.length;
      added += result.added;
      if (!build)
        result.scores.forEach((s, i) => {
          if (s === null) missing++;
          else rank.similarity(rows[i], s);
        });
    } catch {
      available = false;
    }
  }
  for (const isLive of [true, false]) {
    for await (const src of isLive ? live(d) : pages(d, step)) {
      if (!available && build) break;
      for (let i = 0; i < src.text.length; i += 760) {
        const row = { ...src, text: src.text.slice(i, i + 760) };
        if (!build) rank.keyword(row);
        batch.push(row);
        if (batch.length === 24) await flush(isLive);
      }
    }
    if (batch.length) await flush(isLive);
  }
  if (build && available) await flush(false, true);
  return { hits: rank.results(), available, visited, missing, added };
}

/** Search only page revisions belonging to a live, unchanged book. */
export async function findIndexedPages(d: Data, query: string, active: () => boolean) {
  const matches:Source[]=[], seen=new Set<string>()
  const q=query.toLowerCase()
  for await(const row of pages(d,async()=>{},active)){
    if(!active()||matches.length>=16)break
    const key=row.book+'@'+row.location
    if(seen.has(key)||!row.text.toLowerCase().includes(q))continue
    seen.add(key);matches.push(row)
  }
  return matches
}
