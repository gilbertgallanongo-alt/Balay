$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if (!(Test-Path .env)) { throw 'Copy your existing private .env first.' }
New-Item -ItemType Directory -Force docs/evidence | Out-Null
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
function Run-Check($name, [scriptblock]$command) {
  & $command 2>&1 | Tee-Object -FilePath "docs/evidence/$name.txt"
  if ($LASTEXITCODE -ne 0) { throw "$name failed; see evidence log." }
}
Run-Check install { npm ci }
Run-Check migration { npm run db:migrate }
Run-Check counts { npm run demo:counts }
Run-Check syntax { npm run check }
Run-Check tests { npm test }
Run-Check comparison { node scripts/compare.js }
Write-Host 'Local checks finished. No seed, deployment or GitHub actions performed.'
