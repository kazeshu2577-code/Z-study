import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react';
import type { Note } from '../../types';
import { EmptyState } from '../../components/ui';
import { renderMarkdown } from '../../lib/markdown';
import { fmtDateTime } from '../../lib/logic';
import { countStats } from './noteUtils';

export interface TrashPanelProps {
  note: Note | null;
  folderName: string;
  trashCount: number;
  onRestore: (id: string) => void;
  onRequestPurge: (id: string) => void;
  onBack: () => void;
}

export default function TrashPanel({
  note,
  folderName,
  trashCount,
  onRestore,
  onRequestPurge,
  onBack,
}: TrashPanelProps) {
  if (!note) {
    return (
      <section className="qj-pane qj-editor-pane qj-trash-panel" aria-label="回收站预览">
        <div className="qj-editor-empty">
          <EmptyState
            icon={<Trash2 size={22} />}
            title={trashCount > 0 ? '选择左侧的笔记查看内容' : '回收站是空的'}
            desc={
              trashCount > 0
                ? '点击回收站中的笔记可预览内容，并决定恢复还是彻底删除。'
                : '删除的笔记会先来到这里，可随时恢复或彻底删除；回收站中的笔记不会出现在搜索和列表中。'
            }
            action={
              <button type="button" className="btn sm" onClick={onBack}>
                <ArrowLeft size={13} /> 返回笔记
              </button>
            }
          />
        </div>
      </section>
    );
  }

  const stats = countStats(note.content || '');
  const html = renderMarkdown(note.content || '');
  const titleText = note.title || '未命名笔记';
  return (
    <section className="qj-pane qj-editor-pane qj-trash-panel" aria-label="回收站笔记预览">
      <div className="qj-trash-head">
        <div className="qj-trash-banner">
          <span className="badge danger">
            <Trash2 size={11} /> 回收站
          </span>
          <span className="muted small">此笔记已删除；恢复后会回到原文件夹（若文件夹已删除则回到未分类）。</span>
        </div>
        <h2 className="qj-trash-title">{titleText}</h2>
        <div className="qj-trash-meta">
          <span>原文件夹：{folderName}</span>
          <span>删除于 {fmtDateTime(note.deletedAt || note.updatedAt)}</span>
          <span>
            字数 {stats.words} · 字符 {stats.chars}
          </span>
        </div>
        <div className="qj-trash-actions">
          <button
            type="button"
            className="btn primary sm"
            title={`恢复「${titleText}」`}
            onClick={() => onRestore(note.id)}
          >
            <RotateCcw size={14} /> 恢复笔记
          </button>
          <button
            type="button"
            className="btn danger sm"
            title={`彻底删除「${titleText}」`}
            onClick={() => onRequestPurge(note.id)}
          >
            <Trash2 size={14} /> 彻底删除
          </button>
        </div>
      </div>
      <div className="qj-preview-scroll qj-trash-preview">
        {note.content.trim() ? (
          <div className="md-body qj-md" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <div className="qj-preview-empty">
            <div className="qj-preview-empty-icon">
              <Trash2 size={20} />
            </div>
            <div className="qj-preview-empty-title">这篇笔记没有正文内容</div>
            <div className="qj-preview-empty-desc">可以恢复后继续补充，或彻底删除。</div>
          </div>
        )}
      </div>
    </section>
  );
}
