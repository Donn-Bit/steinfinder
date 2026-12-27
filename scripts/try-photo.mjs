// Zeigt, wie der Bildvergleich einzelne Fotos einordnet: node scripts/try-photo.mjs <bild> [<bild> ...]
import fs from 'node:fs/promises';
import path from 'node:path';
import { env, AutoProcessor, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';

const ROOT = path.resolve(import.meta.dirname, '..');
env.cacheDir = path.join(ROOT, '.cache/hf');
const index = JSON.parse(await fs.readFile(path.join(ROOT, 'public/data/refs.json'), 'utf8'));
const bin = new Int8Array((await fs.readFile(path.join(ROOT, 'public/data/refs.bin'))).buffer);
const processor = await AutoProcessor.from_pretrained(index.model);
const model = await CLIPVisionModelWithProjection.from_pretrained(index.model, { dtype: 'fp32' });
const nImg = index.rocks.reduce((a, r) => a + r.refs.length, 0);
const dot = (q, off) => { let s = 0; for (let i = 0; i < q.length; i++) s += q[i] * bin[off + i]; return s; };
const z = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) || 1; return xs.map((x) => (x - m) / sd); };

for (const file of process.argv.slice(2)) {
  const { image_embeds } = await model(await processor(await RawImage.read(file)));
  const q = Float32Array.from(image_embeds.data);
  let off = 0;
  const sImg = [], sTxt = [];
  index.rocks.forEach((r, i) => {
    const s = r.refs.map((_, j) => dot(q, (off + j) * index.dim)).sort((a, b) => b - a).slice(0, index.topK);
    off += r.refs.length;
    sImg.push(s.length ? s.reduce((a, b) => a + b, 0) / s.length : NaN);
    sTxt.push(dot(q, (nImg + i) * index.dim));
  });
  const fill = sImg.filter((x) => !Number.isNaN(x)).reduce((a, b, _, arr) => a + b / arr.length, 0);
  const a = z(sImg.map((x) => (Number.isNaN(x) ? fill : x))), b = z(sTxt);
  const total = a.map((x, i) => index.wImg * x + index.wTxt * b[i]);
  const zt = z(total);
  const top = zt.map((v, i) => [v, index.rocks[i].id]).sort((x, y) => y[0] - x[0]).slice(0, 4);
  console.log(path.basename(path.dirname(file)).padEnd(14), top.map(([v, id]) => `${id} ${v.toFixed(1)}`).join(' | '));
}
