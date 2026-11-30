# Öffnet DOCX-Dateien in Microsoft Word und vergleicht Strukturzahlen mit dem Original.
# Aufruf: powershell -File scripts\word-check.ps1 <Ordner mit Ausgaben> <Ordner mit Originalen>
param([string]$OutDir = 'spike\out', [string]$FixDir = 'tests\fixtures')
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$word.Visible = $false; $word.DisplayAlerts = 0
function Get-Stats($path) {
  $d = $word.Documents.Open([string]$path, $false, $true, $false)
  $s = [ordered]@{
    Abs = $d.Paragraphs.Count; Tab = $d.Tables.Count; Bild = $d.InlineShapes.Count; Form = $d.Shapes.Count
    Fussn = $d.Footnotes.Count; Komm = $d.Comments.Count; Rev = $d.Revisions.Count; Feld = $d.Fields.Count
    Link = $d.Hyperlinks.Count; Abschn = $d.Sections.Count; Formel = $d.OMaths.Count; Seiten = $d.ComputeStatistics(2)
  }
  $d.Close(0)
  return $s
}
try {
  $orig = @{}
  Get-ChildItem (Resolve-Path $FixDir) -Filter *.docx | ForEach-Object { $orig[$_.Name] = Get-Stats $_.FullName }
  Get-ChildItem (Resolve-Path $OutDir) -Filter *.docx | Sort-Object Name | ForEach-Object {
    $fix = ($_.Name -split '-', 3)[2]
    try {
      $s = Get-Stats $_.FullName; $o = $orig[$fix]
      $diff = @($o.Keys | Where-Object { $o[$_] -ne $s[$_] } | ForEach-Object { "$_ $($o[$_])->$($s[$_])" })
      $msg = if ($diff.Count) { $diff -join ', ' } else { 'identisch' }
      Write-Host "$($_.Name): OK | $msg"
    } catch { Write-Host "$($_.Name): FEHLER BEIM OEFFNEN $($_.Exception.Message)" }
  }
} finally { $word.Quit() }
