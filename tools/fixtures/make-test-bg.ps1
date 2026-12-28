Add-Type -AssemblyName System.Drawing
$w = 1600; $h = 1000
$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h
$c1 = [System.Drawing.Color]::FromArgb(255, 26, 58, 74)
$c2 = [System.Drawing.Color]::FromArgb(255, 122, 168, 170)
$c3 = [System.Drawing.Color]::FromArgb(255, 236, 196, 150)
$grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, $c1, $c3, 70
$g.FillRectangle($grad, $rect)
# sun
$sun = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(200, 255, 232, 190))
$g.FillEllipse($sun, 1020, 300, 220, 220)
$sun2 = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(70, 255, 240, 210))
$g.FillEllipse($sun2, 940, 220, 380, 380)
# far hills
$h1 = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 46, 84, 90))
$g.FillEllipse($h1, -300, 690, 1300, 700)
$g.FillEllipse($h1, 500, 730, 1500, 650)
# near hills
$h2 = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 24, 48, 52))
$g.FillEllipse($h2, -200, 830, 1100, 500)
$g.FillEllipse($h2, 700, 860, 1200, 500)
# mist band
$mist = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(40, 255, 250, 240))
$g.FillRectangle($mist, 0, 740, $w, 80)
$g.Dispose()
$out = Join-Path $PSScriptRoot 'test-bg.png'
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output ('saved ' + [math]::Round((Get-Item $out).Length / 1KB, 1) + ' KB')
