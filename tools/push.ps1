# tools/push.ps1 - push the current branch with a DPAPI-encrypted token stored outside the repo.
# Pure ASCII on purpose: Windows PowerShell 5.1 reads BOM-less UTF-8 as ANSI and chokes on CJK text.
#
# If this machine's DNS answers 127.0.0.1 for github.com (seen on some networks), the direct push
# fails; this script then starts tools/gh-relay.js (a CONNECT tunnel that resolves over DoH),
# retries through it, and stops the relay again.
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
  $ErrorActionPreference = 'Continue'
  $out = git @proxyArgs push $pushUrl $ref 2>&1
  $code = $LASTEXITCODE
  $out | ForEach-Object { $_ -replace [regex]::Escape($token), '***' } | Write-Host
  return $code
}

$code = Invoke-Push @()
if ($code -ne 0 -and -not $env:LPC_PROXY) {
  Write-Host 'direct push failed, starting DoH relay ...'
  $port = 7892
  $nodeExe = $env:LPC_NODE
  if (-not $nodeExe) { $cmd = Get-Command node -ErrorAction SilentlyContinue }
  if (-not $nodeExe -and $cmd) { $nodeExe = $cmd.Source }
  if (-not $nodeExe) { $nodeExe = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe' }
  if (-not (Test-Path $nodeExe)) { throw 'node.exe not found; set $env:LPC_NODE' }
  $relayArgs = @((Join-Path $here 'gh-relay.js'), '--port', "$port")
  $dnsIp = (Resolve-DnsName 'github.com' -Server 223.5.5.5 -Type A -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress } | Select-Object -First 1).IPAddress
  if ($dnsIp) { $relayArgs += @('--map', "github.com=$dnsIp") ; Write-Host "relay map: github.com=$dnsIp" }
  $relay = Start-Process -FilePath $nodeExe -PassThru -WindowStyle Hidden `
    -ArgumentList $relayArgs `
    -RedirectStandardError (Join-Path $env:TEMP 'gh-relay.log')
  Start-Sleep -Seconds 2
  try {
    $code = Invoke-Push @('-c', "http.proxy=http://127.0.0.1:$port")
  } finally {
    Stop-Process -Id $relay.Id -Force -ErrorAction SilentlyContinue
  }
  if ($code -ne 0) { throw "push failed (exit $code); relay log: $env:TEMP\gh-relay.log" }
  Write-Host "pushed -> $url ($Branch, via relay)"
  exit 0
}
if ($code -ne 0) { throw "push failed (exit $code)" }
Write-Host "pushed -> $url ($Branch)"