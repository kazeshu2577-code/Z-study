// 把测试电子书注入到应用数据（用于阅读器自检）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(process.cwd(), 'build', 'test-profile', 'data');
const booksDir = path.join(dataDir, 'books');
const dataFile = path.join(dataDir, 'data.json');
fs.mkdirSync(booksDir, { recursive: true });

const d = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const defs = [
  { id: 'b_sample_pdf', src: 'zstudy-sample.pdf', fileName: 'sample_pdf.pdf', title: 'Z-study · 阅读示例（PDF）', author: 'Z-study', format: 'pdf' },
  { id: 'b_sample_epub', src: 'zstudy-sample.epub', fileName: 'sample_epub.epub', title: 'Z-study · 阅读示例（EPUB）', author: 'Z-study', format: 'epub' },
  { id: 'b_sample_txt', src: 'zstudy-sample.txt', fileName: 'sample_txt.txt', title: 'Z-study · 阅读示例（TXT）', author: 'Z-study', format: 'txt' },
  { id: 'b_sample_md', src: 'zstudy-sample.md', fileName: 'sample_md.md', title: 'Z-study · 阅读示例（MD）', author: 'Z-study', format: 'md' },
];
d.books = (d.books || []).filter((b) => !defs.some((x) => x.id === b.id));
for (const x of defs) {
  const from = path.join(root, 'tools', 'fixtures', x.src);
  const to = path.join(booksDir, x.fileName);
  fs.copyFileSync(from, to);
  d.books.push({
    id: x.id,
    title: x.title,
    author: x.author,
    format: x.format,
    fileName: x.fileName,
    size: fs.statSync(to).size,
    addedAt: Date.now(),
    bookmarks: [],
    highlights: [],
  });
}
d.updatedAt = Date.now();
fs.writeFileSync(dataFile, JSON.stringify(d));
console.log('injected books:', d.books.map((b) => b.id).join(', '));
