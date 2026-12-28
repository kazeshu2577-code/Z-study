/* 设置 · 编辑器：正文字号、行高与默认模式（带排版实时预览） */

import { Columns2, Eye, PenLine, RotateCcw, Type } from 'lucide-react';
import { useApp } from '../../state/store';
import type { EditorSettings } from '../../types';
import { Segmented } from '../../components/ui';
import { RangeRow, SettingRow, SettingsSection } from './controls';
import { cssVars, EDITOR_DEFAULTS } from './helpers';

export default function EditorSection() {
  const editor = useApp((s) => s.data.settings.editor);
  const updateData = useApp((s) => s.updateData);

  const patch = (p: Partial<EditorSettings>) => {
    updateData((d) => {
      Object.assign(d.settings.editor, p);
    });
  };

  const isDefault =
    editor.fontSize === EDITOR_DEFAULTS.fontSize &&
    editor.lineHeight === EDITOR_DEFAULTS.lineHeight &&
    editor.mode === EDITOR_DEFAULTS.mode;

  const reset = () => {
    updateData((d) => {
      d.settings.editor.fontSize = EDITOR_DEFAULTS.fontSize;
      d.settings.editor.lineHeight = EDITOR_DEFAULTS.lineHeight;
      d.settings.editor.mode = EDITOR_DEFAULTS.mode;
    });
  };

  return (
    <SettingsSection
      id="editor"
      icon={<Type size={17} />}
      title="编辑器"
      desc="笔记正文的字号、行高与默认视图"
    >
      <div className="card pad qj-card">
        <div className="qj-card-head">
          <div>
            <div className="qj-card-title">
              <PenLine size={15} /> 正文排版
            </div>
            <div className="qj-card-desc">应用于笔记编辑器与 Markdown 预览，调整后立即生效。</div>
          </div>
          <button
            type="button"
            className="btn sm ghost"
            onClick={reset}
            disabled={isDefault}
            title="恢复默认排版（15.5px / 1.85 / 分栏）"
          >
            <RotateCcw size={13} /> 恢复默认
          </button>
        </div>

        <div className="qj-range-grid">
          <RangeRow
            label="正文字号"
            value={editor.fontSize}
            min={13}
            max={20}
            step={0.5}
            display={`${editor.fontSize} px`}
            onChange={(v) => patch({ fontSize: v })}
            hint="13–20 px；默认 15.5 px。"
          />
          <RangeRow
            label="行高"
            value={editor.lineHeight}
            min={1.4}
            max={2.2}
            step={0.05}
            display={editor.lineHeight.toFixed(2)}
            onChange={(v) => patch({ lineHeight: Math.round(v * 100) / 100 })}
            hint="1.40–2.20；默认 1.85，宽松一些更耐读。"
          />
        </div>

        <div className="qj-rows qj-editor-rows">
          <SettingRow
            icon={<Columns2 size={15} />}
            label="默认模式"
            desc="打开笔记时的默认布局；编辑时仍可在笔记页顶部临时切换。"
          >
            <Segmented
              value={editor.mode}
              options={[
                {
                  value: 'split',
                  label: (
                    <span className="qj-seg-label">
                      <Columns2 size={13} /> 分栏
                    </span>
                  ),
                },
                {
                  value: 'edit',
                  label: (
                    <span className="qj-seg-label">
                      <PenLine size={13} /> 编辑
                    </span>
                  ),
                },
                {
                  value: 'preview',
                  label: (
                    <span className="qj-seg-label">
                      <Eye size={13} /> 预览
                    </span>
                  ),
                },
              ]}
              onChange={(v) => patch({ mode: v })}
            />
          </SettingRow>
        </div>

        <div className="qj-editor-preview-wrap">
          <div className="qj-editor-preview-head">
            <Eye size={13} /> 排版预览
            <span className="qj-sub-note">
              · 字号 {editor.fontSize}px / 行高 {editor.lineHeight.toFixed(2)}
            </span>
          </div>
          <div
            className="md-body qj-editor-preview"
            style={cssVars({
              '--md-font-size': `${editor.fontSize}px`,
              '--md-line-height': String(editor.lineHeight),
            })}
          >
            <h3>Z-study · 学习笔记</h3>
            <p>
              读书之法，在循序而渐进，熟读而精思。把字号与行高调到眼睛舒服的位置，长时间阅读与写作都会轻松许多。
            </p>
            <blockquote>专注不是做更多，而是把一件事做得更深。</blockquote>
            <p>
              <strong>提示：</strong>这里只是排版示意，实际效果会应用在笔记编辑器中。
            </p>
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}
