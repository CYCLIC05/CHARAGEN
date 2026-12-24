# Builds the installed Orbital Desk app: a folder under %LOCALAPPDATA%\Programs\Orbital Desk with
# Orbital Desk.exe, plus Desktop and Start-menu shortcuts. Run it again after changing the code.
# Usage (PowerShell, from this folder):  .\package-app.ps1
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dest = Join-Path $env:LOCALAPPDATA 'Programs\Orbital Desk'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$stage = Join-Path $env:LOCALAPPDATA "Programs\Orbital Desk.next-$stamp"
$backup = Join-Path $env:LOCALAPPDATA "Programs\Orbital Desk.previous-$stamp"
$running = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq (Join-Path $dest 'Orbital Desk.exe') }
if ($running) { throw 'Close Orbital Desk before updating it. The installer will not terminate the app.' }

Push-Location $root
# Build warnings (such as chunk size) go to stderr; only a non-zero exit code is a real failure.
try { cmd /c "npx --no-install vite build >nul 2>&1"; if ($LASTEXITCODE -ne 0) { throw 'The web build failed. Run npx vite build to see why.' } } finally { Pop-Location }

New-Item -ItemType Directory -Force $stage | Out-Null

robocopy (Join-Path $root 'node_modules\electron\dist') $stage /E /NFL /NDL /NJH /NJS /NP | Out-Null
Rename-Item (Join-Path $stage 'electron.exe') 'Orbital Desk.exe'
Remove-Item (Join-Path $stage 'resources\default_app.asar') -Force -ErrorAction SilentlyContinue

$app = Join-Path $stage 'resources\app'
foreach ($folder in 'dist', 'styles', 'tools', 'documentary', 'vendor') { robocopy (Join-Path $root $folder) (Join-Path $app $folder) /E /NFL /NDL /NJH /NJS /NP | Out-Null }
robocopy (Join-Path $root 'electron') (Join-Path $app 'electron') /E /XF *.test.cjs flat-e2e.cjs flat-render-test.cjs build-video.cjs /NFL /NDL /NJH /NJS /NP | Out-Null
robocopy (Join-Path $root 'docs\visual-direction') (Join-Path $app 'docs\visual-direction') /E /NFL /NDL /NJH /NJS /NP | Out-Null
# The bespoke-code checker (electron/bespoke-check.cjs) runs three.js in the main process.
robocopy (Join-Path $root 'node_modules\three') (Join-Path $app 'node_modules\three') /E /NFL /NDL /NJH /NJS /NP | Out-Null
# The documentary renderer serves GSAP to its film page.
robocopy (Join-Path $root 'node_modules\gsap') (Join-Path $app 'node_modules\gsap') /E /NFL /NDL /NJH /NJS /NP | Out-Null
Get-ChildItem $app -Recurse -File | ForEach-Object { $_.Attributes = 'Normal' }

# Keep the package name unchanged: Electron stores projects under %APPDATA%\<name>, so a new name would hide them.
$pkg = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
[IO.File]::WriteAllText((Join-Path $app 'package.json'), ([ordered]@{ name = $pkg.name; version = $pkg.version; main = 'electron/main.cjs' } | ConvertTo-Json))

if (Test-Path $dest) {
  Move-Item $dest $backup
}
try {
  Move-Item $stage $dest
} catch {
  if ((Test-Path $backup) -and !(Test-Path $dest)) { Move-Item $backup $dest }
  throw
}

$shell = New-Object -ComObject WScript.Shell
# The real Desktop folder (OneDrive moves it to OneDrive\Desktop), not the old %USERPROFILE%\Desktop.
$desktop = [Environment]::GetFolderPath('Desktop')
$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
foreach ($link in @((Join-Path $desktop 'Orbital Desk.lnk'), (Join-Path $startMenu 'Orbital Desk.lnk'))) {
  $shortcut = $shell.CreateShortcut($link)
  $shortcut.TargetPath = Join-Path $dest 'Orbital Desk.exe'
  $shortcut.WorkingDirectory = $dest
  $shortcut.Description = 'Orbital Desk video studio'
  $icoPath = Join-Path $app 'dist\icon.ico'
  $shortcut.IconLocation = $(if (Test-Path $icoPath) { "$icoPath,0" } else { (Join-Path $dest 'Orbital Desk.exe') + ',0' })
  $shortcut.Save()
}
Write-Host "Orbital Desk updated at $dest. Previous installation retained at $backup."
