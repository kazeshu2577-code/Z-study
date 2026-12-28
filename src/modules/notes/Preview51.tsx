import { memo,useMemo,useLayoutEffect,useRef,useState,type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { lastPosition,rememberPosition } from '../../lib/desk51'
import { previewParts,renderMarkdownWithAnchors,renderPart,type PreviewPart } from '../../lib/markdown'

const Section=memo(function Section({part,first}:{part:PreviewPart;first:boolean}){
 const ref=useRef<HTMLDivElement>(null)
 const [ready,show]=useState(first)
 useLayoutEffect(()=>{
  const el=ref.current
  if(!el || ready)return
  const reveal=()=>show(true)
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))reveal()},{root:el.closest('.qj-preview-scroll'),rootMargin:'800px 0px'})
  observer.observe(el)
  el.addEventListener('reveal51',reveal)
  return ()=>{observer.disconnect();el.removeEventListener('reveal51',reveal)}
 },[ready])
 const html=useMemo(()=>ready?renderPart(part):'',[part,ready])
 const estimate=Math.max(36,Math.min(9000,Math.ceil(part.raw.length/44)*26+part.blocks.length*9))
 return <div ref={ref} className="qj-part51" data-from={part.first} data-until={part.first+part.count} style={ready?undefined:{minHeight:estimate}} dangerouslySetInnerHTML={{__html:html}}/>
},(a,b)=>a.first===b.first&&a.part.first===b.part.first&&a.part.raw===b.part.raw&&a.part.links===b.part.links)

function revealGroup(el:HTMLElement){
 for(const node of [el.previousElementSibling,el,el.nextElementSibling])node?.dispatchEvent(new Event('reveal51'))
}
export function revealHeading(scroller:HTMLElement,id:string){
 const index=Number(id.replace('h-',''))
 const host=Array.from(scroller.querySelectorAll<HTMLElement>('.qj-part51')).find(p=>Number(p.dataset.from)<=index&&Number(p.dataset.until)>index)
 if(host)flushSync(()=>revealGroup(host))
 return scroller.querySelector<HTMLElement>('#'+id)
}

export const Preview51=memo(function Preview51({source}:{source:string}){
 const split=source.length>7500 || (source.length>1800&&source.split('$',120).length>=120)
 const parts=useMemo(()=>split?previewParts(source):[],[source,split])
 if(!split)return <div className="md-body qj-md" dangerouslySetInnerHTML={{__html:renderMarkdownWithAnchors(source)}}/>
 return <div className="md-body qj-md">{parts.map((p,i)=><Section key={i} part={p} first={i===0}/>)}</div>
})

export function useNotePosition(id:string,mode:string,editor:RefObject<HTMLTextAreaElement|null>,preview:RefObject<HTMLDivElement|null>){
 useLayoutEffect(()=>{
   const ta=editor.current, area=preview.current
   const key='n:'+id
   const pos=lastPosition(key)
   const old=lastPosition('r:'+id)
   if(pos && ta){ta.setSelectionRange(pos.start||0,pos.end||0);ta.scrollTop=pos.offset}
   let frame=0
   if(old&&area){
     const block=old.chunk!=null?area.querySelectorAll<HTMLElement>('.qj-part51')[old.chunk]:null
     if(block){
       revealGroup(block)
       frame=requestAnimationFrame(()=>{
         area.scrollTop=area.scrollTop+block.getBoundingClientRect().top-area.getBoundingClientRect().top+(old.inset||0)
       })
     }else area.scrollTop=old.offset
   }
   const save=()=>{
     if(ta)rememberPosition(key,{offset:ta.scrollTop,start:ta.selectionStart,end:ta.selectionEnd})
     if(area){
       const top=area.getBoundingClientRect().top
       const blocks=Array.from(area.querySelectorAll<HTMLElement>('.qj-part51'))
       const chunk=blocks.findIndex(x=>x.getBoundingClientRect().bottom>top)
       const block=blocks[chunk]
       rememberPosition('r:'+id,{offset:area.scrollTop,...(block?{chunk,inset:top-block.getBoundingClientRect().top}:{})})
     }
   }
   let timer=0
   const changed=()=>{window.clearTimeout(timer);timer=window.setTimeout(save,450)}
   ta?.addEventListener('scroll',changed)
   ta?.addEventListener('select',changed)
   area?.addEventListener('scroll',changed)
   window.addEventListener('pagehide',save)
   return ()=>{cancelAnimationFrame(frame);window.clearTimeout(timer);save();ta?.removeEventListener('scroll',changed);ta?.removeEventListener('select',changed);area?.removeEventListener('scroll',changed);window.removeEventListener('pagehide',save)}
 },[id,mode])
}
