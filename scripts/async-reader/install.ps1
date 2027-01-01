[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
if ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64' -or !$IsWindows) {
    throw 'Windows x64 and PowerShell 7 required'
}
$root = Join-Path $env:LOCALAPPDATA 'agent-hub\managed-reader'
$name = 'AgentHub-ManagedReader-Update'
if ((Test-Path -LiteralPath $root) -or (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue)) {
    throw 'Managed reader already installed. See docs/managed-reader.md.'
}
$node = (Get-Command node.exe).Source
$paths = @{
    hub = (Resolve-Path "$HOME\.agents").Path
    git = (Get-Command git.exe).Source
    tar = (Get-Command tar.exe).Source
}
New-Item -ItemType Directory -Path $root | Out-Null
New-Item -ItemType Directory -Path "$root\scripts\async-reader","$root\lib" | Out-Null
Copy-Item -LiteralPath "$PSScriptRoot\reader.mjs" -Destination $root
Copy-Item -LiteralPath "$PSScriptRoot\update.mjs" -Destination "$root\scripts\async-reader"
Copy-Item -LiteralPath "$PSScriptRoot\..\..\lib\spawn.mjs" -Destination "$root\lib"
$paths | ConvertTo-Json | Set-Content -LiteralPath "$root\paths.json" -Encoding utf8NoBOM
& $node "$root\scripts\async-reader\update.mjs"
if ($LASTEXITCODE) { throw 'Initial validation failed. No task registered.' }
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $node -Argument ('"' + $root + '\scripts\async-reader\update.mjs"') -WorkingDirectory $root
$triggers = @(
    New-ScheduledTaskTrigger -AtLogOn -User $user
    New-ScheduledTaskTrigger -Once -At (Get-Date).AddHours(1) -RepetitionInterval (New-TimeSpan -Hours 1)
)
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 15) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $name -Action $action -Trigger $triggers -Principal $principal -Settings $settings | Out-Null
'command = ' + (ConvertTo-Json $node -Compress)
'args = ' + (ConvertTo-Json @('--max-semi-space-size=2','--optimize-for-size',"$root\reader.mjs",'--global-async') -Compress)
