// Fundbuch: gespeicherte Bestimmungen mit Foto und Koordinaten, lokal auf dem Gerät.
import { createStore, set, del, values } from 'idb-keyval';
import type { Answers } from './score.ts';

const store = createStore('sf-funde', 'funde');

export interface Find {
  id: string;
  ts: number;
  lon: number | null;
  lat: number | null;
  acc: number | null;
  einheit: string;
  gewaehlt: string; // id aus der Gesteinsdatenbank
  top: { id: string; p: number }[];
  answers: Answers;
  notiz: string;
  foto: Blob | null;
}

export const listFinds = () => values<Find>(store).then((f) => f.sort((a, b) => b.ts - a.ts));
export const saveFind = (f: Find) => set(f.id, f, store);
export const deleteFind = (id: string) => del(id, store);

export function toGeoJSON(finds: Find[], nameOf: (id: string) => string) {
  return {
    type: 'FeatureCollection',
    features: finds.map((f) => ({
      type: 'Feature',
      geometry: f.lon != null && f.lat != null ? { type: 'Point', coordinates: [f.lon, f.lat] } : null,
      properties: {
        zeit: new Date(f.ts).toISOString(), gestein: nameOf(f.gewaehlt), genauigkeit_m: f.acc,
        geologische_einheit: f.einheit, tests: f.answers, notiz: f.notiz,
        kandidaten: f.top.map((t) => `${nameOf(t.id)} ${Math.round(t.p * 100)} %`).join(', '),
      },
    })),
  };
}
