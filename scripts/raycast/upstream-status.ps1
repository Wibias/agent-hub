# @raycast.schemaVersion 1
# @raycast.title AgentHub Upstream Status
# @raycast.mode fullOutput
# @raycast.platform windows
# @raycast.packageName AgentHub

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $root
try {
    & node (Join-Path $root 'scripts/check-upstream-sources.mjs') --offline
    $code = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $code
