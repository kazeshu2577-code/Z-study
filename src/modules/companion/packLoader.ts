import { useEffect, useState } from 'react';
import { api, type CompanionPackManifest, type CompanionPoseClip } from '../../lib/api';
import type { Motion } from './model';

export const BUILTIN_PACK_ID = 'whale-maid';

export const BUILTIN_MANIFEST: CompanionPackManifest = {
  schema: 'zstudy-companion-pack/v2',
  id: BUILTIN_PACK_ID,
  name: '大肥鱼',
  subtitle: 'Q 版蓝鲸女仆 · 立绘与透明动画',
  version: '3.0.0',
  kind: 'hybrid',
  anchor: 'bottom-center',
  preview: 'poses/peek.webp',
  builtin: true,
  poseCount: 20,
  poses: {
    idle: { label: '待机微笑', group: 'daily', image: 'poses/idle.webp', blink: 'poses/idle_blink.webp', loop: true },
    curious: { label: '歪头好奇', group: 'daily', image: 'poses/curious.webp', blink: 'poses/curious_blink.webp', loop: true },
    drift: { label: '放空发呆', group: 'daily', image: 'poses/drift.webp', loop: true },
    hello: { label: '挥手招呼', group: 'social', image: 'poses/hello.webp', video: 'motion/hello.webm', loop: false },
    study: { label: '认真看书', group: 'study', image: 'poses/study.webp', video: 'motion/study.webm', blink: 'poses/study_blink.webp', loop: true },
    write: { label: '低头记笔记', group: 'study', image: 'poses/write.webp', video: 'motion/write.webm', blink: 'poses/write_blink.webp', loop: true },
    think: { label: '托腮思考', group: 'study', image: 'poses/think.webp', blink: 'poses/think_blink.webp' },
    lookup: { label: '放大镜查资料', group: 'study', image: 'poses/lookup.webp', loop: true },
    idea: { label: '灵光一闪', group: 'study', image: 'poses/idea.webp' },
    happy: { label: '抱鲸开心', group: 'emotion', image: 'poses/happy.webp', video: 'motion/happy.webm', loop:false },
    celebrate: { label: '欢呼雀跃', group: 'emotion', image: 'poses/celebrate.webp', video: 'motion/celebrate.webm', loop: false },
    cheer: { label: '握拳加油', group: 'emotion', image: 'poses/cheer.webp' },
    shy: { label: '捧脸害羞', group: 'emotion', image: 'poses/shy.webp' },
    pout: { label: '委屈嘟嘴', group: 'emotion', image: 'poses/pout.webp' },
    rest: { label: '端杯喝茶', group: 'cozy', image: 'poses/rest.webp', blink: 'poses/rest_blink.webp' },
    snack: { label: '吃小点心', group: 'cozy', image: 'poses/snack.webp',video:'motion/snack.webm',loop:true, blink: 'poses/snack_blink.webp' },
    sleep: { label: '抱枕打盹', group: 'cozy', image: 'poses/sleep.webp', video: 'motion/sleep.webm', loop: true },
    drag: { label: '被拎起来', group: 'physics', image: 'poses/drag.webp', loop: true },
    landing: { label: '软萌落地', group: 'physics', image: 'poses/landing.webp' },
    peek: { label: '探头偷看', group: 'dock', image: 'poses/peek.webp' },
  },
};

// Map Z-study semantic Motion -> ordered pose fallback chain
const MOTION_MAP: Record<Motion, string[]> = {
  idle: ['idle'],
  curious: ['curious', 'idle'],
  drift: ['drift', 'idle'],
  hello: ['hello', 'happy', 'idle'],
  welcome: ['hello', 'happy', 'idle'],
  study: ['study', 'write', 'idle'],
  read: ['study', 'idle'],
  notebook: ['write', 'study', 'idle'],
  stats: ['study', 'curious', 'idle'],
  write: ['write', 'study', 'idle'],
  think: ['think', 'curious', 'idle'],
  math: ['think', 'write', 'study', 'idle'],
  lookup: ['lookup', 'curious', 'think', 'study', 'idle'],
  waiting: ['lookup', 'curious', 'think', 'idle'],
  idea: ['idea', 'happy', 'idle'],
  happy: ['happy', 'celebrate', 'hello', 'idle'],
  great: ['celebrate', 'happy', 'idea', 'idle'],
  done: ['celebrate', 'happy', 'idea', 'idle'],
  focus: ['celebrate', 'happy', 'hello', 'idle'],
  celebrate: ['celebrate', 'happy', 'idea', 'idle'],
  cheer: ['cheer', 'idea', 'happy', 'idle'],
  shy: ['shy', 'curious', 'idle'],
  pet: ['landing', 'happy', 'shy', 'idle'],
  pout: ['pout', 'shy', 'idle'],
  rest: ['rest', 'drift', 'idle'],
  snack: ['snack', 'happy', 'idle'],
  night: ['sleep', 'rest', 'drift', 'idle'],
  sleep: ['sleep', 'drift', 'idle'],
  drag: ['drag', 'pout', 'curious', 'idle'],
  landing: ['landing', 'hello', 'idle'],
};

