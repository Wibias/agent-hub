# Run after verify-pilot.mjs --qualify. All mutations stay in a disposable copy.
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$fixture = New-TemporaryFile
$dir = [IO.Directory]::CreateTempSubdirectory('audit-launcher-').FullName
try {
    $manifestPath = 'experiments/blood-skill-audit/build/verified.json'
    $receipt = Get-Content -LiteralPath (Join-Path $root $manifestPath) -Raw | ConvertFrom-Json -AsHashtable
    $receipt.root = $dir
    $launcher = 'scripts/audit-skill-catalog.ps1'
    foreach ($file in @($receipt.inputs.Keys) + $launcher) {
        $dest = Join-Path $dir $file
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest)) | Out-Null
        Copy-Item -LiteralPath (Join-Path $root $file) -Destination $dest
    }
    $receipt | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $dir $manifestPath)
    function Test-Invocation([string]$Expected, [string[]]$Flags) {
        $VerbosePreference = 'Continue'
        $output = & (Join-Path $dir $launcher) @Flags 4> $fixture.FullName
        $status = $LASTEXITCODE
        $reference = & node (Join-Path $dir 'scripts/audit-skill-catalog.mjs') @Flags
        if ($LASTEXITCODE -ne $status -or ($output -join "\n") -cne ($reference -join "\n")) {
            throw "Output or status mismatch for $Flags"
        }
        if (!(Select-String -Quiet -SimpleMatch -LiteralPath $fixture.FullName -Pattern $Expected)) {
            throw "Expected $Expected for $Flags"
        }
    }
    Test-Invocation 'Verified Blood' @()
    foreach ($flag in '--json','--strict','--review-prompt','--overlap-report') {
        Test-Invocation 'Verified Blood' @($flag)
    }
    Test-Invocation 'Node catalog fallback' @('--threshold','0.99','--strict')
    $new = Join-Path $dir 'skills/new/SKILL.md'
    New-Item -Path $new -ItemType File -Force -Value '---' | Out-Null
    Test-Invocation 'Node catalog fallback' @('--json')
    Remove-Item -LiteralPath $new
    Add-Content -LiteralPath (Join-Path $dir 'skills/blood/SKILL.md') -Value 'Changed'
    Test-Invocation 'Node catalog fallback' @('--strict')
    Remove-Item -LiteralPath (Join-Path $dir $manifestPath)
    Test-Invocation 'Node catalog fallback' @()
    Write-Host 'PASS 5 verified modes and 4 fallback scenarios'
} finally {
    Remove-Item -LiteralPath $fixture.FullName
    if ([IO.Path]::GetDirectoryName($dir) -eq [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetTempPath()) -and
        [IO.Path]::GetFileName($dir).StartsWith('audit-launcher-')) {
        Remove-Item -LiteralPath $dir -Recurse -Force
    }
}
