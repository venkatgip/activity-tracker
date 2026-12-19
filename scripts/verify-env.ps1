<#
.SYNOPSIS
  Verifies (and optionally installs) the tools needed to build the Activity Tracker.
  Works on Windows PowerShell 5.1 and PowerShell 7+.

.EXAMPLE
  .\verify-env.ps1                 # check only
  .\verify-env.ps1 -Install        # install missing tools with winget, then check
  .\verify-env.ps1 -Install -Deep  # also start a throwaway PostgreSQL container to prove Docker works
#>
param(
  [switch]$Install,
  [switch]$Deep
)

$PgImage = 'postgres:17-alpine'   # change if you pin a different major version
$results = New-Object System.Collections.Generic.List[object]

function Add-Result($Name, $Status, $Detail, $Fix) {
  $results.Add([pscustomobject]@{ Tool = $Name; Status = $Status; Detail = $Detail; Fix = $Fix })
}

function Refresh-Path {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$machine;$user"
}

function Get-ToolVersion($Cmd, $CmdArgs) {
  if (-not (Get-Command $Cmd -ErrorAction SilentlyContinue)) { return $null }
  $out = (& $Cmd @CmdArgs 2>&1 | Out-String)
  if ($out -match '(\d+)\.(\d+)(?:\.(\d+))?') {
    $patch = 0
    if ($Matches[3]) { $patch = $Matches[3] }
    return [version]("{0}.{1}.{2}" -f $Matches[1], $Matches[2], $patch)
  }
  return $null
}

function Check-Tool($Name, $Cmd, $CmdArgs, [version]$Min, $WingetId, $Fix, [switch]$Optional) {
  $v = Get-ToolVersion $Cmd $CmdArgs
  if ($null -eq $v -and $Install -and $WingetId) {
    Write-Host "Installing $Name ..." -ForegroundColor Cyan
    winget install --id $WingetId -e --accept-package-agreements --accept-source-agreements | Out-Null
    Refresh-Path
    $v = Get-ToolVersion $Cmd $CmdArgs
  }
  if ($null -eq $v) {
    $s = 'MISSING'
    if ($Optional) { $s = 'OPTIONAL' }
    Add-Result $Name $s '-' $Fix
  }
  elseif ($v -lt $Min) { Add-Result $Name 'OLD' "$v (need >= $Min)" $Fix }
  else { Add-Result $Name 'OK' "$v" '' }
}

Write-Host "`nActivity Tracker: environment check`n" -ForegroundColor White

# --- Core toolchain ---------------------------------------------------------
Check-Tool 'Git'            'git'  @('--version') ([version]'2.40.0')  'Git.Git'              'winget install Git.Git'
Check-Tool 'Node.js'        'node' @('--version') ([version]'22.12.0') 'OpenJS.NodeJS.LTS'    'winget install OpenJS.NodeJS.LTS (24 LTS recommended)'
Check-Tool 'npm'            'npm'  @('--version') ([version]'10.0.0')  $null                   'Comes with Node.js'

# pnpm: try Corepack first, fall back to npm (newer Node releases may not bundle Corepack)
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue) -and $Install -and (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Installing pnpm ...' -ForegroundColor Cyan
  if (Get-Command corepack -ErrorAction SilentlyContinue) {
    corepack enable 2>&1 | Out-Null
    corepack prepare pnpm@latest --activate 2>&1 | Out-Null
  }
  if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { npm install -g pnpm 2>&1 | Out-Null }
  Refresh-Path
}
Check-Tool 'pnpm' 'pnpm' @('--version') ([version]'10.0.0') $null 'corepack enable; corepack prepare pnpm@latest --activate   (or: npm i -g pnpm)'

# --- Docker -----------------------------------------------------------------
Check-Tool 'Docker'         'docker' @('--version')          ([version]'27.0.0') 'Docker.DockerDesktop' 'winget install Docker.DockerDesktop (needs WSL2)'
Check-Tool 'Docker Compose' 'docker' @('compose', 'version') ([version]'2.20.0') $null                  'Included with Docker Desktop'