export function resolvePose(pack: CompanionPackManifest, motion: Motion | 'peek'): {
  key: string;
  clip: CompanionPoseClip;
} {
  const candidates = motion === 'peek' ? ['peek', 'curious', 'hello', 'idle'] : MOTION_MAP[motion] || ['idle'];
  for (const key of candidates) {
    const clip = pack.poses[key];
    if (clip && (clip.video || clip.image)) return { key, clip };
  }
  const fallbackKey = Object.keys(pack.poses)[0] || 'idle';
  return { key: fallbackKey, clip: pack.poses[fallbackKey] || BUILTIN_MANIFEST.poses.idle };
}

export function resolveAssetUrl(pack: CompanionPackManifest, relPath?: string): string {
  if (!relPath) return '';
  if (/^(https?:|data:|blob:|qj:)/i.test(relPath)) return relPath;
  const clean = relPath.replace(/^\/+/, '');
  if (pack.baseUrl) return pack.baseUrl + clean;
  if(typeof window!=='undefined'&&window.qj&&pack.builtin)return 'qj://companion/'+encodeURIComponent(pack.id)+'/'+clean
  // Relative URL served directly from Vite dev / packaged dist/companion/<id>/
  return `./companion/${encodeURIComponent(pack.id)}/${clean}`;
}

// Shared in-memory bitmap cache so switching poses never flickers
const imageCache = new Map<string, HTMLImageElement>();
const pixelLimit = 12 * 512 * 512;
let cachedPixels = 0;
function remember(url: string, img: HTMLImageElement) {
  const size = img.naturalWidth * img.naturalHeight;
  if (size > pixelLimit) return;
  cachedPixels += size;
  imageCache.set(url, img);
  for (const [key, old] of imageCache) {
    if (cachedPixels <= pixelLimit && imageCache.size <= 16) break;
    imageCache.delete(key);
    cachedPixels -= old.naturalWidth * old.naturalHeight;
  }
}
const pendingLoads = new Map<string, Promise<HTMLImageElement | null>>();

export function getCachedImage(url: string): HTMLImageElement | null {
  if (!url) return null;
  const hit = imageCache.get(url);
  if (!hit || !hit.complete || !hit.naturalWidth) return null;
  imageCache.delete(url); // refresh recency
  imageCache.set(url, hit);
  return hit;
}

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  const hit = getCachedImage(url);
  if (hit) return Promise.resolve(hit);
  const existing = pendingLoads.get(url);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    if(url.startsWith('qj://'))img.crossOrigin='anonymous'
    img.decoding = 'async';
    img.onload = () => {
      remember(url, img);
      pendingLoads.delete(url);
      resolve(img);
    };
    img.onerror = () => {
      pendingLoads.delete(url);
      resolve(null);
    };
    img.src = url;
  });
  pendingLoads.set(url, p);
  return p;
}

let activeRoot=''
export function releasePreviousPack(pack:CompanionPackManifest){
 const base=resolveAssetUrl(pack,'@').slice(0,-1)
 if(activeRoot&&base!==activeRoot){
   for(const [url,img] of imageCache)if(url.startsWith(activeRoot)){
     imageCache.delete(url);cachedPixels-=img.naturalWidth*img.naturalHeight
   }
 }
 activeRoot=base
}
export function preloadCorePack(pack: CompanionPackManifest) {
  const priority = ['idle', 'study', 'hello', 'curious'];
  for (const key of priority) {
    const clip = pack.poses[key];
    if (!clip) continue;
    if (clip.image) void loadImage(resolveAssetUrl(pack, clip.image));
    if (clip.blink) void loadImage(resolveAssetUrl(pack, clip.blink));
  }
}

// Shared pack registry across Companion + CompanionSection
type Listener = () => void;
let cachedPacks: CompanionPackManifest[] = [BUILTIN_MANIFEST];
let packsLoaded = false;
const listeners = new Set<Listener>();

function emit() {
  for (const fn of listeners) fn();
}

export async function refreshCompanionPacks(): Promise<CompanionPackManifest[]> {
  try {
    const list = await api().companionPacks?.();
    if (Array.isArray(list) && list.length > 0) {
      const hasBuiltin = list.some((x) => x.id === BUILTIN_PACK_ID);
      cachedPacks = hasBuiltin ? list : [BUILTIN_MANIFEST, ...list];
      packsLoaded = true;
      emit();
      return cachedPacks;
    }
  } catch {
    // Fallback to static built-in manifest (e.g. non-Electron preview)
  }
  packsLoaded = true;
  return cachedPacks;
}

export function useCompanionPacks(activePackId?: string) {
  const [packs, setPacks] = useState<CompanionPackManifest[]>(cachedPacks);
  useEffect(() => {
    const update = () => setPacks([...cachedPacks]);
    listeners.add(update);
    if (!packsLoaded) void refreshCompanionPacks();
    return () => {
      listeners.delete(update);
    };
  }, []);
  const targetId = activePackId || BUILTIN_PACK_ID;
  const activePack = packs.find((p) => p.id === targetId) || packs[0] || BUILTIN_MANIFEST;

  return { packs, activePack, refresh: refreshCompanionPacks };
}
