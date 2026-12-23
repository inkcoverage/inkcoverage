param(
    [Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9_]+@[a-zA-Z0-9.-]+$')][string]$Server,
    [Parameter(Mandatory)][string]$Key,
    [string]$Revision = 'HEAD'
)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $commit = git rev-parse --verify "$Revision^{commit}"
    if ($LASTEXITCODE -ne 0) { throw 'Unknown revision' }
    $stage = '/opt/inkcoverage-release-' + [guid]::NewGuid().ToString('N')
    $dir = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString('N')))
    $bundle = Join-Path $dir.FullName 'bundle.tar.gz'
    git archive --format=tar.gz --output=$bundle $commit
    if ($LASTEXITCODE -ne 0) { throw 'Cannot package source' }
    $hash = (Get-FileHash -Algorithm SHA256 $bundle).Hash.ToLowerInvariant()
    $options = @('-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=10','-i',$Key)
    ssh @options $Server "mkdir -m 700 $stage"
    if ($LASTEXITCODE -ne 0) { throw 'Cannot create private staging directory' }
    scp @options $bundle "${Server}:$stage/"
    if ($LASTEXITCODE -ne 0) { throw 'Upload failed' }
    ssh @options $Server "cd $stage && echo '$hash  bundle.tar.gz' | sha256sum -c - && tar -xOzf bundle.tar.gz deploy/release.sh > release.sh && bash release.sh $hash"
    if ($LASTEXITCODE -ne 0) { throw "Release failed. Check $stage and the previous service." }
} finally {
    Pop-Location
}
