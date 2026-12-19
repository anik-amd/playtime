param(
    [switch]$RemoveData
)

$ErrorActionPreference = "SilentlyContinue"
$installDir = Join-Path $env:LOCALAPPDATA "Programs\playtime"
$programs = [Environment]::GetFolderPath("Programs")
$shortcutPath = Join-Path $programs "playtime.lnk"
$runKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"

Get-Process playtime -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 400

if (Test-Path $runKey) {
    Remove-ItemProperty -Path $runKey -Name "playtime" -ErrorAction SilentlyContinue
}
if (Test-Path $shortcutPath) {
    Remove-Item -LiteralPath $shortcutPath -Force
}
if (Test-Path $installDir) {
    Remove-Item -LiteralPath $installDir -Recurse -Force
}

if ($RemoveData) {
    $localCfg = Join-Path $env:LOCALAPPDATA "playtime"
    if (Test-Path $localCfg) { Remove-Item -LiteralPath $localCfg -Recurse -Force }
    $docs = [Environment]::GetFolderPath("MyDocuments")
    $dataDir = Join-Path $docs "playtime"
    if (Test-Path $dataDir) { Remove-Item -LiteralPath $dataDir -Recurse -Force }
    Write-Output "Removed local config and playtime data"
}

Write-Output "Uninstalled playtime"
