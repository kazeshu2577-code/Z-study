// 生成测试用电子书样例（PDF / EPUB / TXT / MD）到 tools/fixtures/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const JSZip = require('jszip');
const dir = path.dirname(fileURLToPath(import.meta.url)).replace(/fixtures$/, 'fixtures');

/* ---------------- 简易 PDF ---------------- */
function esc(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}
const pdfPages = [
  [
    ['Z-study Study Notes', 26],
    ['Sample PDF · Chapter 1', 16],
    ['', 12],
    ['1.  Make a plan before you start.', 13],
    ['2.  Read actively and take notes in your own words.', 13],
    ['3.  Review regularly: spacing beats cramming.', 13],
    ['', 12],
    ['This PDF is generated for reader testing.', 11],
    ['It has three pages, simple text, and should render cleanly.', 11],
  ],
  [
    ['Chapter 2 · Focus and Memory', 20],
    ['', 12],
    ['Attention is the gatekeeper of memory.', 13],
    ['When you remove distractions, you give your brain room to encode.', 13],
    ['', 12],
    ['Try the focus mode: pause the moving background, hide the sidebar,', 11],
    ['and keep only the page in front of you.', 11],
    ['', 12],
    ['A small summary:'],
    ['- Focus deeply', 12],
    ['- Rest deliberately', 12],
    ['- Review kindly', 12],
  ],
  [
    ['Chapter 3 · A Simple Exercise', 20],
    ['', 12],
    ['Explain the idea you just learned to an imaginary friend.', 13],
    ['If you get stuck, you found the exact gap to fill.', 13],
    ['', 12],
    ['The end of the sample PDF. Replace it with your own books.', 11],
  ],
];

function buildPdf() {
  const objs = [];
  const add = (body) => {
    objs.push(body);
    return objs.length;
  };
  const fontId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const pageIds = [];
  for (const lines of pdfPages) {
    let y = 780;
    let stream = '';
    for (const [text, size] of lines) {
      if (text) stream += `BT /F1 ${size} Tf 72 ${y} Td (${esc(text)}) Tj ET\n`;
      y -= size + 12;
    }
    const contentId = add(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`);
    const pageId = add(`<< /Type /Page /Parent PAGES_ID 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  }
  const pagesId = add(`<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
  for (let i = 0; i < objs.length; i++) objs[i] = objs[i].replace(/PAGES_ID/g, String(pagesId));
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let out = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/* ---------------- EPUB ---------------- */
async function buildEpub() {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );
  const chapter = (title, body) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">
<head><meta charset="UTF-8"/><title>${title}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
  <h1>${title}</h1>
  ${body}
</body>
</html>`;
  zip.file('OEBPS/style.css', `body{font-family:"Noto Serif SC","Songti SC",serif;line-height:1.9;padding:2em;color:#233;}
h1{font-size:1.6em;border-bottom:2px solid #2f7d6d;padding-bottom:.4em;}
p{margin:.9em 0;}
blockquote{border-left:3px solid #2f7d6d;padding:.4em 1em;background:#eef6f3;margin:1em 0;}`);
  zip.file(
    'OEBPS/ch1.xhtml',
    chapter(
      '第一章 · 专注的力量',
      `<p>学习从来不是把时间填满，而是把注意力放对地方。</p>
<p>当你把手机放远一点、把背景换成安静的图、把无关的窗口都关掉，大脑会更快进入状态。</p>
<blockquote>专注不是天赋，是一种可以练习的选择。</blockquote>
<p>试着给自己 25 分钟，只做一件事。你会发现，进度比想象中快。</p>`,
    ),
  );
  zip.file(
    'OEBPS/ch2.xhtml',
    chapter(
      '第二章 · 笔记的方法',
      `<p>好的笔记不是抄写，而是用自己的话重新组织。</p>
<p>一份笔记只要回答三个问题：它说了什么？为什么重要？我该怎么用？</p>
<ul><li>用标题分层</li><li>用高亮标记重点</li><li>用自己的语言写下总结</li></ul>
<p>试着在下一次阅读时，把这三步用起来。</p>`,
    ),
  );
  zip.file(
    'OEBPS/ch3.xhtml',
    chapter(
      '第三章 · 回顾与间隔',
      `<p>遗忘是正常的。重要的不是一次记住，而是按节奏回顾。</p>
<p>今天学、明天看、周末再翻一遍——三次间隔复习，比熬夜突击更牢靠。</p>
<blockquote>慢慢来，比较快。</blockquote>
<p>—— Z-study · 内置阅读器示例书</p>`,
    ),
  );
  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">
<head><meta charset="UTF-8"/><title>目录</title></head>
<body><nav epub:type="toc" id="toc"><h1>目录</h1><ol>
<li><a href="ch1.xhtml">第一章 · 专注的力量</a></li>
<li><a href="ch2.xhtml">第二章 · 笔记的方法</a></li>
<li><a href="ch3.xhtml">第三章 · 回顾与间隔</a></li>
</ol></nav></body></html>`,
  );
  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="urn:uuid:zstudy-sample-epub"/><meta name="dtb:depth" content="1"/></head>
  <docTitle><text>Z-study · 阅读示例</text></docTitle>
  <navMap>
    <navPoint id="np1" playOrder="1"><navLabel><text>第一章 · 专注的力量</text></navLabel><content src="ch1.xhtml"/></navPoint>
    <navPoint id="np2" playOrder="2"><navLabel><text>第二章 · 笔记的方法</text></navLabel><content src="ch2.xhtml"/></navPoint>
    <navPoint id="np3" playOrder="3"><navLabel><text>第三章 · 回顾与间隔</text></navLabel><content src="ch3.xhtml"/></navPoint>
  </navMap>
</ncx>`,
  );
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="zh-CN">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:zstudy-sample-epub</dc:identifier>
    <dc:title>Z-study · 阅读示例</dc:title>
    <dc:creator>Z-study</dc:creator>
    <dc:language>zh-CN</dc:language>
    <meta property="dcterms:modified">2026-12-15T00:00:00Z</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="css" href="style.css" media-type="text/css"/>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch3" href="ch3.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
    <itemref idref="ch3"/>
  </spine>
</package>`,
  );
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

fs.writeFileSync(path.join(dir, 'zstudy-sample.pdf'), buildPdf());
fs.writeFileSync(path.join(dir, 'zstudy-sample.epub'), await buildEpub());
fs.writeFileSync(
  path.join(dir, 'zstudy-sample.txt'),
  ['Z-study · 纯文本示例', '', '这是一本用于测试阅读器的纯文本电子书。', '', '第一段：专注让学习更高效。', '第二段：笔记帮助我们把知识变成自己的。', '第三段：间隔复习让记忆更长久。', '', '（完）'].join('\r\n'),
);
fs.writeFileSync(
  path.join(dir, 'zstudy-sample.md'),
  ['# Z-study · Markdown 示例', '', '这是 **Markdown** 格式的电子书，支持公式 $E=mc^2$ 与 ==高亮==。', '', '## 列表', '- 专注', '- 笔记', '- 复习'].join('\n'),
);
console.log('fixtures written to', dir);
