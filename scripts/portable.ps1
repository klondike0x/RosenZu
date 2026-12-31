param([string]$Release = 'src-tauri/target/release', [string]$Destination = 'RosenZu-portable.zip')
$ErrorActionPreference = 'Stop'
$files = @(
    (Join-Path $Release 'rosenzu.exe'),
    (Join-Path $Release 'rosenzu-mcp.exe'),
    'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md'
)
Compress-Archive -LiteralPath $files -DestinationPath $Destination
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::Open((Resolve-Path -LiteralPath $Destination).Path, 'Update')
try {
    $assets = @('src-tauri/icons/128x128@2x.png', 'examples/sky-post.png', 'examples/rosenzu-demo.gif')
    $assets += Get-ChildItem -LiteralPath 'docs' -File |
        Where-Object { $_.Extension -in '.md', '.txt' } |
        ForEach-Object { 'docs/' + $_.Name }
    foreach ($asset in $assets) {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Resolve-Path -LiteralPath $asset).Path, $asset) | Out-Null
    }
} finally { $archive.Dispose() }
