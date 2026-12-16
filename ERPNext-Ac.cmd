@echo off
title ERPNext Baslat
echo ERPNext baslatiliyor. Ilk acilis birkac dakika surebilir.
echo Ubuntu sifresi istenirse yazip Enter'a basin. Yazarken gorunmez.
echo Ubuntu penceresi acilacak. ERPNext'i kullanirken o pencereyi kapatmayin.
echo.

where wsl.exe >nul 2>&1
if errorlevel 1 goto start_error
start "ERPNext - Ubuntu - Kapatmayin" wsl.exe -d Ubuntu

wsl.exe -d Ubuntu -- bash -c "cd ~/frappe_docker && sudo docker compose -f pwd.yml up -d"
if errorlevel 1 goto start_error

echo.
echo ERPNext'in hazir olmasi bekleniyor...
powershell.exe -NoProfile -Command "$deadline = (Get-Date).AddMinutes(3); while ((Get-Date) -lt $deadline) { try { $response = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:8080/login' -TimeoutSec 4; if ($response.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Seconds 3 }; exit 1"
if errorlevel 1 goto timeout

echo ERPNext hazir. Tarayici aciliyor...
start "" "http://localhost:8080"
echo.
echo ERPNext kullanilirken bu pencereyi KAPATMAYIN, kucultebilirsiniz.
echo Bilgisayar uykuya girerse veya kapanirsa ERPNext'e erisim kesilebilir.
wsl.exe -d Ubuntu -- bash -c "while true; do sleep 3600; done"
echo.
echo Ubuntu baglantisi kapandi. ERPNext'e erisilemiyorsa bu dosyayi tekrar acin.
pause
exit /b 0

:start_error
echo.
echo ERPNext baslatilamadi. Yukaridaki hata mesajini kontrol edin.
echo Sifreyi veya ozel bilgileri ekran goruntusunde paylasmayin.
pause
exit /b 1

:timeout
echo.
echo ERPNext 3 dakika icinde yanit vermedi. Daha uzun suruyor olabilir.
echo Biraz bekleyip tarayicida http://localhost:8080 adresini deneyin.
echo Acilmazsa bu pencerenin ekran goruntusunu alin.
pause
exit /b 1
