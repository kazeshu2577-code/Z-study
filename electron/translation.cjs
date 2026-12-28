'use strict';
/* ---------------------------------------------------------------- translation */

const TRANSLATE_TARGETS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'ru'];
const TRANSLATE_MAX_CHARS = 12000;
const translateCache = new Map();

/** 按段落/句子边界把长文字切成小块，避免单次请求过长 */
function splitForTranslation(text, limit) {
  const chunks = [];
  let rest = text;
  const separators = ['\n\n', '\n', '. ', '。', '! ', '? ', '！', '？', '; ', '；', ', ', '，', ' '];
  while (rest.length > limit) {
    const window = rest.slice(0, limit);
    let cut = -1;
    for (const sep of separators) {
      const idx = window.lastIndexOf(sep);
      if (idx > limit * 0.45) {
        cut = idx + sep.length;
        break;
      }
    }
    if (cut <= 0) cut = limit;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) chunks.push(rest);
  return chunks;
}

async function fetchJsonWithTimeout(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Z-study/1.0.4' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function guessSourceLang(text) {
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if (/[\u0400-\u04ff]/.test(text)) return 'ru';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh-CN';
  return 'en';
}

async function translateWithGoogle(text, target) {
  // 中文/日文编码后 URL 较长，块小一些；拉丁文本用大块以减少请求次数
  const cjkChars = (text.match(/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/g) || []).length;
  const chunkLimit = cjkChars > text.length * 0.25 ? 900 : 2600;
  const chunks = splitForTranslation(text, chunkLimit);
  const out = [];
  for (let ci = 0; ci < chunks.length; ci += 1) {
    const chunk = chunks[ci];
    let lastError = '';
    let translated = '';
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      // 第一次用 translate.googleapis.com，重试时换 translate.google.com，降低偶发 429 的影响
      const host = attempt === 1 ? 'translate.googleapis.com' : 'translate.google.com';
      const url = `https://${host}/translate_a/single?client=gtx&sl=auto&dt=t&tl=${encodeURIComponent(target)}&q=${encodeURIComponent(chunk)}`;
      try {
        const data = await fetchJsonWithTimeout(url, 25000);
        if (!Array.isArray(data) || !Array.isArray(data[0])) throw new Error('Google 翻译返回格式异常');
        const result = data[0]
          .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
          .join('');
        if (!result.trim()) throw new Error('Google 翻译结果为空');
        translated = result;
        lastError = '';
        break;
      } catch (e) {
        lastError = String((e && e.message) || e);
        if (attempt < 3) await sleep(attempt === 1 ? 1200 : 2600);
      }
    }
    if (!translated) throw new Error(lastError || 'Google 翻译失败');
    out.push(translated);
    if (ci < chunks.length - 1) await sleep(350);
  }
  return out.join('\n');
}

async function translateWithMyMemory(text, target) {
  const source = guessSourceLang(text);
  if (source === target) return text;
  // MyMemory 免费接口单次上限约 500 字，长文本不再尝试备用通道
  if (text.length > 2400) throw new Error('文本较长，备用翻译通道不适用');
  const chunks = splitForTranslation(text, 430);
  const out = [];
  for (let ci = 0; ci < chunks.length; ci += 1) {
    const chunk = chunks[ci];
    let lastError = '';
    let translated = '';
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const url =
        'https://api.mymemory.translated.net/get?q=' +
        encodeURIComponent(chunk) +
        '&langpair=' +
        encodeURIComponent(source + '|' + target);
      try {
        const data = await fetchJsonWithTimeout(url, 25000);
        const result =
          data && data.responseData && typeof data.responseData.translatedText === 'string'
            ? data.responseData.translatedText.replace(/<[^>]+>/g, '')
            : '';
        if (!result.trim()) throw new Error('MyMemory 翻译结果为空');
        translated = result;
        lastError = '';
        break;
      } catch (e) {
        lastError = String((e && e.message) || e);
        if (attempt < 2) await sleep(1500);
      }
    }
    if (!translated) throw new Error(lastError || 'MyMemory 翻译失败');
    out.push(translated);
    if (ci < chunks.length - 1) await sleep(400);
  }
  return out.join('\n');
}

async function translateText(payload) {
  let text = String((payload && payload.text) || '')
    .replace(/\r\n/g, '\n')
    .trim();
  let target = String((payload && payload.target) || 'zh-CN');
  if (!TRANSLATE_TARGETS.includes(target)) target = 'zh-CN';
  if (!text) return { ok: false, error: '没有可翻译的文字' };
  let truncated = false;
  if (text.length > TRANSLATE_MAX_CHARS) {
    text = text.slice(0, TRANSLATE_MAX_CHARS);
    truncated = true;
  }
  const cacheKey = target + '\u0000' + text;
  if (translateCache.has(cacheKey)) {
    return { ok: true, text: translateCache.get(cacheKey), provider: 'cache', truncated };
  }
  let lastError = '';
  try {
    const translated = await translateWithGoogle(text, target);
    translateCache.set(cacheKey, translated);
    if (translateCache.size > 60) translateCache.delete(translateCache.keys().next().value);
    return { ok: true, text: translated, provider: 'google', truncated };
  } catch (e) {
    lastError = String((e && e.message) || e);
  }
  try {
    const translated = await translateWithMyMemory(text, target);
    translateCache.set(cacheKey, translated);
    if (translateCache.size > 60) translateCache.delete(translateCache.keys().next().value);
    return { ok: true, text: translated, provider: 'mymemory', truncated };
  } catch (e) {
    lastError = lastError + '；备用：' + String((e && e.message) || e);
  }
  return {
    ok: false,
    error: `翻译服务暂时不可用（${lastError || '网络异常'}），请检查网络后重试`,
    truncated,
  };
}

module.exports = { translateText };
