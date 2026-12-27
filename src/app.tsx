import { useEffect, useMemo, useState } from 'preact/hooks';
import rocksJson from './data/rocks.json';
import type { GeoContext, Rock } from './lib/geo.ts';
import type { Answers, Art } from './lib/score.ts';
import type { FotoResult } from './lib/embed.ts';
import { geoContext } from './lib/tiles.ts';
import { lastPosition, rememberPosition, type Position } from './lib/location.ts';
import { Bestimmen } from './views/Bestimmen.tsx';
import { Karte } from './views/Karte.tsx';
import { Lexikon } from './views/Lexikon.tsx';
import { Funde } from './views/Funde.tsx';
import { Offline } from './views/Offline.tsx';
import { RockDetail } from './views/RockDetail.tsx';
import { Icon } from './views/Icon.tsx';

export const ROCKS = rocksJson as unknown as Rock[];
export const rockById = (id: string) => ROCKS.find((r) => r.id === id);

export interface Session {
  foto: Blob | null;
  fotoUrl: string | null;
  fotoStatus: 'leer' | 'laedt' | 'fertig' | 'fehler';
  fotoFehler: string;
  fotoResult: FotoResult | null;
  art: Art;
  answers: Answers;
}

const EMPTY: Session = { foto: null, fotoUrl: null, fotoStatus: 'leer', fotoFehler: '', fotoResult: null, art: 'egal', answers: {} };

type Tab = 'bestimmen' | 'karte' | 'lexikon' | 'funde' | 'offline';
const TABS: { id: Tab; label: string }[] = [
  { id: 'bestimmen', label: 'Bestimmen' },
  { id: 'karte', label: 'Karte' },
  { id: 'lexikon', label: 'Lexikon' },
  { id: 'funde', label: 'Funde' },
  { id: 'offline', label: 'Offline' },
];

export function App() {
  const [tab, setTab] = useState<Tab>('bestimmen');
  const [mapSeen, setMapSeen] = useState(false);
  const [pos, setPosState] = useState<Position | null>(lastPosition);
  const [ctx, setCtx] = useState<GeoContext | null>(null);
  const [geoVersion, setGeoVersion] = useState(0);
  const [detail, setDetail] = useState<string | null>(null);
  const [session, setSession] = useState<Session>(EMPTY);
  const [findsVersion, setFindsVersion] = useState(0);

  const setPos = (p: Position) => { rememberPosition(p); setPosState(p); };

  useEffect(() => {
    if (!pos) { setCtx(null); return; }
    let live = true;
    geoContext(pos.lon, pos.lat).then((c) => live && setCtx(c), () => live && setCtx(null));
    return () => { live = false; };
  }, [pos?.lon, pos?.lat, geoVersion]);

  useEffect(() => { if (tab === 'karte') setMapSeen(true); }, [tab]);

  const patch = useMemo(() => (p: Partial<Session>) => setSession((s) => ({ ...s, ...p })), []);
  const reset = () => { if (session.fotoUrl) URL.revokeObjectURL(session.fotoUrl); setSession(EMPTY); };

  return (
    <div class="shell">
      <main class="view" hidden={tab !== 'bestimmen'}>
        <Bestimmen
          pos={pos} ctx={ctx} setPos={setPos} session={session} patch={patch} reset={reset}
          openDetail={setDetail} openMap={() => setTab('karte')} onSaved={() => setFindsVersion((v) => v + 1)}
        />
      </main>
      {mapSeen && (
        <main class="view view-map" hidden={tab !== 'karte'}>
          <Karte
            visible={tab === 'karte'} pos={pos} geoVersion={geoVersion}
            usePoint={(p) => { setPos(p); setTab('bestimmen'); }} setPos={setPos}
            onRegions={() => setGeoVersion((v) => v + 1)}
          />
        </main>
      )}
      {tab === 'lexikon' && <main class="view"><Lexikon openDetail={setDetail} /></main>}
      {tab === 'funde' && <main class="view"><Funde version={findsVersion} openDetail={setDetail} /></main>}
      {tab === 'offline' && <main class="view"><Offline geoVersion={geoVersion} onRegions={() => setGeoVersion((v) => v + 1)} /></main>}

      <nav class="tabs" aria-label="Bereiche">
        {TABS.map((t) => (
          <button key={t.id} class={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
            <Icon name={t.id} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {detail && rockById(detail) && (
        <RockDetail rock={rockById(detail)!} foto={session.fotoResult} ctx={pos ? ctx : null} onClose={() => setDetail(null)} open={setDetail} />
      )}
    </div>
  );
}
