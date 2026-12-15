param(
    [Parameter(Mandatory = $true)]
    [string]$ProjectRoot
)

$ErrorActionPreference = 'Stop'
$root = Get-Item -LiteralPath $ProjectRoot
if (-not $root.PSIsContainer) { throw 'Project root must be a directory' }
$root.FullName
