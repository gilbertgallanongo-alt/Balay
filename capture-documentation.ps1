param([string]$BaseUrl = 'http://localhost:3000')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $root 'docs\evidence\screenshots'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$health = Invoke-RestMethod "$BaseUrl/api/health"
if (-not $health.ok) { throw 'Balay health check failed.' }
$browser = @("${env:ProgramFiles}\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "${env:ProgramFiles}\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome or Edge not found.' }
$pages = [ordered]@{ home = "$BaseUrl/"; architecture = "$BaseUrl/architecture"; comparison = "$BaseUrl/compare" }
foreach ($name in @('baseline','engineered')) {
  $path = Join-Path $root "evidence-preview\$name.html"
  if (-not (Test-Path $path)) { throw "Missing preview: $path" }
  $pages[$name] = ([System.Uri]::new($path)).AbsoluteUri
}
foreach ($route in @('architecture','compare')) { Invoke-WebRequest -UseBasicParsing "$BaseUrl/$route" | Out-Null }
foreach ($name in $pages.Keys) {
  foreach ($view in @('desktop','mobile')) {
    $size = if ($view -eq 'desktop') { '1440,900' } else { '390,844' }
    $file = Join-Path $out "$name-$view.png"
    if (Test-Path $file) { Remove-Item $file }
    $channel = if ($browser -like '*msedge.exe') { 'msedge' } else { 'chrome' }
    & npx.cmd --yes playwright screenshot --channel $channel --viewport-size $size --wait-for-timeout 2000 --full-page $pages[$name] $file
    if ($LASTEXITCODE -ne 0) { throw "Capture failed: $name $view" }
    if (-not (Test-Path $file)) { throw "Screenshot missing: $file" }
    Write-Host "Saved $name-$view.png"
  }
}
Write-Host "Screenshots saved in $out. Review all ten PNG files."

Push-Location $root
try {
  npm test | Tee-Object -FilePath (Join-Path $root 'docs/evidence/tests-latest.txt')
  if ($LASTEXITCODE -ne 0) { throw 'Unit tests failed' }
  npm run demo:counts | Tee-Object -FilePath (Join-Path $root 'docs/evidence/counts-latest.txt')
  node scripts/compare.js | Tee-Object -FilePath (Join-Path $root 'docs/evidence/comparison-latest.txt')
} finally { Pop-Location }
