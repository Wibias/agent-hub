param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]] $CliArgs
)

$ErrorActionPreference = 'Stop'
if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
  Write-Error 'npx is required but not on PATH. Install Node.js/npm, then retry.'
  exit 1
}

$npxArgs = @('--yes', '--package', '@playwright/cli@0.1.26', 'playwright-cli') + $CliArgs
& npx @npxArgs
exit $LASTEXITCODE
