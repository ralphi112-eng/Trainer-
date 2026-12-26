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

// ---- Version 5 ----
const hy = (id, tag, dauer, art, zeiten = {}, mengen = {}) => t(id, 'hyrox', tag, {
  art, dauer, laeufe: art === 'ganz' ? Array.from({ length: 8 }, (_, i) => ({ menge: 1000, dauer: zeiten[`l${i + 1}`] ?? null })) : [],
  stationen: L.STATIONEN.filter((s) => art === 'ganz' || s.k in zeiten).map((s) => ({ k: s.k, menge: mengen[s.k] ?? s.menge, dauer: zeiten[s.k] ?? null, kg: null })),
});
const lauf5 = (id, tag, distanz, dauer, rest) => t(id, 'lauf', tag, { distanz, dauer }, rest);

test('A13: Stationen nur bei gleicher Strecke, Laufkilometer zählen, Laufzeit nur wenn vollständig', () => {
  const ts = [hy('a', '2026-12-21', 5000, 'ganz', { rudern: 280 }), hy('b', '2026-12-22', 600, 'einzeln', { rudern: 270 }), hy('c', '2026-12-23', 600, 'einzeln', { rudern: 130 }, { rudern: 500 })];
  assert.deepEqual(L.hyroxListe(ts, 'rudern:1000').map((x) => [x.id, x.zeit]), [['a', 280], ['b', 270]]);
  assert.deepEqual(L.hyroxListe(ts, 'gesamt').map((x) => x.id), ['a']);
  assert.deepEqual(L.hyroxWerte(ts).map((x) => x.wert), ['gesamt', 'rudern:500', 'rudern:1000']);
  assert.equal(L.wochenstand(ts, '2026-12-23').lauf, 8000);
  assert.equal(L.vergleichsliste(ts, 'lauf')[0].tempo, null);
  const alle = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`l${i + 1}`, 300]));
  assert.equal(L.vergleichsliste([hy('d', '2026-12-21', 5000, 'ganz', alle)], 'lauf')[0].tempo, 300);
  assert.equal(L.hyroxVoll(ts[0].ist.werte), true);
  assert.equal(L.hyroxVoll(hy('e', '2026-12-21', 1, 'ganz', {}, { wall: 75 }).ist.werte), false);
});
test('A13/A16/A7: Sicherung mit neuen Angaben, alte Sicherung bleibt lesbar', () => {
  const d = L.leer();
  d.trainings = [hy('a', '2026-12-21', 5000, 'ganz', { ski: 250 }), hy('b', '2026-12-22', 600, 'einzeln', { wall: 300 })];
  d.hyrox = { name: '', datum: '2027-03-01', zeit: 5400 };
  d.tage = [{ datum: '2026-12-22', schlaf: 6.5, beschwerden: 'Knie zieht' }];
  const neu = L.liesSicherung(L.sicherungsdatei(d, 5000));
  for (const k of ['trainings', 'hyrox', 'tage']) assert.deepEqual(neu[k], d[k]);
  const alt = L.liesSicherung(JSON.stringify({ app: 'trainer', format: 1, erstellt: '2026-12-26T10:00:00Z', trainings: [lauf5('x', '2026-12-21', 5000, 1500)], wettkampf: null, wochenziele: { rad: 80000 } }));
  assert.equal(alt.trainings.length, 1);
  assert.deepEqual([alt.hyrox, alt.tage, alt.wochenziele.rad], [null, [], 80000]);
  const kaputt = JSON.parse(L.sicherungsdatei(d, 5000));
  kaputt.trainings[0].ist.werte.stationen.pop();
  assert.throws(() => L.liesSicherung(JSON.stringify(kaputt)), /Training 1/);
});
test('A14: Woche kopieren übernimmt nur Geplantes am selben Wochentag', () => {
  const plan = (id, tag, ist = null) => ({ id, sport: 'rad', datum: ist ? '2026-12-24' : tag, angelegt: 1, plan: { datum: tag, werte: { distanz: 9000, dauer: null } }, ist });
  const ts = [plan('a', '2026-12-21', { werte: { distanz: 1, dauer: 1 } }), plan('b', '2026-12-23'), plan('c', '2026-12-27'), plan('d', '2026-12-28'), lauf5('e', '2026-12-22', 5000, 1500)];
  let n = 0;
  const neu = L.kopiereWoche(ts, '2026-12-23', '2027-01-06', () => `n${n += 1}`, 5);
  assert.deepEqual(neu.map((x) => x.datum), ['2027-01-04', '2027-01-06', '2027-01-10']);
  assert.ok(neu.every((x) => x.ist === null && x.plan.datum === x.datum && x.plan.werte.distanz === 9000));
});
test('A15: Warnung erst über 30 % und nur mit vier Wochen Daten', () => {
  const wochen = (jetzt, n = 4) => [...Array.from({ length: n }, (_, i) => t(`w${i}`, 'kraft', L.plusTage('2026-12-21', -7 * (i + 1)), { dauer: 5 * 3600 })), t('j', 'dehnen', '2026-12-22', { dauer: jetzt * 3600 })];
  const w = (...a) => L.belastung(wochen(...a), '2026-12-23');
  assert.equal(w(7).warnung, true);
  assert.equal(w(7).prozent, 40);
  assert.equal(w(6.5).warnung, false);
  assert.equal(w(6).warnung, false);
  assert.equal(w(7, 3).warnung, false);
  assert.deepEqual(w(7).reihe.slice(-5).map((x) => x.dauer / 3600), [5, 5, 5, 5, 7]);
});
test('A17/A19: Zeitraum und Plan gegen Ist', () => {
  const ts = [lauf5('a', '2026-12-01', 5000, 1500), lauf5('b', '2026-12-31', 10000, 3300), hy('h', '2026-12-10', 5000, 'ganz'),
    t('k', 'koppel', '2026-12-11', { rad: { distanz: 20000, dauer: 2400 }, wechsel: 60, lauf: { distanz: 4000, dauer: 1200 } }),
    { ...lauf5('p', '2026-12-12', 1, 1), ist: null, plan: { datum: '2026-12-12', werte: { distanz: 7000, dauer: null } } }];
  const z = L.zeitraum(ts, '2026-12-01', '2026-12-31');
  assert.deepEqual(z.je.lauf, { distanz: 27000, dauer: 6000 });
  assert.equal(z.je.hyrox.dauer, 5000);
  assert.equal(z.gesamt, 1500 + 3300 + 5000 + 3660);
  assert.equal(z.anzahl, 4);
  const pi = L.planGegenIst(ts, '2026-12-10');
  assert.deepEqual([pi.geplant, pi.geschafft, pi.extra], [1, 0, 2]);
  assert.deepEqual(pi.km.lauf, { plan: 7000, ist: 0, extra: 12000 });
});
test('A18: Bestleistungen rücken nach, Hyrox zählt nicht', () => {
  const ts = [lauf5('a', '2026-12-01', 5000, 1400), lauf5('b', '2026-12-02', 12000, 4200), lauf5('c', '2026-12-03', 6000, 1800), hy('h', '2026-12-10', 5000, 'ganz')];
  const ids = (x) => { const b = L.bestleistungen(x, 'lauf'); return [b.laengste?.id, b.schnellste?.id]; };
  assert.deepEqual(ids(ts), ['b', 'a']);
  assert.deepEqual(ids(ts.slice(1)), ['b', 'c']);
  assert.deepEqual(ids([]), [undefined, undefined]);
});
test('A20: Tempo bei ähnlichem Puls', () => {
  const l = (id, tag, dauer, puls) => lauf5(id, tag, 10000, dauer, { puls });
  const ts = [l('a', '2026-12-01', 3600, 145), l('b', '2026-12-08', 3500, 149), l('c', '2026-12-15', 3400, 147), l('d', '2026-12-16', 2400, null), l('e', '2026-12-17', 2500, 175)];
  const [g, mehr] = L.pulsgruppen(ts, 'lauf');
  assert.deepEqual(g.liste.map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual([g.von, g.bis, g.trend.richtung, g.trend.diff, mehr], [145, 149, 'schneller', 20, undefined]);
  assert.equal(L.pulsgruppen(ts.slice(1), 'lauf').length, 0);
  const rad = (id, tag, dauer) => t(id, 'rad', tag, { distanz: 30000, dauer }, { puls: 140 });
  assert.equal(L.pulsgruppen([rad('a', '2026-12-01', 3600), rad('b', '2026-12-02', 3700), rad('c', '2026-12-03', 3900)], 'rad')[0].trend.richtung, 'langsamer');
});
