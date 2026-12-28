/* 电子书 · 阅读辅助：翻译面板（划词/整页）与朗读控制条 */

import { AlertTriangle, Copy, Languages, LoaderCircle, Pause, Play, SlidersHorizontal, Square, Timer, Volume2, X } from 'lucide-react';
import { useApp } from '../../state/store';
import type { SpeechStatus, SpeechVoiceOption } from './speech';

export const TRANSLATE_LANGS: Array<{ code: string; label: string }> = [
  { code: 'zh-CN', label: '简体中文' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'ru', label: 'Русский' },
];

export interface TranslationPanelProps {
  open: boolean;
  loading: boolean;
  error?: string;
  sourceText: string;
  resultText: string;
  targetLang: string;
  originLabel?: string;
  truncated?: boolean;
  speechStatus: SpeechStatus;
  onClose: () => void;
  onRetry: () => void;
  onTargetChange: (lang: string) => void;
  onSpeak: (text: string) => void;
  onStopSpeech: () => void;
}

export function TranslationPanel({
  open,
  loading,
  error,
  sourceText,
  resultText,
  targetLang,
  originLabel,
  truncated,
  speechStatus,
  onClose,
  onRetry,
  onTargetChange,
  onSpeak,
  onStopSpeech,
}: TranslationPanelProps) {
  const toast = useApp((s) => s.toast);
  if (!open) return null;

  const copy = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast(`已复制${label}`, 'success');
    } catch {
      toast('复制失败，请手动选择文字复制', 'warning');
    }
  };

  return (
    <aside className="qj-tr-panel" role="dialog" aria-label="翻译面板">
      <header className="qj-tr-head">
        <span className="qj-tr-headico" aria-hidden>
          <Languages size={16} />
        </span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="qj-tr-title">翻译</div>
          <div className="qj-tr-sub">{originLabel || '所选文字'}</div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} title="关闭 (Esc)" aria-label="关闭翻译面板">
          <X size={16} />
        </button>
      </header>

      <div className="qj-tr-langrow">
        <span className="qj-tr-langlabel">翻译为</span>
        <select
          className="select qj-tr-lang"
          value={targetLang}
          onChange={(e) => onTargetChange(e.target.value)}
          disabled={loading}
          aria-label="目标语言"
        >
          {TRANSLATE_LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
        <span className="qj-tr-online" title="翻译需要联网：文字会发送到在线翻译服务（Google 翻译，失败时用 MyMemory）">
          联网翻译
        </span>
      </div>

      <div className="qj-tr-body">
        <section className="qj-tr-block">
          <div className="qj-tr-blockhead">
            <span>原文</span>
            <div className="qj-tr-minirow">
              <button type="button" className="qj-tr-mini" onClick={() => void copy(sourceText, '原文')} title="复制原文">
                <Copy size={12} /> 复制
              </button>
              <button
                type="button"
                className="qj-tr-mini"
                onClick={() => (speechStatus !== 'idle' ? onStopSpeech() : onSpeak(sourceText))}
                title="朗读原文"
              >
                <Volume2 size={12} /> 朗读原文
              </button>
            </div>
          </div>
          <div className="qj-tr-source">{sourceText}</div>
        </section>

        <section className="qj-tr-block">
          <div className="qj-tr-blockhead">
            <span>译文</span>
            {resultText && !loading ? (
              <div className="qj-tr-minirow">
                <button type="button" className="qj-tr-mini" onClick={() => void copy(resultText, '译文')} title="复制译文">
                  <Copy size={12} /> 复制
                </button>
                <button
                  type="button"
                  className="qj-tr-mini"
                  onClick={() => (speechStatus !== 'idle' ? onStopSpeech() : onSpeak(resultText))}
                  title="朗读译文"
                >
                  <Volume2 size={12} /> {speechStatus !== 'idle' ? '停止朗读' : '朗读译文'}
                </button>
              </div>
            ) : null}
          </div>
          {loading ? (
            <div className="qj-tr-loading">
              <LoaderCircle size={18} className="qj-spin" /> 正在翻译…
            </div>
          ) : error ? (
            <div className="qj-tr-error">
              <AlertTriangle size={15} />
              <div className="grow">{error}</div>
              <button type="button" className="btn sm" onClick={onRetry}>
                重试
              </button>
            </div>
          ) : (
            <div className="qj-tr-result">{resultText}</div>
          )}
          {truncated ? (
            <div className="qj-tr-note">内容较长，本次只翻译了前 12000 个字符；可分段选择后再翻译。</div>
          ) : null}
        </section>
      </div>

      <footer className="qj-tr-foot">译文由在线翻译服务提供，仅供参考；朗读使用系统语音。</footer>
    </aside>
  );
}

