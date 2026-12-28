import { useEffect, useRef } from 'react';
import type { CompanionPackManifest } from '../../lib/api';
import type { Motion } from './model';
import { BUILTIN_MANIFEST, getCachedImage, loadImage, resolveAssetUrl, resolvePose } from './packLoader';

interface MeshStageProps {
  pack: CompanionPackManifest;
  motion: Motion;
  still: boolean;
  dragVx?: number;
  pulse?: number;
  hovered?: boolean;
  petting?: boolean;
  suspended?: boolean;
  calm?:boolean;
}

interface MotionProfile {
  breathAmp: number;
  breathSpeed: number;
  swayAmp: number;
  swaySpeed: number;
  ahogeAmp: number;
  hopAmp: number;
  hopSpeed: number;
  lookWeight: number;
  allowBlink: boolean;
  shadowScale: number;
}

function getProfile(motion: Motion): MotionProfile {
  switch (motion) {
    case 'celebrate':
    case 'great':
    case 'done':
    case 'focus':
      return { breathAmp: 0.024, breathSpeed: 3.2, swayAmp: 3.4, swaySpeed: 3.4, ahogeAmp: 4.5, hopAmp: 7.5, hopSpeed: 5.4, lookWeight: 0.55, allowBlink: false, shadowScale: 0.88 };
    case 'pet':
      return { breathAmp: 0.026, breathSpeed: 3.0, swayAmp: 3.8, swaySpeed: 4.2, ahogeAmp: 5.4, hopAmp: 2.2, hopSpeed: 3.6, lookWeight: 1.15, allowBlink: false, shadowScale: 1.04 };
    case 'happy':
    case 'cheer':
    case 'hello':
    case 'welcome':
      return { breathAmp: 0.022, breathSpeed: 2.8, swayAmp: 2.8, swaySpeed: 2.6, ahogeAmp: 3.8, hopAmp: 4.0, hopSpeed: 4.2, lookWeight: 0.85, allowBlink: false, shadowScale: 0.94 };
    case 'idea':
      return { breathAmp: 0.02, breathSpeed: 2.6, swayAmp: 2.0, swaySpeed: 2.2, ahogeAmp: 5.2, hopAmp: 4.5, hopSpeed: 3.8, lookWeight: 0.9, allowBlink: false, shadowScale: 0.95 };
    case 'drag':
      return { breathAmp: 0.015, breathSpeed: 2.2, swayAmp: 4.8, swaySpeed: 3.8, ahogeAmp: 3.5, hopAmp: 0, hopSpeed: 0, lookWeight: 0.3, allowBlink: false, shadowScale: 0.45 };
    case 'landing':
      return { breathAmp: 0.016, breathSpeed: 2.4, swayAmp: 1.5, swaySpeed: 2.0, ahogeAmp: 2.8, hopAmp: 0, hopSpeed: 0, lookWeight: 0.6, allowBlink: false, shadowScale: 1.08 };
    case 'sleep':
    case 'night':
      return { breathAmp: 0.028, breathSpeed: 1.15, swayAmp: 1.1, swaySpeed: 0.9, ahogeAmp: 1.0, hopAmp: 0, hopSpeed: 0, lookWeight: 0.08, allowBlink: false, shadowScale: 1.04 };
    case 'study':
    case 'read':
    case 'write':
    case 'notebook':
    case 'stats':
      return { breathAmp: 0.015, breathSpeed: 1.65, swayAmp: 1.2, swaySpeed: 1.35, ahogeAmp: 1.8, hopAmp: 0, hopSpeed: 0, lookWeight: 0.38, allowBlink: true, shadowScale: 1.0 };
    case 'shy':
    case 'pout':
      return { breathAmp: 0.02, breathSpeed: 2.3, swayAmp: 2.2, swaySpeed: 2.2, ahogeAmp: 2.4, hopAmp: 0, hopSpeed: 0, lookWeight: 0.65, allowBlink: false, shadowScale: 0.98 };
    case 'drift':
      return { breathAmp: 0.018, breathSpeed: 1.4, swayAmp: 1.9, swaySpeed: 1.1, ahogeAmp: 1.5, hopAmp: 0, hopSpeed: 0, lookWeight: 0.35, allowBlink: true, shadowScale: 1.0 };
    default:
      return { breathAmp: 0.018, breathSpeed: 1.85, swayAmp: 2.1, swaySpeed: 1.65, ahogeAmp: 2.6, hopAmp: 0, hopSpeed: 0, lookWeight: 1.0, allowBlink: true, shadowScale: 1.0 };
  }
}

