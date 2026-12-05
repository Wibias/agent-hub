# @raycast.schemaVersion 1
# @raycast.title AgentHub Open Work
# @raycast.mode fullOutput
# @raycast.platform windows
# @raycast.packageName AgentHub

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $root
try {
    & node (Join-Path $root 'skills/github-delivery/scripts/open-work-status.mjs')
    $code = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $code
