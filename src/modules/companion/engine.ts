import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../../state/store';
import { useJobs } from '../../lib/jobs4';
import { api } from '../../lib/api';
import { ymd } from '../../lib/logic';
import { nightKey, response, type Pref, type Motion, type Reaction } from './model';

const avoid = '.paper-exam-bar,.qj-pdf-area-layer,.qj-pdf-area-box,.quest30';
export function useEnvironment() {
  const [visible, show] = useState(!document.hidden);
  const [blocked, block] = useState(false);
  const [working, work] = useState(false);
  useEffect(() => {
    let active = true,
      requests = 0;
    const update = () => show(active && !document.hidden);
    const off = api().visible4((v) => {
      active = v;
      update();
    });
    const begin = () => {
      if (++requests === 1) work(true);
    };
    const end = () => {
      requests = Math.max(0, requests - 1);
      if (!requests) work(false);
    };
    const inspect = () => block(!!document.fullscreenElement || !!document.querySelector(avoid));
    const observer = new MutationObserver((records) => {
      for (const r of records)
        for (const list of [r.addedNodes, r.removedNodes])
          for (const n of list) {
            if (n instanceof Element && (n.matches(avoid) || n.querySelector(avoid))) {
              inspect();
              return;
            }
          }
    });
    inspect();
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('zs-work-start', begin);
    window.addEventListener('zs-work-end', end);
    document.addEventListener('visibilitychange', update);
    document.addEventListener('fullscreenchange', inspect);
    return () => {
      off();
      observer.disconnect();
      window.removeEventListener('zs-work-start', begin);
      window.removeEventListener('zs-work-end', end);
      document.removeEventListener('visibilitychange', update);
      document.removeEventListener('fullscreenchange', inspect);
    };
  }, []);
  return { visible, blocked, working };
}

const delay: Partial<Record<Reaction, number>> = {
  stats: 14000,
  landing: 650,
  welcome: 6500,
  waiting: 2400,
  celebrate: 5200,
  great: 5200,
  done: 5500,
  sleep: 7200,
  snack: 5000,
  rest: 5000,
  pout: 4800,
  pet: 4600,
};

type Cue = { kind: Reaction; at: number };

