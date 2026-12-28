'use strict';
const { execFile } = require('node:child_process');
const path = require('node:path');
// Fixed script. Only a UTF-8 JSON payload goes to stdin, never into the command.
const program = String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$s=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $req=([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine()))|ConvertFrom-Json)
  $voices=@($s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq 'en' } | ForEach-Object { $_.VoiceInfo.Name })
  if (!$req.text) { [Console]::Write((ConvertTo-Json -InputObject $voices -Compress)); exit 0 }
  if (!$voices.Count) { throw 'No English voice' }
  $name=if($voices -contains $req.voice){$req.voice}else{$voices[0]}
  $s.SelectVoice($name)
  $s.Rate=[int]$req.rate
  $buffer=New-Object System.IO.MemoryStream
  $s.SetOutputToWaveStream($buffer)
  $s.Speak([string]$req.text)
  $s.SetOutputToNull()
  [Console]::Write([Convert]::ToBase64String($buffer.ToArray()))
  $buffer.Dispose()
} finally { $s.Dispose() }
`;
function english(text = '', voice = '', rate = 1) {
  if (
    process.platform !== 'win32' ||
    typeof text !== 'string' ||
    text.length > 1000 ||
    typeof voice !== 'string' ||
    voice.length > 200
  )
    return Promise.reject(Error('英语朗读参数无效'));
  return new Promise((resolve, reject) => {
    const child = execFile(
      path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', program],
      { windowsHide: true, encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024 },
      (err, out) => {
        if (err) return reject(Error('无法使用 Windows 英文语音'));
        try {
          if (!text) return resolve(JSON.parse(out));
          if (!out.startsWith('UklGR')) throw Error('未生成语音');
          resolve(out.trim());
        } catch (e) {
          reject(e);
        }
      },
    );
    child.stdin.on('error', () => {});
    child.stdin.end(
      Buffer.from(
        JSON.stringify({
          text,
          voice,
          rate: Math.round(Math.max(-5, Math.min(5, ((Number(rate) || 1) - 1) * 10))),
        }),
      ).toString('base64') + '\n',
    );
  });
}
module.exports = { english };
