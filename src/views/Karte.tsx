import { useEffect, useRef, useState } from 'preact/hooks';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { Map as MlMap, GeoJSONSource } from 'maplibre-gl';
import { ATTRIBUTION, PACK_ZMIN, downloadRegion, getTile, listRegions, regionTileCount, unitsAt } from '../lib/tiles.ts';
import { TILE_ZOOM, ageLabel, unitLabel, type BBox, type Unit } from '../lib/geo.ts';
import { fmtCoord, locate, type Position } from '../lib/location.ts';
import { Icon } from './Icon.tsx';

interface Props {
  visible: boolean;
  pos: Position | null;
  geoVersion: number;
  usePoint: (p: Position) => void;
  setPos: (p: Position) => void;
  onRegions: () => void;
}

const MAX_TILES = 400;
const ALPS_CENTER: [number, number] = [11.3, 47.0];

const bboxFeature = (b: BBox) => ({
  type: 'Feature' as const, properties: {},
  geometry: { type: 'Polygon' as const, coordinates: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]] },
});

export function Karte({ visible, pos, geoVersion, usePoint, setPos, onRegions }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  const [pick, setPick] = useState<{ lon: number; lat: number; units: Unit[] | null } | null>(null);
  const [panel, setPanel] = useState<null | { name: string; count: number; bbox: BBox }>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    let dead = false;
    (async () => {
      const maplibregl = await import('maplibre-gl');
      if (dead || !el.current) return;
      maplibregl.setWorkerUrl(workerUrl);
      // Eigenes Protokoll: Kacheln erst aus dem Offline-Speicher, dann aus dem Netz.
      maplibregl.addProtocol('geo', async (params, ctrl) => {
        const [z, x, y] = params.url.slice('geo://'.length).split('/').map(Number);
        return { data: (await getTile(z, x, y, ctrl.signal)) ?? new ArrayBuffer(0) };
      });
      const m = new maplibregl.Map({
        container: el.current,
        center: pos ? [pos.lon, pos.lat] : ALPS_CENTER,
        zoom: pos ? 10 : 6.5,
        minZoom: PACK_ZMIN,
        maxZoom: 15,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
        style: {
          version: 8,
          sources: {
            osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' },
            geo: { type: 'vector', tiles: ['geo://{z}/{x}/{y}'], minzoom: PACK_ZMIN, maxzoom: TILE_ZOOM, attribution: ATTRIBUTION },
            regionen: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
            punkt: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
          },
          layers: [
            { id: 'bg', type: 'background', paint: { 'background-color': '#ece4d1' } },
            { id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-saturation': -0.7, 'raster-contrast': 0.1 } },
            { id: 'units', type: 'fill', source: 'geo', 'source-layer': 'units', paint: { 'fill-color': ['to-color', ['get', 'color'], '#bbbbbb'], 'fill-opacity': 0.55 } },
            { id: 'units-line', type: 'line', source: 'geo', 'source-layer': 'units', minzoom: 8, paint: { 'line-color': '#000', 'line-opacity': 0.15, 'line-width': 0.5 } },
            { id: 'stoerungen', type: 'line', source: 'geo', 'source-layer': 'lines', paint: { 'line-color': '#1d1d1d', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 12, 1.6] } },
            { id: 'regionen', type: 'line', source: 'regionen', paint: { 'line-color': '#472e16', 'line-width': 2, 'line-dasharray': [2, 2] } },
            { id: 'punkt-rand', type: 'circle', source: 'punkt', paint: { 'circle-radius': 10, 'circle-color': '#fff' } },
            { id: 'punkt', type: 'circle', source: 'punkt', paint: { 'circle-radius': 7, 'circle-color': ['match', ['get', 'art'], 'wahl', '#c2410c', '#1d4ed8'] } },
          ],
        },
      });
      m.touchZoomRotate.disableRotation();
      m.on('click', async (e) => {
        const { lng, lat } = e.lngLat;
        setPick({ lon: lng, lat, units: null });
        const units = await unitsAt(lng, lat);
        setPick({ lon: lng, lat, units: units ?? [] });
      });
      m.on('load', () => { map.current = m; setReady(true); });
    })();
    return () => { dead = true; map.current?.remove(); map.current = null; };
  }, []);

  // Beim Wechsel auf den Tab muss die Karte ihre Größe neu messen.
  useEffect(() => { if (visible) map.current?.resize(); }, [visible, ready]);

  useEffect(() => {
    if (!ready) return;
    listRegions().then((rs) => {
      (map.current?.getSource('regionen') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: rs.map((r) => bboxFeature(r.bbox)) });
    });
  }, [ready, geoVersion]);

  useEffect(() => {
    if (!ready) return;
    const features = [];
    if (pos) features.push({ type: 'Feature' as const, properties: { art: 'standort' }, geometry: { type: 'Point' as const, coordinates: [pos.lon, pos.lat] } });
    if (pick) features.push({ type: 'Feature' as const, properties: { art: 'wahl' }, geometry: { type: 'Point' as const, coordinates: [pick.lon, pick.lat] } });
    (map.current?.getSource('punkt') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
  }, [ready, pos?.lon, pos?.lat, pick?.lon, pick?.lat]);

  async function gps() {
    setMessage('');
    try {
      const p = await locate();
      setPos(p);
      map.current?.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.current.getZoom(), 11) });
    } catch (e) { setMessage((e as Error).message); }
  }

  function openPanel() {
    const b = map.current!.getBounds();
    const bbox: BBox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    setMessage('');
    setPanel({ name: '', count: regionTileCount(bbox), bbox });
  }

  async function save() {
    if (!panel) return;
    abort.current = new AbortController();
    setProgress(0);
    try {
      await downloadRegion(panel.name.trim() || `Region vom ${new Date().toLocaleDateString('de-DE')}`, panel.bbox, (d, t) => setProgress(d / t), abort.current.signal);
      setPanel(null);
      setMessage('Region gespeichert. Sie ist jetzt ohne Netz verfügbar.');
      onRegions();
    } catch (e) {
      setMessage((e as Error).name === 'AbortError' ? 'Abgebrochen.' : (e as Error).message || 'Download fehlgeschlagen.');
    }
    setProgress(null);
  }

  return (
    <div class="map-wrap">
      <div ref={el} class="map" />
      <div class="map-tools">
        <button class="fab" onClick={gps} aria-label="Meinen Standort zeigen"><Icon name="ziel" /></button>
        <button class="fab" onClick={openPanel} aria-label="Ausschnitt offline speichern" disabled={!ready}><Icon name="offline" /></button>
      </div>

      {message && !panel && <button class="toast" onClick={() => setMessage('')}>{message}</button>}

      {panel && (
        <div class="sheet-mini">
          <h3>Ausschnitt offline speichern</h3>
          {panel.count > MAX_TILES ? (
            <>
              <p class="note warn">Der Ausschnitt ist zu groß ({panel.count} Kacheln). Bitte näher heranzoomen.</p>
              <button class="btn ghost" onClick={() => setPanel(null)}>Schließen</button>
            </>
          ) : progress != null ? (
            <>
              <div class="bar big"><i style={{ width: `${progress * 100}%` }} /></div>
              <button class="btn ghost" onClick={() => abort.current?.abort()}>Abbrechen</button>
            </>
          ) : (
            <>
              <p class="muted">Gespeichert wird der sichtbare Bereich: {panel.count} Kacheln, etwa {Math.max(1, Math.round(panel.count * 0.03 * 10) / 10)} MB.</p>
              <input type="text" value={panel.name} placeholder="Name, z. B. Zillertal" onInput={(e) => setPanel({ ...panel, name: e.currentTarget.value })} />
              {message && <p class="note warn">{message}</p>}
              <div class="row">
                <button class="btn" onClick={save}>Speichern</button>
                <button class="btn ghost" onClick={() => setPanel(null)}>Abbrechen</button>
              </div>
            </>
          )}
        </div>
      )}

      {pick && !panel && (
        <div class="sheet-mini">
          <button class="close" onClick={() => setPick(null)} aria-label="Schließen"><Icon name="zu" size={18} /></button>
          {pick.units === null ? <p class="muted">Lese Karte…</p> : pick.units.length === 0 ? (
            <p class="muted">Die Karte hat an diesem Punkt eine Lücke. Beim Bestimmen zählt dann das Gestein der Umgebung.</p>
          ) : pick.units.map((u) => (
            <div key={u.mapId} class="unit">
              <p class="geo-main"><i class="swatch" style={{ background: u.color }} /><span><strong>{unitLabel(u)}</strong>{u.age && <span class="muted"> · {ageLabel(u.age)}</span>}</span></p>
              <p class="muted small">{[u.name, u.lith].filter((v, i, a) => v && a.indexOf(v) === i).join(' · ')}</p>
              <p class="muted small">Quelle: {u.source}</p>
            </div>
          ))}
          <p class="muted small">{fmtCoord(pick)}</p>
          <button class="btn wide" onClick={() => usePoint({ lon: pick.lon, lat: pick.lat, acc: null, quelle: 'karte', ts: Date.now() })}>Hier bestimmen</button>
        </div>
      )}
    </div>
  );
}
