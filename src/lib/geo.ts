// Geologie am Standort: Kachel-Mathematik, Auswertung der Einheiten und
// daraus die Vorab-Wahrscheinlichkeit ("Prior") je Gestein.

export interface Unit {
  mapId: number;
  name: string;
  lith: string;
  descrip: string;
  age: string;
  cls: string;
  typ: string;
  color: string;
  source: string;
  /** Mio. Jahre vor heute: jüngere und ältere Altersgrenze der Einheit, 0 = unbekannt. */
  ageTop: number;
  ageBottom: number;
}

export interface Rock {
  id: string;
  name: string;
  alt: string[];
  art: 'gestein' | 'mineral';
  klasse: 'sediment' | 'magmatit' | 'metamorphit' | 'mineral';
  en: string;
  /** 3 = in den Alpen allgegenwärtig, 2 = verbreitet, 1 = selten oder nur örtlich */
  haeufig: 1 | 2 | 3;
  keys: Record<string, number>;
  locker?: number;
  haerte: [number, number];
  hcl?: Record<string, number>;
  gefuege?: Record<string, number>;
  korn?: Record<string, number>;
  farbe?: Record<string, number>;
  strich?: Record<string, number>;
  spalt?: Record<string, number>;
  magnet?: Record<string, number>;
  merkmale: string;
  erkennen: string[];
  vw: { id: string; tipp: string }[];
  wo: string;
}

export const TILE_ZOOM = 10;

export function lonLatToTile(lon: number, lat: number, z: number) {
  const n = 2 ** z;
  const fx = ((lon + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const fy = ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n;
  const x = Math.floor(fx);
  const y = Math.floor(fy);
  return { x, y, u: fx - x, v: fy - y };
}

export function tileBounds(x: number, y: number, z: number): [number, number, number, number] {
  const n = 2 ** z;
  const lon = (i: number) => (i / n) * 360 - 180;
  const lat = (j: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * j) / n))) * 180) / Math.PI;
  return [lon(x), lat(y + 1), lon(x + 1), lat(y)];
}

export type BBox = [number, number, number, number]; // west, süd, ost, nord

export function tilesForBBox(b: BBox, zMin: number, zMax: number) {
  const out: { z: number; x: number; y: number }[] = [];
  for (let z = zMin; z <= zMax; z++) {
    const a = lonLatToTile(b[0], b[3], z);
    const c = lonLatToTile(b[2], b[1], z);
    for (let x = a.x; x <= c.x; x++) for (let y = a.y; y <= c.y; y++) out.push({ z, x, y });
  }
  return out;
}

/** Punkt in Polygon nach der Gerade-Ungerade-Regel über alle Ringe. */
export function pointInRings(px: number, py: number, rings: { x: number; y: number }[][]) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
  }
  return inside;
}

/** Versetzt einen Punkt um Meter nach Osten/Norden. */
export function offset(lon: number, lat: number, east: number, north: number): [number, number] {
  const dLat = north / 111320;
  const dLon = east / (111320 * Math.cos((lat * Math.PI) / 180));
  return [lon + dLon, lat + dLat];
}

interface Part { text: string; f: number }

/** Zerlegt die Gesteinsangabe einer Einheit in gewichtete Bestandteile. */
export function unitParts(u: Unit): Part[] {
  const parts: Part[] = [];
  const lith = (u.lith || '').toLowerCase();
  const major = /major:?\s*\{([^}]*)\}/.exec(lith);
  const minor = /minor:?\s*\{([^}]*)\}/.exec(lith);
  if (major || minor) {
    if (major) parts.push({ text: major[1], f: 1 });
    if (minor) parts.push({ text: minor[1], f: 0.5 });
  } else {
    for (const seg of lith.split(';')) {
      const m = /\[\s*[\d.]+%\.\.([\d.]+)%\s*\]/.exec(seg);
      const f = m ? (parseFloat(m[1]) <= 50 ? 0.6 : 1) : 1;
      // Die eckige Klammer bleibt stehen, damit Schlüssel wie "schist [" greifen.
      const text = seg.replace(/[\d.]+%\.\.[\d.]+%\s*\]/, '').trim();
      if (text) parts.push({ text, f });
    }
  }
  const extra = `${u.name}; ${u.descrip}`.toLowerCase().trim();
  if (extra.length > 2) parts.push({ text: extra, f: 0.8 });
  // Die Gesteinsklasse ist nur ein grober Hinweis und zählt halb so viel wie eine konkrete Angabe.
  parts.push({ text: `${u.cls}/${u.typ}`.toLowerCase(), f: 0.5 });
  return parts;
}

