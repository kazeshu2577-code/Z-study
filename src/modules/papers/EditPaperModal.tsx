/* Z-study · 试卷中心（v2.4）：AI 出卷结果、作答、自动判分、自评与错题回顾 */
import { useState } from 'react';
import { FilePenLine, TriangleAlert } from 'lucide-react';
import { Modal } from '../../components/ui';
import PaperEditor from '../../PaperEditor';
import type { ExamPaper } from '../../types';
export function EditPaperModal({
  initial,
  onClose,
  onSave,
}: {
  initial: ExamPaper;
  onClose: () => void;
  onSave: (p: ExamPaper) => void;
}) {
  const [draft, setDraft] = useState<ExamPaper>(() => ({
    ...initial,
    questions: initial.questions.map((q) => ({ ...q, options: q.options ? [...q.options] : undefined })),
  }));
  const [err, setErr] = useState('');
  const save = () => {
    if (!draft.title.trim()) return setErr('请填写试卷标题。');
    if (!draft.questions.length) return setErr('至少保留一道题。');
    if (draft.questions.some((q) => !q.stem.trim())) return setErr('存在缺少题干的题目，请补全或删除。');
    onSave({ ...draft, title: draft.title.trim() });
  };
  return (
    <Modal
      open
      wide
      icon={<FilePenLine size={18} />}
      title="编辑试卷"
      subtitle="修改题干 / 选项 / 参考答案 / 分值；新版提交保存题面快照，旧记录按已有题面展示。"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn primary" onClick={save}>
            保存修改
          </button>
        </>
      }
    >
      {err && (
        <div className="notice warn tt-notice">
          <TriangleAlert size={14} /> {err}
        </div>
      )}
      <PaperEditor value={draft} onChange={setDraft} />
    </Modal>
  );
}

/* ============================================================ 试卷详情 / 作答 / 结果 */
