/* 设置 · 关于：应用信息、版本、数据位置、快捷键与设计说明 */

import { useState } from 'react';
import {
  Compass, Copy, Feather, FileArchive, FolderOpen, HardDrive, Heart, Info, Keyboard, Laptop, RotateCcw, ShieldCheck, Sparkles,
} from 'lucide-react';
import { useApp } from '../../state/store';
import { api, type RuntimeInfo } from '../../lib/api';
import { SettingRow, SettingsSection } from './controls';
import { copyText, errText, platformLabel } from './helpers';
import brandIcon from '../../../build/icon.png';

export default function AboutSection({ runtime }: { runtime: RuntimeInfo | null }) {
  const dataDir = useApp((s) => s.dataDir);
  const toast = useApp((s) => s.toast);
  const [exportingDiag, setExportingDiag] = useState(false);

  const dir = runtime?.dataDir || dataDir;
  const version = runtime?.appVersion || '—';

  const exportDiagnostics = async () => {
    if (exportingDiag) return;
    setExportingDiag(true);
    try {
      const res = await api().exportDiagnostics?.();
      if (!res || res.canceled) return;
      if (res.ok) {
        const kb = res.size ? `（${Math.max(1, Math.round(res.size / 1024))} KB）` : '';
        toast(`已导出脱敏诊断日志${kb}：${res.path}`, 'success');
      } else {
        toast(`导出诊断日志失败：${res.error || '未知错误'}`, 'error');
      }
    } catch (e) {
      toast(`导出诊断日志失败：${errText(e)}`, 'error');
    } finally {
      setExportingDiag(false);
    }
  };

  const openDir = async () => {
    if (!dir) return;
    try {
      await api().openDataDir();
    } catch (e) {
      toast(`打开数据目录失败：${errText(e)}`, 'error');
    }
  };

  const copyDir = async () => {
    if (!dir) return;
    const ok = await copyText(dir);
    toast(ok ? '已复制数据目录路径' : '复制失败，请手动选择路径复制', ok ? 'success' : 'warning');
  };

  return (
    <SettingsSection
      id="about"
      icon={<Info size={17} />}
      title="关于"
      desc="Z-study 是什么、数据在哪里、常用快捷键与致谢"
    >
      <div className="card pad qj-card qj-about-card">
        <div className="qj-about-brand">
          <div className="brand-mark qj-about-mark">
            <img src={brandIcon} alt="" />
          </div>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="qj-about-name">
              Z-study <span className="qj-about-en">Z-STUDY · LEARNING SPACE</span>
            </div>
            <div className="qj-about-tag">个人学习空间 · 笔记、电子书、课程表与提醒</div>
          </div>
          <span className="badge accent">v{version}</span>
        </div>
        <p className="qj-about-desc">
          「Z-study」希望成为你的一张安静书桌：没有账号、没有云端上传、没有广告，你的笔记、阅读记录与课表只保存在这台电脑上。需要多端时，由你选择网盘同步目录；需要迁移时，由你亲手导出与恢复。AI 提问和参考材料会在发送时交给你配置的模型服务，安装运行环境或首次下载模型也可能联网。只有你主动点击翻译时，才会把所选文字发送到在线翻译服务（Google 翻译 / MyMemory）。「朗读声音设置」里的音频分析、声纹克隆（本地 F5-TTS）都在本机离线完成，不会上传音频。
        </p>
        <div className="qj-about-values">
          <span className="qj-value-chip">
            <ShieldCheck size={13} /> 本地优先
          </span>
          <span className="qj-value-chip">
            <HardDrive size={13} /> 数据在你手里
          </span>
          <span className="qj-value-chip">
            <Feather size={13} /> 安静、克制、专注
          </span>
          <span className="qj-value-chip">
            <Sparkles size={13} /> 自动保存 · 随手可备份
          </span>
        </div>
      </div>

      <div className="card pad qj-card">
        <div className="qj-subhead">
          <Compass size={14} /> 使用说明
        </div>
        <div className="qj-about-desc" style={{ marginTop: 4 }}>
          忘记某个功能怎么用，或者想复习笔记语法（行内公式 <code className="qj-code">$...$</code>、块级公式{' '}
          <code className="qj-code">$$...$$</code>、代码块、高亮、多色文字等）？打开文字版使用说明即可随时查阅；也可以随时打开新手引导，体验导入教材、AI 解释、制卡和复习评分。
        </div>
        <div className="guide-about-actions">
          <button
            type="button"
            className="btn primary"
            onClick={() => window.dispatchEvent(new CustomEvent('qj:open-manual'))}
          >
            <Compass size={14} /> 查看文字版使用说明
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => window.dispatchEvent(new CustomEvent('qj:open-onboarding'))}
          >
            <RotateCcw size={14} /> 重新体验新手引导
          </button>
        </div>
      </div>

      <div className="card pad qj-card">
        <div className="qj-subhead">
          <Info size={14} /> 应用信息
        </div>
        <div className="qj-rows">
          <SettingRow icon={<Info size={15} />} label="应用版本" desc="Z-study 桌面版（Electron + React）">
            <span className="qj-val">v{version}</span>
          </SettingRow>
          <SettingRow icon={<Laptop size={15} />} label="运行平台" desc="本机操作系统">
            <span className="qj-val">{platformLabel(runtime?.platform)}</span>
          </SettingRow>
          <div className="qj-row">
            <span className="qj-row-icon" aria-hidden>
              <HardDrive size={15} />
            </span>
            <div className="qj-row-text">
              <div className="qj-row-label">数据位置</div>
              <div className="qj-path qj-path-inline">{dir || '正在读取数据目录…'}</div>
            </div>
            <div className="qj-row-ctl">
              <button
                type="button"
                className="icon-btn sm"
                title="复制路径"
                onClick={() => void copyDir()}
                disabled={!dir}
              >
                <Copy size={14} />
              </button>
              <button type="button" className="btn sm" onClick={() => void openDir()} disabled={!dir}>
                <FolderOpen size={13} /> 打开
              </button>
            </div>
          </div>
          <SettingRow
            icon={<FileArchive size={15} />}
            label="脱敏诊断日志"
            desc="打包系统环境、组件状态与脱敏错误日志（不含笔记正文、电子书或任何密钥）"
          >
            <button
              type="button"
              className="btn sm"
              disabled={exportingDiag}
              onClick={() => void exportDiagnostics()}
            >
              <FileArchive size={13} /> {exportingDiag ? '正在导出…' : '导出脱敏诊断日志'}
            </button>
          </SettingRow>
        </div>
      </div>

      <div className="card pad qj-card">
        <div className="qj-subhead">
          <Keyboard size={14} /> 快捷键
        </div>
        <div className="qj-shortcut-list">
          <div className="qj-shortcut">
            <span>快速搜索笔记（打开笔记页并聚焦搜索框）</span>
            <span className="qj-shortcut-keys">
              <kbd className="kbd">Ctrl</kbd>
              <span>+</span>
              <kbd className="kbd">K</kbd>
            </span>
          </div>
          <div className="qj-shortcut">
            <span>进入 / 退出专注模式</span>
            <span className="qj-shortcut-keys">
              <kbd className="kbd">Ctrl</kbd>
              <span>+</span>
              <kbd className="kbd">Shift</kbd>
              <span>+</span>
              <kbd className="kbd">F</kbd>
            </span>
          </div>
          <div className="qj-shortcut">
            <span>退出专注模式（弹窗打开时先关闭弹窗）</span>
            <span className="qj-shortcut-keys">
              <kbd className="kbd">Esc</kbd>
            </span>
          </div>
        </div>

        <div className="qj-tip" style={{ marginTop: 10 }}>
          <ShieldCheck size={13} />
          <span>
            Z-study 无需账号；多端同步完全由你选择的网盘目录完成。重要数据建议定期在「数据与备份」中导出{' '}
            <code className="qj-code">.qjpack</code> 数据包并另存到安全位置。
          </span>
        </div>

        <div className="qj-about-foot">
          <span>感谢所有开源项目：React、Lucide、KaTeX、PDF.js、EPUB.js、JSZip 等。</span>
          <span className="qj-about-heart">
            <Heart size={12} /> 愿你学有所成。
          </span>
        </div>
      </div>
    </SettingsSection>
  );
}
