# Pasang atau perbarui Floaty:
#   irm https://raw.githubusercontent.com/rdhrhmtllah/floaty/main/install.ps1 | iex
param(
  [string]$Folder = "$HOME\Floaty",
  [string]$FolderHelper = "$env:LOCALAPPDATA\Floaty",
  [string]$Registri = 'HKCU:\Software'
)
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $ekstensi = Join-Path $Folder 'ekstensi'
  $manifest = Join-Path $ekstensi 'manifest.json'
  $sudahAda = Test-Path $ekstensi
  if ($sudahAda -and -not ((Test-Path $manifest) -and (Get-Content $manifest -Raw) -match '"name":\s*"Floaty"')) {
    throw "Folder $ekstensi sudah ada tapi isinya bukan Floaty. Pindahkan dulu, lalu coba lagi."
  }

  Write-Host 'Mengunduh Floaty...'
  $rilis = Invoke-RestMethod 'https://api.github.com/repos/rdhrhmtllah/floaty/releases/latest' -UseBasicParsing
  $aset = $rilis.assets | Where-Object { $_.name -like 'Floaty-*.zip' } | Select-Object -First 1
  if (-not $aset) { throw 'File rilis tidak ketemu.' }
  $sementara = Join-Path ([IO.Path]::GetTempPath()) ('floaty-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory $sementara | Out-Null
  try {
    $zip = Join-Path $sementara 'floaty.zip'
    # Lewat ID file, karena alamat unduhan biasa bisa masih memberi file lama dari cache.
    for ($i = 1; ; $i++) {
      try {
        Invoke-WebRequest $aset.url -Headers @{ Accept = 'application/octet-stream' } -OutFile $zip -UseBasicParsing
        $sidik = 'sha256:' + (Get-FileHash $zip -Algorithm SHA256).Hash
        if ($aset.digest -and $aset.digest -ne $sidik) { throw 'File yang terunduh rusak. Coba lagi beberapa menit lagi.' }
        break
      } catch { if ($i -ge 3) { throw }; Start-Sleep -Seconds 3 }
    }
    Expand-Archive $zip "$sementara\isi"
    $isi = (Get-ChildItem "$sementara\isi" -Directory | Select-Object -First 1).FullName

    New-Item -ItemType Directory -Force $Folder | Out-Null
    foreach ($bagian in 'ekstensi', 'helper') {
      $tujuan = Join-Path $Folder $bagian
      if (Test-Path $tujuan) { Remove-Item $tujuan -Recurse -Force }
      Copy-Item "$isi\$bagian" $tujuan -Recurse
    }
    Write-Host 'Memasang helper...'
    & powershell -NoProfile -ExecutionPolicy Bypass -File "$Folder\helper\pasang.ps1" -Folder $FolderHelper -Registri $Registri | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Helper gagal dipasang. Coba jalankan $Folder\helper\Pasang Helper.cmd" }
  } finally { Remove-Item $sementara -Recurse -Force -ErrorAction SilentlyContinue }

  Write-Host ''
  if ($sudahAda) {
    Write-Host "Floaty sudah diperbarui ke $($rilis.tag_name)." -ForegroundColor Green
    Write-Host 'Buka halaman ekstensi, klik muat ulang di kartu Floaty, lalu refresh tab videonya.'
  } else {
    try { Set-Clipboard $ekstensi; $salin = ' (sudah disalin, tinggal Ctrl+V)' } catch { $salin = '' }
    Write-Host "Floaty $($rilis.tag_name) sudah terunduh. Tinggal dikenalkan ke browser:" -ForegroundColor Green
    Write-Host '  1. Buka chrome://extensions'
    Write-Host '  2. Nyalakan Developer mode di pojok kanan atas'
    Write-Host '  3. Klik Load unpacked, lalu pilih folder ini' -NoNewline; Write-Host "${salin}:"
    Write-Host "     $ekstensi" -ForegroundColor Cyan
  }
}
