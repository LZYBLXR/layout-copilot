<#
.SYNOPSIS
  Run the three reproducible test cases from docs/CASES.md.

.DESCRIPTION
  Case 1 (offline)  review examples/555-breath-led/design.json, assert the exact finding counts.
  Case 2 (EDA)      tests/demo-nc.ps1 - break one pin, fix it, verify R10 goes 1 -> 0.
                    Skipped with -SkipEda.
  Case 3 (offline)  examples/nc-fix/after.design.json: R10 must be 0 even though a one-pin net
                    exists (a No-Connect pin), proving R10 does not use the netlist heuristic.

  Console output is ASCII on purpose: Windows PowerShell 5.1 mangles non-ASCII .ps1 files when
  they are read/written as ANSI. Keep messages in English here; the docs are Chinese.

.PARAMETER EdaExe
  Path to lceda-pro.exe (case 2 only).

.PARAMETER Node
  Path to node.exe (defaults to `node`).

.PARAMETER SkipEda
  Run only the offline cases.

.EXAMPLE
  .\tests\run-cases.ps1 -EdaExe "E:\...\lceda-pro.exe" -Node "C:\...\node.exe"
#>
param(
  [string]$EdaExe = $env:LCEDA_EXE,
  [string]$Node = 'node',
  [switch]$SkipEda
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$lpc = Join-Path $repo 'bin\lpc.js'
$count = Join-Path $repo 'tests\count-findings.js'
$failures = New-Object System.Collections.Generic.List[string]

function Count-Rule([string]$file, [string]$rule) {
  return [int](& $Node $count $file $rule)
}

function Assert-Equal($actual, $expected, $label) {
  if ($actual -ne $expected) {
    $script:failures.Add(('{0}: expected {1}, got {2}' -f $label, $expected, $actual))
    Write-Host ('  FAIL  {0}: expected {1}, got {2}' -f $label, $expected, $actual)
  } else {
    Write-Host ('  ok    {0} = {1}' -f $label, $actual)
  }
}

Write-Host '== case 1: 555 board, offline review =='
$example = Join-Path $repo 'examples\555-breath-led\design.json'
$tmpOut = Join-Path $env:TEMP ('lpc-case1-' + [guid]::NewGuid().ToString('n'))
& $Node $lpc review --design $example --out (Join-Path $tmpOut 'report.md') | Out-Null
Assert-Equal (Count-Rule $example 'R04') 7 'R04 decoupling distance'
Assert-Equal (Count-Rule $example 'R08') 11 'R08 track clearance'
Assert-Equal (Count-Rule $example 'R06') 1 'R06 return-path stitching'
Assert-Equal (Count-Rule $example 'R11') 1 'R11 ESD'
Assert-Equal (Count-Rule $example 'R10') 0 'R10 dangling pins'
if (-not (Test-Path (Join-Path $tmpOut 'report.md'))) {
  $failures.Add('report.md was not written')
  Write-Host '  FAIL  report.md was not written'
} else { Write-Host '  ok    report.md written' }

Write-Host '== case 2: dangling pin -> fix -> re-read =='
if ($SkipEda) {
  Write-Host '  skip  -SkipEda (no editor)'
} else {
  $demo = Join-Path $repo 'tests\demo-nc.ps1'
  $lines = & powershell -NoProfile -ExecutionPolicy Bypass -File $demo -EdaExe $EdaExe -Node $Node 2>&1 | Out-String
  $tail = ($lines -split "`n" | Where-Object { $_ -match 'R10 dangling pins' }) -join ''
  if ($lines -notmatch 'before=1\s+after=0') {
    $failures.Add('case 2 did not reach before=1 after=0')
    Write-Host '  FAIL  demo did not reach before=1 after=0'
    Write-Host $lines
  } else {
    Write-Host ('  ok    ' + $tail)
  }
}

Write-Host '== case 3: No-Connect must not look like a floating pin =='
$after = Join-Path $repo 'examples\nc-fix\after.design.json'
Assert-Equal (Count-Rule $after 'R10') 0 'R10 (DRC-based)'
$onePinNets = & $Node -e "const d=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));process.stdout.write(String((d.schematic.nets||[]).filter(n=>n.pinCount<=1).length))" $after
if ([int]$onePinNets -lt 1) {
  $failures.Add('case 3 fixture no longer has a one-pin net; the regression guard is vacuous')
  Write-Host ('  FAIL  expected at least 1 one-pin net in the snapshot, found ' + $onePinNets)
} else {
  Write-Host ('  ok    snapshot still has {0} one-pin net(s) (old heuristic would flag them), R10 = 0' -f $onePinNets)
}

Write-Host ''
if ($failures.Count -gt 0) {
  Write-Host ('{0} failure(s):' -f $failures.Count)
  $failures | ForEach-Object { Write-Host (' - ' + $_) }
  exit 1
}
Write-Host 'all cases passed'
exit 0
