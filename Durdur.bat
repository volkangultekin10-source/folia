@echo off
chcp 65001 >nul
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'electron.exe' -and $_.CommandLine -like '*H*zl*ndir*') -or $_.Name -like 'Folia*' -or ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*server\index.js*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
echo folia durduruldu.
timeout /t 2 /nobreak >nul
endlocal
