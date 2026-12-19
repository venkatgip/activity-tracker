<#
.SYNOPSIS
  Starts the whole Activity Tracker on this PC: Docker, database, migrations, API and web app.

.DESCRIPTION
  .\start.ps1                 development mode (auto-reload), opens the browser when ready
  .\start.ps1 -Production     builds, then runs the built servers (use this to test the installable app / service worker)
  .\start.ps1 -NoBrowser      do not open the browser
  .\start.ps1 -Stop           stop the dev servers (ports 3000/3001) and the database container (data is kept)

  Safe to run repeatedly: every step checks whether it is already done.
  If PowerShell blocks the script, use start.cmd instead (it bypasses the execution policy for this one run).
#>
param(
  [switch]$Production,
  [switch]$NoBrowser,
  [switch]$Stop
)

Set-Location -Path $PSScriptRoot
$WebUrl = 'http://localhost:3000'
$DbContainer = 'activity-tracker-db'
$total = 7
$n = 0

function Step([string]$text) { $script:n++; Write-Host ("`n[{0}/{1}] {2}" -f $script:n, $total, $text) -ForegroundColor Cyan }
function Ok([string]$text) { Write-Host "      ok  $text" -ForegroundColor Green }
function Info([string]$text) { Write-Host "      $text" -ForegroundColor DarkGray }
function Fail([string]$text, [string]$hint = '') {
  Write-Host "`nSTOPPED: $text" -ForegroundColor Red
  if ($hint) { Write-Host "         $hint" -ForegroundColor Yellow }
  exit 1
}
function Has([string]$cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Run([string]$what, [scriptblock]$cmd) {
  & $cmd
  if ($LASTEXITCODE -ne 0) { Fail "$what failed (exit code $LASTEXITCODE)." 'Read the message above. If it mentions a missing tool, run: powershell -File scripts\verify-env.ps1' }
}

function Get-PortOwner([int]$port) {
  $c = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { return Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue }
  return $null
}

# ------------------------------------------------------------------ stop
if ($Stop) {
  Write-Host 'Stopping Activity Tracker...' -ForegroundColor Cyan
  # 1. Every node process that was started from this project folder (dev servers, watchers, built servers)
  try {
    $mine = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction Stop |
      Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($PSScriptRoot, [StringComparison]::OrdinalIgnoreCase) -ge 0 })
    foreach ($proc in $mine) { Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue }
    if ($mine.Count -gt 0) { Ok "stopped $($mine.Count) node process(es) from this project" }
  }
  catch { Info 'could not list processes by folder; falling back to ports' }
  # 2. Anything still listening on our ports, but only if it is a node process
  foreach ($port in 3000, 3001) {
    $p = Get-PortOwner $port
    if ($p -and $p.ProcessName -eq 'node') { Stop-Process -Id $p.Id -Force; Ok "stopped node process on port $port" }
    elseif ($p) { Info "port $port is used by '$($p.ProcessName)', left alone" }
  }
  if (Has 'docker') {
    docker compose stop db 2>&1 | Out-Null
    Ok 'database container stopped (your data is kept; start.ps1 brings it back)'
  }
  exit 0
}

Write-Host '=== Activity Tracker ===' -ForegroundColor White
if ($Production) { Write-Host 'Mode: production-style (built servers)' -ForegroundColor White } else { Write-Host 'Mode: development (auto-reload)' -ForegroundColor White }

# ------------------------------------------------------------------ 1. tools
Step 'Checking tools'
foreach ($tool in 'node', 'pnpm', 'docker') {
  if (-not (Has $tool)) { Fail "'$tool' is not installed or not on PATH." 'Run:  powershell -File scripts\verify-env.ps1 -Install   (then open a new terminal)' }
}
$nodeVersion = [version](((node --version) -replace '^v', '') -replace '^(\d+\.\d+\.\d+).*', '$1')
if ($nodeVersion -lt [version]'22.12.0') { Fail "Node.js $nodeVersion is too old (need 22.12 or newer)." 'Install Node 24 LTS:  winget install OpenJS.NodeJS.LTS' }
Ok "node $nodeVersion, pnpm $(pnpm --version)"

# ------------------------------------------------------------------ 2. configuration
Step 'Checking configuration (apps\api\.env)'
$envFile = Join-Path $PSScriptRoot 'apps\api\.env'
$envExample = Join-Path $PSScriptRoot 'apps\api\.env.example'
$utf8 = New-Object System.Text.UTF8Encoding $false   # no BOM: a BOM would break the first variable

