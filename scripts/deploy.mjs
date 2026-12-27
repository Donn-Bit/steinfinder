// Veröffentlicht dist/ auf GitHub Pages: als einzelner Commit auf dem Zweig gh-pages.
// Der Zweig wird jedes Mal ersetzt, damit das 45-MB-Modell nicht mit jeder Version die Historie aufbläht.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const run = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

if (!fs.existsSync(path.join(DIST, 'models/Xenova/mobileclip_s0/onnx/vision_model.onnx'))) {
  throw new Error('Im Build fehlt das Bildmodell. Erst `npm run assets` und `npm run build` ausführen.');
}
const remote = run(ROOT, 'remote', 'get-url', 'origin');
const rev = run(ROOT, 'rev-parse', '--short', 'HEAD');
fs.rmSync(path.join(DIST, '.git'), { recursive: true, force: true });
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
run(DIST, 'init', '-q', '-b', 'gh-pages');
run(DIST, 'add', '-A');
run(DIST, 'commit', '-q', '-m', `Build von ${rev}`);
run(DIST, 'push', '-q', '--force', remote, 'gh-pages');
fs.rmSync(path.join(DIST, '.git'), { recursive: true, force: true });
console.log('Veröffentlicht:', rev);
