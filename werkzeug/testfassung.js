'use strict';
// Baut test.html: die ganze App in einer Datei, mit Beispieldaten und eigenem Speicher.
// Aufruf: node werkzeug/testfassung.js
const fs = require('node:fs');
const path = require('node:path');
const wurzel = path.join(__dirname, '..');
const lies = (f) => fs.readFileSync(path.join(wurzel, f), 'utf8');
const html = lies('index.html')
  .replace('<title>Trainer</title>', () => '<title>Trainer Testfassung</title>\n<meta name="claude:search" content="Testfassung einer Triathlon-App auf Deutsch mit Beispieldaten. Trainings eintragen, planen, abhaken und vergleichen, Wochenziele und Wettkampfziel verfolgen. Für iPhone-Größe gestaltet, mit Feedback-Knopf.">')
  .replace(/<link rel="(manifest|apple-touch-icon|icon)"[^>]*>\n/g, '')
  .replace(/<link rel="stylesheet" href="([^"]+)">/, (_, f) => `<style>\n${lies(f)}</style>`)
  .replace('<script src="logik.js">', () => '<script>window.TRAINER_TEST = true;</script>\n<script src="logik.js">')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n${lies(f)}</script>`);
fs.writeFileSync(path.join(wurzel, 'test.html'), html);
