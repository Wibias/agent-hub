# @raycast.schemaVersion 1
# @raycast.title OpenCodex Status
# @raycast.mode fullOutput
# @raycast.platform windows
# @raycast.packageName AgentHub

$ErrorActionPreference = 'Stop'
$ocx = Get-Command ocx.cmd -CommandType Application -ErrorAction Stop
& $ocx.Source status
exit $LASTEXITCODE
