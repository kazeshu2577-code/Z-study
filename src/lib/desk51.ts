import { useEffect, useSyncExternalStore } from 'react';

export const deskKeys = {
 split:'分屏',float:'置顶小窗',commands:'命令',ai:'AI 助手',search:'搜索',quick:'快速笔记',date:'日期',theme:'切换主题',
};
export type Tool = keyof typeof deskKeys;
export const resumeEnabled = () => localStorage.getItem('z3.restore')==='1';
export const canResume = () => resumeEnabled() && !!localStorage.getItem('z4.tour') && !document.querySelector('.quest30');
const changed = 'zstudy:desk';
function subscribe(fn:()=>void){
 window.addEventListener(changed,fn);
 return ()=>window.removeEventListener(changed,fn);
}
const hidden = () => localStorage.getItem('z51.hidden') || '';
export function useHiddenTools(){return useSyncExternalStore(subscribe,hidden)}
export function useDeskTools(pro:boolean){
 const list=useHiddenTools()
 useEffect(()=>{document.documentElement.dataset.hiddenTools=pro?list:''},[list,pro])
}
export function setHiddenTools(list:string[]){
 localStorage.setItem('z51.hidden',list.join(' '));
 window.dispatchEvent(new Event(changed));
}
export function setResume(on:boolean){
 localStorage.setItem('z3.restore',on?'1':'0')
 if(!on) for(const key of ['z3.view','z3.book','z51.note','z51.paper','z51.position','zstudy.aiDraft51','zstudy.aiLast51','z4.tabs','z4.split','z4.side'])localStorage.removeItem(key)
}
type Position = {offset:number;start?:number;end?:number;page?:number;zoom?:number;continuous?:boolean;chunk?:number;inset?:number}
function saved():[string,Position][]{
 try{const entries=JSON.parse(localStorage.getItem('z51.position')||'[]');return Array.isArray(entries)?entries.filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&Number.isFinite(x[1]?.offset)):[]}
 catch{return []}
}
export function lastPosition(key:string){
 if(canResume())return saved().find(([name])=>name===key)?.[1]
}
export function rememberPosition(key:string,value:Position){
 if (!canResume())return
 try {localStorage.setItem('z51.position',JSON.stringify([[key,value],...saved().filter(([name])=>name!==key)].slice(0,32)))}catch{/* positions are optional */}
}
