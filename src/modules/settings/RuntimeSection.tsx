/* 设置 · 运行环境（v1.1）：占用统计、组件自检、一键清理；缺什么会标出来并提示安装入口 */

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api, type RuntimeStats } from '../../lib/api';
import { useApp } from '../../state/store';
import { SettingsSection } from './controls';
import { formatBytes, errText } from './helpers';

export default function RuntimeSection() {
  const toast = useApp((s) => s.toast);
  const [device, setDevice] = useState('auto');
  useEffect(() => {
    void api().ocrDevice().then(setDevice);
  }, []);
  const [stats, setStats] = useState<RuntimeStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleared, setCleared] = useState<number | null>(null);
  const [openingInstaller, setOpeningInstaller] = useState<string | null>(null);

  const load = useCallback(
    async (force = false) => {
      setBusy(true);
      try {
        setStats(await api().runtimeStats(force));
      } catch (e) {
        toast(`读取运行环境占用失败：${errText(e)}`, 'error');
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );

  /* 只有真正滚动到「运行环境」分区时才扫描占用：打开设置页面不再触发 9GB 目录统计 */
  useEffect(() => {
    const el = document.getElementById('qj-sec-runtime');
    if (!el || typeof IntersectionObserver === 'undefined') {
      void load();
      return undefined;
    }
    let started = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!started && entries.some((e) => e.isIntersecting)) {
          started = true;
          io.disconnect();
          void load();
        }
      },
      { rootMargin: '160px', threshold: 0.01 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [load]);

  const doCleanup = async (scope: 'temp' | 'ocr' = 'temp') => {
    if (
      scope === 'ocr' &&
      !window.confirm(
        '清除全部 OCR 结果、整书分页缓存和旧笔记的公式恢复记录？未应用的恢复预览可能无法找回。已保存的笔记原文不受影响。',
      )
    )
      return;
    if (cleaning) return;
    setCleaning(true);
    try {
      const res = await api().runtimeCleanup(scope);
      setCleared(res.freed);
      toast(`已清理${scope === 'ocr' ? 'OCR 结果' : '临时文件'}，释放 ${formatBytes(res.freed)}`, 'success');
      await load(true);
    } catch (e) {
      toast(`清理失败：${errText(e)}`, 'error');
    } finally {
      setCleaning(false);
    }
  };

  const openDir = async (key: string) => {
    try {
      const ok = await api().runtimeOpen(key);
      if (!ok) toast('未能打开这个目录', 'warning');
    } catch (e) {
      toast(`打开目录失败：${errText(e)}`, 'error');
    }
  };

  const openVoiceInstaller = async (repair = false) => {
    if (openingInstaller) return;
    setOpeningInstaller('voiceClone');
    try {
      const res = await api().voiceCloneOpenInstaller(repair);
      if (!res.ok) {
        toast(`打开声纹克隆安装窗口失败：${res.error || '未知错误'}`, 'error');
        return;
      }
      if (res.alreadyInstalled) toast('声纹克隆运行环境已经安装，无需重复安装', 'info');
      else toast('已打开声纹克隆安装窗口：按窗口提示装完，再回来点「重新检测」', 'info');
    } catch (e) {
      toast(`打开声纹克隆安装窗口失败：${errText(e)}`, 'error');
    } finally {
      setOpeningInstaller(null);
    }
  };

  const openOcrInstaller = async (mode: 'math' | 'rapid') => {
    if (openingInstaller) return;
    setOpeningInstaller(mode);
    try {
      const res = await api().ocrRuntimeOpenInstaller(mode);
      if (!res.ok) {
        toast(`打开 OCR 安装窗口失败：${res.error || '未知错误'}`, 'error');
        return;
      }
      const label = mode === 'math' ? 'Pix2Text 高精度 OCR' : 'RapidOCR';
      toast(`已打开 ${label} 安装窗口：按窗口提示装完，再回来点「重新检测」`, 'info');
    } catch (e) {
      toast(`打开 OCR 安装窗口失败：${errText(e)}`, 'error');
    } finally {
      setOpeningInstaller(null);
    }
  };

  const missing = stats
    ? stats.components.filter((c) => !c.ok && !['dshFrames', 'voicePacks'].includes(c.key))
    : [];
  const total = stats ? stats.items.find((i) => i.key === 'voiceRuntime')?.size || 0 : 0;

  return (
    <SettingsSection
      id="runtime"
      icon={<HardDrive size={17} />}
      title="运行环境"
      desc="声纹克隆、公式 OCR 等大体积运行环境占了多少空间、缺什么、能清什么，都在这里"
    >
      <div className="card pad qj-card">
        <div className="qj-card-head">
          <div>
            <div className="qj-card-title">
              <HardDrive size={15} /> 本机运行环境
            </div>
            <div className="qj-card-desc">
              <strong>分享 4.0</strong>
              　便携版自带多语言语义模型。克隆朗读需在接收电脑安装本机引擎，首次联网下载模型。预设需另装声音资源包，无需先录制原声。私人声纹与学习资料不会随程序发送。打算使用个人原声时，再选择参考音频并填写文本。
            </div>
            <div className="qj-card-desc">
              声纹克隆（F5-TTS）与高精度公式 OCR（Pix2Text）用到的模型、Python 环境都放在
              <code> %APPDATA%\Z-study-v1.3.0\voice-runtime </code>
              。这里可以看占用、检测缺失组件、清理临时文件与 OCR 缓存 （不会动你的笔记、电子书和壁纸素材）。
            </div>
          </div>
          <button type="button" className="btn sm" onClick={() => void load(true)} disabled={busy}>
            {busy ? <Loader2 size={13} className="qj-spin" /> : <RefreshCw size={13} />} 重新检测
          </button>
        </div>

        {!stats ? (
          <div className="qj-runtime-loading">
            <Loader2 size={15} className="qj-spin" /> 正在统计运行环境占用…（首次扫描大目录约需 10
            秒，之后会记住结果）
          </div>
        ) : (
          <>
            {missing.length > 0 ? (
              <div className="notice warn tt-notice qj-runtime-missing">
                <AlertTriangle size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
                <div>
                  <b>检测到 {missing.length} 个可选运行环境未安装：</b>
                  {missing.map((m) => (
                    <div key={m.key} className="qj-runtime-missing-line">
                      · {m.label} —— {m.detail}
                    </div>
                  ))}
                  <div className="qj-runtime-missing-tip">
                    缺什么装什么：点下方对应组件的「安装…」按钮会打开安装窗口，按提示等待完成，再点右上角「重新检测」。
                    安装需要电脑上已有 Python 3.11–3.13（下载链接见各组件；安装时勾选 Add python.exe to
                    PATH）。不装也能用，会自动回退到系统语音 / RapidOCR / Windows OCR。
                  </div>
                </div>
              </div>
            ) : (
              <div className="notice accent tt-notice qj-runtime-ok">
                <CheckCircle2 size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
                <div>已检测到克隆引擎、语义模型、语调依赖和 OCR 组件。扩展声线与壁纸缓存均可选。</div>
              </div>
            )}

            <div className="qj-runtime-components">
              {stats.components.map((c) => {
                const optional = ['dshFrames', 'voicePacks'].includes(c.key);
                const busy =
                  openingInstaller === c.key ||
                  (c.key === 'mathOcr' && openingInstaller === 'math') ||
                  (c.key === 'rapidOcr' && openingInstaller === 'rapid');
                return (
                  <div
                    key={c.key}
                    className={`qj-runtime-comp ${c.ok ? 'ok' : optional ? 'optional' : 'missing'}`}
                  >
                    <span className="qj-runtime-comp-ico">
                      {c.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                    </span>
                    <div className="grow">
                      <div className="qj-runtime-comp-name">
                        {c.label}
                        <span className={`badge ${c.ok ? 'ok' : optional ? '' : 'warn'}`}>
                          {c.ok ? '可用' : optional ? '可选' : '未安装'}
                        </span>
                      </div>
                      <div className="qj-runtime-comp-detail">{c.detail}</div>
                      {c.ok && ['voiceClone', 'mathOcr'].includes(c.key) && (
                        <button
                          type="button"
                          className="btn sm ghost"
                          onClick={async () => {
                            try {
                              if (await api().removeRuntime(c.key)) await load(true);
                            } catch (e) {
                              toast(errText(e), 'error');
                            }
                          }}
                        >
                          移除本机环境…
                        </button>
                      )}

                      {!c.ok && c.key === 'voiceClone' && (
                        <div className="qj-runtime-comp-actions">
                          <button
                            type="button"
                            className="btn sm primary"
                            disabled={!!openingInstaller}
                            onClick={() => void openVoiceInstaller()}
                          >
                            {busy ? <Loader2 size={13} className="qj-spin" /> : <Download size={13} />}{' '}
                            安装声纹克隆…
                          </button>
                          <a
                            className="qj-runtime-link"
                            href="https://www.python.org/downloads/windows/"
                            target="_blank"
                            rel="noreferrer"
                          >
                            Python 下载 <ExternalLink size={11} />
                          </a>
                        </div>
                      )}

                      {!c.ok &&
                        c.key === 'prosody' &&
                        stats.components.some((x) => x.key === 'voiceClone' && x.ok) && (
                          <div className="qj-runtime-comp-actions">
                            <button
                              type="button"
                              className="btn sm primary"
                              disabled={!!openingInstaller}
                              onClick={() => void openVoiceInstaller(true)}
                            >
                              <Download size={13} /> 补装语调依赖…
                            </button>
                          </div>
                        )}
                      {!c.ok && c.key === 'mathOcr' && (
                        <div className="qj-runtime-comp-actions">
                          <button
                            type="button"
                            className="btn sm primary"
                            disabled={!!openingInstaller}
                            onClick={() => void openOcrInstaller('math')}
                          >
                            {busy ? <Loader2 size={13} className="qj-spin" /> : <Download size={13} />} 安装
                            Pix2Text…
                          </button>
                          <a
                            className="qj-runtime-link"
                            href="https://www.python.org/downloads/windows/"
                            target="_blank"
                            rel="noreferrer"
                          >
                            Python 下载 <ExternalLink size={11} />
                          </a>
                          <a
                            className="qj-runtime-link"
                            href="https://pypi.org/project/pix2text/"
                            target="_blank"
                            rel="noreferrer"
                          >
                            Pix2Text（PyPI） <ExternalLink size={11} />
                          </a>
                        </div>
                      )}

                      {!c.ok && c.key === 'rapidOcr' && (
                        <div className="qj-runtime-comp-actions">
                          <button
                            type="button"
                            className="btn sm primary"
                            disabled={!!openingInstaller}
                            onClick={() => void openOcrInstaller('rapid')}
                          >
                            {busy ? <Loader2 size={13} className="qj-spin" /> : <Download size={13} />} 安装
                            RapidOCR…
                          </button>
                          <a
                            className="qj-runtime-link"
                            href="https://www.python.org/downloads/windows/"
                            target="_blank"
                            rel="noreferrer"
                          >
                            Python 下载 <ExternalLink size={11} />
                          </a>
                          <a
                            className="qj-runtime-link"
                            href="https://pypi.org/project/rapidocr-onnxruntime/"
                            target="_blank"
                            rel="noreferrer"
                          >
                            RapidOCR（PyPI） <ExternalLink size={11} />
                          </a>
                        </div>
                      )}

                      {c.key === 'dshFrames' && (
                        <div className="qj-runtime-comp-actions">
                          <span className="qj-runtime-nodl">无需下载 · 不是运行环境</span>
                          <button
                            type="button"
                            className="btn sm ghost"
                            onClick={() => void openDir('dshFrames')}
                          >
                            <FolderOpen size={13} /> 打开抓帧缓存目录
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="qj-runtime-total">
              <ShieldCheck size={14} /> 运行环境共占用 <b>{formatBytes(total)}</b>（含声纹克隆 + OCR 环境 +
              模型缓存）
            </div>

            <div className="qj-runtime-items">
              {stats.items.map((it) => (
                <div key={it.key} className="qj-runtime-item">
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="qj-runtime-item-label">{it.label}</div>
                    <div className="qj-runtime-item-path" title={it.path}>
                      {it.path}
                    </div>
                  </div>
                  <span className="qj-runtime-item-size">{formatBytes(it.size)}</span>
                  <button
                    type="button"
                    className="btn sm ghost"
                    onClick={() => void openDir(it.key)}
                    title="打开这个目录"
                  >
                    <FolderOpen size={13} /> 打开
                  </button>
                </div>
              ))}
            </div>

            <label className="z-row">
              公式识别设备
              <select
                className="input"
                style={{ width: 196 }}
                value={device}
                onChange={(e) => void api().ocrDevice(e.target.value).then(setDevice)}
              >
                <option value="auto">自动 · 优先可用 CUDA</option>
                <option value="cpu">仅 CPU</option>
              </select>
              <small>下次加载识别引擎生效。需 PyTorch 和 ONNX 均支持 CUDA，否则使用 CPU。</small>
            </label>
            <div className="qj-runtime-clean">
              <div>
                <b>分开清理</b>
                <span>
                  {' '}
                  临时文件与识别结果共 {formatBytes(stats.cleanable)}
                  。清理临时文件会保留已缓存的整书识别结果和公式恢复记录。
                </span>
                {cleared != null && (
                  <span className="qj-runtime-cleared"> 上次释放 {formatBytes(cleared)}。</span>
                )}
              </div>
              <button type="button" className="btn sm" onClick={() => void doCleanup()} disabled={cleaning}>
                {cleaning ? <Loader2 size={13} className="qj-spin" /> : <Trash2 size={13} />}
                {cleaning ? '正在清理…' : '清理临时文件'}
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={cleaning}
                onClick={() => void doCleanup('ocr')}
              >
                清除 OCR 结果…
              </button>
            </div>
          </>
        )}
      </div>
    </SettingsSection>
  );
}
