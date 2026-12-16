# 拉取随包本地字体（Noto Serif SC 500/600/700、Noto Sans SC 400/500）
# 产物：public/fonts/<family>/<NNN>.woff2 + src/assets/fonts-local.css
# 仅在更新字体时手动运行；构建与运行时零网络（宪法第 1 条 本地私有）。
# 字体许可证：SIL Open Font License 1.1（可随应用分发）。
$ErrorActionPreference = 'Stop'
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
$root = Split-Path -Parent $PSScriptRoot
$fontsRoot = Join-Path $root 'public\fonts'

$families = @(
  @{ name = 'Noto Serif SC'; slug = 'noto-serif-sc'; q = 'Noto+Serif+SC:wght@500;600;700' },
  @{ name = 'Noto Sans SC';  slug = 'noto-sans-sc';  q = 'Noto+Sans+SC:wght@400;500' }
)

$allCss = New-Object System.Text.StringBuilder
[void]$allCss.AppendLine('/* ============================================================')
[void]$allCss.AppendLine(' * 本地随包字体（宪法第 1 条：本地私有，零运行时外链）')
[void]$allCss.AppendLine(' * 来源：Google Fonts 官方切片（Noto Serif SC 500/600/700、Noto Sans SC 400/500），')
[void]$allCss.AppendLine(' *       许可证 SIL Open Font License 1.1（可随应用分发）。')
[void]$allCss.AppendLine(' * 文件位于 public/fonts/<family>/，由 scripts/fetch-local-fonts.ps1 生成；')
[void]$allCss.AppendLine(' * 每个 @font-face 带 unicode-range，浏览器只加载命中字符对应的切片。')
[void]$allCss.AppendLine(' * ============================================================ */')

foreach ($f in $families) {
  $cssUrl = "https://fonts.googleapis.com/css2?family=$($f.q)&display=swap"
  $css = (Invoke-WebRequest -Uri $cssUrl -Headers @{ 'User-Agent' = $ua } -TimeoutSec 30).Content
  $urls = [regex]::Matches($css, 'https://fonts\.gstatic\.com[^)]+') | ForEach-Object { $_.Value } | Select-Object -Unique
  $dir = Join-Path $fontsRoot $f.slug
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  $map = @{}
  $i = 0
  $bytes = 0
  foreach ($u in $urls) {
    $i++
    $file = ('{0:d3}.woff2' -f $i)
    $dest = Join-Path $dir $file
    Invoke-WebRequest -Uri $u -OutFile $dest -Headers @{ 'User-Agent' = $ua } -TimeoutSec 60
    $bytes += (Get-Item $dest).Length
    $map[$u] = "/fonts/$($f.slug)/$file"
  }
  Write-Output ("$($f.name): files=$i totalKB=" + [int]($bytes / 1024))
  $blocks = [regex]::Matches($css, '@font-face\s*\{[^}]*\}')
  foreach ($b in $blocks) {
    $txt = $b.Value
    $u = [regex]::Match($txt, 'https://fonts\.gstatic\.com[^)]+').Value
    if ($map.ContainsKey($u)) {
      $txt = $txt.Replace($u, $map[$u])
      [void]$allCss.AppendLine($txt.Trim())
    }
  }
}

$outCss = Join-Path $root 'src\assets\fonts-local.css'
[System.IO.File]::WriteAllText($outCss, $allCss.ToString(), (New-Object System.Text.UTF8Encoding($false)))
Write-Output ("styles written: $outCss")