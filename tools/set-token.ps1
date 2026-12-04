# tools/set-token.ps1 - store a GitHub token encrypted with Windows DPAPI (current user only).
# 用法：powershell -File tools\set-token.ps1     然后在提示里粘贴 token（输入不回显）
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'layoutcopilot'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$enc = Join-Path $dir 'gh.enc'

$secure = Read-Host -AsSecureString '粘贴 GitHub token'
$secure | ConvertFrom-SecureString | Set-Content -Path $enc -Encoding ASCII
Write-Host "已加密保存到 $enc（仅当前 Windows 用户可解密）"
Write-Host "撤销：删除该文件，并在 GitHub 上吊销 token。"