$dockerUp = $false
if (Get-Command docker -ErrorAction SilentlyContinue) {
  docker info 2>&1 | Out-Null
  if ($LASTEXITCODE -eq 0) { $dockerUp = $true; Add-Result 'Docker daemon' 'OK' 'running' '' }
  else { Add-Result 'Docker daemon' 'FAIL' 'not running' 'Start Docker Desktop and wait for the whale icon to settle' }
}

# --- Editor (optional) ------------------------------------------------------
Check-Tool 'VS Code' 'code' @('--version') ([version]'1.90.0') 'Microsoft.VisualStudioCode' 'winget install Microsoft.VisualStudioCode' -Optional

# --- Ports the project will use --------------------------------------------
foreach ($port in 3000, 3001, 5432) {
  $busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($busy) {
    $proc = (Get-Process -Id $busy.OwningProcess -ErrorAction SilentlyContinue).ProcessName
    Add-Result "Port $port" 'BUSY' "used by $proc" 'Stop that process or change the port in .env'
  }
  else { Add-Result "Port $port" 'OK' 'free' '' }
}

# --- Network reachability ---------------------------------------------------
$sites = @{
  'npm registry'  = 'https://registry.npmjs.org/'
  'Docker Hub'    = 'https://registry-1.docker.io/v2/'
  'Google sign-in' = 'https://accounts.google.com/'
  'GitHub'        = 'https://github.com/'
}
foreach ($k in $sites.Keys) {
  try {
    Invoke-WebRequest -Uri $sites[$k] -Method Head -TimeoutSec 8 -UseBasicParsing -ErrorAction Stop | Out-Null
    Add-Result "Reach $k" 'OK' 'reachable' ''
  }
  catch {
    # A 401/403 still proves the host is reachable
    if ($_.Exception.Response) { Add-Result "Reach $k" 'OK' 'reachable' '' }
    else { Add-Result "Reach $k" 'FAIL' 'cannot connect' 'Check proxy / firewall settings' }
  }
}

# --- Deep check: real PostgreSQL in a throwaway container --------------------
if ($Deep -and $dockerUp) {
  Write-Host "Starting a throwaway PostgreSQL container ($PgImage) ..." -ForegroundColor Cyan
  $cn = 'at-verify-pg'
  docker rm -f $cn 2>&1 | Out-Null
  docker run -d --name $cn -e POSTGRES_PASSWORD=verify -p 55432:5432 $PgImage 2>&1 | Out-Null
  $ready = $false
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Seconds 1
    docker exec $cn pg_isready -U postgres 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  }
  if ($ready) {
    $ver = (docker exec $cn psql -U postgres -tAc "select current_setting('server_version')" 2>&1 | Out-String).Trim()
    Add-Result 'PostgreSQL container' 'OK' "server $ver" ''
  }
  else { Add-Result 'PostgreSQL container' 'FAIL' 'did not become ready' 'Check Docker Desktop resources and image pull access' }
  docker rm -f $cn 2>&1 | Out-Null
}

# --- Report -----------------------------------------------------------------
$colors = @{ OK = 'Green'; MISSING = 'Red'; OLD = 'Yellow'; FAIL = 'Red'; BUSY = 'Yellow'; OPTIONAL = 'DarkGray' }
foreach ($r in $results) {
  $line = "{0,-10} {1,-24} {2}" -f $r.Status, $r.Tool, $r.Detail
  Write-Host $line -ForegroundColor $colors[$r.Status]
  if ($r.Fix -and $r.Status -ne 'OK') { Write-Host ("{0,-10} -> {1}" -f '', $r.Fix) -ForegroundColor DarkGray }
}

$blocking = @($results | Where-Object { $_.Status -in 'MISSING', 'OLD', 'FAIL' })
Write-Host ''
if ($blocking.Count -eq 0) {
  Write-Host 'All required tools are available. You can start building.' -ForegroundColor Green
  exit 0
}
else {
  Write-Host ("{0} item(s) need attention. Fix them (or re-run with -Install) and run this script again." -f $blocking.Count) -ForegroundColor Red
  exit 1
}
