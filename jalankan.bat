@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

REM Steam Indie: klik ganda berkas ini. Hanya jalan di komputer ini, tidak diunggah.

echo.
echo  Steam Indie
echo  Aplikasi dibuka di komputer ini saja.
echo.

REM Cari Python: py -3 dulu, lalu python di PATH.
set "PY="
where py >nul 2>&1
if not errorlevel 1 (
  py -3 -c "import sys" >nul 2>&1
  if not errorlevel 1 set "PY=py -3"
)
if not defined PY (
  where python >nul 2>&1
  if not errorlevel 1 set "PY=python"
)
if not defined PY (
  echo Tidak menemukan Python.
  echo Pasang Python 3, centang "Add python.exe to PATH", lalu klik berkas ini lagi.
  goto :gagal
)

REM Buat .venv sekali, lalu pakai Python di dalamnya.
if not exist ".venv\Scripts\python.exe" (
  echo Membuat folder .venv ...
  %PY% -m venv .venv
  if errorlevel 1 (
    echo Gagal membuat .venv.
    goto :gagal
  )
)
set "VPY=.venv\Scripts\python.exe"

REM Periksa juga pustaka pendamping yang dibutuhkan untuk analisis.
"%VPY%" -c "import streamlit, plotly, duckdb, pyarrow, pandas, sklearn, filelock, requests" >nul 2>&1
if errorlevel 1 (
  if not exist "requirements.txt" (
    echo Berkas requirements.txt tidak ditemukan.
    goto :gagal
  )
  echo Memasang pustaka dari requirements.txt ...
  "%VPY%" -m pip install -r requirements.txt
  if errorlevel 1 (
    echo Gagal memasang pustaka.
    goto :gagal
  )
)

if not exist "data\processed\games.parquet" (
  echo Data belum siap: data\processed\games.parquet tidak ditemukan.
  echo Tunggu data selesai diproses, lalu klik berkas ini lagi.
  goto :gagal
)

if not exist "app.py" (
  echo Berkas app.py belum ada. Tunggu aplikasi selesai dibuat, lalu klik berkas ini lagi.
  goto :gagal
)

echo Buka alamat lokal yang tercetak di bawah. Tekan Ctrl+C untuk berhenti.
"%VPY%" -m streamlit run app.py --server.address 127.0.0.1 --server.headless true
if errorlevel 1 goto :gagal
exit /b 0

:gagal
echo.
pause
exit /b 1
