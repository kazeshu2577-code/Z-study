import type {Data,ExamPaper,PaperAttempt,PaperQuestion,Source} from '../types';
import {isObjectiveQuestion} from '../exams';
export function questionSource(p:ExamPaper,q:PaperQuestion,a:PaperAttempt):Source{
 const location=q.origin?.location||p.sourceLocation?.split(/[-–]/)[0];
 const number=p.questions.findIndex(t=>t.id===q.id)+1;
 return {paperId:p.id,attemptId:a.id,questionId:q.id,topic:a.topics?.[q.id]||q.origin?.topic,
 label:p.title+' · 第 '+number+' 题'+(q.origin?.label?' · '+q.origin.label:''),
 text:[q.stem,...(q.options||[]).map((t,i)=>String.fromCharCode(65+i)+'. '+t),'我的作答 '+(a.answers[q.id]||'未作答'),'参考答案 '+q.answer,q.explanation].filter(Boolean).join('\n'),
 book:q.origin?.book||p.sourceBookId,note:q.origin?.note||p.sourceNoteId,location,subject:p.subject||q.origin?.subject};
}
// A later paper can reuse a question ID with a different stem or answer.
const questionKey = (p: ExamPaper, q: PaperQuestion) =>
  JSON.stringify([p.id, q.id, q.stem, q.answer, q.options]);
