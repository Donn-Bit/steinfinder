// Kontaktbogen der ausgewählten Vergleichsbilder zur Sichtkontrolle:
//   node scripts/contact-sheet.mjs <ziel.png> [<id> ...]
// Jede Kachel trägt ihre Nummer; unpassende Bilder danach mit scripts/exclude.mjs aussortieren.
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const [out, ...ids] = process.argv.slice(2);
const index = JSON.parse(await fs.readFile(path.join(ROOT, 'public/data/refs.json'), 'utf8'));
const T = 150, COLS = 12, LABEL = 150;
const rows = index.rocks.filter((r) => !ids.length || ids.includes(r.id));
const composite = [];
let labels = '';
for (const [y, r] of rows.entries()) {
  labels += `<text x="6" y="${y * T + 80}" font-size="17" fill="#fff" font-family="sans-serif">${r.id}</text>`;
  for (const [x, ref] of r.refs.slice(0, COLS).entries()) {
    composite.push({ input: await sharp(path.join(ROOT, 'public/refs', ref.f)).resize(T, T).png().toBuffer(), left: LABEL + x * T, top: y * T });
    labels += `<rect x="${LABEL + x * T}" y="${y * T}" width="26" height="22" fill="#000"/><text x="${LABEL + x * T + 4}" y="${y * T + 17}" font-size="17" fill="#ff0" font-family="sans-serif">${x + 1}</text>`;
  }
}
const W = LABEL + COLS * T, H = rows.length * T;
composite.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${labels}</svg>`), left: 0, top: 0 });
await sharp({ create: { width: W, height: H, channels: 3, background: '#222' } }).composite(composite).png().toFile(out);
console.log(rows.map((r) => r.id).join(', '));
