import type { Source } from '../types';
export type Passage = Source & { paper?: string; card?: string; question?: string };
export type Hit = Passage & { score: number; via: '关键词' | '语义' | '混合' };
const identity = (s: Passage) =>
  JSON.stringify([s.note, s.card, s.book, s.location, s.paper, s.question, s.label]);
type Ranked = { p: Passage; value: number };
function offer(list: Ranked[], p: Passage, value: number) {
  if (value <= 0 || (list.length === 32 && list[31].value >= value)) return;
  const prior = list.findIndex((t) => identity(t.p) === identity(p));
  if (prior !== -1) {
    if (list[prior].value >= value) return;
    list.splice(prior, 1);
  }
  list.push({ p, value });
  list.sort((a, b) => b.value - a.value);
  list.splice(32);
}
export function ranker(q: string, terms: string[]) {
  const words: Ranked[] = [],
    vectors: Ranked[] = [];
  const query = q.toLowerCase();
  return {
    keyword(p: Passage) {
      const s = p.text.toLowerCase(),
        label = p.label.toLowerCase();
      offer(
        words,
        p,
        terms.reduce((a, t) => a + Number(s.includes(t)) * 4 + Number(label.includes(t)), 0) +
          (s.includes(query) ? 7 : 0),
      );
    },
    similarity(p: Passage, n: number | null) {
      if (n !== null && Number.isFinite(n) && n >= 0.35) offer(vectors, p, n);
    },
    results() {
      const joined = new Map<string, Hit>();
      for (const list of [words, vectors]) {
        list.forEach(({ p }, index) => {
          const key = identity(p),
            prev = joined.get(key);
          // Reciprocal rank fusion treats exact and semantic scores on different scales.
          joined.set(key, {
            ...(prev || p),
            score: (prev?.score || 0) + 1 / (16 + index),
            via: prev ? '混合' : list === words ? '关键词' : '语义',
          });
        });
      }
      return [...joined.values()].sort((a, b) => b.score - a.score).slice(0, 8);
    },
  };
}
