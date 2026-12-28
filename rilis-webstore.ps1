# Membuat dist\webstore\Floaty-webstore-<versi>.zip untuk diunggah ke Chrome Web Store.
param([string]$Nama = 'Floaty PiP: Video, Subtitle, dan Reels')
$ErrorActionPreference = 'Stop'
$utf8 = New-Object Text.UTF8Encoding $false
$dist = "$PSScriptRoot\dist\webstore"; $isi = "$dist\paket"
if (Test-Path $isi) { Remove-Item $isi -Recurse -Force }
New-Item -ItemType Directory -Force $dist | Out-Null
Copy-Item "$PSScriptRoot\ekstensi" $isi -Recurse
# Ikon toko punya tepi kosong 16 px sesuai aturan Google.
Copy-Item "$PSScriptRoot\toko\icon-128.png" "$isi\icon-128.png" -Force
$berkas = "$isi\manifest.json"
$teks = [IO.File]::ReadAllText($berkas, $utf8)
$versi = ($teks | ConvertFrom-Json).version
# Web Store memberi kunci sendiri.
$teks = $teks -replace '(?m)^\s*"key":.*\r?\n', ''
$teks = $teks -replace '(?m)^  "name": "Floaty",', "  `"name`": `"$Nama`",`n  `"short_name`": `"Floaty`","
$teks = $teks -replace '(?m)^  "description": ".*",', '  "description": "Video apa pun di jendela kecil yang selalu di atas. Subtitle ikut, kecepatan bisa diatur, dan bisa buat Reels juga.",'
[IO.File]::WriteAllText($berkas, $teks, $utf8)
$m = $teks | ConvertFrom-Json
if ($m.key -or $m.name -ne $Nama -or $m.name.Length -gt 75 -or $m.description.Length -gt 132) { throw 'Manifest untuk Web Store belum benar.' }
$zip = "$dist\Floaty-webstore-$versi.zip"
if (Test-Path $zip) { Remove-Item $zip }
Compress-Archive -Path "$isi\*" -DestinationPath $zip
"Selesai: $zip"
