$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$doc=New-Object System.Drawing.Bitmap 1080,1600
$g=[System.Drawing.Graphics]::FromImage($doc)
$g.Clear([System.Drawing.Color]::White)
$font=New-Object System.Drawing.Font 'Arial',26
try {
 $g.DrawString('Chapter 2   A fair die',$font,[System.Drawing.Brushes]::Black,65,92)
 $g.DrawString('Probability and statistics',$font,[System.Drawing.Brushes]::Black,65,172)
 $g.DrawString('A fair die has six sides. Each side has the',$font,[System.Drawing.Brushes]::Black,65,242)
 $g.DrawString('same probability. Three results are even.',$font,[System.Drawing.Brushes]::Black,65,305)
 $doc.Save((Join-Path $PSScriptRoot '../build/scan51.jpg'),[System.Drawing.Imaging.ImageFormat]::Jpeg)
} finally { $font.Dispose();$g.Dispose();$doc.Dispose() }
