/* 扩展 Markdown 渲染：GFM + KaTeX 公式 + ==高亮== + [色]多色文字[/色] + 图片 + 代码块
 * 输出经 DOMPurify 清洗，允许 qj:// 媒体协议与 KaTeX 结构。 */

import { Marked,type Tokens,type Token } from 'marked';
import { normalizeMath } from './answerMath';
import katex from 'katex';
import DOMPurify from 'dompurify';

const COLOR_MAP: Record<string, string> = {
  红: 'red',
  橙: 'orange',
  黄: 'gold',
  绿: 'green',
  青: 'teal',
  蓝: 'blue',
  紫: 'purple',
  灰: 'gray',
};
const COLOR_KEYS = Object.keys(COLOR_MAP).join('|');

function renderFormula(input: string, displayMode: boolean) {
  const options = {
    displayMode,
    throwOnError: true,
    strict: 'ignore' as const,
    trust: false,
    maxSize: 30,
    maxExpand: 1000,
  };
  try {
    return katex.renderToString(input, options);
  } catch {
    // Preserve the stored OCR. Retry only typesetting errors in the preview.
    let s = input
      .replace(/\\textless\b/g, '<')
      .replace(/\\textgreater\b/g, '>')
      .replace(/\\sp\b/g, '^')
      .replace(/\\sb\b/g, '_');
    if (s.includes('\\begin{aligned}')) {
      let depth = 0;
      s = s.replace(/\\.|[{}&]/g, (ch) => {
        if (ch === '{') depth++;
        if (ch === '}') depth--;
        return ch === '&' && depth > 0 ? ' ' : ch;
      });
    }
    try {
      return katex.renderToString(s, options);
    } catch {
      return katex.renderToString(s.replace(/\\(?:left|right)\b/g, ''), options);
    }
  }
}

const marked = new Marked({
  gfm: true,
  breaks: true,
});

marked.use({
  extensions: [
    {name:'noteLink',level:'inline',start(src:string){return src.indexOf('[[')},
     tokenizer(src:string){const hit=/^\[\[([^\]\n]{1,180})\]\]/.exec(src)
     if(hit)return {type:'noteLink',raw:hit[0],title:hit[1].trim()}},
     renderer(t:any){return '<a class="ref43" href="#note" data-note-title="'+escapeAttr(t.title)+'">'+escapeHtml(t.title)+'</a>'}},
    // 块级公式 $$ ... $$
    {
      name: 'blockMath',
      level: 'block',
      start(src: string) {
        return src.indexOf('$$');
      },
      tokenizer(src: string) {
        const m = /^\$\$([\s\S]+?)\$\$[ \t]*(?:\n+|$)/.exec(src);
        if (m) {
          return { type: 'blockMath', raw: m[0], text: m[1].trim() } as any;
        }
        return undefined;
      },
      renderer(token: any) {
        try {
          const html = renderFormula(token.text, true);
          return `<div class="math-block">${html}</div>`;
        } catch {
          return `<pre class="math-error" title="公式语法有误，请对照原页校正">${escapeHtml(token.text)}</pre>`;
        }
      },
    },
    // 行内公式 $...$
    {
      name: 'inlineMath',
      level: 'inline',
      start(src: string) {
        return src.indexOf('$');
      },
      tokenizer(src: string) {
        const m = /^\$(?!\$)((?:\\\$|[^$\n])+?)\$(?!\d)/.exec(src);
        if (m) {
          return { type: 'inlineMath', raw: m[0], text: m[1].trim() } as any;
        }
        return undefined;
      },
      renderer(token: any) {
        try {
          return renderFormula(token.text, false);
        } catch {
          return `<span class="math-error">${escapeHtml(token.text)}</span>`;
        }
      },
    },
    // ==高亮==
    {
      name: 'highlight',
      level: 'inline',
      start(src: string) {
        return src.indexOf('==');
      },
      tokenizer(src: string) {
        const m = /^==(?=\S)([\s\S]*?\S)==/.exec(src);
        if (m) {
          return { type: 'highlight', raw: m[0], tokens: this.lexer.inlineTokens(m[1]) } as any;
        }
        return undefined;
      },
      renderer(token: any) {
        return `<mark>${this.parser.parseInline(token.tokens)}</mark>`;
      },
    },
    // [红]文字[/红]
    {
      name: 'colorText',
      level: 'inline',
      start(src: string) {
        const m = new RegExp(`\\[(?:${COLOR_KEYS})\\]`).exec(src);
        return m ? m.index : undefined;
      },
      tokenizer(src: string) {
        const m = new RegExp(`^\\[(${COLOR_KEYS})\\]([\\s\\S]*?)\\[\\/\\1\\]`).exec(src);
        if (m) {
          return {
            type: 'colorText',
            raw: m[0],
            color: COLOR_MAP[m[1]],
            tokens: this.lexer.inlineTokens(m[2]),
          } as any;
        }
        return undefined;
      },
      renderer(token: any) {
        return `<span class="md-color md-color-${token.color}">${this.parser.parseInline(token.tokens)}</span>`;
      },
    },
  ],
  renderer: {
    link(this: any, token: Tokens.Link) {
      const href = (token.href || '').trim();
      const book=/^zstudy:\/\/book\/([\w-]+)\?page=([1-9]\d{0,5})$/i.exec(href)
      if(book)return '<a class="ref43" href="#book" data-book-id="'+book[1]+'" data-page="'+book[2]+'">'+escapeHtml(token.text)+'</a>'
      const isExternal = /^https?:\/\//i.test(href);
      const text = this.parser.parseInline(token.tokens);
      const title = token.title ? ` title="${escapeAttr(token.title)}"` : '';
      if (isExternal) {
        return `<a href="${escapeAttr(href)}"${title} target="_blank" rel="noreferrer noopener">${text}</a>`;
      }
      return `<a href="${escapeAttr(href)}"${title}>${text}</a>`;
    },
    image(this: any, token: Tokens.Image) {
      const src = (token.href || '').trim();
      const alt = escapeAttr(token.text || '');
      const title = token.title ? ` title="${escapeAttr(token.title)}"` : '';
      return `<img src="${escapeAttr(src)}" alt="${alt}"${title} loading="lazy" />`;
    },
    code(this: any, token: Tokens.Code) {
      const lang = (token.lang || '').trim().split(/\s+/)[0];
      const label = lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : '';
      const cls = lang ? ` class="language-${escapeAttr(lang)}"` : '';
      return `<div class="code-block">${label}<pre><code${cls}>${escapeHtml(token.text)}</code></pre></div>`;
    },
  },
});

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/`/g, '&#96;');
}

let purifyHooked = false;
function ensurePurify(): void {
  if (purifyHooked || typeof window === 'undefined') return;
  purifyHooked = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.nodeName === 'A' && node.getAttribute('target') === '_blank') {
      node.setAttribute('rel', 'noreferrer noopener');
    }
  });
}

export function renderMarkdown(md: string, blockImages = false): string {
  ensurePurify();
  const raw = marked.parse(normalizeMath(md || ''), { async: false }) as string;
  return cleanMarkdown(raw,blockImages)
}
function cleanMarkdown(raw:string, blockImages=false){
  return DOMPurify.sanitize(raw, {
    FORBID_TAGS: blockImages ? ['img', 'image', 'video', 'audio', 'source'] : [],
    USE_PROFILES: { html: true, svg: true, mathMl: true },
    ADD_ATTR: ['target', 'rel', 'loading', 'data-color'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel|qj|data|blob):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i,
  });
}

/** 纯文本摘要（去 Markdown 标记），用于列表预览 */
export function plainText(md: string, max = 140): string {
  const t = (md || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]+\$/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[(红|橙|黄|绿|青|蓝|紫|灰)\]/g, '')
    .replace(/\[\/(红|橙|黄|绿|青|蓝|紫|灰)\]/g, '')
    .replace(/[#>*_`~=\-|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

