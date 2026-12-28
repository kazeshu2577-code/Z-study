/* 稍后提醒 / 跳过本次 下拉菜单（Portal + fixed 定位，避免被滚动容器裁切） */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, ChevronDown, Clock, Hourglass, SkipForward, Timer } from 'lucide-react';
import type { Reminder } from '../../types';
import { classNames } from '../../components/ui';
import { fmtWhen, normRepeat, repeatNextAt, snoozeOptions, type SnoozeKey } from './reminderUtils';

export interface SnoozeMenuProps {
  r: Reminder;
  now: number;
  onSnooze: (key: SnoozeKey) => void;
  onSkip: () => void;
  /** 行内使用更轻量的幽灵按钮样式 */
  subtle?: boolean;
  label?: string;
}

interface MenuPos {
  top?: number;
  bottom?: number;
  left: number;
}

const MENU_W = 240;

const OPTION_ICON: Record<SnoozeKey, ReactNode> = {
  '10m': <Clock size={14} />,
  '1h': <Hourglass size={14} />,
  tomorrow: <CalendarClock size={14} />,
};

export function SnoozeMenu({ r, now, onSnooze, onSkip, subtle, label = '稍后提醒' }: SnoozeMenuProps) {
  const [pos, setPos] = useState<MenuPos | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const open = pos !== null;

  const close = useCallback((restoreFocus = false) => {
    setPos(null);
    if (restoreFocus) btnRef.current?.focus();
  }, []);

  const openMenu = () => {
    const b = btnRef.current?.getBoundingClientRect();
    if (!b) return;
    const options = snoozeOptions(r, now);
    const canSkip = normRepeat(r.repeat) !== 'none';
    const estH = 74 + options.length * 38 + (canSkip ? 52 : 0);
    const left = Math.min(Math.max(8, b.right - MENU_W), Math.max(8, window.innerWidth - MENU_W - 8));
    const below = window.innerHeight - b.bottom;
    const up = below < estH + 12 && b.top > below;
    if (up) setPos({ left, bottom: Math.max(8, window.innerHeight - b.top + 6) });
    else setPos({ left, top: Math.min(window.innerHeight - 12, b.bottom + 6) });
  };

  const toggle = () => {
    if (open) close();
    else openMenu();
  };

  /* 打开时：点击外部 / Esc / 滚动 / 缩放窗口 关闭；自动聚焦第一项 */
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setPos(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
    };
    const onScroll = () => setPos(null);
    const onResize = () => setPos(null);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    const t = window.setTimeout(() => {
      menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    }, 40);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, close]);

  const options = snoozeOptions(r, now);
  const rep = normRepeat(r.repeat);
  const canSkip = rep !== 'none';
  const skipNext = canSkip ? repeatNextAt(r.dueAt, rep, now) : 0;

  return (
    <div className="rem-snooze">
      <button
        ref={btnRef}
        type="button"
        className={classNames('btn sm rem-snooze-btn', subtle && 'subtle')}
        data-rem-action="snooze"
        aria-haspopup="menu"
        aria-expanded={open}
        title="稍后提醒 / 跳过本次"
        onClick={toggle}
      >
        <Timer size={13} /> {label} <ChevronDown size={11} strokeWidth={2.4} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            className="rem-menu"
            role="menu"
            aria-label="稍后提醒"
            style={{ left: pos.left, top: pos.top, bottom: pos.bottom }}
          >
            <div className="rem-menu-title">
              <Timer size={12} /> 稍后提醒
            </div>
            {options.map((o) => (
              <button
                key={o.key}
                type="button"
                role="menuitem"
                className="rem-menu-item"
                data-snooze-key={o.key}
                onClick={() => {
                  onSnooze(o.key);
                  close(true);
                }}
              >
                {OPTION_ICON[o.key]}
                <span>{o.label}</span>
              </button>
            ))}
            {canSkip && (
              <>
                <div className="rem-menu-sep" />
                <button
                  type="button"
                  role="menuitem"
                  className="rem-menu-item"
                  data-rem-action="skip"
                  title="跳过当前这一次，直接推进到下一次"
                  onClick={() => {
                    onSkip();
                    close(true);
                  }}
                >
                  <SkipForward size={14} />
                  <span>跳过本次</span>
                  <span className="rem-menu-hint">下次 {fmtWhen(skipNext, now)}</span>
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
