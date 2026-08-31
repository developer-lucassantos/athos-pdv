$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir
$buildDir = Join-Path $projectRoot 'build'
$iconSourceDir = Join-Path $buildDir '.icon-png'
$iconManifestPath = Join-Path $iconSourceDir 'icon-sources.json'
$preferredSourcePngPath = 'C:\Users\lsant\Downloads\logo 2.00.png'
$fallbackSourcePngPath = Join-Path $buildDir 'icon-source.png'
$sourcePngPath = if (Test-Path -LiteralPath $preferredSourcePngPath) { $preferredSourcePngPath } else { $fallbackSourcePngPath }
$pngPath = Join-Path $buildDir 'athos-icon.png'
$primaryIcoPath = Join-Path $buildDir 'icon.ico'
$secondaryIcoPath = Join-Path $buildDir 'athos-icon.ico'

if (-not (Test-Path -LiteralPath $buildDir)) {
  New-Item -ItemType Directory -Path $buildDir | Out-Null
}

if (Test-Path -LiteralPath $iconSourceDir) {
  Remove-Item -LiteralPath $iconSourceDir -Recurse -Force
}

New-Item -ItemType Directory -Path $iconSourceDir | Out-Null

function Get-PreferredCropRectangle {
  param(
    [Parameter(Mandatory = $true)]
    [int]$Width,

    [Parameter(Mandatory = $true)]
    [int]$Height
  )

  return [System.Drawing.Rectangle]::new(
    [int]($Width * 0.12),
    [int]($Height * 0.10),
    [int]($Width * 0.76),
    [int]($Height * 0.52)
  )
}

function New-IconBitmap {
  param(
    [Parameter(Mandatory = $true)]
    [string]$SourcePath,

    [Parameter(Mandatory = $true)]
    [int]$Size
  )

  $bitmap = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $graphics.Clear([System.Drawing.Color]::Transparent)

  $sourceBitmap = [System.Drawing.Bitmap]::FromFile($SourcePath)
  try {
    $cropRect = Get-PreferredCropRectangle -Width $sourceBitmap.Width -Height $sourceBitmap.Height
    $padding = [int]([Math]::Round($Size * 0.02))
    $targetRect = [System.Drawing.Rectangle]::new($padding, $padding, $Size - ($padding * 2), $Size - ($padding * 2))

    $graphics.DrawImage(
      $sourceBitmap,
      $targetRect,
      $cropRect.X,
      $cropRect.Y,
      $cropRect.Width,
      $cropRect.Height,
      [System.Drawing.GraphicsUnit]::Pixel
    )
  } finally {
    $sourceBitmap.Dispose()
    $graphics.Dispose()
  }

  return $bitmap
}

if (-not (Test-Path -LiteralPath $sourcePngPath)) {
  throw "Arquivo de origem do ícone não encontrado em $sourcePngPath"
}

$mainBitmap = New-IconBitmap -SourcePath $sourcePngPath -Size 1024
try {
  $mainBitmap.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)
} finally {
  $mainBitmap.Dispose()
}

$icoSizes = @(16, 24, 32, 48, 64, 128, 256)
$iconPngPaths = @()

foreach ($size in $icoSizes) {
  $bitmap = New-IconBitmap -SourcePath $sourcePngPath -Size $size
  $sizedPngPath = Join-Path $iconSourceDir ("athos-icon-$size.png")
  try {
    $bitmap.Save($sizedPngPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $iconPngPaths += $sizedPngPath
  } finally {
    $bitmap.Dispose()
  }
}

$pngJson = $iconPngPaths | ConvertTo-Json -Compress
$nodeScript = @'
const fs = require('fs');
const pngToIcoModule = require('png-to-ico');
const pngToIco = pngToIcoModule.default || pngToIcoModule;

(async () => {
  const manifestPath = process.argv[1];
  const output = process.argv[2];
  const input = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const buffer = await pngToIco(input);
  fs.writeFileSync(output, buffer);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
'@

[System.IO.File]::WriteAllText(
  $iconManifestPath,
  $pngJson,
  [System.Text.UTF8Encoding]::new($false)
)

& node -e $nodeScript $iconManifestPath $primaryIcoPath

if ($LASTEXITCODE -ne 0) {
  throw "Falha ao converter os PNGs para ICO."
}

Copy-Item -LiteralPath $primaryIcoPath -Destination $secondaryIcoPath -Force

Write-Host "Ícones gerados com sucesso:"
Write-Host " - origem: $sourcePngPath"
Write-Host " - $pngPath"
Write-Host " - $primaryIcoPath"
Write-Host " - $secondaryIcoPath"
