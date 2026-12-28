import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { classNames } from '../../components/ui';
import { computePopoverPosition } from './noteUtils';

export interface PopoverTriggerProps {
  open: boolean;
  toggle: () => void;
  close: () => void;
}

export interface PopoverContentProps {
  close: () => void;
}

/**
 * 轻量弹出层：点击外部 / Esc 关闭；Esc 在捕获阶段拦截，避免触发专注模式退出或关闭模态框。
 * 触发器内请自行 onMouseDown={e => e.preventDefault()} 以保留编辑器选区。
 * 面板通过 Portal 挂到 body 并 fixed 定位（自动避让视口边缘），不会被三栏面板的
 * overflow: hidden / backdrop-filter 裁切；打开位置与触发器对齐，窄窗口下自动收进视口。
 */
export default function Popover({
  trigger,
  children,
  align = 'left',
  className,
  panelClassName,
}: {
  trigger: (p: PopoverTriggerProps) => ReactNode;
  children: (p: PopoverContentProps) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const place = () => {
    const wrap = wrapRef.current;
    const panel = panelRef.current;
    if (!wrap || !panel) return;
    const rect = wrap.getBoundingClientRect();
    const next = computePopoverPosition(
      rect,
      { width: panel.offsetWidth, height: panel.offsetHeight },
      align,
      { width: window.innerWidth, height: window.innerHeight },
    );
    setPos((prev) =>
      prev && prev.top === next.top && prev.left === next.left ? prev : next,
    );
  };

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    place();
    const onScroll = (e: Event) => {
      const panel = panelRef.current;
      if (panel && e.target instanceof Node && panel.contains(e.target)) return;
      place();
    };
    const onResize = () => place();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const close = () => setOpen(false);
  const panel = open
    ? createPortal(
        <div
          ref={panelRef}
          className={classNames('qj-pop', panelClassName)}
          style={{
            top: pos ? pos.top : 0,
            left: pos ? pos.left : 0,
            visibility: pos ? 'visible' : 'hidden',
          }}
          role="menu"
        >
          {children({ close })}
        </div>,
        document.body,
      )
    : null;

  return (
    <div className={classNames('qj-pop-wrap', className)} ref={wrapRef}>
      {trigger({ open, toggle: () => setOpen((v) => !v), close })}
      {panel}
    </div>
  );
}
