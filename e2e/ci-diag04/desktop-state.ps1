param([Parameter(Mandatory)][ValidateSet('preflight','absent','owned','window','launch')][string]$Action,
      [string]$Value, [string]$ExpectedOwner)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:GITHUB_REPOSITORY -cne 'zone17th/thi-360' -or
    $env:GITHUB_REF -cne 'refs/heads/ci/UNI-3017-diag04-6e93aefc') { throw 'Dedicated fixture only' }
$session = [Diagnostics.Process]::GetCurrentProcess().SessionId
if ($session -le 0) { throw 'No interactive session' }
$narrator = Join-Path $env:windir 'System32/Narrator.exe'
$edge = Join-Path ${env:ProgramFiles(x86)} 'Microsoft/Edge/Application/msedge.exe'
function SameSession($name) {
    # An enumeration or SessionId error is fatal, never an empty baseline.
    foreach ($entry in [Diagnostics.Process]::GetProcessesByName($name)) {
        $observedSession = $entry.SessionId
        if ($observedSession -isnot [int] -or $observedSession -lt 0 -or $entry.HasExited) { throw 'Process identity unavailable' }
        if ($observedSession -eq $session) { $entry }
    }
}
function Identity($entry) { '{0}:{1}:{2}' -f $session,$entry.Id,$entry.StartTime.ToUniversalTime().Ticks }
function AssertOwned($idToken) {
    $found = @(SameSession 'Narrator')
    if ($found.Count -ne 1 -or $found[0].Path -ne $narrator -or (Identity $found[0]) -cne $idToken) { throw 'Owned process changed' }
}
function AssertAbsent { if (@(SameSession 'Narrator').Count -ne 0) { throw 'Baseline unavailable' } }
switch ($Action) {
    preflight {
        if (@(SameSession 'explorer').Count -eq 0) { throw 'Expected private desktop' }
        foreach ($binary in @($narrator,$edge)) {
            if ((Get-AuthenticodeSignature -LiteralPath $binary).Status -ne 'Valid') { throw 'Invalid signature' }
        }
        AssertAbsent
        @{image=$env:ImageVersion;edge=(Get-Item -LiteralPath $edge).VersionInfo.ProductVersion;
          narrator=(Get-Item -LiteralPath $narrator).VersionInfo.ProductVersion} | ConvertTo-Json -Compress
    }
    absent { AssertAbsent; 'absent' }
    launch {
        AssertAbsent
        $owned = Start-Process -FilePath $narrator -WindowStyle Hidden -PassThru
        if ($owned.HasExited -or $owned.SessionId -ne $session -or $owned.Path -ne $narrator) { throw 'Owned launch unavailable' }
        Identity $owned
    }
    owned {
        AssertOwned $Value
        'owned'
    }
    window {
        if ($Value -cnotmatch '^UIBASE-DIAG04-[a-f0-9]{32}$') { throw 'Invalid fixture caption' }
        Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class FixtureWindow {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr w, out uint id);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr w,StringBuilder s,int n);
}
"@
        if ($ExpectedOwner -ceq 'absent') { AssertAbsent } else { AssertOwned $ExpectedOwner }
        $h=[FixtureWindow]::GetForegroundWindow(); [uint32]$ownerId=0
        $caption=[Text.StringBuilder]::new(1024)
        if ($h -eq [IntPtr]::Zero -or [FixtureWindow]::GetWindowThreadProcessId($h,[ref]$ownerId) -eq 0 -or
            [FixtureWindow]::GetWindowTextW($h,$caption,1024) -le 0) { throw 'Foreground unavailable' }
        $proc=[Diagnostics.Process]::GetProcessById($ownerId)
        $title=$caption.ToString()
        if ($proc.SessionId -ne $session -or $proc.Path -ne $edge -or
            ($title -cne $Value -and !$title.StartsWith($Value+' - ',[StringComparison]::Ordinal)) -or
            [FixtureWindow]::GetForegroundWindow() -ne $h) { throw 'Unexpected foreground' }
        # Private IPC only; these identifiers and the caption never go into the artifact.
        @{hwnd=$h.ToInt64().ToString();pid=$ownerId;identity=(Identity $proc)} | ConvertTo-Json -Compress
    }
}
