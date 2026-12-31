param([switch]$VerifyOnly)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$repo = $env:GITHUB_REPOSITORY
$run = $env:GITHUB_RUN_ID
if (!$VerifyOnly -and $env:GITHUB_ACTIONS -ne 'true') { throw 'Publish from GitHub Actions only' }
if ($repo -notmatch '^[\w.-]+/[\w.-]+$' -or $run -notmatch '^\d+$') { throw 'Invalid build reference' }

function Read-ReleaseApi([string]$Path) {
    gh api "repos/$repo/$Path" | ConvertFrom-Json
}
function Get-ReleaseDraft {
    $items = @(Read-ReleaseApi 'releases?per_page=100' | Where-Object tag_name -CEQ $tag)
    if ($items.Count -gt 1 -or ($items.Count -and !$items[0].draft)) { throw 'Release already exists' }
    if ($items.Count) { return $items[0] }
}

function Assert-ActionsDraft($Draft) {
    if (!$Draft.id -or !$Draft.draft -or $Draft.tag_name -cne $tag -or
        $Draft.author.login -cne 'github-actions[bot]' -or $Draft.author.type -ne 'Bot') {
        throw 'Only drafts created by github-actions[bot] for the current tag can be published'
    }
    foreach ($asset in $Draft.assets) {
        if ($asset.uploader.login -cne 'github-actions[bot]' -or $asset.uploader.type -ne 'Bot' -or
            $asset.name -cnotin $files) { throw 'Unexpected release asset or uploader' }
    }
}

$build = Read-ReleaseApi "actions/runs/$run"
$tag = $build.head_branch
if ($build.event -ne 'push' -or $build.path -ne '.github/workflows/windows.yml' -or
    $build.head_repository.full_name -ne $repo -or $tag -cnotmatch '^v\d+\.\d+\.\d+$' -or
    $env:GITHUB_EVENT_NAME -ne 'push' -or $env:GITHUB_REF -cne "refs/tags/$tag" -or
    $build.head_sha -cne $env:GITHUB_SHA -or (git rev-parse HEAD) -cne $env:GITHUB_SHA) { throw 'Invalid source run' }
$jobs = (Read-ReleaseApi "actions/runs/$run/jobs?filter=all&per_page=100").jobs
if (!($jobs | Where-Object { $_.name -eq 'release' -and $_.conclusion -eq 'success' -and $_.head_sha -eq $build.head_sha })) {
    throw 'Missing successful protected release job'
}
$sha = $build.head_sha
if ((Read-ReleaseApi "commits/refs/tags/$tag").sha -ne $sha) { throw 'Tag moved' }
$version = $tag.Substring(1)
$releaseNotes = & "$PSScriptRoot/release-notes.ps1" -Tag $tag
$artifacts = @((Read-ReleaseApi "actions/runs/$run/artifacts").artifacts |
    Where-Object { $_.name -eq 'RosenZu-Windows-x64' -and !$_.expired })
if ($artifacts.Count -ne 1 -or [string]$artifacts[0].id -cne $env:SIGNED_ARTIFACT_ID) {
    throw 'Expected the verified artifact from the successful signing job'
}
$artifact = $artifacts[0]
$work = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) (New-Guid).ToString())
$zip = Join-Path $work 'build.zip'
gh api "repos/$repo/actions/artifacts/$($artifact.id)/zip" > $zip
if ('sha256:' + (Get-FileHash $zip).Hash -ne $artifact.digest) { throw 'Build digest mismatch' }
$msi = "RosenZu_${version}_x64_en-US.msi"
$exe = "RosenZu_${version}_x64-setup.exe"
$files = @($msi, $exe, "$msi.sig", "$exe.sig", 'RosenZu-portable.zip', 'latest.json')
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    foreach ($entry in $archive.Entries) {
        if ($entry.Name -cnotin $files) { throw 'Unexpected artifact entry' }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $work $entry.Name))
    }
} finally { $archive.Dispose() }
$manifest = Get-Content -Raw (Join-Path $work 'latest.json') | ConvertFrom-Json
if ($manifest.version -cne $version) { throw 'Wrong update version' }
foreach ($key in 'windows-x86_64-msi','windows-x86_64-nsis','windows-x86_64') {
    $name = if ($key -eq 'windows-x86_64-msi') { $msi } else { $exe }
    $item = $manifest.platforms.$key
    $sig = (Get-Content -Raw (Join-Path $work "$name.sig")).Trim()
    if (!$sig -or $sig -cne $item.signature -or
        $item.url -cne "https://github.com/$repo/releases/download/$tag/$name") { throw "Invalid manifest entry $key" }
}
$sums = foreach ($name in $files) {
    (Get-FileHash (Join-Path $work $name)).Hash.ToLowerInvariant() + '  ' + $name
}
[IO.File]::WriteAllText((Join-Path $work 'SHA256SUMS.txt'), ($sums -join "`r`n") + "`r`n", [Text.Encoding]::ASCII)
$files += 'SHA256SUMS.txt'
$draft = Get-ReleaseDraft
if (!$draft) {
    if ($VerifyOnly) { throw 'Draft required for local verification' }
    # A new draft may not appear in the releases list immediately. Use the POST response.
    if ((Read-ReleaseApi "commits/refs/tags/$tag").sha -ne $sha) { throw 'Tag moved before draft creation' }
    $request = Join-Path $work 'draft.json'
    @{
        tag_name = $tag
        target_commitish = $sha
        draft = $true
        name = "RosenZu $version · Windows x64"
        body = "$releaseNotes`n`n[GitHub Actions #$run](https://github.com/$repo/actions/runs/$run) · [Source $sha](https://github.com/$repo/commit/$sha)"
    } | ConvertTo-Json | Set-Content -LiteralPath $request -Encoding utf8NoBOM
    $draft = gh api --method POST "repos/$repo/releases" --input $request | ConvertFrom-Json
}
Assert-ActionsDraft $draft
foreach ($name in $files) {
    if ($name -cnotin $draft.assets.name -and !$VerifyOnly) {
        gh release upload $tag (Join-Path $work $name) --repo $repo
    }
}
$release = Read-ReleaseApi "releases/$($draft.id)"
Assert-ActionsDraft $release
if (!$release.draft -or $release.tag_name -cne $tag -or $release.assets.Count -ne $files.Count) { throw 'Unexpected draft' }
foreach ($name in $files) {
    $asset = $release.assets | Where-Object name -CEQ $name
    if ($asset.state -ne 'uploaded' -or $asset.digest -ne ('sha256:' + (Get-FileHash (Join-Path $work $name)).Hash)) {
        throw "Draft digest mismatch for $name"
    }
}
Write-Host "Verified $tag at $sha with $($files.Count) assets from build $run"
if ($VerifyOnly) { return }
if ((Read-ReleaseApi "commits/refs/tags/$tag").sha -ne $sha) { throw 'Tag moved before publication' }
gh api --method PATCH "repos/$repo/releases/$($release.id)" -F draft=false -f make_latest=true --jq '.html_url'
