/* 设置 → 关于 → Z-study 4.2 使用说明：全部功能的文字说明与笔记语法示例 */

import { useEffect, useRef, useState } from 'react';
import { Compass, ListTree, RotateCcw } from 'lucide-react';
import { Modal } from '../../components/ui';
import { MANUAL_CHAPTERS } from '../../lib/manual';
import { GuideBlocks, GuideIcon } from './GuideBlocks';
import './guide.css';

export interface ManualDialogProps {
  open: boolean;
  onClose: () => void;
  onReplayOnboarding: () => void;
}

export default function ManualDialog({ open, onClose, onReplayOnboarding }: ManualDialogProps) {
  const [active, setActive] = useState(MANUAL_CHAPTERS[0].id);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) setActive(MANUAL_CHAPTERS[0].id);
  }, [open]);

  const jump = (id: string) => {
    setActive(id);
    const box = contentRef.current;
    const el = document.getElementById(`guide-manual-${id}`);
    if (!box || !el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ top: el.offsetTop - 4, behavior: reduce ? 'auto' : 'smooth' });
  };

  const onScroll = () => {
    const box = contentRef.current;
    if (!box) return;
    const line = box.scrollTop + 28;
    let cur = MANUAL_CHAPTERS[0].id;
    for (const c of MANUAL_CHAPTERS) {
      const el = document.getElementById(`guide-manual-${c.id}`);
      if (el && el.offsetTop <= line) cur = c.id;
    }
    setActive(cur);
  };

  return (
    <Modal
      open={open}
      wide
      className="guide-manual-modal"
      title="使用说明（文字版）"
      subtitle="学习流程、选材策略、声音安装与笔记语法速查"
      icon={<Compass size={19} />}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onReplayOnboarding}>
            <RotateCcw size={14} /> 重玩 4.2 新手任务
          </button>
          <button type="button" className="btn primary" onClick={onClose}>
            知道了
          </button>
        </>
      }
    >
      <div className="guide-manual">
        <nav className="guide-manual-nav" aria-label="使用说明目录">
          <div className="guide-manual-nav-title">
            <ListTree size={13} /> 目录
          </div>
          {MANUAL_CHAPTERS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={active === c.id ? 'guide-manual-nav-item active' : 'guide-manual-nav-item'}
              onClick={() => jump(c.id)}
            >
              <GuideIcon name={c.icon} size={15} />
              <span>{c.title}</span>
            </button>
          ))}
          <div className="guide-manual-nav-foot">
            <div>首次打开软件会自动弹出新手引导；</div>
            <div>之后可在本页随时回看文字版说明。</div>
          </div>
        </nav>
        <div className="guide-manual-content" ref={contentRef} onScroll={onScroll}>
          {MANUAL_CHAPTERS.map((c) => (
            <section key={c.id} id={`guide-manual-${c.id}`} className="guide-manual-chapter">
              <div className="guide-chapter-head">
                <span className="guide-chapter-icon" aria-hidden>
                  <GuideIcon name={c.icon} size={20} />
                </span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <h3 className="guide-manual-title">{c.title}</h3>
                  <div className="guide-chapter-sub">{c.subtitle}</div>
                </div>
              </div>
              <GuideBlocks blocks={c.blocks} />
            </section>
          ))}
        </div>
      </div>
    </Modal>
  );
}
