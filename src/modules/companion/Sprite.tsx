import { memo, useEffect, useState } from 'react';
import type { Motion } from './model';
import './companion.css';
import MeshStage from './MeshStage';
import VideoStage from './VideoStage';
import { releasePreviousPack,preloadCorePack, resolveAssetUrl, resolvePose, useCompanionPacks } from './packLoader';

export function Still({
  index,
  packId,
  pose,
}: {
  index?: number;
  packId?: string;
  pose?: Motion | 'peek';
}) {
  const { activePack } = useCompanionPacks(packId);
  const target: Motion | 'peek' =
    pose ??
    (({ 2: 'peek', 3: 'hello', 7: 'lookup', 5: 'write', 9: 'happy' } as Record<number, Motion | 'peek'>)[
      index ?? 3
    ] ||
      'idle');
  const { clip } = resolvePose(activePack, target);
  const imgUrl = resolveAssetUrl(activePack, clip.image || activePack.preview);
  const videoUrl = !clip.image && clip.video ? resolveAssetUrl(activePack, clip.video) : '';

  return (
    <div className="whale-scene whale-still" data-still="true" data-pose={target}>
      {imgUrl ? (
        <img className="whale-still-img" src={imgUrl} alt="" draggable={false} />
      ) : videoUrl ? (
        <video className="whale-still-img" src={videoUrl} muted playsInline preload="metadata" />
      ) : null}
    </div>
  );
}

export default memo(function Sprite({
  motion,
  still,
  packId,
  dragVx = 0,
  pulse = 0,
  hovered = false,
  petting = false,
  focusProgress = null,
  focusPaused = false,
}: {
  motion: Motion;
  still: boolean;
  packId?: string;
  dragVx?: number;
  pulse?: number;
  hovered?: boolean;
  petting?: boolean;
  focusProgress?: number | null;
  focusPaused?: boolean;
}) {
  const { activePack } = useCompanionPacks(packId);
  const { clip } = resolvePose(activePack, motion);
  const [playing, setPlaying] = useState(false);
  const calm=focusProgress!==null&&(motion==='study'||motion==='write')
  const useVideo = !!clip.video && !((still||calm||petting) && clip.image);
  const videoActive = useVideo && playing;
  useEffect(() => {
    releasePreviousPack(activePack)
    if (!still) preloadCorePack(activePack);
  }, [activePack, still]);

  return (
    <div
      className="whale-scene"
      data-action={motion}
      data-still={still}
      data-engine={videoActive ? 'video' : 'mesh2d'}
      data-petting={petting}
      aria-hidden
    >
      <span className="whale-ripple" />
      {focusProgress !== null && motion !== 'drag' && (
        <svg className="whale-progress" viewBox="0 0 100 100" data-paused={focusPaused} aria-hidden>
          <g transform="translate(50 93.5) scale(1 .18) rotate(-90)">
            <circle r="33" fill="none" stroke="currentColor" strokeWidth="2.4" opacity=".29" />
            <circle r="33" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"
              pathLength="100" strokeDasharray={Math.max(.6, Math.min(1,focusProgress)*100)+' 100'} />
          </g>
        </svg>
      )}
      <MeshStage pack={activePack} motion={motion} still={still} suspended={videoActive} calm={calm}
        dragVx={dragVx} pulse={pulse} hovered={hovered} petting={petting} />
      {useVideo && <VideoStage pack={activePack} motion={motion} still={still} onPlaying={setPlaying} />}
      <div className="whale-fx">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
});
