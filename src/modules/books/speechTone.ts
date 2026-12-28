/* 电子书 · 朗读语气：
 * - 语气预设（映射到音调/语速/音量）
 * - 从参考音频分析音高、语速、音量、起伏（不复制声纹，只做特征映射）
 * - 「已保存声音」配置持久化（localStorage）
 */

import type { SpeechVoiceOption } from './speech';

export interface SpeechTonePreset {
  id: string;
  name: string;
  desc: string;
  pitch: number;
  rate: number;
  volume: number;
}

export const TONE_PRESETS: SpeechTonePreset[] = [
  { id: 'natural', name: '自然', desc: '默认说话语气', pitch: 1, rate: 1, volume: 1 },
  { id: 'gentle', name: '温柔', desc: '轻一点、慢一点', pitch: 1.08, rate: 0.92, volume: 0.85 },
  { id: 'steady', name: '沉稳', desc: '低沉、平稳', pitch: 0.88, rate: 0.95, volume: 0.95 },
  { id: 'lively', name: '明快', desc: '轻快、有精神', pitch: 1.1, rate: 1.1, volume: 1 },
  { id: 'excited', name: '激昂', desc: '高亢、有力量', pitch: 1.16, rate: 1.22, volume: 1 },
  { id: 'lecture', name: '讲解', desc: '慢速、清楚', pitch: 1, rate: 0.82, volume: 1 },
  { id: 'calm', name: '冷静', desc: '平稳、克制', pitch: 0.95, rate: 0.96, volume: 0.9 },
  { id: 'whisper', name: '轻声', desc: '小声、轻缓', pitch: 0.92, rate: 0.88, volume: 0.5 },
];

export interface SpeechProfile {
  id: string;
  name: string;
  createdAt: number;
  voiceUri: string;
  pitch: number;
  rate: number;
  volume: number;
  alternate?: boolean;
  strength?: number;
  expressive?: boolean;
  speaker?: string;
  engine?: 'clone' | 'system';
  englishRate?: number;
  bilingual?: boolean;
  fromAudio?: boolean;
  note?: string;
}

const PROFILES_KEY = 'qj-speech-profiles';

export function loadSpeechProfiles(): SpeechProfile[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PROFILES_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p: any) => p && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p: any) => ({
        id: String(p.id),
        name: String(p.name).slice(0, 30),
        createdAt: Number(p.createdAt) || Date.now(),
        voiceUri: typeof p.voiceUri === 'string' ? p.voiceUri : '',
        pitch: clampNum(p.pitch, 1, 0.5, 2),
        rate: clampNum(p.rate, 1, 0.5, 2),
        volume: clampNum(p.volume, 1, 0, 1),
        alternate: p.alternate,
        strength: p.strength,
        expressive: p.expressive,
        speaker: p.speaker,
        engine: p.engine,
        englishRate: p.englishRate,
        bilingual: p.bilingual,
        fromAudio: !!p.fromAudio,
        note: typeof p.note === 'string' ? p.note : undefined,
      }));
  } catch {
    return [];
  }
}

