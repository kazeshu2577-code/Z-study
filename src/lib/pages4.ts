import type { Book, Entry4 } from '../types';
import type { Step } from './jobs4';
import { readBookBytes, readBookText } from '../modules/books/io';
export type Page4 = { loc: string; text: string; no: number };
export async function pages4(
  book: Book,
  check: Step,
  consume: (p: Page4) => Promise<void>,
  start = 1,
  end = Number.MAX_SAFE_INTEGER,
  precise = false,
  ranges?: number[][],
) {
  const put = async (no: number, text: string, loc: string, n: number) => {
    await check(book.title + ' · ' + no + ' / ' + n);
    if (text.trim()) await consume({ no, loc, text: text.trim() });
  };
  if (book.format === 'pdf') {
    const { readPdfExamRange } = await import('./bookExamText');
    let cached = 0,
      lastUpdate = -Infinity;
    const result = await readPdfExamRange(
      book,
      start,
      end,
      (p) => {
        cached = p.cachedPages;
      },
      undefined,
      async (no, text, n) => {
        const now = performance.now();
        if (now - lastUpdate > 120) {
          await check(book.title + ' · ' + no + ' / ' + n + ' · 已复用 ' + cached + ' 页');
          lastUpdate = now;
        } else await check();
        if (text) await consume({ no, text, loc: String(no) });
      },
      precise,
      ranges,
      {output:'plain',checkpoint:()=>check()},
    );
    await check(
      '已读取 ' + result.pagesWithText + ' 页 · 复用 ' + cached + ' 页 · 无文字 ' + (result.emptyPages-result.failedPages.length) + ' 页 · 失败 '+result.failedPages.length+' 页',
    );
    return result;
  } else if (book.format === 'epub') {
    const { default: Zip } = await import('jszip'),
      zip = await Zip.loadAsync(await readBookBytes(book.fileName));
    const parse = async (path: string) =>
      new DOMParser().parseFromString(await zip.file(path)!.async('text'), 'application/xml');
    const path = (await parse('META-INF/container.xml')).querySelector('rootfile')?.getAttribute('full-path');
    if (!path) throw Error('EPUB 缺少书籍清单');
    const doc = await parse(path),
      spine = [...doc.querySelectorAll('itemref')];
    for (let i = start - 1; i < Math.min(end, spine.length); i++) {
      const href = doc.getElementById(spine[i].getAttribute('idref') || '')?.getAttribute('href');
      if (!href) continue;
      const f = decodeURIComponent(new URL(href, 'https://book.invalid/' + path).pathname.slice(1));
      if (!zip.file(f)) continue;
      const el = await parse(f);
      el.querySelectorAll('script,style').forEach((s) => s.remove());
      const words = [...el.querySelectorAll('h1,h2,h3,h4,p,li')].map((x) => x.textContent).join('\n');
      await put(i + 1, words || el.querySelector('body')?.textContent || '', href, spine.length);
    }
  } else {
    const raw = await readBookText(book.fileName);
    const points = [0];
    for (const m of raw.matchAll(
      /^(?:#{1,5}\s+|第[一二三四五六七八九十百千零〇0-9]+[章节篇卷]|chapter\s+\d+)/gim,
    ))
      if (m.index) points.push(m.index);
    points.push(raw.length);
    let i = 0;
    for (let j = 0; j < points.length - 1; j++)
      for (let k = points[j]; k < points[j + 1]; k += 2100) {
        i++;
        if (i >= start && i <= end)
          await put(
            i,
            raw.slice(k, Math.min(k + 2100, points[j + 1])),
            (k / raw.length).toFixed(6),
            Math.max(i, Math.ceil(raw.length / 2100)),
          );
      }
  }
}
export function ranges4(raw: string) {
  const out = new Set<number>();
  for (const s of raw.split(/[,，、]/)) {
    const m = /^\s*(\d+)(?:\s*[-–至]\s*(\d+))?\s*$/.exec(s);
    if (!m || +m[1] < 1 || +(m[2] || m[1]) < +m[1] || +(m[2] || m[1]) > 1000000)
      throw Error('请按 1-8, 16, 22-28 格式输入有效页码');
    for (let n = +m[1]; n <= +(m[2] || m[1]); n++) out.add(n);
  }
  return [...out]
    .sort((a, b) => a - b)
    .reduce((a, n) => {
      const p = a.at(-1);
      if (p && p[1] + 1 === n) p[1] = n;
      else a.push([n, n]);
      return a;
    }, [] as number[][]);
}
export function entries4(list: unknown, parts: Page4[]): Entry4[] {
  if (!Array.isArray(list)) return [];
  const m = new Map(parts.map((p) => [p.no, p.loc]));
  const out: Entry4[] = [];
  for (const r of list) {
    const loc = m.get(Number(r?.n)),
      title = String(r?.title || '')
        .trim()
        .slice(0, 96);
    if (!loc || !title || out.some((x) => x.loc === loc && x.title === title)) continue;
    out.push({ loc, title, level: r.level === 2 ? 2 : 1 });
  }
  return out.sort((a, b) => parts.findIndex((p) => p.loc === a.loc) - parts.findIndex((p) => p.loc === b.loc));
}
