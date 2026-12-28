import type { ReactNode } from 'react';
import {
  Bold,
  ChevronDown,
  Code,
  Heading,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  ListTodo,
  LoaderCircle,
  Omega,
  Palette,
  Quote,
  Sigma,
  SquareCode,
  SquareFunction,
} from 'lucide-react';
import { classNames } from '../../components/ui';
import Popover from './Popover';
import {
  TEXT_COLORS,
  insertCodeBlock,
  insertMathBlock,
  setHeading,
  toggleList,
  toggleQuote,
  wrapColor,
  wrapSelection,
  type EditTransform,
  type ListKind,
} from './noteUtils';

export interface MarkdownToolbarProps {
  onCommand: (transform: EditTransform) => void;
  onInsertImage: () => void;
  onOpenMath: () => void;
  inserting?: boolean;
  disabled?: boolean;
}

const stop = (e: React.MouseEvent) => e.preventDefault();

function ToolButton({
  title,
  onClick,
  children,
  active,
  disabled,
}: {
  title: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={classNames('qj-tool', active && 'active')}
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={stop}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const HEADING_OPTIONS: Array<{ level: 0 | 1 | 2 | 3; label: string; sample: string }> = [
  { level: 1, label: '一级标题', sample: 'H1' },
  { level: 2, label: '二级标题', sample: 'H2' },
  { level: 3, label: '三级标题', sample: 'H3' },
  { level: 0, label: '正文', sample: '¶' },
];

const LIST_OPTIONS: Array<{ kind: ListKind; label: string; sample: string; icon: ReactNode }> = [
  { kind: 'ul', label: '无序列表', sample: '•', icon: <List size={14} /> },
  { kind: 'ol', label: '有序列表', sample: '1.', icon: <ListOrdered size={14} /> },
  { kind: 'task', label: '任务列表', sample: '☑', icon: <ListTodo size={14} /> },
];

export default function MarkdownToolbar({
  onCommand,
  onInsertImage,
  onOpenMath,
  inserting,
  disabled,
}: MarkdownToolbarProps) {
  return (
    <div className="qj-toolbar" role="toolbar" aria-label="Markdown 格式工具栏">
      <ToolButton
        title="粗体 (Ctrl+B)"
        disabled={disabled}
        onClick={() => onCommand((v, s, e) => wrapSelection(v, s, e, '**', '**', '加粗文字'))}
      >
        <Bold size={15} />
      </ToolButton>
      <ToolButton
        title="斜体 (Ctrl+I)"
        disabled={disabled}
        onClick={() => onCommand((v, s, e) => wrapSelection(v, s, e, '*', '*', '斜体文字'))}
      >
        <Italic size={15} />
      </ToolButton>

      <span className="qj-tool-sep" aria-hidden />

      <Popover
        align="left"
        trigger={({ open, toggle }) => (
          <button
            type="button"
            className={classNames('qj-tool qj-tool-caret', open && 'active')}
            title="标题（H1 / H2 / H3 / 正文）"
            aria-label="标题"
            aria-haspopup="menu"
            aria-expanded={open}
            disabled={disabled}
            onMouseDown={stop}
            onClick={toggle}
          >
            <Heading size={15} />
            <ChevronDown size={11} />
          </button>
        )}
      >
        {({ close }) => (
          <div className="qj-menu">
            <div className="qj-menu-hint">标题级别（作用于当前行/选中行）</div>
            {HEADING_OPTIONS.map((o) => (
              <button
                key={o.level}
                type="button"
                className="qj-menu-item"
                onMouseDown={stop}
                onClick={() => {
                  onCommand((v, s, e) => setHeading(v, s, e, o.level));
                  close();
                }}
              >
                <span className="qj-menu-h">{o.sample}</span>
                <span>{o.label}</span>
              </button>
            ))}
          </div>
        )}
      </Popover>

      <Popover
        align="left"
        trigger={({ open, toggle }) => (
          <button
            type="button"
            className={classNames('qj-tool qj-tool-caret', open && 'active')}
            title="列表（无序 / 有序 / 任务）"
            aria-label="列表"
            aria-haspopup="menu"
            aria-expanded={open}
            disabled={disabled}
            onMouseDown={stop}
            onClick={toggle}
          >
            <List size={15} />
            <ChevronDown size={11} />
          </button>
        )}
      >
        {({ close }) => (
          <div className="qj-menu">
            <div className="qj-menu-hint">列表（作用于当前行/选中行）</div>
            {LIST_OPTIONS.map((o) => (
              <button
                key={o.kind}
                type="button"
                className="qj-menu-item"
                onMouseDown={stop}
                onClick={() => {
                  onCommand((v, s, e) => toggleList(v, s, e, o.kind));
                  close();
                }}
              >
                <span className="qj-menu-ico">{o.icon}</span>
                <span>{o.label}</span>
              </button>
            ))}
          </div>
        )}
      </Popover>

      <ToolButton
        title="引用"
        disabled={disabled}
        onClick={() => onCommand((v, s, e) => toggleQuote(v, s, e))}
      >
        <Quote size={15} />
      </ToolButton>

      <span className="qj-tool-sep" aria-hidden />

      <ToolButton
        title="行内代码"
        disabled={disabled}
        onClick={() => onCommand((v, s, e) => wrapSelection(v, s, e, '`', '`', '代码'))}
      >
        <Code size={15} />
      </ToolButton>
      <ToolButton
        title="代码块"
        disabled={disabled}
        onClick={() => onCommand((v, s, e) => insertCodeBlock(v, s, e))}
      >
        <SquareCode size={15} />
      </ToolButton>

      <span className="qj-tool-sep" aria-hidden />

      <ToolButton
        title="行内公式 $...$"
        disabled={disabled}
        onClick={() => onCommand((v, s, e) => wrapSelection(v, s, e, '$', '$', 'E = mc^2'))}
      >
        <Sigma size={15} />
      </ToolButton>
      <ToolButton
        title="块级公式 $$...$$"
        disabled={disabled}
        onClick={() => onCommand((v, s, e) => insertMathBlock(v, s, e))}
      >
        <SquareFunction size={15} />
      </ToolButton>
      <ToolButton
        title="数学符号库：直接插入各种数学符号；定积分、求和、矩阵等可先设置参数再插入"
        disabled={disabled}
        onClick={onOpenMath}
      >
        <Omega size={15} />
      </ToolButton>

      <span className="qj-tool-sep" aria-hidden />

      <ToolButton
        title="高亮 ==文字=="
        disabled={disabled}
        onClick={() => onCommand((v, s, e) => wrapSelection(v, s, e, '==', '==', '高亮文字'))}
      >
        <Highlighter size={15} />
      </ToolButton>

      <Popover
        align="right"
        panelClassName="qj-color-pop"
        trigger={({ open, toggle }) => (
          <button
            type="button"
            className={classNames('qj-tool qj-tool-caret', open && 'active')}
            title="多色文字（红橙黄绿青蓝紫灰）"
            aria-label="多色文字"
            aria-haspopup="menu"
            aria-expanded={open}
            disabled={disabled}
            onMouseDown={stop}
            onClick={toggle}
          >
            <Palette size={15} />
            <ChevronDown size={11} />
          </button>
        )}
      >
        {({ close }) => (
          <>
            <div className="qj-color-grid">
              {TEXT_COLORS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className="qj-color-item"
                  title={`${c.label}文字（[${c.key}]…[/${c.key}]）`}
                  onMouseDown={stop}
                  onClick={() => {
                    onCommand((v, s, e) => wrapColor(v, s, e, c.key));
                    close();
                  }}
                >
                  <span className="qj-color-swatch" style={{ background: c.hex }} />
                  <span>{c.key}</span>
                </button>
              ))}
            </div>
            <div className="qj-color-hint">选中文字后点击颜色；再次应用同色可取消。</div>
          </>
        )}
      </Popover>

      <span className="qj-tool-sep" aria-hidden />

      <ToolButton
        title="插入图片（也可直接粘贴或拖拽图片）"
        disabled={disabled || inserting}
        onClick={onInsertImage}
      >
        {inserting ? <LoaderCircle size={15} className="qj-spin" /> : <ImagePlus size={15} />}
      </ToolButton>
    </div>
  );
}
