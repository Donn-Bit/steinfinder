import { useState } from 'preact/hooks';
import { ROCKS } from '../app.tsx';

const GROUPS: [string, string][] = [
  ['sediment', 'Sedimentgesteine'],
  ['magmatit', 'Magmatische Gesteine'],
  ['metamorphit', 'Metamorphe Gesteine'],
  ['mineral', 'Minerale'],
];

export function Lexikon({ openDetail }: { openDetail: (id: string) => void }) {
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const hits = ROCKS.filter((r) => !needle || [r.name, ...r.alt, r.merkmale, r.wo].join(' ').toLowerCase().includes(needle));
  return (
    <div class="page">
      <header class="top"><h1>Lexikon</h1><span class="muted">{ROCKS.length} Einträge</span></header>
      <input class="search" type="search" value={q} placeholder="Name, Merkmal oder Fundgebiet" onInput={(e) => setQ(e.currentTarget.value)} />
      {hits.length === 0 && <p class="muted">Kein Eintrag passt zu „{q}“.</p>}
      {GROUPS.map(([k, title]) => {
        const list = hits.filter((r) => r.klasse === k);
        if (!list.length) return null;
        return (
          <section key={k} class="card">
            <h2>{title}</h2>
            <ul class="list">
              {list.map((r) => (
                <li key={r.id}>
                  <button onClick={() => openDetail(r.id)}>
                    <strong>{r.name}</strong>
                    <span class="muted small">{r.merkmale}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
