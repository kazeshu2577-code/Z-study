/* 设置 · 朗读与声音：电子书朗读的音色、语气、声纹克隆入口（与阅读器里的「声音设置」同一个对话框） */

import { useState } from 'react';
import { SlidersHorizontal, Volume2, Sparkles, AudioLines } from 'lucide-react';
import { useSpeechReader, speakers } from '../books/speech';
import SpeechSettingsDialog from '../books/SpeechSettingsDialog';
import { SettingsSection } from './controls';

function cleanVoiceName(name: string): string {
  return (name || '').replace(/^Microsoft\s+/, '').replace(/\s+-\s+.*$/, '');
}

export default function SpeechSection() {
  const speech = useSpeechReader();
  const [open, setOpen] = useState(false);
  const currentVoice = speech.voices.find((v) => v.uri === speech.voiceUri);

  return (
    <SettingsSection
      id="speech"
      icon={<Volume2 size={17} />}
      title="声音设置"
      desc="为教材朗读选择声音，调整语调、语速与音量。"
    >
      <div className="card pad qj-card">
        <div className="qj-card-head">
          <div>
            <div className="qj-card-title">
              <AudioLines size={15} /> 朗读声音
            </div>
            <div className="qj-card-desc">
              <span className="pro42">可在这里学习参考音频的语气或管理本地声纹。</span>
              设置对「朗读本页」「划词朗读」「翻译面板朗读」「框选识别后的朗读」等所有朗读生效，
              并自动保存。阅读器右下角的「声音设置」按钮打开的也是同一套设置。
            </div>
          </div>
          <button type="button" className="btn primary" onClick={() => setOpen(true)}>
            <SlidersHorizontal size={14} /> 打开声音设置…
          </button>
        </div>

        <div className="qj-rows qj-speech-summary">
          <div className="qj-speech-sum-item">
            <span className="qj-speech-sum-label">朗读引擎</span>
            <span className="qj-speech-sum-val">
              <Sparkles size={13} />{' '}
              {speech.engine === 'clone'
                ? speech.speaker
                  ? '本地预设声线'
                  : '声纹克隆（本地 F5-TTS）'
                : '系统语音'}
            </span>
          </div>
          <div className="qj-speech-sum-item">
            <span className="qj-speech-sum-label">音色</span>
            <span className="qj-speech-sum-val">
              {speech.engine === 'clone'
                ? speech.bilingual
                  ? speakers.find(([id]) => id === speech.speaker)?.[1] + ' · 中英文'
                  : '中文本地 · 英文系统音色'
                : currentVoice
                  ? `${cleanVoiceName(currentVoice.name)} · ${currentVoice.lang}`
                  : '自动匹配语音'}
            </span>
          </div>
          <div className="qj-speech-sum-item">
            <span className="qj-speech-sum-label">语气</span>
            <span className="qj-speech-sum-val">
              {speech.engine === 'clone' ? '中文' : '语速'} {speech.rate.toFixed(2)}× · 英文{' '}
              {speech.englishRate.toFixed(2)}× · 音量 {Math.round(speech.volume * 100)}%
            </span>
          </div>
        </div>

        <div className="qj-speech-sum-tip pro42">
          启用克隆后中英文默认使用同一音色。可以在声音设置中试听英文、混读，或单独切换到系统英文音色。
          没装声纹克隆运行环境的电脑，可在「打开声音设置…」→「声纹克隆（本地
          AI）」里点「安装声纹克隆运行环境…」按提示安装。
        </div>
      </div>

      <SpeechSettingsDialog open={open} onClose={() => setOpen(false)} speech={speech} />
    </SettingsSection>
  );
}
