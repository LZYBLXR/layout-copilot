# tools/push.ps1 - push the current branch with a DPAPI-encrypted token stored outside the repo.
# Pure ASCII on purpose: Windows PowerShell 5.1 reads BOM-less UTF-8 as ANSI and chokes on CJK text.
param(
  [string]$Remote = 'origin',
  [string]$Branch = ''
)
$ErrorActionPreference = 'Stop'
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
git push $pushUrl ("HEAD:refs/heads/" + $Branch) 2>&1 | ForEach-Object { $_ -replace [regex]::Escape($token), '***' }
if ($LASTEXITCODE -ne 0) { throw "push failed (exit $LASTEXITCODE)" }
Write-Host "pushed -> $url ($Branch)"