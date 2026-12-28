import {useState,useEffect} from 'react';
import type {Source} from '../../types';
import {emit,jump,say,state,update} from '../../study';
import {uid} from '../../lib/logic';
import {suggestedBlank} from '../../lib/review43';
import {useApp} from '../../state/store';
import {RichText} from '../../components/RichText';

function selected(root:Element|null){
 const selection=window.getSelection();
 if(!selection||selection.isCollapsed||!selection.rangeCount||!root?.contains(selection.anchorNode)||!root.contains(selection.focusNode))return '';
 const range=selection.getRangeAt(0).cloneRange();
 function formula(n:Node){return (n instanceof Element?n:n.parentElement)?.closest('.katex')}
 const a=formula(range.startContainer),b=formula(range.endContainer);
 if(a)range.setStartBefore(a);
 if(b)range.setEndAfter(b);
 const html=range.cloneContents();
 html.querySelectorAll('.katex').forEach(el=>{
  const raw=el.querySelector('annotation')?.textContent;
  if(raw)el.replaceWith('$'+raw+'$');
 });
 html.querySelectorAll('p,div,li,br,pre,h1,h2,h3').forEach(el=>el.after('\n'));
 return html.textContent?.trim()||selection.toString().trim();
}

function link(source?:Source){
 if(!source)return '';
 const {book,location,note,paperId,attemptId,questionId}=source;
 const caption=source.label.replace(/[\r\n\[\]]/g,' ')+(location&&!source.label.includes(location)?' · '+location:'');
 if(!book&&!note&&!paperId)return source.text?'来源 · '+caption:'';
 const ref=encodeURIComponent(JSON.stringify({book,location,note,paperId,attemptId,questionId})).replaceAll('(','%28').replaceAll(')','%29');
 return '来源 · ['+caption+'](#zstudy-origin='+ref+')';
}

export default function AnswerSave({reply,question,source,onClose}:{reply:string;question:string;source?:Source;onClose?:()=>void}){
 const [open,toggle]=useState(false),[text,set]=useState(reply),[topic,tag]=useState(source?.topic||'');
 useEffect(()=>{toggle(false);set(reply);tag(source?.topic||'')},[reply,question,source])
 const [partial,part]=useState(false);
 const active=useApp(s=>s.selectedNoteId);
 const note=useApp(s=>s.data.notes.find(n=>n.id===(active||source?.note)&&!n.deletedAt));
 const [preview,show]=useState(false);
 function start(el:HTMLElement){
  if(open)return toggle(false);
  const slice=selected(el.closest('[data-answer51]')?.querySelector('[data-content51]')||null);
  part(!!slice);set(slice||reply);show(false);toggle(true);
 }
 const origin:Source={...(source||{label:'AI 回答',text:reply}),topic:topic.trim()||undefined};
 const fragment=text.trim();
 function save(mode:'append'|'new'|'reflection'){
  if(!fragment)return;
  const content=['> 提问 · '+question.replace(/\n/g,' '),fragment,link(source)].filter(Boolean).join('\n\n');
  const reference={...origin,text:source?.text.slice(0,4000)||'',label:source?.label||question.slice(0,100)}
  if(mode==='append') {
   emit('zstudy:flush-note')
   const current=state().data.notes.find(n=>n.id===note?.id&&!n.deletedAt);
   if(!current)return say('请先选择笔记');
   if(current.content.includes(content))return say('本段已经添加过');
   update(d=>{const n=d.notes.find(t=>t.id===current.id)!;(n.studySources??=[]).push(reference);n.content+=(n.content?'\n\n---\n\n':'')+content;n.updatedAt=Date.now()});
  }else if(mode==='new'){
   const now=Date.now();
   update(d=>{d.notes.unshift({id:uid('n'),folderId:null,title:'AI · '+question.slice(0,35),content,createdAt:now,updatedAt:now,tags:['AI'],studySources:[reference]})});
  }else{
   const id=source?.questionId,attempt=state().data.paperAttempts.find(t=>t.id===source?.attemptId&&t.paperId===source?.paperId);
   if(!attempt||!id)return say('原作答已移除，请保存为笔记');
   if(attempt.reflections?.[id]?.includes(fragment))return say('本条反思已存在');
   update(d=>{const a=d.paperAttempts.find(t=>t.id===attempt.id)!;((a.reflections??={})[id]??=[]).unshift(fragment);if(origin.topic)(a.topics??={})[id]=origin.topic;a.updatedAt=Date.now()});
  }
  say(mode==='append'?'已追加到「'+note?.title+'」':mode==='new'?'已存为新笔记':'已保存本题反思，保留原解析');
  toggle(false);
 }
 function card(blank:boolean){
  const prompt=blank?suggestedBlank(fragment,question):question;
  if(!prompt)return say('请选中完整的一段文字或公式');
  onClose?.();
  emit('study:draft',{source:origin,prompt,answer:blank?'':fragment});
 }
 return <div className="z-stack" style={{width:'100%'}}>
  <div className="z-row">
    <button className="btn sm primary" aria-expanded={open} onMouseDown={e=>e.preventDefault()} onClick={e=>start(e.currentTarget)}>{open?'收起保存选项':'保存到…'}</button>
    <small>可先选中回答中的一段</small>
    {source&&(source.note||source.paperId||source.book)&&<button className="btn sm ghost" onClick={()=>{onClose?.();jump(source)}}>回到来源</button>}
  </div>
  {open&&<div className="note30 z-stack">
   <div className="row-between"><b>{partial?'已选片段':'回答全文'} · 可编辑</b><button className="btn sm ghost" onClick={()=>{set(reply);part(false)}}>恢复全文</button></div>
   <textarea className="textarea" aria-label="保存内容" value={text} rows={4} onChange={e=>set(e.target.value)}/>
   <input className="input" placeholder="知识点（可选，用于复习与错题归类）" value={topic} maxLength={55} onChange={e=>tag(e.target.value)}/>
   <div className="z-row">
    <button className="btn sm" disabled={!fragment} onClick={()=>card(false)}>编辑后制卡</button>
    <button className="btn sm" disabled={!fragment} onClick={()=>card(true)}>预览挖空卡</button>
    <button className="btn sm" disabled={!fragment} onClick={()=>save('new')}>存为新笔记</button>
    {note&&<button className="btn sm" disabled={!fragment} onClick={()=>save('append')}>追加到「{note.title.slice(0,15)||'未命名笔记'}」</button>}
    {source?.attemptId&&source.questionId&&<button className="btn sm" disabled={!fragment} onClick={()=>save('reflection')}>收入本题反思</button>}
    <button className="btn sm" disabled={!fragment} onClick={()=>{
      onClose?.()
      emit('study:papergen',{source:{...origin,label:origin.topic||question.slice(0,55)||'AI 解释',text:fragment}})
    }}>据此练习</button>
    <button className="btn sm ghost" onClick={()=>show(!preview)}>{preview?'收起预览':'检查排版'}</button>
   </div>
   {preview&&<RichText text={fragment}/>}
  </div>}
 </div>
}
