$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$electronExe = Join-Path $root 'node_modules\electron\dist\electron.exe'

if (Test-Path $electronExe) {
  Start-Process -FilePath $electronExe -ArgumentList '.' -WorkingDirectory $root
} else {
  Start-Process -FilePath 'npx.cmd' -ArgumentList 'electron', '.' -WorkingDirectory $root -WindowStyle Hidden
}
