'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { isDeepStrictEqual: eq } = require('node:util');
const keys = [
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
];
function merge(local, remote, base = {}, trash) {
  const result = structuredClone(local);
  const conflicts = [];
  for (const k of keys) {
    const map = (d) => new Map((d[k] || []).map((v) => [v.id, v]));
    const a = map(local),
      b = map(remote),
      c = map(base);
    const out = [];
    for (const id of new Set([...a.keys(), ...b.keys()])) {
      const x = a.get(id),
        y = b.get(id),
        z = c.get(id);
      if (eq(x, y) || eq(y, z)) {
        if (x) out.push(x);
        continue;
      }
      if (eq(x, z)) {
        if (y) out.push(y);
        continue;
      }
      if (!x || !y) {
        out.push(x || y);
        continue;
      }
      if (k === 'notes') {
        const other = {
          ...y,
          id: crypto.randomUUID(),
          title: '同步副本 · ' + (y.title || '未命名'),
          deletedAt: null,
          conflictOf: id,
        };
        out.push(x, other);
        conflicts.push(other.id);
      } else if (k === 'books') {
        const union = (field) =>
          Array.from(new Map([...(y[field] || []), ...(x[field] || [])].map((i) => [i.id, i])).values());
        out.push({
          ...((x.lastReadAt || 0) >= (y.lastReadAt || 0) ? x : y),
          bookmarks: union('bookmarks'),
          highlights: union('highlights'),
          ocrTexts: { ...y.ocrTexts, ...x.ocrTexts },
        });
      } else
        out.push(
          (x.updatedAt || x.endedAt || local.updatedAt) >= (y.updatedAt || y.endedAt || remote.updatedAt)
            ? x
            : y,
        );
    }
    result[k] = out;
  }
  result.assets = require('./syncAssets511.cjs').mergeAssets(local, remote, base, result, trash);
  result.updatedAt = Math.max(Date.now(), local.updatedAt || 0, remote.updatedAt || 0);
  return { result, conflicts };
}
function archive(root) {
  const db = new DatabaseSync(path.join(root, 'study.sqlite'));
  db.exec(
    "PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS items(kind TEXT,id TEXT,json TEXT,PRIMARY KEY(kind,id)); CREATE TABLE IF NOT EXISTS history(seq INTEGER PRIMARY KEY,note TEXT,at INTEGER,json TEXT); CREATE INDEX IF NOT EXISTS versions ON history(note,seq); CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(id UNINDEXED,body,tokenize='trigram');",
  );
  const corpus = require('./searchIndex.cjs')(db, root);
  let rebuild = db.prepare('PRAGMA user_version').get().user_version < 2;
  const get = db.prepare('SELECT id,json FROM items WHERE kind=?');
  const put = db.prepare('INSERT OR REPLACE INTO items VALUES(?,?,?)');
  const drop = db.prepare('DELETE FROM items WHERE kind=? AND id=?');
  db.exec('CREATE TABLE IF NOT EXISTS checkpoint(note TEXT PRIMARY KEY, stamp INTEGER)');
  const clock = db.prepare('SELECT stamp FROM checkpoint WHERE note=?');
  const tick = db.prepare('INSERT OR REPLACE INTO checkpoint VALUES(?,?)');
  const trim = db.prepare(
    'DELETE FROM history WHERE note=? AND seq < (SELECT seq FROM history WHERE note=? ORDER BY seq DESC LIMIT 1 OFFSET 49)',
  );
  const previous = db.prepare('INSERT INTO history(note,at,json) VALUES(?,?,?)');
  // Route single-note changes by FTS rowid. Backfill the legacy index once.
  db.exec('CREATE TABLE IF NOT EXISTS noteSearch44(id TEXT PRIMARY KEY, rid INTEGER UNIQUE)');
  if (db.prepare('PRAGMA user_version').get().user_version < 3)
    db.exec('INSERT OR REPLACE INTO noteSearch44 SELECT id,rowid FROM search');
  const remove = db.prepare('DELETE FROM search WHERE rowid=(SELECT rid FROM noteSearch44 WHERE id=?)');
  const unlink = db.prepare('DELETE FROM noteSearch44 WHERE id=?');
  const link = db.prepare('INSERT INTO noteSearch44 VALUES(?,?)');
  function eraseNote(id) {
    remove.run(id);
    unlink.run(id);
  }
  const index = db.prepare('INSERT INTO search VALUES(?,?)');
  const storage = require('./primary.cjs')(db, keys);
  function writeRow(k, o, before) {
    const json = JSON.stringify(o);
    if (rebuild || before !== json) corpus.update(k, o.id, o);
    if (before === json) return;
    if (k === 'notes') {
      if (before) {
        const n = JSON.parse(before);
        const now = Date.now(),
          last = clock.get(o.id)?.stamp || 0;
        const oldText = n.content || '',
          newText = o.content || '';
        let large = Math.abs(oldText.length - newText.length) >= 200;
        if (!large && oldText !== newText) {
          let diff = 0;
          for (let i = 0; i < Math.min(oldText.length, newText.length); i++)
            if (oldText[i] !== newText[i] && ++diff >= 200) {
              large = true;
              break;
            }
          if (large) {
            // A single insertion near the top shifts the entire suffix.
            let a = 0,
              b = 0,
              len = Math.min(oldText.length, newText.length);
            while (a < len && oldText[a] === newText[a]) a++;
            while (b < len - a && oldText.at(-1 - b) === newText.at(-1 - b)) b++;
            large = Math.max(oldText.length, newText.length) - a - b >= 200;
          }
        }
        if (now - last >= 180000 || large || !!n.deletedAt !== !!o.deletedAt) {
          previous.run(o.id, n.updatedAt || now, before);
          tick.run(o.id, now);
          trim.run(o.id, o.id);
        }
      }
      eraseNote(o.id);
      if (!o.deletedAt)
        link.run(o.id, index.run(o.id, [o.title, o.content, ...(o.tags || [])].join('\n')).lastInsertRowid);
    }

    put.run(k, o.id, json);
  }
  function dropRow(k, id) {
    if (k === 'notes') {
      eraseNote(id);
      db.prepare('DELETE FROM history WHERE note=?').run(id);
      db.prepare('DELETE FROM checkpoint WHERE note=?').run(id);
    }
    corpus.update(k, id, null);

    drop.run(k, id);
  }
  let revision=0;
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      work();
      if (db.prepare('PRAGMA user_version').get().user_version < 3) db.exec('PRAGMA user_version=3');
      db.exec('COMMIT');revision++;
      rebuild = false;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  function save(data, commit = () => {}) {
    transaction(() => {
      for (const k of keys) {
        const old = new Map(get.all(k).map((v) => [v.id, v.json]));
        for (const o of data[k] || []) {
          writeRow(k, o, old.get(o.id));
          old.delete(o.id);
        }
        for (const id of old.keys()) dropRow(k, id);
      }
      storage.replace(data);
      commit();
    });
  }
  return {
    save,
    load: storage.read,
    generation: storage.generation, revision:()=>revision,
    field: storage.field,
    patch: (changes) => transaction(() => storage.apply(changes, writeRow, dropRow)),
    corpus,
    historyRefs:()=>db.prepare('SELECT json FROM history').iterate(),
    history: (id) =>
      db
        .prepare('SELECT at,json FROM history WHERE note=? ORDER BY seq DESC LIMIT 50')
        .all(id)
        .map((h) => ({ ...JSON.parse(h.json), updatedAt: h.at })),
    find: (q) =>
      Array.from(q).length < 3
        ? db
            .prepare('SELECT id FROM search WHERE instr(lower(body),lower(?))>0 LIMIT 80')
            .all(q)
            .map((r) => r.id)
        : db
            .prepare('SELECT id FROM search WHERE search MATCH ? ORDER BY rank LIMIT 80')
            .all('"' + q.replaceAll('"', '""') + '"')
            .map((r) => r.id),
    close: () => db.close(),
  };
}
function syncFiles(a, b, d, cache={}) {
  const sha = (f) => {
 const stamp=require('./transfer51.cjs').tag(f);if(cache[f]?.stamp===stamp)return cache[f].digest;
    const buf = Buffer.allocUnsafe(1024 * 1024),
      hash = crypto.createHash('sha256'),
      fd = fs.openSync(f, 'r');
    try {
      for (;;) {
        const n = fs.readSync(fd, buf, 0, buf.length, null);
        if (!n) break;
        hash.update(buf.subarray(0, n));
      }
      const digest=hash.digest('hex');cache[f]={stamp,digest};return digest;
    } finally {
      fs.closeSync(fd);
    }
  };
  for (const [sub, list] of [
    ['assets', Object.values(d.assets)],
    ['books', d.books],
  ]) {
    for (const root of [a, b]) fs.mkdirSync(path.join(root, sub), { recursive: true });
    for (const item of list) {
      const f = item.fileName;
      if (!f || path.basename(f) !== f || /[:\\/]/.test(f) || f === '..') throw Error('非法附件名');
      const x = path.join(a, sub, f),
        y = path.join(b, sub, f);
      if (!fs.existsSync(x) && !fs.existsSync(y)) {
        if (item.deletedAt) continue;
        throw Error('缺少文件 ' + f);
      }
      if (!fs.existsSync(x) || !fs.existsSync(y)) {
        const [from, to] = fs.existsSync(x) ? [x, y] : [y, x],
          tmp = to + '.tmp-' + crypto.randomUUID();
        fs.copyFileSync(from, tmp);
        if (sha(tmp) !== sha(from)) throw Error('校验失败 ' + f);
        fs.renameSync(tmp, to);
      } else if (fs.statSync(x).size !== fs.statSync(y).size || sha(x) !== sha(y))
        throw Error('附件内容冲突，已停止同步 ' + f);
    }
  }
}
module.exports = { merge, archive, syncFiles };
