/* 数学符号库：笔记编辑器「数学符号」对话框用。
 * - templates：带参数的公式结构（先填写参数、实时预览，再插入）
 * - symbols：可直接点击插入的符号（希腊字母、运算符、关系符、箭头、函数名等） */

export interface MathField {
  key: string;
  label: string;
  placeholder?: string;
  default: string;
}

export interface MathTemplateItem {
  id: string;
  name: string;
  /** 用 ${key} 表示待填写参数 */
  latex: string;
  fields: MathField[];
  /** 该结构更适合块级显示时的提示（用户仍可在对话框里切换行内/块级） */
  preferDisplay?: boolean;
}

export interface MathSymbolItem {
  id: string;
  name: string;
  latex: string;
}

export interface MathCategory {
  id: string;
  name: string;
  templates?: MathTemplateItem[];
  symbols?: MathSymbolItem[];
}

const sym = (latex: string, name: string): MathSymbolItem => ({ id: latex, name, latex });

export const MATH_CATEGORIES: MathCategory[] = [
  {
    id: 'structure',
    name: '公式结构',
    templates: [
      {
        id: 'frac',
        name: '分式',
        latex: '\\frac{${num}}{${den}}',
        fields: [
          { key: 'num', label: '分子', placeholder: '例如 x+1', default: 'a' },
          { key: 'den', label: '分母', placeholder: '例如 y-1', default: 'b' },
        ],
      },
      {
        id: 'sqrt',
        name: '平方根',
        latex: '\\sqrt{${x}}',
        fields: [{ key: 'x', label: '被开方数', default: 'x' }],
      },
      {
        id: 'nthroot',
        name: 'n 次根',
        latex: '\\sqrt[${n}]{${x}}',
        fields: [
          { key: 'n', label: '根指数 n', default: 'n' },
          { key: 'x', label: '被开方数', default: 'x' },
        ],
      },
      {
        id: 'sup',
        name: '幂 / 上标',
        latex: '{${base}}^{${exp}}',
        fields: [
          { key: 'base', label: '底数', default: 'x' },
          { key: 'exp', label: '指数', default: '2' },
        ],
      },
      {
        id: 'sub',
        name: '下标',
        latex: '{${base}}_{${sub}}',
        fields: [
          { key: 'base', label: '主体', default: 'a' },
          { key: 'sub', label: '下标', default: 'i' },
        ],
      },
      {
        id: 'subsup',
        name: '上下标',
        latex: '{${base}}_{${sub}}^{${sup}}',
        fields: [
          { key: 'base', label: '主体', default: 'x' },
          { key: 'sub', label: '下标', default: 'i' },
          { key: 'sup', label: '上标', default: '2' },
        ],
      },
      {
        id: 'int_def',
        name: '定积分（带上下限）',
        latex: '\\int_{${lower}}^{${upper}} ${integrand}\\,d${var}',
        fields: [
          { key: 'lower', label: '下限', default: '0' },
          { key: 'upper', label: '上限', default: '1' },
          { key: 'integrand', label: '被积表达式', placeholder: '例如 x^2 + 1', default: 'f(x)' },
          { key: 'var', label: '积分变量', default: 'x' },
        ],
        preferDisplay: true,
      },
      {
        id: 'int_indef',
        name: '不定积分',
        latex: '\\int ${integrand}\\,d${var}',
        fields: [
          { key: 'integrand', label: '被积表达式', placeholder: '例如 e^x', default: 'f(x)' },
          { key: 'var', label: '积分变量', default: 'x' },
        ],
        preferDisplay: true,
      },
      {
        id: 'iint_def',
        name: '二重积分',
        latex: '\\iint_{${domain}} ${integrand}\\,d${var}',
        fields: [
          { key: 'domain', label: '积分区域', default: 'D' },
          { key: 'integrand', label: '被积表达式', default: 'f(x,y)' },
          { key: 'var', label: '面积元素', default: 'A' },
        ],
        preferDisplay: true,
      },
      {
        id: 'iiint_def',
        name: '三重积分',
        latex: '\\iiint_{${domain}} ${integrand}\\,d${var}',
        fields: [
          { key: 'domain', label: '积分区域', default: '\\Omega' },
          { key: 'integrand', label: '被积表达式', default: 'f(x,y,z)' },
          { key: 'var', label: '体积元素', default: 'V' },
        ],
        preferDisplay: true,
      },
      {
        id: 'oint_def',
        name: '曲线积分 ∮',
        latex: '\\oint_{${curve}} ${integrand}\\,d${var}',
        fields: [
          { key: 'curve', label: '曲线', default: 'C' },
          { key: 'integrand', label: '被积表达式', default: 'f(x,y)' },
          { key: 'var', label: '积分变量', default: 's' },
        ],
        preferDisplay: true,
      },
      {
        id: 'sum',
        name: '求和（带上下限）',
        latex: '\\sum_{${lower}}^{${upper}} ${term}',
        fields: [
          { key: 'lower', label: '下限 / 起始', default: 'i=1' },
          { key: 'upper', label: '上限 / 结束', default: 'n' },
          { key: 'term', label: '求和项', placeholder: '例如 a_i', default: 'a_i' },
        ],
        preferDisplay: true,
      },
      {
        id: 'prod',
        name: '连乘（带上下限）',
        latex: '\\prod_{${lower}}^{${upper}} ${term}',
        fields: [
          { key: 'lower', label: '下限 / 起始', default: 'i=1' },
          { key: 'upper', label: '上限 / 结束', default: 'n' },
          { key: 'term', label: '连乘项', default: 'a_i' },
        ],
        preferDisplay: true,
      },
      {
        id: 'lim',
        name: '极限',
        latex: '\\lim_{${var} \\to ${to}} ${expr}',
        fields: [
          { key: 'var', label: '自变量', default: 'x' },
          { key: 'to', label: '趋近于', default: '\\infty' },
          { key: 'expr', label: '表达式', default: 'f(x)' },
        ],
        preferDisplay: true,
      },
      {
        id: 'deriv',
        name: '导数',
        latex: '\\frac{d}{d${var}} ${expr}',
        fields: [
          { key: 'var', label: '自变量', default: 'x' },
          { key: 'expr', label: '函数', placeholder: '例如 f(x)', default: 'f(x)' },
        ],
      },
      {
        id: 'partial',
        name: '偏导数',
        latex: '\\frac{\\partial ${expr}}{\\partial ${var}}',
        fields: [
          { key: 'expr', label: '函数', default: 'f' },
          { key: 'var', label: '自变量', default: 'x' },
        ],
      },
      {
        id: 'matrix2',
        name: '2×2 矩阵',
        latex: '\\begin{pmatrix} ${a11} & ${a12} \\\\ ${a21} & ${a22} \\end{pmatrix}',
        fields: [
          { key: 'a11', label: '第 1 行第 1 列', default: 'a' },
          { key: 'a12', label: '第 1 行第 2 列', default: 'b' },
          { key: 'a21', label: '第 2 行第 1 列', default: 'c' },
          { key: 'a22', label: '第 2 行第 2 列', default: 'd' },
        ],
        preferDisplay: true,
      },
      {
        id: 'matrix3',
        name: '3×3 矩阵',
        latex: '\\begin{pmatrix} ${a11} & ${a12} & ${a13} \\\\ ${a21} & ${a22} & ${a23} \\\\ ${a31} & ${a32} & ${a33} \\end{pmatrix}',
        fields: [
          { key: 'a11', label: '第 1 行第 1 列', default: 'a' },
          { key: 'a12', label: '第 1 行第 2 列', default: 'b' },
          { key: 'a13', label: '第 1 行第 3 列', default: 'c' },
          { key: 'a21', label: '第 2 行第 1 列', default: 'd' },
          { key: 'a22', label: '第 2 行第 2 列', default: 'e' },
          { key: 'a23', label: '第 2 行第 3 列', default: 'f' },
          { key: 'a31', label: '第 3 行第 1 列', default: 'g' },
          { key: 'a32', label: '第 3 行第 2 列', default: 'h' },
          { key: 'a33', label: '第 3 行第 3 列', default: 'i' },
        ],
        preferDisplay: true,
      },
      {
        id: 'cases',
        name: '分段函数',
        latex: '\\begin{cases} ${first} \\\\ ${second} \\end{cases}',
        fields: [
          { key: 'first', label: '第一行（条件可写 & 后）', placeholder: '例如 x, & x>0', default: 'x, & x \\ge 0' },
          { key: 'second', label: '第二行', placeholder: '例如 -x, & x<0', default: '-x, & x < 0' },
        ],
        preferDisplay: true,
      },
      {
        id: 'binom',
        name: '组合数',
        latex: '\\binom{${n}}{${k}}',
        fields: [
          { key: 'n', label: '总数 n', default: 'n' },
          { key: 'k', label: '选取 k', default: 'k' },
        ],
      },
      {
        id: 'vec',
        name: '向量',
        latex: '\\vec{${v}}',
        fields: [{ key: 'v', label: '向量名', default: 'v' }],
      },
      {
        id: 'hat',
        name: '戴帽（估计量）',
        latex: '\\hat{${x}}',
        fields: [{ key: 'x', label: '符号', default: '\\theta' }],
      },
      {
        id: 'bar',
        name: '上划线 / 共轭',
        latex: '\\overline{${x}}',
        fields: [{ key: 'x', label: '符号', default: 'z' }],
      },
      {
        id: 'abs',
        name: '绝对值',
        latex: '\\left|${x}\\right|',
        fields: [{ key: 'x', label: '内部表达式', default: 'x' }],
      },
      {
        id: 'norm',
        name: '范数',
        latex: '\\left\\|${x}\\right\\|',
        fields: [{ key: 'x', label: '内部表达式', default: 'x' }],
      },
      {
        id: 'floor',
        name: '下取整',
        latex: '\\lfloor ${x} \\rfloor',
        fields: [{ key: 'x', label: '内部表达式', default: 'x' }],
      },
      {
        id: 'ceil',
        name: '上取整',
        latex: '\\lceil ${x} \\rceil',
        fields: [{ key: 'x', label: '内部表达式', default: 'x' }],
      },
      {
        id: 'eval',
        name: '代入求值（竖线）',
        latex: '\\left. ${expr} \\right|_{${at}}',
        fields: [
          { key: 'expr', label: '表达式', default: 'f(x)' },
          { key: 'at', label: '代入条件', default: 'x=a' },
        ],
      },
      {
        id: 'set',
        name: '集合',
        latex: '\\{ ${items} \\}',
        fields: [{ key: 'items', label: '元素（逗号分隔）', default: '1, 2, 3' }],
      },
    ],
  },
  {
    id: 'greek',
    name: '希腊字母',
    symbols: [
      sym('\\alpha', 'α alpha'), sym('\\beta', 'β beta'), sym('\\gamma', 'γ gamma'), sym('\\delta', 'δ delta'),
      sym('\\epsilon', 'ε epsilon'), sym('\\varepsilon', 'ε varepsilon'), sym('\\zeta', 'ζ zeta'), sym('\\eta', 'η eta'),
      sym('\\theta', 'θ theta'), sym('\\vartheta', 'ϑ vartheta'), sym('\\iota', 'ι iota'), sym('\\kappa', 'κ kappa'),
      sym('\\lambda', 'λ lambda'), sym('\\mu', 'μ mu'), sym('\\nu', 'ν nu'), sym('\\xi', 'ξ xi'),
      sym('\\pi', 'π pi'), sym('\\rho', 'ρ rho'), sym('\\sigma', 'σ sigma'), sym('\\tau', 'τ tau'),
      sym('\\upsilon', 'υ upsilon'), sym('\\phi', 'φ phi'), sym('\\varphi', 'φ varphi'), sym('\\chi', 'χ chi'),
      sym('\\psi', 'ψ psi'), sym('\\omega', 'ω omega'),
      sym('\\Gamma', 'Γ Gamma'), sym('\\Delta', 'Δ Delta'), sym('\\Theta', 'Θ Theta'), sym('\\Lambda', 'Λ Lambda'),
      sym('\\Xi', 'Ξ Xi'), sym('\\Pi', 'Π Pi'), sym('\\Sigma', 'Σ Sigma'), sym('\\Phi', 'Φ Phi'),
      sym('\\Psi', 'Ψ Psi'), sym('\\Omega', 'Ω Omega'),
    ],
  },
  {
    id: 'ops',
    name: '运算符与关系',
    symbols: [
      sym('+', '+ 加'), sym('-', '− 减'), sym('\\times', '× times'), sym('\\div', '÷ div'), sym('\\pm', '± pm'), sym('\\mp', '∓ mp'),
      sym('\\cdot', '· cdot'), sym('\\circ', '∘ circ'), sym('\\ast', '∗ ast'), sym('\\otimes', '⊗ otimes'), sym('\\oplus', '⊕ oplus'),
      sym('\\le', '≤ le'), sym('\\ge', '≥ ge'), sym('\\ne', '≠ ne'), sym('\\approx', '≈ approx'), sym('\\equiv', '≡ equiv'),
      sym('\\sim', '∼ sim'), sym('\\simeq', '≃ simeq'), sym('\\cong', '≅ cong'), sym('\\propto', '∝ propto'), sym('\\ll', '≪ ll'), sym('\\gg', '≫ gg'),
      sym('\\in', '∈ in'), sym('\\notin', '∉ notin'), sym('\\ni', '∋ ni'), sym('\\subset', '⊂ subset'), sym('\\supset', '⊃ supset'),
      sym('\\subseteq', '⊆ subseteq'), sym('\\supseteq', '⊇ supseteq'), sym('\\cup', '∪ cup'), sym('\\cap', '∩ cap'), sym('\\emptyset', '∅ emptyset'),
      sym('\\mid', '∣ mid'), sym('\\nmid', '∤ nmid'), sym('\\perp', '⊥ perp'), sym('\\parallel', '∥ parallel'), sym('\\angle', '∠ angle'),
      sym('\\triangle', '△ triangle'), sym('\\partial', '∂ partial'), sym('\\nabla', '∇ nabla'), sym('\\infty', '∞ infty'),
    ],
  },
  {
    id: 'logic',
    name: '逻辑与箭头',
    symbols: [
      sym('\\forall', '∀ forall'), sym('\\exists', '∃ exists'), sym('\\nexists', '∄ nexists'), sym('\\wedge', '∧ wedge'), sym('\\vee', '∨ vee'),
      sym('\\neg', '¬ neg'), sym('\\to', '→ to'), sym('\\rightarrow', '→ rightarrow'), sym('\\leftarrow', '← leftarrow'),
      sym('\\leftrightarrow', '↔ leftrightarrow'), sym('\\Rightarrow', '⇒ Rightarrow'), sym('\\Leftarrow', '⇐ Leftarrow'),
      sym('\\Leftrightarrow', '⇔ Leftrightarrow'), sym('\\mapsto', '↦ mapsto'), sym('\\implies', '⟹ implies'), sym('\\iff', '⟺ iff'),
      sym('\\triangleq', '≜ triangleq'),
    ],
  },
  {
    id: 'funcs',
    name: '函数与算子',
    symbols: [
      sym('\\sin', 'sin'), sym('\\cos', 'cos'), sym('\\tan', 'tan'), sym('\\cot', 'cot'), sym('\\sec', 'sec'), sym('\\csc', 'csc'),
      sym('\\arcsin', 'arcsin'), sym('\\arccos', 'arccos'), sym('\\arctan', 'arctan'), sym('\\sinh', 'sinh'), sym('\\cosh', 'cosh'), sym('\\tanh', 'tanh'),
      sym('\\log', 'log'), sym('\\ln', 'ln'), sym('\\lg', 'lg'), sym('\\exp', 'exp'), sym('\\lim', 'lim'), sym('\\max', 'max'),
      sym('\\min', 'min'), sym('\\sup', 'sup'), sym('\\inf', 'inf'), sym('\\det', 'det'), sym('\\dim', 'dim'), sym('\\gcd', 'gcd'),
      sym('\\ker', 'ker'), sym('\\deg', 'deg'), sym('\\arg', 'arg'), sym('\\Pr', 'Pr'),
    ],
  },
  {
    id: 'misc',
    name: '其它符号',
    symbols: [
      sym('\\dots', '… dots'), sym('\\cdots', '⋯ cdots'), sym('\\vdots', '⋮ vdots'), sym('\\ddots', '⋱ ddots'),
      sym('\\hbar', 'ℏ hbar'), sym('\\ell', 'ℓ ell'), sym('\\Re', 'ℜ Re'), sym('\\Im', 'ℑ Im'), sym('\\aleph', 'ℵ aleph'),
      sym('\\square', '□ square'), sym('\\blacksquare', '■ blacksquare'), sym('\\diamond', '◇ diamond'),
      sym('\\prime', '′ prime'), sym('\\degree', '° degree'), sym('\\checkmark', '✓ checkmark'),
    ],
  },
];

/** 用字段值填充模板里的 ${key} 占位符 */
export function fillMathTemplate(latex: string, values: Record<string, string>): string {
  return latex.replace(/\$\{(\w+)\}/g, (_m, key: string) => {
    const v = values[key];
    return v === undefined || v === null ? '' : String(v);
  });
}

/** 取模板默认参数 */
export function defaultMathValues(tpl: MathTemplateItem): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of tpl.fields) out[f.key] = f.default;
  return out;
}