export function mistakesOf(d:Pick<Data,'papers'|'paperAttempts'>){
 const groups=new Map<string,{p:ExamPaper;q:PaperQuestion;log:PaperAttempt[];key:string}>();
 const papers=new Map(d.papers.map(p=>[p.id,p]));
 for(const a of [...d.paperAttempts].sort((x,y)=>y.submittedAt-x.submittedAt)){
  const p=a.snapshot||papers.get(a.paperId);
  if(!p)continue;
  for(const q of p.questions){
   if((a.scores[q.id]??q.score)>=q.score)continue;
   if(!isObjectiveQuestion(q)&&!a.answers[q.id]?.trim())continue;
   const key=questionKey(p,q);
   if(!groups.has(key))groups.set(key,{p,q,log:[],key});
   groups.get(key)!.log.push(a);
  }
 }
 return Array.from(groups.values());
}
export type Signal={key:string;related?:Source[];cards?:string[];title:string;detail:string;state:string;card?:string;source?:Source;score:number;last:number;actionable:boolean};
const short=(s:string)=>s.replace(/\s+/g,' ').trim().slice(0,55);
const clean=(x?:string)=>x?.normalize('NFKC').trim().toLocaleLowerCase()||''
export const keyOf=(s:Source|undefined,id:string)=>s?.topic?.trim()?JSON.stringify(['topic',clean(s.subject),clean(s.topic)]):s?.questionId?JSON.stringify(['question',s.paperId,s.questionId]):id;
export function learningSignals(d:Pick<Data,'papers'|'paperAttempts'|'flashcards'>,now:number){
 const items:Signal[]=[];
 const passed=new Map<string,{count:number;last:number;source:Source;title:string}>()
 const papers=new Map(d.papers.map(p=>[p.id,p]))
 const successes = new Map<string, Map<string, number>>();
 for(const a of d.paperAttempts){
  const p=a.snapshot||papers.get(a.paperId)
  if(!p)continue
  for(const q of p.questions){
    if(!(q.score>0&&a.scores[q.id]>=q.score))continue
    const identity = questionKey(p,q);
    const correct = successes.get(identity) ?? new Map<string, number>();
    correct.set(a.id, a.submittedAt);
    successes.set(identity, correct);
    const topic=a.topics?.[q.id]||q.origin?.topic
    if(!topic)continue
    const key=keyOf({topic,label:'',text:'',subject:p.subject||q.origin?.subject},'')
    const previous=passed.get(key)
    if(!previous||previous.last<a.submittedAt)passed.set(key,{source:questionSource(p,q,a),title:short(topic),last:a.submittedAt,count:(previous?.count||0)+1})
    else previous.count++
  }
 }
 for(const {p,q,log,key} of mistakesOf(d)){
  const a=log[0],r=a.retries?.[q.id],tag=a.reasons?.[q.id];
  const source=questionSource(p,q,a);
  source.topic=log.map(x=>x.topics?.[q.id]).find(Boolean)||source.topic;
  const variants=log.flatMap(x=>x.variants?.[q.id]||[]).sort((x,y)=>y.at-x.at);
  const last=variants[0];
  const bad=last&&!last.correct&&last.at>=(r?.last||0);
  const mastered=!!r?.mastered&&!bad;
  const validated=!!last?.correct&&last.at>=(r?.last||0)&&new Set(variants.filter(x=>x.correct).map(x=>x.stem)).size>=2;
  const lastFailure = Math.max(a.submittedAt, variants.find(v => !v.correct)?.at || 0, r && !(r.streak ?? r.correct) ? r.last : 0);
  const later = [...(successes.get(key)?.values() ?? [])].filter(at => at > lastFailure);
  const stable = later.length >= 2;
  const state = mastered ? '已掌握' : validated ? '变式通过' : stable ? '较稳定'
    : later.length ? '待验证' : bad ? '待巩固' : log.length + (r?.count || 0) + variants.length < 2 ? '待验证' : '待巩固';
  const reasons = ['失分 '+log.length+' 次', tag, r?.count?'重练 '+r.correct+'/'+r.count:'',
    variants.length?'变式 '+variants.filter(x=>x.correct).length+'/'+variants.length:'',
    later.length ? '此后同题答对 '+later.length+' 次' : a.maxScore>0 && a.totalScore/a.maxScore<.6 ? '该卷低于 60%' : ''];
  const id=keyOf(source,JSON.stringify(['question',p.id,q.id]));
  const weight = (bad?8:0) + Math.min(6,log.length*2) + (a.maxScore && a.totalScore/a.maxScore<.6?2:0) + (r?.count&&!r.correct?2:0);
  items.push({key:id,title:short(source.topic||q.stem),source,detail:reasons.filter(Boolean).join(' · '),state,
    score: stable ? 0 : later.length ? Math.max(1, Math.floor(weight / 2)) : weight,
    last: later.reduce((t,at)=>Math.max(t,at),Math.max(last?.at||0,r?.last||0,a.submittedAt)),
    actionable:!mastered&&!validated&&!stable});
 }
 for(const [key,v] of passed){
   items.push({key,title:v.title,source:v.source,last:v.last,score:0,actionable:false,state:v.count<2?'待验证':'较稳定',detail:'试卷答对 '+v.count+' 次'})
 }
 for(const c of d.flashcards){
  if(c.archived||(!c.lapses&&!c.source?.topic&&!c.reps))continue;
  const late=Math.floor((now-c.dueAt)/86400000);
  const key=keyOf(c.source,'card:'+c.id);
  const state=c.reps<2?'待验证':c.lapses>=2&&late>=0?'待巩固':c.reps>=3&&c.intervalDays>=7&&late<0?'较稳定':'复习中';
  items.push({key,title:short(c.source?.topic||c.prompt),source:c.source,detail:'复习 '+c.reps+' 次 · 遗忘 '+c.lapses+' 次'+(late>0?' · 逾期 '+late+' 天':late===0?' · 今天到期':''),state,card:c.id,score:Math.min(6,c.lapses*2)+Math.max(0,Math.min(3,late)),last:c.updatedAt,actionable:late>=0&&(c.lapses>=2||late>0)});
 }
 const ordered=items.sort((a,b)=>Number(b.actionable)-Number(a.actionable)||b.score-a.score||b.last-a.last);
 const byKey=new Map<string,Signal>();
 for(const row of ordered){
  const current=byKey.get(row.key);
  if(!current)byKey.set(row.key,{...row,cards:row.card?[row.card]:[],related:row.source?[row.source]:[]});
  else{
    if(row.source)current.related!.push(row.source)
    current.last = Math.max(current.last, row.last);
    if(row.card)current.cards!.push(row.card)
    if(current.detail.length<90&&!current.detail.includes(row.detail))current.detail+=' · '+row.detail
    if(!current.actionable&&row.state==='待巩固')current.state='待巩固'
    if(current.actionable&&current.state==='待验证'&&row.actionable)current.state='待巩固'
  }
 }
 return [...byKey.values()];
}
export function parseVariant(reply:string,original:string){
 const v=JSON.parse(reply.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));
 if(typeof v?.stem!=='string'||v.stem.trim().length<3||v.stem.trim()===original.trim()||typeof v.explanation!=='string'||!v.explanation.trim()||typeof v.answer!=='string'||!/^[A-D]$/.test(v.answer)||!Array.isArray(v.options)||v.options.length!==4||!v.options.every((s:unknown)=>typeof s==='string'&&s.trim())||new Set(v.options.map((s:string)=>s.trim())).size<4)throw Error('变式题格式不完整或与原题重复，请重新生成。');
 return {stem:v.stem as string,options:v.options as string[],answer:v.answer as string,explanation:v.explanation as string};
}