export function useEngine(p: Pref, active: boolean, working: boolean, canQueue: boolean) {
  const [cue, setCue] = useState<Cue>();
  const [base, setBase] = useState<Motion>('idle');
  const focus = useApp(
    (s) => s.data.settings.focusMode || s.data.studySessions.some((x) => !x.endedAt && !x.pausedAt),
  );
  const view = useApp((s) => s.view);
  const jobs = useJobs();
  const busy = working || jobs.some((x) => x.status === '进行中');
  const quiet = focus && p.quietInFocus;
  const context = useRef({ active, quiet });
  context.current = { active, quiet };
  const last = useRef(0);
  const queued = useRef<Cue | undefined>(undefined);

  const clear = useCallback(() => {
    setCue(undefined);
  }, []);

  const play = useCallback((kind: Reaction, manual = false) => {
    const { active, quiet } = context.current;
    if (!active) return;
    const now = Date.now();
    const milestone = ['great', 'done', 'focus', 'celebrate'].includes(kind);
    if (!manual && !milestone && (quiet || now - last.current < 18000)) return;
    last.current = now;
    setCue({ kind, at: now });
  }, []);

  useEffect(() => {
    if (!active) {
      clear();
      return;
    }
  }, [active, clear]);

  useEffect(() => {
    if (!cue) return;
    const timer = setTimeout(() => setCue(undefined), delay[cue.kind] ?? 4400);
    return () => clearTimeout(timer);
  }, [cue]);

  useEffect(() => {
    // A submission changes the data while the exam sheet is still on screen.
    if (!active && !canQueue) {
      queued.current = undefined;
      return;
    }
    const notify = (kind: Reaction) => {
      if (active) play(kind);
      else queued.current = { kind, at: Date.now() };
    };
    if (active && queued.current) {
      const { kind, at } = queued.current;
      queued.current = undefined;
      if (Date.now() - at < 15000) queueMicrotask(() => play(kind));
    }
    const finished = () => notify('focus');
    let wrong=0
    const result=(e:Event)=>{
      const reason=(e as CustomEvent).detail
      if(reason==='correct'||reason==='mastered'){
        wrong=0
        if(reason==='mastered')notify('celebrate')
      }else if(reason==='practice')notify('read')
      else if(reason==='miss'&&++wrong===2){notify('cheer');wrong=0}
    }
    window.addEventListener('study:practice51',result);
    window.addEventListener('study:finished', finished);
    const off = useApp.subscribe((s, prev) => {
      const a = prev.data,
        b = s.data;
      if (
        a.goals === b.goals &&
        a.reviews === b.reviews &&
        a.paperAttempts === b.paperAttempts &&
        a.flashcards === b.flashcards
      )
        return;
      const line = response(a, b, ymd(Date.now()));
      if (line) notify(line);
    });
    return () => {
      off();
      window.removeEventListener('study:finished', finished);
      window.removeEventListener('study:practice51',result);
    };
  }, [active, canQueue, play]);

  useEffect(() => {
    if (!active || quiet || busy) return;
    const first = !localStorage.getItem('zs.whale.met');
    const timer = setTimeout(() => {
      if (first && !last.current) {
        localStorage.setItem('zs.whale.met', '1');
        play('welcome');
      }
    }, 1100);
    const late = () => {
      const key = nightKey(new Date());
      if (
        key &&
        p.lateNightCare &&
        localStorage.getItem('zs.whale.night') !== key &&
        Date.now() - last.current >= 18000
      ) {
        localStorage.setItem('zs.whale.night', key);
        play('night');
      }
    };
    const every = setInterval(late, 60000);
    return () => {
      clearTimeout(timer);
      clearInterval(every);
    };
  }, [active, busy, quiet, p.lateNightCare, play]);

  useEffect(() => {
    if (!active) return;
    const studying = focus || view==='mistakes' || view === 'books' || view === 'notes' || view === 'review' || view === 'papers';
    const restPose: Motion = view === 'notes' ? 'write' : studying ? 'study' : 'idle';
    setBase(busy ? 'lookup' : restPose);
    if (p.reducedMotion) return;
    let start = Date.now(),
      count = 0;
    const reset = () => {
      if(!studying && !busy && Date.now()-start>95000) setBase(restPose);
      start = Date.now();
    };
    window.addEventListener('keydown', reset);
    window.addEventListener('pointerdown', reset);
    window.addEventListener('wheel',reset,{passive:true});
    const id = setInterval(
      () => {
        ++count;
        const idleMs = Date.now() - start;
        if (busy) {
          setBase(count % 2 ? 'think' : 'lookup');
        } else if (quiet) {
          setBase(restPose);
        } else if (studying) {
          const cycle: Motion[] =
            (view==='mistakes'||view==='papers')?['think','write','study','think','lookup']:view === 'notes'
              ? ['write', 'think', 'study', 'write', 'idea']
              : ['study', 'write', 'think', 'study', 'rest'];
          setBase(cycle[count % cycle.length]);
        } else if (idleMs > 95000) {
          // Cozy long-idle nap until the user returns
          setBase('sleep');
        } else if (idleMs > 24000) {
          const cozyCycle: Motion[] = ['drift', 'snack', 'rest', 'curious', 'notebook'];
          setBase(cozyCycle[count % cozyCycle.length]);
        } else {
          const dailyCycle: Motion[] = ['idle', 'idle', 'curious', 'idle', 'drift'];
          setBase(dailyCycle[count % dailyCycle.length]);
        }
      },
      busy ? 4200 : studying ? 8200 : 5400,
    );
    return () => {
      clearInterval(id);
      window.removeEventListener('keydown', reset);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('wheel',reset);
    };
  }, [active, busy, view, focus, quiet, p.reducedMotion]);

  useEffect(() => {
    if (!busy || !active) return;
    const id = setTimeout(() => play('waiting'), 1500);
    return () => clearTimeout(id);
  }, [active, busy, play]);

  const current = cue?.kind === 'waiting' && !busy ? undefined : cue;
  return { cue: current, motion: current?.kind || base, play, clear, focus, quiet };
}
