// Text coverage matters more than raw character count. Scanned pages often have
// a perfectly legible running title and page number, but no body text layer.
type TextFragment = {str?:string;transform?:number[]};
export function pageQuality(text:string,items:TextFragment[],height:number) {
 const chars=text.replace(/\s/g,'');
 const garbage=(text.match(/[\uFFFD\u0000\uE000-\uF8FF]/g)||[]).length;
 let body=0;
 for(const it of items) {
   const y=it.transform?.[5];
   if(y!==undefined&&y>height*.14&&y<height*.86)body+=(it.str||'').trim().length;
 }
 return {
   unreadable:chars.length===0||garbage>Math.max(2,chars.length*.06),
   sparse:chars.length<72||body<12,
   math:/[α-ωΑ-Ω∫∑∂∇√∞∏∈≤≥±∇≠=^_\u{1D400}-\u{1D7FF}]/u.test(text),
 };
}
export function compactPages(pages:number[]){
 const out:number[][]=[];
 for(const p of [...new Set(pages)].sort((a,b)=>a-b)){
  const prev=out.at(-1);
  if(prev&&p===prev[1]+1)prev[1]=p;
  else out.push([p,p]);
 }
 return out;
}
export function pageNumbers(pages:number[]){
 return compactPages(pages).map(([a,b])=>a===b?String(a):a+'–'+b).join('、');
}

export type PdfClass='文字型'|'扫描型'|'图文混合'|'公式密集'
export function classifyPdf(rows:{math:boolean;scan:boolean;text:string}[]):PdfClass{
  const scan=rows.filter(r=>r.scan).length
  const math=rows.filter(r=>r.math && (r.text.match(/[=^_∑∫≤≥≈√∏∂±∇÷×→α-ωΑ-Ω]/gu)||[]).length>=3).length
  if(!rows.length||scan===rows.length)return '扫描型'
  if(math>0&&math>=rows.length*.4)return '公式密集'
  return scan?'图文混合':'文字型'
}
export function samplePages(total:number){
 return [...new Set([1,Math.ceil(total*.18),Math.ceil(total*.42),Math.ceil(total*.66),Math.ceil(total*.85)])].filter(p=>p>0&&p<=total)
}
export function likelyHeading(text:string){
 for(const line of text.replace(/\r/g,'').split('\n').slice(0,7)){
  const title=line.replace(/\s+/g,' ').trim()
  if(title.length>72||title.length<2||/[。？！；]{1,}$|\.{4,}|…{2,}/.test(title))continue
  if(/^(?:第\s*[\d一二三四五六七八九十百零〇两]+\s*[章篇编讲单元]|chapter\s+[\dA-Z]+(?:\s|[.:：]|$)|appendix\s+[A-Z]\b|附录\s*[A-Z\d一二三四五六七八九十])/i.test(title))return {title,level:1}
  if(/^(?:第\s*[\d一二三四五六七八九十百零〇两]+\s*节|section\s+\d|§\s*\d|\d{1,3}(?:\.\d{1,3}){1,3}[\s、:：]+[\p{L}（(《【])/iu.test(title))return {title,level:2}
 }
}
export function formulaWarning(s:string){
 if(/[\uFFFD\uE000-\uF8FF]/u.test(s))return true
 if(!/[=∑∫≤≥≈√∏∂±∇÷×→α-ωΑ-Ω]|\\(frac|sqrt|begin)\b/u.test(s))return false
 const tex=s.replace(/\\[{}$]/g,'')
 return (tex.match(/{/g)||[]).length!==(tex.match(/}/g)||[]).length ||
 (tex.match(/\$/g)||[]).length%2!==0 || /[=<>]\s*(?:[?？□]|$)|[□�]/.test(tex) ||
 (tex.match(/\\begin\{/g)||[]).length!==(tex.match(/\\end\{/g)||[]).length
}
