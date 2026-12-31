#!/usr/bin/env pwsh
# Builds the Windows release: the portable exe and the NSIS/MSI installers.
#
# cargo and rustc live in %USERPROFILE%\.cargo\bin, a folder a fresh terminal session does
# not always inherit, so it is added to PATH before `tauri build` runs. Tauri rebuilds the
# frontend itself through `beforeBuildCommand` (`npm run build`).

$ErrorActionPreference = 'Stop'

$cargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
if (Test-Path $cargoBin) {
    $env:PATH = "$cargoBin;$env:PATH"
}

npm.cmd run tauri build
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

$artifacts = Get-Item @(
    'src-tauri/target/release/rosenzu.exe',
    'src-tauri/target/release/bundle/nsis/*.exe',
    'src-tauri/target/release/bundle/msi/*.msi'
) -ErrorAction SilentlyContinue

if ($artifacts) {
    Write-Host ''
    Write-Host 'Artifacts'
    $artifacts |
        Select-Object FullName, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB, 2) } }, LastWriteTime |
        Format-Table -AutoSize
}
