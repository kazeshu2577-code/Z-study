/* 电子书 · 朗读（TTS）：封装系统语音合成（Web Speech API），支持分句排队、暂停/继续、切换语音 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { useApp } from '../../state/store';

import { detectSpeechLang, narrationPlan, pickVoice } from './speechText';
export { detectSpeechLang, splitSpeechText } from './speechText';

export const speakers = [
  ['', '我的原声', '保留当前声纹'],
  ['af_heart', '暖心女声', '美式 · 柔和'],
  ['af_bella', '明亮女声', '美式 · 轻快'],
  ['am_michael', '沉稳男声', '美式 · 讲解'],
  ['am_puck', '活力男声', '美式 · 对话'],
  ['bf_emma', '英伦女声', '英式 · 清晰'],
  ['bm_george', '英伦男声', '英式 · 叙述'],
] as const;
export type SpeechStatus = 'idle' | 'speaking' | 'paused';

export interface SpeechVoiceOption {
  uri: string;
  name: string;
  lang: string;
}

export interface SpeechController {
  supported: boolean;
  status: SpeechStatus;
  voices: SpeechVoiceOption[];
  voiceUri: string;
  alternate: boolean;
  setAlternateVoice: (id: string, value: boolean) => void;
  strength: number;
  setStrength: (v: number) => void;
  mood: string;
  expressive: boolean;
  toggleExpression: (on: boolean) => void;
  speaker: string;
  chooseSpeaker: (id: string) => void;
  bilingual: boolean;
  setBilingual: (value: boolean) => void;
  englishNames: string[];
  englishVoice: string;
  englishRate: number;
  chooseEnglish: (name: string) => void;
  changeEnglishRate: (rate: number) => void;
  setVoiceUri: (uri: string) => void;
  /** 音调（0.5–2，1 为默认） */
  pitch: number;
  /** 语速（0.5–2，1 为默认） */
  rate: number;
  /** 音量（0–1） */
  volume: number;
  setPitch: (n: number) => void;
  setRate: (n: number) => void;
  setVolume: (n: number) => void;
  /** 朗读引擎：system=系统语音；clone=本地 F5-TTS 声纹克隆 */
  engine: 'system' | 'clone';
  setEngine: (engine: 'system' | 'clone') => void;
  speak: (text: string) => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
}

interface SpeechTone {
  pitch: number;
  rate: number;
  volume: number;
}

const TONE_KEY = 'qj-speech-tone';

