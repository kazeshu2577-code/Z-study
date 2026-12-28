import type { Data } from '../types';
export const collections = [
  'notes',
  'folders',
  'books',
  'courses',
  'reminders',
  'studySessions',
  'flashcards',
  'reviews',
  'goals',
  'links',
  'recaps',
  'exams',
  'papers',
  'paperAttempts',
  'preferenceCopies',
] as const;
type Entity = { id: string };
type MapValue = Record<string, unknown>;
type Change = { put: Entity[]; drop: string[]; order?: string[] };
export type ChangeSet = {
  generation: number;
  groups: Record<string, Change>;
  values: Record<string, { put: MapValue; drop: string[] }>;
};
export function delta(previous: Data | null, current: Data, generation: number): ChangeSet {
  const patch: ChangeSet = { generation, groups: {}, values: {} };
  for (const key of collections) {
    const a: Entity[] = previous?.[key] || [],
      b: Entity[] = current[key] || [];
    if (previous && previous[key] === current[key]) continue;
    const old = new Map(a.map((row) => [row.id, row]));
    let moved = !previous || a.length !== b.length;
    const put = [];
    for (let i = 0; i < b.length; i++) {
      const row = b[i];
      if (old.get(row.id) !== row) put.push(row);
      if (a[i]?.id !== row.id) moved = true;
      old.delete(row.id);
    }
    if (put.length || moved)
      patch.groups[key] = { put, drop: [...old.keys()], order: moved ? b.map((v) => v.id) : undefined };
  }
  function values(k: string, a: MapValue, b: MapValue) {
    if (a === b) return;
    const put = Object.fromEntries(Object.entries(b).filter(([key, v]) => v !== undefined && a[key] !== v));
    const drop = Object.keys(a).filter((key) => b[key] === undefined);
    if (drop.length || Object.keys(put).length) patch.values[k] = { put, drop };
  }
  values('assets', previous?.assets || {}, current.assets);
  values('settings', (previous?.settings || {}) as MapValue, current.settings as unknown as MapValue);
  const meta = (d: Data | null) =>
    Object.fromEntries(
      Object.entries(d || {}).filter(([k]) => !['settings', 'assets', ...collections].includes(k)),
    );
  values('meta', meta(previous), meta(current));
  return patch;
}
// Reapply only unsaved fields after a folder pull. Keep both versions of conflicting notes.
export function rebase(before: Data, local: Data, remote: Data, newId: () => string): Data {
  const out = { ...remote } as unknown as MapValue;
  const patch = delta(before, local, 0);
  for (const [section, changes] of Object.entries(patch.values)) {
    const target = section === 'meta' ? out : { ...(out[section] as MapValue) };
    for (const key of changes.drop) delete target[key];
    Object.assign(target, changes.put);
    if (section !== 'meta') out[section] = target;
  }
  for (const [kind, group] of Object.entries(patch.groups)) {
    const rows = new Map((out[kind] as Entity[]).map((row) => [row.id, row]));
    for (const id of group.drop) rows.delete(id);
    const original = kind === 'notes' ? new Map(before.notes.map((n) => [n.id, n])) : null;
    for (const row of group.put) {
      const other = rows.get(row.id);
      if (original && other) {
        const theirs = other as Data['notes'][number],
          ours = row as typeof theirs,
          base = original.get(row.id);
        const same = (a: typeof theirs, b?: typeof theirs) =>
          a.content === b?.content && a.title === b?.title && !!a.deletedAt === !!b?.deletedAt;
        if (!same(theirs, base) && !same(theirs, ours) && !same(ours, base)) {
          const id = newId();
          rows.set(id, {
            ...theirs,
            id,
            title: '同步副本 · ' + theirs.title,
            deletedAt: undefined,
          } as typeof theirs);
        }
      }
      rows.set(row.id, row);
    }
    const ordered: Entity[] = [];
    for (const id of group.order || []) {
      const row = rows.get(id);
      if (row) {
        ordered.push(row);
        rows.delete(id);
      }
    }
    out[kind] = ordered.concat([...rows.values()]);
  }
  return out as unknown as Data;
}
