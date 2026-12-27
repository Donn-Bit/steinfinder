export interface Position {
  lon: number;
  lat: number;
  acc: number | null;
  quelle: 'gps' | 'karte';
  ts: number;
}

const KEY = 'sf-position';

export function lastPosition(): Position | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}

export function rememberPosition(p: Position) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* Speicher gesperrt: nicht schlimm */
  }
}

export function locate(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Dieses Gerät liefert keinen Standort.'));
    navigator.geolocation.getCurrentPosition(
      (g) => resolve({ lon: g.coords.longitude, lat: g.coords.latitude, acc: g.coords.accuracy, quelle: 'gps', ts: Date.now() }),
      (e) => reject(new Error(
        e.code === e.PERMISSION_DENIED ? 'Standortzugriff wurde nicht erlaubt.'
          : e.code === e.TIMEOUT ? 'Kein GPS-Signal gefunden.' : 'Standort nicht verfügbar.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 },
    );
  });
}

export const fmtCoord = (p: { lon: number; lat: number }) =>
  `${Math.abs(p.lat).toFixed(4)}° ${p.lat >= 0 ? 'N' : 'S'}, ${Math.abs(p.lon).toFixed(4)}° ${p.lon >= 0 ? 'O' : 'W'}`;
