const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
async function read(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}
module.exports = function pageCache(root, books) {
  let legacy;
  // Only full-page records from older versions, never area or formula selections.
  async function index() {
    const map = new Map();
    const files = (await fs.readdir(root).catch(() => [])).filter((x) => /^[a-f0-9]{40}\.json$/.test(x));
    for (let i = 0; i < files.length; i += 12)
      await Promise.all(
        files.slice(i, i + 12).map(async (name) => {
          const file = path.join(root, name),
            r = await read(file),
            c = r?.context;
          if (!['exam', 'page'].includes(c?.source) || typeof r.text !== 'string' || !r.text.trim()) return;
          const k = JSON.stringify([c.bookId, c.page]),
            rank = /Pix2Text/i.test(r.lang) ? 2 : 1,
            prev = map.get(k);
          if (!prev || rank > prev.rank || (rank === prev.rank && r.savedAt > prev.at))
            map.set(k, { file, rank, at: r.savedAt });
        }),
      );
    return map;
  }
  async function info({ id, fileName }) {
    if (
      !id ||
      !fileName ||
      path.basename(fileName) !== fileName ||
      !/\.pdf$/i.test(fileName) ||
      fileName.includes(':')
    )
      throw Error('Invalid PDF');
    const stat = await fs.stat(path.join(books, fileName));
    const key = crypto
      .createHash('sha256')
      .update(JSON.stringify([id, fileName, stat.size, stat.mtimeMs]))
      .digest('hex');
    return { key, dir: path.join(root, 'pages41', key), mtime: stat.mtimeMs, size: stat.size };
  }
  function valid(n) {
    return Number.isSafeInteger(n) && n > 0;
  }
  return {
    clear() {
      legacy = undefined;
    },
    async load(book, start, end, precise) {
      if (!valid(start) || !valid(end) || end < start || end - start >= 32) throw Error('Invalid page range');
      const { dir, key, mtime, size } = await info(book);
      const pages = {}, mathPages = {}, blank = [];
      const counts = await read(path.join(dir,'count.json'));
      const totalPages = valid(counts?.totalPages) ? counts.totalPages : undefined;
      await Promise.all(
        Array.from({ length: end - start + 1 }, async (_, i) => {
          const n = start + i;
          const get = (suffix) => read(path.join(dir, n + suffix));
          // Hot cache reads must not enumerate thousands of files in the cache directory.
          let row = await get('.full.json');
          if (!row && !precise) row=await get('.fast.json');
          if (!row) {
            const prev=(await (legacy ??= index())).get(JSON.stringify([book.id,n]));
            if(prev?.at>=mtime)row=await read(prev.file);
          }
          if(row?.blank===true) {blank.push(n);return;}
          if(typeof row?.text!=='string'|| !row.text.trim())return;
          if(book.smart && !row.checked && (row.text.replace(/\s/g,'').length < 70 || book.math))return;
          if(book.math && !row.mathText && !row.checkedMath && (row.scanned || /[α-ωΑ-Ω∫∑∂∇√∞∏∈≤≥±≠=^_\u{1D400}-\u{1D7FF}]/u.test(row.text)))return;
          pages[n]=row.text;
          if(typeof row.mathText==='string' && row.mathText.trim())mathPages[n]=row.mathText;
        }),
      );
      return { key, pages, mathPages, totalPages, size, blank };
    },
    async save(book, key, rows) {
      if (!Array.isArray(rows) || !rows.length || rows.length > 32) return;
      const v = await info(book);
      if (v.key !== key) return [];
      await fs.mkdir(v.dir, { recursive: true });
      async function put(name, value) {
        const dest=path.join(v.dir,name);
        const tmp=dest+'.'+crypto.randomUUID()+'.tmp';
        try {
          await fs.writeFile(tmp,JSON.stringify(value));
          await fs.rename(tmp,dest);
          return true;
        } catch {
          await fs.unlink(tmp).catch(()=>{});
          return false;
        }
      }
      const stored=[];
      const totalPages=rows[0]?.totalPages;
      if(valid(totalPages) && (await read(path.join(v.dir,'count.json')))?.totalPages!==totalPages)
        await put('count.json',{totalPages});
      await Promise.all(rows.map(async ({page,text,fast,mathText,scanned,blank})=>{
        if(!valid(page)||typeof text!=='string'||(!text.trim() && blank!==true)||text.length>300000)return;
        const data={text,checked:!!book.smart,scanned:!!scanned,checkedMath:!!book.math,blank:blank===true};
        if(typeof mathText==='string' && mathText.length<=300000 && mathText.trim()) data.mathText=mathText;
        if(await put(page+(fast?'.fast.json':'.full.json'),data))stored.push(page);
      }));
      return stored.sort((a,b)=>a-b);
    },
  };
};