export interface SpeechBarProps {
  status: SpeechStatus;
  voices: SpeechVoiceOption[];
  voiceUri: string;
  onVoiceChange: (uri: string) => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  /** 读完当前页 / 段后自动翻下一页（PDF） */
  autoNext: boolean;
  onAutoNextChange: (v: boolean) => void;
  /** 睡眠定时（分钟，0 = 关闭） */
  sleepMinutes: number;
  sleepRemainSec: number;
  onSleepChange: (minutes: number) => void;
}

export function SpeechBar({
  status, voices, voiceUri, onVoiceChange, onOpenSettings, onPause, onResume, onStop,
  autoNext, onAutoNextChange, sleepMinutes, sleepRemainSec, onSleepChange,
}: SpeechBarProps) {
  if (status === 'idle') return null;
  const remainText = sleepRemainSec > 0
    ? `${Math.floor(sleepRemainSec / 60)}:${String(sleepRemainSec % 60).padStart(2, '0')}`
    : '';
  return (
    <div className="qj-speechbar" role="status" aria-live="polite">
      <span className="qj-speechbar-ico" aria-hidden>
        <Volume2 size={15} />
      </span>
      <span className="qj-speechbar-label">{status === 'paused' ? '朗读已暂停' : '正在朗读'}</span>
      {voices.length > 0 && (
        <select
          className="qj-speechbar-voice"
          value={voiceUri}
          onChange={(e) => onVoiceChange(e.target.value)}
          title="选择朗读语音（系统语音）"
          aria-label="朗读语音"
        >
          <option value="">自动匹配语音</option>
          {voices.map((v) => (
            <option key={v.uri} value={v.uri}>
              {v.name.replace(/^Microsoft\s+/, '').replace(/\s+-\s+.*$/, '')} · {v.lang}
            </option>
          ))}
        </select>
      )}
      <button type="button" className="qj-speechbar-settings" onClick={onOpenSettings} title="朗读声音设置：音色、语气、从音频学习语气">
        <SlidersHorizontal size={13} />
        <span>声音设置</span>
      </button>
      <label className="qj-speechbar-auto" title="读完当前页后自动翻到下一页继续朗读（PDF 连续朗读）">
        <input type="checkbox" checked={autoNext} onChange={(e) => onAutoNextChange(e.target.checked)} />
        <span>读完自动下一页</span>
      </label>
      <span className="qj-speechbar-sleep">
        <Timer size={13} />
        <select
          value={String(sleepMinutes)}
          onChange={(e) => onSleepChange(Number(e.target.value) || 0)}
          title="睡眠定时：到点自动停止朗读"
          aria-label="睡眠定时"
        >
          <option value="0">不定时</option>
          <option value="5">5 分钟后停</option>
          <option value="10">10 分钟后停</option>
          <option value="15">15 分钟后停</option>
          <option value="30">30 分钟后停</option>
          <option value="60">60 分钟后停</option>
        </select>
        {sleepMinutes > 0 && remainText ? <span className="qj-speechbar-remain">剩 {remainText}</span> : null}
      </span>
      {status === 'speaking' ? (
        <button type="button" className="btn sm" onClick={onPause} title="暂停朗读">
          <Pause size={13} /> 暂停
        </button>
      ) : (
        <button type="button" className="btn sm primary" onClick={onResume} title="继续朗读">
          <Play size={13} /> 继续
        </button>
      )}
      <button type="button" className="btn sm" onClick={onStop} title="停止朗读">
        <Square size={13} /> 停止
      </button>
    </div>
  );
}
