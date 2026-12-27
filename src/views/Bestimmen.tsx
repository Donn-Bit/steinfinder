import { useMemo, useRef, useState } from 'preact/hooks';
import { ROCKS, type Session } from '../app.tsx';
import { ageLabel, priors, unitKind, unitLabel, type GeoContext } from '../lib/geo.ts';
import { TESTS, nextTest, rank, type Evidence, type Ranked, type TestDef } from '../lib/score.ts';
import { embed, loadModel, scoreFoto, shrink } from '../lib/embed.ts';
import { fmtCoord, locate, type Position } from '../lib/location.ts';
import { saveFind } from '../lib/finds.ts';
import { Icon } from './Icon.tsx';

interface Props {
  pos: Position | null;
  ctx: GeoContext | null;
  setPos: (p: Position) => void;
  session: Session;
  patch: (p: Partial<Session>) => void;
  reset: () => void;
  openDetail: (id: string) => void;
  openMap: () => void;
  onSaved: () => void;
}

const KIND_NOTE: Record<string, string> = {
  locker: 'Lockermaterial wie Moräne oder Flusskies: Steine können hier von weit her stammen. Die Karte grenzt deshalb nur wenig ein.',
  schutt: 'Hangschutt oder Bergsturz: Die Steine stammen meist aus den Felswänden direkt oberhalb.',
  leer: 'Für diesen Punkt zeigt die Karte Eis oder Wasser. Es zählt das Gestein der Umgebung.',
};

