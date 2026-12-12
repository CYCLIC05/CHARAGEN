# Builds the installed Creatorize app: a folder under %LOCALAPPDATA%\Programs\Creatorize with
# Creatorize.exe, plus Desktop and Start-menu shortcuts. Run it again after changing the code.
# Usage (PowerShell, from this folder):  .\package-app.ps1
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dest = Join-Path $env:LOCALAPPDATA 'Programs\Creatorize'

Push-Location $root
# Build warnings (such as chunk size) go to stderr; only a non-zero exit code is a real failure.
try { cmd /c "npx --no-install vite build >nul 2>&1"; if ($LASTEXITCODE -ne 0) { throw 'The web build failed. Run npx vite build to see why.' } } finally { Pop-Location }

Get-Process Creatorize -ErrorAction SilentlyContinue | Stop-Process -Force
# Wait until every Creatorize process has exited, or Windows keeps the files locked.
for ($i = 0; $i -lt 30 -and (Get-Process Creatorize -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
Start-Sleep -Seconds 1
if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
New-Item -ItemType Directory -Force $dest | Out-Null

robocopy (Join-Path $root 'node_modules\electron\dist') $dest /E /NFL /NDL /NJH /NJS /NP | Out-Null
Rename-Item (Join-Path $dest 'electron.exe') 'Creatorize.exe'
Remove-Item (Join-Path $dest 'resources\default_app.asar') -Force -ErrorAction SilentlyContinue

$app = Join-Path $dest 'resources\app'
foreach ($folder in 'dist', 'styles', 'tools', 'documentary') { robocopy (Join-Path $root $folder) (Join-Path $app $folder) /E /NFL /NDL /NJH /NJS /NP | Out-Null }
robocopy (Join-Path $root 'electron') (Join-Path $app 'electron') /E /XF *.test.cjs flat-e2e.cjs flat-render-test.cjs build-video.cjs /NFL /NDL /NJH /NJS /NP | Out-Null
# The bespoke-code checker (electron/bespoke-check.cjs) runs three.js in the main process.
robocopy (Join-Path $root 'node_modules\three') (Join-Path $app 'node_modules\three') /E /NFL /NDL /NJH /NJS /NP | Out-Null
# The documentary renderer serves GSAP to its film page.
robocopy (Join-Path $root 'node_modules\gsap') (Join-Path $app 'node_modules\gsap') /E /NFL /NDL /NJH /NJS /NP | Out-Null
Get-ChildItem $app -Recurse -File | ForEach-Object { $_.Attributes = 'Normal' }

# Keep the package name unchanged: Electron stores projects under %APPDATA%\<name>, so a new name would hide them.
$pkg = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
[IO.File]::WriteAllText((Join-Path $app 'package.json'), ([ordered]@{ name = $pkg.name; version = $pkg.version; main = 'electron/main.cjs' } | ConvertTo-Json))

$shell = New-Object -ComObject WScript.Shell
# The real Desktop folder (OneDrive moves it to OneDrive\Desktop), not the old %USERPROFILE%\Desktop.
$desktop = [Environment]::GetFolderPath('Desktop')
$oldLink = Join-Path $env:USERPROFILE 'Desktop\Creatorize.lnk'
if ((Join-Path $desktop 'Creatorize.lnk') -ne $oldLink -and (Test-Path $oldLink)) { Remove-Item $oldLink -Force }
foreach ($link in @((Join-Path $desktop 'Creatorize.lnk'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Creatorize.lnk'))) {
  $shortcut = $shell.CreateShortcut($link)
  $shortcut.TargetPath = Join-Path $dest 'Creatorize.exe'
  $shortcut.WorkingDirectory = $dest
  $shortcut.Description = 'Creatorize video studio'
  $shortcut.IconLocation = (Join-Path $dest 'Creatorize.exe') + ',0'
  $shortcut.Save()
}
Write-Host "Creatorize installed to $dest. Open it from the Desktop shortcut."
