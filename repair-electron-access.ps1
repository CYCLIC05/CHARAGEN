# Run from an elevated PowerShell window on this computer.
# Gives Windows sandboxed Electron processes read access to the app files.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$paths = @(
  @{ Path = $projectRoot; Inherit = $false },
  @{ Path = (Join-Path $projectRoot 'node_modules'); Inherit = $false },
  @{ Path = (Join-Path $projectRoot 'node_modules\electron'); Inherit = $true },
  @{ Path = (Join-Path $projectRoot 'electron'); Inherit = $true },
  @{ Path = (Join-Path $projectRoot 'dist'); Inherit = $true }
)

foreach ($item in $paths) {
  if (-not (Test-Path -LiteralPath $item.Path -PathType Container)) {
    throw "Missing app directory: $($item.Path)"
  }
  $permission = if ($item.Inherit) { '*S-1-15-2-1:(OI)(CI)(RX)' } else { '*S-1-15-2-1:(RX)' }
  & icacls.exe $item.Path /grant $permission | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw "Windows denied read permission for $($item.Path). Run this script as Administrator."
  }
}

Write-Host 'Electron app access repaired. Launch Creatorize with: npm run desktop'
