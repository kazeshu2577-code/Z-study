/* Z-study · 崩溃捕获、脱敏日志轮转与一键诊断包导出 */
'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const MAX_LOG_BYTES = 2 * 1024 * 1024; // 2 MB cap per log file (max 4 MB total with .prev)

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Strip API keys, bearer tokens, and local OS username paths from any diagnostic text.
 */
function sanitizeText(input, extraHomeDir = '') {
  let out = String(input == null ? '' : input);
  const homes = [extraHomeDir, os.homedir()].filter(Boolean);
  for (const home of homes) {
    out = out.replace(new RegExp(escapeRegExp(home), 'gi'), '<HOME>');
    const fwd = home.replace(/\\/g, '/');
    if (fwd !== home) {
      out = out.replace(new RegExp(escapeRegExp(fwd), 'gi'), '<HOME>');
    }
  }
  // Redact Windows / macOS / Linux home user path patterns
  out = out.replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/\s"']+/gi, '$1<USER>');
  out = out.replace(/(\/(?:Users|home)\/)[^/\s"']+/g, '$1<USER>');
  // Redact API keys, bearer tokens, and query secrets
  out = out.replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]');
  out = out.replace(/\bsk-[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_KEY]');
  out = out.replace(/(api[_-]?key["'\s:=]+)[^\s"',;&}]+/gi, '$1[REDACTED]');
  out = out.replace(/(authorization["'\s:=]+)[^\r\n"',;}]+/gi, '$1[REDACTED]');
  return out;
}

function createDiagnostics({
  USERDATA,
  maxBytes = MAX_LOG_BYTES,
  getAppInfo,
  getDisplays,
  getRuntimeStatus,
  getCompanionSummary,
}) {
  const logsDir = path.join(USERDATA, 'logs');
  const logFile = path.join(logsDir, 'zstudy.log');
  const prevFile = path.join(logsDir, 'zstudy.prev.log');

  function rotateIfNeeded() {
    try {
      if (!fs.existsSync(logFile)) return;
      const st = fs.statSync(logFile);
      if (st.size >= maxBytes) {
        if (fs.existsSync(prevFile)) fs.unlinkSync(prevFile);
        fs.renameSync(logFile, prevFile);
      }
    } catch {
      /* ignore rotation failure */
    }
  }

  function writeLog(level, source, message, detail = '') {
    try {
      fs.mkdirSync(logsDir, { recursive: true });
      rotateIfNeeded();
      const ts = new Date().toISOString();
      const head = `[${ts}] [${String(level || 'INFO').toUpperCase()}] [${source || 'app'}] ${sanitizeText(message)}`;
      const body = detail ? `\n  ${sanitizeText(detail).replace(/\r?\n/g, '\n  ')}` : '';
      fs.appendFileSync(logFile, head + body + '\n', 'utf8');
    } catch {
      /* never throw from diagnostics logger */
    }
  }

  function installGlobalHooks(app) {
    process.on('uncaughtException', (err) => {
      writeLog('ERROR', 'main:uncaughtException', err?.message || String(err), err?.stack || '');
    });
    process.on('unhandledRejection', (reason) => {
      const msg = reason instanceof Error ? reason.message : String(reason);
      const stack = reason instanceof Error ? reason.stack || '' : '';
      writeLog('ERROR', 'main:unhandledRejection', msg, stack);
    });
    if (app && typeof app.on === 'function') {
      app.on('render-process-gone', (_event, _wc, details) => {
        writeLog(
          'ERROR',
          'electron:render-gone',
          `reason=${details?.reason || 'unknown'} exitCode=${details?.exitCode ?? ''}`,
        );
      });
      app.on('child-process-gone', (_event, details) => {
        writeLog(
          'WARN',
          'electron:child-gone',
          `type=${details?.type || 'unknown'} reason=${details?.reason || ''} exitCode=${details?.exitCode ?? ''}`,
        );
      });
    }
  }

  function collectSystemInfo() {
    const info = typeof getAppInfo === 'function' ? getAppInfo() : {};
    const displays = typeof getDisplays === 'function' ? getDisplays() : [];
    const runtime = typeof getRuntimeStatus === 'function' ? getRuntimeStatus() : null;
    const companion = typeof getCompanionSummary === 'function' ? getCompanionSummary() : null;

    return {
      generatedAt: new Date().toISOString(),
      privacyNote: '本诊断包仅包含系统环境、组件状态与脱敏日志，不含笔记正文、电子书或任何 API 密钥。',
      app: {
        version: info.appVersion || 'unknown',
        packaged: !!info.isPackaged,
        graphicsMode: info.graphicsMode || 'auto',
        hardwareAccelerated: info.hardwareAccelerated !== false,
        sqlitePrimary: !!info.sqlitePrimary,
      },
      environment: {
        platform: process.platform,
        release: os.release(),
        arch: process.arch,
        electron: process.versions.electron || '',
        node: process.versions.node || '',
        chrome: process.versions.chrome || '',
        cpuCount: os.cpus().length,
        totalMemGB: Number((os.totalmem() / (1024 ** 3)).toFixed(2)),
        freeMemGB: Number((os.freemem() / (1024 ** 3)).toFixed(2)),
      },
      displays,
      runtime,
      companion,
    };
  }

  async function buildDiagnosticsZip(destPath) {
    const JSZip = require('jszip');
    const zip = new JSZip();
    const sysInfo = collectSystemInfo();
    zip.file('system-info.json', sanitizeText(JSON.stringify(sysInfo, null, 2)));

    if (fs.existsSync(logFile)) {
      const content = await fsp.readFile(logFile, 'utf8');
      zip.file('logs/zstudy.log', sanitizeText(content));
    } else {
      zip.file('logs/zstudy.log', 'No errors recorded yet.\n');
    }
    if (fs.existsSync(prevFile)) {
      const prevContent = await fsp.readFile(prevFile, 'utf8');
      zip.file('logs/zstudy.prev.log', sanitizeText(prevContent));
    }

    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    await fsp.mkdir(path.dirname(destPath), { recursive: true });
    await fsp.writeFile(destPath, buf);
    return { ok: true, path: destPath, size: buf.length };
  }

  async function exportWithDialog({ app, dialog, getWindow }) {
    const now = new Date();
    const stamp =
      String(now.getFullYear()) +
      String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0');

    let targetPath =
      !app?.isPackaged && process.env.ZS_TEST && process.env.QJ_DIAG_SAVE
        ? process.env.QJ_DIAG_SAVE
        : '';

    if (!targetPath) {
      const res = await dialog.showSaveDialog(getWindow ? getWindow() : undefined, {
        title: '导出脱敏诊断日志（不含笔记与密钥）',
        defaultPath: path.join(app.getPath('desktop'), `Z-study-诊断日志-${stamp}.zip`),
        filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
      });
      if (res.canceled || !res.filePath) return { canceled: true, ok: false };
      targetPath = res.filePath;
    }

    writeLog('INFO', 'diagnostics', 'Exported sanitized diagnostics bundle');
    return buildDiagnosticsZip(targetPath);
  }

  return {
    logFile,
    prevFile,
    writeLog,
    installGlobalHooks,
    collectSystemInfo,
    buildDiagnosticsZip,
    exportWithDialog,
  };
}

module.exports = { sanitizeText, createDiagnostics };
