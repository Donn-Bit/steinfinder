# Steinfinder

Web-App (PWA) fürs iPhone, mit der Hobbygeologen Gesteine und Minerale im Gelände bestimmen,
auch ohne Netz. Testgebiet sind die Alpen.

Die Einschätzung entsteht aus drei Quellen, die miteinander verrechnet werden:

1. **Standort.** Die geologische Karte sagt, welches Gestein am GPS-Punkt und in der Umgebung ansteht.
2. **Foto.** Ein Bildmodell auf dem Gerät vergleicht das Foto mit Referenzbildern.
3. **Feldtests.** Härte, Salzsäure, Gefüge, Korn, Farbe, Strich, Spaltbarkeit, Magnet.

Die App schlägt jeweils den Test vor, der die offenen Kandidaten am besten trennt.

## Entwickeln

```bash
npm install
npm run assets      # Bildmodell und WebAssembly-Laufzeit nach public/ holen (einmalig, ca. 60 MB)
npm run dev         # Entwicklungsserver
npm test            # Logiktests (Kartenabgleich, Bewertung, Datenbank)
npm run build       # Produktions-Build nach dist/
```

Standort und Kamera brauchen HTTPS. Zum Testen auf dem iPhone muss `dist/` deshalb auf einem
HTTPS-Server liegen (z. B. GitHub Pages); über die lokale IP im WLAN geht es nicht.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `src/data/rocks.json` | Gesteinsdatenbank: 49 Einträge mit Feldmerkmalen, Verwechslungen, Vorkommen |
| `src/lib/geo.ts` | Auswertung der Karteneinheiten, Vorab-Wahrscheinlichkeit je Gestein |
| `src/lib/tiles.ts` | Macrostrat-Vektorkacheln laden, in IndexedDB speichern, am Punkt abfragen |
| `src/lib/score.ts` | Feldtests, Rangliste, Vorschlag für den nächsten Test |
| `src/lib/embed.ts` | Bildvergleich mit MobileCLIP-S0 (ONNX, WebAssembly) |
| `src/views/` | Oberfläche: Bestimmen, Karte, Lexikon, Funde, Offline |
| `scripts/fetch-refs.mjs` | Kandidaten für Referenzbilder von Wikimedia Commons holen |
| `scripts/build-index.mjs` | Bilder aussortieren, Vektoren berechnen, Trefferquote messen |

## Datenbank erweitern

Einen Eintrag in `src/data/rocks.json` ergänzen, in `scripts/fetch-refs.mjs` Suchbegriffe eintragen, dann:

```bash
npm run refs:fetch -- <id>   # nur dieses Gestein laden
npm run refs:index           # Index neu bauen, schreibt die Messung nach .cache/eval.txt
```

`keys` verknüpft den Eintrag mit den englischen Gesteinsangaben der Karte (Teilwort und Gewicht).
`npm test` prüft, ob alle Merkmalswerte und Querverweise gültig sind.

Entstehung, Aussagekraft und Wissenswertes je Eintrag stehen in `src/data/wissen.json` (gleiche `id` wie in `rocks.json`).
Den Bezug zum Fundort (Alter der Karteneinheit, Ereignisse im Alpenraum) erzeugt `src/lib/story.ts`.

## Daten und Lizenzen

- Geologische Karte: [Macrostrat](https://macrostrat.org) (CC BY 4.0), in den Alpen überwiegend
  EGDI 1:1 Mio., dazu swisstopo 1:500 000. An Landesgrenzen gibt es Lücken und Sprünge.
- Referenzbilder: Wikimedia Commons (CC BY, CC BY-SA, gemeinfrei). Urheber und Lizenz stehen in
  `public/data/refs.json` und in der App unter jedem Bild.
- Bildmodell: MobileCLIP-S0 (Apple), ONNX-Fassung von Xenova.
- Grundkarte: OpenStreetMap, nur online.

Vor einer öffentlichen Veröffentlichung prüfen: Nutzungsbedingungen der EGDI-Daten und des
MobileCLIP-Modells, Kachelnutzung bei OpenStreetMap.

## Bekannte Grenzen

- Der Kartenmaßstab 1:1 Mio. zeigt nur große Einheiten. Die Karte grenzt ein, sie bestimmt nicht.
- Die Referenzbilder sind Sammlungsfotos. Bei verwitterten Feldfunden ist der Bildvergleich
  deutlich schwächer als die Messung in `.cache/eval.txt`.
- Offline gibt es keine Grundkarte, nur die geologischen Flächen.
