// Geologische Vektorkacheln von Macrostrat: offline speichern, lesen und am Standort auswerten.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { createStore, get, set, del, keys, setMany, delMany, values } from 'idb-keyval';
import {
  TILE_ZOOM, lonLatToTile, tilesForBBox, pointInRings, samplePoints, unitKind,
  type BBox, type Unit, type GeoContext, type Sample,
} from './geo.ts';

const TILE_URL = (z: number, x: number, y: number) => `https://tiles.macrostrat.org/carto/${z}/${x}/${y}.mvt`;
export const PACK_ZMIN = 5;
export const PACK_ZMAX = TILE_ZOOM;
export const ATTRIBUTION =
  'Geologie: <a href="https://macrostrat.org" target="_blank" rel="noopener">Macrostrat</a> (CC BY 4.0), EGDI, swisstopo, BGR';

const tileStore = createStore('sf-tiles', 'tiles');
const regionStore = createStore('sf-regions', 'regions');

export interface Region {
  id: string;
  name: string;
  bbox: BBox;
  tiles: number;
  bytes: number;
  ts: number;
}

const key = (z: number, x: number, y: number) => `${z}/${x}/${y}`;

async function fetchTile(z: number, x: number, y: number, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  try {
    const r = await fetch(TILE_URL(z, x, y), { signal });
    if (!r.ok) return null;
    return await r.arrayBuffer();
  } catch {
    return null;
  }
}

/** Erst der Offline-Speicher, dann das Netz. `null`, wenn beides nichts liefert. */
export async function getTile(z: number, x: number, y: number, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  const local = await get<ArrayBuffer>(key(z, x, y), tileStore).catch(() => undefined);
  if (local) return local;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  return fetchTile(z, x, y, signal);
}

export const listRegions = () => values<Region>(regionStore).then((r) => r.sort((a, b) => b.ts - a.ts));

export function regionTileCount(bbox: BBox) {
  return tilesForBBox(bbox, PACK_ZMIN, PACK_ZMAX).length;
}

export async function downloadRegion(
  name: string, bbox: BBox, onProgress: (done: number, total: number) => void, signal?: AbortSignal,
): Promise<Region> {
  const todo = tilesForBBox(bbox, PACK_ZMIN, PACK_ZMAX);
  const total = todo.length;
  let done = 0, bytes = 0, failed = 0;
  const batch: [string, ArrayBuffer][] = [];
  async function worker() {
    for (;;) {
      const t = todo.pop();
      if (!t) return;
      if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
      let buf = await fetchTile(t.z, t.x, t.y, signal);
      if (!buf) buf = await fetchTile(t.z, t.x, t.y, signal); // ein zweiter Versuch
      if (buf) { batch.push([key(t.z, t.x, t.y), buf]); bytes += buf.byteLength; } else failed++;
      onProgress(++done, total);
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (failed > total * 0.2) throw new Error(`${failed} von ${total} Kacheln konnten nicht geladen werden.`);
  await setMany(batch, tileStore);
  const region: Region = { id: crypto.randomUUID(), name, bbox, tiles: batch.length, bytes, ts: Date.now() };
  await set(region.id, region, regionStore);
  decoded.clear();
  return region;
}

export async function deleteRegion(id: string) {
  const all = await listRegions();
  const target = all.find((r) => r.id === id);
  if (!target) return;
  const keep = new Set<string>();
  for (const r of all) {
    if (r.id === id) continue;
    for (const t of tilesForBBox(r.bbox, PACK_ZMIN, PACK_ZMAX)) keep.add(key(t.z, t.x, t.y));
  }
  const drop = tilesForBBox(target.bbox, PACK_ZMIN, PACK_ZMAX).map((t) => key(t.z, t.x, t.y)).filter((k) => !keep.has(k));
  await delMany(drop, tileStore);
  await del(id, regionStore);
  decoded.clear();
}

export const storedTileCount = () => keys(tileStore).then((k) => k.length);

interface Poly { rings: { x: number; y: number }[][]; unit: Unit }
interface Decoded { extent: number; polys: Poly[] }
const decoded = new Map<string, Decoded | null>();

function toUnit(p: Record<string, unknown>): Unit {
  const s = (k: string) => (p[k] == null ? '' : String(p[k]));
  return {
    mapId: Number(p.map_id) || 0,
    name: s('name').trim(), lith: s('lith').trim(), descrip: s('descrip').trim(),
    age: s('age') || s('b_int'), cls: s('lith_class1'), typ: s('lith_type1'),
    color: s('color') || '#bbbbbb', source: s('ref_name') || s('ref_title'),
    ageTop: Number(p.best_age_top) || 0,
    ageBottom: Number(p.best_age_bottom) || 0,
  };
}

export function decodeUnits(buf: ArrayBuffer): Decoded {
  const layer = buf.byteLength ? new VectorTile(new PbfReader(new Uint8Array(buf)) as never).layers.units : undefined;
  const polys: Poly[] = [];
  if (layer) {
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i);
      if (f.type !== 3) continue;
      polys.push({ rings: f.loadGeometry(), unit: toUnit(f.properties) });
    }
  }
  return { extent: layer?.extent ?? 4096, polys };
}

async function tileUnits(x: number, y: number): Promise<Decoded | null> {
  const k = key(TILE_ZOOM, x, y);
  if (decoded.has(k)) return decoded.get(k)!;
  const buf = await getTile(TILE_ZOOM, x, y);
  const d = buf ? decodeUnits(buf) : null;
  if (decoded.size > 24) decoded.delete(decoded.keys().next().value!);
  decoded.set(k, d);
  return d;
}

/** Alle Einheiten, in deren Fläche der Punkt liegt. `null`, wenn die Kachel fehlt. */
export async function unitsAt(lon: number, lat: number): Promise<Unit[] | null> {
  const t = lonLatToTile(lon, lat, TILE_ZOOM);
  const d = await tileUnits(t.x, t.y);
  if (!d) return null;
  const px = t.u * d.extent, py = t.v * d.extent;
  return d.polys.filter((p) => pointInRings(px, py, p.rings)).map((p) => p.unit);
}

/** Einheiten am Standort und in der Umgebung, als Grundlage für die Vorab-Wahrscheinlichkeit. */
export async function geoContext(lon: number, lat: number): Promise<GeoContext> {
  const pts = samplePoints(lon, lat);
  const hits = await Promise.all(pts.map((p) => unitsAt(p.lon, p.lat)));
  const byId = new Map<number, Sample>();
  hits.forEach((units, i) => {
    if (!units) return;
    for (const u of units) {
      const s = byId.get(u.mapId);
      if (s) s.w += pts[i].w / units.length;
      else byId.set(u.mapId, { unit: u, w: pts[i].w / units.length });
    }
  });
  const center = hits[0]?.[0] ?? null;
  return {
    samples: [...byId.values()].sort((a, b) => b.w - a.w),
    center,
    centerKind: center ? unitKind(center) : null,
    covered: hits[0] !== null,
  };
}
