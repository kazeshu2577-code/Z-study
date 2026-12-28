export const budget = 16000;
export function sample(text: string, limit = budget) {
  if (text.length <= limit) return text;
  // Each window contributes a passage, including the last paragraph.
  const n = Math.max(2, Math.floor(limit / 420)),
    len = Math.floor(limit / n) - 8;
  return Array.from({ length: n }, (_, i) => {
    const j = Math.floor((i * (text.length - len)) / (n - 1));
    return text.slice(j, j + len).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, '');
  }).join('\n…\n');
}
export function portions(s: string) {
  const out: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = Math.min(s.length, i + budget);
    if (j < s.length) {
      const b = Math.max(s.lastIndexOf('\n', j - 1), s.lastIndexOf('。', j - 1));
      if (b > i + budget * 0.78) j = b + 1;
      if (/[\uD800-\uDBFF]/.test(s[j - 1])) j--;
    }
    out.push(s.slice(i, j));
    i = j;
  }
  return out;
}
export async function digest(s: string, send: (part: string, i: number, total: number) => Promise<string>) {
  const pieces = portions(s),
    out: string[] = [];
  for (const part of pieces) {
    const result = await send(part, out.length + 1, pieces.length);
    if (!result.trim()) throw Error('有一批未返回内容，已停止。');
    out.push(sample(result, 1400));
  }
  return sample(out.join('\n\n'));
}
