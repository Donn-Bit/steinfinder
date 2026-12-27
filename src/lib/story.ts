// Entstehungsgeschichte mit Bezug zum Fundort: Welche Einheit der Karte passt zum Gestein,
// wie alt ist sie, und was geschah damals im Alpenraum?
import { matchUnit, unitKind, unitLabel, ageLabel, type GeoContext, type Rock, type Unit } from './geo.ts';

interface Era {
  name: string;
  von: number; // Mio. Jahre vor heute, jüngere Grenze
  bis: number;
  sediment: string;
  magmatit: string;
  metamorphit: string;
}

// Erdgeschichte des Alpenraums in Kurzform, je Gesteinsklasse formuliert.
export const ERAS: Era[] = [
  {
    name: 'Quartär', von: 0, bis: 2.6,
    sediment: 'In dieser Zeit lagen die Alpen mehrfach unter Eis. Gletscher schürften die Täler aus und hinterließen Moränen, Schmelzwasser schüttete Schotter auf.',
    magmatit: 'So junge magmatische Gesteine gibt es in den Alpen kaum. Vermutlich wurde das Stück in der Eiszeit hierher verfrachtet.',
    metamorphit: 'So jung kann die Umwandlung nicht sein. Vermutlich wurde das Stück in der Eiszeit hierher verfrachtet.',
  },
  {
    name: 'Neogen', von: 2.6, bis: 23,
    sediment: 'Damals wurden die Alpen kräftig gehoben und zugleich abgetragen. Flüsse schütteten den Schutt als Molasse ins Vorland.',
    magmatit: 'In dieser Zeit hob sich das Gebirge; Vulkanismus gab es nur am Alpenrand, etwa in der Steiermark und im Hegau.',
    metamorphit: 'In dieser Zeit stiegen die tief versenkten Gesteine wieder auf und kühlten ab. In aufreißenden Klüften wuchsen die alpinen Kristalle.',
  },
  {
    name: 'Paläogen', von: 23, bis: 66,
    sediment: 'Damals stießen Europa und die Adriatische Platte zusammen. Vor der wachsenden Gebirgsfront lagerten sich in tiefen Meeresrinnen Flysch und später Molasse ab.',
    magmatit: 'Während der Kollision von Europa und Adria schmolz Kruste in der Tiefe auf. Entlang der Periadriatischen Naht drangen vor 42 bis 30 Millionen Jahren Tonalite und Granite ein.',
    metamorphit: 'Das ist die Hauptphase der Alpenbildung: Gesteinsdecken wurden übereinandergestapelt, tief versenkt und vor rund 40 bis 30 Millionen Jahren am stärksten umgewandelt.',
  },
  {
    name: 'Kreide', von: 66, bis: 145,
    sediment: 'Damals begann sich der Ozean zwischen Europa und Adria zu schließen. In tiefen Becken sammelten sich Mergel und Sandsteine, im Ostalpin hob sich bereits ein erstes Gebirge.',
    magmatit: 'In der Kreidezeit schloss sich der Ozean zwischen Europa und Adria; Reste seines Bodens wurden dabei in das Gebirge eingebaut.',
    metamorphit: 'In der Kreidezeit, vor rund 100 bis 90 Millionen Jahren, erfasste eine erste Gebirgsbildung die Ostalpen. Dabei entstanden unter anderem die Eklogite der Koralpe.',
  },
  {
    name: 'Jura', von: 145, bis: 201,
    sediment: 'Damals zerbrach der Großkontinent Pangäa. Zwischen Europa und Adria öffnete sich der Penninische Ozean, der Meeresboden sank ab: Aus Flachmeer wurde Tiefsee mit Rotkalk und Radiolarit.',
    magmatit: 'Im Jura riss der Penninische Ozean auf. An seinem Rücken stieg basaltische Schmelze auf und bildete neue Ozeankruste aus Basalt und Gabbro über Mantelgestein.',
    metamorphit: 'Das Ausgangsgestein stammt aus der Zeit, als sich der Penninische Ozean öffnete. Umgewandelt wurde es später, als dieser Ozean bei der Alpenbildung wieder verschwand.',
  },
  {
    name: 'Trias', von: 201, bis: 252,
    sediment: 'Damals lag hier ein warmes, flaches Schelfmeer am Rand der Tethys, etwa auf der Breite der heutigen Sahara. Riffe und Lagunen bauten über Jahrmillionen mächtige Kalk- und Dolomitplattformen auf.',
    magmatit: 'In der Trias brachen im flachen Tethysmeer örtlich Vulkane aus, vor allem im Gebiet der heutigen Dolomiten vor rund 240 bis 235 Millionen Jahren.',
    metamorphit: 'Das Ausgangsgestein lagerte sich im flachen Triasmeer ab. Umgewandelt wurde es erst bei der Alpenbildung.',
  },
  {
    name: 'Perm', von: 252, bis: 299,
    sediment: 'Damals herrschte Wüstenklima. Das ältere variszische Gebirge wurde abgetragen, sein roter Schutt sammelte sich in Senken, am Ende drang das Meer vor und hinterließ Salz und Gips.',
    magmatit: 'Im Perm dehnte sich die Kruste. Riesige Vulkanausbrüche förderten vor rund 285 bis 274 Millionen Jahren die Porphyre um Bozen, in der Tiefe erstarrten Granite und Pegmatite.',
    metamorphit: 'Im Perm wurde die Kruste gedehnt und von unten aufgeheizt. Viele Gesteine des Ostalpins wurden damals ein erstes Mal umgewandelt, bei der Alpenbildung dann erneut.',
  },
  {
    name: 'Karbon', von: 299, bis: 359,
    sediment: 'Damals entstand das variszische Gebirge, ein Vorgänger der Alpen. In seinen Senken wuchsen Sumpfwälder, aus denen örtlich Kohle wurde.',
    magmatit: 'Das ist die Zeit der variszischen Gebirgsbildung. In ihrer Spätphase, vor rund 330 bis 300 Millionen Jahren, drangen die großen Granite von Aar-, Gotthard- und Mont-Blanc-Massiv und der Hohen Tauern ein.',
    metamorphit: 'Diese Umwandlung gehört vermutlich zur variszischen Gebirgsbildung vor rund 340 bis 320 Millionen Jahren. Bei der Alpenbildung wurde das Gestein meist ein zweites Mal überprägt.',
  },
  {
    name: 'Altpaläozoikum', von: 359, bis: 539,
    sediment: 'Diese Schichten sind älter als jedes Gebirge der Alpen. Sie lagerten sich in Meeren am Nordrand des Urkontinents Gondwana ab und wurden seither zweimal von Gebirgsbildungen erfasst.',
    magmatit: 'Das Gestein gehört zum alten Sockel der Alpen und entstand lange vor ihnen am Rand des Urkontinents Gondwana.',
    metamorphit: 'Das Ausgangsgestein gehört zum alten Sockel der Alpen. Es wurde bei der variszischen und meist nochmals bei der alpinen Gebirgsbildung umgewandelt.',
  },
  {
    name: 'Präkambrium', von: 539, bis: 4600,
    sediment: 'Das wären die ältesten Ablagerungen der Alpen, entstanden lange vor den ersten Tieren mit Schalen.',
    magmatit: 'Das Gestein gehört zum ältesten Grundgebirge der Alpen.',
    metamorphit: 'Das Ausgangsgestein gehört zum ältesten Grundgebirge der Alpen und hat mehrere Gebirgsbildungen durchlaufen.',
  },
];

