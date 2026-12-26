'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logik.js');
const TAG = 86400000;
const t = (id, sport, datum, werte, rest = {}) => ({ id, sport, datum, angelegt: 1, plan: null, ist: { werte, puls: null, hoehe: null, anstrengung: null, gefuehl: null, notiz: '', ...rest } });

test('Woche beginnt am Montag, auch über Jahreswechsel und Zeitumstellung', () => {
  assert.equal(L.montag('2026-12-27'), '2026-12-21');
  assert.equal(L.montag('2026-12-28'), '2026-12-28');
  assert.equal(L.montag('2027-01-01'), '2026-12-28');
  assert.equal(L.tageBis('2026-03-28', '2026-03-30'), 2);
});
test('Distanz lesen: Komma, Punkt, Tausenderpunkt, Unsinn', () => {
  assert.equal(L.liesDistanz('42,195', 'km'), 42195);
  assert.equal(L.liesDistanz('7.5', 'km'), 7500);
  assert.equal(L.liesDistanz('1.500', 'm'), 1500);
  assert.equal(L.liesDistanz('', 'km'), null);
  assert.ok(Number.isNaN(L.liesDistanz('zehn', 'km')));
  assert.ok(Number.isNaN(L.liesDistanz('-5', 'km')));
  assert.ok(Number.isNaN(L.liesDistanz('.', 'km')));
});
test('Tempo je Sportart', () => {
  assert.equal(L.fmtTempo('lauf', L.tempo('lauf', 10000, 3000)), '5:00\u00a0min/km');
  assert.equal(L.fmtTempo('rad', L.tempo('rad', 40000, 4800)), '30,0\u00a0km/h');
  assert.equal(L.fmtTempo('schwimmen', L.tempo('schwimmen', 1500, 1980)), '2:12\u00a0min/100\u00a0m');
  assert.equal(L.tempo('kraft', 1, 1), null);
  assert.deepEqual(L.tempoUrteil('lauf', 320, 300), { erreicht: false, text: '0:20\u00a0min/km langsamer als nötig' });
  assert.equal(L.tempoUrteil('rad', 32, 30).erreicht, true);
});
test('A5/A8: Wochenstand zählt nur Erledigtes dieser Woche, Koppeltraining bei Rad und Laufen', () => {
  const ts = [t('a', 'rad', '2026-12-21', { distanz: 30000, dauer: 1 }), t('b', 'kraft', '2026-12-22', { dauer: 60 }),
    t('c', 'koppel', '2026-12-27', { rad: { distanz: 20000, dauer: 1 }, wechsel: 60, lauf: { distanz: 5000, dauer: 1 } }),
    t('d', 'rad', '2026-12-20', { distanz: 9000, dauer: 1 }), t('e', 'rad', '2026-12-28', { distanz: 9000, dauer: 1 }),
    { ...t('f', 'rad', '2026-12-23', {}), ist: null, plan: { datum: '2026-12-23', werte: { distanz: 7000, dauer: null } } }];
  assert.deepEqual(L.wochenstand(ts, '2026-12-26'), { schwimmen: 0, rad: 50000, lauf: 5000 });
});
test('A7: Hinweis nur nach über 7 Tagen und nur mit Änderung', () => {
  const j = 100 * TAG;
  const v = (erste, geaendert, gesichert) => L.sicherungVeraltet({ erste, geaendert, gesichert }, j);
  assert.equal(v(null, null, null), false);
  assert.equal(v(j - 8 * TAG, j - 8 * TAG, null), true);
  assert.equal(v(j - 6 * TAG, j, null), false);
  assert.equal(v(1, j - 9 * TAG, j - 8 * TAG), false);
  assert.equal(v(1, j - TAG, j - 8 * TAG), true);
  assert.equal(v(1, j - TAG, j - 6 * TAG), false);
});
test('A7: Sicherung und Wiederherstellung sind gleich, Fremdes wird abgelehnt', () => {
  const d = L.leer();
  d.trainings = [t('a', 'lauf', '2026-12-21', { distanz: 5000, dauer: 1500 }, { gefuehl: 4, puls: 150, notiz: '<b>x</b>' }),
    t('k', 'koppel', '2026-12-22', { rad: { distanz: 1, dauer: 1 }, wechsel: null, lauf: { distanz: 1, dauer: 1 } }),
    { id: 'p', sport: 'rad', datum: '2026-12-29', angelegt: 2, plan: { datum: '2026-12-28', werte: { distanz: 100, dauer: null } }, ist: null }];
  d.wochenziele.rad = 80000;
  d.wettkampf = { name: 'X', datum: '2027-06-06', wechsel: 300, schwimmen: { distanz: 1500, zeit: 1980 }, rad: { distanz: 40000, zeit: 4800 }, lauf: { distanz: 10000, zeit: 3000 } };
  assert.equal(L.zielGesamt(d.wettkampf), 10080);
  const datei = L.sicherungsdatei(d, 5000), neu = L.liesSicherung(datei);
  for (const k of ['trainings', 'wochenziele', 'wettkampf']) assert.deepEqual(neu[k], d[k]);
  assert.equal(L.sicherungVeraltet(neu.meta, 1e13), false);
  assert.throws(() => L.liesSicherung('kaputt'), /keine Trainer-Sicherung/);
  assert.throws(() => L.liesSicherung('null'), /keine Trainer-Sicherung/);
  assert.throws(() => L.liesSicherung(datei.replace('"2026-12-21"', '"2026-13-41"')), /Training 1/);
  assert.throws(() => L.liesSicherung(datei.replace('"id": "a"', '"id": "a\\" onclick"')), /Training 1/);
});
test('A4: GPX-Werte ohne Pausen, Höhenrauschen und falsche Pulswerte', () => {
  const start = Date.parse('2026-12-22T08:00:00Z');
  // 0,001 Grad Breite sind rund 111,2 m
  const p = (i, sek, hoehe, puls = 150) => ({ lat: 48 + i * 0.001, lon: 11, hoehe, puls, zeit: start + sek * 1000 });
  const w = L.gpxWerte([[p(0, 0, 100), p(1, 30, 101), p(2, 60, 110), p(2, 360, 109, 0), p(3, 390, 111)], [p(3, 1000, 111), p(4, 1030, 90)]]);
  assert.equal(w.distanz, 445);
  assert.equal(w.dauer, 120);
  assert.equal(w.pause, 910);
  assert.equal(w.hoehe, 10);
  assert.equal(w.puls, 150);
  assert.equal(w.datum, '2026-12-22');
  assert.deepEqual(L.gpxWerte([[{ lat: 0, lon: 0, hoehe: null, puls: null, zeit: null }, { lat: 0, lon: 1, hoehe: null, puls: null, zeit: null }]]), { datum: null, distanz: 111195, dauer: null, pause: 0, hoehe: null, puls: null });
  assert.deepEqual(['running', 'Road Biking', 'open_water_swimming', 'hiking', ''].map(L.gpxSport), ['lauf', 'rad', 'schwimmen', null, null]);
});
test('A12: Sprüche wechseln, Erfolge stimmen', () => {
  const lauf = (id, tag, distanz, dauer, rest) => t(id, 'lauf', tag, { distanz, dauer }, rest);
  const alt = [lauf('a', '2026-12-01', 5000, 1500), lauf('b', '2026-12-02', 6000, 1860), lauf('c', '2026-12-03', 7000, 2240)];
  const ziele = { schwimmen: null, rad: null, lauf: null };
  const m = (vorher, neu, z = ziele, zuletzt = []) => L.motivation({ trainings: [...vorher, neu], wochenziele: z }, neu, '2026-12-23', zuletzt);
  assert.match(m([], lauf('n', '2026-12-22', 1000, 400)).erfolg, /erstes Training/);
  assert.match(m(alt, lauf('n', '2026-12-22', 8000, 3200)).erfolg, /längste Strecke: 8\s?km/);
  assert.match(m(alt, lauf('n', '2026-12-22', 4000, 1160)).erfolg, /schnellstes Tempo: 4:50/);
  assert.equal(m(alt, lauf('n', '2026-12-22', 6000, 2000)).erfolg, '');
  assert.equal(m(alt.slice(1), lauf('n', '2026-12-22', 9000, 2000)).erfolg, '');
  assert.match(m(alt, lauf('n', '2026-12-22', 6000, 2000), { ...ziele, lauf: 6000 }).erfolg, /Wochenziel geschafft: Laufen/);
  assert.equal(m([...alt, lauf('d', '2026-12-21', 7000, 3000)], lauf('n', '2026-12-22', 6000, 2000), { ...ziele, lauf: 6000 }).erfolg, '');
  for (const gefuehl of [1, 4]) {
    let zuletzt = [];
    for (let i = 0; i < 200; i += 1) {
      const { spruch } = m(alt, lauf('n', '2026-12-22', 6000, 2000, { gefuehl }), ziele, zuletzt);
      assert.ok(spruch);
      assert.ok(!zuletzt.slice(gefuehl === 1 ? -4 : -10).includes(spruch));
      assert.equal(L.SPRUECHE.schwer.includes(spruch), gefuehl === 1);
      zuletzt = [...zuletzt, spruch].slice(-10);
    }
  }
});
