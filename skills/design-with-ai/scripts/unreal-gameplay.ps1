#requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$EngineRoot,
    [Parameter(Mandatory)][string]$OutputRoot,
    [string]$AutoSdkRoot,
    [ValidateRange(1, 1800)][int]$BuildTimeoutSeconds = 480,
    [ValidateRange(1, 300)][int]$RunTimeoutSeconds = 90
)

$ErrorActionPreference = 'Stop'
$engine = (Resolve-Path -LiteralPath (Join-Path $EngineRoot 'Engine')).ProviderPath
$version = Get-Content -LiteralPath (Join-Path $engine 'Build/Build.version') -Raw | ConvertFrom-Json
if ($version.MajorVersion -ne 5 -or $version.MinorVersion -ne 9 -or $version.PatchVersion -ne 0) {
    throw 'This fixture is qualified for the installed Windows build of Unreal 5.9.0.'
}
$dotnet = Join-Path $engine 'Binaries/ThirdParty/DotNet/10.0/win-x64/dotnet.exe'
$ubt = Join-Path $engine 'Binaries/DotNET/UnrealBuildTool/UnrealBuildTool.dll'
$editor = Join-Path $engine 'Binaries/Win64/UnrealEditor-Cmd.exe'
foreach ($required in @($dotnet, $ubt, $editor, (Join-Path $engine 'Build/InstalledBuild.txt'))) {
    if (!(Test-Path -LiteralPath $required -PathType Leaf)) { throw "Required installed-engine file missing. $required" }
}
if ($AutoSdkRoot) {
    $AutoSdkRoot = (Resolve-Path -LiteralPath $AutoSdkRoot).ProviderPath
}

