# Mencopot helper Floaty. Pendaftaran milik folder lain tidak disentuh.
param([string]$Folder = "$env:LOCALAPPDATA\Floaty", [string]$Registri = 'HKCU:\Software')
$ErrorActionPreference = 'Stop'
$nama = 'app.pipsenja.fullscreen'
$tujuan = Join-Path $Folder 'Floaty Helper.exe'
$berkas = Join-Path $Folder "$nama.json"
foreach ($k in "$Registri\Google\Chrome\NativeMessagingHosts\$nama", "$Registri\BraveSoftware\Brave-Browser\NativeMessagingHosts\$nama") {
  if ((Test-Path $k) -and (Get-Item $k).GetValue('') -eq $berkas) { Remove-Item $k }
}
Get-Process 'Floaty Helper' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $tujuan } | Stop-Process -Force
Start-Sleep -Milliseconds 500
foreach ($f in $tujuan, $berkas) { if (Test-Path $f) { Remove-Item $f -Force } }
if ((Test-Path $Folder) -and -not (Get-ChildItem $Folder -Force)) { Remove-Item $Folder }
'Helper Floaty sudah dicopot.'
