import { useEffect, useRef, useState } from 'react';
import { accentColor, ACCENTS } from './logic';

/** 每 intervalMs 刷新一次的当前时间戳 */
export function useNow(intervalMs = 15000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** 稳定引用的 interval（顺带传入最新回调） */
export function useInterval(cb: () => void, ms: number | null): void {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (ms == null) return;
    const t = setInterval(() => ref.current(), ms);
    return () => clearInterval(t);
  }, [ms]);
}

/** 焦点事件：在组件挂载后自动聚焦某些输入框 */
export function useAutoFocus<T extends HTMLElement>(active = true) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => ref.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [active]);
  return ref;
}

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * 应用主题（light/dark/auto）与强调色变量；返回清理函数。
 * 应在 App 顶层 effect 中随 settings.theme / settings.accent 变化调用。
 */
export function applyTheme(theme: 'light' | 'dark' | 'auto', accentKey: string): () => void {
  const root = document.documentElement;
  const accent = accentColor(accentKey);
  const accentSoft =
    accentKey === 'qing'
      ? undefined
      : (ACCENTS.find((a) => a.key === accentKey) || ACCENTS[0]).soft;

  const set = (dark: boolean) => {
    root.dataset.theme = dark ? 'dark' : 'light';
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-ink', '#ffffff');
    root.style.setProperty('--accent-line', hexToRgba(accent, 0.3));
    root.style.setProperty('--accent-soft', dark ? hexToRgba(accent, 0.2) : accentSoft || hexToRgba(accent, 0.13));
  };

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const resolve = () => theme === 'auto' ? media.matches : theme === 'dark';
  set(resolve());
  const onChange = () => set(resolve());
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