function New-Secret {
  $bytes = New-Object byte[] 48
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $rng.Dispose()
  return [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

if (-not (Test-Path $envFile)) {
  if (-not (Test-Path $envExample)) { Fail 'apps\api\.env.example is missing.' 'Re-extract the project files.' }
  $text = [System.IO.File]::ReadAllText($envExample)
  $text = [regex]::Replace($text, '(?m)^SESSION_SECRET=.*$', "SESSION_SECRET=$(New-Secret)")
  [System.IO.File]::WriteAllText($envFile, $text, $utf8)
  Ok 'created apps\api\.env with a fresh SESSION_SECRET'
  Info 'ADMIN_EMAILS is boss@example.com. Add your own Google address there (comma separated) to become admin.'
}
else {
  $text = [System.IO.File]::ReadAllText($envFile)
  if ($text -match '(?m)^SESSION_SECRET=change-me') {
    $text = [regex]::Replace($text, '(?m)^SESSION_SECRET=.*$', "SESSION_SECRET=$(New-Secret)")
    [System.IO.File]::WriteAllText($envFile, $text, $utf8)
    Ok 'replaced the placeholder SESSION_SECRET with a fresh one'
  }
  else { Ok 'apps\api\.env found' }
}

# ------------------------------------------------------------------ 3. ports
Step 'Checking ports 3000 and 3001'
foreach ($port in 3000, 3001) {
  $p = Get-PortOwner $port
  if ($p) { Fail "Port $port is already in use by '$($p.ProcessName)' (process $($p.Id))." 'If it is an earlier run of this app:  .\start.ps1 -Stop' }
}
Ok 'both ports are free'

# ------------------------------------------------------------------ 4. docker + database
Step 'Starting the database (Docker)'
docker info 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
  $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
  if (Test-Path $desktop) {
    Info 'Docker is not running. Starting Docker Desktop (this can take a minute or two)...'
    Start-Process $desktop
    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
      Start-Sleep -Seconds 3
      docker info 2>&1 | Out-Null
      if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    }
    if (-not $ready) { Fail 'Docker did not become ready in 3 minutes.' 'Open Docker Desktop, wait for "Engine running", then run this script again.' }
  }
  else { Fail 'Docker is not running.' 'Start Docker Desktop and wait for "Engine running", then run this script again.' }
}
Ok 'Docker is running'

docker compose up -d db
if ($LASTEXITCODE -ne 0) { Fail 'Could not start the database container.' 'Is docker-compose.yml in this folder? Is port 5432 used by another PostgreSQL?' }
$healthy = $false
for ($i = 0; $i -lt 30; $i++) {
  $state = (docker inspect -f '{{.State.Health.Status}}' $DbContainer 2>$null)
  if ($state -eq 'healthy') { $healthy = $true; break }
  Start-Sleep -Seconds 2
}
if (-not $healthy) { Fail 'The database did not become healthy in 60 seconds.' "Look at the log:  docker logs $DbContainer" }
Ok 'PostgreSQL is healthy on localhost:5432'

# ------------------------------------------------------------------ 5. dependencies
Step 'Checking dependencies'
$needInstall = -not (Test-Path (Join-Path $PSScriptRoot 'node_modules'))
$needBootstrap = -not (Test-Path (Join-Path $PSScriptRoot 'packages\shared\dist\index.js')) -or
                 -not (Test-Path (Join-Path $PSScriptRoot 'apps\api\src\generated\prisma\client.ts'))
if ($needInstall) { Info 'Installing packages (first run only)...'; Run 'pnpm install' { pnpm install } }
if ($needInstall -or $needBootstrap) { Info 'Building the shared package and generating the Prisma client...'; Run 'pnpm bootstrap' { pnpm bootstrap } }
Ok 'dependencies ready'

# ------------------------------------------------------------------ 6. database tables
Step 'Preparing database tables'
$migrationDir = Join-Path $PSScriptRoot 'apps\api\prisma\migrations'
$hasMigrations = (Test-Path $migrationDir) -and [bool](Get-ChildItem -Path $migrationDir -Recurse -Filter 'migration.sql' -ErrorAction SilentlyContinue | Select-Object -First 1)
if ($hasMigrations) {
  Run 'applying migrations' { pnpm --filter '@tracker/api' db:deploy }
  Ok 'migrations are up to date'
}
else {
  Info 'No migrations yet: creating the first one ("init") and adding sample data...'
  Run 'creating the first migration' { pnpm --filter '@tracker/api' exec prisma migrate dev --name init }
  Run 'seeding sample data' { pnpm db:seed }
  Ok 'tables created. Remember to commit apps\api\prisma\migrations to Git.'
}

# ------------------------------------------------------------------ 7. run
Step 'Starting the app'
if ($Production) {
  Info 'Building (a minute or two)...'
  Run 'pnpm build' { pnpm build }
}

$opener = $null
if (-not $NoBrowser) {
  $opener = Start-Job -ScriptBlock {
    param($url)
    for ($i = 0; $i -lt 100; $i++) {
      try { Invoke-WebRequest -Uri "$url/login" -UseBasicParsing -TimeoutSec 2 | Out-Null; Start-Process $url; return }
      catch { Start-Sleep -Seconds 2 }
    }
  } -ArgumentList $WebUrl
}

Write-Host ''
Write-Host "  Web app : $WebUrl" -ForegroundColor White
Write-Host '  API     : http://localhost:3001/api/v1/health' -ForegroundColor White
Write-Host '  Sign in : "boss" (admin), "asha" (manager), "ravi" / "meera" (members), or your own address if it is in ADMIN_EMAILS' -ForegroundColor White
Write-Host '  Stop    : press Ctrl+C in this window (or run .\start.ps1 -Stop from another one)' -ForegroundColor White
Write-Host ''

try {
  if ($Production) { pnpm start:prod } else { pnpm dev }
}
finally {
  if ($opener) { Stop-Job $opener -ErrorAction SilentlyContinue; Remove-Job $opener -Force -ErrorAction SilentlyContinue }
  Write-Host "`nServers stopped. The database container is still running; use .\start.ps1 -Stop to stop it too." -ForegroundColor DarkGray
}
