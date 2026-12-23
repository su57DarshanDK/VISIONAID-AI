#!/usr/bin/env pwsh
# Download official Depth Anything V2 Small (Q8 quantized) ONNX model and verify SHA-256.
$ErrorActionPreference = "Stop"

$modelUrl = "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx"
$expectedSha256 = "FCF51F1B230362B28690BB9D1809BF0431F29CAD20534E3F589BD7285547F20D"
$targetDir = Join-Path $PSScriptRoot "..\apps\web\public\models"
$targetFile = Join-Path $targetDir "depth_anything_v2_small_q8.onnx"

New-Item -ItemType Directory -Path $targetDir -Force | Out-Null

if (Test-Path $targetFile) {
    $existingHash = (Get-FileHash $targetFile -Algorithm SHA256).Hash
    if ($existingHash -eq $expectedSha256) {
        Write-Output "depth_anything_v2_small_q8.onnx already present and SHA-256 verified."
        exit 0
    }
}

Write-Output "Downloading Depth Anything V2 Small Q8 ONNX (~26 MB)..."
Invoke-WebRequest -Uri $modelUrl -OutFile $targetFile -UseBasicParsing

$actualHash = (Get-FileHash $targetFile -Algorithm SHA256).Hash
if ($actualHash -ne $expectedSha256) {
    Remove-Item $targetFile -Force
    Write-Error "SHA-256 mismatch! Expected $expectedSha256, got $actualHash"
    exit 1
}

Write-Output "Verified depth_anything_v2_small_q8.onnx ($((Get-Item $targetFile).Length) bytes, SHA256=$actualHash)"
