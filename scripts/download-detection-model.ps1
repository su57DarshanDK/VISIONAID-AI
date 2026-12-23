#!/usr/bin/env pwsh
# Download official YOLOX-Nano ONNX model and verify SHA-256 checksum.
$ErrorActionPreference = "Stop"

$modelUrl = "https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_nano.onnx"
$expectedSha256 = "C789161ED43C8269FCD4E67C67EEEB4E80C622DA2EB296A20BC6007BD18A0B7D"
$targetDir = Join-Path $PSScriptRoot "..\apps\web\public\models"
$targetFile = Join-Path $targetDir "yolox_nano.onnx"

New-Item -ItemType Directory -Path $targetDir -Force | Out-Null

if (Test-Path $targetFile) {
    $existingHash = (Get-FileHash $targetFile -Algorithm SHA256).Hash
    if ($existingHash -eq $expectedSha256) {
        Write-Output "yolox_nano.onnx already present and SHA-256 verified."
        exit 0
    }
}

Write-Output "Downloading yolox_nano.onnx from official Megvii YOLOX release..."
Invoke-WebRequest -Uri $modelUrl -OutFile $targetFile -UseBasicParsing

$actualHash = (Get-FileHash $targetFile -Algorithm SHA256).Hash
if ($actualHash -ne $expectedSha256) {
    Remove-Item $targetFile -Force
    Write-Error "SHA-256 mismatch! Expected $expectedSha256, got $actualHash"
    exit 1
}

Write-Output "Verified yolox_nano.onnx ($((Get-Item $targetFile).Length) bytes, SHA256=$actualHash)"
