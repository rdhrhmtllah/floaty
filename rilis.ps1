# Membuat dist\Floaty-<versi>.zip berisi ekstensi dan helper.
$ErrorActionPreference = 'Stop'
$versi = (Get-Content "$PSScriptRoot\ekstensi\manifest.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
& "$PSScriptRoot\helper\bangun.ps1"
$dist = "$PSScriptRoot\dist"; $isi = "$dist\Floaty-$versi"
if (Test-Path $isi) { Remove-Item $isi -Recurse -Force }
New-Item -ItemType Directory -Force "$isi\helper" | Out-Null
Copy-Item "$PSScriptRoot\ekstensi" "$isi\ekstensi" -Recurse
foreach ($f in 'Floaty Helper.exe', 'Pasang Helper.cmd', 'Copot Helper.cmd', 'pasang.ps1', 'copot.ps1', 'Hilangkan Bar.cmd', 'pintasan.ps1') { Copy-Item "$PSScriptRoot\helper\$f" "$isi\helper" }
Copy-Item "$PSScriptRoot\CARA-PAKAI.md" $isi
$zip = "$dist\Floaty-$versi.zip"
if (Test-Path $zip) { Remove-Item $zip }
Compress-Archive -Path $isi -DestinationPath $zip
Get-FileHash $zip -Algorithm SHA256 | Select-Object Hash, Path | Format-List
