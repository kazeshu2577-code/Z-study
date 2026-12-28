import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  FileCheck2,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  Info,
  Loader2,
  School,
} from 'lucide-react';
import type { Course } from '../../types';
import { courseWeekLabel, overlapWeeksText } from '../../lib/logic';
import { useApp } from '../../state/store';
import { api } from '../../lib/api';
import { Field, Modal, Segmented, classNames } from '../../components/ui';
import {
  analyzeImportConflicts,
  copyToClipboard,
  coursesToCsv,
  coursesToJson,
  CSV_COLUMN_HINT,
  downloadText,
  exportFileName,
  parseImportText,
  templateCsv,
  templateJson,
  type ActualFormat,
  type ImportFormat,
} from './courseIO';
import { dayLabel, periodRangeText, safeCourseColor } from './timetableUtils';
import { parseJwSchedule, type PeriodTime } from './jwImport';

export interface ImportExportModalProps {
  courses: Course[];
  periodsCount: number;
  totalWeeks: number;
  onClose: () => void;
  onImport: (
    items: Course[],
    meta: { skipped: number; maxWeek: number; format: ActualFormat; autoPeriods?: PeriodTime[] },
  ) => void;
}

type TabKey = 'import' | 'export';

/** 读取系统剪贴板的 HTML + 纯文本（优先浏览器 Clipboard API，兼容 Electron 主进程 clipboard 读不到的情况） */
async function readClipboardContent(): Promise<{ text: string; html: string }> {
  try {
    const items = await navigator.clipboard.read();
    let text = '';
    let html = '';
    for (const item of items) {
      if (item.types.includes('text/html')) {
        html += await (await item.getType('text/html')).text();
      }
      if (item.types.includes('text/plain')) {
        text += await (await item.getType('text/plain')).text();
      }
    }
    if (text || html) return { text, html };
  } catch {
    /* 继续尝试 readText / 主进程 */
  }
  try {
    const t = await navigator.clipboard.readText();
    if (t) return { text: t, html: '' };
  } catch {
    /* 继续尝试主进程 */
  }
  try {
    const c = await api().readClipboard();
    return { text: c?.text || '', html: c?.html || '' };
  } catch {
    return { text: '', html: '' };
  }
}

interface PreviewState {
  format: ActualFormat;
  courses: Course[];
  maxWeek: number;
  sourceName: string;
  /** 教务系统行标题里识别出的节次时间：确认导入时一并写回课表设置 */
  periodTimes?: PeriodTime[];
}

