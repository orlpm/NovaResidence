<#
.SYNOPSIS
  Puente de documentos con la carpeta NovaResidence de Google Drive.

.DESCRIPTION
  No sincroniza el repositorio. Solo copia markdown, en un sentido por vez.
  push publica docs, README, ROADMAP y QUICKSTART en NovaResidence/desde-el-repo.
  pull baja el resto de esa carpeta a docs/desde-drive. Un Doc de Google llega como .txt.
  No borra archivos del otro lado: es copy, no sync.

  El remoto rclone se llama gdrive y su raíz es la carpeta NovaResidence
  (root_folder_id 17OHGkhWlBXnG2SPOHUbg6DmCfzoUXYdB). La primera vez:
    winget install Rclone.Rclone
    rclone config create gdrive drive scope drive root_folder_id 17OHGkhWlBXnG2SPOHUbg6DmCfzoUXYdB
  Ese permiso de Google ve toda la cuenta. Este script solo usa la carpeta NovaResidence.
  El token queda en la configuración de rclone del usuario, nunca en el repositorio.

.EXAMPLE
  ./scripts/drive-docs.ps1 push

.EXAMPLE
  ./scripts/drive-docs.ps1 pull
#>
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('push', 'pull')]
    [string]$Direction
)

$ErrorActionPreference = 'Stop'
$remote = 'gdrive:'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

function Find-Rclone {
    $cmd = Get-Command rclone -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $found = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Filter rclone.exe -Recurse -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if ($found) { return $found.FullName }
    throw 'Falta rclone. Instálalo con: winget install Rclone.Rclone'
}

$rclone = Find-Rclone
$remotes = & $rclone listremotes
if ($remotes -notcontains 'gdrive:') {
    throw @"
Falta el remoto gdrive. En una terminal, una sola vez:

  rclone config create gdrive drive scope drive root_folder_id 17OHGkhWlBXnG2SPOHUbg6DmCfzoUXYdB

Abre el navegador para que autorices la cuenta landosnova@gmail.com. El token no se guarda en el repositorio.
"@
}

if ($Direction -eq 'push') {
    $docs = Join-Path $repo 'docs'
    & $rclone copy $docs "${remote}desde-el-repo/docs" --include '*.md' --exclude 'desde-drive/**' --progress
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    foreach ($name in @('README.md', 'ROADMAP.md', 'QUICKSTART.md')) {
        & $rclone copyto (Join-Path $repo $name) "${remote}desde-el-repo/$name" --progress
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    Write-Host 'Publicado en Drive: NovaResidence/desde-el-repo'
    exit 0
}

$dest = Join-Path $repo 'docs\desde-drive'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
& $rclone copy $remote $dest --exclude '/desde-el-repo/**' --drive-export-formats txt --max-size 5M --exclude '*.pdf' --exclude '*.jpg' --exclude '*.jpeg' --exclude '*.png' --exclude '*.mp4' --exclude '*.zip' --progress
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Bajado a $dest"
