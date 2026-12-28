/* 电子书 · OCR 识别文字校对（v1.1）：查看 / 修改本页 OCR 文字，保存后供朗读与翻译使用 */

import {renderMarkdown} from '../../lib/markdown'
import { useEffect, useState } from 'react';
import { Check, ClipboardCopy, FilePlus2, Info, Loader2, ScanText } from 'lucide-react';
import { Modal } from '../../components/ui';

export interface OcrTextDialogProps {
  page: number;
  bookTitle: string;
  text: string;
  loading: boolean;
  onClose: () => void;
  onSave: (text: string) => void;
  onCreateNote: (text: string) => void;
  onRetry: () => void;
}

export default function OcrTextDialog({
  page, bookTitle, text, loading, onClose, onSave, onCreateNote, onRetry,
}: OcrTextDialogProps) {
  const [draft, setDraft] = useState(text);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDraft(text);
  }, [text]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const footer = (
    <>
      <button type="button" className="btn ghost" onClick={onClose}>
        取消
      </button>
      <button
        type="button"
        className="btn primary"
        onClick={() => onSave(draft.trim())}
        disabled={loading || !draft.trim()}
      >
        <Check size={14} /> 保存校对文字，用于朗读 / 翻译
      </button>
    </>
  );

  return (
    <Modal
      open
      wide
      title={`识别文字 · 第 ${page} 页`}
      subtitle={`《${bookTitle}》· 可以校对 OCR 结果；保存后这一页的朗读 / 翻译会优先用你改过的文字`}
      icon={<ScanText size={17} />}
      onClose={onClose}
      footer={footer}
    >
      {loading ? (
        <div className="qj-ocr-loading">
          <Loader2 size={16} className="qj-spin" /> 正在识别这一页的文字…（扫描页数学公式首次约需 1–2 分钟）
        </div>
      ) : (
        <>
          <textarea
            className="textarea qj-ocr-text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={15}
            spellCheck={false}
            placeholder="这一页没有识别到文字，可以手动输入，或点下方「重新识别」"
            aria-label="OCR 识别文字"
          />
          <details className="adv42"><summary>查看存入笔记后的排版</summary>
            <div className="md-body qj-md" dangerouslySetInnerHTML={{__html:renderMarkdown(draft,true)}}/>
          </details>
          <div className="qj-ocr-actions">
            <span className="qj-ocr-tip">
              <Info size={13} /> 识别不准的字母 / 公式可以直接改（例如把「专」改成「ξ」）；保存后下次朗读、翻译会直接用这段文字。
            </span>
            <div className="grow" />
            <button type="button" className="btn sm" onClick={() => void copy()} disabled={!draft.trim()}>
              {copied ? <Check size={13} /> : <ClipboardCopy size={13} />} {copied ? '已复制' : '复制文字'}
            </button>
            <button type="button" className="btn sm" onClick={() => onCreateNote(draft.trim())} disabled={!draft.trim()}>
              <FilePlus2 size={13} /> 存为笔记
            </button>
            <button type="button" className="btn sm ghost" onClick={onRetry}>
              <ScanText size={13} /> 重新识别
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