// Für grobe Altersangaben der Karte ("Mesozoikum"), die mehrere Zeitabschnitte umfassen.
export const BROAD: Era[] = [
  {
    name: 'Känozoikum', von: 0, bis: 66,
    sediment: 'In der Erdneuzeit wuchsen die Alpen in die Höhe. Ihr Abtragungsschutt sammelte sich zuerst in Meeresrinnen vor der Gebirgsfront (Flysch), später im Vorland (Molasse).',
    magmatit: 'In der Erdneuzeit stießen Europa und Adria zusammen. Dabei schmolz Kruste auf; entlang der Periadriatischen Naht drangen vor 42 bis 30 Millionen Jahren Tonalite und Granite ein.',
    metamorphit: 'In der Erdneuzeit entstanden die Alpen: Gesteinsdecken wurden gestapelt, tief versenkt und vor rund 40 bis 30 Millionen Jahren am stärksten umgewandelt.',
  },
  {
    name: 'Mesozoikum', von: 66, bis: 252,
    sediment: 'Im Erdmittelalter lag der Alpenraum fast durchgehend unter Wasser: zuerst ein flaches, warmes Schelfmeer mit Riffen (Trias), dann ein tiefer werdender Ozean zwischen Europa und Adria (Jura), der sich in der Kreidezeit wieder zu schließen begann.',
    magmatit: 'Im Erdmittelalter riss zwischen Europa und Adria der Penninische Ozean auf. An seinem Boden entstanden Basalt und Gabbro über Mantelgestein; Reste davon wurden später in die Alpen eingebaut.',
    metamorphit: 'Das Ausgangsgestein stammt aus dem Erdmittelalter, als zwischen Europa und Adria der Penninische Ozean lag. Als sich dieser Ozean schloss und die Alpen entstanden, wurde es versenkt und umgewandelt.',
  },
  {
    name: 'Paläozoikum', von: 252, bis: 539,
    sediment: 'Diese Schichten sind älter als die Alpen. Sie stammen aus dem Erdaltertum, als hier erst Meere am Rand des Urkontinents Gondwana lagen und später das variszische Gebirge entstand und wieder abgetragen wurde.',
    magmatit: 'Das Gestein gehört zum alten Sockel der Alpen. Die meisten dieser Schmelzen drangen während oder kurz nach der variszischen Gebirgsbildung vor rund 340 bis 270 Millionen Jahren ein.',
    metamorphit: 'Das Gestein gehört zum alten Grundgebirge. Es wurde bei der variszischen Gebirgsbildung umgewandelt und bei der Alpenbildung meist nochmals überprägt.',
  },
];

const fmtMa = (ma: number) => (ma >= 10 ? String(Math.round(ma)) : ma.toFixed(1).replace('.', ',').replace(/,0$/, ''));

