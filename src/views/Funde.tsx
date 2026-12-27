import { useEffect, useState } from 'preact/hooks';
import { rockById } from '../app.tsx';
import { deleteFind, listFinds, toGeoJSON, type Find } from '../lib/finds.ts';
import { fmtCoord } from '../lib/location.ts';

function Thumb({ blob }: { blob: Blob | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? <img class="thumb" src={url} alt="" /> : <div class="thumb empty" />;
}

export function Funde({ version, openDetail }: { version: number; openDetail: (id: string) => void }) {
  const [finds, setFinds] = useState<Find[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = () => listFinds().then(setFinds, () => setFinds([]));
  useEffect(() => { load(); }, [version]);
  const name = (id: string) => rockById(id)?.name ?? id;

  function exportAll() {
    const blob = new Blob([JSON.stringify(toGeoJSON(finds ?? [], name), null, 2)], { type: 'application/geo+json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `steinfinder-funde-${new Date().toISOString().slice(0, 10)}.geojson`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  return (
    <div class="page">
      <header class="top">
        <h1>Funde</h1>
        {finds && finds.length > 0 && <button class="link" onClick={exportAll}>Als GeoJSON sichern</button>}
      </header>
      {finds === null ? <p class="muted">Lade…</p> : finds.length === 0 ? (
        <section class="card"><p class="muted">Noch keine Funde. Nach einer Bestimmung kannst du das Ergebnis mit Foto und Koordinaten speichern.</p></section>
      ) : (
        <ul class="finds">
          {finds.map((f) => (
            <li key={f.id} class="card find">
              <Thumb blob={f.foto} />
              <div class="find-body">
                <button class="link strong" onClick={() => openDetail(f.gewaehlt)}>{name(f.gewaehlt)}</button>
                <p class="muted small">{new Date(f.ts).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                {f.lat != null && f.lon != null && <p class="muted small">{fmtCoord({ lat: f.lat, lon: f.lon })}{f.einheit && ` · ${f.einheit}`}</p>}
                {f.notiz && <p class="small">{f.notiz}</p>}
                {confirm === f.id ? (
                  <div class="row">
                    <button class="btn danger" onClick={() => deleteFind(f.id).then(load)}>Endgültig löschen</button>
                    <button class="btn ghost" onClick={() => setConfirm(null)}>Behalten</button>
                  </div>
                ) : <button class="link muted small" onClick={() => setConfirm(f.id)}>Löschen</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p class="fineprint">Funde liegen nur auf diesem Gerät. Die Sicherung als GeoJSON enthält Koordinaten und Notizen, aber keine Fotos.</p>
    </div>
  );
}
