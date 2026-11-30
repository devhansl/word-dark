// Entfernt persönliche Angaben (Autor, Kommentar-/Änderungsautor) aus DOCX-Dateien.
// Aufruf: node scripts/anonymize-docx.mjs <ordner|datei> ...
import JSZip from 'jszip';
import fs from 'node:fs';
import path from 'node:path';

const NAME = 'Word Dark Test';
const files = process.argv.slice(2).flatMap((p) => fs.statSync(p).isDirectory()
  ? fs.readdirSync(p).filter((f) => f.endsWith('.docx')).map((f) => path.join(p, f)) : [p]);

for (const file of files) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  let changed = 0;
  for (const name of Object.keys(zip.files).filter((n) => n.endsWith('.xml'))) {
    const xml = await zip.file(name).async('string');
    const out = xml
      .replace(/<dc:creator>[^<]*<\/dc:creator>/g, `<dc:creator>${NAME}</dc:creator>`)
      .replace(/<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/g, `<cp:lastModifiedBy>${NAME}</cp:lastModifiedBy>`)
      .replace(/<Company>[^<]*<\/Company>/g, '<Company></Company>')
      .replace(/(\sw:author=")[^"]*"/g, `$1${NAME}"`)
      .replace(/(\sw:initials=")[^"]*"/g, '$1WDT"')
      .replace(/(\sw15:userId=")[^"]*"/g, `$1${NAME}"`)
      .replace(/(\sw15:providerId=")[^"]*"/g, '$1None"');
    if (out !== xml) { zip.file(name, out); changed++; }
  }
  // people.xml enthält Personen der Kommentare
  if (zip.file('word/people.xml')) {
    const p = await zip.file('word/people.xml').async('string');
    zip.file('word/people.xml', p.replace(/(<w15:person w15:author=")[^"]*"/g, `$1${NAME}"`));
  }
  if (changed) fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  console.log(`${path.basename(file)}: ${changed} Teile anonymisiert`);
}
