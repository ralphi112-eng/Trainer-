# Trainer

Web-App zur Vorbereitung auf Triathlon und Hyrox: Trainings planen, festhalten, vergleichen und auswerten, Wochenziele und Wettkampfziele verfolgen. Gemacht für das iPhone. Alle Daten bleiben auf dem Gerät, hier liegt nur die leere App.

## Auf das iPhone bringen

1. Die Adresse der App in Safari öffnen.
2. Auf „Teilen“ tippen (je nach iOS-Version hinter „…“), dann auf „Zum Home-Bildschirm“ und „Hinzufügen“.
3. Die App vom Home-Bildschirm starten und erst dort Trainings eintragen. Safari und die abgelegte App haben getrennte Daten.

`test.html` ist die Testfassung mit Beispieldaten und eigenem Speicher.

## Aufbau

Reines HTML, CSS und JavaScript, ohne Zusatzbibliotheken und ohne Server.

| Datei | Aufgabe |
|---|---|
| `logik.js` | Rechnen und Prüfen, ohne Oberfläche |
| `speicher.js` | Lokaler Speicher (`localStorage`) |
| `app.js`, `app.css`, `index.html` | Oberfläche |
| `sw.js` | Start ohne Internet |
| `werkzeug/testfassung.js` | Baut `test.html` |

## Testen und ausliefern

```
node --test tests/*.test.js      # braucht Playwright mit Chromium
node werkzeug/testfassung.js
```

Bei jeder Auslieferung: `VERSION` in `app.js` und `FASSUNG` in `sw.js` erhöhen, `test.html` neu bauen, [Änderungsprotokoll](Aenderungsprotokoll.md) ergänzen.
