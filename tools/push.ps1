# tools/push.ps1 - push the current branch with a DPAPI-encrypted token stored outside the repo.
# Pure ASCII on purpose: Windows PowerShell 5.1 reads BOM-less UTF-8 as ANSI and chokes on CJK text.
#
# This network answers 127.0.0.1 for github.com (DNS poisoning), so a direct push fails. The script
# then starts tools/gh-relay.js (a CONNECT tunnel with an explicitly mapped IP) and retries through
# it, walking over the reachable GitHub edge IPs until one works.
param(
  [string]$Remote = 'origin',
  [string]$Branch = ''
)
$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$enc = Join-Path $env:LOCALAPPDATA 'layoutcopilot\gh.enc'
if (-not (Test-Path $enc)) { throw "missing token file: $enc (run tools\set-token.ps1 first)" }
$secure = [System.IO.File]::ReadAllText($enc).Trim() | ConvertTo-SecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $token = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }

$url = (git remote get-url $Remote).Trim()
if ($Branch -eq '') { $Branch = (git rev-parse --abbrev-ref HEAD).Trim() }
$prefix = 'https://'
if (-not $url.StartsWith($prefix)) { throw "remote is not https: $url" }
$pushUrl = $prefix + 'x-access-token:' + $token + '@' + $url.Substring($prefix.Length)
$ref = 'HEAD:refs/heads/' + $Branch

function Invoke-Push([string[]]$proxyArgs) {
  $out = git @proxyArgs push $pushUrl $ref 2>&1
  $code = $LASTEXITCODE
  $out | ForEach-Object { $_ -replace [regex]::Escape($token), '***' } | Write-Host
  return $code
}

function Test-Tcp443([string]$ip) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect($ip, 443, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne(1200) -and $client.Connected) { return $true }
    return $false
  } catch { return $false } finally { $client.Close() }
}

$code = Invoke-Push @()
if ($code -eq 0) { Write-Host "pushed -> $url ($Branch)"; exit 0 }
if ($env:LPC_PROXY) { throw "push failed (exit $code)" }

Write-Host 'direct push failed, starting relay ...'
$port = 7892
$nodeExe = $env:LPC_NODE
if (-not $nodeExe) { $cmd = Get-Command node -ErrorAction SilentlyContinue; if ($cmd) { $nodeExe = $cmd.Source } }
if (-not $nodeExe) { $nodeExe = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe' }
if (-not (Test-Path $nodeExe)) { throw 'node.exe not found; set $env:LPC_NODE' }

$candidates = @()
foreach ($srv in @('223.5.5.5', '119.29.29.29', '180.76.76.76')) {
  try {
    $candidates += @(Resolve-DnsName 'github.com' -Server $srv -Type A -ErrorAction Stop |
                     Where-Object { $_.IPAddress } | Select-Object -ExpandProperty IPAddress)
  } catch { }
}
$candidates += @('20.205.243.166', '20.247.166.64', '20.6.7.17', '140.82.113.4', '57.155.223.240')
$reachable = @()
foreach ($ip in ($candidates | Select-Object -Unique)) {
  if (Test-Tcp443 $ip) { $reachable += $ip }
}
if (-not $reachable.Count) { throw 'no reachable github.com IP (443/tcp) from this network' }
Write-Host ("reachable github IPs: " + ($reachable -join ', '))

$code = 1
foreach ($ip in $reachable) {
  Write-Host "relay map: github.com=$ip"
  $relayArgs = @((Join-Path $here 'gh-relay.js'), '--port', "$port", '--map', "github.com=$ip")
  $relay = Start-Process -FilePath $nodeExe -PassThru -WindowStyle Hidden `
    -ArgumentList $relayArgs `
    -RedirectStandardError (Join-Path $env:TEMP 'gh-relay.log')
  Start-Sleep -Seconds 2
  try {
    $code = Invoke-Push @('-c', "http.proxy=http://127.0.0.1:$port")
  } finally {
    Stop-Process -Id $relay.Id -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 300
  }
  if ($code -eq 0) { break }
}
if ($code -ne 0) { throw "push failed (exit $code) for all relay IPs; log: $env:TEMP\gh-relay.log" }
Write-Host "pushed -> $url ($Branch, via relay)"