param(
    [string]$Release = 'src-tauri/target/release',
    [string]$Destination = 'latest.json',
    [string]$Notes = '',
    [switch]$TrustedKey
)
$ErrorActionPreference = 'Stop'
$repository = (Get-Content -Raw src/project-links.json | ConvertFrom-Json).repository.TrimEnd('/')
$config = Get-Content -Raw src-tauri/tauri.conf.json | ConvertFrom-Json
if ($TrustedKey) { $config.plugins.updater.pubkey = (Get-Content -Raw scripts/verify/updater.pub).Trim() }
$version = $config.version
if ($repository -cnotmatch '^https://github\.com/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+$' -or
    !$config.plugins.updater.pubkey.Trim() -or !$config.plugins.updater.requireSignedVersion) {
    throw 'Set the repository URL, updater public key and requireSignedVersion before packaging.'
}
if ($version -notmatch '^\d+\.\d+\.\d+$' -or $version -ne (Get-Content -Raw package.json | ConvertFrom-Json).version) {
    throw 'Use the same stable version in package.json and tauri.conf.json.'
}
if ($env:GITHUB_REF_TYPE -eq 'tag' -and $env:GITHUB_REF_NAME -cne "v$version") {
    throw 'The release tag does not match the application version.'
}
$platforms = [ordered]@{}
foreach ($kind in 'msi', 'nsis') {
    $name = if ($kind -eq 'msi') { "RosenZu_${version}_x64_en-US.msi" } else { "RosenZu_${version}_x64-setup.exe" }
    $file = Get-Item -LiteralPath (Join-Path $Release "bundle/$kind/$name")
    $sig = Get-Item -LiteralPath ($file.FullName + '.sig')
    $signature = (Get-Content -Raw -LiteralPath $sig.FullName).Trim()
    if (!$signature -or $sig.LastWriteTimeUtc -lt $file.LastWriteTimeUtc) { throw "Missing or stale signature for $name" }
    $platforms["windows-x86_64-$kind"] = @{
        url = "$repository/releases/download/v$version/$name"
        signature = $signature
    }
}
$platforms['windows-x86_64'] = $platforms['windows-x86_64-nsis']
$json = [ordered]@{
    version = $version
    notes = $Notes
    pub_date = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
    platforms = $platforms
} | ConvertTo-Json -Depth 5
[IO.File]::WriteAllText($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination), $json, [Text.UTF8Encoding]::new($false))
