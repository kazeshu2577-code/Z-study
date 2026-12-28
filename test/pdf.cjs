const fs = require('node:fs'),
  path = require('node:path');
const dir = path.join(__dirname, '../build/test-profile/data');
const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>'];
for (let i = 0; i < 2; i++)
  objects.push(
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 430 550] /Resources << /Font << /F1 5 0 R >> >> /Contents ' +
      (6 + i) +
      ' 0 R >>',
  );
objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
for (const s of ['First page', 'Calculus test']) {
  const body = 'BT /F1 20 Tf 60 400 Td (' + s + ') Tj ET\n';
  objects.push('<< /Length ' + body.length + ' >>\nstream\n' + body + 'endstream');
}
let txt = '%PDF-1.4\n',
  offset = [];
objects.forEach((o, i) => {
  offset.push(txt.length);
  txt += i + 1 + ' 0 obj\n' + o + '\nendobj\n';
});
const end = txt.length;
txt +=
  'xref\n0 8\n0000000000 65535 f \n' +
  offset.map((i) => String(i).padStart(10, '0') + ' 00000 n \n').join('') +
  'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n' +
  end +
  '\n%%EOF\n';
fs.mkdirSync(path.join(dir, 'books'), { recursive: true });
fs.writeFileSync(path.join(dir, 'books', 'test.pdf'), txt);
const file = path.join(dir, 'data.json');
const d = JSON.parse(fs.readFileSync(file));
d.books = [
  {
    id: 'pdf',
    title: 'PDF Sample',
    fileName: 'test.pdf',
    addedAt: Date.now(),
    format: 'pdf',
    size: txt.length,
    bookmarks: [],
    highlights: [],
  },
];
fs.writeFileSync(file, JSON.stringify(d));
