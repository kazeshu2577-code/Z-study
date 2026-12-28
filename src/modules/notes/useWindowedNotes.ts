import {useLayoutEffect,useRef,useState,type KeyboardEvent} from 'react'
import type {Note} from '../../types'

// Keep one screen of overscan in both directions. A fixed slot also makes jumps deterministic after a filter change.
export function useWindowedNotes(notes: Note[],activeId:string|null,trash:boolean,query:string){
 const list=useRef<HTMLDivElement>(null)
 const virtual=notes.length>200
 const row=trash?148:118
 const [bounds,set]=useState({top:0,rows:16})
 const start=virtual?Math.min(Math.max(0,notes.length-bounds.rows),Math.max(0,bounds.top-6)):0
 const end=virtual?Math.min(notes.length,start+bounds.rows):notes.length
 const current=notes.findIndex(n=>n.id===activeId)
 useLayoutEffect(()=>{
   const el=list.current
   if(!virtual||!el)return
   let frame=0
   function measure(){
     if(!el)return
     const top=Math.max(0,Math.floor(el.scrollTop/row))
     const rows=Math.ceil(el.clientHeight/row)+14
     set(old=>old.top===top&&old.rows===rows?old:{top,rows})
   }
   function onScroll(){cancelAnimationFrame(frame);frame=requestAnimationFrame(measure)}
   const ro=new ResizeObserver(measure)
   ro.observe(el)
   el.addEventListener('scroll',onScroll,{passive:true})
   measure()
   return ()=>{cancelAnimationFrame(frame);ro.disconnect();el.removeEventListener('scroll',onScroll)}
 },[row,virtual])
 useLayoutEffect(()=>{
   const el=list.current
   if(!el)return
   if(current<0 || query){el.scrollTop=0;return}
   if(!virtual)return
   if(current*row<el.scrollTop||(current+1)*row>el.scrollTop+el.clientHeight)el.scrollTop=Math.max(0,current*row-(el.clientHeight-row)/2)
 },[virtual,current,row,query,activeId])
 function onKeyDown(event:KeyboardEvent){
   if(event.altKey||event.ctrlKey||event.metaKey||!virtual)return
   const node=(event.target as HTMLElement).closest<HTMLElement>('[aria-posinset]')
   if(!node)return
   const i=Number(node.getAttribute('aria-posinset'))-1
   const k=event.key
   const target=k==='Home'?0:k==='End'?notes.length-1:k==='ArrowDown'?i+1:k==='ArrowUp'?i-1:-1
   if(target<0||target>=notes.length)return
   event.preventDefault()
   const el=list.current!
   if(target*row<el.scrollTop||(target+1)*row>el.scrollTop+el.clientHeight)el.scrollTop=target*row-el.clientHeight/2
   set(old=>({...old,top:Math.floor(el.scrollTop/row)}))
   requestAnimationFrame(()=>el.querySelector<HTMLButtonElement>('[aria-posinset="'+(target+1)+'"] .qj-note-main')?.focus({preventScroll:true}))
 }
 return {list,start,visible:virtual?notes.slice(start,end):notes,virtual,before:start*row,after:(notes.length-end)*row,row,onKeyDown}
}