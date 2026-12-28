/* Z-study · 从电子书数据直接读取 AI 出卷材料（v2.5）
 * 不依赖是否保存过高亮 / OCR：PDF 用 PDF.js 按起止页读取文字层，扫描页自动走系统 OCR；
 * 也可读取 TXT / Markdown 全文。调用方必须等用户点「读取所选页」才执行。 */

import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api } from './api';
import { pdfTask } from '../modules/books/pdfTransport';
import {pageQuality,classifyPdf,samplePages} from './pdfQuality';
import { cleanSelectionText } from '../modules/books/utils';
import type { Book } from '../types';

export interface BookRangeProgress {
  page: number;
  total: number;
  done: number;
  stage: 'text' | 'saved' | 'ocr' | 'cache' | 'failed';
  failedPages:number[];
  reason?:string;
  cachedPages: number;
}

export interface BookRangeResult {
  text: string;
  totalPages: number;
  pagesWithText: number;
  ocrPages: number;
  cachedPages: number;
  emptyPages: number;
  truncated: boolean;
  failedPages:number[];
  lastError?:string;
  unpersisted:number;
  mathPages:number;
}

let workerConfigured = false;
function ensurePdfWorker(): void {
  if (workerConfigured) return;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
  workerConfigured = true;
}

type PdfPage=Awaited<ReturnType<Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>['getPage']>>;
export async function inspectPage(page:PdfPage,tc:Awaited<ReturnType<PdfPage['getTextContent']>>,precise=false){
 const text=textFromItems(tc.items);
 const quality=pageQuality(text,tc.items.filter(i=>'str' in i),page.getViewport({scale:1}).height);
 let scan=quality.unreadable || (precise && quality.math);
 // Small title pages without an image need no OCR. Avoid building operator lists on ordinary text pages.
 if(!scan && quality.sparse){
  const ops=pdfjsLib.OPS;
  const image=new Set<number>([ops.paintImageXObject,ops.paintInlineImageXObject,ops.paintImageMaskXObject,ops.paintImageXObjectRepeat,ops.paintInlineImageXObjectGroup]);
  try {scan=(await page.getOperatorList()).fnArray.some((op:number)=>image.has(op));}
  catch {scan=true;}
 }
 return {text,scan,unreadable:quality.unreadable,math:quality.math};
}

function textFromItems(items: any[]): string {
  let out = '';
  for (const raw of items || []) {
    const s = String(raw?.str || '');
    if (!s) {
      if (raw?.hasEOL) out += '\n';
      continue;
    }
    if (out) {
      const a = out.slice(-1);
      const b = s[0];
      // 英文/数字之间补空格；中文等 CJK 字符之间不补
      if (/[A-Za-z0-9]/.test(a) && /[A-Za-z0-9]/.test(b)) out += ' ';
    }
    out += s;
    if (raw?.hasEOL) out += '\n';
  }
  return cleanSelectionText(out, Math.max(out.length, 12000));
}

async function renderPageForOcr(page: any, precise: boolean): Promise<string> {
  const canvas = document.createElement('canvas');
  try {
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(4, (precise ? 3000 : 1920) / Math.max(1, base.width, base.height));
    const viewport = page.getViewport({ scale });
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('无法创建离屏画布');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // PDF.js 的 display 渲染按窗口帧率排队，窗口失焦时大批量扫描页容易长时间等待。
    await page.render({ canvas, viewport, intent: 'print', background: '#ffffff' }).promise;
    if (precise) return canvas.toDataURL('image/png');
    return canvas.toDataURL('image/jpeg', 0.93);
  } catch (e) {
    throw Error('第 ' + page.pageNumber + ' 页绘制失败：' + String(e));
  } finally {
    canvas.width = canvas.height = 0;
  }
}

// Import samples only a few pages. Never launch OCR or a network request during classification.
export async function inspectPdfBook(book:Book,step:(message?:string)=>Promise<void>){
 ensurePdfWorker()
 const task=await pdfTask(book)
 try{
  const pdf=await task.promise
  const rows=[]
  const meta={id:book.id,fileName:book.fileName,smart:true,math:false}
  const hit=await api().cachedPages(meta,1,1,false).catch(()=>null)
  for(const n of samplePages(pdf.numPages)){
    await step('抽样第 '+n+' 页 / '+pdf.numPages)
    const page=await pdf.getPage(n)
    try{
      const row=await inspectPage(page,await page.getTextContent())
      rows.push(row)
      // Only seed clean text-layer pages. User corrections always win.
      if(hit&&!row.scan&&!book.ocrTexts?.[n]&&row.text){
        const saved=await api().cachedPages(meta,n,n,false).catch(()=>null)
        if(saved?.key===hit.key&&!saved.pages[n]&&!saved.blank?.includes(n))await api().savePages(meta,hit.key,[{page:n,text:row.text,fast:false,scanned:false,totalPages:pdf.numPages}]).catch(()=>{})
      }
    }catch{/* a malformed sample must not stop the import */}
    finally{page.cleanup()}
  }
  if(!rows.length)throw Error('无法抽样，仍可手动预处理')
  return {kind:classifyPdf(rows),samples:rows.length,pages:pdf.numPages}
 }finally{await task.destroy().catch(()=>{})}
}
export async function countPdfPages(book:Book) {
 ensurePdfWorker();
 const hit=await api().cachedPages({id:book.id,fileName:book.fileName},1,1,false).catch(()=>null);
 if(hit?.totalPages)return hit.totalPages;
 const task=await pdfTask({fileName:book.fileName,size:hit?.size||book.size});
 try{return (await task.promise).numPages;}finally{await task.destroy();}
}

