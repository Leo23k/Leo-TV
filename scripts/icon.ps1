# Vẽ lại web/icon.png (512x512) theo web/icon.svg
Add-Type -AssemblyName System.Drawing
$b = New-Object Drawing.Bitmap 512,512; $g = [Drawing.Graphics]::FromImage($b); $g.SmoothingMode = 'AntiAlias'
function Get-Round($x,$y,$w,$h,$r) { $p = New-Object Drawing.Drawing2D.GraphicsPath; $d = 2*$r
  $p.AddArc($x,$y,$d,$d,180,90); $p.AddArc($x+$w-$d,$y,$d,$d,270,90); $p.AddArc($x+$w-$d,$y+$h-$d,$d,$d,0,90); $p.AddArc($x,$y+$h-$d,$d,$d,90,90); $p.CloseFigure(); ,$p }
function Get-Brush($c) { New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($c)) }
$g.FillPath((Get-Brush '#142b27'), (Get-Round 0 0 512 512 96))
$pen = New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml('#fbf5e6')),24; $pen.StartCap='Round'; $pen.EndCap='Round'; $pen.LineJoin='Round'
$g.DrawLines($pen, [Drawing.Point[]]@((New-Object Drawing.Point 176,84),(New-Object Drawing.Point 256,160),(New-Object Drawing.Point 336,84)))
$g.FillPath((Get-Brush '#ffc648'), (Get-Round 72 160 368 260 52))
$g.FillPolygon((Get-Brush '#1d1503'), [Drawing.Point[]]@((New-Object Drawing.Point 218,226),(New-Object Drawing.Point 218,354),(New-Object Drawing.Point 330,290)))
$g.Dispose(); $b.Save((Join-Path $PSScriptRoot '..\web\icon.png')); $b.Dispose()
