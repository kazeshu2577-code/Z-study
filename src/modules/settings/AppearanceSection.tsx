/* 设置 · 外观：主题、强调色、背景与遮罩（含实时预览 / 自动对比度亮度采样） */

import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Check, Image as ImageIcon, ImageOff, Info, Loader2, Maximize2, Monitor, Moon, Palette,
  FolderOpen, RefreshCw, SlidersHorizontal, Sparkles, Sun, Trash2, Video, VolumeX, Wand2,
} from 'lucide-react';
import { useApp } from '../../state/store';
import { api, assetUrl, assetUrlById, type WallpaperEntry } from '../../lib/api';
import { ACCENTS } from '../../lib/logic';
import type { BackgroundSettings, BgKind, Settings } from '../../types';
import { Modal, classNames, Segmented } from '../../components/ui';
import SceneBackground from '../../components/SceneBackground';
import { RangeRow, SettingRow, SettingsSection, ToggleRow } from './controls';
import {
  autoScrimForLuminance, clamp, computeImageLuminance, cssVars, effectiveScrim, errText,
  formatBytes, isAutoScrim, luminanceLabel,
} from './helpers';

const THEMES: Array<{ value: Settings['theme']; label: string; desc: string; icon: ReactNode }> = [
  { value: 'light', label: '浅色', desc: '纸感明亮', icon: <Sun size={13} /> },
  { value: 'dark', label: '深色', desc: '夜读护眼', icon: <Moon size={13} /> },
  { value: 'auto', label: '跟随系统', desc: '随系统切换', icon: <Monitor size={13} /> },
];

const BG_TYPES: Array<{ value: BgKind; label: string; icon: ReactNode }> = [
  { value: 'none', label: '无', icon: <ImageOff size={13} /> },
  { value: 'image', label: '图片', icon: <ImageIcon size={13} /> },
  { value: 'video', label: '视频', icon: <Video size={13} /> },
];

const POSITIONS: Array<{ value: NonNullable<BackgroundSettings['position']>; label: string }> = [
  { value: 'center', label: '居中' },
  { value: 'top', label: '顶部' },
  { value: 'bottom', label: '底部' },
];

/** 主题卡片里的迷你界面缩略图 */
function ThemeThumb({ mode }: { mode: 'light' | 'dark' }) {
  return (
    <div className={classNames('qj-th-half', mode)}>
      <div className="qj-th-side">
        <span className="qj-th-mark">Z</span>
        <span className="qj-th-nav" />
        <span className="qj-th-nav" />
        <span className="qj-th-nav" />
      </div>
      <div className="qj-th-body">
        <span className="qj-th-line qj-w70" />
        <span className="qj-th-line qj-w90" />
        <span className="qj-th-pill" />
      </div>
    </div>
  );
}

