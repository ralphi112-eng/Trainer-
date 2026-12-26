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
  await p.check(`[name=modus][value=${modus}]`, { force: true });
  await p.check(`[name=sport][value=${sport}]`, { force: true });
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
  await p.check('[name=sport][value=lauf]', { force: true });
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
  await p.check('[name=v-sport][value=lauf]', { force: true });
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
  await p.check('[name=v-sport][value=rad]', { force: true });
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
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /Version 4 \(Testfassung\)\nKnopf zu klein/);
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
  await p.check('[name=sport][value=rad]', { force: true });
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
  for (const s of ['woche', 'trainings', `training-${id}`, 'neu', `aendern-${id}`, 'vergleich', 'ziele', 'wettkampf', 'wochenziele', 'mehr', 'training-gibtsnicht']) {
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