const SLICES = 28;

function drawDeformedSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  opts: {
    alpha: number;
    breath: number;
    swayX: number;
    ahogeX: number;
    lookX: number;
    lookY: number;
    pendulumX: number;
    squash: number;
    hopY: number;
    renderScale: number;
    renderOffset: [number, number];
  },
) {
  const { alpha, breath, swayX, ahogeX, lookX, lookY, pendulumX, squash, hopY, renderScale, renderOffset } = opts;
  if (alpha <= 0.005 || !img.naturalWidth || !img.naturalHeight) return;

  const aspect = img.naturalWidth / img.naturalHeight;
  let drawH = h * 0.95 * renderScale;
  let drawW = drawH * aspect;
  if (drawW > w * 0.96 * renderScale) {
    drawW = w * 0.96 * renderScale;
    drawH = drawW / aspect;
  }

  // Bottom-center anchor with subtle bottom padding for ground contact shadow & focus ring
  const anchorX = w * 0.5 + renderOffset[0] * w;
  const anchorY = h * 0.96 + renderOffset[1] * h - hopY;

  // Plush squash-and-stretch factor around feet
  const scaleY = 1 + squash;
  const scaleX = 1 - squash * 0.62;

  if (!breath && !swayX && !ahogeX && !lookX && !lookY && !pendulumX && !squash) {
    ctx.drawImage(img,anchorX-drawW/2,anchorY-drawH,drawW,drawH);
    return;
  }
  const srcSliceH = img.naturalHeight / SLICES;
  const dstSliceBaseH = (drawH * scaleY) / SLICES;

  ctx.save();
  ctx.globalAlpha = alpha;

  for (let i = 0; i < SLICES; i++) {
    const u = (i + 0.5) / SLICES;
    const grounded = 1 - u;
    const headFactor = Math.pow(grounded, 1.45);
    const topFactor = u < 0.16 ? Math.pow(1 - u / 0.16, 1.6) : 0;
    const chestBell = Math.sin(Math.PI * Math.max(0, Math.min(1, (u - 0.34) / 0.62)));

    const xShift =
      swayX * headFactor +
      lookX * Math.pow(grounded, 1.25) +
      ahogeX * topFactor +
      pendulumX * (u - 0.25);

    const yShift = -breath * grounded * drawH * 0.6 + lookY * headFactor * 0.5;
    const sliceScaleX = scaleX * (1 + breath * 0.95 * chestBell);
    const sliceW = drawW * sliceScaleX;

    const sx = 0;
    const sy = i * srcSliceH;
    const sh = Math.min(img.naturalHeight - sy, srcSliceH + 0.8);

    const dx = anchorX - sliceW * 0.5 + xShift;
    const dy = anchorY - drawH * scaleY + i * dstSliceBaseH + yShift;
    const dh = dstSliceBaseH + 0.75;

    ctx.drawImage(img, sx, sy, img.naturalWidth, sh, dx, dy, sliceW, dh);
  }

  ctx.restore();
}

