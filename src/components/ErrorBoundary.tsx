import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, FileArchive, FolderOpen, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  componentStack: string;
  exportMsg: string;
  exporting: boolean;
}

/**
 * Global renderer safety net so unexpected React exceptions show a calm recovery card
 * instead of a blank white screen, with one-click sanitized diagnostics export.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = {
    error: null,
    componentStack: '',
    exportMsg: '',
    exporting: false,
  };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const stack = info.componentStack || '';
    this.setState({ componentStack: stack });
    try {
      window.qj?.reportError?.({
        source: 'renderer:ErrorBoundary',
        message: error?.message || String(error),
        detail: [error?.stack || '', stack].filter(Boolean).join('\n--- Component Stack ---\n'),
      });
    } catch {
      /* ignore IPC failure during crash */
    }
  }

  handleExport = async () => {
    if (this.state.exporting) return;
    this.setState({ exporting: true, exportMsg: '' });
    try {
      const res = await window.qj?.exportDiagnostics?.();
      if (!res || res.canceled) {
        this.setState({ exporting: false });
        return;
      }
      this.setState({
        exporting: false,
        exportMsg: res.ok ? `已导出脱敏诊断包：${res.path}` : `导出失败：${res.error || '未知错误'}`,
      });
    } catch (e) {
      this.setState({
        exporting: false,
        exportMsg: `导出失败：${e instanceof Error ? e.message : String(e)}`,
      });
    }
  };

  render() {
    const { error, componentStack, exportMsg, exporting } = this.state;
    if (!error) return this.props.children;

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: 'var(--bg, #f4f2ec)',
          color: 'var(--ink, #1e2430)',
          fontFamily: 'var(--font-sans, system-ui, sans-serif)',
        }}
      >
        <div
          style={{
            maxWidth: 540,
            width: '100%',
            padding: '24px 26px',
            borderRadius: 16,
            background: 'var(--surface, #ffffff)',
            border: '1px solid var(--line, #dbe2ea)',
            boxShadow: '0 12px 36px rgba(18, 32, 60, 0.12)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#c2410c' }}>
            <AlertTriangle size={20} />
            <strong style={{ fontSize: 16 }}>界面遇到了一点意外</strong>
          </div>
          <p style={{ margin: '10px 0 16px', fontSize: 13, lineHeight: 1.65, color: 'var(--ink-2, #4b5563)' }}>
            你的笔记、电子书和学习数据保存在本机 SQLite 数据库中，不会因本次界面异常丢失。
            你可以先尝试刷新界面；如果问题重复出现，可导出脱敏诊断日志用于排查（不含笔记正文与 API 密钥）。
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn primary"
              onClick={() => window.location.reload()}
            >
              <RotateCcw size={14} /> 重新加载界面
            </button>
            <button
              type="button"
              className="btn"
              disabled={exporting}
              onClick={() => void this.handleExport()}
            >
              <FileArchive size={14} /> {exporting ? '正在导出…' : '导出脱敏诊断日志'}
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => void window.qj?.openDataDir?.()}
            >
              <FolderOpen size={14} /> 打开数据目录
            </button>
          </div>

          {exportMsg && (
            <div
              style={{
                marginTop: 12,
                padding: '8px 10px',
                borderRadius: 8,
                fontSize: 12,
                background: 'var(--surface-2, #f3f6fa)',
              }}
            >
              {exportMsg}
            </div>
          )}

          <details style={{ marginTop: 14, fontSize: 12, color: 'var(--ink-2, #64748b)' }}>
            <summary style={{ cursor: 'pointer' }}>查看技术错误详情</summary>
            <pre
              style={{
                marginTop: 8,
                padding: 10,
                borderRadius: 8,
                overflow: 'auto',
                maxHeight: 180,
                background: 'var(--surface-2, #f3f6fa)',
                fontSize: 11,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {error.message}
              {componentStack ? `\n${componentStack}` : ''}
            </pre>
          </details>
        </div>
      </div>
    );
  }
}
