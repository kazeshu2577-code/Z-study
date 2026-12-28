import { useEffect, useRef, useState } from 'react';
import type { CompanionPackManifest } from '../../lib/api';
import type { Motion } from './model';
import { resolveAssetUrl, resolvePose } from './packLoader';

interface VideoStageProps {
  pack: CompanionPackManifest;
  motion: Motion;
  still: boolean;
  onPlaying: (active: boolean) => void;
}

// Keep the outgoing slot until a decoded frame replaces it. Errors unmask the live canvas.
export default function VideoStage({ pack, motion, still, onPlaying }: VideoStageProps) {
  const stage = useRef<HTMLDivElement>(null);
  const current = useRef(-1);
  const [active, setActive] = useState(-1);
  const { clip } = resolvePose(pack,motion);

  useEffect(() => {
    const slots = stage.current!.querySelectorAll('video');
    const index = current.current === 0 ? 1 : 0;
    const incoming = slots[index];
    const previous = slots[1-index];
    const choices = clip.variants?.filter(v=>v.video);
    const chosen = choices?.length ? choices[Math.floor(Math.random()*choices.length)] : clip;
    const url = resolveAssetUrl(pack, chosen.video || clip.video);
    const scale = chosen.renderScale ?? clip.renderScale ?? 1;
    const [ox,oy] = chosen.renderOffset ?? clip.renderOffset ?? [0,0];
    let disposed = false;
    let ready = false;
    let retire = 0;
    function fail(){
      if (disposed) return;
      disposed = true;
      current.current = -1;
      incoming.pause();
      previous.pause();
      setActive(-1);
      onPlaying(false);
    }
    const timeout = window.setTimeout(fail, 3800);
    function show(){
      if (disposed || ready) return;
      ready = true;
      clearTimeout(timeout);
      current.current=index;
      setActive(index);
      onPlaying(true);
      retire=window.setTimeout(()=>{
        if (!disposed) {
          previous.pause();
          previous.removeAttribute('src');
          previous.load();
        }
      },160);
    }
    incoming.muted = true;
    incoming.loop = chosen.loop ?? clip.loop ?? true;
    incoming.style.transform='translate(' + (ox*100) + '%, ' + (oy*100) + '%) scale(' + scale + ')';
    incoming.addEventListener('error',fail);
    incoming.addEventListener(still ? 'loadeddata':'playing',show);
    incoming.src=url;
    if (!still) void incoming.play().catch(fail);
    return ()=>{
      disposed=true;
      clearTimeout(timeout);
      clearTimeout(retire);
      incoming.removeEventListener('error',fail);
      incoming.removeEventListener(still ? 'loadeddata':'playing',show);
      if (!ready) incoming.pause();
      else previous.pause();
    };
  }, [clip, pack, still, onPlaying]);

  useEffect(()=>()=>onPlaying(false),[onPlaying]);
  return (
   <div ref={stage} className="whale-video-stage" aria-hidden="true">
    {[0,1].map(i=><video key={i} className={'whale-video-slot'+(i===active?' active':'')}
      playsInline muted preload="auto" />)}
   </div>
  );
}