export default function MeshStage({
  pack,
  motion,
  still,
  dragVx = 0,
  pulse = 0,
  hovered = false,
  petting = false,
  suspended = false,
  calm=false,
}: MeshStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const stateRef = useRef({
    motion,
    still,
    dragVx,
    hovered,
    petting,

    currentImg: null as HTMLImageElement | null,
    blinkImg: null as HTMLImageElement | null,
    prevImg: null as HTMLImageElement | null,
    fadeT: 1,
    renderScale: 1,
    renderOffset: [0, 0] as [number, number],
    prevScale: 1,
    prevOffset: [0, 0] as [number, number],
    squash: 0,
    squashV: 0,
    lookX: 0,
    lookY: 0,
    gazeX:0,gazeY:0,lastInput:performance.now(),
    targetLookX: 0,
    targetLookY: 0,
    pendulum: 0,
    pendulumV: 0,
    nextBlinkAt: performance.now() + 2600 + Math.random() * 2400,
    blinkEndAt: 0,
    doubleBlinkPending: false,
    phase: Math.random() * Math.PI * 2,
  });

  stateRef.current.still = still;
  stateRef.current.dragVx = dragVx;
  stateRef.current.hovered = hovered;
  stateRef.current.petting = petting;
  const repaint = useRef<() => void>(() => {});

  useEffect(() => {
    const s = stateRef.current;
    if (motion === 'landing') {
      s.squash = -0.13;
      s.squashV = 0.25;
    } else if (motion === 'pet') {
      // Cozy plush head-pat squish & happy bounce
      s.squash = -0.1;
      s.squashV = 0.22;
    } else if (motion === 'celebrate' || motion === 'happy' || motion === 'idea' || motion === 'hello') {
      s.squash = 0.085;
      s.squashV = -0.3;
    } else if (pulse > 0) {
      s.squash = -0.09;
      s.squashV = 0.28;
    }
  }, [pulse, motion]);

  // Subtle delighted squish when user starts stroking her head
  useEffect(() => {
    if (petting) {
      const s = stateRef.current;
      s.squash = -0.075;
      s.squashV = 0.16;
    }
  }, [petting]);

  useEffect(() => {
    let alive = true;
    const s = stateRef.current;
    s.motion = motion;
    const { clip } = resolvePose(pack, motion);
    const poster = clip.image || pack.poses.idle?.image || pack.preview;
    const mainUrl = resolveAssetUrl(pack, poster && !/\.(?:webm|mp4)$/i.test(poster) ? poster : undefined);
    const fallback = resolveAssetUrl(BUILTIN_MANIFEST, resolvePose(BUILTIN_MANIFEST, motion).clip.image);
    const blinkUrl = clip.blink ? resolveAssetUrl(pack, clip.blink) : '';
    const nextScale = clip.renderScale ?? 1;
    const nextOffset: [number, number] = clip.renderOffset ?? [0, 0];

    const applyMain = (img: HTMLImageElement | null) => {
      if (!alive || !img) return;
      if (s.currentImg && s.currentImg !== img) {
        s.prevImg = s.currentImg;
        s.prevScale = s.renderScale;
        s.prevOffset = s.renderOffset;
        s.fadeT = 0;
        if (Math.abs(s.squash) < 0.03) {
          s.squash = -0.045;
          s.squashV = 0.18;
        }
      }
      s.currentImg = img;
      s.renderScale = nextScale;
      s.renderOffset = nextOffset;
      repaint.current();
    };

    const cachedMain = getCachedImage(mainUrl);
    if (cachedMain) applyMain(cachedMain);
    else void loadImage(mainUrl)
      .then(img=>img || (alive && fallback !== mainUrl ? loadImage(fallback) : null))
      .then(applyMain);

    if (blinkUrl) {
      const cachedBlink = getCachedImage(blinkUrl);
      if (cachedBlink) s.blinkImg = cachedBlink;
      else {
        s.blinkImg = null;
        void loadImage(blinkUrl).then((bImg) => {
          if (alive && s.motion === motion) s.blinkImg = bImg;
        });
      }
    } else {
      s.blinkImg = null;
    }

    return () => {
      alive = false;
    };
  }, [pack, motion]);

  useEffect(() => {
    if (still || suspended) return;
    const onMove = (e: PointerEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.36;
      const dx = (e.clientX - cx) / Math.max(260, rect.width * 2.2);
      const dy = (e.clientY - cy) / Math.max(260, rect.height * 2.2);
      const s = stateRef.current;
      s.lastInput=performance.now();
      s.targetLookX = Math.max(-1, Math.min(1, dx));
      s.targetLookY = Math.max(-1, Math.min(1, dy));
    };
    const onLeave = () => {
      stateRef.current.targetLookX = 0;
      stateRef.current.targetLookY = 0;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, [still, suspended]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || suspended) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0,timer=0;
    let lastTs = 0;
    let cssW=canvas.clientWidth,cssH=canvas.clientHeight;
    const queue = () => {
      if(timer){clearTimeout(timer);timer=0}
      if (!raf && !document.hidden) raf=requestAnimationFrame(renderFrame);
    };
    const renderFrame = (now: number) => {
      raf=0;
      if (document.hidden || !cssW || !cssH) return;
      const s = stateRef.current;
      const interactive=s.motion==='drag'||s.petting||s.hovered||s.fadeT<1||Math.abs(s.squash)>.01;
      const slow=calm||now-s.lastInput>24000
      const interval=interactive?16:slow?70:34
      if(!s.still&&lastTs&&now-lastTs<interval-1.5){
        timer=window.setTimeout(queue,Math.max(0,interval-(now-lastTs)-14))
        return
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pxW = Math.round(cssW * dpr);
      const pxH = Math.round(cssH * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const prof = getProfile(s.motion);
      const t = now / 1000 + s.phase;

      if(s.still){ s.fadeT=1; s.prevImg=null; }
      if (s.fadeT < 1) {
        s.fadeT = Math.min(1, s.fadeT + dt / 0.14);
        if (s.fadeT >= 1) s.prevImg = null;
      }

      if (s.still) {
        s.squash = 0;
        s.squashV = 0;
        s.gazeX=s.gazeY=0;
        s.lookX = 0;
        s.lookY = 0;
        s.pendulum = 0;
        s.pendulumV = 0;
      } else {
        const kSquash = 155;
        const cSquash = 14;
        const aSquash = -kSquash * s.squash - cSquash * s.squashV;
        s.squashV += aSquash * dt;
        s.squash += s.squashV * dt;

        const hoverBoost = s.hovered ? 1.25 : 1.0;
        const followRate = 1 - Math.exp(-6.1 * dt);
        const gazeRate=1-Math.exp(-18*dt)
        s.gazeX+=(s.targetLookX*prof.lookWeight*hoverBoost-s.gazeX)*gazeRate
        s.gazeY+=(s.targetLookY*prof.lookWeight*hoverBoost-s.gazeY)*gazeRate
        s.lookX += (s.targetLookX * prof.lookWeight * hoverBoost - s.lookX) * followRate;
        s.lookY += (s.targetLookY * prof.lookWeight * hoverBoost - s.lookY) * followRate;

        const targetPendulum = s.motion === 'drag' ? Math.max(-22, Math.min(22, -s.dragVx * 1.15)) : 0;
        const aPend = 110 * (targetPendulum - s.pendulum) - 12 * s.pendulumV;
        s.pendulumV += aPend * dt;
        s.pendulum += s.pendulumV * dt;
      }

      let isBlinking = false;
      if (!s.still && prof.allowBlink && s.blinkImg) {
        if (now < s.blinkEndAt) {
          isBlinking = true;
        } else if (now >= s.nextBlinkAt) {
          s.blinkEndAt = now + 128;
          isBlinking = true;
          if (s.doubleBlinkPending) {
            s.doubleBlinkPending = false;
            s.nextBlinkAt = now + 3100 + Math.random() * 2900;
          } else if (Math.random() < 0.22) {
            s.doubleBlinkPending = true;
            s.nextBlinkAt = now + 260;
          } else {
            s.nextBlinkAt = now + 2800 + Math.random() * 3200;
          }
        }
      }

      const scaleRef = cssH / 200;
      const hoverAhoge = s.hovered && !s.still ? 1.35 : 1.0;
      const breath = s.still ? 0 : Math.sin(t * prof.breathSpeed) * prof.breathAmp;
      const swayX = s.still ? 0 : Math.sin(t * prof.swaySpeed) * prof.swayAmp * scaleRef;
      const ahogeX =
        s.still ? 0 : Math.sin(t * (prof.swaySpeed * 2.15 + 0.9)) * prof.ahogeAmp * hoverAhoge * scaleRef;
      const hopY = s.still || prof.hopAmp === 0 ? 0 : Math.abs(Math.sin(t * prof.hopSpeed)) * prof.hopAmp * scaleRef;
      const dragLift = s.motion === 'drag' && !s.still ? 7 * scaleRef + Math.sin(t * 4.5) * 2.5 * scaleRef : 0;
      // Cozy gentle downward nuzzle when actively petting her head
      const petNuzzleY = s.petting && !s.still ? -2.2 * scaleRef : 0;
      const lookPxX = (s.gazeX*1.3+s.lookX*5.2)*scaleRef;
      const lookPxY = (s.gazeY*.9+s.lookY*2.9)*scaleRef + petNuzzleY;

      // Soft adaptive contact shadow directly below shoes
      const shadowAlpha = (s.motion === 'drag' ? 0.1 : 0.22) * Math.max(0.45, 1 - hopY / (28 * scaleRef + 1));
      const shadowRx = cssW * 0.25 * prof.shadowScale * (1 - hopY / (60 * scaleRef + 1));
      const shadowRy = Math.max(3, cssH * 0.036 * prof.shadowScale);
      if (s.currentImg) {
        const grad = ctx.createRadialGradient(
          cssW * 0.5,
          cssH * 0.94,
          shadowRx * 0.1,
          cssW * 0.5,
          cssH * 0.94,
          Math.max(1, shadowRx),
        );
        grad.addColorStop(0, `rgba(22, 40, 82, ${shadowAlpha.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(22, 40, 82, 0)');
        ctx.save();
        ctx.translate(cssW * 0.5, cssH * 0.94);
        ctx.scale(1, shadowRy / Math.max(1, shadowRx));
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1, shadowRx), 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      }

      const activeImg = isBlinking && s.blinkImg ? s.blinkImg : s.currentImg;

      if (s.prevImg && s.fadeT < 1) {
        const ease = s.fadeT * s.fadeT * (3 - 2 * s.fadeT);
        drawDeformedSprite(ctx, s.prevImg, cssW, cssH, {
          alpha: 1 - ease,
          breath,
          swayX,
          ahogeX,
          lookX: lookPxX,
          lookY: lookPxY,
          pendulumX: s.pendulum * scaleRef,
          squash: s.squash,
          hopY: hopY + dragLift,
          renderScale: s.prevScale,
          renderOffset: s.prevOffset,
        });
        if (activeImg) {
          drawDeformedSprite(ctx, activeImg, cssW, cssH, {
            alpha: ease,
            breath,
            swayX,
            ahogeX,
            lookX: lookPxX,
            lookY: lookPxY,
            pendulumX: s.pendulum * scaleRef,
            squash: s.squash,
            hopY: hopY + dragLift,
            renderScale: s.renderScale,
            renderOffset: s.renderOffset,
          });
        }
      } else if (activeImg) {
        drawDeformedSprite(ctx, activeImg, cssW, cssH, {
          alpha: 1,
          breath,
          swayX,
          ahogeX,
          lookX: lookPxX,
          lookY: lookPxY,
          pendulumX: s.pendulum * scaleRef,
          squash: s.squash,
          hopY: hopY + dragLift,
          renderScale: s.renderScale,
          renderOffset: s.renderOffset,
        });
      }

      if(!s.still){
        if(interactive)queue()
        else timer=window.setTimeout(queue,Math.max(0,interval-16))
      }
    };

    const resize = new ResizeObserver(([entry])=>{
      cssW = Math.round(entry.contentRect.width);
      cssH = Math.round(entry.contentRect.height);
      queue();
    });
    resize.observe(canvas);
    const visibility=()=>{
      if(document.hidden) {clearTimeout(timer);cancelAnimationFrame(raf);raf=0;}
      else queue();
    };
    repaint.current=queue;
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('resize',queue);
    queue();
    return () => {
      repaint.current=()=>{};
      resize.disconnect();
      window.removeEventListener('resize',queue);
      document.removeEventListener('visibilitychange',visibility);
      clearTimeout(timer);cancelAnimationFrame(raf);
    };
  }, [still,suspended,calm]);

  return <canvas ref={canvasRef} className="whale-mesh-canvas" aria-hidden="true" />;
}