export function ageRange(u: Unit): string {
  const a = u.ageTop, b = u.ageBottom;
  if (!b) return '';
  if (b < 0.02) return 'in den letzten 12 000 Jahren';
  if (!a || Math.abs(b - a) < 1) return `vor rund ${fmtMa(b)} Millionen Jahren`;
  return `vor rund ${fmtMa(b)} bis ${fmtMa(a)} Millionen Jahren`;
}

export function eraOf(u: Unit): Era | null {
  if (!u.ageBottom) return null;
  const mid = (u.ageTop + u.ageBottom) / 2;
  const width = u.ageBottom - u.ageTop;
  if (width <= 80) return ERAS.find((e) => mid >= e.von && mid < e.bis) ?? null;
  // Weite Altersangaben (z. B. "Mesozoikum") nur dem Erdzeitalter zuordnen.
  if (width <= 300) return BROAD.find((e) => mid >= e.von && mid < e.bis) ?? null;
  return null;
}

export interface Story {
  /** Passt das Gestein zu dem, was die Karte hier verzeichnet? */
  passt: 'ja' | 'umgebung' | 'nein' | 'unbekannt';
  ort: string; // Bezug zur Einheit der Karte
  zeit: string; // was damals geschah
  hinweis: string; // Einschränkung der Altersangabe
}

/** Kurzgeschichte des Gesteins am aktuellen Fundort. `null` ohne Standort oder Kartendaten. */
export function storyAt(rock: Rock, ctx: GeoContext | null): Story | null {
  if (!ctx || !ctx.samples.length) return null;
  const solid = ctx.samples.filter((s) => unitKind(s.unit) === 'fels');
  let best: { unit: Unit; m: number; w: number } | null = null;
  for (const s of solid) {
    const m = matchUnit(rock, s.unit);
    // Der eigene Standpunkt zählt bei gleicher Passung mehr als die Umgebung.
    if (!best || m * (1 + s.w) > best.m * (1 + best.w)) best = { unit: s.unit, m, w: s.w };
  }
  const here = ctx.center;
  const kind = ctx.centerKind;

  if (!best || best.m < 0.5) {
    const karte = here ? unitLabel(here) : solid[0] ? unitLabel(solid[0].unit) : 'kein Festgestein';
    let ort = `Die Karte verzeichnet hier ${karte}. ${rock.name} ist dort nicht eingetragen.`;
    if (kind === 'locker') ort += ' Im Lockermaterial ist das normal: Gletscher und Flüsse haben Gesteine aus dem ganzen Einzugsgebiet hierher getragen. Der Fund verrät dann, was talaufwärts ansteht.';
    else if (kind === 'schutt') ort += ' Das Stück stammt vermutlich aus einer Lage in den Wänden oberhalb, die für die Karte zu klein ist.';
    else ort += ' Mögliche Erklärungen: ein kleines Vorkommen, das die Karte im Maßstab 1:1 Mio. nicht zeigt, ein vom Gletscher verfrachteter Block oder ein von Menschen hergebrachter Stein.';
    return { passt: 'nein', ort, zeit: '', hinweis: '' };
  }

  const u = best.unit;
  const isHere = here != null && u.mapId === here.mapId;
  const range = ageRange(u);
  const alter = [ageLabel(u.age), range].filter(Boolean).join(', ');
  const label = unitLabel(u);
  const wo = isHere ? 'Am Fundort verzeichnet die Karte' : kind === 'locker' || kind === 'schutt' ? 'Im Fels der Umgebung verzeichnet die Karte' : 'In der nahen Umgebung verzeichnet die Karte';
  let ort = `${wo} ${label}${alter ? ` (${alter})` : ''}.`;
  if (rock.art === 'mineral') ort += ` In solchem Gestein kommt ${rock.name} typischerweise vor.`;
  else if (label.toLowerCase() !== rock.name.toLowerCase()) ort += ` ${rock.name} passt zu dieser Einheit.`;

  const era = eraOf(u);
  let zeit = '';
  if (rock.art === 'mineral') {
    zeit = era ? `Das Muttergestein stammt aus der Zeit ${era.name}. Das Mineral selbst kann deutlich jünger sein, wenn es erst bei der Umwandlung oder in einer Kluft gewachsen ist.` : '';
  } else if (era) {
    zeit = era[rock.klasse as 'sediment' | 'magmatit' | 'metamorphit'];
    if (rock.klasse === 'metamorphit' && u.cls !== 'metamorphic') zeit = era.sediment + ' Umgewandelt wurde das Gestein erst später bei der Gebirgsbildung.';
  } else if (u.ageBottom) {
    zeit = 'Die Karte gibt das Alter hier nur grob an, eine genauere Einordnung ist damit nicht möglich.';
  }
  const hinweis = rock.klasse === 'metamorphit' && era && u.cls === 'metamorphic'
    ? 'Bei umgewandelten Gesteinen nennt die Karte teils das Alter des Ausgangsgesteins, teils das der Umwandlung.'
    : '';
  return { passt: isHere ? 'ja' : 'umgebung', ort, zeit, hinweis };
}
