param(
  [string]$Src = (Join-Path $PSScriptRoot 'icon-src.jpg'),
  [string]$Out = (Join-Path $PSScriptRoot 'icon.png')
)
Add-Type -AssemblyName System.Drawing
$src = $Src
$out = $Out
$img = [System.Drawing.Image]::FromFile($src)
Write-Output ("source: " + $img.Width + "x" + $img.Height)

# square crop around the character (head + upper body)
$size = 720
$x0 = 160
$y0 = 120
$crop = New-Object System.Drawing.Rectangle $x0, $y0, $size, $size
$bmp = New-Object System.Drawing.Bitmap 512, 512
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.Clear([System.Drawing.Color]::Transparent)

# rounded-corner clip
$r = 104
$d = $r * 2
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.AddArc(0, 0, $d, $d, 180, 90)
$path.AddArc((512 - $d), 0, $d, $d, 270, 90)
$path.AddArc((512 - $d), (512 - $d), $d, $d, 0, 90)
$path.AddArc(0, (512 - $d), $d, $d, 90, 90)
$path.CloseFigure()
$g.SetClip($path)
$g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, 512, 512), $crop, [System.Drawing.GraphicsUnit]::Pixel)
$g.ResetClip()

# subtle inner border for polish
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(60, 255, 255, 255)), 4
$g.DrawPath($pen, $path)

$g.Dispose()
$img.Dispose()
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output ('icon saved: ' + [math]::Round((Get-Item $out).Length / 1KB, 1) + ' KB')