interface Options {
  checkpoint?:()=>Promise<void>;
  force?:boolean;
  output?:'plain'|'math';
  retry?:number[];
}

/** Cache pages in bounded batches. Only decode the PDF on a miss, and never
 * write automatic recognition over user-corrected text. */
export async function readPdfExamRange(
  book: Book, start:number, end:number, onProgress?:(p:BookRangeProgress)=>void,
  cancelled=()=>false, consume?:(page:number,text:string,total:number,math?:string)=>Promise<void>,
  precise=false, ranges?:number[][], options:Options={},
):Promise<BookRangeResult>{
 ensurePdfWorker();
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<1||end<start)
   throw Error('请输入有效的起止页码');
 const meta={id:book.id,fileName:book.fileName,smart:true,math:precise};
 const get=(a:number,z:number)=>api().cachedPages(meta,a,z,precise).catch(()=>null);
 const retry=new Set(options.retry);
 const check=()=>{if(cancelled())throw Error('已取消读取');};
 const firstStart=ranges?.[0]?.[0]??start;
 const firstEnd=Math.min(firstStart+31,ranges?.[0]?.[1]??end);
 const first=await get(firstStart,firstEnd);
 let task:ReturnType<typeof pdfjsLib.getDocument>|undefined;
 const open=async()=>{
   check();
   task??=await pdfTask({fileName:book.fileName,size:first?.size||book.size},cancelled);
   return task.promise;
 };
 const failedPages:number[]=[],blocks:string[]=[];
 let pagesWithText=0,ocrPages=0,cachedPages=0,emptyPages=0,done=0,unpersisted=0,mathPages=0,lastError='';
 try{
   const totalPages=first?.totalPages || (await open()).numPages;
   if(end===Number.MAX_SAFE_INTEGER)end=totalPages;
   const spans=ranges??[[start,end]];
   if(!spans.length||spans.some(([a,z])=>!Number.isSafeInteger(a)||!Number.isSafeInteger(z)||a<1||z<a||z>totalPages))throw Error('页码超出范围，全书共 '+totalPages+' 页');
   const total=spans.reduce((n,[a,z])=>n+z-a+1,0);
   for(const [a,z] of spans)for(let from=a;from<=z;from+=32){
     check();
     const last=Math.min(z,from+31);
     const cache=from===firstStart&&last===firstEnd?first:await get(from,last);
     if(first&&cache&&first.key!==cache.key)throw Error('原书已变更，请重新读取。');
     const pending:Parameters<ReturnType<typeof api>['savePages']>[2]=[];
     async function flush(){
       if(!pending.length)return;
       const rows=pending.splice(0);
       if(!cache){unpersisted+=rows.length;return;}
       try{
         const result=await api().savePages(meta,cache.key,rows);
         if(result)unpersisted+=rows.length-result.length;
       }catch {unpersisted+=rows.length;}
     }
     try {
       for(let p=from;p<=last;p++){
         check();
         await options.checkpoint?.();
         check();
         const force=options.force||retry.has(p);
         let pageText=book.ocrTexts?.[p]?.trim()||'';
         let mathText='';
         let stage:BookRangeProgress['stage']='saved';
         const progress=()=>onProgress?.({page:p,total,done,stage,cachedPages,failedPages,reason:lastError});
         if(!pageText&&!force&&(cache?.pages[p]||cache?.blank?.includes(p))){
           stage='cache';
           pageText=cache.pages[p]||'';
           mathText=cache.mathPages?.[p]||'';
           cachedPages++;
         }else if(!pageText){
           const pdf=await open();
           try{
             const page=await pdf.getPage(p);
             try{
               const tc=await page.getTextContent();
               const native=await inspectPage(page,tc,precise);
               pageText=native.text;
               stage='text';
               if(native.scan || (force && !options.retry?.length)){
                 stage='ocr';progress();check();
                 const img=await renderPageForOcr(page,precise);
                 check();
                 const res=await api().ocrImage(img,{bookId:book.id,page:p,source:precise?'math-note':'bulk',refresh:!!force});
                 if(res.ok&&res.text?.trim()){
                   pageText=res.text.trim();
                   mathText=res.mathText?.trim()||'';
                   // Keep usable, selectable formula text if the OCR environment lacks math support.
                   if(precise&&!mathText&&native.math&&!native.unreadable&&native.text.length>=pageText.length*.8)
                     pageText=native.text;
                   ocrPages++;
                 }else if(res.error?.includes('没有识别到文字')&&!native.text.trim()){
                   pageText='';
                 }else throw Error(res.error||'识别未成功');
               }
               pending.push({page:p,text:pageText,mathText,fast:stage==='ocr'&&!precise,scanned:stage==='ocr',totalPages,blank:!pageText});
               if(stage==='ocr'||pending.length>=16)await flush();
             }finally{page.cleanup();}
           }catch(e){
             check();
             failedPages.push(p);stage='failed';pageText='';mathText='';
             lastError=String(e instanceof Error?e.message:e).slice(0,170);
           }
         }
         check();
         done++;progress();
         if(mathText)mathPages++;
         const text=mathText&&(options.output==='math'||(!consume&&options.output!=='plain'))?mathText:pageText;
         if(consume)await consume(p,text,totalPages,mathText);
         if(text){if(!consume)blocks.push('【第 '+p+' 页】\n'+text);pagesWithText++;}
         else emptyPages++;
         if(done%16===0)await new Promise(r=>setTimeout(r,0));
       }
     }finally {await flush();}
   }
   return {text:blocks.join('\n\n'),totalPages,pagesWithText,ocrPages,cachedPages,emptyPages,truncated:false,failedPages,lastError,unpersisted,mathPages};
 }finally{await task?.destroy().catch(()=>{});}
}
