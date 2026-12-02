param(
  [Parameter(Mandatory = $true)]
  [string]$PayloadPath,
  # Opsional: cetak ke file (mis. printer "Microsoft Print to PDF") untuk uji.
  [string]$OutFile = ""
)

# Mencetak struk Laris langsung ke printer Windows tanpa dialog (GDI / System.Drawing).
# Baris struk sudah disusun Laris (32 kolom untuk 58mm), skrip ini hanya menggambar.

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$payload = Get-Content -Path $PayloadPath -Raw -Encoding UTF8 | ConvertFrom-Json
$printerName = [string]$payload.printerName
$lines = @($payload.lines)
$is80 = ($payload.paperWidth -eq "80mm")
$cols = if ($is80) { 48 } else { 32 }

if ([string]::IsNullOrWhiteSpace($printerName)) { throw "Printer belum dipilih." }

$doc = New-Object System.Drawing.Printing.PrintDocument
$doc.PrinterSettings.PrinterName = $printerName
if (-not $doc.PrinterSettings.IsValid) {
  throw "Printer '$printerName' tidak ditemukan di Windows."
}
# StandardPrintController = tanpa jendela "Printing page 1 of 1".
$doc.PrintController = New-Object System.Drawing.Printing.StandardPrintController
$doc.DocumentName = if ($payload.title) { [string]$payload.title } else { "Struk Laris" }
if (-not [string]::IsNullOrWhiteSpace($OutFile)) {
  $doc.PrinterSettings.PrintToFile = $true
  $doc.PrinterSettings.PrintFileName = $OutFile
}

# Satuan GDI di halaman cetak = 1/100 inci. 58mm = 228, area cetak ~48mm = 188.
$paperWidth = if ($is80) { 315 } else { 228 }
$printableWidth = [float]$(if ($is80) { 284 } else { 188 })

# Pilih ukuran Consolas terbesar yang memuat $cols karakter dalam area cetak.
$measureBmp = New-Object System.Drawing.Bitmap(1, 1)
$mg = [System.Drawing.Graphics]::FromImage($measureBmp)
$mg.PageUnit = [System.Drawing.GraphicsUnit]::Display
$typo = [System.Drawing.StringFormat]::GenericTypographic
$sample = "0" * $cols
$size = 10.0
while ($size -gt 5.0) {
  $f = New-Object System.Drawing.Font("Consolas", [float]$size, [System.Drawing.FontStyle]::Regular)
  $w = $mg.MeasureString($sample, $f, 10000, $typo).Width
  $f.Dispose()
  if ($w -le $printableWidth) { break }
  $size -= 0.25
}

$fontRegular = New-Object System.Drawing.Font("Consolas", [float]$size, [System.Drawing.FontStyle]::Regular)
$fontBold = New-Object System.Drawing.Font("Consolas", [float]$size, [System.Drawing.FontStyle]::Bold)
$fontBig = New-Object System.Drawing.Font("Consolas", [float]($size * 1.6), [System.Drawing.FontStyle]::Bold)
$brush = [System.Drawing.Brushes]::Black

function New-Fmt([System.Drawing.StringAlignment]$a) {
  $fmt = New-Object System.Drawing.StringFormat([System.Drawing.StringFormat]::GenericTypographic)
  $fmt.Alignment = $a
  $fmt.FormatFlags = $fmt.FormatFlags -bor [System.Drawing.StringFormatFlags]::MeasureTrailingSpaces
  return $fmt
}
$fmtLeft = New-Fmt ([System.Drawing.StringAlignment]::Near)
$fmtCenter = New-Fmt ([System.Drawing.StringAlignment]::Center)
$fmtRight = New-Fmt ([System.Drawing.StringAlignment]::Far)

function Render([System.Drawing.Graphics]$g, [float]$width, [bool]$draw) {
  $x = [float]0
  $y = [float]2
  $lineH = [float]($fontRegular.GetHeight($g) * 1.05)
  foreach ($l in $lines) {
    switch ([string]$l.kind) {
      "text" {
        $font = if ($l.big) { $fontBig } elseif ($l.bold) { $fontBold } else { $fontRegular }
        $fmt = switch ([string]$l.align) { "center" { $fmtCenter } "right" { $fmtRight } default { $fmtLeft } }
        $text = [string]$l.text
        if ([string]::IsNullOrEmpty($text)) { $text = " " }
        $h = [float]($font.GetHeight($g) * 1.05)
        if ($draw) { $g.DrawString($text, $font, $brush, [System.Drawing.RectangleF]::new($x, $y, $width, $h * 3), $fmt) }
        $y += [float][Math]::Max($h, $g.MeasureString($text, $font, [int]$width, $fmt).Height)
      }
      "pair" {
        $font = if ($l.bold) { $fontBold } else { $fontRegular }
        $right = [string]$l.right
        $rw = [float]$g.MeasureString($right, $font, 10000, $fmtLeft).Width
        $leftW = [Math]::Max([float]10, $width - $rw - 2)
        if ($draw) {
          $rect = [System.Drawing.RectangleF]::new($x, $y, $leftW, $lineH)
          $noWrap = New-Fmt ([System.Drawing.StringAlignment]::Near)
          $noWrap.FormatFlags = $noWrap.FormatFlags -bor [System.Drawing.StringFormatFlags]::NoWrap
          $noWrap.Trimming = [System.Drawing.StringTrimming]::None
          $g.DrawString([string]$l.left, $font, $brush, $rect, $noWrap)
          $noWrap.Dispose()
          $g.DrawString($right, $font, $brush, [System.Drawing.RectangleF]::new($x, $y, $width, $lineH), $fmtRight)
        }
        $y += $lineH
      }
      "divider" {
        $mid = [float]($y + $lineH / 2)
        if ($draw) {
          $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::Black, 1)
          $pen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
          $g.DrawLine($pen, $x, $mid, [float]($x + $width), $mid)
          $pen.Dispose()
        }
        $y += $lineH
      }
      "feed" {
        # Driver biasanya sudah menambah jarak potong; cukup sedikit ruang.
        $y += [float]($lineH * [Math]::Min(2, [int]$l.lines))
      }
    }
  }
  return [float]($y + 4)
}

$heightUnits = Render -g $mg -width $printableWidth -draw $false
$mg.Dispose()
$measureBmp.Dispose()

$paperHeight = [Math]::Max(150, [int][Math]::Ceiling($heightUnits) + 20)
$doc.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("LarisStruk", $paperWidth, $paperHeight)
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)

$doc.add_PrintPage({
  param($sender, $e)
  $e.Graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::SingleBitPerPixelGridFit
  # Hormati batas cetak fisik driver; pusatkan area 48mm di kertas.
  $avail = [float]$e.PageSettings.PrintableArea.Width
  $w = [Math]::Min($printableWidth, $avail - 2)
  $offset = [float][Math]::Max(0, ($avail - $w) / 2)
  $e.Graphics.TranslateTransform($offset, 0)
  Render -g $e.Graphics -width $w -draw $true | Out-Null
  $e.HasMorePages = $false
})

try {
  $doc.Print()
} finally {
  $fontRegular.Dispose(); $fontBold.Dispose(); $fontBig.Dispose()
  $fmtLeft.Dispose(); $fmtCenter.Dispose(); $fmtRight.Dispose()
  $doc.Dispose()
}