export default function ImportExportModal({
  courses,
  periodsCount,
  totalWeeks,
  onClose,
  onImport,
}: ImportExportModalProps) {
  const toast = useApp((s) => s.toast);
  const [tab, setTab] = useState<TabKey>('import');

  /* 导入状态 */
  const [text, setText] = useState('');
  const [format, setFormat] = useState<ImportFormat>('auto');
  const [fileName, setFileName] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [choice, setChoice] = useState<'keep' | 'skip'>('keep');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [jwBusy, setJwBusy] = useState(false);
  const [jwMsg, setJwMsg] = useState('');
  const [jwWarnings, setJwWarnings] = useState<string[]>([]);

  /* 导出状态 */
  const [copied, setCopied] = useState<'json' | 'csv' | null>(null);

  const hasCourses = courses.length > 0;

  const resetParse = () => {
    setPreview(null);
    setErrors([]);
    setChoice('keep');
  };

  /* ---------- 导入：文件 / 示例 / 解析 ---------- */

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.json')) setFormat('json');
      else if (lower.endsWith('.csv')) setFormat('csv');
      setFileName(file.name);
      setText(content);
      resetParse();
      if (content.trim() === '') {
        setErrors(['文件内容为空，请检查所选文件。']);
      }
    } catch (err) {
      setFileName(file.name);
      setPreview(null);
      setErrors([`读取文件失败：${err instanceof Error ? err.message : '未知错误'}。可以尝试复制文件内容后直接粘贴。`]);
    }
  };

  const handleTextChange = (value: string) => {
    setText(value);
    resetParse();
  };

  const handleFormatChange = (value: ImportFormat) => {
    setFormat(value);
    resetParse();
  };

  /* ---------- 从教务系统导入：读取浏览器 Ctrl+C 复制的课表表格 ---------- */
  const handleJwRead = async () => {
    if (jwBusy) return;
    setJwBusy(true);
    setJwMsg('');
    try {
      const clip = await readClipboardContent();
      const html = clip.html || '';
      const text = clip.text || '';
      if (!html.trim() && !text.trim()) {
        setJwMsg('剪贴板是空的：先在浏览器教务系统课表页面按 Ctrl+A 全选 → Ctrl+C 复制。');
        return;
      }
      const res = parseJwSchedule(html, text, { totalWeeks });
      setJwWarnings(res.warnings);
      if (!res.courses.length) {
        setJwMsg(res.warnings[0] || '没有识别出课表。');
        return;
      }
      setErrors([]);
      setChoice('keep');
      const maxWeek = res.courses.reduce((m, c) => Math.max(m, c.weeksEnd), 0);
      setPreview({
        format: 'jw',
        courses: res.courses,
        maxWeek,
        sourceName: '教务系统（剪贴板）',
        periodTimes: res.periodTimes,
      });
      setJwMsg(`识别到 ${res.courses.length} 门课程${res.periodTimes.length ? `、${res.periodTimes.length} 个节次时间` : ''}${res.warnings.length ? `（有 ${res.warnings.length} 条提醒，见预览）` : ''}`);
    } catch (e) {
      setJwMsg(`读取剪贴板失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setJwBusy(false);
    }
  };

  const fillSample = (kind: 'csv' | 'json') => {
    setFormat(kind === 'csv' ? 'csv' : 'json');
    setFileName('');
    setText(kind === 'csv' ? templateCsv() : templateJson());
    resetParse();
  };

  const handleParse = () => {
    const result = parseImportText(text, {
      format,
      filename: fileName,
      periodsCount,
      takenIds: courses.map((c) => c.id),
    });
    if (result.errors.length > 0) {
      setErrors(result.errors);
      setPreview(null);
      return;
    }
    setErrors([]);
    setChoice('keep');
    setPreview({
      format: result.format,
      courses: result.courses,
      maxWeek: result.maxWeek,
      sourceName: fileName || '粘贴内容',
    });
  };

  const backToEdit = () => {
    setPreview(null);
    setChoice('keep');
  };

  /* ---------- 冲突分析 / 导入数量 ---------- */

  const conflictItems = useMemo(
    () => (preview ? analyzeImportConflicts(preview.courses, courses) : []),
    [preview, courses],
  );
  const conflictIds = useMemo(() => new Set(conflictItems.map((i) => i.course.id)), [conflictItems]);

  const toImport = useMemo(() => {
    if (!preview) return [];
    return choice === 'skip' ? preview.courses.filter((c) => !conflictIds.has(c.id)) : preview.courses;
  }, [preview, choice, conflictIds]);

  const skipped = preview ? preview.courses.length - toImport.length : 0;
  const importMaxWeek = toImport.reduce((m, c) => Math.max(m, c.weeksEnd), 0);

  const handleConfirmImport = () => {
    if (!preview || toImport.length === 0) return;
    onImport(toImport, { skipped, maxWeek: importMaxWeek, format: preview.format, autoPeriods: preview.periodTimes });
  };

  /* ---------- 导出 ---------- */

  const handleDownloadJson = () => {
    if (!hasCourses) return;
    downloadText(exportFileName('json'), coursesToJson(courses), 'application/json;charset=utf-8');
    toast('已开始下载 JSON 文件（包含全部课程）', 'success');
  };

  const handleDownloadCsv = () => {
    if (!hasCourses) return;
    // 加 BOM，便于 Excel / WPS 正确识别 UTF-8 中文
    downloadText(exportFileName('csv'), `\uFEFF${coursesToCsv(courses)}`, 'text/csv;charset=utf-8');
    toast('已开始下载 CSV 文件（包含全部课程）', 'success');
  };

  const handleCopy = async (kind: 'json' | 'csv') => {
    if (!hasCourses) return;
    const content = kind === 'json' ? coursesToJson(courses) : coursesToCsv(courses);
    const ok = await copyToClipboard(content);
    if (ok) {
      setCopied(kind);
      toast(`已复制 ${kind.toUpperCase()} 到剪贴板`, 'success');
      window.setTimeout(() => {
        setCopied((current) => (current === kind ? null : current));
      }, 1800);
    } else {
      toast('复制失败，请使用下载按钮保存文件', 'error');
    }
  };

  const handleTemplateCsv = () => {
    downloadText('Z-study 课表-示例模板.csv', `\uFEFF${templateCsv()}`, 'text/csv;charset=utf-8');
    toast('已开始下载 CSV 示例模板', 'success');
  };

  const handleTemplateJson = () => {
    downloadText('Z-study 课表-示例模板.json', templateJson(), 'application/json;charset=utf-8');
    toast('已开始下载 JSON 示例模板', 'success');
  };

  /* ---------- 渲染 ---------- */

  const footer =
    tab === 'export' ? (
      <button type="button" className="btn" onClick={onClose}>
        关闭
      </button>
    ) : preview ? (
      <>
        <button type="button" className="btn ghost" onClick={backToEdit}>
          <ArrowLeft size={14} /> 返回修改
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={toImport.length === 0}
          onClick={handleConfirmImport}
          title={toImport.length === 0 ? '没有可导入的课程' : `导入 ${toImport.length} 门课程`}
        >
          <CheckCircle2 size={14} /> 确认导入 {toImport.length} 门
        </button>
      </>
    ) : (
      <>
        <button type="button" className="btn ghost" onClick={onClose}>
          取消
        </button>
        <button type="button" className="btn primary" onClick={handleParse}>
          <FileCheck2 size={14} /> 解析并预览
        </button>
      </>
    );

  return (
    <Modal
      open
      wide
      title="导入 / 导出课程"
      subtitle="支持 JSON 与 CSV；导入前自动校验字段并检测时间冲突"
      icon={<ArrowDownUp size={17} />}
      onClose={onClose}
      footer={footer}
    >
      <div className="tt-ie-tabs">
        <Segmented<TabKey>
          value={tab}
          options={[
            { value: 'import', label: '导入课程' },
            { value: 'export', label: '导出课程' },
          ]}
          onChange={(v) => setTab(v)}
        />
        <span className="tt-ie-meta">
          当前课表共 <b>{courses.length}</b> 门课程 · {periodsCount} 节 · {totalWeeks} 周
        </span>
      </div>

      {tab === 'import' && !preview && (
        <div className="tt-ie-body">
          <div className="tt-jw-box">
            <div className="tt-jw-head">
              <School size={15} />
              <b>从浏览器教务系统导入</b>
              <span className="badge accent">新</span>
            </div>
            <div className="tt-jw-steps">
              1. 在浏览器打开教务系统的「我的课表 / 周课表」页面（能看到星期一到星期日的表格）→ 按 <kbd>Ctrl</kbd>+<kbd>A</kbd> 全选，再 <kbd>Ctrl</kbd>+<kbd>C</kbd> 复制。
              <br />
              2. 回到这里点下面按钮 → 读取剪贴板里的表格，解析成课程 → 预览确认后导入。
            </div>
            <div className="tt-jw-actions">
              <button type="button" className="btn primary" onClick={() => void handleJwRead()} disabled={jwBusy}>
                {jwBusy ? <Loader2 size={14} className="qj-spin" /> : <ClipboardPaste size={14} />}
                {jwBusy ? '正在读取剪贴板…' : '读取剪贴板并识别课表'}
              </button>
              {jwMsg && <span className="tt-jw-msg">{jwMsg}</span>}
            </div>
            <div className="tt-jw-note">
              各学校教务系统格式差异较大，这里是按「星期列 + 节次行」的通用表格做的启发式解析；识别不准的课可在导入后点卡片修改。当前只支持表格型课表页（不支持图片 / PDF 截图）。
            </div>
          </div>
          <div className="tt-file-row">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="tt-file-input"
              onChange={handleFileChange}
              aria-label="选择 JSON 或 CSV 文件"
            />
            <button type="button" className="btn" onClick={() => fileInputRef.current?.click()}>
              <FolderOpen size={14} /> 选择文件
            </button>
            <span className="tt-file-name">
              {fileName ? (
                <>
                  <FileCheck2 size={13} /> {fileName}
                </>
              ) : (
                <span className="muted">支持 .json / .csv 文件</span>
              )}
            </span>
            <div className="grow" />
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => fillSample('csv')}
              title="在下方文本框中填入一段 CSV 示例"
            >
              <FileSpreadsheet size={13} /> 填入 CSV 示例
            </button>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => fillSample('json')}
              title="在下方文本框中填入一段 JSON 示例"
            >
              <FileJson size={13} /> 填入 JSON 示例
            </button>
          </div>

          <Field label="① 选择文件，或直接粘贴 JSON / CSV 内容">
            <textarea
              className="textarea tt-import-text"
              value={text}
              onChange={(e) => handleTextChange(e.target.value)}
              placeholder={'在此粘贴 JSON 或 CSV 内容…\n\n也可以点击上方「选择文件」「填入 CSV 示例」「填入 JSON 示例」。'}
              spellCheck={false}
              rows={10}
              aria-label="导入内容"
            />
          </Field>

          <div className="tt-format-row">
            <span className="small muted">解析格式</span>
            <Segmented<ImportFormat>
              value={format}
              options={[
                { value: 'auto', label: '自动识别', title: '根据文件名或内容自动判断 JSON / CSV' },
                { value: 'json', label: 'JSON' },
                { value: 'csv', label: 'CSV' },
              ]}
              onChange={handleFormatChange}
            />
            <span className="hint">自动识别：.json 或以 [ / {'{'} 开头按 JSON；其余按 CSV。</span>
          </div>

          {errors.length > 0 && (
            <div className="notice danger tt-import-errors">
              <AlertTriangle size={16} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <div>
                <b>解析失败，发现 {errors.length} 处问题：</b>
                <ul className="tt-error-list">
                  {errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
                <div className="tt-error-tip">请修正后重新点击「解析并预览」；也可以下载示例模板对照格式。</div>
              </div>
            </div>
          )}

          <div className="tt-format-help">
            <div className="tt-format-help-title">
              <Info size={13} /> 格式说明
            </div>
            <div>
              <b>JSON：</b>课程数组 <code>Course[]</code> 或 <code>{'{ "courses": [...] }'}</code>。字段：
              <code>name</code>（必填）、<code>teacher</code>、<code>location</code>、<code>day</code>（1–7）、
              <code>startPeriod</code>、<code>endPeriod</code>、<code>weeksStart</code>、<code>weeksEnd</code>、
              <code>parity</code>（all / odd / even）、<code>color</code>（#RRGGBB，缺省随机色板）、<code>note</code>。
              id 可省略，导入时会重新生成；也兼容中文键名（课程名、星期、开始节…）。
            </div>
            <div>
              <b>CSV：</b>列顺序为 <code>{CSV_COLUMN_HINT}</code>；首行可为表头（按列名匹配），也可省略表头；
              支持带引号字段（含逗号、换行，双引号写作 <code>""</code>）。颜色留空时自动取色板色。
            </div>
            <details className="tt-details">
              <summary>查看示例（CSV / JSON）</summary>
              <div className="tt-example-grid">
                <div>
                  <div className="tt-example-label">
                    <FileSpreadsheet size={12} /> CSV 示例
                  </div>
                  <pre className="tt-code">{templateCsv().trimEnd()}</pre>
                </div>
                <div>
                  <div className="tt-example-label">
                    <FileJson size={12} /> JSON 示例
                  </div>
                  <pre className="tt-code">{templateJson()}</pre>
                </div>
              </div>
            </details>
          </div>
        </div>
      )}

      {tab === 'import' && preview && (
        <div className="tt-ie-body tt-preview">
          <div className="tt-preview-head">
            <span className="tt-preview-ok">
              <CheckCircle2 size={18} />
            </span>
            <div className="grow">
              <div className="tt-preview-title">
                解析成功：共 <b>{preview.courses.length}</b> 门课程
              </div>
              <div className="muted small">
                格式：{preview.format === 'json' ? 'JSON' : preview.format === 'jw' ? '教务系统课表' : 'CSV'} · 来源：{preview.sourceName}
                {preview.maxWeek > 0 ? ` · 最大周次：第 ${preview.maxWeek} 周` : ''}
              </div>
            </div>
            <span className="badge accent">{preview.format === 'json' ? 'JSON' : preview.format === 'jw' ? '教务系统' : 'CSV'}</span>
          </div>

          {preview.format === 'jw' && jwWarnings.length > 0 && (
            <div className="notice warn tt-notice" style={{ marginTop: 10 }}>
              <AlertTriangle size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <div>
                <b>解析提醒（{jwWarnings.length} 条）：</b>
                <ul className="tt-error-list">
                  {jwWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {preview.format === 'jw' && (preview.periodTimes?.length ?? 0) > 0 && (
            <div className="notice tt-notice" style={{ marginTop: 10 }}>
              <Info size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <div>
                已从教务系统课表识别到 <b>{preview.periodTimes!.length}</b> 个节次的上下课时间（如 第
                {preview.periodTimes![0].index} 节 {preview.periodTimes![0].start}–{preview.periodTimes![0].end}）；
                确认导入后会一并更新「课表设置」里的节次时间，时间表会自动按你们学校的时间显示。
              </div>
            </div>
          )}

          {conflictItems.length > 0 ? (
            <>
              <div className="notice warn tt-notice" style={{ marginTop: 12 }}>
                <AlertTriangle size={16} style={{ flex: '0 0 auto', marginTop: 2 }} />
                <div>
                  检测到 <b>{conflictItems.length}</b> 门导入课程与现有课表（或本次导入的其他课程）时间冲突。请选择处理方式：
                </div>
              </div>

              <div className="tt-import-choice" role="radiogroup" aria-label="冲突处理方式">
                <label className={classNames('tt-radio-card', choice === 'keep' && 'active')}>
                  <input
                    type="radio"
                    name="tt-import-choice"
                    checked={choice === 'keep'}
                    onChange={() => setChoice('keep')}
                  />
                  <div>
                    <b>全部保留（导入 {preview.courses.length} 门）</b>
                    <span>冲突课程一并导入；与现有课程在同一时段并存显示，可稍后手动调整时间或删除。</span>
                  </div>
                </label>
                <label className={classNames('tt-radio-card', choice === 'skip' && 'active')}>
                  <input
                    type="radio"
                    name="tt-import-choice"
                    checked={choice === 'skip'}
                    onChange={() => setChoice('skip')}
                  />
                  <div>
                    <b>跳过冲突的（导入 {preview.courses.length - conflictItems.length} 门）</b>
                    <span>只导入不冲突的课程；跳过 {conflictItems.length} 门冲突课程（含与本次导入其他课程冲突的）。</span>
                  </div>
                </label>
              </div>

              <div className="tt-import-conflict-list">
                {conflictItems.map((item) => {
                  const c = item.course;
                  const willSkip = choice === 'skip';
                  return (
                    <div
                      key={c.id}
                      className={classNames('tt-import-conflict', willSkip && 'will-skip')}
                    >
                      <div className="tt-import-conflict-head">
                        <span className="tt-dot-lg" style={{ background: safeCourseColor(c.color) }} />
                        <b>{c.name}</b>
                        <span className="muted small">
                          {dayLabel(c.day)} · {periodRangeText(c.startPeriod, c.endPeriod)} · {courseWeekLabel(c)}
                        </span>
                        {willSkip && <span className="badge danger">将跳过</span>}
                      </div>
                      <ul className="tt-import-conflict-sub">
                        {item.conflicts.map(({ conflict, source }, i) => (
                          <li key={`${conflict.other.id}-${i}`}>
                            与{source === 'existing' ? '现有课程' : '本次导入的课程'}「<b>{conflict.other.name}</b>」冲突：
                            重叠节次 <b>{periodRangeText(conflict.periodStart, conflict.periodEnd)}</b> · 重叠周次{' '}
                            <b>{overlapWeeksText(conflict)}</b>
                            {conflict.other.location ? ` · 教室 ${conflict.other.location}` : ''}
                            {conflict.other.day ? ` · ${dayLabel(conflict.other.day)}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>

              {toImport.length === 0 && (
                <div className="notice danger tt-notice" style={{ marginTop: 10 }}>
                  <AlertTriangle size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
                  <div>
                    当前选择「跳过冲突的」后没有可导入的课程。可切换为「全部保留」，或点击「返回修改」调整导入内容。
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="notice accent tt-notice" style={{ marginTop: 12 }}>
              <CheckCircle2 size={16} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <div>未检测到与现有课表冲突的课程，可以放心导入。</div>
            </div>
          )}

          <div className="tt-preview-section-title">
            导入预览
            <span className="muted small">
              （共 {preview.courses.length} 门
              {choice === 'skip' && skipped > 0 ? `，将跳过 ${skipped} 门` : ''}
              {skipped > 0 && choice === 'keep' ? `，其中 ${conflictItems.length} 门冲突` : ''}）
            </span>
          </div>
          <div className="tt-preview-list">
            {preview.courses.map((c) => {
              const isConflict = conflictIds.has(c.id);
              const willSkip = choice === 'skip' && isConflict;
              return (
                <div
                  key={c.id}
                  className={classNames('tt-preview-item', isConflict && 'is-conflict', willSkip && 'will-skip')}
                >
                  <span className="tt-dot-lg" style={{ background: safeCourseColor(c.color) }} />
                  <div className="grow">
                    <div className="tt-preview-item-name">
                      <span className="ellipsis">{c.name}</span>
                      {isConflict && <span className="badge warn">冲突</span>}
                      {willSkip && <span className="badge danger">将跳过</span>}
                      {!isConflict && <span className="badge ok">可导入</span>}
                    </div>
                    <div className="muted small ellipsis">
                      {[c.teacher, c.location].filter(Boolean).join(' · ') || '未填写教师 / 地点'} · {dayLabel(c.day)}{' '}
                      {periodRangeText(c.startPeriod, c.endPeriod)} · {courseWeekLabel(c)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {choice === 'keep' && conflictItems.length > 0 && (
            <div className="hint tt-preview-footnote">
              选择「全部保留」后，冲突课程会与现有课程并排显示；导入后可在课表中点击对应卡片编辑时间或删除。
            </div>
          )}
          <div className="hint tt-preview-footnote">
            导入后课程会追加到当前课表（不覆盖已有课程），id 自动重新生成；若导入课程的最大周次超过当前总周数（{totalWeeks} 周），会自动扩展学期总周数。
          </div>
        </div>
      )}

      {tab === 'export' && (
        <div className="tt-ie-body">
          {!hasCourses && (
            <div className="notice tt-notice" style={{ marginBottom: 12 }}>
              <Info size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <div>当前课表还没有课程，暂时无法导出；可以先到「导入课程」导入，或在课表中新增课程。</div>
            </div>
          )}
          <div className="tt-export-grid">
            <div className="card tt-export-card">
              <h4>
                <FileJson size={16} /> JSON
              </h4>
              <p>
                完整课程数据（<code>Course[]</code>），保留颜色、备注、单双周与周次范围；适合备份、迁移，或手动编辑后再导入。
              </p>
              <div className="tt-export-actions">
                <button type="button" className="btn sm" disabled={!hasCourses} onClick={handleDownloadJson}>
                  <Download size={13} /> 下载 JSON
                </button>
                <button type="button" className="btn sm ghost" disabled={!hasCourses} onClick={() => void handleCopy('json')}>
                  {copied === 'json' ? <Check size={13} /> : <Copy size={13} />} {copied === 'json' ? '已复制' : '复制 JSON'}
                </button>
              </div>
            </div>

            <div className="card tt-export-card">
              <h4>
                <FileSpreadsheet size={16} /> CSV
              </h4>
              <p>
                表格格式，共 11 列：课程名、教师、地点、星期、开始节、结束节、起始周、结束周、单双周、颜色、备注。可用 Excel / WPS
                打开编辑；支持带引号字段（含逗号、换行）。
              </p>
              <div className="tt-export-actions">
                <button type="button" className="btn sm" disabled={!hasCourses} onClick={handleDownloadCsv}>
                  <Download size={13} /> 下载 CSV
                </button>
                <button type="button" className="btn sm ghost" disabled={!hasCourses} onClick={() => void handleCopy('csv')}>
                  {copied === 'csv' ? <Check size={13} /> : <Copy size={13} />} {copied === 'csv' ? '已复制' : '复制 CSV'}
                </button>
              </div>
            </div>

            <div className="card tt-export-card tt-export-template">
              <div className="grow">
                <h4>
                  <FileDown size={16} /> 示例模板
                </h4>
                <p>
                  不确定格式？下载示例文件，按同样结构填写后从「导入课程」选择文件或粘贴内容。CSV 模板包含带引号逗号的备注示例，JSON
                  模板为纯课程数组。
                </p>
              </div>
              <div className="tt-export-actions">
                <button type="button" className="btn sm" onClick={handleTemplateCsv}>
                  <FileSpreadsheet size={13} /> 下载 CSV 模板
                </button>
                <button type="button" className="btn sm" onClick={handleTemplateJson}>
                  <FileJson size={13} /> 下载 JSON 模板
                </button>
              </div>
            </div>
          </div>

          <div className="notice tt-notice" style={{ marginTop: 12 }}>
            <Info size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
            <div>
              导出始终包含全部 <b>{courses.length}</b> 门课程（不受当前查看周次影响），按星期、节次排序。下载会交给浏览器保存到默认下载目录；也可以复制后粘贴到别处。若把导出的文件再次导入同一份课表，重复课程会被识别为冲突，可选择「跳过冲突的」。
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
