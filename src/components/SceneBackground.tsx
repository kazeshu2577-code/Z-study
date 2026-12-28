/* 真实 Scene 场景壁纸（v1.2）：用 WebWallGL 在应用背景层实时渲染 Wallpaper Engine scene.pkg。
 * v1.2.1 性能优化：默认 24fps、渲染 DPR 上限 1、延后 250ms 启动（先让界面可交互）、
 * 阅读器打开 / 窗口最小化 / 失焦隐藏时自动暂停；可调帧率（15/24/30）。 */

import { useEffect, useMemo, useRef, useState } from 'react';
import webwallglUrl from '../assets/webwallgl.global.min.js?url';

/* global WebWallGL 由 UMD 脚本挂到 window 上；这里只声明用到的部分。 */
declare global {
  interface Window {
    WebWallGL?: {
      createScene: (el: HTMLElement, opts?: Record<string, unknown>) => any;
      bytesSource: (pkg: ArrayBuffer | Uint8Array, project?: unknown, key?: string) => any;
    };
  }
}

let loadPromise: Promise<void> | null = null;

function loadWebWallGL(): Promise<void> {
  if (window.WebWallGL) return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = webwallglUrl;
    s.async = true;
    s.onload = () => {
      if (window.WebWallGL) resolve();
      else reject(new Error('WebWallGL 脚本已加载但未找到引擎导出'));
    };
    s.onerror = () => reject(new Error('WebWallGL 引擎脚本加载失败'));
    document.head.appendChild(s);
  }).catch((e) => {
    loadPromise = null;
    throw e;
  });
  return loadPromise;
}

export interface SceneBackgroundProps {
  assetId: string;
  url: string;
  project?: unknown;
  paused?: boolean;
  brightness?: number;
  /** 渲染帧率：15 / 24 / 30 */
  fps?: number;
  /** 是否在阅读器打开时自动暂停（预览里一般不需要） */
  pauseInReader?: boolean;
  className?: string;
}

export default function SceneBackground({
  assetId, url, project, paused = false, brightness = 1, fps = 24, pauseInReader = true, className,
}: SceneBackgroundProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const instRef = useRef<any>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [docHidden, setDocHidden] = useState(() => typeof document !== 'undefined' && document.visibilityState === 'hidden');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errMsg, setErrMsg] = useState('');
  const shouldPause = paused || docHidden || (pauseInReader && readerOpen);
  const shouldPauseRef = useRef(shouldPause);
  shouldPauseRef.current = shouldPause;
  const fpsRef = useRef(fps);
  fpsRef.current = fps;
  const projectKey = useMemo(() => {
    try { return JSON.stringify(project ?? null); } catch { return ''; }
  }, [project]);

  useEffect(() => {
    const onReaderOpen = () => setReaderOpen(true);
    const onReaderClose = () => setReaderOpen(false);
    const onVis = () => setDocHidden(document.visibilityState === 'hidden');
    window.addEventListener('qj:reader-open', onReaderOpen);
    window.addEventListener('qj:reader-close', onReaderClose);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('qj:reader-open', onReaderOpen);
      window.removeEventListener('qj:reader-close', onReaderClose);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !url) return undefined;
    let cancelled = false;
    let inst: any = null;
    setStatus('loading');
    setErrMsg('');

    async function run() {
      try {
        await loadWebWallGL();
        if (cancelled) return;
        const WW = window.WebWallGL;
        if (!WW || !WW.createScene || !WW.bytesSource) throw new Error('WebWallGL 引擎不可用');
        const res = await fetch(url);
        if (!res.ok) throw new Error('读取 scene.pkg 失败（HTTP ' + res.status + '）');
        const buf = await res.arrayBuffer();
        if (cancelled) return;
        const hostEl = hostRef.current;
        if (!hostEl) return;
        // 替换掉可能残留的旧画布 / 子节点（同一个 host 只放一个实例）
        hostEl.replaceChildren();
        // v1.2.1：DPR 上限 1（CSS 像素），帧率默认 24；比原来的 2541×1551@30fps 省 2/3 的像素开销
        inst = WW.createScene(hostEl, {
          fit: 'cover',
          fps: Math.max(10, Math.min(30, Number(fpsRef.current) || 24)),
          volume: 0,
          renderDpr: Math.min(window.devicePixelRatio || 1, 1),
          autoQuality: true,
        });
        instRef.current = inst;
        let proj: unknown;
        try { proj = projectKey ? JSON.parse(projectKey) : undefined; } catch { proj = undefined; }
        await inst.load(WW.bytesSource(buf, proj, 'zstudy:' + assetId));
        if (cancelled) {
          try { inst.destroy({ releasePkgCache: true }); } catch { /* ignore */ }
          return;
        }
        setStatus('ready');
        if (shouldPauseRef.current) inst.pause();
      } catch (e) {
        if (cancelled) return;
        console.warn('[scene] WebWallGL load failed', e);
        setStatus('error');
        setErrMsg(String((e as Error)?.message || e));
        try { inst?.destroy?.({ releasePkgCache: true }); } catch { /* ignore */ }
        instRef.current = null;
      }
    }

    // 延后 250ms 启动：先让窗口 / 界面完成首屏，再加载并解析 scene.pkg，避免启动瞬间卡住交互
    const startTimer = window.setTimeout(() => { void run(); }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      const cur = instRef.current || inst;
      instRef.current = null;
      try { cur?.destroy?.({ releasePkgCache: true }); } catch { /* ignore */ }
      try { host.replaceChildren(); } catch { /* ignore */ }
    };
  }, [url, assetId, projectKey]);

  useEffect(() => {
    const inst = instRef.current;
    if (!inst) return;
    try {
      if (status === 'ready') {
        if (shouldPause) inst.pause();
        else inst.resume();
      }
    } catch { /* ignore */ }
  }, [shouldPause, status]);

  useEffect(() => {
    const inst = instRef.current;
    if (!inst) return;
    try { inst.setFps(Math.max(10, Math.min(30, Number(fps) || 24))); } catch { /* ignore */ }
  }, [fps]);

  return (
    <div
      ref={hostRef}
      className={'bg-media bg-scene ' + (className || '')}
      style={{ filter: `brightness(${brightness})` }}
      data-scene-status={status}
      data-scene-paused={shouldPause ? '1' : '0'}
      data-scene-error={status === 'error' ? errMsg : undefined}
    >
      {status === 'error' && (
        <div className="bg-scene-error">
          场景壁纸渲染失败：{errMsg || '未知错误'}
          <br />
          请到 设置 → 外观 里换回其它壁纸，或检查显卡是否支持 WebGL2。
        </div>
      )}
    </div>
  );
}
