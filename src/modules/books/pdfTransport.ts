import * as pdfjs from 'pdfjs-dist';
import {bookUrl} from '../../lib/api';
import {readBookBytes} from './io';

const common = {
  wasmUrl:'qj://lib/pdfjs/wasm/',
  cMapUrl:'qj://lib/pdfjs/cmaps/',
  cMapPacked:true,
  standardFontDataUrl:'qj://lib/pdfjs/standard_fonts/',
};
const chunk=512*1024;

// PDF.js only auto-detects HTTP ranges. Bridge the existing local qj://media
// byte-range handler explicitly and retain the full-file fallback for older hosts.
export async function pdfTask(book:{fileName:string;size:number},stop:()=>boolean=()=>false){
  const {fileName,size}=book;
  const abort=new AbortController();
  let length=size;
  const range=async(begin:number,end:number)=>{
    const res=await fetch(bookUrl(fileName),{signal:abort.signal,headers:{Range:'bytes='+begin+'-'+(end-1)}});
    if(res.status!==206)throw Error('该文件无法分段读取');
    const total=Number(res.headers.get('Content-Range')?.split('/')[1]);
    if(!begin&&Number.isSafeInteger(total)&&total>0)length=total;
    const data=new Uint8Array(await res.arrayBuffer());
    if(data.byteLength!==end-begin)throw Error('PDF 分段长度不符');
    return data;
  };
  if(Number.isSafeInteger(size)&&size>chunk*2){
    const first=await range(0,chunk).catch(()=>null);
    if(stop())throw Error('已取消读取');
    if(first){
      let full:Promise<ArrayBuffer>|undefined;
      class Transport extends pdfjs.PDFDataRangeTransport{
        requestDataRange(begin:number,end:number){
          const send=(bytes:Uint8Array)=>{if(!abort.signal.aborted)this.onDataRange(begin,bytes)};
          void range(begin,end).catch(async()=>{
            if(abort.signal.aborted)throw Error('已取消');
            const data=await (full??=readBookBytes(fileName));
            return new Uint8Array(data.slice(begin,end));
          }).then(send,()=>{if(!abort.signal.aborted)void task.destroy().catch(()=>{});});
        }
        abort(){abort.abort();full=undefined;}
      }
      const task=pdfjs.getDocument({...common,range:new Transport(length,first),rangeChunkSize:chunk,disableStream:true,disableAutoFetch:true});
      return task;
    }
  }
  const data=new Uint8Array(await readBookBytes(fileName));
  if(stop())throw Error('已取消读取');
  return pdfjs.getDocument({...common,data});
}
