param([Parameter(Mandatory)][ValidateSet('before','after')][string]$Phase)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REPOSITORY -ne 'zone17th/thi-360' -or $env:GITHUB_REF -ne 'refs/heads/ci/UNI-3017-at-6e93aefc') { throw 'Dedicated hosted CI only' }
$running = @(wsl.exe --list --running --quiet 2>$null | ForEach-Object { "$_".Replace([string][char]0,'').Trim() })
if ($LASTEXITCODE -ne 0 -or $running -cnotcontains 'Ubuntu-24.04') {
    Write-Host "$Phase Ubuntu-24.04=not-observed-running postgres=unobserved"
    exit 1
}
wsl.exe --distribution Ubuntu-24.04 -u root -- bash e2e/ci-at/lifetime.sh $Phase
exit $LASTEXITCODE
