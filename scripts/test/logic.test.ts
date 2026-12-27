import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { lonLatToTile, tileBounds, pointInRings, priors, unitKind, matchUnit, unitLabel, ageLabel, tilesForBBox, type Rock, type Unit, type GeoContext } from '../../src/lib/geo.ts';
import { storyAt, ageRange, eraOf } from '../../src/lib/story.ts';
import { TESTS, rank, nextTest, likelihood, type Evidence } from '../../src/lib/score.ts';

const rocks: Rock[] = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../src/data/rocks.json'), 'utf8'));
const byId = (id: string) => rocks.find((r) => r.id === id)!;
const unit = (lith: string, cls = '', typ = '', name = ''): Unit => ({ mapId: Math.random(), name, lith, descrip: '', age: '', cls, typ, color: '#fff', source: '', ageTop: 0, ageBottom: 0 });
const ctxOf = (u: Unit, around: Unit[] = []): GeoContext => ({ samples: [{ unit: u, w: 1 }, ...around.map((x) => ({ unit: x, w: 0.3 }))], center: u, centerKind: unitKind(u), covered: true });
const top = (ev: Partial<Evidence>, n = 3) => rank(rocks, { prior: null, foto: null, answers: {}, art: 'egal', ...ev }).slice(0, n).map((r) => r.rock.id);

test('Kachelrechnung: Zugspitze liegt in 10/543/358', () => {
  const t = lonLatToTile(10.98, 47.42, 10);
  assert.deepEqual([t.x, t.y], [543, 358]);
  const [w, s, e, n] = tileBounds(543, 358, 10);
  assert.ok(w < 10.98 && 10.98 < e && s < 47.42 && 47.42 < n);
  assert.equal(tilesForBBox([10.85, 47.33, 11.3, 47.5], 10, 10).length, 3);
});

test('Punkt in Polygon beachtet Löcher', () => {
  const sq = (a: number, b: number) => [{ x: a, y: a }, { x: b, y: a }, { x: b, y: b }, { x: a, y: b }, { x: a, y: a }];
  assert.equal(pointInRings(1, 1, [sq(0, 10), sq(4, 6)]), true);
  assert.equal(pointInRings(5, 5, [sq(0, 10), sq(4, 6)]), false);
  assert.equal(pointInRings(11, 5, [sq(0, 10)]), false);
});

test('Datenbank ist in sich stimmig', () => {
  const ids = new Set(rocks.map((r) => r.id));
  assert.equal(ids.size, rocks.length);
  for (const r of rocks) {
    assert.ok(r.haerte[0] <= r.haerte[1], r.id);
    for (const v of r.vw) assert.ok(ids.has(v.id), `${r.id} verweist auf unbekanntes ${v.id}`);
    for (const t of TESTS) {
      const table = r[t.id as keyof Rock] as Record<string, number> | undefined;
      if (t.id === 'haerte' || !table) continue;
      for (const k of Object.keys(table)) assert.ok(t.optionen.some((o) => o.v === k), `${r.id}.${t.id}: unbekannter Wert ${k}`);
    }
  }
});

test('Einheiten werden als Fels, Lockermaterial oder Schutt erkannt', () => {
  assert.equal(unitKind(unit('limestone')), 'fels');
  assert.equal(unitKind(unit('Loamy gravel, sand, silt, blocks (moraine)')), 'locker');
  assert.equal(unitKind(unit('Blocks, coarse gravel, sand (scree)')), 'schutt');
  assert.equal(unitKind(unit('Ice, snow')), 'leer');
  assert.equal(unitKind(unit('clay [5.0%..50.0%]; impure Carbonate [50.0%..95.0%]; limestone [5.0%..50.0%]; sand [5.0%..50.0%]')), 'fels');
  assert.equal(unitKind(unit('sandstone')), 'fels');
});

