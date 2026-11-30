# Veröffentlicht die App auf GitHub Pages (Branch gh-pages).
# Aufruf: powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1
# Voraussetzung: Remote "origin" ist gesetzt, gh ist angemeldet.
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build fehlgeschlagen.' }

$remote = git remote get-url origin
$name = git config user.name
$mail = git config user.email
$tmp = Join-Path $env:TEMP 'word-dark-pages'
if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
Copy-Item -Recurse dist $tmp
New-Item (Join-Path $tmp '.nojekyll') -ItemType File | Out-Null   # GitHub soll Dateien unverändert ausliefern

Push-Location $tmp
try {
  git init -q -b gh-pages
  git config user.name $name
  git config user.email $mail
  git add -A
  git commit -q -m "Veröffentlichung $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
  git push -f -q $remote gh-pages
} finally { Pop-Location; Remove-Item -Recurse -Force $tmp }
Write-Host 'Veröffentlicht. GitHub braucht 1–2 Minuten, bis die neue Version online ist.'