export interface Heading {
  level: number;
  text: string;
  id: string;
}

/** 提取标题（用于笔记大纲） */
export function extractHeadings(md: string): Heading[] {
  const out: Heading[] = [];
  const lines = (md || '').split(/\r?\n/);
  let inCode = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const m = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) {
      const text = m[2].replace(/[*_`~]/g, '').trim();
      out.push({ level: m[1].length, text, id: `h-${out.length}` });
    }
  }
  return out;
}

/** 给标题注入 id，便于大纲跳转 */
export function renderMarkdownWithAnchors(md: string): string {
  const html = renderMarkdown(md);
  return addAnchors(html,0)
}

export interface PreviewPart {
  blocks:Token[]
  raw:string
  first:number
  count:number
  links:string
}

/** Split only between complete top-level blocks. The shared lexer resolves reference links before splitting. */
export function previewParts(md:string){
  const tokens=marked.lexer(normalizeMath(md))
  let first=0, count=0, raw='', blocks:Token[]=[]
  const parts:PreviewPart[]=[]
  const links=JSON.stringify(tokens.links)
  function flush(){
    if(!blocks.length)return
    parts.push({blocks,raw,first,count,links})
    first+=count;count=0;blocks=[];raw=''
  }
  for(const token of tokens){
    if(token.type!=='space' && (raw.length>2000 || (raw.length>850&&token.type==='heading') || blocks.length>40))flush()
    blocks.push(token)
    raw+=token.raw
    if(token.type==='heading'&&token.depth<=4)count++
  }
  flush()
  return parts
}

export function renderPart(part:PreviewPart){
  ensurePurify()
  return addAnchors(cleanMarkdown(marked.parser(part.blocks)),part.first)
}

function addAnchors(html:string,offset:number){
  let i = offset-1;
  return html.replace(/<h([1-4])>/g, (_m, lv) => {
    i += 1;
    return `<h${lv} id="h-${i}" data-heading="true">`;
  });
}
