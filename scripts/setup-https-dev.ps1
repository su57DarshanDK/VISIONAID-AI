#!/usr/bin/env pwsh
# Generate local HTTPS certificates for Vite mobile testing on iPhone via mkcert.
$ErrorActionPreference = "Stop"

$mkcert = Get-Command mkcert -ErrorAction SilentlyContinue
if (-not $mkcert) {
    Write-Error "mkcert is not installed. Install with: winget install FiloSottile.mkcert"
    exit 1
}

$certDir = Join-Path $PSScriptRoot "..\apps\web\certs"
New-Item -ItemType Directory -Path $certDir -Force | Out-Null

$lanIps = Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -notmatch '^127\.|^169\.254\.' -and $_.InterfaceAlias -notmatch 'vEthernet|WSL|Loopback' } |
    Select-Object -ExpandProperty IPAddress -Unique

$hosts = @("localhost", "127.0.0.1") + $lanIps
Write-Output "Generating HTTPS certificate for: $($hosts -join ', ')"

& mkcert -install
& mkcert -cert-file (Join-Path $certDir "dev-cert.pem") -key-file (Join-Path $certDir "dev-key.pem") @hosts

$caRoot = (& mkcert -CAROOT).Trim()
$caSource = Join-Path $caRoot "rootCA.pem"
if (Test-Path $caSource) {
    Copy-Item $caSource (Join-Path $certDir "rootCA.pem") -Force
    Write-Output "Copied rootCA.pem to $certDir\rootCA.pem for iPhone trust installation."
}

Write-Output "HTTPS development certificates ready in $certDir"
foreach ($ip in $lanIps) {
    Write-Output "iPhone HTTPS URL: https://${ip}:5173"
}
