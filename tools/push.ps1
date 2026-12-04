# tools/push.ps1 - push current branch using the DPAPI-encrypted token kept outside the repo.
# The token is never written to disk in clear text and never lands in git history.
param(
  [string]$Remote = 'origin',
  [string]$Branch = ''
)
$ErrorActionPreference = 'Stop'
$enc = Join-Path $env:LOCALAPPDATA 'layoutcopilot\gh.enc'
if (-not (Test-Path $enc)) { throw "找不到加密令牌：$enc（用 tools\set-token.ps1 写入）" }
$secure = [System.IO.File]::ReadAllText($enc) | ConvertTo-SecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $token = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }

$url = (git remote get-url $Remote).Trim()
if ($Branch -eq '') { $Branch = (git rev-parse --abbrev-ref HEAD).Trim() }
$pushUrl = $url -replace '^https://', "https://x-access-token:$token@"
git push $pushUrl "HEAD:refs/heads/$Branch" 2>&1 | ForEach-Object { $_ -replace [regex]::Escape($token), '***' }
if ($LASTEXITCODE -ne 0) { throw "push 失败（exit $LASTEXITCODE）" }
Write-Host "pushed -> $url ($Branch)"