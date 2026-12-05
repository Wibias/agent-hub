# @raycast.schemaVersion 1
# @raycast.title AgentHub Memory Doctor
# @raycast.mode fullOutput
# @raycast.platform windows
# @raycast.packageName AgentHub

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $root
try {
    & node (Join-Path $root 'scripts/doctor-memory.mjs')
    $code = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $code
