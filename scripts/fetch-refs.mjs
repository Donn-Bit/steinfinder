// Holt Kandidaten für Referenzbilder von Wikimedia Commons nach .cache/refs/<id>/.
// Es werden nur frei lizenzierte Bilder übernommen; Urheber und Lizenz landen in meta.json.
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, '.cache/refs');
const UA = 'rock-reference-builder/0.1 (offline field guide prototype; node fetch)';
const API = 'https://commons.wikimedia.org/w/api.php';
const PER_ROCK = 60;
const PER_STEM = 2;

// Suchbegriffe je Gestein. "S:" = Serie James St. John (Gesteine), "L:" = Rob Lavinsky (Minerale).
const TERMS = {
  kalkstein: ['S:limestone', 'S:micrite', 'S:fossiliferous limestone'],
  dolomit: ['S:dolostone', 'S:dolomite'],
  mergel: ['S:marl', 'S:marlstone', 'G:Mergelstein', 'G:marlstone', 'G:Mergel', 'G:Marlstone', 'G:Marl'],
  rotkalk: ['G:ammonitico rosso', 'G:Adneter Kalk', 'G:Rosso Ammonitico', 'G:Hallstätter Kalk'],
  sandstein: ['S:sandstone', 'S:quartz sandstone'],
  grauwacke: ['S:graywacke', 'S:greywacke', 'G:Grauwacke', 'G:greywacke', 'G:Greywacke', 'G:Graywacke'],
  konglomerat: ['S:conglomerate', 'G:Nagelfluh'],
  brekzie: ['S:breccia', 'G:Breccia', 'G:Brekzie'],
  tonstein: ['S:shale', 'S:mudstone', 'S:claystone', 'G:Shale', 'G:Tonstein', 'G:Mudstone'],
  radiolarit: ['S:chert', 'G:radiolarite', 'G:Radiolarit', 'G:Radiolarite', 'G:Hornstein', 'G:Chert'],
  gips: ['S:rock gypsum', 'S:gyprock', 'S:anhydrite', 'S:alabaster', 'G:Gypsum rock', 'G:Gipsstein', 'G:Alabaster'],
  rauwacke: ['G:Rauhwacke', 'G:Rauwacke', 'G:cornieule', 'G:Zellendolomit', 'G:Cellular dolomite'],
  kalktuff: ['S:tufa', 'S:travertine', 'G:Kalktuff'],
  granit: ['S:granite'],
  tonalit: ['S:tonalite', 'S:granodiorite', 'G:Tonalite', 'G:Granodiorite', 'G:Tonalit'],
  diorit: ['S:diorite', 'G:Diorite', 'G:Diorit'],
  gabbro: ['S:gabbro', 'G:Gabbro'],
  basalt: ['S:basalt', 'S:pillow basalt', 'S:diabase'],
  rhyolith: ['S:rhyolite', 'S:porphyritic rhyolite', 'G:Quarzporphyr', 'G:Rhyolite', 'G:Rhyolith', 'G:Porphyry'],
  tuff: ['S:tuff', 'S:lapilli tuff', 'G:Tuff', 'G:Lapilli tuff', 'G:Tuffstein'],
  pegmatit: ['S:pegmatite', 'S:pegmatitic granite'],
  peridotit: ['S:peridotite', 'S:dunite', 'S:lherzolite', 'G:Peridotite', 'G:Dunite'],
  gneis: ['S:gneiss', 'S:augen gneiss'],
  glimmerschiefer: ['S:mica schist', 'S:garnet schist', 'S:garnet mica schist', 'S:muscovite schist', 'S:schist'],
  phyllit: ['S:phyllite', 'G:Phyllite', 'G:Phyllit'],
  tonschiefer: ['S:slate', 'G:Slate', 'G:Tonschiefer', 'G:Dachschiefer'],
  kalkglimmerschiefer: ['G:calc-schist', 'G:calcschist', 'G:Kalkglimmerschiefer', 'G:Bündnerschiefer', 'G:Kalkschiefer', 'G:schistes lustrés', 'G:Calc-schist', 'G:Calcschist', 'G:Glimmerkalk'],
  marmor: ['S:marble', 'G:Marble rock', 'G:Marmor (Gestein)'],
  quarzit: ['S:quartzite'],
  amphibolit: ['S:amphibolite', 'G:Amphibolite', 'G:Amphibolit'],
  gruenschiefer: ['S:greenschist', 'S:chlorite schist', 'S:greenstone', 'G:Grünschiefer', 'G:Prasinit'],
  serpentinit: ['S:serpentinite'],
  speckstein: ['S:soapstone', 'S:talc schist', 'G:Speckstein', 'G:soapstone'],
  eklogit: ['S:eclogite', 'G:Eklogit'],
  migmatit: ['S:migmatite', 'G:Migmatit'],
  bergkristall: ['S:quartz crystal', 'S:smoky quartz', 'L:Quartz', 'S:milky quartz'],
  calcit: ['S:calcite', 'L:Calcite'],
  feldspat: ['S:orthoclase', 'S:microcline', 'L:Adularia', 'L:Albite', 'L:Orthoclase'],
  glimmer: ['S:muscovite', 'S:biotite', 'L:Muscovite', 'L:Biotite'],
  chlorit: ['L:Clinochlore', 'L:Chlorite', 'S:chlorite'],
  granat: ['S:almandine', 'S:garnet', 'L:Almandine'],
  pyrit: ['S:pyrite', 'L:Pyrite'],
  magnetit: ['S:magnetite', 'L:Magnetite'],
  haematit: ['S:hematite', 'L:Hematite'],
  epidot: ['S:epidote', 'L:Epidote'],
  aktinolith: ['S:actinolite', 'S:hornblende', 'L:Actinolite', 'L:Hornblende'],
  turmalin: ['S:schorl', 'L:Schorl', 'S:tourmaline'],
  disthen: ['S:kyanite', 'L:Kyanite'],
  fluorit: ['S:fluorite', 'L:Fluorite'],
};

