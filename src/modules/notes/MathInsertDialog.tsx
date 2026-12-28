/* 笔记 · 数学符号库：点击符号直接插入；带参数的公式先设置参数、实时预览，再插入 */

import { useEffect, useMemo, useState } from 'react';
import katex from 'katex';
import { ArrowLeft, Check, Search } from 'lucide-react';
import { Modal, Segmented, classNames } from '../../components/ui';
import {
  MATH_CATEGORIES, defaultMathValues, fillMathTemplate, type MathSymbolItem, type MathTemplateItem,
} from '../../lib/mathSymbols';
import './mathInsert.css';

export interface MathInsertDialogProps {
  open: boolean;
  onClose: () => void;
  /** 插入到笔记光标处；display=true 表示块级 $$...$$，否则行内 $...$ */
  onInsert: (latex: string, display: boolean) => void;
}

function renderKatex(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex || '\\;', { displayMode, throwOnError: false, strict: 'ignore' });
  } catch {
    return '';
  }
}

export default function MathInsertDialog({ open, onClose, onInsert }: MathInsertDialogProps) {
  const [catId, setCatId] = useState(MATH_CATEGORIES[0].id);
  const [tpl, setTpl] = useState<MathTemplateItem | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [block, setBlock] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setCatId(MATH_CATEGORIES[0].id);
    setTpl(null);
    setValues({});
    setBlock(false);
    setQuery('');
  }, [open]);

  const category = useMemo(() => MATH_CATEGORIES.find((c) => c.id === catId) || MATH_CATEGORIES[0], [catId]);
  const search = query.trim().toLowerCase();

  const searchResult = useMemo(() => {
    if (!search) return null;
    const templates: MathTemplateItem[] = [];
    const symbols: MathSymbolItem[] = [];
    for (const c of MATH_CATEGORIES) {
      for (const t of c.templates || []) {
        if (t.name.toLowerCase().includes(search) || t.latex.toLowerCase().includes(search)) templates.push(t);
      }
      for (const s of c.symbols || []) {
        if (s.name.toLowerCase().includes(search) || s.latex.toLowerCase().includes(search)) symbols.push(s);
      }
    }
    return { templates, symbols };
  }, [search]);

  const openTemplate = (t: MathTemplateItem) => {
    setTpl(t);
    setValues(defaultMathValues(t));
    setBlock(!!t.preferDisplay);
  };

  const filled = tpl ? fillMathTemplate(tpl.latex, values) : '';
  const insertTemplate = () => {
    if (!tpl) return;
    onInsert(filled, block);
  };
  const insertSymbol = (latex: string) => {
    onInsert(latex, false);
  };

  const renderTemplateCard = (t: MathTemplateItem) => {
    const sample = fillMathTemplate(t.latex, defaultMathValues(t));
    return (
      <button key={t.id} type="button" className="qj-math-item tpl" onClick={() => openTemplate(t)} title={`${t.name}：点击设置参数`}>
        <span className="qj-math-item-preview" dangerouslySetInnerHTML={{ __html: renderKatex(sample, false) }} />
        <span className="qj-math-item-name">{t.name}</span>
        <span className="qj-math-item-tag">带参数</span>
      </button>
    );
  };

  const renderSymbolCard = (s: MathSymbolItem) => (
    <button
      key={`${s.id}-${s.name}`}
      type="button"
      className="qj-math-item sym"
      onClick={() => insertSymbol(s.latex)}
      title={`${s.name}：点击插入`}
    >
      <span className="qj-math-item-preview" dangerouslySetInnerHTML={{ __html: renderKatex(s.latex, false) }} />
      <span className="qj-math-item-name">{s.name}</span>
    </button>
  );

  const body = tpl ? (
    <div className="qj-math-form">
      <div className="qj-math-form-head">
        <button type="button" className="btn ghost sm" onClick={() => setTpl(null)}>
          <ArrowLeft size={14} /> 返回
        </button>
        <div className="qj-math-form-title">{tpl.name}</div>
      </div>
      <div className="qj-math-preview">
        <div className="qj-math-preview-label">预览</div>
        <div
          className={classNames('qj-math-preview-body', block && 'block')}
          dangerouslySetInnerHTML={{ __html: renderKatex(filled, block) }}
        />
      </div>
      <div className="qj-math-fields">
        {tpl.fields.map((f) => (
          <label key={f.key} className="qj-math-field">
            <span>{f.label}</span>
            <input
              className="input qj-math-input"
              value={values[f.key] ?? ''}
              placeholder={f.placeholder || f.default}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  insertTemplate();
                }
              }}
              spellCheck={false}
            />
          </label>
        ))}
      </div>
      <div className="qj-math-form-actions">
        <span className="qj-math-hint">参数里也可以继续写 LaTeX：如 \frac{1}{2}、a_i、\infty。按回车或点「插入公式」。</span>
        <button type="button" className="btn primary" onClick={insertTemplate}>
          <Check size={14} /> 插入公式
        </button>
      </div>
    </div>
  ) : (
    <>
      <div className="qj-math-search">
        <Search size={14} />
        <input
          className="qj-math-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索符号或公式（如 积分、分式、alpha、infty）…"
          spellCheck={false}
        />
      </div>
      {searchResult ? (
        searchResult.templates.length + searchResult.symbols.length > 0 ? (
          <div className="qj-math-results">
            {searchResult.templates.length > 0 && (
              <>
                <div className="qj-math-section-title">公式结构（点击设置参数）</div>
                <div className="qj-math-grid">{searchResult.templates.map(renderTemplateCard)}</div>
              </>
            )}
            {searchResult.symbols.length > 0 && (
              <>
                <div className="qj-math-section-title">符号（点击插入）</div>
                <div className="qj-math-grid symbols">{searchResult.symbols.map(renderSymbolCard)}</div>
              </>
            )}
          </div>
        ) : (
          <div className="qj-math-empty">没有找到匹配「{query}」的符号或公式</div>
        )
      ) : (
        <>
          <div className="qj-math-cats" role="tablist" aria-label="符号分类">
            {MATH_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={c.id === catId}
                className={classNames('qj-math-cat', c.id === catId && 'active')}
                onClick={() => setCatId(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
          {category.templates && category.templates.length > 0 && (
            <>
              <div className="qj-math-section-title">公式结构（点击后设置参数，再插入）</div>
              <div className="qj-math-grid">{category.templates.map(renderTemplateCard)}</div>
            </>
          )}
          {category.symbols && category.symbols.length > 0 && (
            <>
              <div className="qj-math-section-title">符号（点击直接插入）</div>
              <div className="qj-math-grid symbols">{category.symbols.map(renderSymbolCard)}</div>
            </>
          )}
        </>
      )}
    </>
  );

  return (
    <Modal
      open={open}
      wide
      className="qj-math-modal"
      title="数学符号"
      subtitle="选择符号或带参数的公式结构；先设置参数、看预览，再插入到笔记光标处"
      icon={<span className="qj-math-modal-icon">∑</span>}
      onClose={onClose}
      footer={
        <>
          <div className="qj-math-footleft">
            <span className="qj-math-footlabel">插入方式</span>
            <Segmented
              value={block ? 'block' : 'inline'}
              options={[
                { value: 'inline', label: '行内 $...$' },
                { value: 'block', label: '块级 $$...$$' },
              ]}
              onChange={(v) => setBlock(v === 'block')}
            />
          </div>
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
        </>
      }
    >
      {body}
    </Modal>
  );
}
