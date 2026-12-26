'use strict';
// Reine Rechen- und Prüfregeln, ohne Oberfläche und ohne Speicher.
// Intern gilt: Distanz in Metern, Dauer in Sekunden, Datum als 'JJJJ-MM-TT' (Ortszeit).
const Logik = (() => {
  const SPORT = {
    schwimmen: 'Schwimmen', rad: 'Rad', lauf: 'Laufen',
    koppel: 'Koppeltraining', kraft: 'Kraft', dehnen: 'Dehnen',
  };
  const DISZIPLINEN = ['schwimmen', 'rad', 'lauf'];
  const SMILEYS = [
    { z: '😫', t: 'sehr schlecht' }, { z: '🙁', t: 'schlecht' }, { z: '😐', t: 'mittel' },
    { z: '🙂', t: 'gut' }, { z: '😄', t: 'sehr gut' },
  ];
  const WOCHE_MS = 7 * 24 * 3600 * 1000;

  // ---- Datum ----
  const zwei = (n) => String(n).padStart(2, '0');
  const alsTag = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
  const utc = (tag) => { const [j, m, t] = tag.split('-').map(Number); return Date.UTC(j, m - 1, t); };
  const plusTage = (tag, n) => new Date(utc(tag) + n * 86400000).toISOString().slice(0, 10);
  const tageBis = (von, bis) => Math.round((utc(bis) - utc(von)) / 86400000);
  const montag = (tag) => plusTage(tag, -((new Date(utc(tag)).getUTCDay() + 6) % 7));
  const istTag = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s)
    && !Number.isNaN(utc(s)) && new Date(utc(s)).toISOString().slice(0, 10) === s;
  const fmtTag = (tag, form = { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) =>
    new Intl.DateTimeFormat('de-DE', { ...form, timeZone: 'UTC' }).format(utc(tag));

  // ---- Zahlen lesen und schreiben ----
  // Komma ist Dezimalzeichen. '1.500' gilt nur bei Metern als Tausenderpunkt.
  function liesDistanz(text, einheit) {
    let s = String(text).trim().replace(/\s/g, '');
    if (s === '') return null;
    if (s.includes(',') || (einheit === 'm' && /^\d{1,3}(\.\d{3})+$/.test(s))) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Math.round(Number(s) * (einheit === 'km' ? 1000 : 1));
  }
  const zahl = (n, stellen = 0) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: stellen }).format(n);
  const fmtKm = (m) => `${zahl(m / 1000, 3)}\u00a0km`;
  const fmtDistanz = (sport, m) => (sport === 'schwimmen' ? `${zahl(m)}\u00a0m` : fmtKm(m));
  function uhr(sek) {
    const s = Math.round(sek), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? `${h}:${zwei(m)}:${zwei(s % 60)}` : `${m}:${zwei(s % 60)}`;
  }
  const fmtDauer = (sek) => `${uhr(sek)}\u00a0${Math.round(sek) >= 3600 ? 'Std.' : 'Min.'}`;

  // ---- Tempo: Laufen Sek/km, Schwimmen Sek/100 m, Rad km/h ----
  const TEMPO_EINHEIT = { schwimmen: 'min/100\u00a0m', rad: 'km/h', lauf: 'min/km' };
  function tempo(sport, distanz, dauer) {
    if (!TEMPO_EINHEIT[sport] || !(distanz > 0) || !(dauer > 0)) return null;
    if (sport === 'rad') return Math.round((distanz / dauer) * 36) / 10;
    return Math.round(dauer / (distanz / (sport === 'lauf' ? 1000 : 100)));
  }
  const tempoZahl = (sport, w) => (sport === 'rad'
    ? new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(w) : uhr(w));
  const fmtTempo = (sport, w) => `${tempoZahl(sport, w)}\u00a0${TEMPO_EINHEIT[sport]}`;
  const schneller = (sport, a, b) => (sport === 'rad' ? a > b : a < b);
  function tempoUrteil(sport, training, noetig) {
    if (training === noetig) return { erreicht: true, text: 'genau das nötige Tempo' };
    const erreicht = schneller(sport, training, noetig);
    return { erreicht, text: `${fmtTempo(sport, Math.abs(training - noetig))} ${erreicht ? 'schneller' : 'langsamer'} als nötig` };
  }

  // ---- Trainings ----
  // training: {id, sport, datum, angelegt, plan: {datum, werte}|null, ist: {werte, puls, hoehe, anstrengung, gefuehl, notiz}|null}
  // werte: {distanz, dauer} | Koppel: {rad:{distanz,dauer}, wechsel, lauf:{distanz,dauer}} | Kraft, Dehnen: {dauer}
  function gesamtdauer(sport, w) {
    if (sport !== 'koppel') return w.dauer ?? null;
    if (w.rad.dauer == null || w.lauf.dauer == null) return null;
    return w.rad.dauer + (w.wechsel || 0) + w.lauf.dauer;
  }
  function teile(sport, w) {
    if (sport === 'koppel') return [{ sport: 'rad', ...w.rad }, { sport: 'lauf', ...w.lauf }];
    return DISZIPLINEN.includes(sport) ? [{ sport, ...w }] : [];
  }
  const nachDatum = (a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.angelegt - b.angelegt);
  function wochenstand(trainings, tag) {
    const von = montag(tag), bis = plusTage(von, 6);
    const summe = { schwimmen: 0, rad: 0, lauf: 0 };
    for (const t of trainings) {
      if (!t.ist || t.datum < von || t.datum > bis) continue;
      for (const p of teile(t.sport, t.ist.werte)) summe[p.sport] += p.distanz;
    }
    return summe;
  }
  function vergleichsliste(trainings, sport) {
    return trainings.filter((t) => t.ist).sort(nachDatum).flatMap((t) =>
      teile(t.sport, t.ist.werte).filter((p) => p.sport === sport).map((p) => ({
        id: t.id, datum: t.datum, koppel: t.sport === 'koppel', distanz: p.distanz, dauer: p.dauer,
        tempo: tempo(sport, p.distanz, p.dauer), puls: t.ist.puls, gefuehl: t.ist.gefuehl,
      })));
  }
  const pflicht = (sport, geplant) => ({
    schwimmen: ['distM', 'dauer'], rad: ['distKm', 'dauer'], lauf: ['distKm', 'dauer'],
    koppel: ['radKm', 'radDauer', 'laufKm', 'laufDauer'], kraft: ['dauer'], dehnen: ['dauer'],
  }[sport] || []).filter((f) => !geplant || sport === 'kraft' || sport === 'dehnen' || !/dauer$/i.test(f));

  // ---- Wettkampf ----
  const zielGesamt = (w) => DISZIPLINEN.reduce((s, d) => s + w[d].zeit, w.wechsel);

  // ---- Motivation ----
  const SPRUECHE = {
    alle: [
      'Stark, wieder eine Einheit im Kasten!', 'Dranbleiben zahlt sich aus. Weiter so!', 'Du hast es durchgezogen. Respekt!',
      'Jede Einheit bringt dich näher ans Ziel.', 'Das war Arbeit. Jetzt darfst du stolz sein.', 'Im Training gesät, am Wettkampftag geerntet.',
      'Wer trainiert, hat schon halb gewonnen.', 'Ein Haken mehr, eine Ausrede weniger.', 'So baut man Form auf: Schritt für Schritt.',
      'Gut gemacht! Gönn dir jetzt eine Pause.', 'Dein Wettkampf-Ich sagt danke.', 'Läuft bei dir!',
    ],
    schwimmen: ['Zug um Zug besser. Stark geschwommen!', 'Das Wasser kennt dich langsam. Weiter so!', 'Bahn für Bahn zum Ziel. Klasse!'],
    rad: ['Da haben die Pedale geglüht!', 'Kilometer in den Beinen sind Gold wert.', 'Starker Tritt! Die Straße gehört dir.'],
    lauf: ['Schritt für Schritt Richtung Ziellinie!', 'Deine Laufschuhe hatten einen guten Tag.', 'Sauber gelaufen! Das macht Ausdauer.'],
    koppel: ['Rad und Lauf am Stück: Das ist Triathlon!', 'Wechsel geübt, Beine gestählt. Klasse!', 'Koppeln ist hart. Du hast es gemacht!'],
    kraft: ['Kraft ist das Fundament. Gut gebaut!', 'Starker Körper, starker Wettkampf.', 'Die Muskeln merken sich das!'],
    dehnen: ['Beweglich bleiben lohnt sich. Gut gemacht!', 'Dein Körper dankt es dir.', 'Auch das gehört zum Training. Klasse!'],
    schwer: [
      'Nicht jeder Tag ist leicht. Du warst trotzdem da.', 'Auch zähe Einheiten zählen. Erhol dich gut!',
      'Schwere Einheit, starker Wille. Die nächste wird leichter.', 'Schlechte Tage gehören dazu. Gönn dir Ruhe.', 'Hake es ab und ruh dich aus. Das hast du dir verdient.',
    ],
  };
  // Liefert einen Spruch, der zuletzt nicht dran war, und vorweg, falls es stimmt, einen Erfolg.
  // t ist schon in trainings enthalten. zuletzt: die vorher gezeigten Sprüche.
  function motivation({ trainings, wochenziele }, t, heute, zuletzt = [], zufall = Math.random) {
    const topf = t.ist.gefuehl && t.ist.gefuehl <= 2 ? SPRUECHE.schwer : [...SPRUECHE.alle, ...SPRUECHE[t.sport]];
    const gesperrt = zuletzt.slice(-Math.min(zuletzt.length, topf.length - 1, 10));
    const frei = topf.filter((s) => !gesperrt.includes(s));
    const spruch = frei[Math.floor(zufall() * frei.length)];
    const andere = trainings.filter((x) => x.id !== t.id);
    let erfolg = '';
    if (!andere.some((x) => x.ist)) erfolg = 'Dein erstes Training ist eingetragen!';
    const vorher = wochenstand(andere, heute), jetzt = wochenstand(trainings, heute);
    const voll = DISZIPLINEN.filter((d) => wochenziele[d] && vorher[d] < wochenziele[d] && jetzt[d] >= wochenziele[d]);
    if (!erfolg && voll.length) erfolg = `Wochenziel geschafft: ${voll.map((d) => SPORT[d]).join(' und ')}!`;
    if (!erfolg && DISZIPLINEN.includes(t.sport)) {
      const alt = vergleichsliste(andere, t.sport), w = t.ist.werte, neu = tempo(t.sport, w.distanz, w.dauer);
      // Erst ab drei früheren Trainings ist eine Bestleistung eine Aussage wert.
      if (alt.length >= 3 && alt.every((x) => x.distanz < w.distanz)) erfolg = `Deine bisher längste Strecke: ${fmtDistanz(t.sport, w.distanz)}!`;
      else if (alt.length >= 3 && alt.every((x) => schneller(t.sport, neu, x.tempo))) erfolg = `Dein bisher schnellstes Tempo: ${fmtTempo(t.sport, neu)}!`;
    }
    return { erfolg, spruch };
  }

  // ---- GPX ----
  // abschnitte: Listen von Punkten {lat, lon, hoehe, zeit (ms), puls}; fehlende Werte sind null.
  // Nicht zur Dauer zählen Lücken zwischen Abschnitten und Stillstand über eine Minute.
  function gpxWerte(abschnitte) {
    const rad = Math.PI / 180;
    const meter = (a, b) => {
      const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
        + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
      return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
    };
    let distanz = 0, bewegt = 0, anstieg = 0, tief = null;
    for (const punkte of abschnitte) {
      punkte.forEach((p, i) => {
        const vor = punkte[i - 1], weg = vor ? meter(vor, p) : 0;
        distanz += weg;
        if (vor && vor.zeit != null && p.zeit != null && p.zeit > vor.zeit) {
          const sek = (p.zeit - vor.zeit) / 1000;
          if (sek <= 60 || weg / sek > 0.3) bewegt += sek;
        }
        // Erst Anstiege ab 3 m zählen, sonst summiert sich das Rauschen der Messung.
        if (p.hoehe != null) {
          if (tief == null || p.hoehe < tief) tief = p.hoehe;
          else if (p.hoehe - tief >= 3) { anstieg += p.hoehe - tief; tief = p.hoehe; }
        }
      });
    }
    const alle = abschnitte.flat(), zeiten = alle.map((p) => p.zeit).filter((z) => z != null);
    const pulse = alle.map((p) => p.puls).filter((x) => x >= 30 && x <= 250);
    const dauer = Math.round(bewegt);
    return {
      datum: zeiten.length ? alsTag(new Date(zeiten[0])) : null,
      distanz: Math.round(distanz), dauer: dauer || null,
      pause: zeiten.length ? Math.max(0, Math.round((zeiten.at(-1) - zeiten[0]) / 1000) - dauer) : 0,
      hoehe: tief == null ? null : Math.round(anstieg),
      puls: pulse.length ? Math.round(pulse.reduce((a, b) => a + b) / pulse.length) : null,
    };
  }
  function gpxSport(art) {
    if (/swim|schwimm/i.test(art)) return 'schwimmen';
    if (/run|lauf/i.test(art)) return 'lauf';
    return /cycl|bik|ride|rad/i.test(art) ? 'rad' : null;
  }

  // ---- Sicherung ----
  // Zeitpunkte in ms. Veraltet: seit der letzten Sicherung (oder, ohne Sicherung, seit der
  // ersten Eingabe) sind mehr als 7 Tage vergangen und es wurde seitdem etwas geändert.
  function sicherungVeraltet({ erste, geaendert, gesichert }, jetzt) {
    if (!geaendert || (gesichert && geaendert <= gesichert)) return false;
    return jetzt - (gesichert || erste) > WOCHE_MS;
  }
  const leer = () => ({
    trainings: [], wettkampf: null, wochenziele: { schwimmen: null, rad: null, lauf: null },
    meta: { erste: null, geaendert: null, gesichert: null },
  });
  const sicherungsdatei = (d, jetzt) => JSON.stringify({
    app: 'trainer', format: 1, erstellt: new Date(jetzt).toISOString(),
    trainings: d.trainings, wettkampf: d.wettkampf, wochenziele: d.wochenziele,
  }, null, 1);

  // Übernimmt nur bekannte, gültige Angaben. Wirft einen Fehler, statt Teile still wegzulassen.
  function pruefeInhalt(o) {
    const nein = (was) => { throw new Error(was); };
    const num = (v, was, min = 0) => (Number.isFinite(v) && v >= min ? v : nein(was));
    const opt = (v, was, min) => (v == null ? null : num(v, was, min));
    if (!o || !Array.isArray(o.trainings)) nein('Trainings fehlen');
    const werte = (sport, w, plan, wo) => {
      if (!w) nein(wo);
      const zeit = plan ? opt : num;
      const teil = (x) => (x ? { distanz: num(x.distanz, wo, 1), dauer: zeit(x.dauer, wo, 1) } : nein(wo));
      if (sport === 'koppel') return { rad: teil(w.rad), wechsel: opt(w.wechsel, wo), lauf: teil(w.lauf) };
      return DISZIPLINEN.includes(sport) ? teil(w) : { dauer: num(w.dauer, wo, 1) };
    };
    const ids = new Set();
    const trainings = o.trainings.map((t, i) => {
      const wo = `Training ${i + 1} ist unvollständig`;
      if (!t || !Object.hasOwn(SPORT, t.sport) || !istTag(t.datum) || !/^[a-z0-9]+$/.test(t.id) || ids.has(t.id)) nein(wo);
      if (!t.plan && !t.ist) nein(wo);
      if (t.plan && !istTag(t.plan.datum)) nein(wo);
      ids.add(t.id);
      const i2 = t.ist;
      if (i2 && i2.gefuehl != null && ![1, 2, 3, 4, 5].includes(i2.gefuehl)) nein(wo);
      return {
        id: t.id, sport: t.sport, datum: t.datum, angelegt: num(t.angelegt, wo),
        plan: t.plan ? { datum: t.plan.datum, werte: werte(t.sport, t.plan.werte, true, wo) } : null,
        ist: i2 ? {
          werte: werte(t.sport, i2.werte, false, wo), puls: opt(i2.puls, wo), hoehe: opt(i2.hoehe, wo),
          anstrengung: opt(i2.anstrengung, wo), gefuehl: i2.gefuehl ?? null, notiz: String(i2.notiz ?? ''),
        } : null,
      };
    });
    let wettkampf = null;
    if (o.wettkampf) {
      const w = o.wettkampf, wo = 'Der Wettkampf ist unvollständig';
      if (!istTag(w.datum)) nein(wo);
      wettkampf = { name: String(w.name ?? ''), datum: w.datum, wechsel: num(w.wechsel, wo) };
      for (const d of DISZIPLINEN) wettkampf[d] = { distanz: num(w[d]?.distanz, wo, 1), zeit: num(w[d]?.zeit, wo, 1) };
    }
    const wochenziele = {};
    for (const d of DISZIPLINEN) wochenziele[d] = opt(o.wochenziele?.[d], 'Ein Wochenziel ist ungültig', 1);
    return { trainings, wettkampf, wochenziele };
  }
  function liesSicherung(text) {
    let o;
    try { o = JSON.parse(text); } catch { throw new Error('Die Datei ist keine Trainer-Sicherung'); }
    if (o?.app !== 'trainer') throw new Error('Die Datei ist keine Trainer-Sicherung');
    if (o.format !== 1) throw new Error('Die Datei stammt aus einer neueren Fassung der App');
    const erstellt = Date.parse(o.erstellt);
    if (Number.isNaN(erstellt)) throw new Error('Das Datum der Sicherung fehlt');
    return { ...pruefeInhalt(o), meta: { erste: erstellt, geaendert: erstellt, gesichert: erstellt } };
  }

  return {
    SPORT, DISZIPLINEN, SMILEYS, TEMPO_EINHEIT, alsTag, plusTage, tageBis, montag, istTag, fmtTag, liesDistanz, zahl, fmtKm,
    fmtDistanz, uhr, fmtDauer, tempo, tempoZahl, fmtTempo, schneller, tempoUrteil, gesamtdauer, teile,
    nachDatum, wochenstand, vergleichsliste, pflicht, zielGesamt, SPRUECHE, motivation, gpxWerte, gpxSport, sicherungVeraltet, leer, sicherungsdatei,
    pruefeInhalt, liesSicherung,
  };
})();
if (typeof module !== 'undefined') module.exports = Logik;