const OK_LICENSE = /^(cc0|public domain|pd|cc by(-sa)? [1-4]\.\d)/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Die API drosselt anonyme Clients stark. Deshalb: höchstens ein Aufruf alle 2,5 s,
// und bei 429 so lange warten, wie der Server verlangt.
let lastCall = 0;
async function getJson(params) {
  const url = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let attempt = 0; attempt < 10; attempt++) {
    await sleep(Math.max(0, lastCall + 2500 - Date.now()));
    lastCall = Date.now();
    const r = await fetch(url, { headers: { 'User-Agent': UA } }).catch(() => null);
    if (r?.ok) {
      const d = await r.json().catch(() => null);
      if (d && !d.error) return d;
    }
    const wait = Number(r?.headers.get('retry-after')) || 10 * (attempt + 1);
    await sleep((wait + 2) * 1000);
  }
  console.warn('  API antwortet nicht:', params.aiprefix || 'Bilddetails');
  return {};
}

// Die Volltextsuche von Commons ist oft überlastet. Deshalb werden Dateien über ihren
// Titelanfang aufgelistet: Die Serien heißen "Granite (Fundort) 3 (Flickr-Nr).jpg" bzw. "Epidote-12345.jpg".
function prefixOf(term) {
  const t = term.slice(2);
  const cap = t[0].toUpperCase() + t.slice(1);
  if (term[0] === 'S') return cap + ' (';
  if (term[0] === 'L') return cap + '-';
  return cap;
}