const LOOSE = /\b(moraine|alluvi\w*|gravel|sand|scree|diamicton|landslide|silt|clay|mud|peat|soil|loess|brash|blocks|granular|ooze)\b/;
const SOLID = /stone|dolomite|carbonate|schist|gneiss|conglomerate|marl|rock|phyllite|shale|quartzite|breccia|granit|basalt/;
const LOCAL = /scree|landslide/;
const FAR = /moraine|alluvi|diamicton/;
const NODATA = /\b(ice|snow|water)\b/;

export type UnitKind = 'fels' | 'locker' | 'schutt' | 'leer';

/** Fels, weit transportiertes Lockermaterial, lokaler Schutt oder keine Aussage (Eis, Wasser). */
export function unitKind(u: Unit): UnitKind {
  const lith = (u.lith || '').toLowerCase();
  if (NODATA.test(lith) && !SOLID.test(lith)) return 'leer';
  const loose = u.typ === 'regolith' || (LOOSE.test(lith) && !SOLID.test(lith));
  if (!loose) return 'fels';
  return LOCAL.test(lith) && !FAR.test(lith) ? 'schutt' : 'locker';
}

const CLASS: Record<string, string> = { sediment: 'sedimentary', magmatit: 'igneous', metamorphit: 'metamorphic' };
export const PRIOR_FLOOR = 0.05;

/** Wie gut passt ein Gestein zu einer Festgesteins-Einheit (0..1)? */
export function matchUnit(rock: Rock, u: Unit): number {
  let best = 0;
  for (const p of unitParts(u)) {
    for (const k in rock.keys) {
      if (p.text.includes(k)) best = Math.max(best, rock.keys[k] * p.f);
    }
  }
  if (best === 0 && CLASS[rock.klasse] === u.cls) best = 0.3;
  return best;
}

export interface Sample { unit: Unit; w: number }

export interface GeoContext {
  samples: Sample[];
  center: Unit | null;
  centerKind: UnitKind | null;
  covered: boolean;
}

/**
 * Vorab-Wahrscheinlichkeit je Gestein aus den Einheiten am Standort und in der Umgebung.
 * Die Karte ist grob (1:1 Mio.), deshalb zählt die Umgebung mit und nichts wird ganz ausgeschlossen.
 */
export function priors(rocks: Rock[], ctx: GeoContext): number[] {
  const solid = ctx.samples.filter((s) => unitKind(s.unit) === 'fels');
  const wSolid = solid.reduce((a, s) => a + s.w, 0);
  // Anteil, mit dem "kann von überall stammen" einfließt.
  let flat = 0;
  if (ctx.centerKind === 'locker') flat = 0.55;
  else if (ctx.centerKind === 'schutt') flat = 0.2;
  else if (ctx.centerKind === 'leer') flat = 0.3;
  if (wSolid === 0) flat = 1;
  return rocks.map((r) => {
    let bed = 0;
    if (wSolid > 0) {
      for (const s of solid) bed += matchUnit(r, s.unit) * s.w;
      bed /= wSolid;
    }
    const loose = r.locker ?? 0.5;
    return Math.max(PRIOR_FLOOR, (1 - flat) * bed + flat * loose);
  });
}

/** Messpunkte: Standort, dazu zwei Ringe für die Unschärfe von Karte und GPS. */
export function samplePoints(lon: number, lat: number): { lon: number; lat: number; w: number }[] {
  const pts = [{ lon, lat, w: 1 }];
  for (const [radius, total] of [[600, 0.6], [2000, 0.4]] as const) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI;
      const [lo, la] = offset(lon, lat, Math.cos(a) * radius, Math.sin(a) * radius);
      pts.push({ lon: lo, lat: la, w: total / 8 });
    }
  }
  return pts;
}

