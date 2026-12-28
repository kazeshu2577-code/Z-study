'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const images = { jpeg: 'jpg', png: 'png', gif: 'gif', webp: 'webp', avif: 'avif', bmp: 'bmp' };
function repairAssets(data, dir) {
  const assets = (data.assets ??= {});
  const known = new Set(Object.values(assets).map((x) => x.fileName));
  let changed = false;
  function register(fileName, name, mime) {
    if (known.has(fileName)) return;
    const id = fileName.split('.')[0];
    const stat = fs.lstatSync(path.join(dir, fileName), { throwIfNoEntry: false });
    if (!stat?.isFile() || Object.hasOwn(assets, id)) return;
    assets[id] = { id, fileName, name, mime, size: stat.size, createdAt: Math.floor(stat.birthtimeMs) };
    known.add(fileName);
    changed = true;
  }
  for (const note of data.notes || []) {
    for (const m of String(note.content || '').matchAll(
      /qj:\/\/media\/assets\/([a-z0-9_-]+\.(png|jpe?g|webp|gif|bmp|avif|bin))(?=[\s)"'?#>]|$)/gi,
    )) {
      register(m[1], '笔记插图', 'image/' + m[2].toLowerCase().replace(/^jpg$/, 'jpeg'));
    }
  }
  return changed;
}
// Content-addressed filenames let repeated saves and the final open sheet share one image.
function externalize(data, dir) {
  let changed = false;
  function store(value, name) {
    if (typeof value !== 'string' || !value.startsWith('data:image/')) return value;
    const match = /^data:image\/(jpeg|png|gif|webp|avif|bmp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
    if (!match) return value;
    const bytes = Buffer.from(match[2], 'base64');
    if (!bytes.length) return value;
    const id = 'img-' + crypto.createHash('sha256').update(bytes).digest('hex');
    const fileName = id + '.' + images[match[1]],
      dest = path.join(dir, fileName);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(dest)) {
      const tmp = dest + '.tmp-' + crypto.randomUUID();
      fs.writeFileSync(tmp, bytes, { flag: 'wx' });
      fs.renameSync(tmp, dest);
    } else if (!fs.lstatSync(dest).isFile() || !fs.readFileSync(dest).equals(bytes)) return value;
    (data.assets ??= {})[id] ??= {
      id,
      fileName,
      name,
      mime: 'image/' + match[1],
      size: bytes.length,
      createdAt: Math.floor(fs.statSync(dest).birthtimeMs),
    };
    changed = true;
    return 'qj://media/assets/' + fileName;
  }
  for (const book of data.books || []) if (book.coverUrl) book.coverUrl = store(book.coverUrl, '电子书封面');
  for (const a of data.paperAttempts || []) {
    if (a.drawing) a.drawing = store(a.drawing, '手写草稿');
    if (Array.isArray(a.pages4)) a.pages4 = a.pages4.map((x) => store(x, '手写草稿'));
  }
  return changed;
}
module.exports = { repairAssets, externalize };