function clampTone(v: unknown, fallback: number, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function loadTone(): SpeechTone {
  try {
    const raw = JSON.parse(window.localStorage.getItem(TONE_KEY) || 'null');
    return {
      pitch: clampTone(raw?.pitch, 1, 0.5, 2),
      rate: clampTone(raw?.rate, 1, 0.5, 2),
      volume: clampTone(raw?.volume, 1, 0, 1),
    };
  } catch {
    return { pitch: 1, rate: 1, volume: 1 };
  }
}

/** 粗略判断文本主要语言，用于自动匹配语音 */
function fullLang(short: string): string {
  if (short === 'zh') return 'zh-CN';
  if (short === 'ja') return 'ja-JP';
  if (short === 'ko') return 'ko-KR';
  if (short === 'ru') return 'ru-RU';
  if (short === 'ar') return 'ar-SA';
  return 'en-US';
}

export function useSpeechReader(): SpeechController {
  const supported =
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [voices, setVoices] = useState<SpeechVoiceOption[]>([]);
  const [voiceUri, setVoiceUriState] = useState<string>(() => {
    try {
      return window.localStorage.getItem('qj-speech-voice') || '';
    } catch {
      return '';
    }
  });
  const [tone, setToneState] = useState<SpeechTone>(() => loadTone());
  const [engine, setEngineState] = useState<'system' | 'clone'>(() => {
    try {
      return window.localStorage.getItem('qj-speech-engine') === 'clone' ? 'clone' : 'system';
    } catch {
      return 'system';
    }
  });

  const voiceUriRef = useRef(voiceUri);
  voiceUriRef.current = voiceUri;
  const toneRef = useRef(tone);
  toneRef.current = tone;
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const [mood, setMood] = useState('');
  const [strength, setAmount] = useState(() => clampTone(localStorage.getItem('zs.strength') || 1, 1, 0.55, 1.3));
  const level = useRef(strength);
  function setStrength(v: number) {
    stop();
    level.current = v;
    setAmount(v);
    localStorage.setItem('zs.strength', String(v));
  }
  const [expressive, enableExpression] = useState(() => localStorage.getItem('zs.expression') !== 'off');
  const express = useRef(expressive);
  function toggleExpression(on: boolean) {
    stop();
    express.current = on;
    enableExpression(on);
    localStorage.setItem('zs.expression', on ? 'auto' : 'off');
  }
  const [speaker, setSpeaker] = useState(() => {
    const saved = localStorage.getItem('zs.speaker') || '';
    return /^[a-z0-9_-]*$/i.test(saved) ? saved : '';
  });
  const [alternates, changeAlternates] = useState<Record<string, boolean>>({});
  const altRef = useRef<Record<string, boolean>>(alternates);
  function isAlternateVoice(id: string): boolean {
    if (!id || id.includes('_')) return false;
    if (id in altRef.current) return altRef.current[id];
    return localStorage.getItem('zs.alt.' + id) === '1';
  }
  function setAlternateVoice(id: string, value: boolean) {
    if (!id || id.includes('_')) return;
    stop();
    localStorage.setItem('zs.alt.' + id, value ? '1' : '0');
    altRef.current = { ...altRef.current, [id]: value };
    changeAlternates(altRef.current);
  }
  const speakerRef = useRef<string>(speaker);
  function chooseSpeaker(id: string) {
    const next = /^[a-z0-9_-]*$/i.test(id) ? id : '';
    stop();
    if (speakerRef.current !== next) {
      const k = 'z3.tone.';
      localStorage.setItem(
        k + speakerRef.current,
        JSON.stringify({
          tone: toneRef.current,
          en: english.current.englishRate,
          strength: level.current,
          expression: express.current,
        }),
      );
      const saved = localStorage.getItem(k + next);
      if (saved) {
        try {
          const r = JSON.parse(saved);
          updateTone(r.tone);
          changeEnglishRate(r.en);
          setStrength(r.strength);
          toggleExpression(r.expression);
        } catch {}
      }
    }
    speakerRef.current = next;
    localStorage.setItem('zs.speaker', next);
    setSpeaker(next);
  }
  const [bilingual, selectBilingual] = useState(() => localStorage.getItem('zs.sameVoice') !== '0');
  const sameVoice = useRef(bilingual);
  function setBilingual(value: boolean) {
    localStorage.setItem('zs.sameVoice', value ? '1' : '0');
    sameVoice.current = value;
    selectBilingual(value);
    stop();
  }
  const [englishNames, names] = useState<string[]>([]);
  const [englishVoice, setEnglish] = useState(() => localStorage.getItem('zs.english.voice') || '');
  const [englishRate, setEnglishRate] = useState(() =>
    clampTone(localStorage.getItem('zs.english.rate') || (engine === 'clone' ? 0.9 : 1), 0.9, 0.6, 1.5),
  );
  const english = useRef({ englishVoice, englishRate });
  english.current = { englishVoice, englishRate };
  function chooseEnglish(value: string) {
    localStorage.setItem('zs.english.voice', value);
    setEnglish(value);
  }
  function changeEnglishRate(value: number) {
    localStorage.setItem('zs.english.rate', String(value));
    english.current.englishRate = value;
    setEnglishRate(value);
  }
  useEffect(() => {
    if (navigator.platform.startsWith('Win'))
      void api()
        .englishVoices()
        .then(names)
        .catch(() => {});
  }, []);
  const generation = useRef(0),
    audio = useRef<HTMLAudioElement | null>(null);
  const paused = useRef(false),
    delayed = useRef<(() => void) | null>(null);
  const systemPlaying = useRef(false);
  const stop = useCallback(() => {
    window.dispatchEvent(new CustomEvent('z3.line', { detail: '' }));
    setMood('');
    generation.current++;
    paused.current = false;
    delayed.current = null;
    const a = audio.current;
    if (a) {
      a.onended = null;
      a.onerror = null;
      a.pause();
      audio.current = null;
    }
    if (systemPlaying.current && supported) window.speechSynthesis.cancel();
    systemPlaying.current = false;
    setStatus('idle');
  }, [supported]);
  useEffect(() => {
    const onStop = () => stop();
    window.addEventListener('qj:stop-speech', onStop);
    return () => {
      window.removeEventListener('qj:stop-speech', onStop);
      stop();
    };
  }, [stop]);


  const speak = useCallback(
    (text: string) => {
      if (!text.trim() || !supported) return;
      stop();
      const token = generation.current;
      for (const line of (localStorage.getItem('z3.lexicon') || '').split('\n').slice(0, 200)) {
        const [raw, replacement] = line.split('=').map((t) => t.trim());
        if (raw && replacement && replacement.length <= 64 && text.length < 120000)
          text = text.split(raw).join(replacement).slice(0, 120000);
      }
      const chunks = narrationPlan(
        text,
        engineRef.current === 'clone',
        sameVoice.current,
        toneRef.current.rate,
        english.current.englishRate,
        express.current,
      );
      if (!chunks.length) {
        useApp.getState().toast('没有可朗读的文字或符号', 'warning');
        return;
      }
      let index = 0,
        skipClone = false,
        nativeFailed = false;
      const valid = () => generation.current === token;
      const warn = (message: string) => useApp.getState().toast(message, 'warning');
      const ready = (action: () => void) => {
        if (!valid()) return;
        if (paused.current) delayed.current = action;
        else action();
      };
      // Schedule the second prefetch only after the worker has finished the first.
      const prepared = new Map<number, Promise<{ audioBase64?: string; error?: string; mood?: string }>>();
      let latency = 0;
      function synthesize(at: number): Promise<{ audioBase64?: string; error?: string; mood?: string }> {
        for (const old of prepared.keys()) if (old < at) prepared.delete(old);
        const cached = prepared.get(at);
        if (cached) return cached;
        const start = performance.now();
        const result = api()
          .voiceCloneSpeak({
            text: chunks[at].text,
            refText: localStorage.getItem('qj-speech-clone-reftext') || '',
            idle: Number(localStorage.getItem('z3.idle') ?? 10),
            trained: localStorage.getItem('zs.adapt.' + speakerRef.current) !== 'off',
            alternate: isAlternateVoice(speakerRef.current),
            strength: level.current,
            before: chunks[at - 1]?.text.slice(-180),
            after: chunks[at + 1]?.text.slice(0, 140),
            expressive: express.current,
            speaker: speakerRef.current,
            pitch: toneRef.current.pitch,
            speed: toneRef.current.rate,
            englishSpeed: english.current.englishRate,
          })
          .catch((e) => ({ error: String(e?.message || e) }));
        void result.then(() => {
          latency = latency * 0.4 + (performance.now() - start) * 0.6;
        });
        prepared.set(at, result);
        return result;
      }
      setStatus('speaking');
      function next() {
        if (!valid()) return;
        if (paused.current) {
          delayed.current = next;
          return;
        }
        if (index >= chunks.length) {
          setStatus('idle');
          window.dispatchEvent(new CustomEvent('z3.line', { detail: '' }));
          window.dispatchEvent(new CustomEvent('qj:speech-finished'));
          return;
        }
        const position = index++;
        const part = chunks[position];
        let chunk = part.text;
        window.dispatchEvent(new CustomEvent('z3.line', { detail: chunk }));
        const clone = part.clone && !skipClone;
        const lang = detectSpeechLang(chunk);
        // Batch adjacent English sentences so the native voice can keep its phrasing.
        while (
          !clone &&
          lang === 'en' &&
          index < chunks.length &&
          !chunks[index].clone &&
          detectSpeechLang(chunks[index].text) === 'en' &&
          chunk.length + chunks[index].text.length < 410
        ) {
          chunk += ' ' + chunks[index++].text;
        }
        const local = english.current;
        const list = window.speechSynthesis.getVoices();
        const chosen = pickVoice(list, lang, voiceUriRef.current, local.englishVoice);
        function fail() {
          if (!valid()) return;
          warn('此段无法朗读，请检查「声音设置」中的语言和音色');
          stop();
        }
        function system() {
          ready(() => {
            try {
              const u = new SpeechSynthesisUtterance(chunk);
              if (chosen) u.voice = chosen;
              u.lang = chosen?.lang || fullLang(lang);
              u.rate = lang === 'en' ? local.englishRate : toneRef.current.rate;
              u.pitch = toneRef.current.pitch;
              u.volume = toneRef.current.volume;
              systemPlaying.current = true;
              u.onend = () => {
                if (valid()) {
                  systemPlaying.current = false;
                  next();
                }
              };
              u.onerror = fail;
              window.speechSynthesis.speak(u);
            } catch {
              fail();
            }
          });
        }
        function play(wav: string) {
          if (!valid()) return;
          const a = new Audio('data:audio/wav;base64,' + wav);
          a.volume = toneRef.current.volume;
          audio.current = a;
          a.onended = () => {
            if (valid()) {
              audio.current = null;
              next();
            }
          };
          a.onerror = fail;
          ready(() => {
            void a
              .play()
              .then(() => {
                if (valid() && !paused.current && !skipClone && chunks[index]?.clone) {
                  const at = index,
                    needExtra = latency > 400 || a.duration < 2;
                  void synthesize(at).then((res) => {
                    if (
                      needExtra &&
                      res.audioBase64 &&
                      valid() &&
                      !paused.current &&
                      !skipClone &&
                      index === at &&
                      chunks[at + 1]?.clone
                    )
                      void synthesize(at + 1);
                  });
                }
              })
              .catch((e) => {
                if (!paused.current && e?.name !== 'AbortError') fail();
              });
          });
        }
        function fallback() {
          if (
            lang === 'en' &&
            !nativeFailed &&
            navigator.platform.startsWith('Win') &&
            (!chosen || local.englishVoice.startsWith('win:'))
          ) {
            void api()
              .englishSpeech(chunk, local.englishVoice.replace(/^win:/, ''), local.englishRate)
              .then(play)
              .catch(() => {
                if (!valid()) return;
                nativeFailed = true;
                if (!chosen) warn('未找到本机英文音色，请在 Windows 中添加英语语音包');
                system();
              });
          } else system();
        }
        if (!clone) {
          fallback();
          return;
        }
        void synthesize(position).then((res) => {
          if (!valid()) return;
          if (res.audioBase64) {
            setMood(res.mood || '');
            play(res.audioBase64);
            return;
          }
          skipClone = true;
          warn('克隆合成失败，本次改用系统朗读。' + (res.error || ''));
          fallback();
        });
      }
      window.setTimeout(next, 55);
    },
    [stop, supported],
  );
  const pause = useCallback(() => {
    paused.current = true;
    if (systemPlaying.current) window.speechSynthesis.pause();
    audio.current?.pause();
    setStatus('paused');
  }, []);
  const resume = useCallback(() => {
    paused.current = false;
    setStatus('speaking');
    const pending = delayed.current;
    delayed.current = null;
    if (pending) pending();
    else if (systemPlaying.current) window.speechSynthesis.resume();
    else if (audio.current) void audio.current.play().catch(stop);
  }, [stop]);
  const setVoiceUri = useCallback((value: string) => {
    voiceUriRef.current = value;
    setVoiceUriState(value);
    localStorage.setItem('qj-speech-voice', value);
  }, []);

  const updateTone = useCallback((patch: Partial<SpeechTone>) => {
    setToneState((prev) => {
      const next: SpeechTone = {
        pitch: patch.pitch === undefined ? prev.pitch : clampTone(patch.pitch, prev.pitch, 0.5, 2),
        rate: patch.rate === undefined ? prev.rate : clampTone(patch.rate, prev.rate, 0.5, 2),
        volume: patch.volume === undefined ? prev.volume : clampTone(patch.volume, prev.volume, 0, 1),
      };
      try {
        window.localStorage.setItem(TONE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const setPitch = useCallback((n: number) => updateTone({ pitch: n }), [updateTone]);
  const setRate = useCallback((n: number) => updateTone({ rate: n }), [updateTone]);
  const setVolume = useCallback((n: number) => updateTone({ volume: n }), [updateTone]);

  const setEngine = useCallback(
    (next: 'system' | 'clone') => {
      if (next === engineRef.current) return;
      try {
        window.localStorage.setItem('qj-speech-engine', next);
      } catch {
        /* ignore */
      }
      engineRef.current = next;
      setEngineState(next);
      stop();
    },
    [stop],
  );

  /* 语音列表：部分系统异步加载，voiceschanged 后刷新 */
  useEffect(() => {
    if (!supported) return;
    const load = () => {
      try {
        const list = window.speechSynthesis.getVoices();
        if (list.length) {
          setVoices(list.map((v) => ({ uri: v.voiceURI, name: v.name, lang: v.lang })));
        }
      } catch {
        /* ignore */
      }
    };
    load();
    try {
      window.speechSynthesis.addEventListener('voiceschanged', load);
    } catch {
      /* ignore */
    }
    window.speechSynthesis.onvoiceschanged = load;
    const timer = window.setTimeout(load, 800);
    return () => {
      window.clearTimeout(timer);
      try {
        window.speechSynthesis.removeEventListener('voiceschanged', load);
      } catch {
        /* ignore */
      }
      if (window.speechSynthesis.onvoiceschanged === load) window.speechSynthesis.onvoiceschanged = null;
    };
  }, [supported]);

  return {
    supported,
    status,
    voices,
    voiceUri,
    setVoiceUri,
    alternate: isAlternateVoice(speaker),
    setAlternateVoice,
    mood,
    strength,
    setStrength,
    expressive,
    toggleExpression,
    speaker,
    chooseSpeaker,
    bilingual,
    setBilingual,
    englishNames,
    englishRate,
    englishVoice,
    chooseEnglish,
    changeEnglishRate,
    pitch: tone.pitch,
    rate: tone.rate,
    volume: tone.volume,
    setPitch,
    setRate,
    setVolume,
    engine,
    setEngine,
    speak,
    stop,
    pause,
    resume,
  };
}
