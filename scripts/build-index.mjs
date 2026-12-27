// Baut aus den Kandidaten in .cache/refs den Bildindex der App:
//   public/refs/<id>/<n>.webp   verkleinerte Vergleichsbilder
//   public/data/refs.json       Bildnachweise und Parameter
//   public/data/refs.bin        Bild- und Textvektoren (int8)
// Dabei wird aussortiert (keine Gebäude, Landschaften, Karten), entdoppelt und per
// Leave-one-out gemessen, wie gut der Bildvergleich die Referenzbilder selbst zuordnet.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { env, AutoTokenizer, AutoProcessor, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, '.cache/refs');
const MODEL = 'Xenova/mobileclip_s0';
const PER_ROCK = 12;
const SCALE = 381; // int8-Skalierung der normierten Vektoren (Werte über 1/3 werden gekappt)
env.cacheDir = path.join(ROOT, '.cache/hf');

const rocks = JSON.parse(await fs.readFile(path.join(ROOT, 'src/data/rocks.json'), 'utf8'));
const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const textModel = await CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: 'fp32' });
const processor = await AutoProcessor.from_pretrained(MODEL);
const visionModel = await CLIPVisionModelWithProjection.from_pretrained(MODEL, { dtype: 'fp32' });

const norm = (v) => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; return Float32Array.from(v, (x) => x / n); };
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const mean = (vs) => { const m = new Float32Array(vs[0].length); for (const v of vs) for (let i = 0; i < m.length; i++) m[i] += v[i]; return norm(m); };

async function embedTexts(texts) {
  const { text_embeds } = await textModel(tokenizer(texts, { padding: 'max_length', truncation: true }));
  const dim = text_embeds.dims[1];
  return texts.map((_, i) => norm(text_embeds.data.subarray(i * dim, (i + 1) * dim)));
}
async function embedImage(file) {
  const { image_embeds } = await visionModel(await processor(await RawImage.read(file)));
  return norm(image_embeds.data);
}

const POS = await embedTexts(['a close-up photo of a rock specimen', 'a hand sample of a rock', 'a mineral specimen', 'a macro photo of a rock surface']);
const NEG = await embedTexts(['a building', 'a wide landscape with sky', 'a map or a diagram', 'a microscope thin section image', 'a person', 'a statue or sculpture', 'a document with text', 'a cave interior', 'a river or waterfall', 'a road or a town', 'jewelry', 'a tool or machine', 'a cliff or coastline', 'a mountain landscape', 'a quarry', 'trees, grass and vegetation', 'a polished decorative stone slab']);
const KLASSE = { sediment: 'sedimentary rock', magmatit: 'igneous rock', metamorphit: 'metamorphic rock', mineral: 'mineral' };

const stemOf = (name) => name.replace(/\.\w+$/, '').replace(/[_ ]*\(\d{6,}\)$/, '').replace(/[_ -]*\d+$/, '').toLowerCase();

// Von Hand aussortierte Bilder (Seiten-IDs von Commons), siehe scripts/exclude.mjs.
const exclude = await fs.readFile(path.join(ROOT, 'scripts/refs-exclude.json'), 'utf8').then(JSON.parse, () => ({}));

const data = []; // je Gestein: { rock, txt, refs: [{meta, vec, stem}] }
for (const rock of rocks) {
  const dir = path.join(SRC, rock.id);
  const meta = await fs.readFile(path.join(dir, 'meta.json'), 'utf8').then(JSON.parse, () => []);
  const prompts = rock.art === 'mineral'
    ? [`a photo of ${rock.en}`, `a mineral specimen of ${rock.en}`, `${rock.en}, a mineral`]
    : [`a photo of ${rock.en}`, `a hand specimen of ${rock.en}`, `${rock.en}, a ${KLASSE[rock.klasse]}`, `a close-up photo of ${rock.en} rock`];
  const txt = mean(await embedTexts(prompts));
  const cands = [];
  for (const m of meta) {
    if (exclude[rock.id]?.includes(m.pageid)) continue;
    const file = path.join(dir, m.pageid + '.jpg');
    try {
      const vec = await embedImage(file);
      const margin = Math.max(...POS.map((p) => dot(vec, p))) - Math.max(...NEG.map((n) => dot(vec, n)));
      cands.push({ meta: m, file, vec, margin, own: dot(vec, txt), stem: stemOf(m.title) });
    } catch (e) {
      console.warn('  unlesbar:', m.title);
    }
  }
  // Erst die eindeutig als Gesteinsprobe erkennbaren, dann nach Nähe zur Beschreibung.
  cands.sort((a, b) => (b.margin + b.own) - (a.margin + a.own));
  const picked = [];
  for (const c of cands) {
    if (picked.length >= PER_ROCK) break;
    if (c.margin < 0 && picked.length >= 5) continue;
    if (picked.some((p) => dot(p.vec, c.vec) > 0.96)) continue;
    picked.push(c);
  }
  data.push({ rock, txt, refs: picked });
  console.log(rock.id.padEnd(22), `${picked.length}/${cands.length}`);
}

