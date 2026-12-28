// 将 pdfjs-dist 的 wasm 解码器 / CMaps / 标准字体复制到 public/pdfjs，
// 由 Vite 构建时复制进 dist/pdfjs，并通过 qj://lib/pdfjs/ 协议提供给 PDF 阅读器。
// 没有这些资源，扫描版 PDF（JBIG2 / JPEG2000 图片）会解码失败而显示空白或黑页。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = path.join(root, 'node_modules', 'pdfjs-dist');
const dstRoot = path.join(root, 'public', 'pdfjs');

if (!fs.existsSync(srcRoot)) {
  console.error('[pdfjs-assets] 找不到 node_modules/pdfjs-dist，请先 npm install');
  process.exit(1);
}

fs.rmSync(dstRoot, { recursive: true, force: true });
const dirs = ['wasm', 'cmaps', 'standard_fonts'];
let total = 0;
for (const dir of dirs) {
  const from = path.join(srcRoot, dir);
  if (!fs.existsSync(from)) {
    console.warn(`[pdfjs-assets] 跳过缺失目录 ${dir}`);
    continue;
  }
  const to = path.join(dstRoot, dir);
  fs.mkdirSync(to, { recursive: true });
  let n = 0;
  for (const ent of fs.readdirSync(from, { withFileTypes: true })) {
    if (!ent.isFile()) continue;
    fs.copyFileSync(path.join(from, ent.name), path.join(to, ent.name));
    n++;
  }
  total += n;
  console.log(`[pdfjs-assets] ${dir}: ${n} files`);
}
console.log(`[pdfjs-assets] done: ${total} files -> public/pdfjs`);
