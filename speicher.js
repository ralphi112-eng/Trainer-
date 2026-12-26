'use strict';
// Hält alle Daten lokal im Browser des Geräts. Nichts wird übertragen.
const Speicher = (() => {
  const SCHLUESSEL = window.TRAINER_TEST ? 'trainer.test' : 'trainer.daten';
  let daten = Logik.leer();
  let hinweis = '';

  function schreiben(neu) {
    try {
      localStorage.setItem(SCHLUESSEL, JSON.stringify(neu));
    } catch {
      if (!window.TRAINER_TEST) return false;
      hinweis = 'Dieser Browser speichert hier nichts dauerhaft. Eingaben sind nach dem Schließen weg.';
    }
    daten = neu;
    return true;
  }
  function laden() {
    let roh = null;
    try { roh = localStorage.getItem(SCHLUESSEL); } catch { hinweis = 'Dieser Browser erlaubt kein Speichern. Eingaben gehen verloren.'; }
    if (!roh) { daten = Logik.leer(); return false; }
    try {
      const o = JSON.parse(roh);
      daten = { ...Logik.pruefeInhalt(o), meta: { ...Logik.leer().meta, ...o.meta } };
    } catch {
      // Unlesbares nie überschreiben, sondern beiseitelegen.
      try { localStorage.setItem(`${SCHLUESSEL}.defekt.${Date.now()}`, roh); } catch { /* kein Platz */ }
      daten = Logik.leer();
      hinweis = 'Die gespeicherten Daten waren nicht lesbar und wurden beiseitegelegt. Stelle unter „Mehr“ deine letzte Sicherung wieder her.';
    }
    return true;
  }
  // Ändert eine Kopie. Erst wenn das Speichern gelingt, gilt der neue Stand.
  function aendern(fn) {
    const neu = JSON.parse(JSON.stringify(daten));
    fn(neu);
    neu.meta.geaendert = Date.now();
    neu.meta.erste ??= neu.meta.geaendert;
    return schreiben(neu);
  }
  const gesichert = (zeit) => schreiben({ ...daten, meta: { ...daten.meta, gesichert: zeit } });

  return {
    laden, aendern, gesichert, ersetzen: schreiben, SCHLUESSEL,
    get daten() { return daten; }, get hinweis() { return hinweis; },
  };
})();
