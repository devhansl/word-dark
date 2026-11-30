# Erzeugt Test-DOCX-Dateien mit echtem Microsoft Word (COM).
# Aufruf: powershell -ExecutionPolicy Bypass -File scripts\make-fixtures.ps1
$ErrorActionPreference = 'Stop'
$out = Join-Path $PSScriptRoot '..\tests\fixtures'
New-Item -ItemType Directory -Force $out | Out-Null
$out = (Resolve-Path $out).Path

# Testbild erzeugen
Add-Type -AssemblyName System.Drawing
$img = Join-Path $out 'testbild.png'
$bmp = New-Object System.Drawing.Bitmap 400, 240
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::SteelBlue)
$g.FillEllipse([System.Drawing.Brushes]::Orange, 40, 40, 160, 160)
$g.DrawString('Word Dark', (New-Object System.Drawing.Font 'Arial', 28), [System.Drawing.Brushes]::White, 210, 100)
$g.Dispose(); $bmp.Save($img, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0

function Save-Doc($doc, $name) {
  $path = Join-Path $out $name
  $doc.SaveAs2([string]$path, 16)   # wdFormatXMLDocument
  $doc.Close(0)
  Write-Host "ok $name"
}
function Add-Par($sel, $text) { $sel.TypeText($text); $sel.TypeParagraph() }

try {
  # 1) Textformatierung
  $d = $word.Documents.Add(); $s = $word.Selection
  $s.Font.Name = 'Calibri'; $s.Font.Size = 11
  $s.Font.Bold = 1; $s.TypeText('Fett '); $s.Font.Bold = 0
  $s.Font.Italic = 1; $s.TypeText('Kursiv '); $s.Font.Italic = 0
  $s.Font.Underline = 1; $s.TypeText('Unterstrichen '); $s.Font.Underline = 0
  $s.Font.StrikeThrough = 1; $s.TypeText('Durchgestrichen'); $s.Font.StrikeThrough = 0
  $s.TypeParagraph()
  $s.Font.Name = 'Times New Roman'; $s.Font.Size = 16; $s.Font.Color = 255; Add-Par $s 'Times New Roman 16 pt rot'
  $s.Font.Name = 'Arial'; $s.Font.Size = 9; $s.Font.Color = 0xC07000; Add-Par $s 'Arial 9 pt blau'
  $s.Font.Name = 'Calibri'; $s.Font.Size = 11; $s.Font.Color = -16777216
  $s.Range.HighlightColorIndex = 7; $s.TypeText('Gelb markiert'); $s.Range.HighlightColorIndex = 0; $s.TypeParagraph()
  $s.Font.Superscript = 1; $s.TypeText('hoch'); $s.Font.Superscript = 0; $s.TypeText(' normal '); $s.Font.Subscript = 1; $s.TypeText('tief'); $s.Font.Subscript = 0; $s.TypeParagraph()
  foreach ($a in @(@(0,'Linksbündig'),@(1,'Zentriert'),@(2,'Rechtsbündig'),@(3,'Blocksatz: Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.'))) {
    $s.ParagraphFormat.Alignment = $a[0]; Add-Par $s $a[1]
  }
  $s.ParagraphFormat.Alignment = 0
  $s.ParagraphFormat.LeftIndent = 36; $s.ParagraphFormat.FirstLineIndent = 18; Add-Par $s 'Einzug links 1,27 cm, erste Zeile 0,63 cm. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore.'
  $s.ParagraphFormat.LeftIndent = 0; $s.ParagraphFormat.FirstLineIndent = 0
  $s.ParagraphFormat.LineSpacingRule = 2; $s.ParagraphFormat.SpaceBefore = 12; $s.ParagraphFormat.SpaceAfter = 24
  Add-Par $s 'Doppelter Zeilenabstand, 12 pt davor, 24 pt danach. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt.'
  $s.ParagraphFormat.LineSpacingRule = 0; $s.ParagraphFormat.SpaceBefore = 0; $s.ParagraphFormat.SpaceAfter = 8
  Add-Par $s 'Umlaute: ÄÖÜ äöü ß – „Anführungszeichen“ € §'
  Save-Doc $d '01-textformat.docx'

  # 2) Listen
  $d = $word.Documents.Add(); $s = $word.Selection
  Add-Par $s 'Aufzählung:'
  $s.Range.ListFormat.ApplyBulletDefault()
  Add-Par $s 'Erster Punkt'; Add-Par $s 'Zweiter Punkt'
  $s.Range.ListFormat.ListIndent(); Add-Par $s 'Unterpunkt'; $s.Range.ListFormat.ListOutdent()
  Add-Par $s 'Dritter Punkt'
  $s.Range.ListFormat.RemoveNumbers(); Add-Par $s 'Nummerierung:'
  $s.Range.ListFormat.ApplyNumberDefault()
  Add-Par $s 'Eins'; Add-Par $s 'Zwei'
  $s.Range.ListFormat.ListIndent(); Add-Par $s 'Zwei a'; Add-Par $s 'Zwei b'; $s.Range.ListFormat.ListOutdent()
  Add-Par $s 'Drei'
  $s.Range.ListFormat.RemoveNumbers(); Add-Par $s 'Ende.'
  Save-Doc $d '02-listen.docx'

  # 3) Tabellen
  $d = $word.Documents.Add(); $s = $word.Selection
  Add-Par $s 'Tabelle mit verbundenen Zellen und Schattierung:'
  $t = $d.Tables.Add($s.Range, 4, 3)
  $t.Borders.Enable = 1
  try { $t.Style = 'Gitternetztabelle 4 - Akzent 1' } catch { try { $t.Style = 'Grid Table 4 - Accent 1' } catch {} }
  for ($r = 1; $r -le 4; $r++) { for ($c = 1; $c -le 3; $c++) { $t.Cell($r, $c).Range.Text = "Z$r S$c" } }
  $t.Cell(1,1).Range.Text = 'Kopf'
  $t.Cell(2,1).Merge($t.Cell(3,1))
  $t.Cell(4,2).Shading.BackgroundPatternColor = 0x99FFFF
  $t.Columns(3).Width = 200
  $d.Content.InsertParagraphAfter(); $d.Content.InsertAfter('Text nach der Tabelle.')
  Save-Doc $d '03-tabellen.docx'

  # 4) Bilder
  $d = $word.Documents.Add(); $s = $word.Selection
  Add-Par $s 'Inline-Bild:'
  $s.InlineShapes.AddPicture($img) | Out-Null; $s.TypeParagraph()
  Add-Par $s ('Text mit umflossenem Bild. ' * 25)
  $sh = $d.Shapes.AddPicture($img, $false, $true, 250, 200, 150, 90)
  $sh.WrapFormat.Type = 0   # wdWrapSquare
  Add-Par $s ('Weiterer Fließtext. ' * 30)
  Save-Doc $d '04-bilder.docx'

  # 5) Struktur: Überschriften, Inhaltsverzeichnis, Kopf/Fußzeile, Seitenzahlen, Umbrüche, Querformat-Abschnitt
  $d = $word.Documents.Add(); $s = $word.Selection
  $d.PageSetup.TopMargin = 72; $d.PageSetup.LeftMargin = 90
  Add-Par $s 'Inhaltsverzeichnis'
  $tocRange = $s.Range
  $s.TypeParagraph()
  $s.InsertBreak(7)   # Seitenumbruch
  foreach ($k in 1..3) {
    $s.Style = $d.Styles.Item(-2); Add-Par $s "Kapitel $k"           # Überschrift 1
    $s.Style = $d.Styles.Item(-1); Add-Par $s ("Absatztext Kapitel $k. " * 20)
    $s.Style = $d.Styles.Item(-3); Add-Par $s "Abschnitt $k.1"         # Überschrift 2
    $s.Style = $d.Styles.Item(-1); Add-Par $s ("Mehr Text. " * 40)
    if ($k -lt 3) { $s.InsertBreak(7) }
  }
  $s.InsertBreak(2)   # Abschnittsumbruch nächste Seite
  $d.Sections(2).PageSetup.Orientation = 1
  Add-Par $s 'Querformat-Abschnitt.'
  $d.TablesOfContents.Add($tocRange, $true, 1, 3) | Out-Null
  $hdr = $d.Sections(1).Headers(1).Range; $hdr.Text = 'Kopfzeile Word Dark'
  $ftr = $d.Sections(1).Footers(1)
  $ftr.PageNumbers.Add(1, $true) | Out-Null
  Save-Doc $d '05-struktur.docx'

  # 6) Komplexe Elemente (Erhaltungstest)
  $d = $word.Documents.Add(); $s = $word.Selection
  Add-Par $s 'Absatz mit Fußnote'
  $d.Footnotes.Add($d.Paragraphs(1).Range.Characters.Last.Previous(), [Type]::Missing, 'Fußnotentext') | Out-Null
  $s.EndKey(6) | Out-Null
  $p = $s.Range; $s.TypeText('Link zu Example'); $p.End = $s.Range.End
  $d.Hyperlinks.Add($p, 'https://example.com') | Out-Null; $s.TypeParagraph()
  $s.TypeText('Kommentierter Text'); $s.TypeParagraph()
  $d.Comments.Add($d.Paragraphs(3).Range, 'Ein Kommentar') | Out-Null
  $s.EndKey(6) | Out-Null
  $s.TypeText('Datum: '); $s.Fields.Add($s.Range, 31, 'DATE \@ "dd.MM.yyyy"') | Out-Null; $s.TypeParagraph()
  $tb = $d.Shapes.AddTextbox(1, 300, 100, 150, 60); $tb.TextFrame.TextRange.Text = 'Textfeld-Inhalt'
  $s.EndKey(6) | Out-Null
  $d.TrackRevisions = $true; $s.TypeText('Nachverfolgte Einfügung.'); $s.TypeParagraph(); $d.TrackRevisions = $false
  $s.Range.Text = ''
  $r = $s.Range; $r.Text = 'a^2+b^2=c^2'; $d.OMaths.Add($r) | Out-Null; $d.OMaths(1).BuildUp()
  $s.EndKey(6) | Out-Null; $s.TypeParagraph(); $s.TypeText('Ende.')
  Save-Doc $d '06-komplex.docx'
}
finally {
  $word.Quit()
  # Autorennamen (Office-Benutzer) aus den Testdokumenten entfernen
  node (Join-Path $PSScriptRoot 'anonymize-docx.mjs') $out
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