const LITH_DE: [RegExp, string][] = [
  [/biogenic carbonate rocks and evaporite/, 'Karbonatgesteine und Evaporite'],
  [/moraine/, 'Moräne'], [/alluvial fan/, 'Schwemmfächer'], [/alluvium/, 'Flussablagerungen'],
  [/scree/, 'Hangschutt'], [/landslide/, 'Bergsturzmasse'], [/diamicton/, 'Geschiebelehm (Moräne)'],
  [/ice, snow/, 'Eis und Schnee'], [/^water$/, 'Wasser'], [/peat/, 'Torf'],
  [/gravel and sand/, 'Kies und Sand'], [/siliciclastic/, 'Sand-, Ton- und Geröllgesteine'],
  [/impure carbonate|impure limestone/, 'Mergelige Kalke'],
  [/limestone/, 'Kalkstein'], [/dolomite|dolostone/, 'Dolomit'], [/marl/, 'Mergel'],
  [/sandstone/, 'Sandstein'], [/conglomerate/, 'Konglomerat'], [/shale|mudstone|claystone/, 'Tonstein'],
  [/mica schist/, 'Glimmerschiefer'], [/orthogneiss|paragneiss|gneiss/, 'Gneis'], [/phyllit/, 'Phyllit'],
  [/schist/, 'Schiefer'], [/marble/, 'Marmor'], [/quartzite/, 'Quarzit'], [/amphibolite/, 'Amphibolit'],
  [/serpentinite/, 'Serpentinit'], [/eclogite/, 'Eklogit'], [/greenschist/, 'Grünschiefer'],
  [/granodiorite|tonalite/, 'Tonalit/Granodiorit'], [/granit/, 'Granit'], [/diorite/, 'Diorit'], [/gabbro/, 'Gabbro'],
  [/basalt/, 'Basalt'], [/rhyolit|dacite/, 'Rhyolith'], [/andesite/, 'Andesit'], [/trachyt/, 'Trachyt'],
  [/peridotite|ultramafic/, 'Peridotit'], [/migmatite/, 'Migmatit'], [/tuff|volcaniclastic/, 'Vulkanische Tuffe'],
  [/metamorphic/, 'Metamorphe Gesteine'], [/sedimentary/, 'Sedimentgesteine'], [/evaporite/, 'Evaporite'],
  [/gravel/, 'Kies'], [/\bsand\b/, 'Sand'], [/clay|mud|silt/, 'Ton und Schluff'],
];

/** Kurze deutsche Bezeichnung einer Einheit; fällt auf die Originalangabe zurück. */
export function unitLabel(u: Unit): string {
  const main = unitParts(u)[0]?.text || u.lith.toLowerCase();
  const whole = (u.lith || u.name).toLowerCase();
  for (const [re, de] of LITH_DE) if (re.test(main)) return de;
  for (const [re, de] of LITH_DE) if (re.test(whole)) return de;
  return u.lith || u.name || 'Unbekannte Einheit';
}

const AGE_DE: Record<string, string> = {
  Holocene: 'Holozän', Pleistocene: 'Pleistozän', Quaternary: 'Quartär', Pliocene: 'Pliozän', Miocene: 'Miozän',
  Oligocene: 'Oligozän', Eocene: 'Eozän', Paleocene: 'Paläozän', Neogene: 'Neogen', Paleogene: 'Paläogen',
  Tertiary: 'Tertiär', Cenozoic: 'Känozoikum', Cretaceous: 'Kreide', Jurassic: 'Jura', Triassic: 'Trias', Mesozoic: 'Mesozoikum',
  Permian: 'Perm', Carboniferous: 'Karbon', Devonian: 'Devon', Silurian: 'Silur', Ordovician: 'Ordovizium',
  Cambrian: 'Kambrium', Paleozoic: 'Paläozoikum', Precambrian: 'Präkambrium', Proterozoic: 'Proterozoikum',
  Phanerozoic: 'Phanerozoikum', Early: 'Unter-', Lower: 'Unter-', Middle: 'Mittel-', Late: 'Ober-', Upper: 'Ober-',
};

export function ageLabel(age: string): string {
  if (!age) return '';
  return age
    .split(/\s+/)
    .map((w) => AGE_DE[w] ?? w)
    .join(' ')
    .replace(/- /g, '-')
    .replace(/-([A-ZÄÖÜ])/g, (_, c) => c.toLowerCase())
    .replace(/^(Unter|Mittel|Ober)([a-zäöü])/, (_, a, c) => a + c);
}