/** 背景预览里的迷你应用界面（用于判断文字可读性） */
function PreviewMock() {
  return (
    <div className="qj-bg-mock" aria-hidden>
      <div className="qj-mock-side">
        <div className="qj-mock-brand">Z</div>
        <div className="qj-mock-nav active" />
        <div className="qj-mock-nav" />
        <div className="qj-mock-nav" />
        <div className="qj-mock-nav qj-mock-nav-short" />
      </div>
      <div className="qj-mock-main">
        <div className="qj-mock-top">
          <span className="qj-mock-title">把今天，学成喜欢的样子。</span>
          <span className="qj-mock-crumb" />
        </div>
        <div className="qj-mock-cards">
          <div className="qj-mock-card big">
            <span className="qj-mock-line qj-w60" />
            <span className="qj-mock-line qj-w90" />
            <span className="qj-mock-line qj-w75" />
            <span className="qj-mock-line qj-w50" />
          </div>
          <div className="qj-mock-card">
            <span className="qj-mock-line qj-w50" />
            <span className="qj-mock-line qj-w80" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AppearanceSection() {
  const settings = useApp((s) => s.data.settings);
  const assets = useApp((s) => s.data.assets);
  const updateData = useApp((s) => s.updateData);
  const toast = useApp((s) => s.toast);

  const bg = settings.background;
  const [picking, setPicking] = useState<'image' | 'video' | null>(null);
  const [lumBusy, setLumBusy] = useState(false);
  const [lumError, setLumError] = useState(false);
  const [wpScan, setWpScan] = useState<{ folder: string; folders?: string[]; entries: WallpaperEntry[] } | null>(null);
  const [wpScanning, setWpScanning] = useState(false);
  const [wpBusy, setWpBusy] = useState<string | null>(null);

  const asset = bg.assetId ? assets[bg.assetId] : undefined;
  const url = bg.kind === 'none' ? '' : assetUrlById(assets, bg.assetId);
  const showMedia = !!url;
  const isScene = bg.kind === 'video' && !!bg.sceneRealtime;
  const missingAsset = bg.kind !== 'none' && !!bg.assetId && !url;
  // 没有背景时自动对比度不参与实际渲染（App 的 bg-layer 此时隐藏），滑块保持可手动预调
  const autoOn = bg.kind !== 'none' && isAutoScrim(bg);
  const scrim = effectiveScrim(bg);
  const blurPx = clamp(bg.blur, 0, 30);
  const brightness = clamp(bg.brightness, 0.3, 1.2);
  const pos = bg.position === 'top' ? 'center top' : bg.position === 'bottom' ? 'center bottom' : 'center';
  const autoScrim = typeof bg.luminance === 'number' ? autoScrimForLuminance(bg.luminance) : null;
  const activeAccent = ACCENTS.find((a) => a.key === settings.accent) || ACCENTS[0];

  const setTheme = (theme: Settings['theme']) => {
    updateData((d) => {
      d.settings.theme = theme;
    });
  };
  const setAccent = (accent: string) => {
    updateData((d) => {
      d.settings.accent = accent;
    });
  };
  const patchBg = (patch: Partial<BackgroundSettings>) => {
    updateData((d) => {
      Object.assign(d.settings.background, patch);
    });
  };

  /** 用 canvas 采样图片平均亮度并写入 background.luminance */
  const runLuminance = async (assetId: string, fileName: string, announce: boolean): Promise<boolean> => {
    setLumBusy(true);
    try {
      const lum = await computeImageLuminance(assetUrl(fileName));
      if (lum == null) {
        setLumError(true);
        if (announce) {
          toast('未能读取图片亮度，已沿用当前估算值；可关闭自动对比度后手动调节遮罩', 'warning');
        }
        return false;
      }
      updateData((d) => {
        // 异步完成时确认当前背景仍是这张图，避免竞态写错
        if (d.settings.background.assetId === assetId) d.settings.background.luminance = lum;
      });
      setLumError(false);
      if (announce) {
        toast(`已重新计算图片平均亮度：${lum.toFixed(2)}（${luminanceLabel(lum)}）`, 'success');
      }
      return true;
    } catch {
      setLumError(true);
      if (announce) toast('未能读取图片亮度，请确认图片文件完整后重试', 'error');
      return false;
    } finally {
      setLumBusy(false);
    }
  };

  /** 选择素材：写入 assets + background.kind/assetId；图片会自动计算亮度 */
  const chooseAsset = async (kind: 'image' | 'video') => {
    if (picking || lumBusy) return;
    setPicking(kind);
    try {
      const meta = await api().pickAsset(kind);
      if (!meta) return;
      updateData((d) => {
        d.assets[meta.id] = meta;
        d.settings.background.kind = kind;
        d.settings.background.assetId = meta.id;
        d.settings.background.sceneRealtime = false;
        d.settings.background.sceneProject = undefined;
        // 新素材的亮度尚未采样：先回到默认估算，避免沿用上一张图片的亮度；图片采样完成后会立刻覆盖
        d.settings.background.luminance = 0.5;
      });
      setLumError(false);
      toast(kind === 'video' ? '已设置背景视频' : '已设置背景图片', 'success');
      if (kind === 'image') {
        const ok = await runLuminance(meta.id, meta.fileName, false);
        if (!ok && useApp.getState().data.settings.background.autoContrast) {
          toast('未能读取图片亮度，自动对比度将沿用默认估算值（0.50）', 'warning');
        }
      }
    } catch (e) {
      toast(`选择素材失败：${errText(e)}`, 'error');
    } finally {
      setPicking(null);
    }
  };

  /** 切换背景类型：重置 assetId（避免沿用上一类型素材），并打开素材选择 */
  const changeKind = (next: BgKind) => {
    if (picking || lumBusy) return;
    if (next === bg.kind) return;
    setLumError(false);
    if (next === 'none') {
      updateData((d) => {
        d.settings.background.kind = 'none';
        d.settings.background.assetId = null;
        d.settings.background.sceneRealtime = false;
      });
      return;
    }
    updateData((d) => {
      d.settings.background.kind = next;
      d.settings.background.assetId = null;
      d.settings.background.sceneRealtime = false;
      d.settings.background.sceneProject = undefined;
      if (next === 'video') d.settings.background.luminance = 0.5;
    });
    void chooseAsset(next);
  };

  const clearBackground = () => {
    updateData((d) => {
      d.settings.background.kind = 'none';
      d.settings.background.assetId = null;
      d.settings.background.sceneRealtime = false;
    });
    setLumError(false);
    toast('已清除背景，恢复默认纸感背景', 'info');
  };

  /** 扫描壁纸文件夹（Wallpaper Engine 壁纸目录 / 普通图片视频文件夹），列出候选缩略图 */
  const openWallpaperScan = async (defaultMode = false) => {
    if (wpScanning || picking) return;
    setWpScanning(true);
    try {
      const res = await api().scanWallpaperFolder(defaultMode ? '__default__' : undefined);
      if (!res || res.canceled) return;
      if (res.error) {
        toast(`扫描失败：${res.error}`, 'error');
        return;
      }
      const entries = res.entries || [];
      const folders = res.folders?.length ? res.folders : res.folder ? [res.folder] : [];
      setWpScan({ folder: res.folder || '', folders, entries });
      if (!entries.length) toast('已检查壁纸目录，但没有找到可用的图片 / 视频 / 场景壁纸', 'info');
    } catch (e) {
      toast(`扫描壁纸文件夹失败：${errText(e)}`, 'error');
    } finally {
      setWpScanning(false);
    }
  };

  /** 选一张扫描到的壁纸：复制到素材库并立刻设为背景 */
  const applyWallpaper = async (entry: WallpaperEntry) => {
    if (picking || lumBusy || wpBusy) return;
    setWpBusy(entry.path);
    try {
      const meta = await api().importAssetPath(entry.path, entry.name);
      const isScene = entry.kind === 'scene';
      updateData((d) => {
        d.assets[meta.id] = meta;
        d.settings.background.kind = isScene ? 'video' : entry.kind === 'video' ? 'video' : 'image';
        d.settings.background.assetId = meta.id;
        d.settings.background.luminance = 0.5;
        d.settings.background.sceneRealtime = isScene;
        d.settings.background.sceneProject = isScene ? entry.project : undefined;
      });
      setLumError(false);
      setWpScan(null);
      if(isScene||entry.kind==='video')void api().graphics4().then(r=>{if(r.active==='轻量')toast('动态背景需重启并启用自动或硬件加速模式','info')})
      if (isScene) {
        toast('已设为实时场景壁纸（WebGL 动态渲染）', 'success');
      } else if (entry.lowRes) {
        toast(`已设为背景，但这张图只有 ${entry.width}×${entry.height}，放大后可能发糊；建议换高清视频或图片`, 'warning');
      } else {
        toast(`已设为背景${entry.kind === 'video' ? '视频' : '图片'}：${entry.name}`, 'success');
      }
      if (entry.kind === 'image') void runLuminance(meta.id, meta.fileName, false);
    } catch (e) {
      toast(`导入壁纸失败：${errText(e)}`, 'error');
    } finally {
      setWpBusy(null);
    }
  };

  const onAutoContrast = (on: boolean) => {
    updateData((d) => {
      d.settings.background.autoContrast = on;
    });
    // 开启时顺手校准一次亮度（若读取失败，沿用当前值并显示提示）
    if (on && bg.kind === 'image' && asset) void runLuminance(asset.id, asset.fileName, false);
  };

  const recompute = () => {
    if (lumBusy) return;
    if (bg.kind !== 'image' || !asset) {
      toast('请先选择一张背景图片', 'info');
      return;
    }
    void runLuminance(asset.id, asset.fileName, true);
  };

  const emptyTitle = missingAsset
    ? '素材文件缺失'
    : bg.kind === 'video'
      ? '还没有选择背景视频'
      : '还没有选择背景图片';
  const emptyDesc = missingAsset
    ? '在数据目录里找不到这个素材，可能已被移动或删除；重新选择即可恢复。'
    : '从本机挑选一张图片或一段视频，会复制到数据目录，并随备份一起导出。';

  const tagText = showMedia
    ? '实时预览'
    : bg.kind === 'none'
      ? '默认纸感背景'
      : missingAsset
        ? '素材缺失'
        : '尚未选择素材';

  return (
    <>
    <SettingsSection
      id="appearance"
      icon={<Palette size={17} />}
      title="外观"
      desc="主题、强调色与背景遮罩，改完立即生效"
    >
      {/* 主题与强调色 */}
      <div className="card pad qj-card">
        <div className="qj-subhead">
          <Sun size={14} /> 主题
          <span className="qj-sub-note">· 浅色 / 深色 / 跟随系统</span>
        </div>
        <div className="qj-theme-grid" role="group" aria-label="主题">
          {THEMES.map((t) => {
            const active = settings.theme === t.value;
            return (
              <button
                key={t.value}
                type="button"
                className={classNames('qj-theme-card', active && 'active')}
                onClick={() => setTheme(t.value)}
                aria-pressed={active}
              >
                <div className="qj-theme-thumb">
                  {t.value === 'auto' ? (
                    <>
                      <ThemeThumb mode="light" />
                      <ThemeThumb mode="dark" />
                    </>
                  ) : (
                    <ThemeThumb mode={t.value} />
                  )}
                  {active && (
                    <span className="qj-theme-check" aria-hidden>
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <div className="qj-theme-label">
                  <span className="qj-theme-name">
                    {t.icon}
                    {t.label}
                  </span>
                  <span className="qj-theme-desc">{t.desc}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="qj-subhead qj-subhead-gap">
          <Palette size={14} /> 强调色
          <span className="qj-sub-note">· 当前：{activeAccent.name}</span>
        </div>
        <div className="qj-accent-grid" role="group" aria-label="强调色">
          {ACCENTS.map((a) => {
            const active = settings.accent === a.key;
            return (
              <button
                key={a.key}
                type="button"
                className={classNames('qj-accent', active && 'active')}
                style={cssVars({ '--qj-swatch': a.color })}
                onClick={() => setAccent(a.key)}
                aria-pressed={active}
                title={`${a.name} · ${a.color}`}
              >
                <span className="qj-accent-dot" style={{ background: a.color }}>
                  {active && <Check size={13} strokeWidth={3} color="#fff" />}
                </span>
                <span className="qj-accent-name">{a.name}</span>
              </button>
            );
          })}
        </div>
        <div className="qj-accent-note">强调色会同步影响按钮、选中态、聚焦光晕与首页渐变；切换后立即生效。</div>
      </div>

      {/* 背景与遮罩 */}
      <div className="card pad qj-card">
        <div className="qj-card-head">
          <div>
            <div className="qj-card-title">
              <ImageIcon size={15} /> 背景与遮罩
            </div>
            <div className="qj-card-desc">
              给书桌换一张底图。背景显示在所有页面下方；修改后立即生效，返回首页即可看到完整效果。
            </div>
          </div>
          <span className="badge accent">
            {bg.kind === 'none'
              ? '默认背景'
              : bg.kind === 'image'
                ? bg.assetId
                  ? '图片背景'
                  : '待选择图片'
                : isScene
                  ? '实时场景背景'
                  : bg.assetId
                    ? '视频背景'
                    : '待选择视频'}
          </span>
        </div>

        <div className="qj-bg-top">
          {/* 实时预览 */}
          <div
            className={classNames(
              'qj-bg-preview',
              !showMedia && 'is-default',
              !showMedia && bg.kind !== 'none' && 'is-empty',
            )}
          >
            {showMedia && isScene && (
              <SceneBackground
                key={url}
                assetId={bg.assetId || ''}
                url={url}
                project={bg.sceneProject}
                brightness={brightness}
                fps={16}
                pauseInReader={false}
                className="qj-bg-media"
              />
            )}
            {showMedia && bg.kind === 'video' && !isScene && (
              <video
                key={url}
                className="qj-bg-media"
                src={url}
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                style={{ filter: `brightness(${brightness})`, objectPosition: pos }}
              />
            )}
            {showMedia && bg.kind === 'image' && (
              <img
                key={url}
                className="qj-bg-media"
                src={url}
                alt=""
                draggable={false}
                style={{ filter: `brightness(${brightness})`, objectPosition: pos }}
              />
            )}
            <div
              className="qj-bg-scrim"
              style={{
                background: showMedia ? `rgba(9, 13, 15, ${scrim.toFixed(3)})` : 'transparent',
                backdropFilter: showMedia && blurPx > 0 ? `blur(${blurPx}px)` : undefined,
                WebkitBackdropFilter: showMedia && blurPx > 0 ? `blur(${blurPx}px)` : undefined,
              }}
            />
            <div className="qj-bg-vignette" style={{ opacity: showMedia ? 0.75 : 0 }} />

            {(showMedia || bg.kind === 'none') && <PreviewMock />}

            {!showMedia && bg.kind !== 'none' && (
              <div className="qj-bg-empty">
                <div className="qj-bg-empty-icon">
                  {missingAsset ? <ImageOff size={20} /> : bg.kind === 'video' ? <Video size={20} /> : <ImageIcon size={20} />}
                </div>
                <div className="qj-bg-empty-title">{emptyTitle}</div>
                <div className="qj-bg-empty-desc">{emptyDesc}</div>
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => void chooseAsset(bg.kind === 'video' ? 'video' : 'image')}
                  disabled={!!picking || lumBusy}
                >
                  {picking ? (
                    <Loader2 size={13} className="qj-spin" />
                  ) : bg.kind === 'video' ? (
                    <Video size={13} />
                  ) : (
                    <ImageIcon size={13} />
                  )}
                  {picking ? '正在选择…' : bg.kind === 'video' ? '选择视频' : '选择图片'}
                </button>
              </div>
            )}

            <div className="qj-bg-tag">
              <span className="qj-bg-tag-dot" />
              {tagText}
              {showMedia && (
                <>
                  <span className="qj-bg-tag-sep" />
                  遮罩 {Math.round(scrim * 100)}%
                  {blurPx > 0 && <> · 模糊 {blurPx}px</>}
                </>
              )}
              {!showMedia && bg.kind === 'none' && (
                <>
                  <span className="qj-bg-tag-sep" />
                  返回首页查看完整效果
                </>
              )}
            </div>
          </div>

          {/* 类型与素材 */}
          <div className="qj-bg-ctl">
            <div className="qj-ctl-label">背景类型</div>
            <div className="qj-ctl-row">
              <Segmented
                value={bg.kind}
                options={BG_TYPES.map((t) => ({
                  value: t.value,
                  label: (
                    <span className="qj-seg-label">
                      {t.icon}
                      {t.label}
                    </span>
                  ),
                }))}
                onChange={changeKind}
              />
              {bg.kind !== 'none' && (
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={clearBackground}
                  title="清除背景，恢复默认纸感背景"
                >
                  <Trash2 size={13} /> 清除背景
                </button>
              )}
              <button
                type="button"
                className="btn sm"
                onClick={() => void openWallpaperScan()}
                disabled={wpScanning || !!picking || lumBusy}
                title="选择一个壁纸文件夹（Wallpaper Engine 壁纸目录 / Windows 壁纸文件夹 / 自己的图片文件夹），扫描后点一张设为背景"
              >
                {wpScanning ? <Loader2 size={13} className="qj-spin" /> : <FolderOpen size={13} />} 扫描壁纸文件夹…
              </button>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => void openWallpaperScan(true)}
                disabled={wpScanning || !!picking || lumBusy}
                title="自动扫描 Wallpaper Engine 的壁纸库（本机 Steam 目录）；没装会提示"
              >
                <Sparkles size={13} /> 扫描 Wallpaper Engine 壁纸
              </button>
            </div>

            {showMedia && asset ? (
              <div className="qj-material">
                <div className="qj-material-thumb">
                  {isScene ? <Sparkles size={17} /> : bg.kind === 'video' ? <Video size={17} /> : <ImageIcon size={17} />}
                </div>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="qj-material-name ellipsis" title={asset.name}>
                    {asset.name}
                  </div>
                  <div className="qj-material-meta">
                    {isScene ? '实时场景（WebGL 动态渲染）' : bg.kind === 'video' ? '背景视频' : '背景图片'} · {formatBytes(asset.size)} · {isScene ? 'scene.pkg' : asset.mime || '未知格式'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => void chooseAsset(bg.kind === 'video' ? 'video' : 'image')}
                  disabled={!!picking || lumBusy}
                >
                  {picking ? <Loader2 size={13} className="qj-spin" /> : <RefreshCw size={13} />} 更换
                </button>
              </div>
            ) : bg.kind === 'none' ? (
              <div className="qj-bg-prompt">
                <Info size={15} />
                <span>
                  当前使用 Z-study 默认的纸感渐变背景。选择「图片」或「视频」后，素材会立刻复制到数据目录并出现在预览里。
                </span>
              </div>
            ) : (
              <div className="qj-bg-prompt">
                <Info size={15} />
                <span>
                  {missingAsset
                    ? '素材文件缺失，点击预览里的按钮重新选择即可恢复。'
                    : '尚未选择素材，点击预览里的按钮，或切换到其他类型重新选择。'}
                </span>
              </div>
            )}

            {showMedia && asset && (
              <div className="qj-bg-tip">
                <Info size={13} />
                <span>素材保存在数据目录 assets/，会随备份与同步一并带走；清除背景不会删除素材文件。</span>
              </div>
            )}
          </div>
        </div>

        {/* 遮罩与画面 */}
        <div className="qj-adjust">
          <div className="qj-subhead">
            <SlidersHorizontal size={14} /> 遮罩与画面
            <span className="qj-sub-note">· 调整后立即应用到整个应用背景</span>
          </div>
          <div className="qj-range-grid">
            <RangeRow
              label="遮罩不透明度"
              value={autoOn ? scrim : clamp(bg.overlayOpacity, 0, 1)}
              min={0}
              max={1}
              step={0.01}
              display={autoOn ? `自动 ${Math.round(scrim * 100)}%` : `${Math.round(clamp(bg.overlayOpacity, 0, 1) * 100)}%`}
              disabled={autoOn}
              onChange={(v) => patchBg({ overlayOpacity: v })}
              hint={
                autoOn
                  ? '自动对比度开启中，遮罩由图片亮度决定；关闭后可手动调节。'
                  : '遮罩越浓文字越清晰，越淡背景越通透。'
              }
            />
            <RangeRow
              label="背景模糊"
              value={blurPx}
              min={0}
              max={30}
              step={1}
              display={`${blurPx} px`}
              onChange={(v) => patchBg({ blur: v })}
              hint="轻微模糊可弱化背景细节，让内容更突出。"
            />
            <RangeRow
              label="画面亮度"
              value={brightness}
              min={0.3}
              max={1.2}
              step={0.01}
              display={`${brightness.toFixed(2)}×`}
              onChange={(v) => patchBg({ brightness: Math.round(v * 100) / 100 })}
              hint="压暗或提亮背景素材本身；1.00× 为原图。"
            />
          </div>

          <div className="qj-rows qj-adjust-rows">
            <ToggleRow
              icon={<Sparkles size={15} />}
              label={
                <>
                  自动对比度
                  {autoOn && <span className="badge accent">生效中</span>}
                </>
              }
              desc="根据图片平均亮度自动调整遮罩：亮图更浓、暗图更轻；开启时手动遮罩滑块不生效。"
              checked={bg.autoContrast}
              onChange={onAutoContrast}
            />

            {bg.kind === 'image' && (
              <div className="qj-row qj-lum-row">
                <span className="qj-row-icon" aria-hidden>
                  <Wand2 size={15} />
                </span>
                <div className="qj-row-text">
                  <div className="qj-row-label">
                    图片平均亮度
                    {autoOn && <span className="badge accent">自动遮罩 {Math.round(scrim * 100)}%</span>}
                    {!autoOn && autoScrim != null && (
                      <span className="badge">参考值 · 遮罩 {Math.round(autoScrim * 100)}%</span>
                    )}
                    {lumError && <span className="badge warn">上次读取失败</span>}
                  </div>
                  <div className="qj-row-desc">
                    {typeof bg.luminance === 'number'
                      ? lumError
                        ? `当前沿用 ${bg.luminance.toFixed(2)}（${luminanceLabel(bg.luminance)}）。受图片格式或本地协议限制时可能无法自动读取，可关闭自动对比度手动调节遮罩。`
                        : autoOn
                          ? `当前 ${bg.luminance.toFixed(2)}（${luminanceLabel(bg.luminance)}），遮罩正按这个亮度自动推算；点击「重新计算」可重新采样。`
                          : `当前 ${bg.luminance.toFixed(2)}（${luminanceLabel(bg.luminance)}）。开启自动对比度后，遮罩会按这个亮度自动推算。`
                      : '尚未计算；选择图片后会自动用 canvas 采样 32×32 像素估算平均亮度。'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn sm"
                  onClick={recompute}
                  disabled={!asset || lumBusy}
                  title="重新读取图片并计算平均亮度"
                >
                  {lumBusy ? <Loader2 size={13} className="qj-spin" /> : <RefreshCw size={13} />}
                  {lumBusy ? '计算中…' : '重新计算'}
                </button>
              </div>
            )}

            {bg.kind !== 'none' && (
              <SettingRow
                icon={<Maximize2 size={15} />}
                label="画面定位"
                desc="图片/视频铺满窗口时保留哪一部分；「顶部」适合有天空或标题的图。"
              >
                <Segmented
                  value={bg.position || 'center'}
                  options={POSITIONS}
                  onChange={(v) => patchBg({ position: v })}
                />
              </SettingRow>
            )}

            {bg.kind === 'video' && !isScene && (
              <ToggleRow
                icon={<VolumeX size={15} />}
                label="视频静音"
                desc="静音播放更安静，也不受系统自动播放策略影响；关闭后会带声音播放。"
                checked={bg.videoMuted !== false}
                onChange={(v) => patchBg({ videoMuted: v })}
              />
            )}

            {isScene && (
              <SettingRow
                icon={<SlidersHorizontal size={15} />}
                label="场景帧率"
                desc="实时场景壁纸的渲染帧率；机器卡顿时选 15 帧更省性能。打开电子书 / 最小化窗口时场景会自动暂停。"
              >
                <Segmented
                  value={String(bg.sceneFps || 24)}
                  options={[
                    { value: '15', label: '15 帧 · 省电' },
                    { value: '24', label: '24 帧 · 均衡' },
                    { value: '30', label: '30 帧 · 流畅' },
                  ]}
                  onChange={(v) => patchBg({ sceneFps: Number(v) })}
                />
              </SettingRow>
            )}
          </div>

          {isScene && (
            <div className="qj-tip">
              <Info size={13} />
              <span>
                这是 Wallpaper Engine 的 scene.pkg，正在用 WebWallGL 在背景层实时渲染（动态）。预览使用同一套 WebGL 引擎；如果显卡不支持 WebGL2 会提示渲染失败。
              </span>
            </div>
          )}
          {bg.kind === 'video' && !isScene && (
            <div className="qj-tip">
              <Info size={13} />
              <span>
                视频不会自动采样亮度：开启自动对比度时按 0.50 的默认亮度估算遮罩（约 42%）；想手动控制，关闭「自动对比度」后拖动上面的遮罩滑块。预览为静音播放，最终效果以首页背景为准。
              </span>
            </div>
          )}
          {bg.kind === 'image' && autoOn && (
            <div className="qj-tip">
              <Info size={13} />
              <span>
                自动遮罩按「0.2 + 平均亮度 × 0.44」计算（限制在 16%–74%），与 App 外壳渲染逻辑一致；上方预览即为实际效果。
              </span>
            </div>
          )}
        </div>
      </div>
    </SettingsSection>

    {wpScan && (
      <Modal
        open
        wide
        className="qj-wp-modal"
        title="从壁纸文件夹导入"
        subtitle={
          wpScan.folders && wpScan.folders.length > 1
            ? `已自动识别 ${wpScan.folders.length} 个壁纸目录 · 共 ${wpScan.entries.length} 个可用壁纸`
            : `${wpScan.folder} · 共 ${wpScan.entries.length} 个可用壁纸`
        }
        icon={<ImageIcon size={17} />}
        onClose={() => setWpScan(null)}
        footer={
          <button type="button" className="btn" onClick={() => setWpScan(null)}>
            关闭
          </button>
        }
      >
        {wpScan.folders && wpScan.folders.length > 0 && (
          <div className="qj-wp-hint qj-wp-dirs">
            <FolderOpen size={13} /> 已扫描：{wpScan.folders.join('；')}
          </div>
        )}
        {wpScan.entries.length === 0 ? (
          <div className="qj-wp-empty">
            这些文件夹里没有找到可用的图片 / 视频 / 场景壁纸。
            <br />
            支持 jpg / png / webp / gif / bmp / avif 图片与 mp4 / webm / mov / m4v 视频；也支持
            Wallpaper Engine 壁纸目录（自动读取 project.json 与预览图）。
            <br />
            如果仍找不到 Wallpaper Engine 已下载的壁纸，请点「扫描壁纸文件夹…」手动选择 Steam 库里的
            steamapps\workshop\content\431960。
          </div>
        ) : (
          <>
            <div className="qj-wp-hint">
              <Info size={13} /> 会自动从 Steam 注册表与所有 Steam 库的 libraryfolders.vdf 找 Wallpaper Engine
              壁纸目录（不只 C 盘）。点击一张壁纸会复制到素材库并立即设为背景。Wallpaper Engine 的 Scene
              场景壁纸现在有三项可选：带「实时场景（WebGL）」的是真正的动态渲染（推荐）；带「DSH 高分辨率场景帧」的是
              1920×1233 清晰静帧；「动态预览（低清）」是原版 GIF（会动但会糊）。视频壁纸同样清晰又动态。
            </div>
            <div className="qj-wp-grid">
              {wpScan.entries.map((e) => (
                <button
                  key={e.path}
                  type="button"
                  className="qj-wp-item"
                  disabled={!!wpBusy}
                  onClick={() => void applyWallpaper(e)}
                  title={`${e.name}（${e.kind === 'scene' ? '实时场景 WebGL' : e.kind === 'video' ? '视频' : '图片'}）`}
                >
                  <span className="qj-wp-thumb">
                    {e.thumb ? (
                      <img src={e.thumb} alt="" loading="lazy" />
                    ) : e.kind === 'video' ? (
                      <Video size={26} />
                    ) : (
                      <ImageIcon size={26} />
                    )}
                    {e.kind === 'video' && e.thumb ? <span className="qj-wp-play"><Video size={12} /></span> : null}
                    {e.lowRes ? <span className="qj-wp-low">低清</span> : null}
                    {e.kind === 'scene' ? <span className="qj-wp-live">实时 · WebGL</span> : null}
                    {wpBusy === e.path && (
                      <span className="qj-wp-busy">
                        <Loader2 size={16} className="qj-spin" />
                      </span>
                    )}
                  </span>
                  <span className="qj-wp-name" title={e.name}>{e.name}</span>
                  <span className="qj-wp-meta">
                    {e.kind === 'scene' ? '实时场景' : e.kind === 'video' ? '视频' : '图片'} · {formatBytes(e.size || 0)}
                    {e.width && e.height ? ` · ${e.width}×${e.height}` : ''}
                    {e.note ? ` · ${e.note}` : ''}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </Modal>
    )}
    </>
  );
}
