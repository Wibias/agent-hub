# Windows x64, PowerShell 7. Use the same arguments as audit-skill-catalog.mjs.
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$build = Join-Path $root 'experiments/blood-skill-audit/build'
$exe = Join-Path $build 'skill-audit.exe'
$manifest = Join-Path $build 'verified.json'

function Get-AuditDigest([byte[]]$Bytes) {
    [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($Bytes))
}

function Test-AuditSnapshot($Receipt) {
    if ($Receipt.root -cne $root) { return $false }
    $pending = [Collections.Generic.Stack[IO.DirectoryInfo]]::new()
    $pending.Push([IO.DirectoryInfo]::new([IO.Path]::Combine($root, 'skills')))
    $files = [Collections.Generic.List[string]]::new()
    $excluded = 'node_modules','.git','.sandbox-secrets','secret','secrets','credential','credentials',
        '.github-delivery-backups','.github-delivery-hotfix-backups'
    while ($pending.Count) {
        $dir = $pending.Pop()
        if ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) { return $false }
        foreach ($entry in $dir.EnumerateFileSystemInfos()) {
            if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { return $false }
            if ($entry -is [IO.DirectoryInfo]) {
                if ($entry.Name -notin $excluded) { $pending.Push($entry) }
            } elseif ($entry.Name -ceq 'SKILL.md') {
                $files.Add($entry.FullName)
            }
        }
    }
    $files.Add($exe)
    foreach ($path in 'scripts/audit-skill-catalog.mjs','skills/skill-ratchet/scripts/shared.mjs','tests/skill-catalog/catalog-routing.jsonl') {
        $files.Add([IO.Path]::GetFullPath([IO.Path]::Combine($root, $path)))
    }
    if ($files.Count -ne $Receipt.inputs.Count) { return $false }
    foreach ($path in $files) {
        $key = [IO.Path]::GetRelativePath($root, $path)
        if ($Receipt.inputs[$key] -ne (Get-AuditDigest ([IO.File]::ReadAllBytes($path)))) { return $false }
    }
    return $true
}

function Invoke-VerifiedAudit([string]$Mode) {
    $ErrorActionPreference = 'Stop'
    $receipt = [IO.File]::ReadAllText($manifest) | ConvertFrom-Json -AsHashtable
    if (!$receipt.outputs[$Mode] -or !(Test-AuditSnapshot $receipt)) { return }
    $proc = [Diagnostics.Process]::new()
    $buffer = [IO.MemoryStream]::new()
    try {
        $proc.StartInfo.FileName = $exe
        $proc.StartInfo.WorkingDirectory = $root
        $proc.StartInfo.UseShellExecute = $false
        $proc.StartInfo.CreateNoWindow = $true
        $proc.StartInfo.RedirectStandardOutput = $true
        $proc.StartInfo.RedirectStandardError = $true
        if ($Mode -cne 'default') { $proc.StartInfo.ArgumentList.Add($Mode) }
        if (!$proc.Start()) { return }
        $outTask = $proc.StandardOutput.BaseStream.CopyToAsync($buffer)
        $errTask = $proc.StandardError.ReadToEndAsync()
        if (!$proc.WaitForExit(15000)) { $proc.Kill(); return }
        $outTask.GetAwaiter().GetResult() | Out-Null
        if ($errTask.GetAwaiter().GetResult() -or $proc.ExitCode -ne 0) { return }
        $bytes = $buffer.ToArray()
        if ((Get-AuditDigest $bytes) -eq $receipt.outputs[$Mode]) {
            return [Text.Encoding]::UTF8.GetString($bytes)
        }
    } finally {
        $proc.Dispose()
        $buffer.Dispose()
    }
}

$mode = if ($args.Count) { $args[0] } else { 'default' }
if ((!$args.Count -or ($args.Count -eq 1 -and $mode -cin '--json','--strict','--review-prompt','--overlap-report')) -and
    [IO.File]::Exists($manifest) -and [IO.File]::Exists($exe)) {
    try {
        $result = Invoke-VerifiedAudit $mode
        if ($result) {
            Write-Verbose 'Verified Blood catalog'
            ($result -replace '\n$','') -split "\n"
            exit 0
        }
    } catch { Write-Verbose $_.Exception.Message }
}
Write-Verbose 'Node catalog fallback'
& node (Join-Path $PSScriptRoot 'audit-skill-catalog.mjs') @args
exit $LASTEXITCODE
