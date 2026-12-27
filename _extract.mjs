import fs from 'fs';
import path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const dir = 'D:/INDIA VISA/AL AMIN SHAWON';
const files = fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.pdf'));

for (const file of files) {
  const filePath = path.join(dir, file);
  const data = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = pdfjsLib.getDocument({ data, useSystemFonts: true, disableWorker: true });
  const pdf = await loadingTask.promise;
  console.log(`\n===== FILE: ${file} (pages=${pdf.numPages}) =====`);
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const strings = content.items.map(it => ('str' in it ? it.str : '')).filter(Boolean);
    console.log(`--- page ${p} ---`);
    console.log(strings.join(' | '));
    page.cleanup();
  }
  await pdf.cleanup();
  await loadingTask.destroy();
}
