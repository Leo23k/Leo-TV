# Renders the Android raster art from the web/icon.svg design (512-unit space,
# same colours and shapes as scripts/icon.ps1):
#   android/app/src/main/res/mipmap-<density>/ic_launcher.png  (48/72/96/144/192 px)
#   android/app/src/main/res/drawable-xhdpi/banner.png          (640x360 px)
# The adaptive-icon XML (mipmap-anydpi-v26, drawable/ic_launcher_*.xml) is hand-written.
param(
    [string]$ResRoot = (Join-Path $PSScriptRoot '..\android\app\src\main\res')
)

Add-Type -AssemblyName System.Drawing

$ResRoot = [IO.Path]::GetFullPath($ResRoot)

function Get-Color([string]$hex) { [Drawing.ColorTranslator]::FromHtml($hex) }

function Get-Brush([string]$hex) { New-Object Drawing.SolidBrush (Get-Color $hex) }

function Get-RoundPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
    $p = New-Object Drawing.Drawing2D.GraphicsPath
    $d = 2 * $r
    $p.AddArc($x, $y, $d, $d, 180, 90)
    $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $p.CloseFigure()
    return , $p
}

# Draws the mark in 512-unit design space; the caller sets the transform.
function Draw-Mark($g, [bool]$tile) {
    $g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    if ($tile) {
        $g.FillPath((Get-Brush '#142b27'), (Get-RoundPath 0 0 512 512 96))
    }
    $pen = New-Object Drawing.Pen (Get-Color '#fbf5e6'), 24
    $pen.StartCap = 'Round'
    $pen.EndCap = 'Round'
    $pen.LineJoin = 'Round'
    $chevron = [Drawing.PointF[]]@(
        (New-Object Drawing.PointF 176, 84),
        (New-Object Drawing.PointF 256, 160),
        (New-Object Drawing.PointF 336, 84))
    $g.DrawLines($pen, $chevron)
    $g.FillPath((Get-Brush '#ffc648'), (Get-RoundPath 72 160 368 260 52))
    $play = [Drawing.PointF[]]@(
        (New-Object Drawing.PointF 218, 226),
        (New-Object Drawing.PointF 218, 354),
        (New-Object Drawing.PointF 330, 290))
    $g.FillPolygon((Get-Brush '#1d1503'), $play)
}

function New-LegacyIcon([int]$px) {
    $b = New-Object Drawing.Bitmap $px, $px, ([Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [Drawing.Graphics]::FromImage($b)
    $g.Clear([Drawing.Color]::Transparent)
    $g.ScaleTransform([float]($px / 512.0), [float]($px / 512.0))
    Draw-Mark $g $true
    $g.Dispose()
    return $b
}

function New-Banner {
    $w = 640
    $h = 360
    $s = 200.0                       # mark height/width in px (512-unit square)
    $k = $s / 512.0
    $font = New-Object Drawing.Font 'Segoe UI', 84, ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
    $text = 'Leo TV'

    $b = New-Object Drawing.Bitmap $w, $h, ([Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [Drawing.Graphics]::FromImage($b)
    $g.Clear((Get-Color '#142b27'))
    $g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit

    # Lay out mark + gap + text as one centred group. The mark's visible box is
    # x 72..440, y 72..420 in design units, so its centre is (256, 246).
    $markW = 368 * $k
    $gap = 36.0
    $size = $g.MeasureString($text, $font)
    $total = $markW + $gap + $size.Width
    $left = ($w - $total) / 2
    $x0 = $left - 72 * $k
    $y0 = $h / 2 - 246 * $k
    $g.TranslateTransform([float]$x0, [float]$y0)
    $g.ScaleTransform([float]$k, [float]$k)
    Draw-Mark $g $false
    $g.ResetTransform()

    $tx = $left + $markW + $gap
    $ty = ($h - $size.Height) / 2
    $brush = Get-Brush '#fbf5e6'
    $g.DrawString($text, $font, $brush, [float]$tx, [float]$ty)
    $g.Dispose()
    return $b
}

$legacy = @(
    @('mipmap-mdpi', 48),
    @('mipmap-hdpi', 72),
    @('mipmap-xhdpi', 96),
    @('mipmap-xxhdpi', 144),
    @('mipmap-xxxhdpi', 192)
)
foreach ($entry in $legacy) {
    $dir = Join-Path $ResRoot $entry[0]
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $bmp = New-LegacyIcon $entry[1]
    $file = Join-Path $dir 'ic_launcher.png'
    $bmp.Save($file, [Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Output ("{0}  {1}x{1}" -f $file, $entry[1])
}

$bannerDir = Join-Path $ResRoot 'drawable-xhdpi'
New-Item -ItemType Directory -Force -Path $bannerDir | Out-Null
$banner = New-Banner
$bannerFile = Join-Path $bannerDir 'banner.png'
$banner.Save($bannerFile, [Drawing.Imaging.ImageFormat]::Png)
$banner.Dispose()
Write-Output ("{0}  640x360" -f $bannerFile)
