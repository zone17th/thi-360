$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REPOSITORY -ne 'zone17th/thi-360' -or $env:GITHUB_REF -ne 'refs/heads/ci/UNI-3017-at-6e93aefc') { throw 'Dedicated hosted CI only' }

$start = [System.Diagnostics.ProcessStartInfo]::new()
$start.FileName = Join-Path ([Environment]::SystemDirectory) 'wsl.exe'
$start.Arguments = '--distribution Ubuntu-24.04 --exec bash e2e/ci-at/hold-distro.sh'
$start.UseShellExecute = $false
$start.CreateNoWindow = $true
$start.RedirectStandardInput = $true
$start.RedirectStandardOutput = $true
$holder = [System.Diagnostics.Process]::Start($start)
try {
    $ready = $holder.StandardOutput.ReadLineAsync()
    if (!$ready.Wait(15000) -or $ready.Result -cne 'UIBASE_WSL_READY' -or $holder.HasExited) { throw 'WSL holder did not start' }
    Write-Host 'WSL foreground holder ready'
    wsl.exe --distribution Ubuntu-24.04 -u root -- bash e2e/ci-at/services.sh
    if ($LASTEXITCODE) { throw 'Backing services did not become ready' }
    try {
        & ./e2e/ci-at/lifetime.ps1 before
        if ($LASTEXITCODE -ne 0 -or $holder.HasExited) { throw 'Service lifetime not confirmed before startup' }
        & ./e2e/ci-at/database-and-shells.ps1
        $suite = $LASTEXITCODE
    } finally {
        & ./e2e/ci-at/lifetime.ps1 after
        $after = $LASTEXITCODE
    }
    if ($holder.HasExited) { throw 'WSL holder exited before final observation' }
    if ($suite -ne 0) { exit $suite }
    exit $after
} finally {
    try {
        $holder.StandardInput.Close()
        if (!$holder.WaitForExit(5000)) {
            $holder.Kill()
            if (!$holder.WaitForExit(5000)) { throw 'WSL holder did not exit' }
        }
        Write-Host 'WSL foreground holder released'
    } finally { $holder.Dispose() }
}
