import { useEffect, useState } from 'preact/hooks';
import { rockById } from '../app.tsx';
import type { Rock } from '../lib/geo.ts';
import { loadIndex, type FotoResult, type RefImage } from '../lib/embed.ts';
import { Icon } from './Icon.tsx';

const KLASSE: Record<string, string> = { sediment: 'Sedimentgestein', magmatit: 'Magmatisches Gestein', metamorphit: 'Metamorphes Gestein', mineral: 'Mineral' };

const hardness = (r: Rock) => (r.haerte[0] === r.haerte[1] ? `${r.haerte[0]}` : `${r.haerte[0]} bis ${r.haerte[1]}`).replace(/\./g, ',');

export function RockDetail({ rock, foto, onClose, open }: { rock: Rock; foto: FotoResult | null; onClose: () => void; open: (id: string) => void }) {
  const [refs, setRefs] = useState<RefImage[]>([]);
  const base = import.meta.env.BASE_URL;

  useEffect(() => {
    let live = true;
    setRefs([]);
    loadIndex().then(({ index }) => {
      if (!live) return;
      const all = index.rocks.find((r) => r.id === rock.id)?.refs ?? [];
      // Mit eigenem Foto zuerst die Bilder zeigen, die ihm am ähnlichsten sind.
      const best = foto?.best[rock.id] ?? [];
      setRefs([...best, ...all.filter((r) => !best.includes(r))].slice(0, 6));
    }, () => {});
    return () => { live = false; };
  }, [rock.id, foto]);

  return (
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={rock.name}>
        <button class="close" onClick={onClose} aria-label="Schließen"><Icon name="zu" /></button>
        <p class="eyebrow">{KLASSE[rock.klasse]}</p>
        <h2>{rock.name}</h2>
        {rock.alt.length > 0 && <p class="muted small">Auch: {rock.alt.join(', ')}</p>}
        <p>{rock.merkmale}</p>

        {refs.length > 0 && (
          <div class="refs">
            {refs.map((r) => (
              <figure key={r.f}>
                <img src={`${base}refs/${r.f}`} alt={`${rock.name}, Vergleichsbild`} loading="lazy" />
                <figcaption><a href={r.u} target="_blank" rel="noopener">{r.a || 'Wikimedia Commons'}</a>, {r.l}</figcaption>
              </figure>
            ))}
          </div>
        )}

        <h3>Daran erkennst du es</h3>
        <ul class="bullets">{rock.erkennen.map((e) => <li key={e}>{e}</li>)}</ul>
        <p class="facts"><span>Härte {hardness(rock)}</span></p>

        {rock.vw.length > 0 && (
          <>
            <h3>Leicht zu verwechseln mit</h3>
            <ul class="vw">
              {rock.vw.map((v) => {
                const other = rockById(v.id);
                return (
                  <li key={v.id}>
                    {other ? <button class="link" onClick={() => open(v.id)}>{other.name}</button> : <strong>{v.id}</strong>}
                    <span>{v.tipp}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <h3>In den Alpen</h3>
        <p>{rock.wo}</p>
      </div>
    </div>
  );
}
