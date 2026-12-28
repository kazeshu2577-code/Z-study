$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op,$t) {
  $task = $asTaskGeneric.MakeGenericMethod($t).Invoke($null, @($op))
  $task.Wait()
  $task.Result
}
$engines = @(foreach ($lang in ([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | Sort-Object { $_.LanguageTag -notlike 'zh*' })) {
  try { [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang) } catch {}
})
while ($null -ne ($imagePath = [Console]::ReadLine())) {
  $stream = $bitmap = $null
  try {
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($imagePath)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $arr = @()
    foreach ($engine in $engines) {
      try {
        $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
        $text = $result.Lines.Text -join "`n"
        $arr += [pscustomobject]@{lang=$engine.RecognizerLanguage.LanguageTag; text=$text}
        if ([regex]::Matches($text,'[\u3400-\u9fff]').Count -ge 24) { break }
      } catch {}
    }
    if (!$arr.Count) { throw 'No OCR engine' }
    $reply = @{results=$arr} | ConvertTo-Json -Depth 5 -Compress
  } catch { $reply = '{}' }
  finally {
    if ($bitmap) { $bitmap.Dispose() }
    if ($stream) { $stream.Dispose() }
    $result = $decoder = $bitmap = $stream = $null
  }
  [Console]::WriteLine($reply)
}
