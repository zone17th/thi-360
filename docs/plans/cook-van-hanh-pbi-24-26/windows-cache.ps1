# Dot-source in the Windows lane shell before installing packages.
# This only sets process environment variables. It does not install or move tools.
if ($env:OS -ne 'Windows_NT' -or -not (Test-Path -LiteralPath 'D:\')) {
    throw 'This cache profile requires a Windows D: volume.'
}
$env:npm_config_cache = 'D:\dev-cache\npm'
$env:npm_config_store_dir = 'D:\.pnpm-store'
$env:npm_config_cache_dir = 'D:\dev-cache\pnpm-cache'
$env:npm_config_state_dir = 'D:\dev-cache\pnpm-state'
$env:PNPM_HOME = 'D:\dev-cache\pnpm'
$env:COREPACK_HOME = 'D:\dev-cache\corepack'
$env:MAVEN_USER_HOME = 'D:\dev-cache\m2'
$thi360MavenRepoArg = '-Dmaven.repo.local=D:\dev-cache\m2\repository'
if (-not ([string]$env:MAVEN_OPTS).EndsWith($thi360MavenRepoArg)) {
    $env:MAVEN_OPTS = ([string]$env:MAVEN_OPTS + ' ' + $thi360MavenRepoArg).Trim()
}
# Gradle forks a JVM for Robolectric; it does not inherit MAVEN_OPTS as JVM arguments.
if (-not ([string]$env:JAVA_TOOL_OPTIONS).EndsWith($thi360MavenRepoArg)) {
    $env:JAVA_TOOL_OPTIONS = ([string]$env:JAVA_TOOL_OPTIONS + ' ' + $thi360MavenRepoArg).Trim()
}
if ($env:GRADLE_USER_HOME -notmatch '^[dD]:[\\/]') {
    $env:GRADLE_USER_HOME = 'D:\dev-cache\gradle'
}
$env:ANDROID_HOME = 'D:\.android-sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:ANDROID_USER_HOME = 'D:\dev-cache\android-user'
$env:ANDROID_AVD_HOME = 'D:\.android-avd'
$env:PLAYWRIGHT_BROWSERS_PATH = 'D:\dev-cache\playwright'
if (-not (Test-Path -LiteralPath 'D:\dev-cache\tmp' -PathType Container)) {
    throw 'Prepare D:\dev-cache\tmp on this runner before using the profile.'
}
$env:TEMP = 'D:\dev-cache\tmp'
$env:TMP = $env:TEMP
