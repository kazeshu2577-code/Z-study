// Normalize only outside code. Keep the user's original notes unchanged on disk.
export function normalizeMath(source: string): string {
  const block = (s: string) => '\n\n$$\n' + s.trim() + '\n$$\n\n';
  return source.replace(
    /^\x60{3,}(math|latex|tex)[ \t]*\r?\n([\s\S]*?)^\x60{3,}[ \t]*\r?$|^\x60{3,}[^\n]*\n[\s\S]*?^\x60{3,}[ \t]*\r?$|^~~~[^\n]*\n[\s\S]*?^~~~[ \t]*\r?$|\x60+[^\n]*?\x60+|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\$)(?:\\\$|[^$\n])+\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\\begin\{(align\*?|equation\*?|gather\*?|aligned|cases|pmatrix|bmatrix)\}([\s\S]+?)\\end\{\5\}/gm,
    (raw, lang, code, display, inline, env, body) => {
      if (lang) {
        const s = code.trim();
        if (/\\(?:documentclass|begin\{document\})/.test(s)) return raw;
        if (/^(?:\$\$?|\\\[|\\\(|\\begin\{(?:align|equation|gather))/.test(s))
          return '\n\n' + normalizeMath(s) + '\n\n';
        return block(s);
      }
      if (display) return block(display);
      if (raw.startsWith('$$') && !raw.includes('\n') && raw.length > 4) return block(raw.slice(2, -2));
      if (inline) return '$' + inline.trim().replace(/\r?\n/g, ' ') + '$';
      if (env) {
        if (env.startsWith('equation')) return block(body);
        const name = env.startsWith('align') ? 'aligned' : env.startsWith('gather') ? 'gathered' : env;
        return block('\\begin{' + name + '}' + body + '\\end{' + name + '}');
      }
      return raw;
    },
  );
}
export const formats = {
  math: '使用数学笔记格式回答。正文使用 Markdown，所有数学表达式使用 KaTeX 兼容的 LaTeX。行内用 $...$，独立公式单独成行用 $$...$$，多行推导用 aligned。不要用代码块包裹答案。保留题目要求的结构化格式。',
  plain:
    '使用便于直接阅读和朗读的自然语言，按短段落讲解。用文字说明符号含义和推导，必要时使用普通 Unicode 符号。避免 LaTeX、美元公式标记、Markdown 标记和代码块。保留必要的数值、条件和题目要求的结构化格式。',
};
