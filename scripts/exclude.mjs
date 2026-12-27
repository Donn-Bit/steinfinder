// Sortiert Vergleichsbilder von Hand aus: node scripts/exclude.mjs <id> <nr> [<nr> ...]
// Die Nummern stammen vom Kontaktbogen und beziehen sich auf den aktuellen Index.
// Danach `npm run refs:index` ausführen; freie Plätze füllt der nächstbeste Kandidat.
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const file = path.join(ROOT, 'scripts/refs-exclude.json');
const index = JSON.parse(await fs.readFile(path.join(ROOT, 'public/data/refs.json'), 'utf8'));
const exclude = await fs.readFile(file, 'utf8').then(JSON.parse, () => ({}));
// Mehrere Gesteine in einem Aufruf: id nr nr id nr ...
let id = null;
for (const arg of process.argv.slice(2)) {
  if (!/^\d+$/.test(arg)) { id = arg; continue; }
  const ref = index.rocks.find((r) => r.id === id)?.refs[Number(arg) - 1];
  if (!ref) { console.warn('nicht gefunden:', id, arg); continue; }
  const pageid = Number(/\/(\d+)\.webp$/.exec(ref.f)[1]);
  (exclude[id] ??= []).includes(pageid) || exclude[id].push(pageid);
}
await fs.writeFile(file, JSON.stringify(exclude, null, 1) + '\n');
console.log(Object.entries(exclude).map(([k, v]) => `${k}: ${v.length}`).join(', '));
