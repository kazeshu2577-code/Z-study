/* 电子书模块 · 阅读器小部件：高亮颜色浮条、加载/错误状态 */

import {
  Sparkles,
  Sigma,
  AlertTriangle,
  ArrowLeft,
  Languages,
  LoaderCircle,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { HIGHLIGHT_COLORS } from './types';

export function HighlightPopover({
  x,
  y,
  place,
  onPick,
  onClose,
  onSpeak,
  onExplain,
  onTranslate,
}: {
  x: number;
  y: number;
  place: 'above' | 'below';
  onPick: (color: string) => void;
  onClose: () => void;
  onExplain: () => void;
  onSpeak?: () => void;
  onTranslate?: () => void;
}) {
  return (
    <div
      className="qj-selpop"
      style={{
        left: window.innerWidth<600?window.innerWidth/2:Math.max(300,Math.min(x,window.innerWidth-300)),maxWidth:'96vw',flexWrap:'wrap',
        top: y,
        transform: place === 'above' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
      }}
      onMouseDown={(e) => e.preventDefault()}
      role="toolbar"
      aria-label="高亮所选文字"
    >
      {onSpeak && (
        <button type="button" className="qj-selpop-tool" onClick={onSpeak} title="朗读所选文字">
          <Volume2 size={14} />
          <span>朗读</span>
        </button>
      )}
      {onTranslate && (
        <button type="button" className="qj-selpop-tool" onClick={onTranslate} title="翻译所选文字">
          <Languages size={14} />
          <span>翻译</span>
        </button>
      )}
      <button type="button" className="qj-selpop-tool" onClick={onExplain} title="将选区放入 AI 助手，确认后发送">
        <Sparkles size={14} />
        AI 解释
      </button>
      {(onSpeak || onTranslate) && <span className="qj-selpop-sep" />}
      <span className="qj-selpop-label">高亮</span>
      {HIGHLIGHT_COLORS.map((c) => (
        <button
          key={c.key}
          type="button"
          className="qj-selpop-color"
          style={{ background: c.value }}
          title={c.name}
          aria-label={`用${c.name}高亮`}
          onClick={() => onPick(c.value)}
        />
      ))}
      <span className="qj-selpop-sep" />
      <button type="button" className="qj-selpop-close" onClick={onClose} title="取消" aria-label="取消高亮">
        <X size={13} />
      </button>
    </div>
  );
}

/** 框选区域（扫描版 PDF 用鼠标框选后）的「翻译 / 朗读 / 取消」浮条 */
export function AreaToolsPopover({
  onVision,
  x,
  y,
  place,
  onTranslate,
  onSpeak,
  onCancel,
  onExplain,
  onFormula,
  onExact,
}: {
  x: number;
  y: number;
  place: 'above' | 'below';
  onTranslate: () => void;
  onSpeak: () => void;
  onCancel: () => void;
  onExplain: () => void;
  onVision:()=>void;
  onFormula: () => void;
  onExact:()=>void;
}) {
  return (
    <div
      className="qj-selpop qj-area-pop"
      style={{
        left: Math.max(240, Math.min(x, window.innerWidth - 240)),
        top: y,
        transform: place === 'above' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
      }}
      onMouseDown={(e) => e.preventDefault()}
      role="toolbar"
      aria-label="框选区域操作"
    >
      <button type="button" className="qj-selpop-tool" onClick={onExact}>精确识别</button>
      <button type="button" className="qj-selpop-tool" onClick={onTranslate} title="识别框选区域并翻译">
        <Languages size={14} />
        <span>翻译</span>
      </button>
      <button type="button" className="qj-selpop-tool" onClick={onSpeak} title="识别框选区域并朗读">
        <Volume2 size={14} />
        <span>朗读</span>
      </button>
      <span className="qj-selpop-sep" />
      <button type="button" className="qj-selpop-tool" onClick={onFormula} title="用公式模型识别符号并朗读">
        <Sigma size={14} />
        公式朗读
      </button>
      <button className="qj-selpop-tool" type="button" onClick={onVision}>图表问答</button>
      <button type="button" className="qj-selpop-tool" onClick={onExplain}
        title="识别选区后打开 AI 助手，确认后发送"
      >
        <Sparkles size={14} />
        AI 解释
      </button>
      <button type="button" className="qj-selpop-close" onClick={onCancel} title="取消框选" aria-label="取消框选">
        <X size={13} />
      </button>
    </div>
  );
}

export function ReaderLoading({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="qj-reader-state">
      <div className="qj-reader-state-card">
        <LoaderCircle size={26} className="qj-spin" />
        <div className="qj-reader-state-title">{label}</div>
        <div className="qj-reader-state-desc">{hint || '正在从本机书库读取文件，请稍候…'}</div>
      </div>
    </div>
  );
}

export function ReaderError({
  message,
  onRetry,
  onBack,
}: {
  message: string;
  onRetry?: () => void;
  onBack: () => void;
}) {
  return (
    <div className="qj-reader-state">
      <div className="qj-reader-state-card qj-reader-state-error">
        <div className="qj-reader-state-icon">
          <AlertTriangle size={24} />
        </div>
        <div className="qj-reader-state-title">这本书暂时打不开</div>
        <div className="qj-reader-state-desc">{message}</div>
        <div className="qj-reader-state-actions">
          {onRetry && (
            <button type="button" className="btn primary sm" onClick={onRetry}>
              <RotateCcw size={14} /> 重试
            </button>
          )}
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> 返回书库
          </button>
        </div>
        <div className="qj-reader-state-tip">
          小提示：书籍文件保存在数据目录的 <code>books/</code> 下，可在「设置 → 数据与备份」中打开数据目录检查。
        </div>
      </div>
    </div>
  );
}