test('Karte gewichtet passende Gesteine höher', () => {
  const kalk = unit('limestone', 'sedimentary', 'carbonate');
  assert.ok(matchUnit(byId('kalkstein'), kalk) > matchUnit(byId('dolomit'), kalk));
  assert.ok(matchUnit(byId('dolomit'), kalk) > matchUnit(byId('granit'), kalk));
  const p = priors(rocks, ctxOf(kalk));
  assert.equal(top({ prior: p }, 1)[0], 'kalkstein');
  const buendner = unit('Major:{phyllite}, Minor{serpentinite,quartzite,carbonates, consolidated}', 'metamorphic', 'metasedimentary', 'Bündner Schiefer (Schistes Lustrés)');
  const pb = priors(rocks, ctxOf(buendner));
  assert.ok(pb[rocks.indexOf(byId('kalkglimmerschiefer'))] >= 0.8);
  assert.ok(pb[rocks.indexOf(byId('phyllit'))] > pb[rocks.indexOf(byId('serpentinit'))]);
  assert.ok(pb[rocks.indexOf(byId('serpentinit'))] > pb[rocks.indexOf(byId('kalkstein'))]);
});

test('Moräne schließt kaum etwas aus, Hangschutt folgt den Wänden', () => {
  const kalk = unit('limestone', 'sedimentary', 'carbonate');
  const i = rocks.indexOf(byId('granit'));
  const aufFels = priors(rocks, ctxOf(kalk))[i];
  const aufMoraene = priors(rocks, ctxOf(unit('Loamy gravel, sand, silt, blocks (moraine)', 'sedimentary', 'siliciclastic'), [kalk]))[i];
  const aufSchutt = priors(rocks, ctxOf(unit('Blocks, coarse gravel, sand (scree)', 'sedimentary', 'siliciclastic'), [kalk]))[i];
  assert.ok(aufMoraene > aufSchutt && aufSchutt > aufFels, `${aufMoraene} > ${aufSchutt} > ${aufFels}`);
});

test('Feldtests trennen typische Verwechslungen', () => {
  assert.equal(top({ answers: { hcl: 'stark', haerte: 'leicht', korn: 'dicht', gefuege: 'massig', farbe: 'grau' }, art: 'gestein' }, 1)[0], 'kalkstein');
  assert.equal(top({ answers: { hcl: 'stark', korn: 'grob', farbe: 'hell' }, art: 'gestein' }, 1)[0], 'marmor');
  assert.equal(top({ answers: { hcl: 'keine', haerte: 'glas', farbe: 'hell', korn: 'fein', gefuege: 'massig' }, art: 'gestein' }, 1)[0], 'quarzit');
  assert.equal(top({ answers: { haerte: 'glas', gefuege: 'massig', korn: 'grob', farbe: 'bunt', hcl: 'keine' }, art: 'gestein' }, 1)[0], 'granit');
  assert.ok(top({ answers: { gefuege: 'schiefrig', korn: 'grob', hcl: 'keine', farbe: 'grau' }, art: 'gestein' }, 2).includes('glimmerschiefer'));
  assert.equal(top({ answers: { magnet: 'ja', strich: 'schwarz' }, art: 'mineral' }, 1)[0], 'magnetit');
  assert.equal(top({ answers: { hcl: 'stark' }, art: 'mineral' }, 1)[0], 'calcit');
  assert.equal(top({ answers: { haerte: 'glas', spalt: 'keine', farbe: 'hell' }, art: 'mineral' }, 1)[0], 'bergkristall');
  assert.equal(top({ answers: { strich: 'rotbraun' }, art: 'mineral' }, 1)[0], 'haematit');
});

test('Härte: Nachbarbereich wird nur abgewertet, nicht ausgeschlossen', () => {
  assert.equal(likelihood(byId('kalkstein'), 'haerte', 'leicht'), 1);
  assert.ok(likelihood(byId('dolomit'), 'haerte', 'schwer') > 0.3);
  assert.ok(likelihood(byId('quarzit'), 'haerte', 'nagel') < 0.1);
});