export function Bestimmen({ pos, ctx, setPos, session, patch, reset, openDetail, openMap, onSaved }: Props) {
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [openTest, setOpenTest] = useState<TestDef['id'] | null>(null);
  const [modelProgress, setModelProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  const prior = useMemo(() => (ctx && ctx.samples.length ? priors(ROCKS, ctx) : null), [ctx]);
  const ev: Evidence = { prior, foto: session.fotoResult?.likelihood ?? null, answers: session.answers, art: session.art };
  const ranked = useMemo(() => rank(ROCKS, ev), [prior, session.fotoResult, session.answers, session.art]);
  const suggestion = useMemo(() => nextTest(ranked, ev), [ranked]);
  const hasEvidence = !!prior || !!ev.foto || Object.keys(session.answers).length > 0;
  const tests = TESTS.filter((t) => session.art === 'egal' || t.fuer.includes(session.art));

  async function gps() {
    setGpsBusy(true); setGpsError('');
    try { setPos(await locate()); } catch (e) { setGpsError((e as Error).message); }
    setGpsBusy(false);
  }

  async function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (session.fotoUrl) URL.revokeObjectURL(session.fotoUrl);
    patch({ fotoStatus: 'laedt', fotoFehler: '', fotoResult: null, foto: null, fotoUrl: URL.createObjectURL(file) });
    try {
      const small = await shrink(file);
      patch({ foto: small });
      await loadModel((f) => setModelProgress(f));
      setModelProgress(null);
      const result = await scoreFoto(await embed(small), ROCKS);
      patch({ fotoStatus: 'fertig', fotoResult: result });
    } catch (err) {
      console.error(err);
      setModelProgress(null);
      patch({
        fotoStatus: 'fehler',
        fotoFehler: navigator.onLine === false
          ? 'Die Bilderkennung ist noch nicht auf dem Gerät. Bitte mit Netz unter „Offline“ laden.'
          : 'Das Foto konnte nicht ausgewertet werden.',
      });
    }
  }

  function answer(test: TestDef['id'], v: string) {
    const next = { ...session.answers };
    if (next[test] === v) delete next[test]; else next[test] = v;
    patch({ answers: next });
    setOpenTest(null);
  }

  return (
    <div class="page">
      <header class="top">
        <h1>Steinfinder</h1>
        {hasEvidence && <button class="link" onClick={reset}>Neu beginnen</button>}
      </header>

      <section class="card">
        <h2>1 · Standort</h2>
        {pos ? (
          <p class="coord">
            {fmtCoord(pos)}
            <span class="muted"> · {pos.quelle === 'gps' ? `GPS${pos.acc ? ` ±${Math.round(pos.acc)} m` : ''}` : 'auf Karte gewählt'}</span>
          </p>
        ) : <p class="muted">Noch kein Standort. Ohne Standort entfällt der Abgleich mit der geologischen Karte.</p>}
        {pos && ctx && <Geologie ctx={ctx} />}
        {pos && ctx && !ctx.covered && (
          <p class="note warn">Für diesen Ort ist keine Karte gespeichert und es besteht keine Verbindung. Region vorab unter „Karte“ oder „Offline“ laden.</p>
        )}
        {gpsError && <p class="note warn">{gpsError}</p>}
        <div class="row">
          <button class="btn" onClick={gps} disabled={gpsBusy}><Icon name="ziel" size={18} />{gpsBusy ? 'Suche Standort…' : 'Standort bestimmen'}</button>
          <button class="btn ghost" onClick={openMap}>Auf Karte wählen</button>
        </div>
      </section>

      <section class="card">
        <h2>2 · Foto</h2>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
        <input ref={libraryRef} type="file" accept="image/*" hidden onChange={onFile} />
        {session.fotoUrl && (
          <div class="foto">
            <img src={session.fotoUrl} alt="Dein Foto" />
            {session.fotoStatus === 'laedt' && (
              <div class="foto-status">
                {modelProgress != null ? `Lade Bilderkennung… ${Math.round(modelProgress * 100)} %` : 'Vergleiche mit Referenzbildern…'}
              </div>
            )}
          </div>
        )}
        {session.fotoStatus === 'fehler' && <p class="note warn">{session.fotoFehler}</p>}
        {!session.fotoUrl && <p class="muted">Frische Bruchfläche formatfüllend, im Schatten oder bei bedecktem Himmel, mit Münze als Maßstab.</p>}
        <div class="row">
          <button class="btn" onClick={() => fileRef.current?.click()}><Icon name="kamera" size={18} />Foto aufnehmen</button>
          <button class="btn ghost" onClick={() => libraryRef.current?.click()}>Aus Mediathek</button>
        </div>
      </section>

      <section class="card">
        <h2>3 · Feldtests</h2>
        <div class="seg" role="group" aria-label="Art des Fundes">
          {([['egal', 'Weiß nicht'], ['gestein', 'Gestein'], ['mineral', 'Mineral, Kristall']] as const).map(([v, label]) => (
            <button key={v} class={session.art === v ? 'on' : ''} onClick={() => patch({ art: v })}>{label}</button>
          ))}
        </div>
        <ul class="tests">
          {tests.map((t) => {
            const a = session.answers[t.id];
            const chosen = t.optionen.find((o) => o.v === a);
            const isOpen = openTest === t.id;
            return (
              <li key={t.id} class={isOpen ? 'open' : ''}>
                <button class="test-head" aria-expanded={isOpen} onClick={() => setOpenTest(isOpen ? null : t.id)}>
                  <span class="test-title">{t.titel}</span>
                  {chosen ? <span class="test-answer">{chosen.label}</span>
                    : suggestion?.test.id === t.id ? <span class="badge">Empfohlen</span> : <span class="muted">offen</span>}
                </button>
                {isOpen && (
                  <div class="test-body">
                    <p><strong>{t.frage}</strong></p>
                    <p class="muted">{t.anleitung}</p>
                    <div class="chips">
                      {t.optionen.map((o) => (
                        <button key={o.v} class={a === o.v ? 'chip on' : 'chip'} onClick={() => answer(t.id, o.v)}>{o.label}</button>
                      ))}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section class="card result">
        <h2>Ergebnis</h2>
        {!hasEvidence ? (
          <p class="muted">Standort, Foto oder ein Feldtest genügen für eine erste Einschätzung. Je mehr Angaben, desto sicherer.</p>
        ) : (
          <>
            <Verdict ranked={ranked} suggestion={suggestion?.test ?? null} openTest={(id) => setOpenTest(id)} />
            <ol class="ranking">
              {ranked.slice(0, 6).filter((r) => r.p > 0.01).map((r) => (
                <li key={r.rock.id}>
                  <button onClick={() => openDetail(r.rock.id)}>
                    <div class="rank-line">
                      <span class="rank-name">{r.rock.name}</span>
                      <span class="rank-p">{Math.round(r.p * 100)} %</span>
                    </div>
                    <div class="bar"><i style={{ width: `${Math.max(2, r.p * 100)}%` }} /></div>
                    <Reasons r={r} hasPrior={!!prior} />
                  </button>
                </li>
              ))}
            </ol>
            {saving ? (
              <SaveForm
                ranked={ranked} pos={pos} ctx={ctx} session={session}
                onDone={(saved) => { setSaving(false); if (saved) { onSaved(); reset(); } }}
              />
            ) : <button class="btn wide" onClick={() => setSaving(true)}>Als Fund speichern</button>}
          </>
        )}
      </section>
      <p class="fineprint">Die Einschätzung ersetzt keine Bestimmung durch Fachleute. Grundlage der Karte ist der Maßstab 1:1 Mio., kleine Vorkommen fehlen darin.</p>
    </div>
  );
}

function Geologie({ ctx }: { ctx: GeoContext }) {
  if (!ctx.samples.length) return null;
  const kind = ctx.centerKind;
  const others = ctx.samples.filter((s) => s.unit !== ctx.center && unitKind(s.unit) === 'fels').slice(0, 3);
  return (
    <div class="geo">
      {ctx.center && (
        <p class="geo-main">
          <i class="swatch" style={{ background: ctx.center.color }} />
          <span><strong>{unitLabel(ctx.center)}</strong>{ctx.center.age && <span class="muted"> · {ageLabel(ctx.center.age)}</span>}</span>
        </p>
      )}
      {!ctx.center && <p class="note">Die Karte hat an diesem Punkt eine Lücke. Es zählt das Gestein der Umgebung.</p>}
      {kind && KIND_NOTE[kind] && <p class="note">{KIND_NOTE[kind]}</p>}
      {others.length > 0 && (
        <p class="muted small">In der Umgebung: {others.map((s) => unitLabel(s.unit)).filter((v, i, a) => a.indexOf(v) === i).join(', ')}</p>
      )}
    </div>
  );
}

function Verdict({ ranked, suggestion, openTest }: { ranked: Ranked[]; suggestion: TestDef | null; openTest: (id: TestDef['id']) => void }) {
  const top = ranked[0];
  if (!top || top.p === 0) return <p class="note warn">Kein Eintrag passt zu allen Angaben. Bitte einen Test überprüfen.</p>;
  const sure = top.p >= 0.7;
  return (
    <div class={sure ? 'verdict sure' : 'verdict'}>
      <p>{sure ? <>Sehr wahrscheinlich <strong>{top.rock.name}</strong>.</> : top.p >= 0.4
        ? <>Am ehesten <strong>{top.rock.name}</strong>, aber noch nicht sicher.</>
        : <>Noch offen. Mehrere Gesteine kommen in Frage.</>}</p>
      {!sure && suggestion && (
        <button class="link" onClick={() => openTest(suggestion.id)}>Nächster Schritt: {suggestion.titel} prüfen<Icon name="rechts" size={16} /></button>
      )}
    </div>
  );
}

const TEST_NAME = Object.fromEntries(TESTS.map((t) => [t.id, t.titel]));

function Reasons({ r, hasPrior }: { r: Ranked; hasPrior: boolean }) {
  const chips: { text: string; tone: 'ok' | 'no' | '' }[] = [];
  if (hasPrior) {
    if (r.prior >= 0.6) chips.push({ text: 'laut Karte hier typisch', tone: 'ok' });
    else if (r.prior <= 0.12) chips.push({ text: 'laut Karte hier selten', tone: 'no' });
  }
  if (r.fotoRang != null && r.fotoRang <= 3) chips.push({ text: `Foto: Platz ${r.fotoRang}`, tone: 'ok' });
  if (r.passt.length) chips.push({ text: `${r.passt.map((t) => TEST_NAME[t]).join(', ')} passt`, tone: 'ok' });
  if (r.passtNicht.length) chips.push({ text: `${r.passtNicht.map((t) => TEST_NAME[t]).join(', ')} passt nicht`, tone: 'no' });
  if (!chips.length) return null;
  return <div class="reasons">{chips.map((c) => <span key={c.text} class={`reason ${c.tone}`}>{c.text}</span>)}</div>;
}

function SaveForm({ ranked, pos, ctx, session, onDone }: {
  ranked: Ranked[]; pos: Position | null; ctx: GeoContext | null; session: Session; onDone: (saved: boolean) => void;
}) {
  const options = ranked.slice(0, 5).filter((r) => r.p > 0);
  const [choice, setChoice] = useState(options[0]?.rock.id ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true); setError('');
    try {
      await saveFind({
        id: crypto.randomUUID(), ts: Date.now(),
        lon: pos?.lon ?? null, lat: pos?.lat ?? null, acc: pos?.acc ?? null,
        einheit: ctx?.center ? unitLabel(ctx.center) : '',
        gewaehlt: choice, top: options.map((r) => ({ id: r.rock.id, p: r.p })),
        answers: session.answers, notiz: note.trim(), foto: session.foto,
      });
      onDone(true);
    } catch {
      setError('Speichern fehlgeschlagen. Ist der Gerätespeicher voll?');
      setBusy(false);
    }
  }

  return (
    <div class="save">
      <label>Bestimmt als
        <select value={choice} onChange={(e) => setChoice(e.currentTarget.value)}>
          {options.map((r) => <option key={r.rock.id} value={r.rock.id}>{r.rock.name}</option>)}
        </select>
      </label>
      <label>Notiz
        <textarea rows={2} value={note} placeholder="Fundstelle, Besonderheiten" onInput={(e) => setNote(e.currentTarget.value)} />
      </label>
      {error && <p class="note warn">{error}</p>}
      <div class="row">
        <button class="btn" onClick={save} disabled={busy || !choice}>Speichern</button>
        <button class="btn ghost" onClick={() => onDone(false)} disabled={busy}>Abbrechen</button>
      </div>
    </div>
  );
}