// ---- Leave-one-out: Wie oft landet das richtige Gestein vorn? ----
const zs = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) || 1; return xs.map((x) => (x - m) / sd); };
function scores(q, skipStem, topK, wTxt) {
  const sImg = data.map((d) => {
    const s = d.refs.filter((r) => r.stem !== skipStem).map((r) => dot(q, r.vec)).sort((a, b) => b - a).slice(0, topK);
    return s.length ? s.reduce((a, b) => a + b, 0) / s.length : NaN;
  });
  const valid = sImg.filter((x) => !Number.isNaN(x));
  const fill = valid.reduce((a, b) => a + b, 0) / valid.length;
  const a = zs(sImg.map((x) => (Number.isNaN(x) ? fill : x)));
  const b = zs(data.map((d) => dot(q, d.txt)));
  return a.map((x, i) => x + wTxt * b[i]);
}
function evaluate(topK, wTxt, onlyArt) {
  let n = 0, top1 = 0, top3 = 0;
  const perRock = {};
  const rows = [];
  data.forEach((d, ti) => {
    for (const r of d.refs) {
      const s = scores(r.vec, r.stem, topK, wTxt);
      const pool = s.map((v, i) => [v, i]).filter(([, i]) => !onlyArt || data[i].rock.art === d.rock.art).sort((x, y) => y[0] - x[0]);
      const rk = pool.findIndex(([, i]) => i === ti);
      n++; if (rk === 0) top1++; if (rk < 3) top3++;
      (perRock[d.rock.id] ??= [0, 0, 0])[0]++; if (rk === 0) perRock[d.rock.id][1]++; if (rk < 3) perRock[d.rock.id][2]++;
      rows.push({ s, ti });
    }
  });
  return { n, top1: top1 / n, top3: top3 / n, perRock, rows };
}

let best = null;
const lines = ['Leave-one-out über die Referenzbilder (Bilder desselben Fundstücks ausgeschlossen)', ''];
for (const topK of [1, 2, 3]) for (const wTxt of [0, 0.25, 0.5, 1]) {
  const e = evaluate(topK, wTxt, false);
  lines.push(`topK=${topK} wTxt=${wTxt}: Top-1 ${(e.top1 * 100).toFixed(1)} %, Top-3 ${(e.top3 * 100).toFixed(1)} %  (n=${e.n})`);
  if (!best || e.top3 + e.top1 > best.e.top3 + best.e.top1) best = { topK, wTxt, e };
}
// beta: maximiert die mittlere Log-Wahrscheinlichkeit des richtigen Gesteins.
let beta = 1, bestLL = -Infinity;
for (let b = 0.25; b <= 4; b += 0.25) {
  let ll = 0;
  for (const { s, ti } of best.e.rows) {
    const z = zs(s); const mx = Math.max(...z.map((v) => b * v));
    ll += b * z[ti] - mx - Math.log(z.reduce((a, v) => a + Math.exp(b * v - mx), 0));
  }
  if (ll > bestLL) { bestLL = ll; beta = b; }
}
const split = evaluate(best.topK, best.wTxt, true);
lines.push('', `Gewählt: topK=${best.topK}, wTxt=${best.wTxt}, beta(Referenzbilder)=${beta}`);
lines.push(`Wenn "Gestein" oder "Mineral" vorgegeben ist: Top-1 ${(split.top1 * 100).toFixed(1)} %, Top-3 ${(split.top3 * 100).toFixed(1)} %`, '', 'Je Gestein (Top-1 / Top-3 von n):');
for (const [id, [n, a, b]] of Object.entries(best.e.perRock)) lines.push(`  ${id.padEnd(22)} ${a}/${n}  ${b}/${n}`);
console.log('\n' + lines.join('\n'));
await fs.writeFile(path.join(ROOT, '.cache/eval.txt'), lines.join('\n') + '\n');

// ---- Ausgabe ----
const refsDir = path.join(ROOT, 'public/refs');
await fs.rm(refsDir, { recursive: true, force: true });
const index = {
  model: MODEL, dim: data[0].txt.length,
  // Feldfotos sind schwieriger als Sammlungsfotos: Das Foto zählt deshalb nur mit 60 % der hier gemessenen Schärfe.
  wImg: 1, wTxt: best.wTxt, topK: best.topK, beta: Math.round(beta * 0.6 * 100) / 100,
  rocks: [],
};
const vecs = [];
for (const d of data) {
  await fs.mkdir(path.join(refsDir, d.rock.id), { recursive: true });
  const refs = [];
  for (const r of d.refs) {
    const f = `${d.rock.id}/${r.meta.pageid}.webp`;
    await sharp(r.file).resize(320, 320, { fit: 'cover' }).webp({ quality: 72 }).toFile(path.join(refsDir, f));
    refs.push({ f, t: r.meta.title.replace(/\.\w+$/, '').slice(0, 90), a: r.meta.artist, l: r.meta.license, u: r.meta.page });
    vecs.push(r.vec);
  }
  index.rocks.push({ id: d.rock.id, refs });
}
for (const d of data) vecs.push(d.txt);
const bin = new Int8Array(vecs.length * index.dim);
vecs.forEach((v, i) => { for (let k = 0; k < v.length; k++) bin[i * index.dim + k] = Math.max(-127, Math.min(127, Math.round(v[k] * SCALE))); });
await fs.mkdir(path.join(ROOT, 'public/data'), { recursive: true });
await fs.writeFile(path.join(ROOT, 'public/data/refs.bin'), bin);
await fs.writeFile(path.join(ROOT, 'public/data/refs.json'), JSON.stringify(index));
console.log(`\n${vecs.length - data.length} Vergleichsbilder, ${(bin.byteLength / 1e6).toFixed(2)} MB Vektoren`);
