import {useState} from 'react';
import {RichText} from '../../components/RichText';
import {chat4,endpoint} from '../../lib/jobs4';
import {parseVariant} from '../../lib/studySignals';
import {update,say} from '../../study';
import type {Source,PaperAttempt} from '../../types';

export function VerifyVariant({source,attempt,original}:{source:Source;attempt:PaperAttempt;original:string}){
 const [item,set]=useState<ReturnType<typeof parseVariant>>(),[answer,select]=useState(''),[busy,wait]=useState(false),[error,fail]=useState('');
 const id=source.questionId!;
 const previous=attempt.variants?.[id]||[];
 async function generate(){
  if(busy)return;
  wait(true);fail('');
  try{
   const raw=await chat4('围绕同一知识点，改变情境和数值出一道全新的四选一题，只有一个选项正确。严格用 JSON，形如 {"stem":"新题干","options":["内容1","内容2","内容3","内容4"],"answer":"B","explanation":"解题验证"}，不要附加文字。选项不要标字母，公式用 Markdown，注意 JSON 字符转义。',source.text.slice(0,6500));
   const v=parseVariant(raw,original);
   if(previous.some(x=>x.stem===v.stem))throw Error('这道变式已经做过，请重新生成。');
   set(v);select('');
  }catch(e){fail(e instanceof SyntaxError?'AI 返回格式不完整，请重新生成。':String((e as Error)?.message||e))}
  finally{wait(false)}
 }
 function submit(v:string){
  if(!item||answer)return;
  const row={stem:item.stem,answer:item.answer+' · '+item.options[item.answer.charCodeAt(0)-65],response:v+' · '+item.options[v.charCodeAt(0)-65],correct:v===item.answer,explanation:item.explanation,at:Date.now()};
  update(d=>{
   const a=d.paperAttempts.find(t=>t.id===attempt.id);
   if(!a)return;
   const list=((a.variants??={})[id]??=[]);
   if(list.some(x=>x.stem===row.stem))return;
   list.unshift(row);
   a.updatedAt=row.at;
  });
  window.dispatchEvent(new CustomEvent('study:practice51',{detail:row.correct?'correct':'miss'}))
  select(v);say(row.correct?'变式通过，请核对 AI 解析':'已记录，试着找出误区');
 }
 return <details>
  <summary>变式验证 · {previous.length?previous.filter(x=>x.correct).length+'/'+previous.length:'待验证'}</summary>
  <div className="z-stack">
   <small>生成时仅将这一题的题干、作答和参考解析发送到 {endpoint()}。AI 判定仅作参考，不会改动原卷分数。</small>
   <button className="btn sm" disabled={busy} onClick={()=>void generate()}>{busy?'正在出题…':item?'换一道变式':'生成并独立作答'}</button>
   {error&&<div role="alert">{error}</div>}
   {item&&<div className="z-tile z-stack">
    <RichText text={item.stem}/>
    {item.options.map((o,i)=>{const k='ABCD'[i];return <button key={k} className="btn" style={{whiteSpace:'normal',height:'auto',textAlign:'left'}} disabled={!!answer||busy} onClick={()=>submit(k)}>{k}. <RichText text={o} inline/></button>})}
    {answer&&<><b>{answer===item.answer?'答对了':'再想一想'} · 你的选择 {answer} · 参考 {item.answer}</b><RichText text={item.explanation}/></>}
   </div>}
   {previous.map(x=><details key={x.at}><summary>{x.correct?'通过':'待巩固'} · {new Date(x.at).toLocaleString()}</summary>
    <RichText text={x.stem}/><RichText text={'作答 '+x.response+'  ·  参考 '+x.answer}/><RichText text={x.explanation}/>
    <button className="btn sm ghost" onClick={()=>update(d=>{const a=d.paperAttempts.find(t=>t.id===attempt.id);if(a?.variants){a.variants[id]=a.variants[id].filter(t=>t.at!==x.at);a.updatedAt=Date.now()}})}>排除此记录</button>
   </details>)}
  </div>
 </details>
}
