$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$icon = Join-Path $PSScriptRoot 'scout.ico'
$code = Join-Path $PSScriptRoot 'ScoutLauncher.cs'
$target = Join-Path (Split-Path -Parent $PSScriptRoot) 'Scout.exe'
& $compiler /nologo /target:winexe /utf8output /codepage:65001 /optimize+ "/out:$target" "/win32icon:$icon" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll $code
if ($LASTEXITCODE -ne 0) {throw 'Could not rebuild Scout. Exit the running tray app before rebuilding.'}
