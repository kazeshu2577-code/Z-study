/* 快速笔记（v1.1）：全局快捷键 Ctrl+Alt+N 呼出，可一键读入剪贴板文字，保存为正式笔记 */

import { useEffect,useState } from 'react';
import { ClipboardPaste,NotebookPen,Save } from 'lucide-react';
import { Modal } from '../../components/ui';
import { useApp } from '../../state/store';
import { uid } from '../../lib/logic';

export default function QuickNoteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [fromClip, setFromClip] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setText('');
    setFromClip(false);
    window.setTimeout(() => {
      const el = document.getElementById('qj-quick-note-text');
      el?.focus();
    }, 120);
  }, [open]);

  if (!open) return null;

  const readClipboard = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) {
        toast('剪贴板里没有文字', 'info');
        return;
      }
      setText(t);
      setFromClip(true);
      if (!title.trim()) setTitle(t.split('\n')[0].trim().slice(0, 30));
      toast('已读入剪贴板文字', 'success');
    } catch {
      toast('无法读取剪贴板，请手动粘贴（Ctrl+V）', 'warning');
    }
  };

  const save = () => {
    const content = text.trim();
    if (!content) {
      toast('先写点内容，或从剪贴板读入文字', 'info');
      return;
    }
    const firstLine = content.split('\n').find((l) => l.trim()) || '';
    const finalTitle = title.trim() || firstLine.replace(/^#+\s*/, '').slice(0, 40) || '快速笔记';
    const now = Date.now();
    updateData((d) => {
      d.notes.unshift({
        id: uid('n'),
        folderId: null,
        title: finalTitle,
        content,
        createdAt: now,
        updatedAt: now,
        tags: ['快速笔记'],
        ...(fromClip ? {} : {}),
      });
    });
    toast(`已保存为笔记「${finalTitle}」`, 'success');
    onClose();
  };

  const footer = (
    <>
      <button type="button" className="btn ghost" onClick={onClose}>取消</button>
      <button type="button" className="btn primary" onClick={save}>
        <Save size={14} /> 保存为笔记
      </button>
    </>
  );

  return (
    <Modal
      open
      wide
      className="qj-quick-note-modal"
      title="快速笔记"
      subtitle="随时记下一条想法 · Ctrl + Alt + N 全局呼出（Ctrl + Enter 保存）"
      icon={<NotebookPen size={17} />}
      onClose={onClose}
      footer={footer}
    >
      <div className="qj-quick-note">
        <input
          className="input qj-quick-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="标题（可留空，会自动取第一行）"
          aria-label="快速笔记标题"
        />
        <textarea
          id="qj-quick-note-text"
          className="textarea qj-quick-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(); }
          }}
          rows={11}
          placeholder="写点什么… 也可以点「从剪贴板读入」把刚复制的文字直接变成笔记。"
          aria-label="快速笔记内容"
        />
        <div className="qj-quick-actions">
          <button type="button" className="btn sm" onClick={() => void readClipboard()}>
            <ClipboardPaste size={13} /> 从剪贴板读入文字
          </button>
          <span className="qj-quick-hint">支持 Markdown；保存后进入「笔记」列表（带「快速笔记」标签）</span>
        </div>
      </div>
    </Modal>
  );
}
