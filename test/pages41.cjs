const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const make = require('../electron/pages41.cjs');
test('整页缓存按文件和模式隔离，不读取选区、损坏记录或过期内容', async (t) => {
  const dir = await fs.mkdtemp(path.join(__dirname, '../build/page-check-'));
  const book = { id: 'b', fileName: 'sample.pdf' };
  const file = path.join(dir, book.fileName);
  const files = [];
  async function put(name, raw) {
    const f = path.join(dir, name);
    files.push(f);
    await fs.writeFile(f, raw);
  }
  await put(book.fileName, 'test');
  const write = (id, source, page, text, savedAt = Date.now() + 2000, lang = 'zh') =>
    put(
      String(id).padStart(40, '0') + '.json',
      JSON.stringify({ context: { bookId: 'b', source, page }, text, lang, savedAt }),
    );
  await write(1, 'page', 1, 'old');
  await write(2, 'area', 2, 'crop');
  await write(3, 'formula', 3, 'equation');
  await write(4, 'exam', 1, 'better', Date.now() + 1000, 'Pix2Text');
  await write(5, 'page', 4, 'expired', 100);
  await put('a'.repeat(40) + '.json', '{');
  const cache = make(dir, dir);
  const load = (precise = false) => cache.load(book, 1, 6, precise);
  const { key, pages } = await load();
  assert.deepEqual(pages, { 1: 'better' });
  await cache.save(book, key, [
    { page: 2, text: 'fast', fast: true },
    { page: 3, text: 'native', fast: false },
    { page: 4, text: ' ', fast: true },
  ]);
  assert.deepEqual((await load()).pages, { 1: 'better', 2: 'fast', 3: 'native' });
  assert.deepEqual((await load(true)).pages, { 1: 'better', 3: 'native' });
  assert.deepEqual((await cache.load({ ...book, id: 'new' }, 1, 6, false)).pages, {});
  await cache.save(book, key, [{ page: 2, text: 'precise', fast: false }]);
  assert.equal((await load()).pages[2], 'precise');
  await assert.rejects(cache.load(book, 1, 33, false));
  await assert.rejects(cache.load({ ...book, fileName: '../other.pdf' }, 1, 2, false));
  const future = new Date(Date.now() + 10000);
  await fs.utimes(file, future, future);
  await cache.save(book, key, [{ page: 3, text: 'wrong', fast: false }]);
  assert.deepEqual((await load()).pages, {});
  const folder = path.join(dir, 'pages41', key);
  for (const f of files) await fs.unlink(f);
  for (const f of await fs.readdir(folder)) await fs.unlink(path.join(folder, f));
  await fs.rmdir(folder);
  await fs.rmdir(path.join(dir, 'pages41'));
  await fs.rmdir(dir);
});
