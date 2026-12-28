'use strict';
const fs = require('node:fs/promises'),
  path = require('node:path');
const indexedKinds = new Set(['flashcards', 'papers', 'paperAttempts', 'books']);
function searchIndex(db, root) {
  db.exec(
    "CREATE VIRTUAL TABLE IF NOT EXISTS corpus43 USING fts5(kind UNINDEXED,owner UNINDEXED,info UNINDEXED,body, tokenize='trigram');CREATE TABLE IF NOT EXISTS corpusMap43(kind TEXT,owner TEXT,rowId INTEGER PRIMARY KEY);CREATE INDEX IF NOT EXISTS owners43 ON corpusMap43(kind,owner)",
  );
  const insert = db.prepare('INSERT INTO corpus43 VALUES(?,?,?,?)');
  const record = db.prepare('INSERT INTO corpusMap43 VALUES(?,?,?)');
  const remove = db.prepare(
    'DELETE FROM corpus43 WHERE rowid IN (SELECT rowId FROM corpusMap43 WHERE kind=? AND owner=?)',
  );
  const unlink = db.prepare('DELETE FROM corpusMap43 WHERE kind=? AND owner=?');
  const indexed = db.prepare('SELECT 1 FROM corpusMap43 WHERE kind=? AND owner=? LIMIT 1');
  function erase(kind, id) {
    remove.run(kind, id);
    unlink.run(kind, id);
  }
  function add(kind, id, info, text) {
    const result = insert.run(kind, id, JSON.stringify(info), String(text));
    record.run(kind, id, result.lastInsertRowid);
  }
  function update(kind, id, obj) {
    if (!indexedKinds.has(kind)) return;
    erase(kind, id);
    if (!obj || obj.deletedAt || obj.archived) return;
    if (kind === 'flashcards')
      add(kind, id, { title: obj.prompt }, [obj.prompt, obj.answer, obj.subject].join('\n'));
    if (kind === 'books')
      for (const [page, text] of Object.entries(obj.ocrTexts || {}))
        if (text) add(kind, id, { title: obj.title, page: +page }, text);
    if (kind === 'papers' || kind === 'paperAttempts') {
      const paper = obj.snapshot || obj;
      if (kind === 'papers') add(kind, id, { title: paper.title }, paper.title + ' ' + (paper.subject || ''));
      for (const q of paper.questions || []) {
        if (kind === 'paperAttempts' && !((obj.scores?.[q.id] ?? q.score) < q.score)) continue;
        const fields = [
          q.stem,
          ...(q.options || []),
          q.answer,
          q.explanation,
          obj.answers?.[q.id],
          obj.reasons?.[q.id],
        ];
        add(kind, id, { title: paper.title, stem: q.stem }, fields.join('\n'));
      }
    }
  }
  function query(q, ocr = false) {
    q = String(q || '')
      .trim()
      .slice(0, 256);
    if (!q) return [];
    const long = Array.from(q).length >= 3;
    const where = long ? 'corpus43 MATCH ?' : 'instr(lower(body),lower(?))>0';
    const term = long ? '"' + q.replaceAll('"', '""') + '"' : q;
    return db
      .prepare(
        'SELECT kind,owner,info,body FROM corpus43 WHERE kind' +
          (ocr ? '=' : '<>') +
          "'ocr' AND " +
          where +
          (long ? ' ORDER BY rank' : '') +
          ' LIMIT 45',
      )
      .all(term)
      .map(({ kind, owner, info, body }) => {
        const at = Math.max(0, body.toLowerCase().indexOf(q.toLowerCase()) - 55);
        return { kind, id: owner, ...JSON.parse(info), text: ocr ? body : body.slice(at, at + 210) };
      });
  }
  let load,
    version = 0;
  function ocr(hash, c) {
    if (!c?.text || typeof c.text !== 'string') return;
    erase('ocr', hash);
    add('ocr', hash, { hash, context: c.context, lang: c.lang || '', savedAt: c.savedAt || 0 }, c.text);
  }
  async function scan(stamp) {
    const dir = path.join(root, 'ocr-cache');
    const files = (await fs.readdir(dir).catch(() => [])).filter((s) => /^[\da-f]{40,64}\.json$/i.test(s));
    const available = new Set(files.map((f) => f.slice(0, -5)));
    for (const row of db.prepare("SELECT owner FROM corpusMap43 WHERE kind='ocr'").all())
      if (!available.has(row.owner)) erase('ocr', row.owner);
    for (let i = 0; i < files.length && stamp === version; i += 12) {
      await Promise.all(
        files.slice(i, i + 12).map(async (f) => {
          const hash = f.slice(0, -5);
          if (indexed.get('ocr', hash)) return;
          try {
            const c = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
            if (stamp === version && !indexed.get('ocr', hash)) ocr(hash, c);
          } catch {}
        }),
      );
      await new Promise((r) => setImmediate(r));
    }
  }
  return {
    update,
    query,
    ocr,
    async searchOcr(q) {
      await (load ??= scan(version));
      return query(q, true).sort((a, b) => b.savedAt - a.savedAt);
    },
    clear() {
      version++;
      load = undefined;
      db.exec("DELETE FROM corpus43 WHERE kind='ocr'; DELETE FROM corpusMap43 WHERE kind='ocr'");
    },
  };
}
module.exports = searchIndex;
