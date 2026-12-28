/* 设置模块内部工具：亮度计算、遮罩推算、格式化与复制。 */

import type { CSSProperties } from 'react';
import type { BackgroundSettings } from '../../types';
import { fmtDate, fmtTime } from '../../lib/logic';

/** 编辑器默认值（与 lib/logic.ts 的 defaultSettings 保持一致，仅用于「恢复默认」） */
export const EDITOR_DEFAULTS = {
  fontSize: 15.5,
  lineHeight: 1.85,
  mode: 'split' as const,
};

export function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/** 给 style 传 CSS 变量（TS 的 CSSProperties 不直接接受 --custom 属性） */
export function cssVars(vars: Record<string, string | number>): CSSProperties {
  return vars as unknown as CSSProperties;
}

export function errText(e: unknown): string {
  if (e instanceof Error) return e.message || '未知错误';
  if (typeof e === 'string') return e;
  try {
    return JSON.stringify(e);
  } catch {
    return '未知错误';
  }
}

/* ---------------- 背景遮罩（与 App.tsx 的 BackgroundLayer 保持一致） ---------------- */

/** 自动对比度：亮图加浓遮罩、暗图适度减轻 */
export function autoScrimForLuminance(luminance: number): number {
  if (!Number.isFinite(luminance)) return 0.42;
  return Math.min(0.74, Math.max(0.16, 0.2 + luminance * 0.44));
}

export function isAutoScrim(bg: Pick<BackgroundSettings, 'autoContrast' | 'luminance'>): boolean {
  return !!bg.autoContrast && typeof bg.luminance === 'number';
}

/** 实际生效的遮罩强度（App 外壳用同一公式渲染背景） */
export function effectiveScrim(
  bg: Pick<BackgroundSettings, 'overlayOpacity' | 'autoContrast' | 'luminance'>,
): number {
  if (bg.autoContrast && typeof bg.luminance === 'number') return autoScrimForLuminance(bg.luminance);
  return clamp(bg.overlayOpacity, 0, 1);
}

export function luminanceLabel(lum: number): string {
  if (lum < 0.3) return '偏暗';
  if (lum < 0.5) return '适中偏暗';
  if (lum < 0.68) return '适中';
  return '偏亮';
}

/* ---------------- 格式化 ---------------- */

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function fmtFullDateTime(ts: number): string {
  return `${fmtDate(ts)} ${fmtTime(ts)}`;
}

export function dirOf(filePath: string): string {
  const i = Math.max(filePath.lastIndexOf('\\'), filePath.lastIndexOf('/'));
  return i > 0 ? filePath.slice(0, i) : filePath;
}

export function platformLabel(platform?: string): string {
  if (!platform) return '—';
  if (platform === 'win32') return 'Windows';
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return platform;
}

/* ---------------- 图片平均亮度 ---------------- */

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('图片加载超时'));
    }, 12000);
    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error('图片加载失败'));
    };
    img.src = src;
  });
}

/** 把源画到 32×32 canvas，按像素 alpha 加权求平均相对亮度（0..1） */
function averageLuminance(source: CanvasImageSource): number | null {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    if (a < 0.08) continue;
    const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    sum += lum * a;
    weight += a;
  }
  if (weight <= 0) return null;
  return Math.round((sum / weight) * 1000) / 1000;
}

/**
 * 计算图片平均亮度（0..1），写入 background.luminance。
 *
 * qj:// 素材与页面跨源：直接把 <img> 画进 canvas 会触发 tainted canvas（getImageData 抛错）。
 * 所以先 fetch 成 Blob（自定义协议 corsEnabled + supportFetchAPI），再用 Blob 生成
 * ImageBitmap / ObjectURL 绘制，这样 canvas 不被污染；fetch 不可用时再退回直接绘制 <img>。
 * 两条路都失败时返回 null，由调用方沿用已有亮度并提示用户。
 */
export async function computeImageLuminance(url: string): Promise<number | null> {
  if (!url) return null;

  // 1) fetch → Blob → ImageBitmap / ObjectURL（避免跨源污染）
  try {
    const res = await fetch(url);
    if (res.ok) {
      const blob = await res.blob();
      try {
        const bitmap = await createImageBitmap(blob);
        try {
          const lum = averageLuminance(bitmap);
          if (lum != null) return lum;
        } finally {
          bitmap.close();
        }
      } catch {
        /* createImageBitmap 不可用或不支持该格式时，继续尝试 Blob URL */
      }
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = await loadImage(objUrl);
        return averageLuminance(img);
      } catch {
        /* ignore */
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }
  } catch {
    /* fetch 不可用（如协议未开启 CORS 读取），尝试直接绘制 */
  }

  // 2) 直接绘制 <img>：若环境未污染 canvas，也能得到结果
  try {
    const img = await loadImage(url);
    return averageLuminance(img);
  } catch {
    return null;
  }
}

/* ---------------- 复制文本 ---------------- */

export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 继续走兜底方案 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
