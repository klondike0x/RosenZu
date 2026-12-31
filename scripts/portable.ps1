param([string]$Release = 'src-tauri/target/release', [string]$Destination = 'RosenZu-portable.zip')
$ErrorActionPreference = 'Stop'
$files = @(
    (Join-Path $Release 'rosenzu.exe'),
    (Join-Path $Release 'rosenzu-mcp.exe'),
    'CONTRIBUTING.md', 'README.md', 'README.en.md', 'CHANGELOG.md', 'MCP.md', 'SECURITY.md', 'UPDATES.md', 'RELEASE.md',
    'LICENSE', 'LICENSE-MIT', 'LICENSE-Caveat.txt', 'LICENSE-Manrope.txt'
)
Compress-Archive -LiteralPath $files -DestinationPath $Destination
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::Open((Resolve-Path -LiteralPath $Destination).Path, 'Update')
try {
    foreach ($asset in 'src-tauri/icons/128x128@2x.png', 'examples/sky-post.png') {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Resolve-Path -LiteralPath $asset).Path, $asset) | Out-Null
    }
} finally { $archive.Dispose() }
