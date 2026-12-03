$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REPOSITORY -ne 'zone17th/thi-360' -or $env:GITHUB_REF -ne 'refs/heads/ci/UNI-3017-at-6e93aefc') { throw 'Dedicated hosted CI only' }
foreach ($name in 'THI360_DB_URL','THI360_DB_USER','THI360_DB_PASSWORD','THI360_DB_PORT','THI360_DB_NAME','SPRING_DATASOURCE_URL','SPRING_DATASOURCE_USERNAME','SPRING_DATASOURCE_PASSWORD','SPRING_FLYWAY_URL','SPRING_APPLICATION_JSON') {
    if (Test-Path "Env:$name") { throw 'Unexpected datasource override' }
}
$archive = (Resolve-Path 'backend/target/thi360-backend-0.1.0-SNAPSHOT.jar').Path
$driver = Join-Path $env:RUNNER_TEMP 'uibase-postgresql.jar'
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
try {
    $entries = @($zip.Entries | Where-Object FullName -CMatch '^BOOT-INF/lib/postgresql-[0-9.]+\.jar$')
    if ($entries.Count -ne 1) { throw 'Expected one packaged JDBC driver' }
    [IO.Compression.ZipFileExtensions]::ExtractToFile($entries[0], $driver, $false)
} finally { $zip.Dispose() }

function Test-Database {
    # Listing running distros does not restart a stopped service VM.
    $running = ((wsl.exe --list --running --quiet 2>$null) -join '').Replace([string][char]0,'').Trim()
    if ($LASTEXITCODE -ne 0 -or !$running) { Write-Host 'WSL not running'; return 8 }
    $health = wsl.exe -u root -- docker inspect --format '{{.State.Health.Status}}' uibase_at-postgres-1 2>$null
    $healthy = $LASTEXITCODE -eq 0 -and "$health".Trim() -ceq 'healthy'
    Write-Host ('PostgreSQL container healthy=' + $healthy)
    $observations = & java -cp $driver e2e/ci-at/JdbcLoopback.java 2>&1
    $outcome = $LASTEXITCODE
    foreach ($line in $observations) {
        if ("$line" -cmatch '^(resolver=IPv[46]|(localhost|127\.0\.0\.1|\[::1\])=(VERIFIED|REFUSED|WRONG_IDENTITY|UNAVAILABLE))$') { Write-Host "$line" }
    }
    if (!$healthy) { return 8 }
    return $outcome
}

$before = Test-Database
if ($before -eq 4) {
    $env:THI360_DB_URL = 'jdbc:postgresql://127.0.0.1:54360/thi360'
    Write-Host 'Backend JDBC: verified IPv4 after localhost refusal'
} elseif ($before -eq 0) {
    Write-Host 'Backend JDBC: verified repository localhost default'
} else { throw 'No verified database path; application cases did not start' }
$env:E2E_BACKEND_CMD = 'java -jar target/thi360-backend-0.1.0-SNAPSHOT.jar --spring.profiles.active=api,worker,dev,e2e'
node e2e/ci-at/run.cjs
$suite = $LASTEXITCODE
if ($suite -ne 0) { Write-Host 'Database state after application failure'; $null = Test-Database }
exit $suite
