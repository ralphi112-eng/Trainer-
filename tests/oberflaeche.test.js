'use strict';
// Prüft die Abnahmen aus der Gesamtliste im Browser. Braucht Playwright mit Chromium.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const WURZEL = path.join(__dirname, '..');
const ART = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
let server, browser, url;
const JETZT = new Date('2026-12-23T10:00:00');

test.before(async () => {
  server = http.createServer((q, a) => {
    const f = path.join(WURZEL, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
    if (!fs.existsSync(f)) { a.writeHead(404).end(); return; }
    a.writeHead(200, { 'content-type': ART[f.split('.').pop()] }).end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, r));
  url = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser.close(); server.closeAllConnections(); server.close(); });

async function start(opt = {}) {
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const ctx = await browser.newContext({ ...iphone, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block', ...opt });
  const p = await ctx.newPage();
  p.fehler = [];
  p.on('pageerror', (e) => p.fehler.push(e.message));
  await p.clock.install({ time: JETZT });
  await p.goto(url);
  return p;
}
const zeit = async (p, n, h, m, s) => { await p.fill(`#${n}-h`, h); await p.fill(`#${n}-m`, m); await p.fill(`#${n}-s`, s); };
const fertig = async (p, ziel) => { await p.waitForURL(ziel); await p.waitForSelector('#formular', { state: 'detached' }); };
const speichern = (p) => p.click('#formular button.haupt');
async function neu(p, sport, datum, felder, modus = 'ist') {
  await p.goto(`${url}#neu`);
  await p.check(`[name=modus][value=${modus}]`);
  await p.check(`[name=sport][value=${sport}]`);
  await p.fill('#datum', datum);
  for (const [k, v] of Object.entries(felder)) if (Array.isArray(v)) await zeit(p, k, ...v); else await p.fill(`#${k}`, v);
  await speichern(p);
  await fertig(p, /#training-/);
  return p.url().split('-').pop();
}
const text = (p, s = '#ansicht') => p.locator(s).innerText().then((t) => t.replace(/\u00a0/g, ' '));
const gelb = (p, n) => p.locator(`[data-feld="${n}"] input`).first().evaluate((e) => getComputedStyle(e).backgroundColor === 'rgb(255, 232, 115)');

test('A1/A3: anlegen, Pflichtfelder, Tempo, Smiley, ändern, neu öffnen, löschen', async () => {
  const p = await start();
  await p.goto(`${url}#neu`);
  await p.check('[name=sport][value=lauf]');
  assert.equal(await gelb(p, 'distKm'), true);
  await speichern(p);
  assert.equal(await p.evaluate(() => Speicher.daten.trainings.length), 0);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'distKm');
  await p.fill('#distKm', '10');
  assert.equal(await gelb(p, 'distKm'), false);
  await zeit(p, 'dauer', '', '50', '');
  await p.click('.smileys button:nth-child(4)');
  await speichern(p);
  await fertig(p, /#training-/);
  assert.match(await text(p), /5:00 min\/km/);
  assert.match(await text(p), /🙂/);
  await p.click('text=Ändern');
  await p.fill('#distKm', '12,5');
  await speichern(p);
  await fertig(p, /#training-/);
  await p.reload();
  assert.match(await text(p), /12,5 km/);
  await p.click('text=Löschen');
  await p.click('#frage button[value=nein]');
  assert.equal(await p.evaluate(() => Speicher.daten.trainings.length), 1);
  await p.click('.weg');
  await p.click('#frage-ja');
  await fertig(p, /#trainings/);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage['trainer.daten']).trainings.length), 0);
  assert.deepEqual(p.fehler, []);
});

test('A2/A8: Verlauf und direkter Vergleich je Sportart, Koppeltraining gekennzeichnet', async () => {
  const p = await start();
  await neu(p, 'lauf', '2026-12-10', { distKm: '10', dauer: ['', '50', ''], puls: '150' });
  await neu(p, 'lauf', '2026-12-01', { distKm: '5', dauer: ['', '30', ''] });
  await neu(p, 'rad', '2026-12-11', { distKm: '77', dauer: ['2', '', ''] });
  await neu(p, 'koppel', '2026-12-12', { radKm: '20', radDauer: ['', '40', ''], wechsel: ['', '2', '10'], laufKm: '4', laufDauer: ['', '22', ''] });
  const eins = await text(p);
  assert.match(eins, /Rad: Distanz\s+20 km/); assert.match(eins, /Wechselzeit\s+2:10/); assert.match(eins, /Laufen: Distanz\s+4 km/);
  await p.goto(`${url}#vergleich`);
  await p.check('[name=v-sport][value=lauf]');
  const zeilen = await p.locator('.liste li').allInnerTexts();
  assert.equal(zeilen.length, 3);
  assert.match(zeilen[0], /01\.12\.2026/); assert.match(zeilen[1], /10\.12\.2026/); assert.match(zeilen[2], /Koppeltraining/);
  assert.equal(await p.locator('.punkt').count(), 3);
  const id = (i) => p.evaluate((n) => Logik.vergleichsliste(Speicher.daten.trainings, 'lauf')[n].id, i);
  await p.selectOption('#v-a', await id(0));
  await p.selectOption('#v-b', await id(1));
  const tab = await text(p, '#v-tabelle');
  assert.match(tab, /Distanz\s+5 km\s+10 km/); assert.match(tab, /Puls\s+fehlt\s+150/); assert.match(tab, /Tempo\s+6:00 min\/km\s+5:00 min\/km/);
  await p.selectOption('#v-wert', 'puls');
  assert.match(await text(p, '.verlauf'), /Bei 2 Trainings fehlt/);
  await p.check('[name=v-sport][value=rad]');
  assert.equal(await p.locator('.liste li').count(), 2);
  assert.deepEqual(p.fehler, []);
});

test('A5/A9: Wochenziele, Wettkampf, nötiges Tempo, Startseite', async () => {
  const p = await start();
  await p.goto(`${url}#wochenziele`);
  await p.fill('#z-rad', '80');
  await speichern(p);
  await fertig(p, /#ziele/);
  await neu(p, 'rad', '2026-12-22', { distKm: '30,5', dauer: ['1', '', ''] });
  await neu(p, 'kraft', '2026-12-22', { dauer: ['', '40', ''] });
  await neu(p, 'lauf', '2026-12-15', { distKm: '8', dauer: ['', '44', ''] });
  await neu(p, 'schwimmen', '2026-12-25', { distM: '1.500' }, 'plan');
  await p.goto(`${url}#wettkampf`);
  assert.equal(await gelb(p, 'w-datum'), true);
  await p.fill('#w-datum', '2027-01-02');
  await p.fill('#w-schwimmen', '1500'); await zeit(p, 'w-schwimmen-zeit', '', '33', '');
  await p.fill('#w-rad', '40'); await zeit(p, 'w-rad-zeit', '1', '20', '');
  await p.fill('#w-lauf', '10'); await zeit(p, 'w-lauf-zeit', '', '50', '');
  await zeit(p, 'w-wechsel', '', '5', '');
  assert.match(await text(p, '#w-gesamt'), /2:48:00/);
  await speichern(p);
  await fertig(p, /#ziele/);
  assert.match(await text(p, '#ziel-gesamt'), /2:48:00/);
  const lauf = await text(p, '#ziel-lauf');
  assert.match(lauf, /5:00 min\/km/); assert.match(lauf, /5:30 min\/km/); assert.match(lauf, /0:30 min\/km langsamer/);
  await p.goto(url);
  const s = await text(p);
  assert.match(s, /10\s*Tage bis/); assert.match(s, /30,5 km von 80 km/); assert.match(s, /erledigt/); assert.match(s, /geplant/);
  assert.match(s, /Laufen\s*0 km/);
  assert.deepEqual(p.fehler, []);
});

test('A6: planen, abhaken, Plan und Ergebnis, offen am Folgetag, verschieben', async () => {
  const p = await start();
  const a = await neu(p, 'lauf', '2026-12-23', { distKm: '8', dauer: ['', '45', ''] }, 'plan');
  await p.click('text=Abhaken');
  assert.equal(await p.inputValue('#distKm'), '8');
  assert.equal(await p.inputValue('#dauer-m'), '45');
  await p.fill('#dauer-m', '43');
  await speichern(p);
  await fertig(p, `**/#training-${a}`);
  assert.match(await text(p), /Dauer\s+45:00 Min\.\s+43:00 Min\./);
  const b = await neu(p, 'rad', '2026-12-23', { distKm: '30' }, 'plan');
  await p.goto(`${url}#abhaken-${b}`);
  assert.equal(await gelb(p, 'dauer'), true);
  await speichern(p);
  assert.match(p.url(), /abhaken/);
  await p.clock.setSystemTime(new Date('2026-12-29T09:00:00'));
  await p.goto(url); await p.reload();
  assert.match(await text(p), /Noch offen von früher[\s\S]*Rad[\s\S]*offen[\s\S]*30 km[\s\S]*Abhaken/);
  await p.goto(`${url}#aendern-${b}`);
  await p.fill('#datum', '2026-12-30');
  await speichern(p);
  await fertig(p, /#training-/);
  assert.deepEqual(await p.evaluate((i) => { const t = Speicher.daten.trainings.find((x) => x.id === i); return [t.datum, t.ist]; }, b), ['2026-12-30', null]);
  assert.deepEqual(p.fehler, []);
});

test('A7: sichern, Hinweis, wiederherstellen mit Rückfrage', async () => {
  const p = await start();
  await neu(p, 'lauf', '2026-12-22', { distKm: '8', dauer: ['', '45', ''], notiz: 'gut' });
  const hinweis = async (tag) => { await p.clock.setSystemTime(new Date(`${tag}T10:00:00`)); await p.goto(url); await p.reload(); return p.locator('#sicherung-alt').count(); };
  assert.equal(await hinweis('2026-12-29'), 0);
  assert.equal(await hinweis('2026-12-31'), 1);
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#sicherung-alt button')]);
  const datei = await d.path(), inhalt = fs.readFileSync(datei);
  assert.equal(d.suggestedFilename(), 'trainer-sicherung-2026-12-31.json');
  assert.equal(await hinweis('2027-01-20'), 0);
  await neu(p, 'kraft', '2027-01-20', { dauer: ['', '20', ''] });
  assert.equal(await hinweis('2027-01-20'), 1);
  await p.goto(`${url}#mehr`);
  const laden = (buffer) => p.setInputFiles('#datei', { name: 's.json', mimeType: 'application/json', buffer });
  await laden(Buffer.from('{}'));
  await p.waitForSelector('text=keine Trainer-Sicherung');
  await laden(inhalt);
  await p.click('#frage button[value=nein]');
  assert.equal(await p.evaluate(() => Speicher.daten.trainings.length), 2);
  await laden(inhalt);
  await p.click('#frage-ja');
  await fertig(p, /#woche/);
  assert.deepEqual(await p.evaluate(() => JSON.parse(JSON.stringify(Speicher.daten.trainings))), JSON.parse(inhalt).trainings);
  assert.deepEqual(p.fehler, []);
});

test('A7: abgebrochenes Teilen gilt nicht als Sicherung', async () => {
  const p = await start();
  await p.evaluate(() => { navigator.canShare = () => true; navigator.share = () => Promise.reject(new DOMException('', 'AbortError')); });
  await p.click('#leiste a:last-child');
  await p.click('[data-tun=sichern]');
  await p.waitForSelector('text=Nicht gesichert');
  assert.equal(await p.evaluate(() => Speicher.daten.meta.gesichert), null);
});

test('A10: startet ohne Netz, anderes Gerät zeigt keine Trainings', async () => {
  const p = await start({ serviceWorkers: 'allow' });
  await neu(p, 'dehnen', '2026-12-22', { dauer: ['', '15', ''] });
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.context().setOffline(true);
  await p.goto(`${url}#trainings`); await p.reload();
  assert.match(await text(p), /Dehnen/);
  const q = await start();
  await q.goto(`${url}#trainings`);
  assert.match(await text(q), /Noch keine Trainings/);
});

test('Bedienung nur mit Tastatur: Kraft eintragen', async () => {
  const p = await start({ isMobile: false, hasTouch: false });
  await p.goto(`${url}#neu`);
  const bis = async (sel) => { for (let i = 0; i < 40; i += 1) { if (await p.evaluate((s) => document.activeElement.matches(s), sel)) return; await p.keyboard.press('Tab'); } assert.fail(`${sel} nicht erreichbar`); };
  await bis('[name=sport]');
  await p.keyboard.press('Space');
  for (let i = 0; i < 4; i += 1) await p.keyboard.press('ArrowRight');
  await bis('#dauer-m');
  await p.keyboard.type('30');
  await bis('.smileys button');
  await p.keyboard.press('Space');
  await bis('#formular .haupt');
  await p.keyboard.press('Enter');
  await fertig(p, /#training-/);
  assert.match(await text(p), /Kraft[\s\S]*30:00 Min/);
});

test('Testfassung: Beispieldaten, eigener Speicher, Feedback', async () => {
  const p = await start({ permissions: ['clipboard-read', 'clipboard-write'] });
  await p.goto(`${url}test.html`);
  assert.match(await text(p), /Beispiel-Triathlon/);
  assert.equal(await p.evaluate(() => localStorage['trainer.daten'] ?? null), null);
  await p.click('#testleiste button');
  await p.fill('#feedback-text', 'Knopf zu klein');
  await p.evaluate(() => { navigator.share = undefined; });
  await p.click('#feedback-senden');
  await p.waitForSelector('text=Kopiert');
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /Version 5 \(Testfassung\)\nKnopf zu klein/);
  assert.deepEqual(p.fehler, []);
});

const gpx = (art, punkte) => Buffer.from(`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:ns3="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk>${art ? `<type>${art}</type>` : ''}<trkseg>${punkte}</trkseg></trk></gpx>`);
const punkte = (mitZeit = true) => Array.from({ length: 11 }, (_, i) => `<trkpt lat="${48 + i * 0.009}" lon="11"><ele>${500 + i * 5}</ele>${mitZeit ? `<time>2026-12-21T17:${String(i * 5).padStart(2, '0')}:00Z</time>` : ''}<extensions><ns3:TrackPointExtension><ns3:hr>${140 + i}</ns3:hr></ns3:TrackPointExtension></extensions></trkpt>`).join('');
const waehle = (p, buffer) => p.setInputFiles('#gpx-datei', { name: 'lauf.gpx', mimeType: 'application/octet-stream', buffer });

test('A4: GPX übernehmen, prüfen, speichern', async () => {
  const p = await start();
  await p.goto(`${url}#neu`);
  await waehle(p, Buffer.from('kein xml'));
  await p.waitForSelector('text=keine aufgezeichnete Strecke');
  await waehle(p, gpx('running', punkte()));
  await p.waitForSelector('text=Werte übernommen');
  assert.equal(await p.inputValue('#distKm'), '10,01');
  assert.equal(await p.inputValue('#datum'), '2026-12-21');
  assert.equal(await p.inputValue('#dauer-m'), '50');
  assert.equal(await p.inputValue('#puls'), '145');
  assert.equal(await p.inputValue('#hoehe'), '50');
  assert.equal(await p.evaluate(() => Speicher.daten.trainings.length), 0);
  await speichern(p);
  await fertig(p, /#training-/);
  assert.match(await text(p), /10,01 km[\s\S]*5:00 min\/km/);
  assert.equal(await p.evaluate(() => /48\.0/.test(localStorage['trainer.daten'])), false);
  assert.deepEqual(p.fehler, []);
});

test('A4: GPX ohne Zeit und Sportart, falsche Sportart beim Abhaken', async () => {
  const p = await start();
  await p.goto(`${url}#neu`);
  await waehle(p, gpx('', punkte(false)));
  await p.waitForSelector('text=Wähle noch die Sportart');
  await p.check('[name=sport][value=rad]');
  assert.equal(await p.inputValue('#distKm'), '10,01');
  assert.equal(await gelb(p, 'dauer'), true);
  const id = await neu(p, 'rad', '2026-12-21', { distKm: '10' }, 'plan');
  await p.goto(`${url}#abhaken-${id}`);
  await waehle(p, gpx('running', punkte()));
  await p.waitForSelector('text=Die Datei enthält Laufen, geplant war Rad');
  assert.deepEqual(p.fehler, []);
});

test('A11/A12: Landschaft auf allen Seiten, Spruch nur direkt nach dem Eintragen', async () => {
  const p = await start();
  const plan = await neu(p, 'rad', '2026-12-23', { distKm: '30', dauer: ['1', '', ''] }, 'plan');
  assert.equal(await p.locator('.lob').count(), 0);
  await p.goto(`${url}#abhaken-${plan}`);
  await speichern(p);
  await fertig(p, /#training-/);
  const eins = await text(p, '.lob p');
  assert.match(await text(p, '.lob b'), /erstes Training/);
  const id = await neu(p, 'rad', '2026-12-22', { distKm: '20', dauer: ['1', '', ''] });
  assert.notEqual(await text(p, '.lob p'), eins);
  await p.goto(`${url}#aendern-${id}`);
  await speichern(p);
  await fertig(p, /#training-/);
  assert.equal(await p.locator('.lob').count(), 0);
  await p.reload();
  assert.equal(await p.locator('.lob').count(), 0);
  for (const s of ['woche', 'trainings', `training-${id}`, 'neu', `aendern-${id}`, 'vergleich', 'ziele', 'wettkampf', 'wochenziele', 'mehr', 'auswertung', 'uebersicht', 'belastung', 'bestleistungen', 'puls', 'tage', 'tag', 'kopieren', 'hyrox', 'training-gibtsnicht']) {
    await p.goto(`${url}#${s}`);
    assert.equal(await p.locator('.szene svg').first().isVisible(), true, s);
  }
  assert.deepEqual(p.fehler, []);
});

test('F1: Eine Meldung verdeckt keine Knöpfe', async () => {
  const p = await start();
  await neu(p, 'rad', '2026-12-23', { distKm: '30' }, 'plan');
  assert.equal(await text(p, '#meldung'), 'Gespeichert');
  assert.equal(await p.evaluate(() => { const r = document.getElementById('meldung').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).id; }) === 'meldung', false);
});

// ---- Version 5 ----
const klick = (p, name, wert) => p.check(`[name="${name}"][value="${wert}"]`);
const rudern = async (p, datum) => {
  await p.goto(`${url}#neu`);
  await klick(p, 'sport', 'hyrox');
  await klick(p, 'hyArt', 'einzeln');
  await p.fill('#datum', datum);
  await zeit(p, 'dauer', '', '20', '');
};

test('A13: ganzes Hyrox, einzelne Station, Verlauf, Ziel und Startseite', async () => {
  const p = await start();
  await p.goto(`${url}#neu`);
  await klick(p, 'sport', 'hyrox');
  assert.equal(await gelb(p, 'dauer'), true);
  assert.equal(await p.locator('#gpx').isVisible(), false);
  await p.fill('#datum', '2026-12-21');
  for (const [i, k] of ['ski', 'push', 'pull', 'burpee', 'rudern', 'carry', 'lunges', 'wall'].entries()) { await p.fill(`#hy-${k}-m`, '4'); await p.fill(`#hy-${k}-s`, String(10 + i)); }
  await p.fill('#hy-wall-kg', '6,5');
  await zeit(p, 'dauer', '', '30', '');
  await speichern(p);
  assert.match(await text(p, '#dauer-f'), /ergeben zusammen schon 33:48/);
  await zeit(p, 'dauer', '1', '20', '');
  await speichern(p);
  await fertig(p, /#training-/);
  const t = await text(p);
  for (let i = 0; i < 8; i += 1) assert.match(t, new RegExp(`4:${10 + i} Min`));
  assert.match(t, /100 Wdh\., 6,5 kg/);
  assert.equal(await p.evaluate(() => Speicher.daten.trainings.length), 1);

  await rudern(p, '2026-12-22');
  await speichern(p);
  assert.match(await text(p, '#hyS-f'), /mindestens eine Station/);
  await klick(p, 'hyS', 'rudern');
  assert.equal(await p.locator('#hy-ski-n').isVisible(), false);
  await p.fill('#hy-rudern-m', '3'); await p.fill('#hy-rudern-s', '55');
  await speichern(p);
  await fertig(p, /#training-/);
  await p.goto(`${url}#vergleich`);
  await p.selectOption('#v-hy', 'rudern:1000');
  assert.deepEqual((await p.locator('.liste li').allInnerTexts()).map((x) => x.match(/\d:\d\d/)[0]), ['4:14', '3:55']);
  assert.match(await text(p, '#v-tabelle'), /Rudern\s+4:14/);

  await p.goto(`${url}#hyrox`);
  await p.fill('#h-datum', '2027-01-02');
  await speichern(p);
  assert.match(await text(p, '#h-zeit-f'), /ausfüllen/);
  await zeit(p, 'h-zeit', '1', '15', '');
  await p.evaluate(() => Speicher.aendern((d) => { d.wettkampf = { name: 'Tri', datum: '2027-06-01', wechsel: 1, schwimmen: { distanz: 1, zeit: 1 }, rad: { distanz: 1, zeit: 1 }, lauf: { distanz: 1, zeit: 1 } }; }));
  await speichern(p);
  await fertig(p, /#ziele/);
  assert.match(await text(p, '#ziel-hyrox'), /1:20:00[\s\S]*5:00 Min\. langsamer als das Ziel/);
  await p.goto(url);
  assert.match(await text(p), /10\s*Tage bis: Hyrox[\s\S]*160\s*Tage bis: Tri/);
  assert.match(await text(p), /Laufen\s*8 km/);
  assert.deepEqual(p.fehler, []);
});

test('A13: Hyrox planen, abhaken, ändern', async () => {
  const p = await start();
  await rudern(p, '2026-12-23');
  await klick(p, 'modus', 'plan');
  await zeit(p, 'dauer', '', '', '');
  await klick(p, 'hyS', 'rudern'); await klick(p, 'hyS', 'ski');
  await p.fill('#hy-rudern-n', '500');
  await speichern(p);
  await fertig(p, /#training-/);
  await p.click('text=Abhaken');
  assert.equal(await p.inputValue('#hy-rudern-n'), '500');
  assert.equal(await gelb(p, 'dauer'), true);
  await zeit(p, 'dauer', '', '25', '');
  await p.uncheck('[name=hyS][value=ski]');
  await p.fill('#hy-rudern-s', 'x');
  await speichern(p);
  assert.match(await text(p, '#hy-rudern-f'), /nur Zahlen/);
  await p.fill('#hy-rudern-m', '1'); await p.fill('#hy-rudern-s', '58');
  await speichern(p);
  await fertig(p, /#training-/);
  assert.match(await text(p), /SkiErg\s+1\.000 m\s+–/);
  assert.match(await text(p), /Rudern\s+500 m\s+1:58 Min\./);
  assert.deepEqual(p.fehler, []);
});

test('A14: Woche kopieren mit Rückfrage bei belegter Zielwoche', async () => {
  const p = await start();
  await p.goto(`${url}#kopieren`);
  assert.match(await text(p), /noch keine geplanten/);
  for (const [d, km] of [['2026-12-21', '10'], ['2026-12-23', '20'], ['2026-12-27', '30']]) await neu(p, 'rad', d, { distKm: km }, 'plan');
  await p.goto(`${url}#kopieren`);
  assert.equal(await p.locator('#k-liste li').count(), 3);
  assert.equal(await p.inputValue('#k-nach'), '2026-12-28');
  await p.selectOption('#k-nach', '2026-12-21');
  await speichern(p);
  assert.match(await text(p, '#k-nach-f'), /andere Woche/);
  await p.selectOption('#k-nach', '2026-12-28');
  await speichern(p);
  await fertig(p, /#trainings/);
  const daten = () => p.evaluate(() => Speicher.daten.trainings.map((t) => t.datum).sort());
  const alle = ['2026-12-21', '2026-12-23', '2026-12-27', '2026-12-28', '2026-12-30', '2027-01-03'];
  assert.deepEqual(await daten(), alle);
  await p.goto(`${url}#kopieren`);
  await speichern(p);
  assert.match(await text(p, '#frage'), /stehen schon 3 Trainings/);
  await p.click('#frage button[value=nein]');
  assert.deepEqual(await daten(), alle);
  assert.deepEqual(p.fehler, []);
});

test('A15: Belastung und Warnung auf der Startseite', async () => {
  const p = await start();
  for (const d of ['2026-11-25', '2026-12-02', '2026-12-09', '2026-12-16']) await neu(p, 'kraft', d, { dauer: ['5', '', ''] });
  await neu(p, 'kraft', '2026-12-22', { dauer: ['6', '', ''] });
  await p.goto(url);
  assert.equal(await p.locator('#belastung-warnung').count(), 0);
  await neu(p, 'dehnen', '2026-12-22', { dauer: ['1', '', ''] });
  await p.goto(url);
  assert.match(await text(p, '#belastung-warnung'), /40 % über/);
  await p.goto(`${url}#belastung`);
  assert.match(await text(p, '#b-reihe'), /(5:00 Std\.[\s\S]*){4}Diese Woche\s*7:00 Std\./);
});

test('A16: Schlaf und Beschwerden eintragen, ändern, löschen', async () => {
  const p = await start();
  await p.goto(`${url}#tag`);
  await p.fill('#t-datum', '2026-12-22');
  await speichern(p);
  assert.match(await text(p, '#t-schlaf-f'), /Schlaf oder Beschwerden/);
  await p.fill('#t-schlaf', '25');
  await speichern(p);
  assert.match(await text(p, '#t-schlaf-f'), /0 bis 24/);
  await p.fill('#t-schlaf', '6,5');
  await p.fill('#t-text', 'Knie zieht <b>');
  await speichern(p);
  await fertig(p, /#tage/);
  await p.reload();
  assert.match(await text(p), /22\.12\.2026\s*6,5 Std\. Schlaf\s*Knie zieht <b>/);
  await p.goto(`${url}#tag`);
  await p.fill('#t-datum', '2026-12-22'); await p.fill('#t-schlaf', '8');
  await speichern(p);
  assert.match(await text(p, '#t-datum-f'), /schon einen Eintrag/);
  await p.goto(`${url}#tage`);
  await p.click('.liste a');
  assert.equal(await p.inputValue('#t-schlaf'), '6,5');
  await p.fill('#t-schlaf', '7'); await p.fill('#t-datum', '2026-12-21');
  await speichern(p);
  await fertig(p, /#tage/);
  assert.deepEqual(await p.evaluate(() => Speicher.daten.tage), [{ datum: '2026-12-21', schlaf: 7, beschwerden: 'Knie zieht <b>' }]);
  await p.click('.liste a');
  await p.click('text=Eintrag löschen');
  await p.click('#frage-ja');
  await p.waitForSelector('text=Noch keine Einträge');
  assert.deepEqual(p.fehler, []);
});

test('A17/A18/A19: Übersicht, Bestleistungen, Plan gegen Ist', async () => {
  const p = await start();
  await neu(p, 'lauf', '2026-11-30', { distKm: '5', dauer: ['', '24', ''] });
  const schnell = await neu(p, 'lauf', '2026-12-01', { distKm: '5', dauer: ['', '25', ''] });
  await neu(p, 'lauf', '2026-12-21', { distKm: '10', dauer: ['', '55', ''] });
  for (const d of ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']) {
    const id = await neu(p, 'rad', d, { distKm: '20', dauer: ['1', '', ''] }, 'plan');
    if (d === '2026-12-24') continue;
    await p.goto(`${url}#abhaken-${id}`);
    await speichern(p);
    await fertig(p, /#training-/);
  }
  await p.goto(`${url}#uebersicht`);
  assert.match(await text(p, '#u-plan'), /3 von 4 geplant geschafft\s*1 zusätzlich/);
  assert.match(await text(p, '#u-km'), /Rad\s+80\s+60\s+0/);
  assert.match(await text(p, '#u-km'), /Laufen\s+0\s+0\s+10/);
  await klick(p, 'u-art', 'monat');
  assert.match(await text(p, '#u-titel'), /Dezember 2026/);
  assert.match(await text(p, '#u-summe'), /Laufen\s+15 km\s+1:20 Std\./);
  await p.click('[data-tun=blaettern][data-n="1"]');
  assert.match(await text(p, '#u-titel'), /November 2026/);
  assert.match(await text(p, '#u-summe'), /Laufen\s+5 km\s+0:24 Std\./);
  await p.goto(`${url}#bestleistungen`);
  assert.match(await text(p, '#best-lauf'), /10 km\s*Mo\., 21\.12\.2026[\s\S]*4:48 min\/km\s*Mo\., 30\.11\.2026/);
  await p.evaluate(() => Speicher.aendern((d) => { d.trainings = d.trainings.filter((t) => t.datum !== '2026-11-30'); }));
  await p.goto(`${url}#mehr`); await p.goto(`${url}#bestleistungen`);
  assert.equal(await p.locator('#best-lauf a').last().getAttribute('href'), `#training-${schnell}`);
  assert.deepEqual(p.fehler, []);
});

test('A20: Tempo bei ähnlichem Puls', async () => {
  const p = await start();
  await p.goto(`${url}#puls`);
  assert.match(await text(p), /zu wenige Trainings/);
  for (const [d, m, puls] of [['2026-12-01', '60', '145'], ['2026-12-08', '58', '149'], ['2026-12-15', '56', '147'], ['2026-12-16', '40', '']]) await neu(p, 'lauf', d, { distKm: '10', dauer: ['', m, ''], puls });
  await p.goto(`${url}#puls`);
  assert.match(await text(p, '#p-trend'), /145 bis 149\s*Du bist schneller geworden: rund 0:24/);
  assert.equal(await p.locator('.liste li').count(), 3);
  assert.deepEqual(p.fehler, []);
});

test('A7/A13: alter Datenstand auf dem Gerät und alte Sicherung bleiben nutzbar', async () => {
  const p = await start();
  const alt = { trainings: [{ id: 'alt1', sport: 'lauf', datum: '2026-12-22', angelegt: 1, plan: null, ist: { werte: { distanz: 5000, dauer: 1500 }, puls: null, hoehe: null, anstrengung: null, gefuehl: 4, notiz: '' } }], wettkampf: null, wochenziele: { schwimmen: null, rad: null, lauf: 20000 } };
  await p.evaluate((d) => { localStorage['trainer.daten'] = JSON.stringify({ ...d, meta: { erste: 1, geaendert: 1, gesichert: 1 } }); }, alt);
  await p.reload();
  assert.match(await text(p), /5 km von 20 km/);
  assert.doesNotMatch(await text(p), /beiseitegelegt/);
  await neu(p, 'kraft', '2026-12-22', { dauer: ['', '20', ''] });
  await p.goto(`${url}#mehr`);
  await p.setInputFiles('#datei', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'trainer', format: 1, erstellt: '2026-12-22T10:00:00Z', ...alt })) });
  await p.click('#frage-ja');
  await p.waitForURL(/#woche/);
  assert.deepEqual(await p.evaluate(() => Speicher.daten.trainings.map((t) => t.id)), ['alt1']);
  assert.deepEqual(p.fehler, []);
});
