import { normalizeMathForSpeech } from './mathSpeech';
export const langPrefix = (lang: string) => lang.toLowerCase().split(/[-_]/)[0];
export function detectSpeechLang(text: string) {
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if (/[\u0400-\u04ff]/.test(text)) return 'ru';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  if (/[\u0600-\u06ff]/.test(text)) return 'ar';
  return 'en';
}
export function pickVoice<
  T extends { voiceURI: string; lang: string; localService?: boolean; default?: boolean },
>(list: T[], language: string, preference: string, foreign: string) {
  const explicit = language === 'en' && foreign ? list.find((v) => v.voiceURI === foreign) : undefined;
  const matching = list.filter((v) => langPrefix(v.lang) === language);
  return (
    explicit ||
    matching.find((v) => v.voiceURI === preference) ||
    matching.find((v) => v.localService && v.default) ||
    matching.find((v) => v.localService) ||
    matching[0]
  );
}
export function splitSpeechText(text: string, maxChunk = 170): string[] {
  const parts: string[] = [];
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  const normalized = normalizeMathForSpeech(text.replace(/([a-zA-Z]{2,})-\s*\n\s*([a-z])/g, '$1$2'))
    .replace(/\s+/g, ' ')
    .trim();
  function push(value: string) {
    let t = value.trim();
    while (t.length > maxChunk) {
      const fragment = t.slice(0, maxChunk + 1);
      const at = Math.max(
        fragment.lastIndexOf(' '),
        fragment.lastIndexOf('，'),
        fragment.lastIndexOf('。'),
        fragment.lastIndexOf(','),
      );
      const cut = at >= maxChunk * 0.35 ? at + (t[at] === ' ' ? 0 : 1) : maxChunk;
      parts.push(t.slice(0, cut).trim());
      t = t.slice(cut).trim();
    }
    if (t) parts.push(t);
  }
  for (const { segment } of segmenter.segment(normalized)) {
    if (detectSpeechLang(segment) !== 'zh') {
      push(segment);
      continue;
    }
    // Preserve complete foreign phrases inside Chinese paragraphs without splitting algebraic variables.
    const foreign =
      /[A-Za-zÀ-ž]{2,}(?:['’\-][A-Za-zÀ-ž]+)*(?:[,;:]?\s+[A-Za-zÀ-ž0-9]+(?:['’\-][A-Za-zÀ-ž]+)*)*[.!?]?/g;
    let offset = 0;
    for (const match of segment.matchAll(foreign)) {
      if (match[0].length < 4 && !match[0].includes(' ')) continue;
      push(segment.slice(offset, match.index));
      push(match[0]);
      offset = match.index! + match[0].length;
    }
    push(segment.slice(offset));
  }
  return parts.filter((s) => s && /[\p{L}\p{N}\p{S}]/u.test(s));
}

// English number expansion prevents decimal points being read as sentence boundaries.
const units =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const tens = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
function numberWords(n: number): string {
  if (n < 20) return units[n];
  const head =
    n < 100
      ? tens[Math.floor(n / 10)]
      : n < 1000
        ? units[Math.floor(n / 100)] + ' hundred'
        : numberWords(Math.floor(n / 1000)) + ' thousand';
  const tail = n % (n < 100 ? 10 : n < 1000 ? 100 : 1000);
  return head + (tail ? ' ' + numberWords(tail) : '');
}
function prepareSentence(source: string) {
  let s = source
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, ', ')
    .replace(/\be\.g\.\s*/gi, 'for example, ')
    .replace(/\bi\.e\.\s*/gi, 'that is, ')
    .replace(/(\p{Script=Han})(?=[a-zA-Z])/gu, '$1 ')
    .replace(/([a-zA-Z])(?=\p{Script=Han})/gu, '$1 ');
  if (/[a-z]{2,}/i.test(s) && !/[\u3400-\u9fff]/.test(s)) {
    s = s.replace(/\b(\d{1,6})(?:\.(\d+))?(%?)(?!\w|\.\d)/g, (_, whole, frac, pct) => {
      const integer =
        whole.length > 1 && whole.startsWith('0')
          ? [...whole].map((n) => units[+n]).join(' ')
          : numberWords(+whole);
      return (
        integer + (frac ? ' point ' + [...frac].map((n) => units[+n]).join(' ') : '') + (pct ? ' percent' : '')
      );
    });
  }
  return normalizeMathForSpeech(s)
    .replace(/\s+([,.?!;:，。！？；：])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
export type SpeechPart = { text: string; clone: boolean };
export function narrationPlan(
  input: string,
  clone: boolean,
  bilingual: boolean,
  zhRate = 1,
  enRate = 1,
  expressive = false,
): SpeechPart[] {
  if (!clone || !bilingual)
    return splitSpeechText(input, clone ? 95 : 180).map((text) => ({
      text,
      clone: clone && detectSpeechLang(text) === 'zh',
    }));
  const output: SpeechPart[] = [];
  const text = input
    .replace(/([a-zA-Z]{2,})-\s*\n\s*([a-z])/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
  const budget = 11.5;
  let buf = '',
    time = 0;
  function flush() {
    let value = buf.trim();
    if (/[\p{L}\p{N}\p{S}]/u.test(value)) {
      if (!/[.?!。,，;；！？：:…]["')”]*$/.test(value)) value += /[\u3400-\u9fff]$/.test(value) ? '。' : '.';
      output.push({ text: value, clone: true });
    }
    buf = '';
    time = 0;
  }
  // Keep a mixed-language clause together. Avoid cuts inside words, contractions and decimal numbers.
  for (const { segment } of sentences.segment(text)) {
    const sentence = prepareSentence(segment);
    if (!sentence) continue;
    if (!['zh', 'en'].includes(detectSpeechLang(sentence))) {
      flush();
      output.push({ text: sentence, clone: false });
      continue;
    }
    const tokens = sentence.match(/[a-zA-ZÀ-ž]+(?:['-][a-zA-ZÀ-ž]+)*|\d+(?:\.\d+)?|./gu) || [];
    const cost = (word: string) =>
      /^[A-Za-zÀ-ž]/.test(word)
        ? (0.16 + 0.16 * Math.max(1, word.match(/[aeiouy]+/gi)?.length || 0)) / enRate
        : /[\u3400-\u9fff\d]/.test(word)
          ? (0.23 * word.length) / zhRate
          : /\s/.test(word)
            ? 0
            : 0.16;
    const sec = tokens.reduce((n, t) => n + cost(t), 0);
    if (expressive && buf && /[？?！!…]|[吗呢][。.]?$/.test(sentence)) flush();
    if (time && time + sec > budget) flush();
    if (buf && !/[。！？]$/.test(buf)) buf += ' ';
    for (const token of tokens) {
      const t = cost(token);
      if (time + t > budget && buf.trim() && /[\p{L}\p{N}]/u.test(token)) flush();
      buf += token;
      time += t;
      if (time >= budget * 0.72 && /[,，:：;；。！？!?]/.test(token)) flush();
    }
    // Keep dialogue turns separate so the neighbouring utterances can inform the reading.
    if (time >= 6.8 || (expressive && !/\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr)\.$/i.test(sentence))) flush();
  }
  flush();
  return output;
}
