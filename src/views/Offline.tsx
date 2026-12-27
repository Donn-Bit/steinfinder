import { useEffect, useRef, useState } from 'preact/hooks';
import { deleteRegion, downloadRegion, listRegions, regionTileCount, type Region } from '../lib/tiles.ts';
import type { BBox } from '../lib/geo.ts';
import { loadIndex, loadModel } from '../lib/embed.ts';

const PRESETS: { name: string; bbox: BBox }[] = [
  { name: 'Allgäuer Alpen', bbox: [10.1, 47.25, 10.5, 47.5] },
  { name: 'Wetterstein und Zugspitze', bbox: [10.85, 47.33, 11.3, 47.5] },
  { name: 'Karwendel', bbox: [11.2, 47.3, 11.75, 47.5] },
  { name: 'Berchtesgadener Alpen', bbox: [12.75, 47.45, 13.15, 47.7] },
  { name: 'Dachstein und Salzkammergut', bbox: [13.4, 47.4, 13.95, 47.75] },
  { name: 'Ötztaler Alpen', bbox: [10.65, 46.7, 11.2, 47.1] },
  { name: 'Zillertaler Alpen', bbox: [11.65, 46.95, 12.2, 47.25] },
  { name: 'Hohe Tauern', bbox: [12.1, 46.95, 13.0, 47.3] },
  { name: 'Koralpe und Saualpe', bbox: [14.55, 46.7, 15.1, 47.0] },
  { name: 'Dolomiten', bbox: [11.5, 46.25, 12.3, 46.75] },
  { name: 'Engadin und Bernina', bbox: [9.6, 46.3, 10.2, 46.75] },
  { name: 'Gotthard und Aarmassiv', bbox: [8.2, 46.45, 8.9, 46.8] },
  { name: 'Tessin', bbox: [8.4, 46.2, 8.95, 46.55] },
  { name: 'Berner Oberland', bbox: [7.6, 46.4, 8.2, 46.75] },
  { name: 'Zermatt und Saastal', bbox: [7.55, 45.9, 8.05, 46.2] },
  { name: 'Mont Blanc', bbox: [6.7, 45.75, 7.15, 46.05] },
];

const mb = (bytes: number) => `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0).replace('.', ',')} MB`;

async function modelCached(): Promise<boolean> {
  if (!('caches' in window)) return false;
  const cache = await caches.open('sf-modell');
  return (await cache.keys()).some((r) => r.url.endsWith('.onnx'));
}

