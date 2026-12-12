[CmdletBinding(DefaultParameterSetName = 'Inputs')]
param(
    [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$ExpectedCommit,
    [Parameter(Mandatory, ParameterSetName = 'Inputs')][ValidatePattern('^[a-f0-9]{32}$')][string]$AccountId,
    [Parameter(Mandatory, ParameterSetName = 'Inputs')][ValidatePattern('^[a-z0-9]+(?:-[a-z0-9]+)*\.workers\.dev$')][string]$AccountSubdomain,
    [Parameter(Mandatory, ParameterSetName = 'Inputs')][ValidatePattern('^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')][string]$DatabaseId,
    [Parameter(Mandatory, ParameterSetName = 'Inputs')][ValidatePattern('^[a-z0-9]+(?:-[a-z0-9]+)*$')][string]$DatabaseName,
    [Parameter(ParameterSetName = 'Inputs')][ValidatePattern('^[a-z0-9]+(?:-[a-z0-9]+)*$')][string]$WorkerName = 'pdffun-cardfree-staging',
    [Parameter(ParameterSetName = 'Inputs')][ValidatePattern('^$|^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$')][string]$GoogleClientId = '',
    [ValidatePattern('^[a-f0-9]{64}
    [switch]$InstallDependencies,
    [switch]$RunTests
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($VerifyCloudflare -and ($env:CI -eq 'true' -or $env:GITHUB_ACTIONS -eq 'true')) {
    throw 'Cloudflare credential prompts are available only in a trusted local terminal.'
}

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program exited with code $LASTEXITCODE."
    }
}

function Get-CloudflareResource {
    param(
        [string]$Label,
        [string]$ResourcePath
    )

    $secureToken = Read-Host "$Label token (hidden)" -AsSecureString
    if ($secureToken.Length -lt 1 -or $secureToken.Length -gt 512) {
        $secureToken.Dispose()
        throw "$Label token is missing or has an invalid length."
    }

    Add-Type -AssemblyName System.Net.Http
    $handler = [Net.Http.HttpClientHandler]::new()
    $handler.AllowAutoRedirect = $false
    $client = [Net.Http.HttpClient]::new($handler)
    $client.Timeout = [TimeSpan]::FromSeconds(20)
    $request = [Net.Http.HttpRequestMessage]::new(
        [Net.Http.HttpMethod]::Get,
        "https://api.cloudflare.com/client/v4$ResourcePath"
    )
    $ptr = [IntPtr]::Zero
    $response = $null
    try {
        $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
        $request.Headers.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new(
            'Bearer', [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
        )
        try {
            $response = $client.SendAsync($request).GetAwaiter().GetResult()
        } catch {
            throw "$Label verification could not reach Cloudflare."
        }
        if (-not $response.IsSuccessStatusCode) {
            throw "$Label read verification returned HTTP $([int]$response.StatusCode)."
        }
        try {
            $body = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
            if ($body.success -ne $true -or $null -eq $body.result) {
                throw 'Unexpected Cloudflare response.'
            }
            return $body.result
        } catch {
            throw "$Label verification received an invalid result."
        }
    } finally {
        if ($null -ne $response) { $response.Dispose() }
        $request.Dispose()
        $client.Dispose()
        if ($ptr -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
        }
        $secureToken.Dispose()
    }
}

function Get-WranglerVersion {
    $wrangler = Get-Command wrangler -CommandType Application -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if ($null -eq $wrangler) { return $null }

    $previousMetrics = $env:WRANGLER_SEND_METRICS
    try {
        $env:WRANGLER_SEND_METRICS = 'false'
        $output = (Invoke-Checked -Program $wrangler.Source -Arguments @('--version')) -join "`n"
        $version = [regex]::Match($output, '(?m)^\s*(?:wrangler\s+)?(\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?)\s* '00000000-0000-0000-0000-000000000000' -or $AccountId -eq ('0' * 32)) {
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
    $wranglerVersion = Get-WranglerVersion
    if (($VerifyCloudflare -or $ExpectedWranglerVersion) -and -not $wranglerVersion) {
        throw 'Wrangler is required for this verification. Install the reviewed version before retrying.'
    }
    if ($ExpectedWranglerVersion -and $wranglerVersion -ne $ExpectedWranglerVersion) {
        throw "Expected Wrangler $ExpectedWranglerVersion but found $wranglerVersion."
    }
    $npm = if ($env:OS -eq 'Windows_NT') { 'npm.cmd' } else { 'npm' }

    $configPath = Join-Path $root 'server/wrangler.cardfree.local.toml'
    if ($UseExistingConfig) {
        if (-not (Test-Path -LiteralPath $configPath -PathType Leaf)) {
            throw 'The reviewed local staging config is missing.'
        }
        $existing = [IO.File]::ReadAllText($configPath)
        $AccountId = Read-LocalSetting $existing 'account_id' '[a-f0-9]{32}'
        $DatabaseId = Read-LocalSetting $existing 'database_id' '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
        $DatabaseName = Read-LocalSetting $existing 'database_name' '[a-z0-9]+(?:-[a-z0-9]+)*'
        $WorkerName = Read-LocalSetting $existing 'name' '[a-z0-9]+(?:-[a-z0-9]+)*'
        $GoogleClientId = Read-LocalSetting $existing 'GOOGLE_CLIENT_ID' '(?:[A-Za-z0-9_-]+\.apps\.googleusercontent\.com)?'
        $hostname = Read-LocalSetting $existing 'PUBLIC_ORIGIN' 'https://[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev'
        $prefix = "https://$WorkerName."
        if (-not $hostname.StartsWith($prefix, [StringComparison]::Ordinal)) {
            throw 'The local staging hostname does not match the Worker name.'
        }
        $AccountSubdomain = $hostname.Substring($prefix.Length)
    }
    if ($DatabaseId -eq '00000000-0000-0000-0000-000000000000' -or $AccountId -eq ('0' * 32)) {
        throw 'Supply real identifiers from the isolated staging account.'
    }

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

    $utf8 = [Text.UTF8Encoding]::new($false)
    $sha256 = [Security.Cryptography.SHA256]::Create()
    try {
        $configHash = [BitConverter]::ToString($sha256.ComputeHash($utf8.GetBytes($config))).Replace('-', '').ToLowerInvariant()
    } finally {
        $sha256.Dispose()
    }
    if ($ExpectedConfigSha256 -and $configHash -ne $ExpectedConfigSha256) {
        throw 'The generated config checksum differs from the reviewed checksum.'
    }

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
    [IO.File]::WriteAllText($configPath, $config, $utf8)
    Write-Host "Prepared $commit using Node $nodeVersion."
    Write-Host "Local config: $configPath"
    Write-Host "Config SHA-256: $((Get-FileHash -LiteralPath $configPath -Algorithm SHA256).Hash.ToLowerInvariant())"
    Write-Host "Expected staging hostname: $origin"
    foreach ($migration in @('0001_identity.sql', '0002_usage.sql')) {
        $hash = (Get-FileHash -LiteralPath (Join-Path 'server/migrations' $migration) -Algorithm SHA256).Hash.ToLowerInvariant()
        Write-Host "$migration SHA-256: $hash"
    }
    if ($wranglerVersion) { Write-Host "Wrangler: $wranglerVersion (version check only)." }
    Write-Host 'Private assets are in dist. Both routes and analytics are off.'

    if ($VerifyCloudflare) {
        Write-Host 'Cloudflare verification uses GET requests only. Credentials are prompted locally.'
        $subdomain = Get-CloudflareResource -Label 'Workers' -ResourcePath "/accounts/$AccountId/workers/subdomain"
        if ("$($subdomain.subdomain).workers.dev" -ne $AccountSubdomain) {
            throw 'The Workers subdomain does not match the isolated staging configuration.'
        }

        $database = Get-CloudflareResource -Label 'D1' -ResourcePath "/accounts/$AccountId/d1/database/$DatabaseId"
        if ($database.uuid -ne $DatabaseId -or $database.name -ne $DatabaseName) {
            throw 'The D1 database identity does not match the isolated staging configuration.'
        }
        Write-Host 'Verified Workers subdomain and D1 database identity with the separate local credentials.'
        Write-Host 'Confirm the Free plan and exact token policies in Cloudflare. The read checks cannot prove them.'
    }
    Write-Host 'No migration, deployment, secret upload, or hostname change was performed.'
} finally {
    $env:PLAYWRIGHT_BROWSERS_PATH = $previousBrowsersPath
    Pop-Location
}
)][string]$ExpectedConfigSha256,
    [ValidatePattern('^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?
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

function Read-LocalSetting {
    param([string]$Config, [string]$Name, [string]$Pattern)
    $matches = [regex]::Matches($Config, '(?m)^' + [regex]::Escape($Name) + ' = "(' + $Pattern + ')"\r? '00000000-0000-0000-0000-000000000000' -or $AccountId -eq ('0' * 32)) {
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
)][string]$ExpectedWranglerVersion,
    [string]$PlaywrightBrowsersPath,
    [switch]$VerifyCloudflare,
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
)
        if (-not $version.Success) { throw 'Wrangler did not report a recognizable version.' }
        return $version.Groups[1].Value
    } finally {
        $env:WRANGLER_SEND_METRICS = $previousMetrics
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
)][string]$ExpectedConfigSha256,
    [ValidatePattern('^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?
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
)][string]$ExpectedWranglerVersion,
    [string]$PlaywrightBrowsersPath,
    [switch]$VerifyCloudflare,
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
)
    if ($matches.Count -ne 1) { throw "The local staging config must contain one valid $Name." }
    return $matches[0].Groups[1].Value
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
)][string]$ExpectedWranglerVersion,
    [string]$PlaywrightBrowsersPath,
    [switch]$VerifyCloudflare,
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
)
        if (-not $version.Success) { throw 'Wrangler did not report a recognizable version.' }
        return $version.Groups[1].Value
    } finally {
        $env:WRANGLER_SEND_METRICS = $previousMetrics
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
)][string]$ExpectedConfigSha256,
    [ValidatePattern('^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?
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
)][string]$ExpectedWranglerVersion,
    [string]$PlaywrightBrowsersPath,
    [switch]$VerifyCloudflare,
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
