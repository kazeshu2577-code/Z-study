/* 设置 · 专注模式：进入专注后的界面行为（focusMode 开关本身由外壳 / 快捷键控制） */

import { Focus, Minimize2, MoonStar, PanelLeft, PanelTop, Pause, Sparkles } from 'lucide-react';
import { useApp } from '../../state/store';
import type { FocusSettings } from '../../types';
import { classNames } from '../../components/ui';
import { SettingsSection, ToggleRow } from './controls';

export default function FocusSection() {
  const focus = useApp((s) => s.data.settings.focus);
  const focusMode = useApp((s) => s.data.settings.focusMode);
  const updateData = useApp((s) => s.updateData);
  const toggleFocusMode = useApp((s) => s.toggleFocusMode);

  const patch = (p: Partial<FocusSettings>) => {
    updateData((d) => {
      Object.assign(d.settings.focus, p);
    });
  };

  return (
    <SettingsSection
      id="focus"
      icon={<Focus size={17} />}
      title="专注模式"
      desc="收起飞散的界面元素，把注意力留给正在做的事"
    >
      <div className="qj-focus-banner">
        <div className="qj-focus-banner-icon" aria-hidden>
          <Focus size={21} />
        </div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="qj-focus-banner-title">
            专注模式
            <span className={classNames('badge', focusMode && 'ok')}>{focusMode ? '专注中' : '未开启'}</span>
          </div>
          <div className="qj-focus-banner-desc">
            用{' '}
            <span className="qj-keys">
              <kbd className="kbd">Ctrl</kbd>
              <span>+</span>
              <kbd className="kbd">Shift</kbd>
              <span>+</span>
              <kbd className="kbd">F</kbd>
            </span>{' '}
            进入或退出专注模式，按 <kbd className="kbd">Esc</kbd> 也可以退出。开关由应用外壳与快捷键控制，下面设置的是进入专注后界面如何表现。
          </div>
        </div>
        <div className="qj-focus-actions">
          <button
            type="button"
            className={classNames('btn', focusMode ? '' : 'primary')}
            onClick={toggleFocusMode}
            title={focusMode ? '退出专注模式 (Esc)' : '进入专注模式 (Ctrl+Shift+F)'}
          >
            {focusMode ? <Minimize2 size={14} /> : <Focus size={14} />}
            {focusMode ? '退出专注' : '开始专注'}
          </button>
        </div>
      </div>

      <div className="card pad qj-card">
        <div className="qj-rows">
          <ToggleRow
            icon={<PanelLeft size={15} />}
            label="隐藏侧边栏"
            desc="进入专注后收起左侧导航，把空间让给笔记与阅读。"
            checked={focus.hideSidebar}
            onChange={(v) => patch({ hideSidebar: v })}
          />
          <ToggleRow
            icon={<PanelTop size={15} />}
            label="隐藏顶栏"
            desc="收起顶部标题栏与按钮；右上角会保留一个「退出专注」悬浮按钮，随时可以退出。"
            checked={focus.hideTopbar}
            onChange={(v) => patch({ hideTopbar: v })}
          />
          <ToggleRow
            icon={<MoonStar size={15} />}
            label="加深背景"
            desc="在背景遮罩上再加深一档并增加轻微模糊，让内容更聚焦。"
            checked={focus.dimBackground}
            onChange={(v) => patch({ dimBackground: v })}
          />
          <ToggleRow
            icon={<Pause size={15} />}
            label="暂停视频背景"
            desc="进入专注时暂停动态背景视频，退出后自动继续播放；图片背景不受影响。"
            checked={focus.pauseMedia}
            onChange={(v) => patch({ pauseMedia: v })}
          />
        </div>
      </div>

      <div className="qj-tip accent">
        <Sparkles size={13} />
        <span>
          建议保持「隐藏侧边栏」「隐藏顶栏」「加深背景」开启；如果背景是视频，再打开「暂停视频背景」，专注时画面会更安静。这些设置保存后，下次进入专注即可看到效果。
        </span>
      </div>
    </SettingsSection>
  );
}
