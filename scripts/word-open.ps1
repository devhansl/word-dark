# Öffnet DOCX-Dateien in Word und meldet Fehler sowie Strukturzahlen.
param([Parameter(ValueFromRemainingArguments)][string[]]$Files)
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$word.Visible = $false; $word.DisplayAlerts = 0
try {
  foreach ($f in $Files) {
    try {
      $d = $word.Documents.Open([string](Resolve-Path $f), $false, $true, $false)
      Write-Host "OK  $f | Absaetze $($d.Paragraphs.Count), Tabellen $($d.Tables.Count), Seiten $($d.ComputeStatistics(2))"
      $d.Close(0)
    } catch { Write-Host "FEHLER $f : $($_.Exception.Message)" }
  }
} finally { $word.Quit() }
