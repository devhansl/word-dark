# Erzeugt die Dokumentvorlagen (DIN A4, deutsch) mit Microsoft Word.
# Aufruf: powershell -ExecutionPolicy Bypass -File scripts\make-templates.ps1
$ErrorActionPreference = 'Stop'
$out = Join-Path $PSScriptRoot '..\public\vorlagen'
New-Item -ItemType Directory -Force $out | Out-Null
$out = (Resolve-Path $out).Path
$CM = 28.3464567   # Punkt pro cm

$word = New-Object -ComObject Word.Application
$word.Visible = $false; $word.DisplayAlerts = 0

function New-A4Doc([double]$top = 2.5, [double]$bottom = 2, [double]$left = 2.5, [double]$right = 2.5) {
  $d = $word.Documents.Add()
  $ps = $d.PageSetup
  $ps.PaperSize = 7          # wdPaperA4
  $ps.Orientation = 0
  $ps.TopMargin = $top * $CM; $ps.BottomMargin = $bottom * $CM; $ps.LeftMargin = $left * $CM; $ps.RightMargin = $right * $CM
  $ps.HeaderDistance = 1.25 * $CM; $ps.FooterDistance = 1.25 * $CM
  $st = $d.Styles.Item(-1)   # Standard
  $st.Font.Name = 'Calibri'; $st.Font.Size = 11
  $st.ParagraphFormat.SpaceAfter = 8; $st.ParagraphFormat.LineSpacingRule = 5; $st.ParagraphFormat.LineSpacing = 12 * 1.08
  $st.LanguageID = 1031      # Deutsch (Deutschland)
  foreach ($h in -2, -3, -4) { $s = $d.Styles.Item($h); $s.Font.Name = 'Calibri Light'; $s.LanguageID = 1031 }
  $d.Content.LanguageID = 1031
  return $d
}
function Save-Doc($d, $name) { $d.SaveAs2([string](Join-Path $out $name), 16); $d.Close(0); Write-Host "ok $name" }
function P($s, $text, $style = $null) { if ($style) { $s.Style = $style }; $s.TypeText($text); $s.TypeParagraph() }

