param([ValidateSet('dev','build','start','test','lint','typecheck','test:e2e')] [string]$Task = 'dev')
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$portableNode = Join-Path (Get-Location) '.tools\node-v24.22.3-win-x64'
if (Test-Path (Join-Path $portableNode 'node.exe')) { $env:PATH = "$portableNode;$env:PATH" }
# Keep this script ASCII-only for Windows PowerShell 5.1 without a UTF-8 BOM.
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'Install Node.js 24 LTS from nodejs.org, then reopen the terminal.' }
& npm.cmd run $Task
exit $LASTEXITCODE
