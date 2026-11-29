[CmdletBinding()]
param(
    [string]$BaseUrl = 'http://localhost:5173',
    [switch]$OfflinePreview,
    [switch]$Headed
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$env:BASE_URL = $BaseUrl
if ($OfflinePreview) {
    $env:E2E_OFFLINE_SEED = '1'
} else {
    Remove-Item Env:E2E_OFFLINE_SEED -ErrorAction SilentlyContinue
}

npx tsc --noEmit
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$argsList = @('playwright', 'test')
if ($Headed) {
    $argsList += '--headed'
}

npx @argsList
exit $LASTEXITCODE
