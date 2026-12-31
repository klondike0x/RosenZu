param([Parameter(Mandatory)][string]$Tag)
$ErrorActionPreference = 'Stop'
if ($Tag -cnotmatch '^v\d+\.\d+\.\d+$') { throw "Invalid release tag: $Tag" }
$version = $Tag.Substring(1)
$path = Join-Path $PSScriptRoot "../.github/changelog/$version.md"
if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing changelog for $Tag" }
$text = [IO.File]::ReadAllText($path).Replace("`r`n", "`n").Trim()
$heading, $body = $text -split "`n", 2
if ($heading -cne "# RosenZu $version · Windows x64" -or [string]::IsNullOrWhiteSpace($body)) {
    throw "Wrong version heading or empty changelog for $Tag"
}
if ($body -match '(?im)^>\s*\*\*Draft / Черновик\*\*') { throw "Changelog for $Tag is still a draft" }
$body.Trim()
