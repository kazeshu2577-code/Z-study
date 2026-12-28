# Z-study - OCR runtime installer (RapidOCR / Pix2Text)
#
# Usage (opened automatically by Settings -> Runtime install buttons):
#   powershell -NoProfile -ExecutionPolicy Bypass -File ocr_runtime_setup.ps1 -Mode math
#   powershell -NoProfile -ExecutionPolicy Bypass -File ocr_runtime_setup.ps1 -Mode rapid
#
# Modes:
#   rapid : lightweight RapidOCR (rapidocr_onnxruntime) only; about 200 MB
#   math  : high-precision formula OCR: CPU PyTorch + Pix2Text + pinned RapidOCR; about 1.7 GB + ~1 GB models
#
# Both use the same venv: %APPDATA%\Z-study-v1.3.0\voice-runtime\ocr-venv
# Requirements: Windows 10/11, Python 3.11-3.13 (python on PATH), internet, free disk space.
# Without this venv Z-study automatically falls back to Windows OCR.

param(
  [ValidateSet('rapid', 'math')]
  [string]$Mode = 'math',
  [string]$RuntimeDir = (Join-Path $env:APPDATA 'Z-study-v1.3.0\voice-runtime')
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  Write-Host '[x] Python was not found on PATH. Install Python 3.11-3.13 first (https://www.python.org/downloads/windows/), and tick "Add python.exe to PATH".' -ForegroundColor Red
  exit 1
}

$ocrVenv = Join-Path $RuntimeDir 'ocr-venv'
$py = Join-Path $ocrVenv 'Scripts\python.exe'
Write-Host "[1/4] OCR venv: $ocrVenv"
New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null

if (-not (Test-Path $py)) {
  & python -m venv $ocrVenv
  if ($LASTEXITCODE -ne 0) { throw 'venv creation failed' }
}

Write-Host '[2/4] Upgrading pip ...'
& $py -m pip install --disable-pip-version-check --upgrade pip

if ($Mode -eq 'rapid') {
  Write-Host '[3/4] Installing RapidOCR (rapidocr_onnxruntime) ...'
  & $py -m pip install --disable-pip-version-check rapidocr_onnxruntime
  if ($LASTEXITCODE -ne 0) { throw 'RapidOCR install failed' }
  Write-Host '[4/4] Checking import ...'
  & $py -c "from rapidocr_onnxruntime import RapidOCR; print('RapidOCR ready')"
  if ($LASTEXITCODE -ne 0) { throw 'RapidOCR import check failed' }
  Write-Host ''
  Write-Host 'Done. Go back to Z-study -> Settings -> Runtime (运行环境) -> click Refresh (重新检测).' -ForegroundColor Green
  exit 0
}

Write-Host '[2/4] Installing CPU PyTorch + torchvision (about 300 MB download) ...'
& $py -m pip install --disable-pip-version-check torch torchvision --index-url https://download.pytorch.org/whl/cpu
if ($LASTEXITCODE -ne 0) { throw 'PyTorch (CPU) install failed' }

Write-Host '[3/4] Installing Pix2Text ...'
& $py -m pip install --disable-pip-version-check pix2text
if ($LASTEXITCODE -ne 0) { throw 'pix2text install failed' }

Write-Host '[4/4] Pinning compatible rapidocr / transformers ...'
& $py -m pip install --disable-pip-version-check "rapidocr==3.9.1" "transformers==4.57.6"
if ($LASTEXITCODE -ne 0) { throw 'pin install failed' }

Write-Host ''
Write-Host 'Done. Go back to Z-study -> Settings -> Runtime (运行环境) -> click Refresh (重新检测).' -ForegroundColor Green
Write-Host 'The first math page will download Pix2Text models (~1 GB) and can take ~1-2 minutes.'
