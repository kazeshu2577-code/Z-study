/* 电子书 · 声音管理中心：音色（系统语音）、语气（音调/语速/音量）、从音频学习语气、「已保存声音」 */

import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  FileAudio,
  LoaderCircle,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { Modal, classNames } from '../../components/ui';
import { api, type VoiceCloneStatus } from '../../lib/api';
import { useApp } from '../../state/store';
import type { SpeechController } from './speech';
import {
  TONE_PRESETS,
  analyzeAudioFile,
  fileToWavDataUrl,
  loadSpeechProfiles,
  saveSpeechProfiles,
  suggestVoiceForGender,
  toneEqualsPreset,
  type AudioToneAnalysis,
  type SpeechProfile,
} from './speechTone';
import './speechSettings.css';

export interface SpeechSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  speech: SpeechController;
}

interface AnalysisState {
  loading: boolean;
  fileName: string;
  result?: AudioToneAnalysis;
  error?: string;
}

import { speakers } from './speech';
function voiceLabel(name: string): string {
  return (name || '').replace(/^Microsoft\s+/, '').replace(/\s+-\s+.*$/, '');
}

export default function SpeechSettingsDialog({ open, onClose, speech }: SpeechSettingsDialogProps) {
  const toast = useApp((s) => s.toast);
  const [profiles, setProfiles] = useState<SpeechProfile[]>([]);
  const [profileName, setProfileName] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisState | null>(null);
  const [suggestedVoice, setSuggestedVoice] = useState('');
  const [, refreshTraining] = useState(0);
  const [group,Group]=useState('全部'),[example,Example]=useState('别着急，先想一想。What happens next?')
  const [cloneStatus, setCloneStatus] = useState<VoiceCloneStatus | null>(null);
  const [refText, setRefText] = useState('');
  const [cloneBusy, setCloneBusy] = useState(false);
  const [cloneError, setCloneError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const analysisFileRef = useRef<File | null>(null);

  useEffect(() => {
    if (!open) return;
    setProfiles(loadSpeechProfiles());
    setAnalysis(null);
    setProfileName('');
    setSuggestedVoice('');
    setCloneError('');
    analysisFileRef.current = null;
    try {
      setRefText(window.localStorage.getItem('qj-speech-clone-reftext') || '');
    } catch {
      setRefText('');
    }
    void api()
      .voiceCloneStatus()
      .then((st) => {
        setCloneStatus(st);
        if (st.refText) setRefText((cur) => cur || st.refText || '');
      })
      .catch(() => setCloneStatus(null));
  }, [open]);

  const voiceOptions = speech.voices;
  const englishOptions = voiceOptions.filter((v) => /^en[-_]|^en$/i.test(v.lang));
  const nativeAuto = !englishOptions.length && speech.englishNames[0];
  const currentVoice = voiceOptions.find((v) => v.uri === speech.voiceUri);
  const langHint = (currentVoice?.lang || 'zh').slice(0, 2);

  const sampleText =
    langHint === 'en'
      ? 'Hello! This is a preview of the selected voice and tone. Adjust the pitch, speed and volume to hear the difference.'
      : '你好，这是当前朗读声音的试听。你可以调整音调、语速和音量，也可以从一段参考音频里学习语气。';

  const preview = () => {
    if (!speech.supported) {
      toast('当前系统不支持语音朗读', 'warning');
      return;
    }
    speech.speak(sampleText);
  };

  const applyPreset = (id: string) => {
    const p = TONE_PRESETS.find((x) => x.id === id);
    if (!p) return;
    speech.stop();
    speech.changeEnglishRate(
      (
        {
          natural: 0.9,
          gentle: 0.82,
          steady: 0.86,
          lively: 1.05,
          excited: 1.14,
          lecture: 0.75,
          calm: 0.85,
          whisper: 0.78,
        } as Record<string, number>
      )[id] || 0.9,
    );
    speech.setPitch(p.pitch);
    speech.setRate(p.rate);
    speech.setVolume(p.volume);
  };

  const resetTone = () => {
    speech.stop();
    speech.changeEnglishRate(speech.engine === 'clone' ? 0.9 : 1);
    speech.setPitch(1);
    speech.setRate(1);
    speech.setVolume(1);
  };

  const saveProfile = (fromAudio = false) => {
    const fallback = `已保存声音 ${profiles.length + 1}`;
    const name = profileName.trim().slice(0, 30) || fallback;
    const p: SpeechProfile = {
      id: `sp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      name,
      createdAt: Date.now(),
      alternate: speech.alternate,
      strength: speech.strength,
      expressive: speech.expressive,
      speaker: speech.speaker,
      bilingual: speech.bilingual,
      englishRate: speech.englishRate,
      engine: speech.engine,
      voiceUri: speech.voiceUri,
      pitch: speech.pitch,
      rate: speech.rate,
      volume: speech.volume,
      fromAudio,
      note: fromAudio ? analysis?.fileName : undefined,
    };
    const next = [p, ...profiles].slice(0, 30);
    setProfiles(next);
    saveSpeechProfiles(next);
    setProfileName('');
    toast(`已保存声音「${name}」`, 'success');
  };

  const applyProfile = (p: SpeechProfile) => {
    speech.stop();
    if (p.engine === 'system' || p.engine === 'clone') speech.setEngine(p.engine);
    if (p.speaker !== undefined) speech.chooseSpeaker(p.speaker);
    if (p.speaker && typeof p.alternate === 'boolean') speech.setAlternateVoice(p.speaker, p.alternate);
    if (typeof p.expressive === 'boolean') speech.toggleExpression(p.expressive);
    if (p.strength && [0.55, 1, 1.3].includes(p.strength)) speech.setStrength(p.strength);
    if (p.englishRate) speech.changeEnglishRate(p.englishRate);
    if (p.bilingual !== undefined) speech.setBilingual(p.bilingual);
    speech.setVoiceUri(p.voiceUri || '');
    speech.setPitch(p.pitch);
    speech.setRate(p.rate);
    speech.setVolume(p.volume);
    toast(`已应用声音「${p.name}」`, 'success');
  };

  const removeProfile = (id: string) => {
    const next = profiles.filter((p) => p.id !== id);
    setProfiles(next);
    saveSpeechProfiles(next);
  };

  const pickAudio = async (file: File | null) => {
    if (!file) return;
    analysisFileRef.current = file;
    setAnalysis({ loading: true, fileName: file.name });
    setSuggestedVoice('');
    try {
      const result = await analyzeAudioFile(file);
      setAnalysis({ loading: false, fileName: file.name, result });
      setProfileName((n) => n || `${file.name.replace(/\.[^.]+$/, '').slice(0, 14)} 的语气`);
      const uri = suggestVoiceForGender(speech.voices, result.gender, langHint);
      setSuggestedVoice(uri);
    } catch (e: any) {
      setAnalysis({ loading: false, fileName: file.name, error: String(e?.message || e) });
    }
  };

  const applySuggestion = () => {
    const r = analysis?.result;
    if (!r) return;
    speech.setPitch(r.suggestion.pitch);
    speech.setRate(r.suggestion.rate);
    speech.setVolume(r.suggestion.volume);
    if (suggestedVoice) speech.setVoiceUri(suggestedVoice);
    toast('已按参考音频套用推荐的语气设置', 'success');
    preview();
  };

  const suggestedVoiceName = voiceOptions.find((v) => v.uri === suggestedVoice)?.name;

  const persistRefText = (text: string) => {
    setRefText(text);
    try {
      window.localStorage.setItem('qj-speech-clone-reftext', text);
    } catch {
      /* ignore */
    }
  };

  const saveCloneRef = async (): Promise<boolean> => {
    const file = analysisFileRef.current;
    if (!file) {
      toast('请先在上方「从音频学习音色与语气」里选择一段参考音频', 'warning');
      return false;
    }
    if (!refText.trim()) {
      toast('请填写参考音频里说的话（参考文本），否则克隆效果会不准确', 'warning');
      return false;
    }
    setCloneBusy(true);
    setCloneError('');
    try {
      const dataUrl = await fileToWavDataUrl(file, 15);
      const res = await api().voiceCloneSetup({ dataUrl, name: file.name, refText: refText.trim() });
      if (!res.ok) throw new Error(res.error || '保存参考音频失败');
      setCloneStatus(res);
      persistRefText(refText.trim());
      toast(`已保存声纹参考音频（${file.name}）`, 'success');
      return true;
    } catch (e: any) {
      const msg = String(e?.message || e);
      setCloneError(msg);
      toast(`保存声纹参考失败：${msg}`, 'error');
      return false;
    } finally {
      setCloneBusy(false);
    }
  };

  const enableCloneAndPreview = async () => {
    if (!cloneStatus?.available) {
      toast('本机还没有安装声纹克隆运行环境（见对话框里的说明）', 'warning');
      return;
    }
    let ready = !!cloneStatus.refReady;
    if (!ready) ready = await saveCloneRef();
    if (!ready) return;
    try {
      window.localStorage.setItem('qj-speech-clone-reftext', refText.trim());
    } catch {
      /* ignore */
    }
    speech.chooseSpeaker('');
    speech.setEngine('clone');
    toast('已切换到声纹克隆朗读，正在合成试听（首次加载模型约 20–30 秒）…', 'info');
    preview();
  };

  const switchToSystem = () => {
    speech.setEngine('system');
    toast('已切回系统语音', 'info');
  };

  const refreshCloneStatus = async (): Promise<void> => {
    try {
      const st = await api().voiceCloneStatus();
      setCloneStatus(st);
      if (st.refText) setRefText((cur) => cur || st.refText || '');
      if (st.available)
        toast(st.refReady ? '声纹克隆引擎已就绪' : '声纹克隆引擎已就绪，请选择参考音频', 'success');
      else toast('还没有检测到声纹克隆运行环境', 'info');
    } catch {
      toast('检查声纹克隆运行环境失败', 'error');
    }
  };

  const installCloneRuntime = async (): Promise<void> => {
    try {
      const r = await api().voiceCloneOpenInstaller();
      if (!r.ok) {
        toast(`无法打开安装窗口：${r.error || '未知错误'}`, 'error');
        return;
      }
      toast('已打开安装窗口：请按窗口提示等待安装完成，然后回来点「刷新状态」', 'info');
    } catch (e: any) {
      toast(`无法打开安装窗口：${String(e?.message || e)}`, 'error');
    }
  };

  return (
    <Modal
      open={open}
      wide
      className="qj-speech-settings-modal"
      title="朗读声音设置"
      subtitle="选择声线和语气，调整中英文朗读速度"
      icon={<SlidersHorizontal size={18} />}
      onClose={() => {
        speech.stop();
        onClose();
      }}
      footer={
        <>
          <button
            type="button"
            className="btn ghost sm"
            onClick={resetTone}
            title="把音调、语速、音量恢复为 1.00"
          >
            <RotateCcw size={13} /> 恢复默认语气
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              speech.stop();
              onClose();
            }}
          >
            关闭
          </button>
        </>
      }
    >
      {!speech.supported && (
        <div className="qj-sst-note warn">
          当前系统不支持语音朗读（speechSynthesis 不可用），下面的设置能保存但无法试听。
        </div>
      )}

      {speech.engine === 'clone' && (
        <div className="qj-sst-engine-on">
          <Sparkles size={14} />
          <span>
            正在使用{' '}
            <b>
              {speakers.find(([id]) => id === speech.speaker)?.[1] ||
                cloneStatus?.castProfiles?.find((p) => p.id === speech.speaker)?.name ||
                speech.speaker ||
                '我的原声'}
            </b>{' '}
            · 本地合成
          </span>
          <button type="button" className="btn sm" onClick={switchToSystem}>
            切回系统语音
          </button>
        </div>
      )}

      <section className="qj-sst-section"><div className="z-row"><input className="input" style={{flex:1}} value={example} aria-label="自定义试听" onChange={e=>Example(e.target.value)}/><button className="btn primary" onClick={()=>speech.speak(example)}>试听当前声音</button><button className="btn" onClick={speech.stop}>停止</button></div>
       <details className="pro42" style={{marginTop:10}}><summary>术语读音与显存管理</summary><textarea className="input" rows={4} placeholder={'每行一项，例如 β=贝塔 或 SQL=艾斯丘艾尔'} defaultValue={localStorage.getItem('z3.lexicon')||''} onChange={e=>localStorage.setItem('z3.lexicon',e.target.value)}/>
       <label>闲置后释放语音模型 <select className="select" defaultValue={localStorage.getItem('z3.idle')??10} onChange={e=>localStorage.setItem('z3.idle',e.target.value)}>{[5,10,20,30,0].map(n=><option key={n} value={n}>{n?n+' 分钟':'常驻'}</option>)}</select></label> 下次合成起生效。近期音频只缓存在内存中。</details></section>
      <div className="pro42">
      {cloneStatus&&!cloneStatus.available&&<p className="note30">声音资源与运行环境分开安装。请先到设置 → 运行环境安装声纹克隆，再安装预设包。使用预设无需录制个人声音。</p>}
      {cloneStatus?.available && (
        <section className="qj-sst-section">
          <div className="qj-sst-h">
            <AudioLines size={15} />
            本地声线
          </div>
          <div className="z-row" style={{ marginBottom: 10 }}>
            {(cloneStatus.castProfiles?.length
              ? ['全部', '我的原声', '本地扩展', '英文']
              : ['全部', '我的原声', '英文']
            ).map((k) => (
              <button className={'btn sm ' + (group === k ? 'primary' : '')} key={k} onClick={() => Group(k)}>
                {k}
              </button>
            ))}
          </div>
          <div className="voice-grid">
            {[
              ...speakers.slice(0, 1),
              ...(cloneStatus.castProfiles || []).map((p): [string, string, string] => [p.id, p.name, p.desc]),
              ...speakers.slice(1),
            ]
              .filter(
                ([id]) =>
                  group === '全部' ||
                  group === (!id ? '我的原声' : id.includes('_') ? '英文' : '本地扩展'),
              )
              .map(([id, name, desc]) => {
                const active = speech.engine === 'clone' && speech.speaker === id;
                const customProfile = cloneStatus.castProfiles?.find((p) => p.id === id);
                return (
                  <button
                    key={id}
                    disabled={
                      !id
                        ? !cloneStatus.refReady
                        : id.includes('_')
                          ? !cloneStatus.voiceBank
                          : !cloneStatus.cast?.includes(id)
                    }
                    type="button"
                    data-voice={id || 'original'}
                    data-voice-kind={customProfile ? 'custom' : undefined}
                    aria-pressed={active}
                    className={classNames('qj-sst-preset', active && 'active')}
                    onClick={() => {
                      speech.chooseSpeaker(id);
                      speech.setBilingual(true);
                      speech.setEngine('clone');
                    }}
                  >
                    <span className="voice-icon" aria-hidden="true">
                      <AudioLines size={18} />
                    </span>
                    <span className="qj-sst-preset-name">
                      {active ? '✓ ' : ''}
                      {name}
                    </span>
                    <span className="qj-sst-preset-desc">
                      {!id && !cloneStatus.refReady
                        ? '待录制'
                        : id && (id.includes('_') ? !cloneStatus.voiceBank : !cloneStatus.cast?.includes(id))
                          ? '未安装'
                          : desc +
                            (cloneStatus.trained?.includes(id)
                              ? ' · 微调'
                              : customProfile?.fixed
                                ? ' · 固定'
                                : '')}
                    </span>
                  </button>
                );
              })}
          </div>
          {(() => {
            const activeCast = cloneStatus.castProfiles?.find((p) => p.id === speech.speaker);
            if (speech.engine !== 'clone' || !activeCast || (!activeCast.hasAlternate && !activeCast.trained)) {
              return null;
            }
            return (
              <div className="express-panel">
                <b>参考声线</b>
                {activeCast.trained && (
                  <label title="按声线记住选择，关闭后可对照基础版本声音">
                    <input
                      type="checkbox"
                      checked={localStorage.getItem('zs.adapt.' + speech.speaker) !== 'off'}
                      onChange={(e) => {
                        speech.stop();
                        localStorage.setItem('zs.adapt.' + speech.speaker, e.target.checked ? 'on' : 'off');
                        refreshTraining((v) => v + 1);
                      }}
                    />{' '}
                    本地微调
                  </label>
                )}
                {activeCast.hasAlternate && (
                  <div className="seg">
                    {[false, true].map((alt) => (
                      <button
                        type="button"
                        key={String(alt)}
                        aria-pressed={speech.alternate === alt}
                        className={speech.alternate === alt ? 'active' : ''}
                        onClick={() => speech.setAlternateVoice(speech.speaker, alt)}
                      >
                        {!alt ? '日常对话' : activeCast.alternateLabel || '变体声线'}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  className="btn sm"
                  type="button"
                  onClick={() => speech.speak('今天，我们一起学习新的知识。')}
                >
                  试听此声线
                </button>
              </div>
            );
          })()}
          <div className="qj-sst-note">
            {cloneStatus.castReady ? '本地扩展声线由用户自行安装的本地参考音频合成；' : ''}
            切换声线不会替换「我的原声」。请仅使用本人声音或已获明确授权的音频素材。
          </div>
          {speech.engine === 'clone' &&
            !cloneStatus.castProfiles?.find((p) => p.id === speech.speaker)?.fixed && (
            <div className="express-panel">
              <label>
                <input
                  type="checkbox"
                  checked={speech.expressive}
                  onChange={(e) => speech.toggleExpression(e.target.checked)}
                />{' '}
                上下文语调
              </label>
              <span>中英文 · 在本机分析前后句</span>
              <select
                className="select"
                aria-label="情绪强度"
                style={{ width: 110 }}
                disabled={!speech.expressive}
                value={speech.strength}
                onChange={(e) => speech.setStrength(+e.target.value)}
              >
                <option value={0.55}>轻微</option>
                <option value={1}>自然</option>
                <option value={1.3}>鲜明</option>
              </select>
              {speech.status !== 'idle' && speech.mood && (
                <span role="status">
                  当前 ·{' '}
                  {
                    (
                      {
                        bright: '欣喜',
                        warm: '安慰',
                        urgent: '急切',
                        soft: '低落',
                        curious: '好奇',
                        neutral: '平叙',
                        explain: '讲解',
                      } as Record<string, string>
                    )[speech.mood]
                  }
                </span>
              )}
              <button
                className="btn sm"
                onClick={() => speech.speak('她兴奋地笑了。我们终于到了。她失落地低下了头。我们终于到了。')}
              >
                中文对比
              </button>
              <button
                className="btn sm"
                onClick={() =>
                  speech.speak(
                    'She cheered. It was all over. Tears were rolling down her cheeks. It was all over.',
                  )
                }
              >
                英文对比
              </button>
            </div>
          )}
          <button
            type="button"
            className="btn sm"
            onClick={() => speech.speak('今天我们来看看，为什么月亮这么亮？')}
          >
            中文试听
          </button>{' '}
          <button
            type="button"
            className="btn sm"
            onClick={() => speech.speak("Why does the moon look so bright? Let's take a closer look.")}
          >
            英文短句
          </button>{' '}
          <button type="button" className="btn sm ghost" onClick={speech.stop}>
            停止
          </button>
        </section>
      )}
      </div>
      <section className="qj-sst-section">
        <div className="qj-sst-h">
          <Volume2 size={15} />
          中英文朗读与基础设置
        </div>
        {speech.engine === 'clone' ? (
          <label className="z-row" style={{ marginBottom: 12, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={speech.bilingual}
              onChange={(e) => speech.setBilingual(e.target.checked)}
            />
            {speech.speaker ? '中英文共用所选声线' : '中英文共用我的克隆音色'}
          </label>
        ) : cloneStatus?.refReady && cloneStatus.available ? (
          <button
            type="button"
            className="btn sm pro42"
            onClick={() => {
              speech.setBilingual(true);
              speech.setEngine('clone');
            }}
          >
            启用中英文声纹克隆
          </button>
        ) : null}
        <div className="qj-sst-row">
          <label className="qj-sst-field grow">
            <span>{speech.engine === 'clone' && speech.bilingual ? '备用英文音色' : '英文音色'}</span>
            <select
              aria-label="英文音色"
              className="select qj-sst-select"
              value={speech.englishVoice}
              onChange={(e) => speech.chooseEnglish(e.target.value)}
            >
              <option value="">自动匹配{nativeAuto ? ' · ' + nativeAuto : ''}</option>
              {speech.englishNames.map((v) => (
                <option key={v} value={'win:' + v}>
                  {v}
                </option>
              ))}
              {englishOptions.map((v) => (
                <option key={v.uri} value={v.uri}>
                  {voiceLabel(v.name)} · {v.lang}
                </option>
              ))}
            </select>
          </label>
          <label className="qj-sst-field">
            <span>英文语速 {speech.englishRate.toFixed(2)}×</span>
            <input
              type="range"
              min=".6"
              max="1.5"
              step=".01"
              value={speech.englishRate}
              onChange={(e) => speech.changeEnglishRate(+e.target.value)}
            />
          </label>
          <button
            className="btn sm"
            onClick={() => speech.speak('The derivative measures the rate of change. Let us look at an example.')}
          >
            <Play size={14} />
            英文试听
          </button>
        </div>
        <div className="qj-sst-note">
          {speech.engine === 'clone' && speech.bilingual
            ? speech.speaker
              ? '已启用本地预设。英文语速可单独调整。'
              : '中英文使用同一段声音参考。混读时自动识别英文词组，按整句安排停顿。克隆失败时才使用备用系统语音。'
            : '英文自动使用本机英语音色。中文按下方设置朗读。'}
          <div className="z-row" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn sm"
              onClick={() =>
                speech.speak('今天我们学习 the rate of change，也就是变化率。How fast is it changing?')
              }
            >
              <Play size={14} />
              中英混读试听
            </button>
            {speech.status !== 'idle' && (
              <button className="btn sm" onClick={speech.stop}>
                <Square size={13} />
                停止试听
              </button>
            )}
            <button
              className="btn sm ghost"
              onClick={() => speech.changeEnglishRate(speech.bilingual && speech.engine === 'clone' ? 0.9 : 1)}
            >
              推荐语速 {speech.bilingual && speech.engine === 'clone' ? '0.9' : '1.0'}×
            </button>
          </div>
        </div>
      </section>
      <section className="qj-sst-section">
        <div className="qj-sst-h">
          <Volume2 size={15} /> <span>音色与语气</span>
        </div>
        <div className="qj-sst-row">
          <label className="qj-sst-field grow">
            <span>
              {speech.engine === 'clone' ? '备用' : ''}音色（系统语音，共 {voiceOptions.length} 个）
            </span>
            <select
              className="select qj-sst-select"
              value={speech.voiceUri}
              onChange={(e) => speech.setVoiceUri(e.target.value)}
              aria-label="朗读音色"
            >
              <option value="">自动匹配语音（按文本语言）</option>
              {voiceOptions.map((v) => (
                <option key={v.uri} value={v.uri}>
                  {voiceLabel(v.name)} · {v.lang}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn primary qj-sst-preview"
            onClick={preview}
            title="用当前音色和语气试听一句话"
          >
            <Play size={14} /> 试听
          </button>
          <button type="button" className="btn qj-sst-preview" onClick={() => speech.stop()} title="停止试听">
            <Square size={13} /> 停止
          </button>
        </div>
        <div className="qj-sst-hint">
          本机可用的「音色」就是 Windows 提供的系统语音；不同电脑装的语言包/语音包不同，列表也会不同。
        </div>

        <div className="qj-sst-tone-head">
          <div className="qj-sst-sub">语气风格 · 同时调整音调、中英语速和音量</div>
          <span className="qj-sst-tone-current">
            音调 {speech.pitch.toFixed(2)}× · 语速 {speech.rate.toFixed(2)}× · 音量{' '}
            {Math.round(speech.volume * 100)}%
          </span>
        </div>
        <div className="qj-sst-presets">
          {TONE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={classNames('qj-sst-preset', toneEqualsPreset(p, speech) && 'active')}
              onClick={() => applyPreset(p.id)}
              title={p.desc}
            >
              <span className="qj-sst-preset-name">{p.name}</span>
              <span className="qj-sst-preset-desc">{p.desc}</span>
            </button>
          ))}
        </div>

        <div className="qj-sst-sliders">
          <label className="qj-sst-slider">
            <span className="qj-sst-slider-label">
              音调 <b>{speech.pitch.toFixed(2)}×</b>
            </span>
            <span className="qj-sst-slider-ends">
              <i>低沉 0.50</i>
              <i>高亢 2.00</i>
            </span>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.01}
              value={speech.pitch}
              onChange={(e) => speech.setPitch(Number(e.target.value))}
              aria-label="音调"
            />
          </label>
          <label className="qj-sst-slider">
            <span className="qj-sst-slider-label">
              语速 <b>{speech.rate.toFixed(2)}×</b>
            </span>
            <span className="qj-sst-slider-ends">
              <i>慢 0.50</i>
              <i>快 2.00</i>
            </span>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.01}
              value={speech.rate}
              onChange={(e) => speech.setRate(Number(e.target.value))}
              aria-label="语速"
            />
          </label>
          <label className="qj-sst-slider">
            <span className="qj-sst-slider-label">
              音量 <b>{Math.round(speech.volume * 100)}%</b>
            </span>
            <span className="qj-sst-slider-ends">
              <i>轻 0</i>
              <i>满 100</i>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={speech.volume}
              onChange={(e) => speech.setVolume(Number(e.target.value))}
              aria-label="音量"
            />
          </label>
        </div>
      </section>

      <section className="qj-sst-section pro42">
        <div className="qj-sst-h">
          <AudioLines size={15} /> <span>从音频学习音色与语气</span>
        </div>
        <div className="qj-sst-hint">
          上传一段别人朗读的音频（10–20 秒清晰人声最好），软件会分析它的<b>音高、语速、音量、语调起伏</b>
          ，再自动把系统语音调到接近的语气，并尽量挑一个音色相近的系统语音。
          <br />
          <b>说明：</b>这不是声纹克隆——系统语音无法复制原声的声音；它只能分析声音特征并映射到系统 TTS 的音调 /
          语速 / 音量。
        </div>

        <div className="qj-sst-audio-row">
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.aac"
            className="qj-sst-file"
            onChange={(e) => {
              const f = e.target.files && e.target.files[0] ? e.target.files[0] : null;
              void pickAudio(f);
              e.target.value = '';
            }}
          />
          <button type="button" className="btn primary" onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> 选择参考音频…
          </button>
          <span className="qj-sst-file-name">
            {analysis?.fileName ? (
              <>
                <FileAudio size={13} /> {analysis.fileName}
              </>
            ) : (
              '支持 mp3 / wav / m4a / flac / ogg 等'
            )}
          </span>
        </div>

        {analysis?.loading && <div className="qj-sst-loading">正在分析音频的音高、语速和起伏…</div>}
        {analysis?.error && <div className="qj-sst-note error">分析失败：{analysis.error}</div>}

        {analysis?.result && (
          <div className="qj-sst-analysis">
            <ul className="qj-sst-analysis-list">
              {analysis.result.summary.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
            <div className="qj-sst-analysis-suggest">
              推荐设置：音调 <b>{analysis.result.suggestion.pitch.toFixed(2)}×</b> · 语速{' '}
              <b>{analysis.result.suggestion.rate.toFixed(2)}×</b> · 音量{' '}
              <b>{Math.round(analysis.result.suggestion.volume * 100)}%</b>
              {suggestedVoiceName ? (
                <>
                  {' '}
                  · 音色建议 <b>{voiceLabel(suggestedVoiceName)}</b>
                </>
              ) : null}
            </div>
            <div className="qj-sst-analysis-actions">
              <button type="button" className="btn primary" onClick={applySuggestion}>
                <Check size={14} /> 套用推荐设置并试听
              </button>
              <button type="button" className="btn" onClick={() => saveProfile(true)}>
                保存为已保存声音
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="qj-sst-section pro42">
        <div className="qj-sst-h">
          <Sparkles size={15} /> <span>声纹克隆（本地 AI · 实验）</span>
        </div>
        <div className="qj-sst-hint">
          用参考音频的<b>音色</b>来朗读：运行 F5-TTS 语音克隆模型（PyTorch + CUDA
          显卡加速，完全离线、不上传音频）。第一次合成会加载模型（约 20–30 秒），之后每句约几秒。
          <br />
          <b>和上面的区别：</b>
          上面的「从音频学习语气」只是把系统语音的音调/语速/音量调到接近；这里的「声纹克隆」是真正的语音克隆模型，会学习参考音频的音色来合成新的话。
          <br />
          克隆模式下音色由参考音频决定，音调滑块不生效。中文和英文分别调速，音量设置共用。
        </div>
        <div className={classNames('qj-sst-clone-status', cloneStatus?.available ? 'ok' : 'no')}>
          <span className="qj-sst-clone-dot" />
          {cloneStatus === null
            ? '正在检查本机声纹克隆运行环境…'
            : cloneStatus.available
              ? cloneStatus.refReady
                ? `克隆引擎已就绪 · 参考音频：${cloneStatus.refName || '已保存'}`
                : '克隆引擎已就绪 · 还需要选择参考音频并填写参考文本'
              : '这台电脑还没有安装声纹克隆运行环境（voice-runtime）'}
          <button
            type="button"
            className="btn ghost sm qj-sst-clone-refresh"
            onClick={() => void refreshCloneStatus()}
            title="重新检查声纹克隆运行环境"
          >
            刷新状态
          </button>
        </div>
        {cloneStatus && !cloneStatus.available && (
          <>
            <div className="qj-sst-note">
              声纹克隆的运行环境不在便携版里。点下面的「安装声纹克隆运行环境…」会打开一个安装窗口，按窗口提示等待完成即可（需要这台电脑已安装{' '}
              <b>Python 3.11–3.13</b>、NVIDIA 显卡和网络；约 6.5 GB，首次合成还会下载约 1.3 GB
              模型）。装好后回来点「刷新状态」。
              <br />
              也可以向发送者要 <code>Z-study-voice-clone-setup.zip</code>，运行里面的{' '}
              <code>install-voice-clone.cmd</code>。
            </div>
            <div className="qj-sst-analysis-actions">
              <button type="button" className="btn primary" onClick={() => void installCloneRuntime()}>
                <Upload size={14} /> 安装声纹克隆运行环境…
              </button>
            </div>
          </>
        )}

        <div className="qj-sst-clone-grid">
          <label className="qj-sst-field grow">
            <span>参考音频（选上面「选择参考音频…」的文件即可，最多用前 15 秒）</span>
            <div className="qj-sst-clone-refname">
              <FileAudio size={13} />
              {analysis?.fileName || cloneStatus?.refName || '尚未选择参考音频'}
            </div>
          </label>
          <label className="qj-sst-field grow">
            <span>参考文本（这段音频里说的话，越准确克隆越像）</span>
            <input
              className="input qj-sst-input"
              value={refText}
              onChange={(e) => persistRefText(e.target.value)}
              placeholder="例如：大家好，欢迎来到今天的学习时间。阅读是一件让人安静下来的事情……"
              spellCheck={false}
            />
          </label>
        </div>
        {cloneError && <div className="qj-sst-note error">声纹克隆出错：{cloneError}</div>}
        <div className="qj-sst-analysis-actions">
          <button type="button" className="btn" onClick={() => void saveCloneRef()} disabled={cloneBusy}>
            {cloneBusy ? <LoaderCircle size={14} className="qj-spin" /> : <Check size={14} />}
            {cloneBusy ? '正在保存参考音频…' : '保存为声纹参考'}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => void enableCloneAndPreview()}
            disabled={cloneBusy || !cloneStatus?.available}
            title="切换到声纹克隆朗读并用上面的参考音频试听"
          >
            <Sparkles size={14} /> 启用声纹克隆并试听
          </button>
        </div>
      </section>

      <section className="qj-sst-section">
        <div className="qj-sst-h">
          <SlidersHorizontal size={15} /> <span>已保存声音</span>
        </div>
        <div className="qj-sst-save-row">
          <input
            className="input qj-sst-name"
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            placeholder="给当前这套音色 + 语气起个名字，如「英语课文·温柔」"
            maxLength={30}
            spellCheck={false}
          />
          <button type="button" className="btn" onClick={() => saveProfile(false)}>
            保存当前设置
          </button>
        </div>
        {profiles.length === 0 ? (
          <div className="qj-sst-profiles-empty">
            还没有保存的声音。调好之后起个名字点「保存当前设置」，以后一键就能切回来。
          </div>
        ) : (
          <div className="qj-sst-profiles">
            {profiles.map((p) => {
              const v = voiceOptions.find((x) => x.uri === p.voiceUri);
              return (
                <div key={p.id} className="qj-sst-profile">
                  <div className="qj-sst-profile-main">
                    <div className="qj-sst-profile-name">
                      {p.name}
                      {p.fromAudio && <span className="qj-sst-badge">音频学来的</span>}
                    </div>
                    <div className="qj-sst-profile-meta">
                      {p.engine === 'clone'
                        ? speakers.find(([id]) => id === p.speaker)?.[1]
                        : v
                          ? voiceLabel(v.name)
                          : '自动音色'}{' '}
                      · 音调 {p.pitch.toFixed(2)}× · 语速 {p.rate.toFixed(2)}× · 音量 {Math.round(p.volume * 100)}
                      %
                    </div>
                  </div>
                  <button type="button" className="btn sm primary" onClick={() => applyProfile(p)}>
                    应用
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => removeProfile(p.id)}
                    title="删除这个声音"
                    aria-label="删除这个声音"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </Modal>
  );
}
