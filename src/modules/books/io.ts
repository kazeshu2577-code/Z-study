/* 电子书模块 · 文件读取与封面生成（bookUrl → ArrayBuffer/文本，qj:// 走 fetch 失败则回退 XHR） */

import { bookUrl } from '../../lib/api';

function xhrBuffer(url: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.onload = () => {
        const ok = (xhr.status >= 200 && xhr.status < 300) || xhr.status === 0;
        if (ok && xhr.response) resolve(xhr.response as ArrayBuffer);
        else reject(new Error(xhr.status === 404 ? '文件不存在' : `HTTP ${xhr.status}`));
      };
      xhr.onerror = () => reject(new Error('网络读取失败'));
      xhr.onabort = () => reject(new Error('读取被取消'));
      xhr.send();
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

function xhrText(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'text';
      xhr.onload = () => {
        const ok = (xhr.status >= 200 && xhr.status < 300) || xhr.status === 0;
        if (ok) resolve(typeof xhr.responseText === 'string' ? xhr.responseText : '');
        else reject(new Error(xhr.status === 404 ? '文件不存在' : `HTTP ${xhr.status}`));
      };
      xhr.onerror = () => reject(new Error('网络读取失败'));
      xhr.onabort = () => reject(new Error('读取被取消'));
      xhr.send();
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

/** 读取电子书二进制内容。qj:// 自定义协议优先 fetch，失败回退 XHR。 */
export async function readBookBytes(fileName: string): Promise<ArrayBuffer> {
  const url = bookUrl(fileName);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status === 404 ? '文件不存在' : `HTTP ${res.status}`);
    return await res.arrayBuffer();
  } catch (first) {
    try {
      return await xhrBuffer(url);
    } catch {
      throw first instanceof Error ? first : new Error('读取文件失败');
    }
  }
}

/** 读取 TXT / Markdown 文本（UTF-8）。 */
export async function readBookText(fileName: string): Promise<string> {
  const url = bookUrl(fileName);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status === 404 ? '文件不存在' : `HTTP ${res.status}`);
    return await res.text();
  } catch (first) {
    try {
      return await xhrText(url);
    } catch {
      throw first instanceof Error ? first : new Error('读取文件失败');
    }
  }
}

/** 把任意错误转成适合展示给用户的文案 */
export function friendlyBookError(e: unknown, kindLabel: string): string {
  const raw = e instanceof Error ? e.message : String(e || '');
  if (/404|不存在|not found|missing/i.test(raw)) {
    return `无法读取${kindLabel}文件：文件可能已被移动或删除（数据目录 books/ 下找不到对应文件）。`;
  }
  if (/password|密码/i.test(raw)) return '这份 PDF 受密码保护，暂不支持打开加密文档。';
  if (/invalid|corrupt|损坏|format|structure/i.test(raw)) {
    return `无法解析这份${kindLabel}：文件可能已损坏或格式不受支持。`;
  }
  return `打开${kindLabel}失败${raw ? `：${raw}` : '，请稍后重试。'}`;
}

/* ------------------------------ 封面生成 ------------------------------ */

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

/** 把 Blob（如 EPUB 封面 blob URL）缩放后转成 JPEG dataURL，便于持久化到 book.coverUrl */
export async function blobToCoverDataUrl(blob: Blob, maxWidth = 360): Promise<string | null> {
  if (!blob || blob.size === 0) return null;
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    if (!nw || !nh) return null;
    const ratio = Math.min(1, maxWidth / nw);
    const w = Math.max(1, Math.round(nw * ratio));
    const h = Math.max(1, Math.round(nh * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const data = canvas.toDataURL('image/jpeg', 0.84);
    return data.startsWith('data:image/') ? data : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 把 canvas 缩放转成 JPEG dataURL */
export function canvasToCoverDataUrl(source: HTMLCanvasElement, maxWidth = 360): string | null {
  try {
    const sw = source.width;
    const sh = source.height;
    if (!sw || !sh) return null;
    const ratio = Math.min(1, maxWidth / sw);
    const w = Math.max(1, Math.round(sw * ratio));
    const h = Math.max(1, Math.round(sh * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    const data = canvas.toDataURL('image/jpeg', 0.84);
    return data.startsWith('data:image/') ? data : null;
  } catch {
    return null;
  }
}