export function Offline({ geoVersion, onRegions }: { geoVersion: number; onRegions: () => void }) {
  const [regions, setRegions] = useState<Region[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [swReady, setSwReady] = useState(false);
  const [hasModel, setHasModel] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const refresh = () => {
    listRegions().then(setRegions, () => {});
    modelCached().then(setHasModel, () => setHasModel(false));
    navigator.storage?.estimate?.().then((e) => setUsage(e.usage ?? null), () => {});
  };
  useEffect(refresh, [geoVersion]);
  useEffect(() => {
    navigator.serviceWorker?.ready.then(() => setSwReady(true), () => {});
  }, []);

  async function region(p: { name: string; bbox: BBox }) {
    setBusy(p.name); setProgress(0); setError('');
    abort.current = new AbortController();
    try {
      await downloadRegion(p.name, p.bbox, (d, t) => setProgress(d / t), abort.current.signal);
      onRegions();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message || 'Download fehlgeschlagen.');
    }
    setBusy(null); refresh();
  }

  async function prepareFoto() {
    setBusy('modell'); setProgress(0); setError('');
    try {
      // Das Modell macht etwa vier Fünftel der Datenmenge aus, die Referenzbilder den Rest.
      await loadModel((f) => setProgress(f * 0.8));
      const { index } = await loadIndex();
      const files = index.rocks.flatMap((r) => r.refs.map((x) => x.f));
      let done = 0;
      const next = async () => {
        for (let f = files.pop(); f; f = files.pop()) {
          await fetch(`${import.meta.env.BASE_URL}refs/${f}`).then((r) => r.blob()).catch(() => {});
          setProgress(0.8 + (0.2 * ++done) / (done + files.length));
        }
      };
      await Promise.all([next(), next(), next(), next(), next(), next()]);
    } catch (e) {
      console.error(e);
      setError('Die Bilderkennung konnte nicht geladen werden. Besteht eine Verbindung?');
    }
    setBusy(null); refresh();
  }

  const saved = new Set(regions.map((r) => r.name));

  return (
    <div class="page">
      <header class="top"><h1>Offline</h1>{usage != null && <span class="muted">{mb(usage)} belegt</span>}</header>

      <section class="card">
        <h2>Bereit fürs Gelände?</h2>
        <ul class="checks">
          <li class={swReady ? 'ok' : ''}><strong>App und Gesteinsdatenbank</strong><span>{swReady ? 'Auf dem Gerät gespeichert.' : 'Wird beim ersten Laden mit Netz eingerichtet.'}</span></li>
          <li class={hasModel ? 'ok' : ''}>
            <strong>Bilderkennung</strong>
            <span>{hasModel ? 'Modell und Vergleichsbilder sind gespeichert.' : 'Noch nicht geladen, einmalig etwa 70 MB. Am besten im WLAN.'}</span>
          </li>
          <li class={regions.length ? 'ok' : ''}><strong>Geologische Karte</strong><span>{regions.length ? `${regions.length} ${regions.length === 1 ? 'Region' : 'Regionen'} gespeichert.` : 'Noch keine Region gespeichert.'}</span></li>
        </ul>
        {busy === 'modell' ? <div class="bar big"><i style={{ width: `${progress * 100}%` }} /></div>
          : !hasModel && <button class="btn wide" onClick={prepareFoto} disabled={!!busy}>Bilderkennung laden</button>}
        {error && <p class="note warn">{error}</p>}
        <p class="muted small">Tipp: Über „Teilen“ und „Zum Home-Bildschirm“ wird Steinfinder wie eine App installiert. Dann behält das iPhone die Offline-Daten dauerhaft.</p>
      </section>

      {regions.length > 0 && (
        <section class="card">
          <h2>Gespeicherte Regionen</h2>
          <ul class="list plain">
            {regions.map((r) => (
              <li key={r.id}>
                <div><strong>{r.name}</strong><span class="muted small">{r.tiles} Kacheln · {mb(r.bytes)}</span></div>
                {confirm === r.id
                  ? <button class="btn danger" onClick={() => deleteRegion(r.id).then(() => { setConfirm(null); onRegions(); refresh(); })}>Löschen</button>
                  : <button class="link muted" onClick={() => setConfirm(r.id)}>Entfernen</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section class="card">
        <h2>Alpenregion laden</h2>
        <p class="muted small">Für andere Gebiete: in der Karte den Ausschnitt wählen und dort speichern.</p>
        <ul class="list plain">
          {PRESETS.map((p) => (
            <li key={p.name}>
              <div><strong>{p.name}</strong><span class="muted small">{regionTileCount(p.bbox)} Kacheln</span></div>
              {busy === p.name ? (
                <button class="btn ghost" onClick={() => abort.current?.abort()}>{Math.round(progress * 100)} % · Abbrechen</button>
              ) : saved.has(p.name) ? <span class="done">Gespeichert</span>
                : <button class="btn ghost" onClick={() => region(p)} disabled={!!busy}>Laden</button>}
            </li>
          ))}
        </ul>
      </section>

      <section class="card">
        <h2>Quellen</h2>
        <p class="small">Geologische Karte: Macrostrat (CC BY 4.0) mit Daten von EGDI/EuroGeoSurveys (1:1 Mio.), swisstopo und BGR. Grundkarte: © OpenStreetMap-Mitwirkende, nur mit Netz.</p>
        <p class="small">Vergleichsbilder: Wikimedia Commons, überwiegend von James St. John (CC BY 2.0) und Rob Lavinsky, iRocks.com (CC BY-SA 3.0). Urheber und Lizenz stehen unter jedem Bild.</p>
        <p class="small">Bildvergleich: MobileCLIP-S0 von Apple, läuft vollständig auf dem Gerät. Fotos verlassen das Gerät nicht.</p>
      </section>
    </div>
  );
}