const strip = (html) => String(html || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const stemOf = (name) => name.replace(/\.\w+$/, '').replace(/[_ ]*\(\d{6,}\)$/, '').replace(/[_ -]*\d+$/, '').toLowerCase();

/** Dateinamen zu einem Suchbegriff, gleichmäßig über die verschiedenen Fundstücke verteilt. */
async function listNames(term) {
  const d = await getJson({ action: 'query', list: 'allimages', aiprefix: prefixOf(term), ailimit: '500', aiprop: 'mime|size' });
  const byStem = new Map();
  for (const im of d.query?.allimages || []) {
    if (!/jpeg|png/.test(im.mime) || im.width < 400) continue;
    const stem = stemOf(im.name);
    if (!byStem.has(stem)) byStem.set(stem, []);
    if (byStem.get(stem).length < PER_STEM) byStem.get(stem).push(im.name);
  }
  // Erst von jedem Fundstück ein Bild, dann die zweiten.
  const stems = [...byStem.values()];
  return [...stems.map((s) => s[0]), ...stems.filter((s) => s[1]).map((s) => s[1])];
}

async function details(names, term) {
  const out = [];
  for (let i = 0; i < names.length; i += 40) {
    const d = await getJson({
      action: 'query', titles: names.slice(i, i + 40).map((n) => 'File:' + n).join('|'),
      prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: '500',
    });
    for (const p of d.query?.pages || []) {
      const ii = p.imageinfo?.[0];
      if (!ii?.thumburl) continue;
      const m = ii.extmetadata || {};
      const license = strip(m.LicenseShortName?.value);
      if (!OK_LICENSE.test(license)) continue;
      out.push({
        pageid: p.pageid, title: p.title.replace(/^File:/, ''), thumb: ii.thumburl, page: ii.descriptionurl,
        license, licenseUrl: m.LicenseUrl?.value || '', artist: strip(m.Artist?.value).slice(0, 80), term,
      });
    }
  }
  // Reihenfolge der Auswahl wiederherstellen (die API sortiert um).
  const order = new Map(names.map((n, i) => [n.replace(/_/g, ' '), i]));
  return out.sort((a, b) => (order.get(a.title) ?? 1e9) - (order.get(b.title) ?? 1e9));
}

async function download(url, file) {
  // Auch die Vorschaubilder sind gedrosselt: bei 429 warten, wie der Server verlangt.
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } }).catch(() => null);
    if (r?.ok) { await fs.writeFile(file, Buffer.from(await r.arrayBuffer())); return true; }
    if (r?.status === 404) return false;
    await sleep(((Number(r?.headers.get('retry-after')) || 5) + 1) * 1000);
  }
  return false;
}

const only = process.argv.slice(2);
for (const [id, terms] of Object.entries(TERMS)) {
  if (only.length && !only.includes(id)) continue;
  const dir = path.join(OUT, id);
  await fs.mkdir(dir, { recursive: true });
  const metaFile = path.join(dir, 'meta.json');
  const seen = new Set();
  const picked = [];
  // Reihum aus den Suchbegriffen ziehen, damit Varianten gemischt werden.
  const lists = [];
  for (const t of terms) { lists.push(await listNames(t)); }
  const wanted = [];
  for (let i = 0; wanted.length < PER_ROCK * 1.5 && lists.some((l) => l.length > i); i++) {
    lists.forEach((l, k) => {
      if (l[i] && !seen.has(l[i]) && wanted.length < PER_ROCK * 1.5) { seen.add(l[i]); wanted.push({ name: l[i], term: terms[k] }); }
    });
  }
  const info = await details(wanted.map((w) => w.name), '');
  const termOf = new Map(wanted.map((w) => [w.name.replace(/_/g, ' '), w.term]));
  for (const c of info) { c.term = termOf.get(c.title) || ''; if (picked.length < PER_ROCK) picked.push(c); }
  const ok = [];
  for (const c of picked) {
    const file = path.join(dir, c.pageid + '.jpg');
    const exists = await fs.stat(file).then(() => true, () => false);
    if (exists || (await download(c.thumb, file))) ok.push(c);
    if (!exists) await sleep(120);
  }
  // Ein schlechterer zweiter Lauf soll ein gutes Ergebnis nicht überschreiben.
  const before = await fs.readFile(metaFile, 'utf8').then(JSON.parse, () => []);
  if (ok.length < before.length) { console.log(id.padEnd(22), 'behalte', before.length); continue; }
  await fs.writeFile(metaFile, JSON.stringify(ok, null, 1));
  console.log(id.padEnd(22), ok.length, 'Bilder');
}
