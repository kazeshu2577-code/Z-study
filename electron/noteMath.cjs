const path = require('node:path');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
module.exports = function noteMath(cache, legacy, spoken) {
  const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
  const folder = path.join(cache, 'math-source');
  let index;
  async function remember(text, md) {
    if (!text || !md || text === md || md.length > 1500000) return;
    try {
      await fs.mkdir(folder, { recursive: true });
      const file = path.join(folder, hash(text) + '.json');
      await fs.writeFile(file, JSON.stringify({ text, md }));
    } catch {}
  }
  // Older workers kept their original Markdown in a temporary directory.
  // Require an exact comparison after the original speech transformation.
  async function scan() {
    const map = new Map();
    for (const dir of await fs.readdir(legacy, { withFileTypes: true }).catch(() => [])) {
      if (!dir.isDirectory() || !/^m\d+$/.test(dir.name)) continue;
      const loc = path.join(legacy, dir.name);
      for (const f of await fs.readdir(loc, { withFileTypes: true }).catch(() => [])) {
        if (!f.isFile() || !f.name.endsWith('.md')) continue;
        const file = path.join(loc, f.name);
        try {
          if ((await fs.stat(file)).size > 1500000) continue;
          const md = await fs.readFile(file, 'utf8');
          const id = hash(spoken(md));
          map.set(id, map.has(id) ? null : file);
        } catch {}
      }
    }
    return map;
  }
  async function recover(text) {
    if (typeof text !== 'string' || text.length < 1 || text.length > 1500000) return '';
    const id = hash(text);
    try {
      const saved = JSON.parse(await fs.readFile(path.join(folder, id + '.json'), 'utf8'));
      if (saved.text === text && typeof saved.md === 'string') return saved.md;
    } catch {}
    if (text.length < 40) return '';
    const file = (await (index ??= scan())).get(id);
    if (!file) return '';
    const md = await fs.readFile(file, 'utf8').catch(() => '');
    if (!md || spoken(md) !== text) return '';
    await remember(text, md);
    return md;
  }
  return {
    remember,
    recover,
    clear() {
      index = undefined;
    },
  };
};
