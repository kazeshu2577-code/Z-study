'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process'),
  { app, nativeImage } = require('electron');
module.exports = function ocrService({
  USERDATA,
  BOOKS_DIR,
  library,
  config,
  voiceRuntimeDir,
  voiceRuntimePython,
  releaseVoice,
}) {
  /* ---------------------------------------------------------------- OCR（扫描版 PDF） */

  /* Windows 10/11 自带 OCR（Windows.Media.Ocr）的 PowerShell 脚本。
   * 放在这里以免打包进 asar 后无法作为脚本文件执行；首次使用时写到用户数据目录。
   * 会遍历本机所有可用的 OCR 语言引擎，取识别文字最多的结果。 */
  const OCR_PS_LINES = [
    'param([Parameter(Mandatory=$true)][string]$ImagePath, [Parameter(Mandatory=$true)][string]$OutputPath)',
    "$ErrorActionPreference = 'Stop'",
    'try {',
    '  Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '  $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]',
    '  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]',
    '  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]',
    '  $null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]',
    '  $ext = [System.WindowsRuntimeSystemExtensions]',
    "  $asTaskGeneric = ($ext.GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]",
    '  function Await($WinRtTask, $ResultType) {',
    '    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)',
    '    $netTask = $asTask.Invoke($null, @($WinRtTask))',
    '    $netTask.Wait(-1) | Out-Null',
    '    $netTask.Result',
    '  }',
    '  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImagePath)) ([Windows.Storage.StorageFile])',
    '  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])',
    '  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])',
    '  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])',
    '  $langs = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages',
    '  $arr = @()',
    '  foreach ($lang in $langs) {',
    '    try {',
    '      $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)',
    '      if ($null -eq $engine) { continue }',
    '      $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])',
    '      $lines = @()',
    '      foreach ($line in $result.Lines) { $lines += $line.Text }',
    '      $text = ($lines -join "`n")',
    '      $arr += [pscustomobject]@{ lang = $lang.LanguageTag; text = $text }',
    '    } catch { }',
    '  }',
    "  if ($arr.Count -eq 0) { throw '没有可用的 OCR 语言引擎（请安装 Windows OCR 语言包）' }",
    '  $json = (@{ results = $arr } | ConvertTo-Json -Depth 5 -Compress)',
    '  [System.IO.File]::WriteAllText($OutputPath, $json, [System.Text.Encoding]::UTF8)',
    "  Write-Output ('OCR_OK ' + $arr.Count)",
    '} catch {',
    "  try { [System.IO.File]::WriteAllText($OutputPath, 'OCR_ERROR: ' + $_.Exception.Message, [System.Text.Encoding]::UTF8) } catch {}",
    "  Write-Output ('OCR_FAIL ' + $_.Exception.Message)",
    '  exit 1',
    '}',
  ];

  let ocrScriptFile = '';
  function getOcrScriptPath() {
    if (ocrScriptFile) return ocrScriptFile;
    const p = path.join(USERDATA, 'ocr-worker.ps1');
    const content = OCR_PS_LINES.join('\r\n');
    try {
      let cur = '';
      try {
        cur = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
      } catch {
        /* 首次写入 */
      }
      if (cur !== content) fs.writeFileSync(p, '\uFEFF' + content, 'utf8');
      ocrScriptFile = p;
    } catch (e) {
      throw new Error('无法准备 OCR 脚本：' + ((e && e.message) || e));
    }
    return ocrScriptFile;
  }

  /** 清理 OCR 结果：去掉中文字符之间多余的空格，合并行内空白 */
  function cleanOcrText(raw) {
    let t = String(raw || '')
      .replace(/\r\n/g, '\n')
      .replace(/^\uFEFF/, '');
    const cjk = '[\\u3000-\\u303f\\u3400-\\u4dbf\\u4e00-\\u9fff\\uff00-\\uffef]';
    const re = new RegExp('(' + cjk + ')[ \\t]+(?=' + cjk + ')', 'g');
    for (let i = 0; i < 4; i += 1) {
      const next = t.replace(re, '$1');
      if (next === t) break;
      t = next;
    }
    // 中文与英文/数字之间也去掉多余单空格（OCR 常给每个汉字加空格）
    t = t
      .replace(/([\u4e00-\u9fff])\s+(?=[A-Za-z0-9])/g, '$1')
      .replace(/([A-Za-z0-9])\s+(?=[\u4e00-\u9fff])/g, '$1');
    return t
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /** 按脚本匹配度为各语言引擎的 OCR 结果打分（英文内容优先用英文引擎，中文优先中文引擎） */
  function ocrScoreFor(lang, text) {
    const l = String(lang || '').toLowerCase();
    const count = (re) => (String(text || '').match(re) || []).length;
    const latin = count(/[A-Za-z]/g);
    const cjk = count(/[\u4e00-\u9fff]/g);
    const kana = count(/[\u3040-\u30ff]/g);
    const hangul = count(/[\uac00-\ud7af]/g);
    const cyrillic = count(/[\u0400-\u04ff]/g);
    if (l.startsWith('en')) return latin * 1.0 + cjk * 0.05;
    if (l.startsWith('zh')) return cjk * 1.0 + latin * 0.25 + kana * 0.05;
    if (l.startsWith('ja')) return (kana + cjk) * 1.0 + latin * 0.15;
    if (l.startsWith('ko')) return hangul * 1.0 + latin * 0.1;
    if (l.startsWith('ru')) return cyrillic * 1.0 + latin * 0.1;
    return (latin + cjk + kana + hangul + cyrillic) * 0.5;
  }

  /** 中文 + 数学符号较多的扫描页 → 用 RapidOCR 再识别一遍（对希腊字母/公式更准） */
  function shouldUseRapidOcr(text) {
    const t = String(text || '');
    const cjk = (t.match(/[\u4e00-\u9fff]/g) || []).length;
    if (cjk < 8) return false;
    return /[=<>≤≥≠≈∞∑∏∫√±×÷∈∉⊂⊃∪∩∂∇→⇒⇔α-ωΑ-Ω^²³]/.test(t);
  }

  /** 找一个真正装有 RapidOCR 的 Python：旧 voice venv（rapidocr_onnxruntime）或 ocr-venv（Pix2Text 附带的 rapidocr 3.9 / 独立安装） */
  function rapidOcrPython() {
    try {
      const rt = voiceRuntimeDir();
      const candidates = [
        {
          py: voiceRuntimePython(),
          pkg: path.join(rt, 'venv', 'Lib', 'site-packages', 'rapidocr_onnxruntime'),
        },
        {
          py: path.join(rt, 'ocr-venv', 'Scripts', 'python.exe'),
          pkg: path.join(rt, 'ocr-venv', 'Lib', 'site-packages', 'rapidocr_onnxruntime'),
        },
        {
          py: path.join(rt, 'ocr-venv', 'Scripts', 'python.exe'),
          pkg: path.join(rt, 'ocr-venv', 'Lib', 'site-packages', 'rapidocr'),
        },
      ];
      for (const c of candidates) {
        if (fs.existsSync(c.py) && fs.existsSync(c.pkg)) return c.py;
      }
    } catch {
      /* ignore */
    }
    return '';
  }

  function rapidOcrAvailable() {
    return !!rapidOcrPython();
  }

  /** 用 voice-runtime 里的 RapidOCR 识别图片；不可用/失败返回 null（调用方回退 Windows OCR 结果） */
  async function rapidOcrImage(imagePath) {
    const py = rapidOcrPython();
    if (!py) return null;
    try {
      const dst = path.join(voiceRuntimeDir(), 'rapid_ocr_worker.py');
      const code = fs.readFileSync(path.join(__dirname, 'rapid_ocr_worker.py'), 'utf8');
      let cur = '';
      try {
        cur = fs.readFileSync(dst, 'utf8');
      } catch {
        /* 首次 */
      }
      if (cur !== code) fs.writeFileSync(dst, code, 'utf8');
      const env = Object.assign({}, process.env, {
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
        NO_PROXY: 'localhost,127.0.0.1',
        no_proxy: 'localhost,127.0.0.1',
      });
      const r = await new Promise((resolve) => {
        execFile(
          py,
          [dst, imagePath],
          { timeout: 180000, windowsHide: true, maxBuffer: 16 * 1024 * 1024, env },
          (err, out, errOut) => {
            resolve({ err, out: String(out || ''), errOut: String(errOut || '') });
          },
        );
      });
      const line = r.out.trim().split(/\r?\n/).filter(Boolean).pop();
      if (!line) return null;
      let data = null;
      try {
        data = JSON.parse(line);
      } catch {
        return null;
      }
      if (!data || data.error || !Array.isArray(data.lines) || !data.lines.length) return null;
      const text = cleanOcrText(data.lines.join('\n'));
      return text || null;
    } catch (e) {
      console.warn('[ocr] rapid ocr failed:', (e && e.message) || e);
      return null;
    }
  }

  const ocrResultCache = new Map();
  const OCR_CACHE_DIR = path.join(USERDATA, 'ocr-cache');
  const noteMath = require('./noteMath.cjs')(
    OCR_CACHE_DIR,
    path.join(USERDATA, 'voice-runtime', 'tmp', 'math-ocr'),
    (md) => cleanOcrText(latexToPlain(md)),
  );
  const pageCache41 = require('./pages41.cjs')(OCR_CACHE_DIR, BOOKS_DIR);
  const batch41 = require('./batch41.cjs')(USERDATA);
  app.on('before-quit', () => batch41.close());

  function ocrCacheFile(hash) {
    return path.join(OCR_CACHE_DIR, hash + '.json');
  }

  function readOcrDiskCache(hash) {
    try {
      const fp = ocrCacheFile(hash);
      if (!fs.existsSync(fp)) return null;
      const c = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (c && typeof c.text === 'string' && c.text) return c;
    } catch {
      /* ignore */
    }
    return null;
  }

  function writeOcrDiskCache(hash, payload) {
    try {
      fs.mkdirSync(OCR_CACHE_DIR, { recursive: true });
      fs.writeFileSync(ocrCacheFile(hash), JSON.stringify(payload), 'utf8');
      library().corpus.ocr(hash, payload);
    } catch {
      /* ignore */
    }
  }

  function searchOcrCache(query) {
    return library().corpus.searchOcr(query);
  }

  /** 把 Pix2Text 输出的 Markdown（含 $...$ LaTeX）转成口语友好的纯文本（配合渲染端的数学朗读规范化） */
  function latexToPlain(md) {
    let s = String(md || '');
    s = s.replace(/\$\$/g, '\n').replace(/\$/g, '');
    s = s.replace(/\\(begin|end)\s*\{[^}]*\}/g, ' ');
    s = s.replace(/\\(?:left|right|big|Big|bigg|Bigg)(?![A-Za-z])/g, ' ');
    const collapse = (c) =>
      /^[A-Za-z ]+$/.test(c) && c.replace(/\s+/g, '').length <= 10 ? c.replace(/\s+/g, '') : c;
    for (let i = 0; i < 8; i += 1) {
      const before = s;
      s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' $2 分之 $1 ');
      s = s.replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, ' $1 次根号 $2 ');
      s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, ' 根号 $1 ');
      s = s.replace(/\\root\s+([^{}]+?)\s*\\of\s*\{([^{}]*)\}/g, ' $1 次根号 $2 ');
      s = s.replace(/\\(?:mathbf|boldsymbol)\s*\{([^{}]*)\}/g, (m, c) => ' ' + collapse(c) + ' ');
      s = s.replace(
        /\\(?:textbf|textit|textrm|emph|text|mathrm|mathit|mathcal|mathbb|operatorname|overline|underline)\s*\{([^{}]*)\}/g,
        ' $1 ',
      );
      if (s === before) break;
    }
    const greek = {
      alpha: 'α',
      beta: 'β',
      gamma: 'γ',
      delta: 'δ',
      epsilon: 'ε',
      varepsilon: 'ε',
      zeta: 'ζ',
      eta: 'η',
      theta: 'θ',
      vartheta: 'θ',
      iota: 'ι',
      kappa: 'κ',
      lambda: 'λ',
      mu: 'μ',
      nu: 'ν',
      xi: 'ξ',
      pi: 'π',
      rho: 'ρ',
      sigma: 'σ',
      tau: 'τ',
      upsilon: 'υ',
      phi: 'φ',
      varphi: 'φ',
      chi: 'χ',
      psi: 'ψ',
      omega: 'ω',
      Gamma: 'Γ',
      Delta: 'Δ',
      Theta: 'Θ',
      Lambda: 'Λ',
      Xi: 'Ξ',
      Pi: 'Π',
      Sigma: 'Σ',
      Phi: 'Φ',
      Psi: 'Ψ',
      Omega: 'Ω',
    };
    s = s.replace(
      /\\(alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega)(?![A-Za-z])/g,
      (m, n) => greek[n] || m,
    );
    const sym = {
      le: '≤',
      leq: '≤',
      ge: '≥',
      geq: '≥',
      ne: '≠',
      neq: '≠',
      approx: '≈',
      equiv: '≡',
      sim: '~',
      propto: '∝',
      infty: '∞',
      pm: '±',
      mp: '∓',
      times: '×',
      cdot: '·',
      div: '÷',
      in: '∈',
      notin: '∉',
      subset: '⊂',
      subseteq: '⊆',
      supset: '⊃',
      supseteq: '⊇',
      cup: '∪',
      cap: '∩',
      emptyset: '∅',
      to: '→',
      rightarrow: '→',
      leftarrow: '←',
      leftrightarrow: '↔',
      Rightarrow: '⇒',
      Leftarrow: '⇐',
      Leftrightarrow: '⇔',
      forall: '∀',
      exists: '∃',
      partial: '∂',
      nabla: '∇',
      sum: '∑',
      prod: '∏',
      int: '∫',
      cdots: '…',
      ldots: '…',
      dots: '…',
      vdots: '⋮',
      ddots: '⋱',
      mid: ' 竖线 ',
      vert: '|',
      lvert: '|',
      rvert: '|',
    };
    s = s.replace(
      /\\(le|leq|ge|geq|ne|neq|approx|equiv|sim|propto|infty|pm|mp|times|cdot|div|in|notin|subset|subseteq|supset|supseteq|cup|cap|emptyset|to|rightarrow|leftarrow|leftrightarrow|Rightarrow|Leftarrow|Leftrightarrow|forall|exists|partial|nabla|sum|prod|int|cdots|ldots|dots|vdots|ddots|mid|vert|lvert|rvert)(?![A-Za-z])/g,
      (m, n) => sym[n] || m,
    );
    s = s.replace(/\\\{/g, ' { ').replace(/\\\}/g, ' } ').replace(/\\\|/g, ' ‖ ').replace(/\\%/g, '%');
    s = s.replace(
      /\\(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|lg|exp|lim|max|min|sup|inf|det|dim)(?![A-Za-z])/g,
      ' $1 ',
    );
    s = s
      .replace(/\\[,;:!]/g, ' ')
      .replace(/\\(?:quad|qquad)(?![A-Za-z])/g, ' ')
      .replace(/\\ /g, ' ');
    s = s.replace(/\\[A-Za-z]+\*?/g, ' ');
    s = s.replace(/\\\\/g, '；').replace(/&/g, ' ');
    s = s.replace(/_\s*\{([^{}]*)\}/g, ' 下标 $1 ').replace(/_([A-Za-z0-9])/g, ' 下标 $1 ');
    s = s.replace(/[{}\\]/g, ' ');
    return s
      .replace(/\s+/g, ' ')
      .replace(/，\s*，/g, '，')
      .trim();
  }

  /* ---------- Pix2Text 高精度公式 OCR worker（常驻；首次加载约 1-2 分钟） ---------- */

  let mathOcrWorker = null;
  let mathOcrWorkerReady = false;
  let mathOcrWorkerStarting = null;
  let mathOcrReqSeq = 0;
  const mathOcrPending = new Map();
  let lastMath4 = Date.now();
  setInterval(() => {
    if (mathOcrWorkerReady && mathOcrWorker && !mathOcrPending.size && Date.now() - lastMath4 > 300000) {
      mathOcrWorkerReady = false;
      mathOcrWorker.kill();
    }
  }, 30000).unref();
  let mathOcrStderrTail = '';

  function mathOcrPython() {
    return path.join(voiceRuntimeDir(), 'ocr-venv', 'Scripts', 'python.exe');
  }
  function mathOcrAvailable() {
    // 不能只看 ocr-venv 的 python 存在：单独安装 RapidOCR 也会创建同一个 venv，此时还没有 Pix2Text
    try {
      return (
        fs.existsSync(mathOcrPython()) &&
        fs.existsSync(path.join(voiceRuntimeDir(), 'ocr-venv', 'Lib', 'site-packages', 'pix2text'))
      );
    } catch {
      return false;
    }
  }

  function ensureMathOcrWorker() {
    if (mathOcrWorker && mathOcrWorkerReady) return Promise.resolve();
    if (mathOcrWorkerStarting) return mathOcrWorkerStarting;
    const promise = new Promise((resolve, reject) => {
      const py = mathOcrPython();
      if (!fs.existsSync(py)) {
        reject(new Error('ocr-venv 未安装'));
        return;
      }
      try {
        const dst = path.join(voiceRuntimeDir(), 'math_ocr_worker.py');
        const code = fs.readFileSync(path.join(__dirname, 'math_ocr_worker.py'), 'utf8');
        let cur = '';
        try {
          cur = fs.readFileSync(dst, 'utf8');
        } catch {
          /* 首次 */
        }
        if (cur !== code) fs.writeFileSync(dst, code, 'utf8');
      } catch (e) {
        reject(e);
        return;
      }
      const env = Object.assign({}, process.env, {
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
        NO_PROXY: 'localhost,127.0.0.1',
        no_proxy: 'localhost,127.0.0.1',
        HF_HUB_DISABLE_SYMLINKS_WARNING: '1',
      });
      let child;
      try {
        env.ZSTUDY_MATH_DEVICE = config.mathDevice === 'cpu' ? 'cpu' : 'auto';
        child = spawn(py, [path.join(voiceRuntimeDir(), 'math_ocr_worker.py')], {
          cwd: voiceRuntimeDir(),
          env,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (e) {
        reject(e);
        return;
      }
      mathOcrWorker = child;
      mathOcrWorkerReady = false;
      mathOcrStderrTail = '';
      let settled = false;
      let buf = '';
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            child.kill();
          } catch {
            /* ignore */
          }
          reject(new Error('公式 OCR 模型加载超时（5 分钟）'));
        }
      }, 300000);
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          let msg = null;
          try {
            msg = JSON.parse(line);
          } catch {
            continue;
          }
          if (msg.event === 'ready') {
            mathOcrWorkerReady = true;
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve();
            }
          } else if (msg.event === 'fatal') {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              try {
                child.kill();
              } catch {
                /* ignore */
              }
              reject(new Error(msg.error || '公式 OCR 模型加载失败'));
            }
          } else if (msg.id && mathOcrPending.has(msg.id)) {
            const pend = mathOcrPending.get(msg.id);
            mathOcrPending.delete(msg.id);
            pend.resolve(msg);
          }
        }
      });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (d) => {
        mathOcrStderrTail = (mathOcrStderrTail + d).slice(-3000);
      });
      child.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
      child.on('exit', () => {
        mathOcrWorker = null;
        mathOcrWorkerReady = false;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('公式 OCR worker 意外退出'));
        }
        for (const [, pend] of mathOcrPending) pend.reject(new Error('公式 OCR worker 已退出'));
        mathOcrPending.clear();
      });
      if (child.stdin)
        child.stdin.on('error', () => {
          /* ignore */
        });
    });
    mathOcrWorkerStarting = promise;
    promise
      .catch(() => {})
      .finally(() => {
        if (mathOcrWorkerStarting === promise) mathOcrWorkerStarting = null;
      });
    return promise;
  }

  async function mathOcrPage(imagePath, mode = 'page') {
    releaseVoice(60000);
    await ensureMathOcrWorker();
    if (!mathOcrWorker) throw new Error('公式 OCR worker 未启动');
    const id = 'm' + ++mathOcrReqSeq;
    const msg = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        mathOcrPending.delete(id);
        reject(new Error('公式 OCR 超时（5 分钟）'));
      }, 300000);
      lastMath4 = Date.now();
      mathOcrPending.set(id, {
        resolve: (r) => {
          clearTimeout(timer);
          resolve(r);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      try {
        mathOcrWorker.stdin.write(JSON.stringify({ id, image: imagePath, mode }) + '\n');
      } catch (e) {
        mathOcrPending.delete(id);
        clearTimeout(timer);
        reject(e);
      }
    });
    if (!msg.ok) throw new Error(msg.error || '公式 OCR 失败');
    return msg.markdown || '';
  }

  async function ocrImage(dataUrl, context) {
    const m = /^data:image\/(png|jpe?g|webp);base64,([\s\S]+)$/i.exec(String(dataUrl || ''));
    if (!m) return { ok: false, error: '无效的图片数据' };
    const fast = context?.source === 'bulk';
    const noteScan = context?.source === 'math-note';
    const exact = context?.source === 'exact';
    const area = exact || context?.source === 'area' || context?.source === 'formula';
    const formula = context?.source === 'formula';
    const cacheKey = crypto
      .createHash('sha1')
      .update(noteScan ? 'math-note42:' : fast ? 'bulk41:' : area ? 'crop-v5-' + context.source + ':' : '')
      .update(String(dataUrl))
      .digest('hex');
    const refresh = noteScan && context?.refresh === true;
    if (!refresh && ocrResultCache.has(cacheKey)) return ocrResultCache.get(cacheKey);
    const disk = refresh ? null : readOcrDiskCache(cacheKey);
    if (disk) {
      const cachedResult = {
        ok: true,
        text: disk.text,
        mathText: disk.mathText,
        lang: disk.lang || '',
        fromCache: true,
        context: disk.context || null,
      };
      ocrResultCache.set(cacheKey, cachedResult);
      if (ocrResultCache.size > 30) ocrResultCache.delete(ocrResultCache.keys().next().value);
      return cachedResult;
    }
    const kind = m[1].toLowerCase();
    const ext = kind.startsWith('jp') ? '.jpg' : kind === 'webp' ? '.webp' : '.png';
    const dir = path.join(USERDATA, 'ocr-tmp');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    const imgPath = path.join(dir, 'page-' + stamp + ext);
    const outPath = path.join(dir, 'page-' + stamp + '.txt');
    let execErr = null;
    let stdout = '';
    let stderr = '';
    let mathSmallPath = '';
    try {
      fs.writeFileSync(imgPath, Buffer.from(m[2], 'base64'));
      function saveCrop(text, lang, mathText) {
        const result = { ok: true, text, lang, mathText, fromCache: false };
        ocrResultCache.set(cacheKey, result);
        if (ocrResultCache.size > 30) ocrResultCache.delete(ocrResultCache.keys().next().value);
        writeOcrDiskCache(cacheKey, { text, lang, mathText, savedAt: Date.now(), context });
        return result;
      }
      async function cropMath(mode) {
        try {
          const raw = await mathOcrPage(imgPath, mode);
          const plain = cleanOcrText(latexToPlain(raw));
          return { raw, plain };
        } catch (e) {
          console.warn('[ocr] crop', e.message);
          return { raw: '', plain: '' };
        }
      }
      if (area && mathOcrAvailable()) {
        const { width, height } = nativeImage.createFromDataURL(dataUrl).getSize();
        if (formula) {
          const { plain, raw } = await cropMath('formula');
          if (plain)
            return saveCrop(plain, 'Pix2Text · 公式', '$' + raw.trim().replace(/^\$+|\$+$/g, '') + '$');
        }
        if (exact && height > 260) {
          const { plain, raw } = await cropMath('page');
          if (plain && !/!\[.*?\]\(/.test(raw)) return saveCrop(plain, 'Pix2Text · 版面精读', raw);
        }
        const areaResult = await cropMath('area');
        if (
          areaResult.plain &&
          (exact || formula || /\$|\\(?:frac|sum|int|sqrt)|[α-ωΑ-Ω∑∫√±≤≥≠]/u.test(areaResult.raw))
        )
          return saveCrop(areaResult.plain, 'Pix2Text · 图文', areaResult.raw);
        if (exact && width > height * 1.5) {
          const single = await cropMath('formula');
          if (single.plain) return saveCrop(single.plain, 'Pix2Text · 公式', '$' + single.raw + '$');
        }
      }
      let raw = fast ? await batch41.run(imgPath) : '';
      const script = getOcrScriptPath();
      if (!raw)
        await new Promise((resolve) => {
          execFile(
            'powershell.exe',
            [
              '-NoProfile',
              '-ExecutionPolicy',
              'Bypass',
              '-File',
              script,
              '-ImagePath',
              imgPath,
              '-OutputPath',
              outPath,
            ],
            { timeout: 120000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
            (err, out, errOut) => {
              execErr = err || null;
              stdout = String(out || '');
              stderr = String(errOut || '');
              resolve();
            },
          );
        });
      try {
        if (!raw) raw = fs.readFileSync(outPath, 'utf8');
      } catch {
        /* ignore */
      }
      raw = raw.replace(/^\uFEFF/, '');
      if (!area && /^OCR_ERROR:/.test(raw)) {
        return { ok: false, error: raw.replace(/^OCR_ERROR:\s*/, '').slice(0, 300) };
      }
      if (!area && execErr) {
        return {
          ok: false,
          error:
            '文字识别失败：' +
            String(stderr || stdout || execErr.message || execErr)
              .trim()
              .slice(0, 300),
        };
      }
      let parsed = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        /* fallback below */
      }
      let list = parsed && parsed.results ? parsed.results : parsed;
      if (!Array.isArray(list)) list = list ? [list] : [];
      const candidates = list
        .filter((it) => it && typeof it.text === 'string')
        .map((it) => ({ lang: String(it.lang || ''), text: cleanOcrText(it.text) }))
        .filter((it) => it.text);
      if (noteScan && !candidates.length && mathOcrAvailable()) candidates.push({ text: '', lang: '' });
      if (!area && !candidates.length) return { ok: false, error: '没有识别到文字' };
      let best = candidates[0];
      let bestScore = Number.NEGATIVE_INFINITY;
      for (const c of candidates) {
        const sc = ocrScoreFor(c.lang, c.text);
        if (sc > bestScore || (sc === bestScore && c.text.length > best.text.length)) {
          best = c;
          bestScore = sc;
        }
      }
      if (area) {
        const win = best?.text || '';
        if (win) return saveCrop(win, best.lang);
        const rapid = await rapidOcrImage(imgPath);
        if (rapid) return saveCrop(rapid, 'RapidOCR');
        return { ok: false, error: '未识别到文字，请缩小选区，或尝试「公式朗读」' };
      }
      let finalText = best.text;
      let finalLang = best.lang;
      let mathText = '';
      if (!fast && (noteScan || shouldUseRapidOcr(finalText))) {
        let usedMath = false;
        if (mathOcrAvailable()) {
          try {
            let mathImg = imgPath;
            try {
              const ni = nativeImage.createFromDataURL(dataUrl);
              const sz = ni.getSize();
              if (sz.width > 1100) {
                mathSmallPath = path.join(dir, 'page-' + stamp + '-math.png');
                fs.writeFileSync(mathSmallPath, ni.resize({ width: 1100 }).toPNG());
                mathImg = mathSmallPath;
              }
            } catch (e) {
              console.warn('[ocr] resize for pix2text failed:', (e && e.message) || e);
            }
            const md = await mathOcrPage(mathImg);
            const plain = cleanOcrText(latexToPlain(md));
            if (plain && (noteScan || plain.replace(/\s/g, '').length >= 60)) {
              mathText = md;
              await noteMath.remember(plain, md);
              finalText = plain;
              finalLang = 'Pix2Text';
              usedMath = true;
            }
          } catch (e) {
            console.warn('[ocr] Pix2Text math OCR failed:', (e && e.message) || e);
          }
        }
        if (!usedMath) {
          const rapidText = await rapidOcrImage(imgPath);
          if (rapidText && rapidText.replace(/\s/g, '').length >= 40) {
            finalText = rapidText;
            finalLang = 'RapidOCR';
          }
        }
      }
      if (!finalText) return { ok: false, error: '没有识别到文字' };
      const finalResult = { ok: true, mathText, text: finalText, lang: finalLang, fromCache: false };
      ocrResultCache.set(cacheKey, finalResult);
      if (ocrResultCache.size > 30) ocrResultCache.delete(ocrResultCache.keys().next().value);
      writeOcrDiskCache(cacheKey, {
        text: finalText,
        mathText,
        lang: finalLang,
        savedAt: Date.now(),
        context: context || null,
      });
      return finalResult;
    } catch (e) {
      return { ok: false, error: '文字识别失败：' + String((e && e.message) || e) };
    } finally {
      try {
        fs.rmSync(imgPath, { force: true });
      } catch {
        /* ignore */
      }
      try {
        fs.rmSync(outPath, { force: true });
      } catch {
        /* ignore */
      }
      if (mathSmallPath) {
        try {
          fs.rmSync(mathSmallPath, { force: true });
        } catch {
          /* ignore */
        }
      }
    }
  }

  return {
    rapidOcrAvailable,
    mathOcrAvailable,
    ocrResultCache,
    OCR_CACHE_DIR,
    noteMath,
    pageCache41,
    searchOcrCache,
    mathOcrPython,
    ocrImage,
    close() {
      mathOcrWorker?.kill();
    },
    get busy() {
      return !!mathOcrWorker;
    },
    get ready() {
      return mathOcrWorkerReady;
    },
    release(delay = 0) {
      if (mathOcrWorkerReady && !mathOcrPending.size && mathOcrWorker && Date.now() - lastMath4 >= delay) {
        mathOcrWorkerReady = false;
        mathOcrWorker.kill();
      }
    },
  };
};
