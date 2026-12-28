/* 电子书 · 数学内容朗读规范化：
 * 把中文数学文本里的符号 / 希腊字母 / 上下标读成中文，避免朗读引擎逐字念符号导致“乱读”。
 * 支持单个符号、LaTeX 和 PDF 数学字体。保留普通英文词组。
 */

const GREEK: Record<string, string> = {
  α: '阿尔法',
  β: '贝塔',
  γ: '伽马',
  δ: '德尔塔',
  ε: '艾普西隆',
  ϵ: '艾普西隆',
  ζ: '泽塔',
  η: '伊塔',
  θ: '西塔',
  ϑ: '西塔',
  ι: '约塔',
  κ: '卡帕',
  λ: '拉姆达',
  μ: '缪',
  ν: '纽',
  ξ: '克西',
  ο: '欧米克戎',
  π: '派',
  ρ: '柔',
  σ: '西格玛',
  ς: '西格玛',
  τ: '陶',
  υ: '宇普西龙',
  φ: '斐',
  ϕ: '斐',
  χ: '卡',
  ψ: '普赛',
  ω: '欧米伽',
  Γ: '伽马',
  Δ: '德尔塔',
  Θ: '西塔',
  Λ: '拉姆达',
  Ξ: '克西',
  Π: '派',
  Σ: '西格玛',
  Φ: '斐',
  Ψ: '普赛',
  Ω: '欧米伽',
};

const SYMBOL_WORDS: Record<string, string> = {
  '≤': '小于等于',
  '≥': '大于等于',
  '≠': '不等于',
  '≈': '约等于',
  '≡': '恒等于',
  '∝': '正比于',
  '∞': '无穷大',
  '±': '正负',
  '×': '乘',
  '÷': '除以',
  '·': '乘',
  '∘': '复合',
  '∈': '属于',
  '∉': '不属于',
  '⊂': '包含于',
  '⊃': '包含',
  '⊆': '包含于',
  '⊇': '包含',
  '∪': '并',
  '∩': '交',
  '∅': '空集',
  '→': '趋于',
  '←': '左箭头',
  '↔': '双向箭头',
  '⇒': '推出',
  '⇐': '推出',
  '⇔': '等价于',
  '⟹': '推出',
  '⟺': '等价于',
  '↦': '映射到',
  '∀': '任意',
  '∃': '存在',
  '∄': '不存在',
  '∧': '且',
  '∨': '或',
  '¬': '非',
  '⊕': '异或',
  '⊗': '张量积',
  '∂': '偏导',
  '∇': '梯度',
  '∑': '求和',
  '∏': '连乘',
  '∫': '积分',
  '∮': '环路积分',
  '√': '根号',
  '∛': '立方根',
  '∠': '角',
  '△': '三角形',
  '⊥': '垂直',
  '∥': '平行',
  '°': '度',
  '′': '撇',
  '=': '等于',
  '<': '小于',
  '>': '大于',
  '*': '乘',
};

const FUNC_WORDS: Record<string, string> = {
  cos: '余弦',
  sin: '正弦',
  tan: '正切',
  cot: '余切',
  sec: '正割',
  csc: '余割',
  arcsin: '反正弦',
  arccos: '反余弦',
  arctan: '反正切',
  sinh: '双曲正弦',
  cosh: '双曲余弦',
  tanh: '双曲正切',
  log: '对数',
  ln: '自然对数',
  lg: '常用对数',
  exp: '指数',
  lim: '极限',
  max: '最大值',
  min: '最小值',
  sup: '上确界',
  inf: '下确界',
  det: '行列式',
  dim: '维数',
};

const SUP: Record<string, string> = {
  '⁰': '零',
  '¹': '一',
  '²': '平方',
  '³': '立方',
  '⁴': '四',
  '⁵': '五',
  '⁶': '六',
  '⁷': '七',
  '⁸': '八',
  '⁹': '九',
  ⁿ: 'n',
};
const SUB: Record<string, string> = {
  '₀': '零',
  '₁': '一',
  '₂': '二',
  '₃': '三',
  '₄': '四',
  '₅': '五',
  '₆': '六',
  '₇': '七',
  '₈': '八',
  '₉': '九',
};

