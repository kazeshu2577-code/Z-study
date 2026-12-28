# Z-study - install the local voice-cloning runtime (F5-TTS + PyTorch CUDA)
#
# Usage (normal PowerShell is fine; no admin needed):
#   powershell -ExecutionPolicy Bypass -File tools\setup-voice-clone.ps1
#
# What it does:
#   1. creates a Python virtual env at %APPDATA%\Z-study-v1.3.0\voice-runtime\venv
#   2. installs PyTorch CUDA (cu128) + torchaudio
#   3. installs F5-TTS (--no-deps) and the minimal inference dependencies
#   4. the F5-TTS model (~1.3 GB) downloads automatically on the first clone
#
# Requirements: Windows 10/11, Python 3.11-3.13 (python on PATH), NVIDIA GPU
# (RTX 20xx or newer recommended), ~7 GB free disk, internet for the first install.
# CPU-only fallback is possible but very slow.

param(
  [switch]$ProsodyOnly,
  [string]$RuntimeDir = (Join-Path $env:APPDATA 'Z-study-v1.3.0\voice-runtime')
)

$ErrorActionPreference = 'Stop'

if ($ProsodyOnly) {
  $py = Join-Path $RuntimeDir 'venv\Scripts\python.exe'
  if (-not (Test-Path -LiteralPath $py)) { throw 'Install voice cloning first.' }
  & $py -m pip install --disable-pip-version-check onnxruntime tokenizers praat-parselmouth
  if ($LASTEXITCODE -ne 0) { throw 'Prosody dependency install failed' }
  & $py -c "import onnxruntime,tokenizers,parselmouth"
  if ($LASTEXITCODE -ne 0) { throw 'Prosody import failed' }
  Write-Host 'Done. Restart Z-study.' -ForegroundColor Green
  exit 0
}

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  Write-Host '[x] Python was not found on PATH. Install Python 3.11-3.13 first.' -ForegroundColor Red
  exit 1
}

Write-Host "[1/5] Runtime directory: $RuntimeDir"
New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null

$py = Join-Path $RuntimeDir 'venv\Scripts\python.exe'
if (-not (Test-Path $py)) {
  Write-Host '[2/5] Creating virtual environment ...'
  & python -m venv (Join-Path $RuntimeDir 'venv')
  if ($LASTEXITCODE -ne 0) { throw 'venv creation failed' }
} else {
  Write-Host '[2/5] Virtual environment already exists.'
}

Write-Host '[3/5] Installing PyTorch CUDA 12.8 wheels (about 3 GB download) ...'
& $py -m pip install --disable-pip-version-check --upgrade pip
& $py -m pip install --disable-pip-version-check torch torchaudio --index-url https://download.pytorch.org/whl/cu128
if ($LASTEXITCODE -ne 0) { throw 'PyTorch install failed' }

Write-Host '[4/5] Installing F5-TTS and inference dependencies ...'
& $py -m pip install --disable-pip-version-check --no-deps f5-tts
& $py -m pip install --disable-pip-version-check soundfile tqdm cached_path hydra-core omegaconf pydub transformers vocos matplotlib numpy pypinyin rjieba x_transformers torchdiffeq ema_pytorch safetensors accelerate tomli unidecode huggingface_hub audioop-lts librosa torchcodec wandb datasets rapidocr_onnxruntime onnxruntime tokenizers praat-parselmouth
if ($LASTEXITCODE -ne 0) { throw 'F5-TTS dependency install failed' }

Write-Host '[5/5] Checking CUDA ...'
& $py -c "import onnxruntime,tokenizers,parselmouth,torch; print('torch', torch.__version__, 'cuda', torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else '')"

if ($LASTEXITCODE -ne 0) { throw 'Runtime import failed' }
Write-Host ''
Write-Host 'Done. Restart Z-study, open a book -> voice settings -> "voice clone" section.' -ForegroundColor Green
Write-Host 'The F5-TTS model (~1.3 GB) is downloaded automatically the first time you clone.'