try {
  # Leeres Dokument
  $d = New-A4Doc
  Save-Doc $d 'leer.docx'

  # Geschäftsbrief nach DIN 5008, Form B (Anschriftfeld 50,8 mm von oben, links 25 mm, rechts 20 mm)
  $d = New-A4Doc 2.7 2 2.5 2
  $s = $word.Selection
  $st = $d.Styles.Item(-1); $st.ParagraphFormat.SpaceAfter = 0; $st.ParagraphFormat.LineSpacingRule = 0
  # Falz- und Lochmarken in der Kopfzeile (105 mm, 148,5 mm, 210 mm)
  $hdr = $d.Sections(1).Headers(1)
  foreach ($y in 105, 148.5, 210) {
    $len = if ($y -eq 148.5) { 0.7 } else { 0.5 }
    $ln = $hdr.Shapes.AddLine(0.5 * $CM, $y / 10 * $CM, (0.5 + $len) * $CM, $y / 10 * $CM)
    $ln.RelativeHorizontalPosition = 1; $ln.RelativeVerticalPosition = 1   # relativ zur Seite
    $ln.Line.Weight = 0.5; $ln.Line.ForeColor.RGB = 0x808080
  }
  # Briefkopf
  $s.Font.Size = 16; $s.Font.Bold = 1; P $s 'Firma / Vorname Nachname'
  $s.Font.Size = 9; $s.Font.Bold = 0; P $s 'Straße Nr. · PLZ Ort · Telefon · E-Mail'
  $s.Font.Size = 11
  # bis zum Anschriftfeld auffüllen (Kopfbereich 45 mm)
  $s.ParagraphFormat.SpaceBefore = 0
  P $s ''
  # Rücksendeangabe (klein) + Anschrift
  $s.Font.Size = 8; P $s 'Absender · Straße Nr. · PLZ Ort'
  $s.Font.Size = 11
  # Anschrift links, Informationsblock rechts daneben (Tabstopp 12,5 cm vom Seitenrand = 10 cm im Satzspiegel)
  $s.ParagraphFormat.TabStops.Add(10 * $CM) | Out-Null
  $lines = @(
    @('Firma', 'Ihr Zeichen:'), @('Frau/Herrn Vorname Nachname', 'Ihre Nachricht vom:'), @('Straße Nr.', 'Unser Zeichen:'),
    @('', 'Telefon:'), @('PLZ Ort', ('Datum: ' + (Get-Date -Format 'dd.MM.yyyy')))
  )
  foreach ($l in $lines) { $s.TypeText($l[0] + "`t" + $l[1]); $s.TypeParagraph() }
  $s.ParagraphFormat.TabStops.ClearAll()
  P $s ''; P $s ''; P $s ''
  $s.Font.Bold = 1; P $s 'Betreff'; $s.Font.Bold = 0
  P $s ''
  P $s 'Sehr geehrte Damen und Herren,'
  P $s ''
  P $s 'hier steht der Text Ihres Briefes.'
  P $s ''
  P $s 'Mit freundlichen Grüßen'
  P $s ''; P $s ''; P $s ''
  $s.TypeText('Vorname Nachname')
  # Rücksendeangabe so verschieben, dass die Anschrift ab 62,7 mm im Fensterbereich steht
  foreach ($p in $d.Paragraphs) { if ($p.Range.Text -like 'Absender*') { $abs = $p; break } }
  $y = $abs.Range.Information(6) / $CM * 10
  $abs.SpaceBefore = [Math]::Max(0, $abs.SpaceBefore + ((62.7 - 3.6) - $y) / 10 * $CM)
  Save-Doc $d 'brief-din5008.docx'

  # Bericht
  $d = New-A4Doc
  $s = $word.Selection
  P $s 'Titel des Berichts' $d.Styles.Item(-63)          # Titel
  P $s 'Untertitel · Datum · Autor' $d.Styles.Item(-75)  # Untertitel
  P $s 'Einleitung' $d.Styles.Item(-2)
  P $s 'Kurze Beschreibung von Anlass, Ziel und Aufbau des Berichts.' $d.Styles.Item(-1)
  P $s 'Ergebnisse' $d.Styles.Item(-2)
  P $s 'Teilergebnis' $d.Styles.Item(-3)
  P $s 'Beschreibung der Ergebnisse.' $d.Styles.Item(-1)
  P $s 'Fazit' $d.Styles.Item(-2)
  $s.Style = $d.Styles.Item(-1); $s.TypeText('Zusammenfassung und nächste Schritte.')
  $d.Sections(1).Footers(1).PageNumbers.Add(1, $true) | Out-Null
  Save-Doc $d 'bericht.docx'

  # Protokoll
  $d = New-A4Doc
  $s = $word.Selection
  P $s 'Protokoll' $d.Styles.Item(-63)
  $s.Style = $d.Styles.Item(-1)
  $t = $d.Tables.Add($s.Range, 5, 2)
  $t.Borders.Enable = 1
  $rows = @('Anlass', 'Datum / Uhrzeit', 'Ort', 'Teilnehmende', 'Protokoll')
  for ($i = 1; $i -le 5; $i++) { $t.Cell($i, 1).Range.Text = $rows[$i - 1]; $t.Cell($i, 1).Range.Font.Bold = 1; $t.Cell($i, 1).Shading.BackgroundPatternColor = 0xF2F2F2 }
  $t.Columns(1).Width = 4 * $CM; $t.Columns(2).Width = 12 * $CM
  $s.EndKey(6) | Out-Null
  $s.TypeParagraph()
  P $s 'Tagesordnung' $d.Styles.Item(-2)
  $s.Style = $d.Styles.Item(-1)
  $s.Range.ListFormat.ApplyNumberDefault()
  P $s 'Begrüßung'; P $s 'Thema'; P $s 'Verschiedenes'
  $s.Range.ListFormat.RemoveNumbers()
  P $s 'Beschlüsse und Aufgaben' $d.Styles.Item(-2)
  $s.Style = $d.Styles.Item(-1)
  $t = $d.Tables.Add($s.Range, 2, 3)
  $t.Borders.Enable = 1
  $h = @('Aufgabe', 'Verantwortlich', 'Termin')
  for ($i = 1; $i -le 3; $i++) { $t.Cell(1, $i).Range.Text = $h[$i - 1]; $t.Cell(1, $i).Range.Font.Bold = 1; $t.Cell(1, $i).Shading.BackgroundPatternColor = 0xF2F2F2 }
  Save-Doc $d 'protokoll.docx'
}
finally {
  $word.Quit()
  node (Join-Path $PSScriptRoot 'anonymize-docx.mjs') $out
}
