# demo-nc.ps1 - reproducible demo of the fix_design tool (use case B "one real problem on a real board").
#
# What it does, on a throw-away copy of examples\nc-fix\demo-nc:
#   1. removes the wires of one pin (R6.2)              -> that pin dangles (one R10 finding)
#   2. snapshots the design before the repair         -> out-before\design.json + report.md
#   3. fix_design dry run (plan only, writes nothing)
#   4. fix_design --apply                             -> applies No-Connect, re-reads DRC
#   5. snapshots again                               -> out-after\design.json + report.md
#   6. prints the before/after R10 counts and exits non-zero if the fix did not verify
#
# Usage:  powershell -ExecutionPolicy Bypass -File tests\demo-nc.ps1 -EdaExe "C:\...\lceda-pro.exe"
#         (or set LCEDA_EXE; also set -Node if node is not on PATH)

param(
  [string]$EdaExe = $env:LCEDA_EXE,
  [string]$Node = 'node',
  [string]$Designator = 'R6',
  [string]$Pin = '2'
)

$ErrorActionPreference = 'Stop'
if (-not $EdaExe) { throw 'missing -EdaExe (path to lceda-pro.exe) or LCEDA_EXE' }
$EdaExe = (Resolve-Path $EdaExe).Path
$env:LCEDA_EXE = $EdaExe

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$fixture = Join-Path $repo 'examples\nc-fix\demo-nc'
$work = Join-Path $env:TEMP 'lpc-demo-nc'

if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
Copy-Item -LiteralPath $fixture -Destination $work -Recurse
$proj = Join-Path $work 'demo-nc.eprj3'
Write-Host "work copy: $work"

# --- 1. open a headless session ------------------------------------------------
$openRaw = & $EdaExe open --path $proj --headless true --json 2>&1 | Out-String
$open = $openRaw | ConvertFrom-Json
if (-not $open.ok) { throw "open failed: $openRaw" }
$session = $open.value.sessionId
Write-Host "session: $session"

try {
  # --- 2. break one connection so one pin dangles ------------------------------
  $argsFile = Join-Path $work 'dangling.args.json'
  Set-Content -LiteralPath $argsFile -Value ('{"designator":"' + $Designator + '","pinNumber":"' + $Pin + '"}') -Encoding ascii -NoNewline
  $dangle = & $Node (Join-Path $repo 'tools\invoke.js') $EdaExe $session (Join-Path $repo 'mcp\scripts\demo.make-dangling.js') ('@' + $argsFile) 2>&1 | Out-String
  Write-Host "make-dangling: $dangle"
  if ($dangle -notmatch '"removed":true') { throw 'fixture step did not remove the pin wires' }

  # --- 3. snapshot BEFORE ------------------------------------------------------
  $beforeDir = Join-Path $work 'out-before'
  & $Node (Join-Path $repo 'bin\lpc.js') snapshot --project $proj --session $session --out $beforeDir
  if ($LASTEXITCODE -ne 0) { throw 'snapshot before failed' }

  # --- 4. plan (dry run) + apply ----------------------------------------------
  $plan = & $Node (Join-Path $repo 'bin\lpc.js') fix --project $proj --session $session --fix NC 2>&1 | Out-String
  $planFile = Join-Path $work 'plan.json'
  Set-Content -LiteralPath $planFile -Value $plan -Encoding UTF8
  Write-Host ("plan: {0} ({1})" -f (($plan | ConvertFrom-Json).planned.Count), $planFile)
  $applyRaw = & $Node (Join-Path $repo 'bin\lpc.js') fix --project $proj --session $session --fix NC --apply 2>&1 | Out-String
  $applyFile = Join-Path $work 'apply.json'
  Set-Content -LiteralPath $applyFile -Value $applyRaw -Encoding UTF8
  $apply = $applyRaw | ConvertFrom-Json
  Write-Host ("apply: planned={0} applied={1} confirmed={2}" -f $apply.planned.Count, $apply.applied.Count, $apply.verify.confirmed)
  if (-not $apply.verify.confirmed) { throw 'fix did not verify: dangling pins still present' }

  # --- 5. snapshot AFTER ------------------------------------------------------
  $afterDir = Join-Path $work 'out-after'
  & $Node (Join-Path $repo 'bin\lpc.js') snapshot --project $proj --session $session --out $afterDir
  if ($LASTEXITCODE -ne 0) { throw 'snapshot after failed' }

  # --- 6. report the delta ----------------------------------------------------
  # Parse with node: Windows PowerShell 5.1's ConvertFrom-Json rejects this ~180 KB snapshot.
  $countScript = Join-Path $repo 'tests\count-findings.js'
  function R10Count($dir) {
    [int](& $Node $countScript (Join-Path $dir 'design.json') 'R10')
  }
  $b = R10Count $beforeDir
  $a = R10Count $afterDir
  Write-Host ''
  Write-Host ("R10 dangling pins: before={0}  after={1}  applied={2}" -f $b, $a, $apply.applied.Count)
  Write-Host "reports: $beforeDir\report.md  ->  $afterDir\report.md"
  if ($b -lt 1) { throw 'fixture did not produce a dangling pin (R10 = 0 before the fix)' }
  if ($a -ne 0) { throw "R10 still reports $a dangling pin(s)" }

  # --- 7. keep the two snapshots as evidence in the repo ---------------------
  $evidence = Join-Path $repo 'examples\nc-fix'
  Copy-Item -LiteralPath (Join-Path $beforeDir 'design.json') -Destination (Join-Path $evidence 'before.design.json') -Force
  Copy-Item -LiteralPath (Join-Path $beforeDir 'report.md') -Destination (Join-Path $evidence 'before.report.md') -Force
  Copy-Item -LiteralPath (Join-Path $afterDir 'design.json') -Destination (Join-Path $evidence 'after.design.json') -Force
  Copy-Item -LiteralPath (Join-Path $afterDir 'report.md') -Destination (Join-Path $evidence 'after.report.md') -Force
  Set-Content -LiteralPath (Join-Path $evidence 'apply.json') -Value $applyRaw -Encoding UTF8
  Set-Content -LiteralPath (Join-Path $evidence 'plan.json') -Value $plan -Encoding UTF8
  Write-Host "evidence written to $evidence"
}
finally {
  & $EdaExe session close --session $session 2>&1 | Out-Null
}
