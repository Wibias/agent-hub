[CmdletBinding()]
param(
    [switch]$SkipLint
)

$ErrorActionPreference = 'Stop'
$pilotDir = $PSScriptRoot

$llvmCandidates = @($env:BLOOD_LLVM_BIN, 'C:\Program Files\LLVM\bin') |
    Where-Object { $_ -and (Test-Path -LiteralPath (Join-Path $_ 'lld-link.exe')) }
$llvmDir = $llvmCandidates | Select-Object -First 1
if (-not $llvmDir) {
    throw 'LLVM with clang.exe and lld-link.exe was not found. Set BLOOD_LLVM_BIN to its bin directory.'
}
$originalPath = $env:PATH

New-Item -ItemType Directory -Path (Join-Path $pilotDir 'build') -Force | Out-Null
Push-Location $pilotDir
try {
    $env:PATH = "$llvmDir;$originalPath"
    foreach ($tool in @('blood', 'clang', 'lld-link')) {
        if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
            throw "Required tool '$tool' is not available on PATH."
        }
    }
    & blood check --all-errors
    if ($LASTEXITCODE -ne 0) { throw "blood check failed with exit code $LASTEXITCODE" }

    & blood test
    if ($LASTEXITCODE -ne 0) { throw "blood test failed with exit code $LASTEXITCODE" }

    if (-not $SkipLint) {
        & blood lint
        if ($LASTEXITCODE -ne 0) { throw "blood lint failed with exit code $LASTEXITCODE" }
    }

    & blood build -o 'build/skill-audit.exe'
    if ($LASTEXITCODE -ne 0) { throw "blood build failed with exit code $LASTEXITCODE" }
} finally {
    $env:PATH = $originalPath
    Pop-Location
}

Write-Host "Built $(Join-Path $pilotDir 'build\skill-audit.exe')"
