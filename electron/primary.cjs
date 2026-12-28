'use strict';
// Scalar fields, each setting and each asset are independent rows. Entity order is only rewritten on structural changes.
module.exports = function primary(db, keys) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS fields(section TEXT,name TEXT,json TEXT NOT NULL,PRIMARY KEY(section,name)) WITHOUT ROWID;CREATE TABLE IF NOT EXISTS layout(kind TEXT PRIMARY KEY,ids TEXT NOT NULL);CREATE TABLE IF NOT EXISTS state44(singleton INTEGER PRIMARY KEY CHECK(singleton=1), generation INTEGER NOT NULL)',
  );
  const set = db.prepare(
    'INSERT INTO fields VALUES(?,?,?) ON CONFLICT(section,name) DO UPDATE SET json=excluded.json WHERE json<>excluded.json',
  );
  const remove = db.prepare('DELETE FROM fields WHERE section=? AND name=?');
  const list = db.prepare('SELECT name,json FROM fields WHERE section=?');
  const layout = db.prepare(
    'INSERT INTO layout VALUES(?,?) ON CONFLICT(kind) DO UPDATE SET ids=excluded.ids WHERE ids<>excluded.ids',
  );
  const generation = () => db.prepare('SELECT generation FROM state44').get()?.generation || 0;
  function checkOrder(kind, ids) {
    const unique = new Set(ids);
    if (unique.size !== ids.length || ids.some((id) => typeof id !== 'string' || !id))
      throw Error('无效或重复的记录编号：' + kind);
    layout.run(kind, JSON.stringify(ids));
  }
  function changes(part, updates) {
    if (!['meta', 'settings', 'assets'].includes(part)) throw Error('无效数据分区');
    for (const name of updates.drop) remove.run(part, name);
    for (const [name, value] of Object.entries(updates.put))
      if (value !== undefined) set.run(part, name, JSON.stringify(value));
  }
  function replace(data) {
    for (const k of keys)
      checkOrder(
        k,
        (data[k] || []).map((r) => r.id),
      );
    const meta = Object.fromEntries(
      Object.entries(data).filter(([k]) => !keys.includes(k) && !['settings', 'assets'].includes(k)),
    );
    for (const [part, obj] of Object.entries({
      meta,
      settings: data.settings || {},
      assets: data.assets || {},
    })) {
      changes(part, {
        put: obj,
        drop: list
          .all(part)
          .map((x) => x.name)
          .filter((key) => !Object.hasOwn(obj, key)),
      });
    }
    db.exec('INSERT INTO state44 VALUES(1,1) ON CONFLICT(singleton) DO UPDATE SET generation=generation+1');
  }
  function read() {
    if (!generation()) return null;
    const fields = (part) =>
      Object.fromEntries(list.all(part).map((row) => [row.name, JSON.parse(row.json)]));
    const data = { ...fields('meta'), settings: fields('settings'), assets: fields('assets') };
    for (const kind of keys) {
      const ids = JSON.parse(db.prepare('SELECT ids FROM layout WHERE kind=?').get(kind).ids);
      const map = new Map(
        db
          .prepare('SELECT id,json FROM items WHERE kind=?')
          .all(kind)
          .map((r) => [r.id, r.json]),
      );
      if (ids.length !== map.size || new Set(ids).size !== ids.length) throw Error('记录顺序不完整：' + kind);
      data[kind] = ids.map((id) => {
        const row = JSON.parse(map.get(id));
        if (row.id !== id) throw Error('记录编号与索引不一致：' + kind);
        return row;
      });
    }
    return data;
  }
  const lookup = db.prepare('SELECT json FROM items WHERE kind=? AND id=?');
  function apply(patch, put, drop) {
    if (generation() !== patch.generation) throw Error('资料已更新，请重新载入');
    for (const [k, group] of Object.entries(patch.groups)) {
      if (!keys.includes(k)) throw Error('无效记录类型');
      for (const row of group.put) {
        const before = lookup.get(k, row.id)?.json;
        if (!before && !group.order) throw Error('新增记录缺少位置');
        put(k, row, before);
      }
      for (const id of group.drop) drop(k, id);
      if (group.order) {
        const ids = new Set(
          db
            .prepare('SELECT id FROM items WHERE kind=?')
            .all(k)
            .map((x) => x.id),
        );
        if (ids.size !== group.order.length || group.order.some((id) => !ids.has(id)))
          throw Error('缺少记录：' + k);
        checkOrder(k, group.order);
      } else if (group.drop.length) throw Error('记录未重排');
    }
    for (const [part, updates] of Object.entries(patch.values)) changes(part, updates);
    if (!patch.generation) {
      if (keys.some((k) => !patch.groups[k]?.order)) throw Error('初始数据不完整');
      db.exec('INSERT INTO state44 VALUES(1,1)');
    }
  }
  return {
    read,
    generation,
    replace,
    apply,
    field: (part, name) => {
      const result = db.prepare('SELECT json FROM fields WHERE section=? AND name=?').get(part, name);
      return result && JSON.parse(result.json);
    },
  };
};
