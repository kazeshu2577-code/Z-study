import { useEffect, useRef, useState } from 'react';
import { FolderPlus, Pencil } from 'lucide-react';
import { Field, Modal } from '../../components/ui';

export interface FolderDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialName: string;
  /** 新建子文件夹时展示父文件夹名 */
  parentName?: string | null;
  onClose: () => void;
  onSubmit: (name: string) => void;
}

export default function FolderDialog({
  open,
  mode,
  initialName,
  parentName,
  onClose,
  onSubmit,
}: FolderDialogProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setError('');
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 60);
    return () => window.clearTimeout(t);
  }, [open, initialName]);

  const submit = () => {
    const v = name.trim();
    if (!v) {
      setError('请输入文件夹名称');
      inputRef.current?.focus();
      return;
    }
    if (v.length > 30) {
      setError('名称请控制在 30 个字以内');
      return;
    }
    onSubmit(v);
  };

  return (
    <Modal
      open={open}
      narrow
      title={mode === 'create' ? '新建文件夹' : '重命名文件夹'}
      subtitle={
        mode === 'create'
          ? parentName
            ? `在「${parentName}」下新建子文件夹`
            : '在根目录新建文件夹'
          : '修改名称不会影响文件夹中的笔记'
      }
      icon={mode === 'create' ? <FolderPlus size={18} /> : <Pencil size={18} />}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            取消
          </button>
          <button className="btn primary" onClick={submit}>
            {mode === 'create' ? '创建' : '保存'}
          </button>
        </>
      }
    >
      <Field
        label="文件夹名称"
        hint={error ? undefined : '最多 30 个字，可用它整理不同课程或主题的笔记。'}
      >
        <input
          ref={inputRef}
          className="input"
          value={name}
          maxLength={30}
          placeholder="例如：高等数学 / 读书摘录"
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
        />
      </Field>
      {error && <div className="qj-form-error">{error}</div>}
    </Modal>
  );
}
