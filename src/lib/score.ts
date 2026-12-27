// Kombiniert Standort, Foto und Feldtests zu einer Rangliste und schlägt den nächsten Test vor.
import type { Rock } from './geo.ts';

export interface TestDef {
  id: 'hcl' | 'haerte' | 'gefuege' | 'korn' | 'farbe' | 'strich' | 'spalt' | 'magnet';
  titel: string;
  frage: string;
  anleitung: string;
  fuer: ('gestein' | 'mineral')[];
  optionen: { v: string; label: string }[];
}

export const TESTS: TestDef[] = [
  {
    id: 'haerte', titel: 'Härte', frage: 'Womit lässt sich der Stein ritzen?',
    anleitung: 'An einer frischen Bruchfläche ritzen und den Staub wegwischen: Bleibt eine Kerbe im Stein, oder ist es nur Metallabrieb vom Messer?',
    fuer: ['gestein', 'mineral'],
    optionen: [
      { v: 'nagel', label: 'Fingernagel ritzt' },
      { v: 'leicht', label: 'Messer ritzt leicht' },
      { v: 'schwer', label: 'Messer ritzt mit Mühe' },
      { v: 'glas', label: 'Ritzt Glas, Messer versagt' },
    ],
  },
  {
    id: 'hcl', titel: 'Salzsäure', frage: 'Was passiert mit einem Tropfen verdünnter Salzsäure (10 %)?',
    anleitung: 'Einen Tropfen auf eine frische Bruchfläche geben. Bei schwacher Reaktion zusätzlich etwas Pulver abschaben und dort testen. Essigessenz geht zur Not auch, reagiert aber träger.',
    fuer: ['gestein', 'mineral'],
    optionen: [
      { v: 'stark', label: 'Braust sofort kräftig' },
      { v: 'schwach', label: 'Schwach, erst am Pulver' },
      { v: 'keine', label: 'Keine Reaktion' },
    ],
  },
  {
    id: 'gefuege', titel: 'Gefüge', frage: 'Wie ist das Gestein aufgebaut?',
    anleitung: 'Auf Lagen und Spaltbarkeit achten: Lässt es sich in dünne Platten oder Blätter spalten, zeigt es nur Bänder, oder sieht es in jeder Richtung gleich aus?',
    fuer: ['gestein'],
    optionen: [
      { v: 'schiefrig', label: 'Schiefrig, spaltet dünn' },
      { v: 'lagig', label: 'Gebändert oder geschichtet' },
      { v: 'massig', label: 'Massig, richtungslos' },
    ],
  },
  {
    id: 'korn', titel: 'Korn', frage: 'Wie grob ist das Gestein?',
    anleitung: 'Mit der Lupe auf die frische Bruchfläche schauen.',
    fuer: ['gestein'],
    optionen: [
      { v: 'dicht', label: 'Dicht, keine Körner sichtbar' },
      { v: 'fein', label: 'Feinkörnig, unter 1 mm' },
      { v: 'grob', label: 'Kristalle über 1 mm' },
      { v: 'klasten', label: 'Gerölle oder Bruchstücke' },
    ],
  },
  {
    id: 'farbe', titel: 'Farbe', frage: 'Welche Farbe überwiegt auf der frischen Bruchfläche?',
    anleitung: 'Die Verwitterungsrinde täuscht oft. Immer die frisch angeschlagene Fläche beurteilen.',
    fuer: ['gestein', 'mineral'],
    optionen: [
      { v: 'hell', label: 'Weiß bis hell' },
      { v: 'grau', label: 'Grau' },
      { v: 'dunkel', label: 'Schwarz, dunkel' },
      { v: 'gruen', label: 'Grün' },
      { v: 'rotbraun', label: 'Rot, braun' },
      { v: 'gelb', label: 'Gelb, ocker' },
      { v: 'blauviolett', label: 'Blau, violett' },
      { v: 'bunt', label: 'Gesprenkelt, bunt' },
    ],
  },
  {
    id: 'strich', titel: 'Strichfarbe', frage: 'Welche Farbe hat der Strich auf unglasiertem Porzellan?',
    anleitung: 'Mit dem Mineral über eine Strichtafel oder die raue Unterseite einer Tasse reiben. Minerale härter als Porzellan hinterlassen keinen farbigen Strich: dann „weiß“ wählen.',
    fuer: ['mineral'],
    optionen: [
      { v: 'weiss', label: 'Weiß oder kein Strich' },
      { v: 'schwarz', label: 'Schwarz, grau' },
      { v: 'rotbraun', label: 'Rotbraun, kirschrot' },
      { v: 'gruenschwarz', label: 'Grünlich-schwarz' },
    ],
  },
  {
    id: 'spalt', titel: 'Spaltbarkeit', frage: 'Wie bricht das Mineral?',
    anleitung: 'Im Licht drehen: Blitzen ebene, parallele Flächen auf, oder ist der Bruch uneben und muschelig wie bei Glas?',
    fuer: ['mineral'],
    optionen: [
      { v: 'blaettrig', label: 'In dünne Blättchen' },
      { v: 'glatt', label: 'Ebene Spaltflächen' },
      { v: 'keine', label: 'Uneben, muschelig' },
    ],
  },
  {
    id: 'magnet', titel: 'Magnet', frage: 'Wird ein Magnet angezogen?',
    anleitung: 'Einen kleinen Magneten an einem Faden heranführen oder schauen, ob die Kompassnadel ausschlägt.',
    fuer: ['gestein', 'mineral'],
    optionen: [
      { v: 'ja', label: 'Ja' },
      { v: 'nein', label: 'Nein' },
    ],
  },
];

