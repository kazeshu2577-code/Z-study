import { useMemo, useState } from 'react'
import { useApp } from '../../state/store'
import { Modal } from '../../components/ui'
import { RichText } from '../../components/RichText'
import { keyOf, learningSignals, type Signal } from '../../lib/studySignals'
import { ask, jump, emit } from '../../study'
import type { Source } from '../../types'
import './knowledge51.css'

export default function Knowledge51({onClose}:{onClose:()=>void}){
 const data=useApp(s=>s.data)
 const [query,setQuery]=useState(''),[more,setMore]=useState(18)
 const rows=useMemo(()=>learningSignals(data,Date.now()),[data.papers,data.paperAttempts,data.flashcards])
 const records=useMemo(()=>{
   const result=new Map(rows.map(r=>[r.key,{row:r,notes:new Set<string>(),sources:[...(r.related||[])]}]))
   for(const n of data.notes){
     if(n.deletedAt)continue
     for(const s of n.studySources||[]){
       if(!s.topic&&!s.questionId)continue
       const key=keyOf(s,n.id)
       if(!result.has(key)){
         const row:Signal={key,title:s.topic||s.label,state:'待验证',detail:'已保存笔记，尚无作答记录',source:s,score:0,last:n.updatedAt,actionable:false}
         result.set(key,{row,notes:new Set(),sources:[]})
       }
       result.get(key)!.notes.add(n.id)
       result.get(key)!.sources.push(s)
     }
   }
   return [...result.values()]
 },[rows,data.notes])
 const filtered=records.filter(({row:r})=>[r.title,r.source?.subject,r.state,r.detail].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 function go(s:Source){onClose();jump(s)}
 function study(id:string){onClose();sessionStorage.setItem('review43',id);emit('review43')}
 return <Modal open title="知识点掌握情况" subtitle="按科目与知识点汇总本机的试卷、重练、变式和复习记录" onClose={onClose}>
 <div className="kb51 z-stack">
  <input className="input" placeholder="搜索知识点、科目或状态" value={query} onChange={e=>{setQuery(e.target.value);setMore(18)}}/>
  <small>共 {filtered.length} 项 · 记录不足时显示「待验证」。点开一项查看依据和关联资料。</small>
  {filtered.slice(0,more).map(({row:r,notes,sources})=>{
    const evidence=new Map<string,Source>(),explanations=new Set<string>()
    const linkedNotes=new Set(notes)
    for(const s of sources){
      if(s.note)linkedNotes.add(s.note)
      if(s.book)evidence.set('b:'+s.book+':'+s.location,{book:s.book,location:s.location,label:'回到教材',text:''})
      if(s.questionId&&s.attemptId){
        evidence.set('q:'+s.attemptId+s.questionId,s)
        const attempt=data.paperAttempts.find(t=>t.id===s.attemptId)
        for(const text of attempt?.reflections?.[s.questionId]||[])explanations.add(text)
      }
    }
    const cards=data.flashcards.filter(c=>r.cards?.includes(c.id)&&!c.archived)
    const sample=r.source||{label:r.title,text:cards[0]?.prompt||r.title,topic:r.title}
    return <details className="kb-item51" key={r.key}>
     <summary><div><b>{r.title}</b> <small>{r.source?.subject}</small><div>{r.detail}</div></div><span data-risk={r.actionable}>{r.state}</span></summary>
     <div className="z-stack">
     <div className="z-row">
     {[...evidence].map(([k,s])=><button key={k} className="btn sm" onClick={()=>go(s)}>{s.questionId?'查看原题 · '+s.label.slice(0,52):'教材'+(s.location?' · '+s.location:'')}</button>)}
     {[...linkedNotes].map(id=>{const n=data.notes.find(x=>x.id===id&&!x.deletedAt);return n&&<button key={id} className="btn sm" onClick={()=>go({note:id,label:n.title,text:''})}>笔记 · {n.title.slice(0,28)}</button>})}
     {cards.map((c,i)=><button key={c.id} className="btn sm" onClick={()=>study(c.id)}>复习卡 {i+1} · {c.reps} 次</button>)}
     </div>
     {[...explanations].map((t,i)=><details key={i}><summary>查看反思与解释 {i+1}</summary><RichText text={t}/></details>)}
     <div className="z-row"><button className="btn sm" onClick={()=>{onClose();ask(sample,'帮我理解「'+r.title+'」，指出常见误区。')}}>请 AI 解释</button>
     <button className="btn sm primary" onClick={()=>{onClose();emit('study:papergen',{source:{...sample,topic:r.title,text:sample.text||r.title}})}}>练习这个知识点</button></div>
     </div>
    </details>
  })}
  {filtered.length>more&&<button className="btn" onClick={()=>setMore(more+18)}>查看更多</button>}
  {!filtered.length&&<p>{query?'没有匹配的知识点。':'答完试卷、复习卡片，或在 AI 保存回答时填写知识点，这里就会出现关联记录。'}</p>}
 </div></Modal>
}