const greekNames =
  'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega'.split(
    ' ',
  );
const letters = Array.from('αβγδεζηθικλμνξοπρστυφχψω');
const macros: Record<string, string> = {
  varepsilon: 'ε',
  vartheta: 'θ',
  varrho: 'ρ',
  varphi: 'φ',
  varpi: 'π',
  varsigma: 'σ',
  sum: '∑',
  prod: '∏',
  int: '∫',
  infty: '∞',
  sqrt: '√',
  partial: '∂',
  nabla: '∇',
  times: '×',
  pm: '±',
  leq: '≤',
  geq: '≥',
  neq: '≠',
  approx: '≈',
  to: '→',
  in: '∈',
  cdot: '·',
  div: '÷',
};
greekNames.forEach((key, i) => {
  const lower = letters[i],
    upper = lower.toUpperCase();
  macros[key] = lower;
  macros[key[0].toUpperCase() + key.slice(1)] = upper;
  GREEK[upper] = '大写' + GREEK[lower];
});
Object.assign(GREEK, { ϖ: '派', ϱ: '柔', ϰ: '卡帕', µ: '缪' });
Object.assign(SYMBOL_WORDS, {
  '∬': '二重积分',
  '∭': '三重积分',
  ℝ: '实数集',
  ℕ: '自然数集',
  ℤ: '整数集',
  ℂ: '复数集',
  ℚ: '有理数集',
  '∴': '所以',
  '∵': '因为',
  '∼': '服从',
  '∓': '负正',
  '≃': '近似等于',
  '≅': '全等于',
  '∣': '整除',
});
function decodeMath(input: string) {
  return input
    .replace(/[\u{1d400}-\u{1d7ff}]/gu, (c) => c.normalize('NFKC'))
    .replace(/[−﹣]/g, '-')
    .replace(/＋/g, '+')
    .replace(/\\(?:left|right)(?![a-zA-Z])/g, '')
    .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, ' $2 分之 $1 ')
    .replace(/\\([a-zA-Z]+)/g, (raw, name) =>
      Object.hasOwn(macros, name) ? macros[name] : Object.hasOwn(FUNC_WORDS, name) ? name : raw,
    );
}
export function looksLikeChineseMath(text: string): boolean {
  const t = decodeMath(text);
  return (
    [...t].some((c) => GREEK[c] || SYMBOL_WORDS[c] || SUB[c] || SUP[c]) ||
    /^[+\-/*^%]$|[a-zA-Z0-9]\s*[+^_]\s*[\da-zA-Z{]|\b(sin|cos|tan|lim|log|ln)\s*[(]|^[a-zA-Z]\s*[(]/.test(
      t.trim(),
    )
  );
}
export function normalizeMathForSpeech(input: string): string {
  const original = String(input || '');
  let text = decodeMath(original).replace(/\r\n?/g, '\n').trim();
  if (!looksLikeChineseMath(text)) return text;
  // An English sentence should keep its natural word order and English symbol names.
  if (!/[\u4e00-\u9fff]/.test(text) && (text.match(/[a-zA-Z]{2,}/g)?.length || 0) >= 2) {
    const names: Record<string, string> = {
      '∑': 'sum',
      '∫': 'integral',
      '∞': 'infinity',
      '∂': 'partial',
      '√': 'square root',
      '±': 'plus or minus',
      '≤': 'less than or equal to',
      '≥': 'greater than or equal to',
      '≠': 'not equal to',
      '=': 'equals',
      '+': 'plus',
      '²': 'squared',
      '³': 'cubed',
    };
    letters.forEach((l, i) => {
      names[l] = greekNames[i];
      names[l.toUpperCase()] = 'capital ' + greekNames[i];
    });
    return [...text]
      .map((c) => (names[c] ? ' ' + names[c] + ' ' : c))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
  }
  text = text
    .replace(/\$/g, '')
    .replace(/_\{([^}]+)\}|_([A-Za-z0-9α-ωΑ-Ω])/g, (_, group, value) => ' 下标 ' + (group || value) + ' ');
  if (/^[+\-/*^%]$/.test(text))
    return (
      { '+': '加', '-': '减', '/': '除以', '*': '乘', '^': '次方', '%': '百分号' } as Record<string, string>
    )[text];
  // x^2 → x 的 2 次方
  text = text.replace(/([A-Za-zα-ωΑ-Ω0-9)）])\s*\^\s*\{?([+\-0-9A-Za-zα-ωΑ-Ω]+)\}?/g, '$1 的 $2 次方');
  // Unicode 上标 / 下标
  text = text.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+/g, (m) =>
    m
      .split('')
      .map((c) => (c === '²' || c === '³' ? ' 的' + SUP[c] + ' ' : ' 的 ' + (SUP[c] || c) + ' 次方 '))
      .join(''),
  );
  text = text.replace(
    /[₀₁₂₃₄₅₆₇₈₉]+/g,
    (m) =>
      ' 下标 ' +
      m
        .split('')
        .map((c) => SUB[c] || c)
        .join('') +
      ' ',
  );
  // |x| → 绝对值 x
  text = text.replace(/\|([^|\n]{1,20})\|/g, ' 绝对值 $1 ');
  // 百分数 / 区间 / 分布记号
  text = text.replace(/(\d+(?:\.\d+)?)\s*%\s*/g, ' 百分之 $1 ');
  text = text.replace(/(\d)\s*[~～]\s*(\d)/g, '$1 到 $2');
  text = text.replace(/[~～]/g, ' 服从 ');
  // 加减号只在明显是表达式时转中文，避免破坏日期、编号
  text = text.replace(/([A-Za-z0-9α-ωΑ-Ω)）])\s*\+\s*(?=[A-Za-z0-9α-ωΑ-Ω(（])/g, '$1 加 ');
  text = text.replace(/([A-Za-z0-9α-ωΑ-Ω)）])\s*-\s*(?=[A-Za-z0-9α-ωΑ-Ω(（])/g, '$1 减 ');
  text = text.replace(/(\d)\s*\/\s*(\d)/g, '$1 除以 $2');
  // 三角函数 / 对数等函数名先转中文，再拆字母
  text = text.replace(
    /\b(arcsin|arccos|arctan|sinh|cosh|tanh|cos|sin|tan|cot|sec|csc|log|ln|lg|exp|lim|max|min|sup|inf|det|dim)\b/g,
    (m) => ' ' + (FUNC_WORDS[m] || m) + ' ',
  );
  // 不拆开英文单词。希腊字母和数学字体变体逐个转换。
  text = text.replace(/[α-ωΑ-Ωϑϵϕϖϱϰµ]/g, (c) => ' ' + (GREEK[c] || c) + ' ');
  text = text.replace(/\+/g, ' 加 ').replace(/(^|[\s=])-(?=[\s0-9a-zA-Z])/g, '$1 负 ');
  // 数学符号 → 中文读法
  for (const key of Object.keys(SYMBOL_WORDS)) text = text.split(key).join(' ' + SYMBOL_WORDS[key] + ' ');
  // 括号
  text = text
    .replace(/[（(]/g, ' 左括号 ')
    .replace(/[）)]/g, ' 右括号 ')
    .replace(/[【\[]/g, ' 左方括号 ')
    .replace(/[】\]]/g, ' 右方括号 ')
    .replace(/[｛{]/g, ' 左花括号 ')
    .replace(/[｝}]/g, ' 右花括号 ');
  text = text
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([，。；：！？])/g, '$1')
    .replace(/[，,]\s*[，,]+/g, '，');

  // 合并换行：上一行有句末标点就直接接，否则补一个逗号（停顿自然）
  const parts = text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  let out = '';
  for (const p of parts) {
    if (!out) out = p;
    else if (/[。！？；，、：,:;!?]$/.test(out.trim())) out = out.trimEnd() + p;
    else out = out.trimEnd() + '，' + p;
  }
  return out
    .replace(/，{2,}/g, '，')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
