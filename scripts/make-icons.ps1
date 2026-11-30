# Erzeugt die App-Icons (PNG) für das PWA-Manifest.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$dir = Join-Path $PSScriptRoot '..\public\icons'
New-Item -ItemType Directory -Force $dir | Out-Null
$dir = (Resolve-Path $dir).Path

function New-Icon([int]$size, [string]$name, [double]$pad) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.Clear([System.Drawing.Color]::FromArgb(28, 31, 37))
  $s = $size * (1 - 2 * $pad); $o = $size * $pad
  # Blatt
  $sheet = New-Object System.Drawing.RectangleF ($o + $s * 0.22), ($o + $s * 0.12), ($s * 0.56), ($s * 0.76)
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(236, 238, 241))), $sheet)
  # Eselsohr
  $fold = New-Object System.Drawing.Drawing2D.GraphicsPath
  $fx = $o + $s * 0.78; $fy = $o + $s * 0.12; $fs = $s * 0.16
  $fold.AddPolygon(@((New-Object System.Drawing.PointF ($fx - $fs), $fy), (New-Object System.Drawing.PointF $fx, $fy), (New-Object System.Drawing.PointF $fx, ($fy + $fs))))
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(30, 31, 34))), $fold)
  $g.FillPolygon((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(180, 185, 195))), @((New-Object System.Drawing.PointF ($fx - $fs), $fy), (New-Object System.Drawing.PointF ($fx - $fs), ($fy + $fs)), (New-Object System.Drawing.PointF $fx, ($fy + $fs))))
  # Überschrift als Akzentbalken, darunter Textzeilen
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(61, 139, 253))), $o + $s * 0.30, $o + $s * 0.24, $s * 0.28, $s * 0.06)
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(150, 196, 255))), $o + $s * 0.30, $o + $s * 0.315, $s * 0.16, $s * 0.025)
  $line = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(120, 125, 135))
  foreach ($i in 0..5) { $w = if ($i -eq 5) { 0.24 } else { 0.40 }; $g.FillRectangle($line, $o + $s * 0.30, $o + $s * (0.38 + $i * 0.075), $s * $w, $s * 0.03) }
  $g.Dispose(); $bmp.Save((Join-Path $dir $name), [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
New-Icon 192 'icon-192.png' 0.04
New-Icon 512 'icon-512.png' 0.04
New-Icon 512 'icon-maskable-512.png' 0.14
Write-Host 'Icons erzeugt'
