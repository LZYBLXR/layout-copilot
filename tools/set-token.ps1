# tools/set-token.ps1 - store a GitHub token encrypted with Windows DPAPI (current Windows user only).
# Usage: powershell -NoProfile -File tools\set-token.ps1   (paste the token when prompted; input is hidden)
# Revoke: delete the file, then delete the token on GitHub (Settings > Developer settings).
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'layoutcopilot'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$enc = Join-Path $dir 'gh.enc'
$secure = Read-Host -AsSecureString 'GitHub token'
$secure | ConvertFrom-SecureString | Set-Content -Path $enc -Encoding ASCII
Write-Host "saved (encrypted) to $enc"