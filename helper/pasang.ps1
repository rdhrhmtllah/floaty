# Memasang helper Floaty untuk pengguna Windows ini. Tidak perlu akses administrator.
param([string]$Folder = "$env:LOCALAPPDATA\Floaty", [string]$Registri = 'HKCU:\Software')
$ErrorActionPreference = 'Stop'
$nama = 'app.pipsenja.fullscreen'
$asal = @('chrome-extension://dcnanaeeggfnnhijfhmmelpjkppkfjfh/')
$sumber = Join-Path $PSScriptRoot 'Floaty Helper.exe'
if (-not (Test-Path $sumber)) { throw 'Floaty Helper.exe tidak ditemukan. Ekstrak seluruh isi ZIP dulu, atau jalankan bangun.ps1.' }
# Noe dan Dia membaca pendaftaran milik Chrome.
$kunci = "$Registri\Google\Chrome\NativeMessagingHosts\$nama", "$Registri\BraveSoftware\Brave-Browser\NativeMessagingHosts\$nama"

# Ekstensi yang sudah terdaftar sebelumnya tetap boleh memakai helper.
foreach ($k in $kunci) {
  if (-not (Test-Path $k)) { continue }
  $lama = (Get-Item $k).GetValue('')
  if ($lama -and (Test-Path $lama)) { $asal += @((Get-Content $lama -Raw -Encoding UTF8 | ConvertFrom-Json).allowed_origins) }
}

$tujuan = Join-Path $Folder 'Floaty Helper.exe'
New-Item -ItemType Directory -Force $Folder | Out-Null
Get-Process 'Floaty Helper' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $tujuan } | Stop-Process -Force
for ($i = 0; ; $i++) {
  try { Copy-Item $sumber $tujuan -Force; break } catch { if ($i -ge 10) { throw }; Start-Sleep -Milliseconds 300 }
}
Unblock-File $tujuan
$berkas = Join-Path $Folder "$nama.json"
$isi = [ordered]@{ name = $nama; description = 'Floaty Helper'; path = $tujuan; type = 'stdio'; allowed_origins = @($asal | Select-Object -Unique) } | ConvertTo-Json
[IO.File]::WriteAllText($berkas, $isi, (New-Object Text.UTF8Encoding $false))
foreach ($k in $kunci) {
  New-Item -Path $k -Force | Out-Null
  Set-Item -Path $k -Value $berkas
}
"Helper Floaty terpasang di $Folder"
'Muat ulang ekstensi Floaty di browser. Helper menyala sendiri saat PiP dibuka.'
