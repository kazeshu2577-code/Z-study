import type { Data, Flashcard } from '../types';
type Mark = {start:number;end:number;id:string;value:string;math:boolean};
function marks(text:string){
 const out:Mark[]=[];
 const marker=/\{\{c([1-9]\d*)::/gi;
 const formulas=mathRanges(text);
 for(let match; (match=marker.exec(text));){
  let depth=0;
  for(let i=marker.lastIndex;i<text.length;i++){
   const ch=text[i];
   if(ch==='\\'){ i++; continue }
   if(ch==='{') depth++;
   if(ch!=='}')continue;
   if(depth){depth--;continue}
   if(text[i+1]==='}'){
    const value=text.slice(marker.lastIndex,i);
    if(value.trim()&&!/\{\{c\d+::/i.test(value))out.push({id:match[1],value,start:match.index,end:i+2,math:formulas.some(([l,r])=>l<match.index&&i+2<r)});
    marker.lastIndex=i+2;
   }
   break
  }
 }
 return out;
}
function mathRanges(text:string){
 const re=/(?<!\\)\$\$[\s\S]+?(?<!\\)\$\$|(?<!\\)\$(?!\$)(?:\\\$|[^$\n])+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]/g;
 return Array.from(text.matchAll(re),m=>[m.index!,m.index!+m[0].length] as const);
}
export function clozeCards(text:string,explanation:string){
 const holes=marks(text);
 const render=(id:string,show:boolean)=>{
  let s='',at=0;
  for(const h of holes){
   s+=text.slice(at,h.start);
   if(h.id!==id)s+=h.value;
   else if(!show)s+=h.math?'\\boxed{\\;?\\;}':'【　】';
   else s+=h.math||mathRanges(h.value).length?h.value:'**'+h.value+'**';
   at=h.end;
  }
  return s+text.slice(at);
 };
 return [...new Set(holes.map(h=>h.id))].map(id=>({prompt:render(id,false),answer:render(id,true)+(explanation.trim()?'\n\n'+explanation.trim():'')}));
}
export type HoleMode='selection'|'formula'|'variable'|'step';
export function makeBlank(text:string,mode:HoleMode,start=0,end=0){
 const ranges=mathRanges(text);
 const math=ranges.find(([l,r])=>l<=start&&r>=end);
 if(mode==='formula'){
  const range=math||ranges.find(([l])=>l>=start)||ranges[0];
  if(!range)return '';
  [start,end]=range;
 }else if(mode==='step'){
  start=text.lastIndexOf('\n',Math.max(0,start-1))+1;
  const e=text.indexOf('\n',end);
  end=e<0?text.length:e;
  for(const [l,r] of ranges)if(l<end&&r>start){start=Math.min(l,start);end=Math.max(r,end)}
 }else if(mode==='variable'&&end===start){
  const range=math||ranges[0];
  if(!range)return '';
  const [l,r]=range;
  const first=Array.from(text.slice(l,r).matchAll(/\\[a-zA-Z]+|[A-Za-zα-ωΑ-Ω]/g)).filter(m=>!m[0].startsWith('\\')||/^\\(?:alpha|beta|gamma|delta|theta|lambda|pi|mu|rho|omega|sigma|phi|eta|nu|tau|epsilon|xi|zeta|chi|psi|kappa|vartheta|varepsilon)$/i.test(m[0]));
  const m=first.find(m=>l+m.index!>=start)||first[0];
  if(!m)return '';
  start=l+m.index!;end=start+m[0].length;
 }
 const raw=text.slice(start,end),value=raw.trim();
 if(!value||/\{\{c\d+::/i.test(value))return '';
 start+=raw.indexOf(value);end=start+value.length;
 if(mode==='variable'&&!/^(?:\\[a-zA-Z]+|[a-zA-Zα-ωΑ-Ω])(?:[_^](?:\{[^{}]+\}|\w))?$/u.test(value))return '';
 if(ranges.some(([l,r])=>(start>l&&start<r)!==(end>l&&end<r)))return '';
 const holes=marks(text);
 if(holes.some(h=>h.start<end&&h.end>start))return '';
 const i=holes.reduce((n,h)=>Math.max(n,+h.id),0)+1;
 const result=text.slice(0,start)+'{{c'+i+'::'+value+'}}'+text.slice(end);
 return marks(result).length===holes.length+1?result:'';
}
export function suggestedBlank(text:string,question:string){
 const prompt=question.trim().slice(0,200);
 if(marks(text).length)return text;
 const formula=makeBlank(text,'formula');
 if(formula)return (prompt?prompt+'\n\n':'')+formula;
 const term=/\*\*([^\n*]{1,80})\*\*/.exec(text);
 if(term)return makeBlank(text,'selection',term.index,term.index+term[0].length).replace('::**','::').replace('**}}','}}');
 const first=/[^\n。！？]{1,160}/u.exec(text);
 return (prompt?prompt+'\n\n':'')+(first?makeBlank(text,'selection',first.index,first.index+first[0].length):'');
}
export function limitQueue(queue: Flashcard[], logs: Data['reviews'], today: number, limits: number[]) {
  if (!limits.some(Boolean)) return queue;
  const introduced = new Set<string>(),
    prior = new Set<string>(),
    reviewed = new Set<string>();
  for (const l of logs) if (l.at < today) prior.add(l.card);
  for (const l of logs) if (l.at >= today) (prior.has(l.card) ? reviewed : introduced).add(l.card);
  return queue.filter((c) => {
    if (introduced.has(c.id) || reviewed.has(c.id)) return true;
    const i = c.reps > 0 ? 1 : 0,
      seen = i ? reviewed : introduced;
    if (limits[i] && seen.size >= limits[i]) return false;
    seen.add(c.id);
    return true;
  });
}
