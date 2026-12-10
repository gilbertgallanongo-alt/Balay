param([string]$BaseUrl = 'http://localhost:3000')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $root 'docs\evidence\screenshots'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$health = Invoke-RestMethod "$BaseUrl/api/health"
if (-not $health.ok) { throw 'Balay health check failed.' }
$browser = @("${env:ProgramFiles}\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "${env:ProgramFiles}\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome or Edge not found.' }
$pages = [ordered]@{ architecture = "$BaseUrl/architecture"; comparison = "$BaseUrl/compare" }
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
    $profile = Join-Path $env:TEMP ('balay-capture-' + [guid]::NewGuid().ToString())
    if (Test-Path $file) { Remove-Item $file }
    $argsList = @('--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1',"--window-size=$size",'--virtual-time-budget=2000',"--user-data-dir=`"$profile`"","--screenshot=`"$file`"", "`"$($pages[$name])`"")
    $p = Start-Process -FilePath $browser -ArgumentList $argsList -PassThru
    if (-not $p.WaitForExit(60000)) { Stop-Process -Id $p.Id -Force; throw "Capture timed out: $name $view" }
    if (-not (Test-Path $file)) { throw "Screenshot missing: $file" }
    Write-Host "Saved $name-$view.png"
  }
}
Write-Host "Screenshots saved in $out. Open and review all eight PNG files."
