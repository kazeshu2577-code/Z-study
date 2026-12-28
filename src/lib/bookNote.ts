import { normalizeMath } from './answerMath';
import { api } from './api';
export function bookNote(raw: string, ocr = false) {
  let text = raw.replace(/\r\n?/g, '\n').trim();
  if (ocr) text = text.replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, '〔插图请参见原页〕');
  if (!text.includes('$') && !text.includes('\x60') && !/\\[[(]|\\begin\{/.test(text)) {
    text = text
      .split('\n')
      .map((line) => {
        const s = line.trim();
        return /\\(?:[dt]?frac|sqrt|sum|int|lim|alpha|beta|gamma|theta|sigma|pi|infty|prod|partial)\b/.test(
          s,
        ) && !/[一-鿿]/.test(s)
          ? '$$\n' + s + '\n$$'
          : line;
      })
      .join('\n');
  }
  const md = normalizeMath(text);
  if (!ocr) return md;
  return md
    .replace(/\$\$([\s\S]*?)\$\$/g, (_, s) => '\n\n$$\n' + s.trim() + '\n$$\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
export async function recoverBookNote(source: string) {
  const header = source.match(/^> [^\n]*第\s*\d+\s*页[^\n]*\n\n/)?.[0] || '';
  const text = source.slice(header.length).trim();
  if (!text || text.includes('$$')) return '';
  const md = await api()
    .noteSource(text)
    .catch(() => '');
  return md ? header + bookNote(md, true) : '';
}
