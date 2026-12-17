@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = (Get-Location).Path; $startup = [Environment]::GetFolderPath('Startup'); $oldLnk = Join-Path $startup 'HizliIndir.lnk'; if (Test-Path $oldLnk) { Remove-Item $oldLnk -Force }; $lnk = Join-Path $startup 'Folia.lnk'; $ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut($lnk); $sc.TargetPath = 'powershell.exe'; $sc.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"scripts\start-app.ps1\"'; $sc.WorkingDirectory = $root; $sc.WindowStyle = 7; $sc.Description = 'folia'; $sc.Save()"

echo folia Windows baslangicina eklendi! Bilgisayar acildiginda otomatik baslayacak.
pause
endlocal
