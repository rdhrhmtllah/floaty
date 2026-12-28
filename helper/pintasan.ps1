# Menambah satu pengaturan mesin di pintasan browser supaya bar jendela PiP bisa disembunyikan helper.
#   .\pintasan.ps1                      Brave dan Noe
#   .\pintasan.ps1 -Browser Chrome      Chrome
#   .\pintasan.ps1 -Kembalikan          kembali seperti semula
param([string[]]$Browser = @('Brave', 'Noe'), [switch]$Kembalikan, [switch]$Sistem, [string[]]$Folder)
$ErrorActionPreference = 'Stop'
$fitur = 'RemoveRedirectionBitmap'
$program = @{ Brave = 'brave.exe'; Noe = 'Noe.exe'; Chrome = 'chrome.exe' }
$nama = @($Browser | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
foreach ($n in $nama) { if (-not $program.ContainsKey($n)) { throw "Browser tidak dikenal: $n. Pilihannya Brave, Noe, atau Chrome." } }
$exe = @($nama | ForEach-Object { $program[$_] })
$milikSistem = "$env:ProgramData\Microsoft\Windows\Start Menu\Programs", "$env:PUBLIC\Desktop"
$milikku = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", [Environment]::GetFolderPath('Desktop'),
  "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"
if (-not $Folder) { $Folder = if ($Sistem) { $milikSistem } else { $milikku + $milikSistem } }

function Get-ArgumenBaru([string]$lama) {
  $pola = '--disable-features=("?)([^\s"]*)\1'
  $ada = [regex]::Match($lama, $pola)
  $isi = @(if ($ada.Success) { $ada.Groups[2].Value -split ',' | Where-Object { $_ -and $_ -ne $fitur } })
  if (-not $Kembalikan) { $isi += $fitur }
  # Chromium hanya memakai --disable-features yang terakhir, jadi isinya digabung.
  $baru = if ($isi.Count) { '--disable-features=' + ($isi -join ',') } else { '' }
  if ($ada.Success) { $hasil = $lama.Remove($ada.Index, $ada.Length).Insert($ada.Index, $baru) } else { $hasil = "$lama $baru" }
  ($hasil -replace '\s{2,}', ' ').Trim()
}

$shell = New-Object -ComObject WScript.Shell
$perluAdmin = $false; $ketemu = 0
foreach ($f in $Folder) {
  foreach ($berkas in @(Get-ChildItem $f -Filter *.lnk -ErrorAction SilentlyContinue)) {
    $p = $shell.CreateShortcut($berkas.FullName)
    # Pintasan aplikasi web dan profil memakai program lain atau argumen sendiri, yang tetap dipertahankan.
    if (-not $p.TargetPath -or (Split-Path $p.TargetPath -Leaf) -notin $exe) { continue }
    $ketemu++
    $baru = Get-ArgumenBaru $p.Arguments
    if ($baru -eq $p.Arguments) { "Sudah pas: $($berkas.FullName)"; continue }
    $p.Arguments = $baru
    try { $p.Save(); "Diubah: $($berkas.FullName)" }
    catch { if ($Sistem) { throw }; $perluAdmin = $true }
  }
}
if (-not $ketemu) { "Pintasan $($nama -join ' atau ') tidak ditemukan."; return }
if ($perluAdmin) {
  'Pintasan ini dipakai semua pengguna, jadi Windows akan minta izin admin.'
  $arg = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Sistem -Browser $($nama -join ',')"
  if ($Kembalikan) { $arg += ' -Kembalikan' }
  try { $h = Start-Process powershell -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList $arg }
  catch { throw 'Izin admin ditolak, jadi pintasannya belum berubah.' }
  if ($h.ExitCode) { throw 'Pintasan belum berhasil diubah.' }
  'Pintasan sistem sudah diubah.'
}
'Tutup browsernya sampai benar-benar mati, lalu buka lagi lewat pintasan itu.'
