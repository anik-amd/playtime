param(
    [string]$Version = "latest",
    [switch]$NoLaunch
)

$ErrorActionPreference = "Stop"
$repo = "anik-amd/playtime"
$asset = "playtime-windows-amd64.zip"
if ($Version -eq "latest") {
    $url = "https://github.com/$repo/releases/latest/download/$asset"
} else {
    $tag = $Version
    if (-not $tag.StartsWith("v")) { $tag = "v$tag" }
    $url = "https://github.com/$repo/releases/download/$tag/$asset"
}

$installDir = Join-Path $env:LOCALAPPDATA "Programs\playtime"
$exePath = Join-Path $installDir "playtime.exe"
$zipPath = Join-Path $env:TEMP "playtime-windows-amd64.zip"

Get-Process playtime -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 400

New-Item -ItemType Directory -Force -Path $installDir | Out-Null
Invoke-WebRequest -Uri $url -OutFile $zipPath -UseBasicParsing
Expand-Archive -LiteralPath $zipPath -DestinationPath $installDir -Force
Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue

$shell = New-Object -ComObject WScript.Shell
$programs = [Environment]::GetFolderPath("Programs")
$shortcutPath = Join-Path $programs "playtime.lnk"
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $exePath
$shortcut.WorkingDirectory = $installDir
$shortcut.IconLocation = "$exePath,0"
$shortcut.Save()

$runKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
if (-not (Test-Path $runKey)) { New-Item -Path $runKey -Force | Out-Null }

Write-Output "Installed to $exePath"

if (-not $NoLaunch) {
    Start-Process -FilePath $exePath -WindowStyle Hidden
    Start-Sleep -Milliseconds 800
    Start-Process "http://127.0.0.1:8080"
}
