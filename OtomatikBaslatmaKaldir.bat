@echo off
chcp 65001 >nul
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$startup = [Environment]::GetFolderPath('Startup'); foreach ($name in @('Folia.lnk','HizliIndir.lnk')) { $lnk = Join-Path $startup $name; if (Test-Path $lnk) { Remove-Item $lnk -Force } }; Write-Host 'folia otomatik baslatma kaldirildi.'"
pause
endlocal