$template = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../tests/unreal-gameplay')).ProviderPath
$output = (Resolve-Path -LiteralPath $OutputRoot).ProviderPath
$engineParent = [IO.Path]::GetDirectoryName($engine)
foreach ($protected in @($engineParent, $template)) {
    if ($output -eq $protected -or $output.StartsWith("$protected\", [StringComparison]::OrdinalIgnoreCase)) {
        throw "Choose an output directory outside $protected"
    }
}
$run = Join-Path $output ("unreal-gameplay-" + [guid]::NewGuid().ToString('N').Substring(0, 12))
$projectDir = New-Item -ItemType Directory -Path (Join-Path $run 'project')
$configDir = New-Item -ItemType Directory -Path (Join-Path $projectDir.FullName 'Config')
Copy-Item -LiteralPath (Join-Path $template 'FieldGameplay.uproject') -Destination $projectDir.FullName
Copy-Item -LiteralPath (Join-Path $template 'Source') -Destination $projectDir.FullName -Recurse
@'
[DerivedDataCacheGraphs]
FieldGameplayLocal=(InstalledEnginePak, Local)
'@ | Set-Content -LiteralPath (Join-Path $configDir.FullName 'DefaultEngine.ini')

$project = Join-Path $projectDir.FullName 'FieldGameplay.uproject'
$scratch = (New-Item -ItemType Directory -Path (Join-Path $run 'process-temp')).FullName
$testName = 'AgentHub.FieldGameplay.MoveBlockReset'
Write-Host "Evidence directory $run"

function Invoke-Child {
    param([string]$Executable, [string[]]$Arguments, [string]$WorkingDirectory, [int]$TimeoutSeconds)

    $info = [Diagnostics.ProcessStartInfo]::new($Executable)
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.WorkingDirectory = $WorkingDirectory
    foreach ($argument in $Arguments) { $info.ArgumentList.Add($argument) }
    $info.Environment['TEMP'] = $scratch
    $info.Environment['TMP'] = $scratch
    $info.Environment['DOTNET_CLI_HOME'] = $scratch
    $info.Environment['DOTNET_CLI_TELEMETRY_OPTOUT'] = '1'
    $info.Environment['UBA_ROOT'] = Join-Path $run 'uba'
    if ($AutoSdkRoot) { $info.Environment['UE_SDKS_ROOT'] = $AutoSdkRoot }

    $child = [Diagnostics.Process]::Start($info)
    try {
        Write-Host "Started $([IO.Path]::GetFileName($Executable)) PID $($child.Id)"
        if (!$child.WaitForExit($TimeoutSeconds * 1000)) {
            throw "Timed out after $TimeoutSeconds seconds. See $run."
        }
        return $child.ExitCode
    } finally {
        if (!$child.HasExited) {
            $child.Kill($true)
            $child.WaitForExit()
        }
        $child.Dispose()
    }
}

$buildLog = Join-Path $run 'build.log'
$buildExit = Invoke-Child $dotnet @(
    $ubt, 'FieldGameplayEditor', 'Win64', 'Development', "-Project=$project",
    '-NoHotReloadFromIDE', '-MaxParallelActions=1', '-NoUBA', '-NoXGE',
    '-NoFASTBuild', '-NoSNDBS', "-UBARootDir=$(Join-Path $run 'uba')", "-Log=$buildLog"
) (Join-Path $engine 'Source') $BuildTimeoutSeconds
if ($buildExit -ne 0) { throw "Build exited $buildExit. See $buildLog." }

function Invoke-GameplayCase {
    param([string]$Name, [switch]$DisableBlocking)

    $caseDir = (New-Item -ItemType Directory -Path (Join-Path $run $Name)).FullName
    $log = Join-Path $caseDir 'runtime.log'
    $runtimeArguments = @(
        $project, '/Engine/Maps/Entry', '-game', '-nullrhi', '-Unattended',
        '-NoSplash', '-NoSound', '-NoP4', '-NoEOS', '-NoAnalytics', '-NoEpicPortal',
        '-NoCrashDialog', '-NoTraceServer', '-TraceAutoStart=0', '-NoLiveCoding',
        '-Locale=en-US', '-corelimit=4', '-DDC=FieldGameplayLocal',
        "-LocalDataCachePath=$(Join-Path $run 'ddc')", "-UserDir=$(Join-Path $caseDir 'user')",
        "-abslog=$log", "-ReportExportPath=$(Join-Path $caseDir 'report')",
        "-ExecCmds=Automation RunTests $testName", '-TestExit=Automation Test Queue Empty'
    )
    if ($DisableBlocking) { $runtimeArguments += '-FieldNoBlocking' }
    $runtimeExit = Invoke-Child $editor $runtimeArguments $projectDir.FullName $RunTimeoutSeconds
    $content = Get-Content -LiteralPath $log -Raw
    $report = Get-Content -LiteralPath (Join-Path $caseDir 'report/index.json') -Raw | ConvertFrom-Json
    $tests = @($report.tests)
    if ($tests.Count -ne 1 -or $tests[0].fullTestPath -cne $testName -or $content -match 'Fatal error:|Unhandled Exception:') {
        throw "Missing or invalid native test result. Process exited $runtimeExit. See $log."
    }
    $test = $tests[0]
    $expected = if ($DisableBlocking) { 'Fail' } else { 'Success' }
    if ($test.state -cne $expected) {
        throw "Expected $expected for $Name but got $($test.state). See $log."
    }
    $samples = @($test.entries.event | Where-Object { $_.type -ceq 'Info' -and $_.message.StartsWith('FieldGameplay blocking=') })
    if ($samples.Count -ne 1) { throw "Missing or ambiguous movement evidence. See $log." }
    $sample = $samples[0].message
    if ($DisableBlocking) {
        if ($sample -ne 'FieldGameplay blocking=0 free_x=60.00 end_x=240.00 hit_wall=0 reset_x=0.00 replay_x=60.00' -or
            $test.errors -ne 1 -or
            $test.entries.event.Where({ $_.type -ceq 'Error' }).message -cne "Expected 'Wall blocks the swept pawn before penetration' to be true.") {
            throw "Negative control did not isolate the expected wall failure. See $log."
        }
    } elseif ($runtimeExit -ne 0 -or $test.errors -ne 0 -or
        $sample -notmatch '^FieldGameplay blocking=1 free_x=60\.00 end_x=[\d.]+ hit_wall=1 reset_x=0\.00 replay_x=60\.00$') {
        throw "Positive control has invalid exit or movement evidence. See $log."
    }
    Write-Host "$Name $expected (native process exit $runtimeExit). $sample"
    [pscustomobject]@{ Case = $Name; NativeResult = $expected; ProcessExitCode = $runtimeExit; Movement = $sample }
}

$results = @(Invoke-GameplayCase 'blocking'; Invoke-GameplayCase 'negative-control' -DisableBlocking)
[pscustomobject]@{
    Engine = "$($version.MajorVersion).$($version.MinorVersion).$($version.PatchVersion)"
    Changelist = $version.Changelist
    Test = $testName
    BuildExitCode = $buildExit
    Cases = $results
} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $run 'result.json')
