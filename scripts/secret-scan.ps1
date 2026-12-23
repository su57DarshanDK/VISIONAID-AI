#!/usr/bin/env pwsh
# Phase 0 repository hygiene & secret-pattern check script
$ErrorActionPreference = "Stop"

$patterns = @(
    "AKIA[0-9A-Z]{16}",
    "AIza[0-9A-Za-z\-_]{35}",
    "ghp_[0-9A-Za-z]{36}",
    "sk-[0-9A-Za-z]{20,}",
    "-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----"
)

$files = git ls-files
$hits = @()
foreach ($file in $files) {
    if (Test-Path $file -PathType Leaf) {
        foreach ($pattern in $patterns) {
            $matches = Select-String -Path $file -Pattern $pattern -ErrorAction SilentlyContinue
            if ($matches) {
                $hits += $matches
            }
        }
    }
}

if ($hits.Count -gt 0) {
    Write-Error "Potential secret pattern detected in tracked files!"
    exit 1
}

Write-Output "Secret scan passed across $($files.Count) tracked files."