test('Nächster Test: bei Kalk gegen Dolomit wird die Salzsäure empfohlen', () => {
  const dol = unit('dolomite [50.0%..95.0%]; limestone [5.0%..50.0%]', 'sedimentary', 'carbonate');
  const ev: Evidence = { prior: priors(rocks, ctxOf(dol)), foto: null, answers: { korn: 'dicht', gefuege: 'massig', farbe: 'grau', haerte: 'leicht' }, art: 'gestein' };
  const ranked = rank(rocks, ev);
  assert.deepEqual(ranked.slice(0, 2).map((r) => r.rock.id).sort(), ['dolomit', 'kalkstein']);
  assert.equal(nextTest(ranked, ev)?.test.id, 'hcl');
  assert.equal(nextTest(rank(rocks, { ...ev, answers: { ...ev.answers, hcl: 'schwach' } }), ev)?.test.id !== undefined, true);
  assert.equal(rank(rocks, { ...ev, answers: { ...ev.answers, hcl: 'schwach' } })[0].rock.id, 'dolomit');
});

test('Beschriftungen auf Deutsch', () => {
  assert.equal(unitLabel(unit('limestone')), 'Kalkstein');
  assert.equal(unitLabel(unit('Loamy gravel, sand, silt, blocks (moraine)')), 'Moräne');
  assert.equal(unitLabel(unit('gneiss and mica schist')), 'Glimmerschiefer');
  assert.equal(ageLabel('Late Triassic'), 'Obertrias');
  assert.equal(ageLabel('Mesozoic'), 'Mesozoikum');
});

test('Wissen: jeder Eintrag hat Entstehung, Aussage und Fakten', () => {
  const wissen = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../src/data/wissen.json'), 'utf8'));
  const rocks: Rock[] = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../src/data/rocks.json'), 'utf8'));
  for (const r of rocks) {
    const w = wissen[r.id];
    assert.ok(w, `Wissen fehlt: ${r.id}`);
    assert.ok(w.entstehung.length > 40 && w.zeigt.length > 40, r.id);
    assert.ok(w.fakten.length >= 2, r.id);
  }
  assert.equal(Object.keys(wissen).length, rocks.length);
});

test('Fundort-Geschichte: Alter und Zeitabschnitt aus der Karteneinheit', () => {
  const rocks: Rock[] = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../src/data/rocks.json'), 'utf8'));
  const by = (id: string) => rocks.find((r) => r.id === id)!;
  const kalk = { ...unit('limestone', 'sedimentary', 'carbonate'), age: 'Middle Triassic', ageTop: 237, ageBottom: 247 };
  const ctxKalk: GeoContext = { samples: [{ unit: kalk, w: 1 }], center: kalk, centerKind: 'fels', covered: true };
  assert.equal(ageRange(kalk), 'vor rund 247 bis 237 Millionen Jahren');
  assert.equal(eraOf(kalk)!.name, 'Trias');
  const s = storyAt(by('kalkstein'), ctxKalk)!;
  assert.equal(s.passt, 'ja');
  assert.match(s.ort, /247 bis 237/);
  assert.match(s.zeit, /Schelfmeer/);
  // Granit ist im Kalk nicht verzeichnet.
  assert.equal(storyAt(by('granit'), ctxKalk)!.passt, 'nein');
  // Moräne am Standpunkt, Granit in der Umgebung.
  const mor = { ...unit('moraine', 'sedimentary'), ageTop: 0, ageBottom: 0.1 };
  const gra = { ...unit('granite', 'plutonic', 'plutonic'), ageTop: 300, ageBottom: 320 };
  const ctxMor: GeoContext = { samples: [{ unit: mor, w: 1 }, { unit: gra, w: 0.3 }], center: mor, centerKind: 'locker', covered: true };
  const g = storyAt(by('granit'), ctxMor)!;
  assert.equal(g.passt, 'umgebung');
  assert.match(g.zeit, /variszisch/);
  const k = storyAt(by('kalkstein'), ctxMor)!;
  assert.equal(k.passt, 'nein');
  assert.match(k.ort, /Gletscher/);
  assert.equal(storyAt(by('granit'), null), null);
  // Weite Altersangaben werden nur dem Erdzeitalter zugeordnet, sehr weite gar nicht.
  assert.equal(eraOf({ ...kalk, ageTop: 66, ageBottom: 252 })!.name, 'Mesozoikum');
  assert.equal(eraOf({ ...kalk, ageTop: 2, ageBottom: 540 }), null);
});
