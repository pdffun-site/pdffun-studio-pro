[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$ExpectedCommit,
    [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{32}$')][string]$AccountId,
    [Parameter(Mandatory)][ValidatePattern('^[a-z0-9]+(?:-[a-z0-9]+)*\.workers\.dev$')][string]$AccountSubdomain,
    [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')][string]$DatabaseId,
    [Parameter(Mandatory)][ValidatePattern('^[a-z0-9]+(?:-[a-z0-9]+)*$')][string]$DatabaseName,
    [ValidatePattern('^[a-z0-9]+(?:-[a-z0-9]+)*$')][string]$WorkerName = 'pdffun-cardfree-staging',
    [ValidatePattern('^$|^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$')][string]$GoogleClientId = '',
    [string]$PlaywrightBrowsersPath,
    [switch]$InstallDependencies,
    [switch]$RunTests
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program exited with code $LASTEXITCODE."
    }
}

if ($DatabaseId -eq '00000000-0000-0000-0000-000000000000' -or $AccountId -eq ('0' * 32)) {
    throw 'Supply real identifiers from the isolated staging account.'
}

$root = Split-Path -Parent $PSScriptRoot
$previousBrowsersPath = $env:PLAYWRIGHT_BROWSERS_PATH
Push-Location $root
try {
    $commit = (Invoke-Checked -Program git -Arguments @('rev-parse', 'HEAD')).Trim()
    if ($commit -ne $ExpectedCommit) {
        throw "Expected $ExpectedCommit but found $commit. Check out the reviewed commit first."
    }
    $changes = @(Invoke-Checked -Program git -Arguments @('status', '--porcelain', '--untracked-files=normal'))
    if ($changes.Count -gt 0) {
        throw 'Use a clean checkout so the private build matches the reviewed commit.'
    }

    $nodeVersion = (Invoke-Checked -Program node -Arguments @('--version')).Trim()
    if ([int]($nodeVersion.TrimStart('v').Split('.')[0]) -lt 24) {
        throw 'Node.js 24 or later is required.'
    }
    $npm = if ($env:OS -eq 'Windows_NT') { 'npm.cmd' } else { 'npm' }

    $AccountId = $AccountId.ToLowerInvariant()
    $AccountSubdomain = $AccountSubdomain.ToLowerInvariant()
    $DatabaseId = $DatabaseId.ToLowerInvariant()
    $DatabaseName = $DatabaseName.ToLowerInvariant()
    $WorkerName = $WorkerName.ToLowerInvariant()
    $origin = "https://$WorkerName.$AccountSubdomain"
    $template = Get-Content -LiteralPath 'server/wrangler.cardfree.example.toml' -Raw
    $config = $template.Replace('name = "pdffun-cardfree-staging"', "name = `"$WorkerName`"`naccount_id = `"$AccountId`"")
    $config = $config.Replace('workers_dev = true', 'workers_dev = false')
    $config = $config.Replace('https://pdffun-stage-placeholder.workers-subdomain-placeholder.workers.dev', $origin)
    $config = $config.Replace('GOOGLE_CLIENT_ID = ""', "GOOGLE_CLIENT_ID = `"$GoogleClientId`"")
    $config = $config.Replace('database_name = "pdffun-staging-only"', "database_name = `"$DatabaseName`"")
    $config = $config.Replace('00000000-0000-0000-0000-000000000000', $DatabaseId)

    $required = @(
        'main = "password-staging-worker.mjs"',
        'workers_dev = false',
        'preview_urls = false',
        'run_worker_first = true',
        'USAGE_ANALYTICS_ENABLED = "false"',
        'binding = "DB"',
        "account_id = `"$AccountId`"",
        "PUBLIC_ORIGIN = `"$origin`"",
        "database_id = `"$DatabaseId`""
    )
    $lines = $config -split '\r?\n'
    foreach ($line in $required) {
        if ($line -cnotin $lines) { throw "The staging config is missing $line." }
    }
    $settings = ($lines | Where-Object { $_ -notmatch '^\s*#' }) -join "`n"
    if ($settings -match '(?m)^\s*(routes?|custom_domain|STAGING_GATE_SHA256|GOOGLE_CLIENT_SECRET|ADMIN_GOOGLE_SUBJECTS)\s*=' -or
        $settings -match 'workers_dev = true|preview_urls = true|\.example\.invalid|placeholder') {
        throw 'The staging configuration contains an unexpected route, placeholder, or secret binding.'
    }

    $configPath = Join-Path $root 'server/wrangler.cardfree.local.toml'
    if ((Test-Path -LiteralPath $configPath) -and
        ([IO.File]::ReadAllText($configPath) -cne $config)) {
        throw 'A different local staging config already exists. Preserve or review it before regenerating.'
    }

    if ($InstallDependencies) {
        Invoke-Checked -Program $npm -Arguments @('ci')
    } elseif (-not (Test-Path -LiteralPath 'node_modules/esbuild/package.json')) {
        throw 'Dependencies are missing. Rerun with -InstallDependencies.'
    }
    if ($PlaywrightBrowsersPath) {
        if (-not (Test-Path -LiteralPath $PlaywrightBrowsersPath -PathType Container)) {
            throw 'The selected Playwright browser directory does not exist.'
        }
        $env:PLAYWRIGHT_BROWSERS_PATH = $PlaywrightBrowsersPath
    }
    if ($RunTests) {
        Invoke-Checked -Program $npm -Arguments @('test')
        Invoke-Checked -Program $npm -Arguments @('run', 'test:browser')
        Invoke-Checked -Program $npm -Arguments @('run', 'test:identity')
    }

    # Build the private assets last because the browser tests also run public builds.
    Invoke-Checked -Program node -Arguments @('scripts/check-private-worker-build.mjs')
    [IO.File]::WriteAllText($configPath, $config, [Text.UTF8Encoding]::new($false))
    Write-Host "Prepared $commit using Node $nodeVersion."
    Write-Host "Local config: $configPath"
    Write-Host "Config SHA-256: $((Get-FileHash -LiteralPath $configPath -Algorithm SHA256).Hash.ToLowerInvariant())"
    Write-Host "Expected staging hostname: $origin"
    Write-Host 'Private assets are in dist. Both routes and analytics are off. No Cloudflare commands were run.'
} finally {
    $env:PLAYWRIGHT_BROWSERS_PATH = $previousBrowsersPath
    Pop-Location
}
