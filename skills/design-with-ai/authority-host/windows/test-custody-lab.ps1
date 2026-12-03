# Disposable Windows hosted runner only. Never install on the operator's PC.
param(
    [Parameter(Mandatory = $true)][string]$PublishedDirectory,
    [Parameter(Mandatory = $true)][string]$NodeExe
)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_OS -ne 'Windows' -or
    [string]::IsNullOrWhiteSpace($env:RUNNER_TEMP)) { throw 'ephemeral Windows runner required' }
if (-not [Environment]::Is64BitProcess -or
    -not ([Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole(
        [Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'elevated Windows x64 runner required' }
$root = Join-Path ([Environment]::GetFolderPath('CommonApplicationData')) 'AgentHubDwaCustodyLab'
$runtime = Join-Path $root 'runtime'
$names = @{collector='AgentHubDwaCustodyLabCollector';reviewer='AgentHubDwaCustodyLabReviewer'}
$roles = @('collector','reviewer')
$sc = Join-Path $env:WINDIR 'System32\sc.exe'
$published = (Resolve-Path -LiteralPath $PublishedDirectory).Path
$node = (Resolve-Path -LiteralPath $NodeExe).Path
if (-not (Test-Path -LiteralPath (Join-Path $published 'DwaCustodyLab.exe') -PathType Leaf)) {
    throw 'published lab executable missing'
}
if (Test-Path -LiteralPath $root) { throw 'preexisting lab directory; refusing to touch it' }
foreach ($name in @($names.collector,$names.reviewer,'AgentHubDwaCustodyLabWriter')) {
    if (Get-Service -Name $name -ErrorAction SilentlyContinue) { throw 'preexisting lab service' }
}
function Invoke-Sc {
    param([string[]]$Arguments)
    & $sc @Arguments | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "SCM operation failed: $($Arguments[0])" }
}
function Set-LabAcl {
    param([string]$Path, [string[]]$Readers=@(), [string[]]$Writers=@())
    $acl = Get-Acl -LiteralPath $Path
    $acl.SetAccessRuleProtection($true, $false)
    foreach ($ace in @($acl.Access)) { [void]$acl.RemoveAccessRuleSpecific($ace) }
    $acl.SetOwner([Security.Principal.SecurityIdentifier]::new('S-1-5-32-544'))
    $inherit = [Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit'
    $propagate = [Security.AccessControl.PropagationFlags]::None
    $allow = [Security.AccessControl.AccessControlType]::Allow
    foreach ($sid in @('S-1-5-18','S-1-5-32-544') + $Readers + $Writers) {
        $rights = if ($sid -in @('S-1-5-18','S-1-5-32-544')) {
            [Security.AccessControl.FileSystemRights]::FullControl
        } elseif ($sid -in $Writers) {
            [Security.AccessControl.FileSystemRights]::Modify
        } else {
            [Security.AccessControl.FileSystemRights]::ReadAndExecute
        }
        $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
            [Security.Principal.SecurityIdentifier]::new($sid),$rights,$inherit,$propagate,$allow))
    }
    # The same LocalService account can be owner of files created by either
    # service. OWNER RIGHTS overrides implicit owner WRITE_DAC, including
    # on newly created descendants. Explicit administrator rights remain.
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
        [Security.Principal.SecurityIdentifier]::new('S-1-3-4'),
        [Security.AccessControl.FileSystemRights]::ReadPermissions,$inherit,$propagate,$allow))
    Set-Acl -LiteralPath $Path -AclObject $acl
    $actual = Get-Acl -LiteralPath $Path
    if (-not $actual.AreAccessRulesProtected) { throw 'lab ACL still inherits' }
    $expected = @('S-1-5-18','S-1-5-32-544','S-1-3-4') + $Readers + $Writers
    foreach ($ace in $actual.Access) {
        $sid = $ace.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value
        if ($sid -notin $expected -or $ace.AccessControlType -ne $allow) { throw 'unexpected lab ACL' }
        if ($sid -eq 'S-1-3-4' -and ($ace.FileSystemRights -band [Security.AccessControl.FileSystemRights]::ChangePermissions)) { throw 'owner rights not restricted' }
    }
}
function Write-Challenge {
    param([string]$Role,[bool]$PeerKeyRequired)
    $nonce = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLowerInvariant()
    $challenge = [ordered]@{schemaVersion=1;kind='DWA_CUSTODY_LAB_ONLY';nonce=$nonce;peerKeyRequired=$PeerKeyRequired}
    [IO.File]::WriteAllText((Join-Path $runtime "$Role-challenge.json"),($challenge|ConvertTo-Json -Compress))
    return $nonce
}
function Start-LabRole {
    param([string]$Role,[string]$Nonce)
    Start-Service -Name $names[$Role]
    (Get-Service -Name $names[$Role]).WaitForStatus('Running',[TimeSpan]::FromSeconds(30))
    if (-not (Test-Path -LiteralPath (Join-Path (Join-Path $root $Role) "witness-$Nonce.json") -PathType Leaf)) {
        throw "$Role missing actual custody witness"
    }
}
$created = @()
$rootCreated = $false
try {
    New-Item -ItemType Directory -Path $root | Out-Null
    $rootCreated = $true
    Set-LabAcl -Path $root
    New-Item -ItemType Directory -Path $runtime | Out-Null
    # Stage a complete self-contained runtime, not a user-writable Node path.
    Copy-Item -Path (Join-Path $published '*') -Destination $runtime -Recurse
    Copy-Item -LiteralPath $node -Destination (Join-Path $runtime 'node.exe')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'custody-lab.mjs') -Destination $runtime
    $exe = Join-Path $runtime 'DwaCustodyLab.exe'
    $sids = @{}
    foreach ($role in $roles) {
        $name = $names[$role]
        Invoke-Sc -Arguments @('create',$name,'binPath=',('"' + $exe + '" ' + $role),'start=','demand','obj=','NT AUTHORITY\LocalService')
        $created += $name
        Invoke-Sc -Arguments @('sidtype',$name,'restricted')
        $sids[$role] = [Security.Principal.NTAccount]::new('NT SERVICE',$name).Translate([Security.Principal.SecurityIdentifier]).Value
    }
    if ($sids.collector -eq $sids.reviewer) { throw 'role SID collision' }
    Set-LabAcl -Path $root -Readers @($sids.collector,$sids.reviewer)
    Set-LabAcl -Path $runtime -Readers @($sids.collector,$sids.reviewer)
    # Copy-Item must not retain an unexpected writable source ACL.
    foreach ($item in Get-ChildItem -LiteralPath $runtime -Recurse -Force) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'aliased runtime file' }
        $acl = Get-Acl -LiteralPath $item.FullName
        $acl.SetOwner([Security.Principal.SecurityIdentifier]::new('S-1-5-32-544'))
        Set-Acl -LiteralPath $item.FullName -AclObject $acl
        $acl = Get-Acl -LiteralPath $item.FullName
        if ($acl.AreAccessRulesProtected) { throw 'runtime child does not inherit trusted ACL' }
        foreach ($ace in $acl.Access) {
            $sid = $ace.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value
            if ($sid -notin @('S-1-5-18','S-1-5-32-544','S-1-3-4',$sids.collector,$sids.reviewer)) { throw 'untrusted runtime ACE' }
            if ($sid -in @($sids.collector,$sids.reviewer) -and
                ($ace.FileSystemRights -band [Security.AccessControl.FileSystemRights]::WriteData)) {
                throw 'service can modify runtime'
            }
        }
    }
    foreach ($role in $roles) {
        $state = Join-Path $root $role
        New-Item -ItemType Directory -Path $state | Out-Null
        Set-LabAcl -Path $state -Writers @($sids[$role])
        [IO.File]::WriteAllText((Join-Path $state 'peer-guard.txt'),'synthetic custody access probe')
    }
    $first = @{}
    foreach ($role in $roles) { $first[$role] = Write-Challenge -Role $role -PeerKeyRequired $false }
    foreach ($role in $roles) { Start-LabRole -Role $role -Nonce $first[$role] }
    $verifier = Join-Path $PSScriptRoot 'verify-custody-lab.mjs'
    $initial = & $node $verifier $root initial | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $initial.status -ne 'LAB_WITNESSES_VERIFIED') { throw 'initial witnesses invalid' }
    & $exe --same-account-probe
    if ($LASTEXITCODE -ne 0) { throw 'actual same-account access probe failed' }
    foreach ($role in $roles) {
        Stop-Service -Name $names[$role]
        (Get-Service -Name $names[$role]).WaitForStatus('Stopped',[TimeSpan]::FromSeconds(30))
    }
    $second = @{}
    foreach ($role in $roles) { $second[$role] = Write-Challenge -Role $role -PeerKeyRequired $true }
    foreach ($role in $roles) { Start-LabRole -Role $role -Nonce $second[$role] }
    $final = & $node $verifier $root restart $initial.collector $initial.reviewer | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $final.status -ne 'LAB_WITNESSES_VERIFIED') { throw 'restart witnesses invalid' }
    & $exe --same-account-probe
    if ($LASTEXITCODE -ne 0) { throw 'same-account probe after restart failed' }
    Write-Host 'PASS: actual restricted LocalService roles, distinct Ed25519 custody, peer and same-account denial, restart key continuity; NO PRODUCTION AUTHORITY'
    foreach ($role in $roles) {
        Stop-Service -Name $names[$role]
        (Get-Service -Name $names[$role]).WaitForStatus('Stopped',[TimeSpan]::FromSeconds(30))
    }
    $writer = 'AgentHubDwaCustodyLabWriter'
    Invoke-Sc -Arguments @('create',$writer,'binPath=',('"' + $exe + '" writer'),'start=','demand','obj=','NT AUTHORITY\LocalService')
    $created += $writer
    Invoke-Sc -Arguments @('sidtype',$writer,'restricted')
    Invoke-Sc -Arguments @('sdset',$writer,'D:P(A;;GA;;;SY)(A;;GA;;;BA)')
    $writerSid = [Security.Principal.NTAccount]::new('NT SERVICE',$writer).Translate([Security.Principal.SecurityIdentifier]).Value
    if ($writerSid -in @($sids.collector,$sids.reviewer)) { throw 'writer SID collision' }
    Set-LabAcl -Path $root -Readers @($sids.collector,$sids.reviewer,$writerSid)
    Set-LabAcl -Path $runtime -Readers @($sids.collector,$sids.reviewer,$writerSid)
    $boundary = Join-Path $root 'write-boundary'
    New-Item -ItemType Directory -Path $boundary | Out-Null
    Set-LabAcl -Path $boundary -Readers @($writerSid)
    $journal = Join-Path $boundary 'journal'
    New-Item -ItemType Directory -Path $journal | Out-Null
    Set-LabAcl -Path $journal
    [IO.File]::WriteAllText((Join-Path $runtime 'writer-phase.txt'),'locked')
    $skill = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
    $staged = Join-Path $runtime 'dwa'
    New-Item -ItemType Directory -Path $staged | Out-Null
    Copy-Item -LiteralPath (Join-Path $skill 'scripts') -Destination $staged -Recurse
    $hostDir = Join-Path $staged 'authority-host'
    New-Item -ItemType Directory -Path $hostDir | Out-Null
    foreach ($file in @('operator-confirmation.mjs','operator-signing.mjs','pre-edit-reservation.mjs')) {
        Copy-Item -LiteralPath (Join-Path (Join-Path $skill 'authority-host') $file) -Destination $hostDir
    }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'reserve-boundary-lab.mjs') -Destination $runtime
    $stagedItems = @(Get-Item -LiteralPath $staged) + @(Get-ChildItem -LiteralPath $staged -Recurse -Force) + @(Get-Item -LiteralPath (Join-Path $runtime 'reserve-boundary-lab.mjs'),(Join-Path $runtime 'writer-phase.txt'))
    foreach ($item in $stagedItems) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'aliased staged authority input' }
        $acl = Get-Acl -LiteralPath $item.FullName
        if ($acl.AreAccessRulesProtected) { throw 'staged authority input does not inherit trusted ACL' }
        $acl.SetOwner([Security.Principal.SecurityIdentifier]::new('S-1-5-32-544'))
        Set-Acl -LiteralPath $item.FullName -AclObject $acl
        $acl = Get-Acl -LiteralPath $item.FullName
        foreach ($ace in $acl.Access) {
            $sid = $ace.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value
            if ($sid -notin @('S-1-5-18','S-1-5-32-544','S-1-3-4',$sids.collector,$sids.reviewer,$writerSid) -or $ace.AccessControlType -ne 'Allow') { throw 'untrusted staged authority ACE' }
            if ($sid -notin @('S-1-5-18','S-1-5-32-544') -and ($ace.FileSystemRights -band [Security.AccessControl.FileSystemRights]'WriteData,AppendData,Delete,ChangePermissions,TakeOwnership')) { throw 'staged authority can be modified by a nonadministrator' }
        }
    }
    $env:DWA_WINDOWS_BOUNDARY_LAB = $boundary
    try {
        & $node --test --test-name-pattern='native protected write boundary lab' (Join-Path $skill 'tests\state-render-evidence.test.mjs')
        if ($LASTEXITCODE -ne 0) { throw 'native protected write boundary lab failed' }
    } finally { Remove-Item Env:DWA_WINDOWS_BOUNDARY_LAB -ErrorAction SilentlyContinue }
} finally {
    $cleanupErrors = @()
    foreach ($name in $created) {
        try {
            $svc = Get-Service -Name $name -ErrorAction SilentlyContinue
            if ($svc -and $svc.Status -ne 'Stopped') {
                Stop-Service -Name $name
                (Get-Service -Name $name).WaitForStatus('Stopped',[TimeSpan]::FromSeconds(30))
            }
            Invoke-Sc -Arguments @('delete',$name)
        } catch { $cleanupErrors += "$name : $($_.Exception.Message)" }
    }
    if ($rootCreated -and $cleanupErrors.Count -eq 0) {
        Remove-Item -LiteralPath $root -Recurse -Force
    }
    if ($cleanupErrors.Count -gt 0) { throw ('Custody lab cleanup failed: ' + ($cleanupErrors -join '; ')) }
}
