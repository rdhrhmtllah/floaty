# Membangun "Floaty Helper.exe" dengan kompilator C# bawaan Windows (.NET Framework 4).
$ErrorActionPreference = 'Stop'
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
Push-Location $PSScriptRoot
try {
  & $csc /nologo /target:winexe /optimize+ /warn:4 /codepage:65001 /win32icon:floaty.ico '/out:Floaty Helper.exe' /r:System.dll,System.Core.dll,System.Drawing.dll,System.Windows.Forms.dll FloatyHelper.cs
  if ($LASTEXITCODE -ne 0) { throw 'Helper gagal dibangun.' }
} finally { Pop-Location }
'Selesai: helper\Floaty Helper.exe'