export type Answers = Partial<Record<TestDef['id'], string>>;
export type Art = 'gestein' | 'mineral' | 'egal';

const MISS = 0.06;
/** Grundhäufigkeit: Ein Kalkstein ist von vornherein wahrscheinlicher als ein Eklogit. */
const BASE: Record<number, number> = { 3: 1, 2: 0.7, 1: 0.4 };
const HARD_BINS: Record<string, [number, number]> = { nagel: [0, 2.5], leicht: [2.5, 4.2], schwer: [4.2, 5.6], glas: [5.6, 10] };

/** Wie plausibel ist eine Antwort, wenn es dieses Gestein ist (0..1)? */
export function likelihood(rock: Rock, test: TestDef['id'], answer: string): number {
  if (test === 'haerte') {
    const [lo, hi] = HARD_BINS[answer];
    const [a, b] = rock.haerte;
    if (b >= lo && a <= hi) return 1;
    const gap = a > hi ? a - hi : lo - b;
    return gap <= 0.5 ? 0.35 : MISS;
  }
  const table = rock[test];
  if (!table) return 0.5; // Merkmal für diesen Eintrag nicht erfasst: neutral
  return Math.max(MISS, table[answer] ?? 0);
}

export interface Ranked {
  rock: Rock;
  p: number;
  prior: number;
  foto: number | null;
  fotoRang: number | null;
  passt: TestDef['id'][];
  passtNicht: TestDef['id'][];
}

export interface Evidence {
  prior: number[] | null;
  foto: number[] | null; // Likelihood je Gestein aus dem Bildvergleich
  answers: Answers;
  art: Art;
}

export function rank(rocks: Rock[], ev: Evidence): Ranked[] {
  const fotoOrder = ev.foto ? ev.foto.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]) : null;
  const rows = rocks.map((rock, i) => {
    let s = BASE[rock.haeufig] * (ev.prior ? ev.prior[i] : 1);
    if (ev.foto) s *= ev.foto[i];
    const passt: TestDef['id'][] = [];
    const passtNicht: TestDef['id'][] = [];
    for (const t of TESTS) {
      const a = ev.answers[t.id];
      if (!a) continue;
      const l = likelihood(rock, t.id, a);
      s *= l;
      if (l >= 0.5 && rock[t.id]) passt.push(t.id);
      else if (l < 0.3) passtNicht.push(t.id);
    }
    if (ev.art !== 'egal' && rock.art !== ev.art) s = 0;
    return {
      rock, p: s, prior: ev.prior ? ev.prior[i] : 1,
      foto: ev.foto ? ev.foto[i] : null,
      fotoRang: fotoOrder ? fotoOrder.indexOf(i) + 1 : null,
      passt, passtNicht,
    };
  });
  const sum = rows.reduce((a, r) => a + r.p, 0) || 1;
  for (const r of rows) r.p /= sum;
  return rows.sort((a, b) => b.p - a.p);
}

const entropy = (ps: number[]) => -ps.reduce((a, p) => (p > 0 ? a + p * Math.log(p) : a), 0);

/** Der noch offene Test, der die aktuelle Rangliste voraussichtlich am stärksten klärt. */
export function nextTest(ranked: Ranked[], ev: Evidence): { test: TestDef; gain: number } | null {
  const live = ranked.filter((r) => r.p > 0.005);
  if (live.length < 2) return null;
  const base = entropy(live.map((r) => r.p));
  let best: { test: TestDef; gain: number } | null = null;
  for (const t of TESTS) {
    if (ev.answers[t.id]) continue;
    if (ev.art !== 'egal' && !t.fuer.includes(ev.art)) continue;
    // Tests, die für die führenden Kandidaten gar nicht erfasst sind, bringen nichts.
    if (live.slice(0, 5).every((r) => t.id !== 'haerte' && !r.rock[t.id])) continue;
    let expected = 0;
    for (const o of t.optionen) {
      // P(Antwort | Gestein), über die Optionen normiert
      const joint = live.map((r) => {
        const norm = t.optionen.reduce((a, x) => a + likelihood(r.rock, t.id, x.v), 0);
        return (r.p * likelihood(r.rock, t.id, o.v)) / norm;
      });
      const pAns = joint.reduce((a, b) => a + b, 0);
      if (pAns > 0) expected += pAns * entropy(joint.map((j) => j / pAns));
    }
    const gain = base - expected;
    if (!best || gain > best.gain) best = { test: t, gain };
  }
  return best && best.gain > 0.02 ? best : null;
}

/** Bildähnlichkeiten je Gestein in eine Likelihood umrechnen (z-Wert, dann exp). */
export function fotoLikelihood(scores: number[], beta: number): number[] {
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const sd = Math.sqrt(scores.reduce((a, b) => a + (b - mean) ** 2, 0) / scores.length) || 1;
  return scores.map((s) => Math.exp((beta * (s - mean)) / sd));
}
