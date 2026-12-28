# Menambah pengaturan mesin di pintasan Noe supaya bar jendela PiP bisa disembunyikan.
# Tidak dibutuhkan lagi setelah Noe dipasang dari versi yang sudah memuatnya.
$tambahan = '--disable-features=RemoveRedirectionBitmap'
$shell = New-Object -ComObject WScript.Shell
$daftar = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Noe.lnk",
  "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\Noe.lnk"
foreach ($berkas in $daftar) {
  if (-not (Test-Path $berkas)) { "tidak ada: $berkas"; continue }
  $p = $shell.CreateShortcut($berkas)
  if ($p.TargetPath -notlike '*\Noe.exe') { "bukan Noe: $berkas"; continue }
  if ($p.Arguments -notlike "*$tambahan*") { $p.Arguments = ($p.Arguments + ' ' + $tambahan).Trim(); $p.Save() }
  "OK $berkas [$($shell.CreateShortcut($berkas).Arguments)]"
}
