import {useState,useSyncExternalStore} from 'react';
import {Layers3} from 'lucide-react';
import type {Book} from '../../types';
import {Modal} from '../../components/ui';
import {job,control,useJobs,read4,write4,fail4} from '../../lib/jobs4';
import {readPdfExamRange} from '../../lib/bookExamText';
import {ranges4} from '../../lib/pages4';
import {compactPages,pageNumbers} from '../../lib/pdfQuality';
import {useApp} from '../../state/store';
import './preparePdf.css';

type Report={
 range:string;
 precise:boolean;
 done:number;
 total:number;
 pages:number;
 cached:number;
 failed:number[];
 message:string;
 warnings?:number[];
 titles?:number;
 indexNote?:string;
};
const reports=new Map<string,Report>();
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)};}
function publish(key:string,next:Report,save:boolean){
 reports.set(key,next);
 if(save)try{write4(key,next)}catch{/* Page cache still survives if preferences are full. */}
 listeners.forEach(fn=>fn());
}

export function PreparePdf({book,count,page}:{book:Book;count:number;page:number}){
 const [open,show]=useState(false);
 const key='prep51.'+book.id+'.'+book.fileName;
 const label='教材预处理 · '+book.title+' · '+book.id.slice(-5);
 const current=useJobs().find(t=>t.name===label&&['暂停','等待','进行中'].includes(t.status));
 const initial=useState(()=>read4<Report|null>(key,null))[0];
 const report=useSyncExternalStore(subscribe,()=>reports.get(key)??initial);
 const [range,setRange]=useState(report?.range||'');
 const [precise,quality]=useState(report?.precise??(book.pdfProfile51?.kind==='公式密集'));
 const [semantic,configure]=useState(()=>read4('localIndex51',true));
 const [error,warn]=useState('');
 const same=report&&report.range===range&&report.precise===precise;
 const toast=useApp(s=>s.toast);
 async function run(retry=false){
  if(current)return;
  warn('');
  const active=useApp.getState().data.books.find(b=>b.id===book.id&&!b.deletedAt);
  if(!active)return;
  let spans:number[][];
  try{
   spans=retry&&report?compactPages(report.failed):range.trim()?ranges4(range):[[1,count]];
   if(!spans.length||spans.some(([,z])=>z>count))throw Error('请选择 1 到 '+count+' 页之间的范围');
  }catch(e){warn(fail4(e));return;}
  const total=spans.reduce((sum,[a,z])=>sum+z-a+1,0);
  let failed=retry&&report?new Set(report.failed):new Set<number>();
  let last:Report={range,precise,total,done:0,pages:0,cached:0,failed:[...failed],message:'等待处理'};
  publish(key,last,true);
  try{
   const result=await job(label,async step=>{
    let detail='',lastTick=0;
    const index=await import('../../lib/library4').then(m=>m.prepareIndex(active,step)).catch(()=>undefined)
    let available=!!index
    const result=await readPdfExamRange(active,spans[0][0],spans.at(-1)![1],p=>{
      if(p.stage==='failed')failed.add(p.page);
      else if(p.stage!=='ocr'||p.done>last.done)failed.delete(p.page);
      const message='第 '+p.page+' 页 · '+(p.stage==='ocr'?'本机识别':'整理文字');
      detail=message+' · '+p.done+' / '+p.total;
      const now=performance.now();
      const save=p.done%16===0||p.stage==='failed'||p.done===p.total;
      if(now-lastTick<140&&!save&&p.stage!=='ocr')return;
      lastTick=now;
      last={...last,done:p.done,cached:p.cachedPages,failed:[...failed],message};
      publish(key,last,save);
    },()=>!useApp.getState().data.books.some(b=>b.id===book.id&&!b.deletedAt),async(n,text,_total,math)=>{
      if(text)last={...last,pages:last.pages+1};
      if(index&&available&&!failed.has(n))await index.push(n,text,math).catch(()=>{available=false})
    },precise,spans,{retry:retry?report?.failed:undefined,checkpoint:async()=>{await step(detail||undefined);detail='';}}).finally(async()=>{await index?.flush().catch(()=>{available=false})});
    if(index&&available){
      const {warnings,titles,changed}=index.summary()
      last={...last,warnings,titles,message:'全文索引已更新',indexNote:'已建立全文索引'}
      const full=changed?'已更新全文索引':'已复用全文索引'
      last.indexNote=full
      if(semantic && last.pages){
        publish(key,{...last,message:'正在检查并补齐本机语义索引…'},true)
        const {ready,added}=await index.vectors()
        last.indexNote=full+(ready
          ? (added?'，新增 '+added+' 段语义向量':'，语义索引已就绪')
          : '，语义未完成。可重新预处理或在导师中更新本地索引')
      }
    }else last.indexNote='索引不可用，可在导师中重建'
    return result;
   });
   const message=(retry?'重试完成':'处理完成')+' · '+result.pagesWithText+' 页有文字'+
     (result.mathPages?' · '+result.mathPages+' 页保留公式':'')+
     (result.emptyPages>result.failedPages.length?' · '+(result.emptyPages-result.failedPages.length)+' 页无文字':'')+
     (result.unpersisted?' · '+result.unpersisted+' 页未写入缓存，请检查磁盘空间':'')+
     (result.lastError?' · '+result.lastError:'');
   publish(key,{...last,failed:result.failedPages,message},true);
   window.dispatchEvent(new CustomEvent('zs:pdf-cache-ready',{detail:book.id}));
   toast('教材预处理完成'+(result.failedPages.length?'，'+result.failedPages.length+' 页可重试':result.unpersisted?'，部分页未保存':''),result.failedPages.length||result.unpersisted?'warning':'success');
  }catch(e){
   publish(key,{...last,failed:[...failed],message:fail4(e)+' · 继续时会复用已保存的页'},true);
  }
 }
 return <>
   <button type="button" className="qj-fit-btn" title="智能预处理 · 在本机提取教材文字与公式，之后可重复使用" aria-label="智能预处理" onClick={()=>show(true)}>
    <Layers3 size={15}/><span className="qj-fit-label">{current?(current.status==='暂停'?'预处理已暂停':'预处理 '+(report?.done||0)+'/'+(report?.total||count)):'智能预处理'}</span>
   </button>
   <Modal open={open} onClose={()=>show(false)} title="智能预处理" subtitle={book.title+' · 共 '+count+' 页'} icon={<Layers3 size={18}/>}>
    <div className="prep51">
     <p>优先读取你校对过的文字，扫描页在本机识别。结果可由出卷、目录、书内搜索、朗读和导师建索引时复用。</p>
     {book.pdfProfile51&&<small>本地抽样 {book.pdfProfile51.samples} 页 · {book.pdfProfile51.kind}，实际按每一页判断</small>}
     <div className="prep51-line">
      <label htmlFor="prep51-pages">处理范围</label>
      <button className="btn sm" disabled={!!current} onClick={()=>setRange('')}>全书</button>
      <button className="btn sm" disabled={!!current} onClick={()=>setRange(String(page))}>本页</button>
      <button className="btn sm" disabled={!!current} onClick={()=>setRange(page+'-'+Math.min(page+29,count))}>从本页起 30 页</button>
     </div>
     <input id="prep51-pages" className="input" placeholder="留空处理全书，或输入 1-8, 16, 22-28" value={range} onChange={e=>{setRange(e.target.value);warn('')}} disabled={!!current}/>
     <label className="prep51-line"><input type="checkbox" checked={precise} disabled={!!current} onChange={e=>quality(e.currentTarget.checked)}/>公式精读</label>
     <p>精读耗时更长。已安装公式识别组件时可保留数学排版，未安装时使用普通文字。原书不会被修改。</p>
     <label className="prep51-line"><input type="checkbox" checked={semantic} disabled={!!current} onChange={e=>{configure(e.target.checked);write4('localIndex51',e.target.checked)}}/>检查并补齐导师语义索引（仅本机，已有向量会复用）</label>
     {report&&same&&<section role="status">
       <div className="prep51-line"><strong>{current?.status||'上次进度'}</strong><span>{report.done} / {report.total} 页</span><span>复用 {report.cached} 页</span></div>
       <progress value={report.done} max={report.total}/>
       <p>{report.message}</p>
       {report.indexNote&&<small>{report.indexNote}{report.titles?' · 发现 '+report.titles+' 个候选标题，可在智能目录中查看':''}</small>}
       {!!report.warnings?.length&&<div className="prep51-issue">公式或字符可能不完整，建议核对第 {pageNumbers(report.warnings.slice(0,60))} 页{report.warnings.length>60?'等 '+report.warnings.length+' 页':''}。<button className="btn sm" disabled={!!current} onClick={()=>{setRange(compactPages(report.warnings!).map(([a,z])=>a===z?a:a+'-'+z).join(','));quality(true)}}>选中这些页精读</button></div>}
       {!!report.failed.length&&<p className="prep51-issue">失败 {report.failed.length} 页 · {pageNumbers(report.failed)}</p>}
     </section>}
     {error&&<p role="alert">{error}</p>}
     <div className="prep51-line">
       {current?<><button className="btn primary" disabled={current.status==='等待'} onClick={()=>control(current)}>{current.status==='暂停'?'继续':'暂停'}</button>
       <button className="btn" onClick={()=>control(current,true)}>取消</button></>:<>
       <button className="btn primary" onClick={()=>void run()}>{same&&report.done<report.total?'继续预处理':'开始预处理'}</button>
       {same&&!!report.failed.length&&<button className="btn" onClick={()=>void run(true)}>仅重试失败页</button>}</>}
       <button className="btn" onClick={()=>show(false)}>{current?'转到后台':'关闭'}</button>
     </div>
     {current&&<p>暂停或取消在当前页处理结束后生效。关闭窗口后任务会在应用内继续。</p>}
    </div>
   </Modal>
 </>
}