export function saveSpeechProfiles(list: SpeechProfile[]): void {
  try {
    window.localStorage.setItem(PROFILES_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function clampNum(v: unknown, fallback: number, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function toneEqualsPreset(
  preset: SpeechTonePreset,
  tone: { pitch: number; rate: number; volume: number },
): boolean {
  return (
    Math.abs(preset.pitch - tone.pitch) < 0.011 &&
    Math.abs(preset.rate - tone.rate) < 0.011 &&
    Math.abs(preset.volume - tone.volume) < 0.011
  );
}

/* ------------------------------ 声音特征（按名称粗略猜性别） ------------------------------ */

const FEMALE_HINTS = [
  'huihui',
  'yaoyao',
  'xiaoxiao',
  'xiaoyi',
  'xiaohan',
  'xiaomo',
  'xiaorui',
  'xiaoshuang',
  'xiaoxuan',
  'xiaoyan',
  'xiaozhen',
  'zira',
  'samantha',
  'susan',
  'jenny',
  'aria',
  'elsa',
  'female',
  '女',
];
const MALE_HINTS = ['kangkang', 'yunxi', 'yunyang', 'yunjian', 'yunze', 'zhihui', 'david', 'mark', 'male', '男'];

export function guessVoiceGender(name: string): 'female' | 'male' | 'unknown' {
  const n = (name || '').toLowerCase();
  if (MALE_HINTS.some((h) => n.includes(h))) return 'male';
  if (FEMALE_HINTS.some((h) => n.includes(h))) return 'female';
  return 'unknown';
}

/** 按音频推测的性别，在当前语言里挑一个最接近的系统语音；找不到返回 '' */
export function suggestVoiceForGender(
  voices: SpeechVoiceOption[],
  gender: 'female' | 'male' | 'neutral',
  langHint = 'zh',
): string {
  if (gender === 'neutral' || !voices.length) return '';
  const sameLang = voices.filter((v) => v.lang.toLowerCase().startsWith(langHint.toLowerCase()));
  const pool = sameLang.length ? sameLang : voices;
  const match = pool.find((v) => guessVoiceGender(v.name) === gender);
  return match ? match.uri : '';
}

/* ------------------------------ 参考音频分析 ------------------------------ */

export interface AudioToneAnalysis {
  durationSec: number;
  meanF0: number;
  f0Variation: number; // 半音标准差
  voicedRatio: number;
  meanRms: number;
  dynamic: number; // 音量起伏（标准差/均值）
  pace: number; // 每秒能量峰个数（近似音节/秒）
  brightness: number; // 过零率（每秒）
  gender: 'female' | 'male' | 'neutral';
  toneLabel: string;
  brightnessLabel: string;
  suggestion: { pitch: number; rate: number; volume: number };
  summary: string[];
}

/** 把上传的音频解码后转成单声道 24kHz 16-bit WAV data URL（最多 maxSec 秒），作为声纹克隆的参考音频 */
export async function fileToWavDataUrl(file: File, maxSec = 15): Promise<string> {
  const AC: typeof AudioContext | undefined =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) throw new Error('当前环境不支持音频解码');
  const raw = await file.arrayBuffer();
  const ctx = new AC();
  let audio: AudioBuffer;
  try {
    audio = await ctx.decodeAudioData(raw.slice(0));
  } catch {
    throw new Error('这个音频文件无法解码（支持 mp3 / wav / m4a / flac / ogg 等常见格式）');
  } finally {
    try {
      await ctx.close();
    } catch {
      /* ignore */
    }
  }
  const sr = audio.sampleRate;
  const targetRate = 24000;
  const srcLen = Math.max(1, Math.min(audio.length, Math.round(sr * maxSec)));
  const outLen = Math.max(1, Math.round((srcLen * targetRate) / sr));
  const mono = new Float32Array(srcLen);
  for (let c = 0; c < audio.numberOfChannels; c += 1) {
    const d = audio.getChannelData(c);
    for (let i = 0; i < srcLen; i += 1) mono[i] += d[i] / audio.numberOfChannels;
  }
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const fi = (i * sr) / targetRate;
    const i0 = Math.floor(fi);
    const i1 = Math.min(srcLen - 1, i0 + 1);
    const frac = fi - i0;
    const v = mono[i0] * (1 - frac) + mono[i1] * frac;
    pcm[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  }
  const buf = new ArrayBuffer(44 + outLen * 2);
  const dv = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) dv.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  dv.setUint32(4, 36 + outLen * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, targetRate, true);
  dv.setUint32(28, targetRate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  w(36, 'data');
  dv.setUint32(40, outLen * 2, true);
  for (let i = 0; i < outLen; i += 1) dv.setInt16(44 + i * 2, pcm[i], true);
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return 'data:audio/wav;base64,' + btoa(binary);
}

function meanOf(arr: number[]): number {
  if (!arr.length) return 0;
  let s = 0;
  for (const v of arr) s += v;
  return s / arr.length;
}

function stdOf(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = meanOf(arr);
  let s = 0;
  for (const v of arr) s += (v - m) * (v - m);
  return Math.sqrt(s / arr.length);
}

/** 用 AudioContext.decodeAudioData 解码音频（mp3 / wav / m4a / ogg 等，取决于系统解码能力） */
export async function analyzeAudioFile(file: File): Promise<AudioToneAnalysis> {
  const AC: typeof AudioContext | undefined =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) throw new Error('当前环境不支持音频分析');
  if (file.size > 100 * 1024 * 1024) throw new Error('音频文件过大（最多 100 MB）');
  const raw = await file.arrayBuffer();
  const ctx = new AC();
  let audio: AudioBuffer;
  try {
    audio = await ctx.decodeAudioData(raw.slice(0));
  } catch {
    throw new Error('这个音频文件无法解码（支持 mp3 / wav / m4a / flac / ogg 等常见格式）');
  } finally {
    try {
      await ctx.close();
    } catch {
      /* ignore */
    }
  }

  const sr = audio.sampleRate;
  const ch = audio.getChannelData(0);
  const totalLen = Math.min(ch.length, Math.floor(sr * 20)); // 最多分析前 20 秒
  const durationSec = Math.max(0.05, totalLen / sr);

  /* 1. 音量包络（20ms 帧 / 10ms 步进）→ 平均音量、起伏、语速近似 */
  const envHop = Math.max(1, Math.round(sr * 0.01));
  const envWin = Math.max(2, Math.round(sr * 0.02));
  const rmsList: number[] = [];
  for (let start = 0; start + envWin <= totalLen; start += envHop) {
    let sum = 0;
    for (let i = 0; i < envWin; i += 1) {
      const v = ch[start + i];
      sum += v * v;
    }
    rmsList.push(Math.sqrt(sum / envWin));
  }
  const meanRms = Math.max(1e-5, meanOf(rmsList));
  const dynamic = stdOf(rmsList) / meanRms;

  // 能量峰计数（近似发音音节数）：高于阈值的区段 → 峰值，最小间隔 70ms
  const thr = Math.max(0.006, meanRms * 0.55);
  let paceCount = 0;
  let lastPeak = -1e9;
  let inPeak = false;
  for (let i = 0; i < rmsList.length; i += 1) {
    if (rmsList[i] > thr) {
      if (!inPeak && (i - lastPeak) * 0.01 >= 0.07) {
        paceCount += 1;
        lastPeak = i;
      }
      inPeak = true;
    } else if (rmsList[i] < thr * 0.7) {
      inPeak = false;
    }
  }
  const pace = paceCount / durationSec;

  /* 2. 过零率（音色明亮度粗略指标） */
  let zc = 0;
  for (let i = 1; i < totalLen; i += 1) {
    if ((ch[i] >= 0 && ch[i - 1] < 0) || (ch[i] < 0 && ch[i - 1] >= 0)) zc += 1;
  }
  const brightness = zc / durationSec;

  /* 3. 基频 F0：降采样到 ~11kHz，用自相关找基频 */
  const pRate = 11025;
  const step = sr / pRate;
  const pLen = Math.floor(totalLen / step);
  const p = new Float32Array(pLen);
  for (let i = 0; i < pLen; i += 1) {
    const idx = Math.min(totalLen - 1, Math.floor(i * step));
    p[i] = ch[idx];
  }
  const win = 1024;
  const hop = 512;
  const minLag = Math.max(2, Math.floor(pRate / 400));
  const maxLag = Math.min(win - 2, Math.ceil(pRate / 70));
  const f0s: number[] = [];
  for (let start = 0; start + win <= pLen; start += hop) {
    let e = 0;
    for (let i = 0; i < win; i += 1) e += p[start + i] * p[start + i];
    const rms = Math.sqrt(e / win);
    if (rms < 0.008) continue;
    let bestLag = -1;
    let bestCorr = 0;
    for (let lag = minLag; lag <= maxLag; lag += 1) {
      let sum = 0;
      let e1 = 0;
      let e2 = 0;
      const n = win - lag;
      for (let i = 0; i < n; i += 1) {
        const a = p[start + i];
        const b = p[start + i + lag];
        sum += a * b;
        e1 += a * a;
        e2 += b * b;
      }
      const corr = sum / Math.sqrt(e1 * e2 + 1e-12);
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }
    if (bestLag > 0 && bestCorr > 0.32) {
      const f0 = pRate / bestLag;
      if (f0 >= 70 && f0 <= 400) f0s.push(f0);
    }
  }
  const meanF0 = meanOf(f0s);
  let f0Variation = 0;
  if (f0s.length >= 3 && meanF0 > 0) {
    const semis = f0s.map((f) => 12 * Math.log2(f / meanF0));
    f0Variation = stdOf(semis);
  }
  const voicedRatio = f0s.length / Math.max(1, Math.floor(pLen / hop));

  const gender: 'female' | 'male' | 'neutral' =
    meanF0 <= 0 ? 'neutral' : meanF0 < 165 ? 'male' : meanF0 > 180 ? 'female' : 'neutral';

  let toneLabel = '平稳';
  if (f0Variation >= 2.6 || dynamic >= 0.75) toneLabel = '富有起伏';
  else if (f0Variation >= 1.4 || dynamic >= 0.5) toneLabel = '自然起伏';

  const brightnessLabel = brightness > 1800 ? '偏明亮' : brightness < 700 ? '偏低沉' : '适中';

  /* 4. 把特征映射到系统 TTS 可调的 pitch / rate / volume */
  const pitch = meanF0 > 0 ? clampNum(0.88 + (meanF0 - 120) * 0.0013, 1, 0.8, 1.3) : 1;
  const rate = pace > 0.5 ? clampNum(0.8 + (pace - 3) * 0.09, 1, 0.8, 1.3) : 1;
  const db = 20 * Math.log10(meanRms);
  const volume = clampNum(0.65 + ((db + 35) / 20) * 0.35, 1, 0.65, 1);

  const summary: string[] = [];
  summary.push(
    meanF0 > 0
      ? `平均音高：约 ${Math.round(meanF0)} Hz（${gender === 'male' ? '偏低 / 偏男声' : gender === 'female' ? '偏高 / 偏女声' : '中性'}）`
      : '平均音高：未能检测到稳定的语音基频（可能是音乐或噪声较多）',
  );
  summary.push(`语速节拍：约 ${pace.toFixed(1)} 次/秒（${pace < 3 ? '偏慢' : pace > 5.3 ? '偏快' : '正常'}）`);
  summary.push(
    `音量：${db.toFixed(0)} dB（${db < -30 ? '偏轻' : db > -16 ? '偏响' : '正常'}），起伏${dynamic >= 0.5 ? '较明显' : '较平稳'}`,
  );
  summary.push(`语调起伏：${toneLabel}${f0Variation ? `（基频波动约 ${f0Variation.toFixed(1)} 个半音）` : ''}`);
  summary.push(`音色倾向：${brightnessLabel}`);

  return {
    durationSec,
    meanF0,
    f0Variation,
    voicedRatio,
    meanRms,
    dynamic,
    pace,
    brightness,
    gender,
    toneLabel,
    brightnessLabel,
    suggestion: {
      pitch: Math.round(pitch * 100) / 100,
      rate: Math.round(rate * 100) / 100,
      volume: Math.round(volume * 100) / 100,
    },
    summary,
  };
}
