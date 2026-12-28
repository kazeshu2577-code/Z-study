import {useMemo,useState} from 'react';
import {useApp} from '../../state/store';
import {learningSignals,type Signal} from '../../lib/studySignals';
import {jump,state,emit} from '../../study';

function go(row:Signal){
 if(row.card){
  sessionStorage.setItem('review43',row.card);
  state().setView('review');
  emit('review43');
 }else if(row.source)jump(row.source);
}
export function FocusSuggestions({start,now}:{start?:(label:string)=>void;now:number}){
 const papers=useApp(s=>s.data.papers),paperAttempts=useApp(s=>s.data.paperAttempts),flashcards=useApp(s=>s.data.flashcards);
 const minute=Math.floor(now/60000);
 const rows=useMemo(()=>learningSignals({papers,paperAttempts,flashcards},minute*60000).filter(s=>s.actionable).slice(0,3),[minute,papers,paperAttempts,flashcards]);
 const [more,show]=useState(false);
 if(!rows.length)return null;
 return <section className="card pad z-stack" aria-label="今日补弱">
  <div className="row-between"><b>今日补弱</b>{rows.length>1&&<button className="btn sm ghost" aria-expanded={more} onClick={()=>show(!more)}>{more?'收起':'展开 '+rows.length+' 条'}</button>}</div>
  {rows.slice(0,more?3:1).map(r=><div key={r.key} className="z-row">
   <div style={{flex:'1 1 230px',minWidth:0,overflowWrap:'anywhere'}}><b>{r.title}</b><br/><small>{r.state} · {r.detail}</small></div>
   <button className="btn sm" onClick={()=>go(r)}>{r.card?'复习此卡':'重练此题'}</button>
   {start&&<button className="btn sm primary" onClick={()=>{emit('study:practice51','practice');start('补弱 · '+r.title);go(r)}}>练 5 分钟</button>}
  </div>)}
 </section>
}
