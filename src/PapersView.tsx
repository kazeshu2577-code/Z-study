import {canResume} from './lib/desk51';
import { EditPaperModal } from './modules/papers/EditPaperModal';
import { PaperDetail } from './modules/papers/PaperDetail';

/* Z-study · 试卷中心（v2.4）：AI 出卷结果、作答、自动判分、自评与错题回顾 */
import { useEffect, useState } from 'react';
import { ClipboardList, FilePenLine, Play, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from './state/store';
import { ConfirmDialog } from './components/ui';
import { emit } from './study';
import { attemptsOf, bestAttempt, totalScoreOf } from './exams';
import { fmtDateTime } from './lib/logic';
import type { ExamPaper } from './types';
import './papers.css';

export default function PapersView() {
  const data = useApp((s) => s.data);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);
  const [selectedId, setSelectedId] = useState<string | null>(() => sessionStorage.getItem('z3.paper') || (canResume()?localStorage.getItem('z51.paper'):null));
  useEffect(() => {
    sessionStorage.removeItem('z3.paper');
  }, []);
  const [editing, setEditing] = useState<ExamPaper | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const papers = data.papers || [];
  const attempts = data.paperAttempts || [];
  const paper = selectedId ? papers.find((p) => p.id === selectedId) || null : null;

  useEffect(() => {
    if(canResume()){
      if(paper)localStorage.setItem('z51.paper',paper.id)
      else localStorage.removeItem('z51.paper')
    }
    window.dispatchEvent(new CustomEvent('item4', { detail: selectedId ? 'p:' + selectedId : '' }));
  }, [selectedId]);
  useEffect(() => {
    const fn = (e: Event) => setSelectedId((e as CustomEvent).detail);
    window.addEventListener('paper4', fn);
    return () => window.removeEventListener('paper4', fn);
  }, []);

  if (paper && !editing && !deleteId) {
    return (
      <PaperDetail
        key={paper.id}
        paper={paper}
        attempts={attemptsOf(attempts, paper.id)}
        allAttempts={attempts}
        onBack={() => setSelectedId(null)}
        onEdit={() => setEditing(paper)}
        onDelete={() => setDeleteId(paper.id)}
      />
    );
  }

  return (
    <>
      <div className="z-stack papers-page">
        <section data-step="papers" className="card pad papers-hero">
          <div className="papers-hero-copy">
            <div className="papers-eyebrow">
              <Sparkles size={14} /> AI 试卷中心
            </div>
            <h2>把笔记和电子书变成可作答的试卷</h2>
            <p>
              选一篇笔记或电子书摘录，让 AI 按题量、难度和题型生成试卷；保存后可以在本页答题、看解析。
              客观题提交后自动判分，简答 / 解答题对照参考答案自评。
            </p>
            <div className="papers-hero-actions">
              <button type="button" className="btn primary" onClick={() => emit('study:papergen', {})}>
                <Sparkles size={15} /> AI 生成试卷
              </button>

              <span className="muted small">
                当前 <b>{papers.length}</b> 份试卷 · <b>{attempts.length}</b> 次作答
              </span>
            </div>
          </div>
          <div className="papers-hero-hints">
            <div>
              <b>在笔记里出卷</b>
              <span>编辑笔记 → 学习工具 → AI 生成试卷；可选选区或全文。</span>
            </div>
            <div>
              <b>在电子书里出卷</b>
              <span>PDF / EPUB / TXT / Markdown 阅读器工具栏点「AI 出卷」，按当前页或选区出题。</span>
            </div>
          </div>
        </section>

        {papers.length === 0 ? (
          <section className="card pad papers-empty">
            <ClipboardList size={28} />
            <h3>还没有试卷</h3>
            <p>
              点上方「AI
              生成试卷」，从笔记或电子书摘录出一份。也可以先到笔记的「学习工具」或电子书阅读器里点「AI
              出卷」。
            </p>
            <button type="button" className="btn primary" onClick={() => emit('study:papergen', {})}>
              <Sparkles size={14} /> 生成第一份试卷
            </button>
          </section>
        ) : (
          <div className="papers-list">
            {papers.map((p) => {
              const pa = attemptsOf(attempts, p.id);
              const best = bestAttempt(attempts, p.id);
              const max = totalScoreOf(p);
              return (
                <article className="card pad paper-card" key={p.id}>
                  <div className="paper-card-top">
                    <div className="paper-card-titlewrap">
                      <div className="paper-card-title">{p.title}</div>
                      <div className="paper-card-badges">
                        {p.subject && <span className="paper-badge accent">{p.subject}</span>}
                        <span className="paper-badge">{p.questions.length} 题</span>
                        <span className="paper-badge">{max} 分</span>
                        <span className="paper-badge">{p.durationMin} 分钟</span>
                      </div>
                    </div>
                    <div className="paper-card-best">
                      {best ? (
                        <>
                          <span className="muted small">最佳成绩</span>
                          <b>
                            {best.totalScore}
                            <em> / {best.maxScore || max}</em>
                          </b>
                        </>
                      ) : (
                        <span className="muted small">还未作答</span>
                      )}
                    </div>
                  </div>
                  <div className="paper-card-src">
                    <span>来源：{p.sourceLabel}</span>
                    <span>·</span>
                    <span>{fmtDateTime(p.createdAt)}</span>
                    {pa.length > 0 && <span>· 已作答 {pa.length} 次</span>}
                  </div>
                  <div className="paper-card-actions">
                    <button type="button" className="btn primary sm" onClick={() => setSelectedId(p.id)}>
                      <Play size={13} /> 进入试卷
                    </button>
                    <button type="button" className="btn sm" onClick={() => setEditing(p)}>
                      <FilePenLine size={13} /> 编辑
                    </button>
                    <button type="button" className="btn sm ghost" onClick={() => setDeleteId(p.id)}>
                      <Trash2 size={13} /> 删除
                    </button>
                    <span className="grow" />
                    <span className="muted small">打开后可查看试卷 / 开始答题 / 看作答记录</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {editing && (
        <EditPaperModal
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            updateData((d) => {
              const i = d.papers.findIndex((p) => p.id === next.id);
              if (i >= 0) d.papers[i] = { ...next, updatedAt: Date.now() };
            });
            setEditing(null);
            toast('试卷已更新', 'success');
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleteId}
        danger
        title="删除这份试卷？"
        message="试卷和它的作答记录会一起删除，不能恢复。笔记、电子书和错题卡片不会被删除。"
        confirmText="删除试卷"
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          const id = deleteId;
          setDeleteId(null);
          if (!id) return;
          setSelectedId(null);
          localStorage.removeItem('z3.exam.' + id);
          updateData((d) => {
            d.papers = d.papers.filter((p) => p.id !== id);
            d.paperAttempts = d.paperAttempts.filter((a) => a.paperId !== id);
          });
          toast('试卷已删除', 'info');
        }}
      />
    </>
  );
}

/* ============================================================ 编辑弹窗 */
