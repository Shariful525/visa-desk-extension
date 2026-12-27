// Checks dist-store for secrets, then zips it for the Chrome Web Store.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'dist-store';
const manifest = JSON.parse(readFileSync(join(OUT, 'manifest.json'), 'utf8'));
const secrets = existsSync('.env')
  ? readFileSync('.env', 'utf8')
      .split(/\r?\n/)
      .map((line) => line.replace(/^[^=]*=/, '').trim().replace(/^["']|["']$/g, ''))
      .filter((value) => value.length >= 12)
  : [];
const banned = [...secrets, 'generativelanguage.googleapis.com', 'localhost:5173'];

for (const entry of readdirSync(OUT, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = join(entry.parentPath, entry.name);
  const text = readFileSync(file, 'latin1');
  if (banned.some((value) => text.includes(value))) {
    // The value itself is never printed
    console.error(`STOP: ${file} contains a private key, an AI address or a dev address.`);
    process.exit(1);
  }
}

const zip = `visadesk-${manifest.version}.zip`;
rmSync(zip, { force: true });
const tar = process.platform === 'win32' ? 'C:\\Windows\\System32\\tar.exe' : 'tar';
execFileSync(tar, ['-a', '-c', '-f', zip, '-C', OUT, ...readdirSync(OUT).filter((n) => !n.startsWith('.'))]);
console.log(`Ready to upload: ${zip}`);
