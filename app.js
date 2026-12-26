'use strict';
{
  const VERSION = '5';
  const L = Logik;
  const { SPORT, DISZIPLINEN, SMILEYS } = L;
  const $ = (id) => document.getElementById(id);
  const ansicht = $('ansicht');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const heute = () => L.alsTag(new Date());
  const FEHLT = '<span class="fehlt">fehlt</span>';
  const vergleich = { sport: null, wert: 'tempo', hyWert: 'gesamt', a: null, b: null };
  const uebersicht = { art: 'woche', zurueck: 0 };
  const pulswahl = { sport: 'lauf', gruppe: 0 };
  let gezeigterTag = heute();
  let lob = null; // {id, erfolg, spruch}: nur direkt nach dem Eintragen sichtbar

  // ---- Meldungen und Rückfragen ----
  let meldungUhr;
  function melde(text) {
    $('meldung').textContent = text;
    clearTimeout(meldungUhr);
    meldungUhr = setTimeout(() => { $('meldung').textContent = ''; }, 4000);
  }
  function frage(text, ja) {
    const d = $('frage');
    $('frage-text').textContent = text;
    $('frage-ja').textContent = ja;
    d.returnValue = 'nein';
    d.showModal();
    return new Promise((fertig) => d.addEventListener('close', () => fertig(d.returnValue === 'ja'), { once: true }));
  }
  function aendern(fn) {
    const ok = Speicher.aendern(fn);
    if (!ok) melde('Nicht gespeichert: Der Speicher des Geräts ist voll oder gesperrt.');
    return ok;
  }
  const gehe = (ziel) => { location.replace(`#${ziel}`); };
  const finde = (id) => Speicher.daten.trainings.find((t) => t.id === id);

  // ---- Bausteine ----
  const SYMBOLE = {
    hyrox: '<circle cx="12" cy="15" r="6"/><path d="M8.5 10L7.5 5.5Q7.3 3 10 3h4q2.7 0 2.5 2.5L15.5 10"/>',
    schwimmen: '<circle cx="17.5" cy="8" r="2"/><path d="M4 13l6-5.5 4.5 5.5M2 18q2.5-2.2 5 0t5 0 5 0 5 0"/>',
    rad: '<circle cx="5.5" cy="16.5" r="3.7"/><circle cx="18.5" cy="16.5" r="3.7"/><path d="M5.5 16.5l3.7-7h6.3l3 7M9.2 9.5l3.6 7 2.7-7-1-3h2.5M7.7 7h3"/>',
    lauf: '<circle cx="15" cy="4.5" r="2"/><path d="M12.5 21.5l1.2-5.5-3.2-3 2-5-4.3 1.2L7 12.5M12.5 8l3 3.5h3.5M10.5 13l-1.8 4H4.5"/>',
    koppel: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
    kraft: '<path d="M7 7v10M17 7v10M3.5 9.5v5M20.5 9.5v5M7 12h10"/>',
    dehnen: '<circle cx="12" cy="4.5" r="2"/><path d="M12 8.5v5M4.5 9.5l7.5-1 7.5 1M12 13.5l-5 7M12 13.5l5 7"/>',
  };
  const symbol = (s) => `<span class="symbol" style="--f:var(--${s})"><svg viewBox="0 0 24 24" aria-hidden="true">${SYMBOLE[s]}</svg></span>`;
  // Wasser, Straße und Berge: die drei Disziplinen als Kopfbild der Startseite.
  const LANDSCHAFT = '<svg aria-hidden="true" viewBox="0 0 390 230" preserveAspectRatio="none"><defs><linearGradient id="himmel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d6fa3"/><stop offset=".62" stop-color="#2f86b5"/><stop offset="1" stop-color="#ffd9a0"/></linearGradient></defs><rect width="390" height="230" fill="url(#himmel)"/><path fill="#23566d" d="M0 150L60 96l44 38 58-66 70 74 46-34 62 46 50-26v102H0z"/><path d="M0 172q70-36 150-14t140-6 100 0v80H0z" fill="#2b8a57"/><path d="M390 158q-90 2-120 18t-60 26" fill="none" stroke="#f2e9d8" stroke-width="9"/><path d="M390 158q-90 2-120 18t-60 26" fill="none" stroke="#7d8b8c" stroke-width="1.5" stroke-dasharray="7 6"/><path d="M0 200q24-9 48 0t48 0 48 0 48 0 48 0 48 0 48 0 60 0v30H0z" fill="#1f8fc4"/><path d="M0 212q24-9 48 0t48 0 48 0 48 0 48 0 48 0 48 0 60 0v30H0z" fill="#0f6b9c"/></svg>';
  const marke = (w, lang) => (w.koppel ? `<span class="marke">${lang ? 'Koppeltraining' : 'Koppel'}</span>` : w.hyrox ? '<span class="marke">Hyrox</span>' : '');
  const smiley = (n) => (n ? `<span class="smiley" role="img" aria-label="Gefühl: ${SMILEYS[n - 1].t}">${SMILEYS[n - 1].z}</span>` : FEHLT);
  const hyName = (w) => (w.art === 'ganz' ? 'Ganzes Hyrox' : w.stationen.map((s) => L.STATIONEN.find((x) => x.k === s.k).name).join(', '));
  function kurz(t) {
    const w = (t.ist || t.plan).werte;
    if (t.sport === 'hyrox') return [hyName(w), ...(w.dauer ? [L.fmtDauer(w.dauer)] : [])].join(' · ');
    const dist = L.teile(t.sport, w).map((p) => (t.sport === 'koppel' ? `${SPORT[p.sport]} ` : '') + L.fmtDistanz(p.sport, p.distanz));
    const dauer = L.gesamtdauer(t.sport, w);
    return [...dist, ...(dauer ? [L.fmtDauer(dauer)] : [])].join(' · ');
  }
  function eintrag(t) {
    const offen = !t.ist && t.datum < heute();
    const stand = t.ist ? '<span class="stand fertig">✓ erledigt</span>'
      : `<span class="stand ${offen ? 'offen' : ''}">${offen ? 'offen' : 'geplant'}</span>`;
    const tag = t.datum === heute() ? 'Heute' : L.fmtTag(t.datum, { weekday: 'short', day: '2-digit', month: '2-digit' });
    return `<li><a href="#training-${t.id}">${symbol(t.sport)}
      <span class="zeile"><b>${SPORT[t.sport]}</b>${stand}</span>
      <span class="zeile"><span>${kurz(t)}</span>${t.ist?.gefuehl ? smiley(t.ist.gefuehl) : ''}</span>
      <span class="klein">${tag}</span></a>
      ${!t.ist && t.datum <= heute() ? `<a class="knopf" href="#abhaken-${t.id}" aria-label="${SPORT[t.sport]} vom ${L.fmtTag(t.datum)} abhaken">Abhaken</a>` : ''}</li>`;
  }
  const liste = (ts) => `<ul class="liste">${ts.map(eintrag).join('')}</ul>`;
  const kopf = (titel, knopf = '', mehr = '') => `<div class="szene${mehr ? ' gross' : ''}">${LANDSCHAFT}<div class="kopf"><h1 tabindex="-1">${titel}</h1>${knopf}</div>${mehr}</div>`;
  const NEU = '<a class="knopf haupt" href="#neu">+ Training</a>';

  // Tage bis zu Triathlon und Hyrox
  function countdown() {
    const { wettkampf, hyrox } = Speicher.daten, h = heute();
    const ziele = [[wettkampf, 'Wettkampf'], [hyrox, 'Hyrox']].filter(([z]) => z).sort(([a], [b]) => (a.datum < b.datum ? -1 : 1));
    if (!ziele.length) return '<a class="wettkampf" href="#ziele">Wettkampf eintragen</a>';
    return ziele.map(([z, sonst]) => {
      const n = L.tageBis(h, z.datum), name = esc(z.name || sonst), am = L.fmtTag(z.datum);
      return `<a class="wettkampf${ziele.length > 1 ? ' klein2' : ''}" href="#ziele">${n > 0 ? `<b>${n}</b><span>${n === 1 ? 'Tag' : 'Tage'} bis: ${name}<br>${am}</span>` : `<span>${n === 0 ? `Heute: ${name}` : `${name} war am ${am}`}</span>`}</a>`;
    }).join('');
  }
  const kmH = (sek) => `${Math.floor(Math.round(sek / 60) / 60)}:${String(Math.round(sek / 60) % 60).padStart(2, '0')}\u00a0Std.`;

  function zielbalken() {
    const { trainings, wochenziele } = Speicher.daten;
    const stand = L.wochenstand(trainings, heute());
    return `<div class="kasten">${DISZIPLINEN.map((d) => {
      const z = wochenziele[d];
      return `<div class="ziel" style="--f:var(--${d})"><div><b>${SPORT[d]}</b><span>${z ? `${L.fmtKm(stand[d])} von ${L.fmtKm(z)}` : `${L.fmtKm(stand[d])} <span class="klein">(kein Ziel)</span>`}</span></div>${
        z ? `<div class="balken"><i style="width:${Math.min(100, (stand[d] / z) * 100)}%"></i></div>` : ''}</div>`;
    }).join('')}</div>`;
  }

  // ---- Ansichten ----
  const ansichten = {
    woche() {
      const { trainings, tage, meta } = Speicher.daten;
      const h = heute(), von = L.montag(h), bis = L.plusTage(von, 6);
      const kurzTag = { day: 'numeric', month: 'long' };
      const inWoche = trainings.filter((t) => t.datum >= von && t.datum <= bis).sort(L.nachDatum);
      const alt = trainings.filter((t) => !t.ist && t.datum < von).sort(L.nachDatum);
      let html = '';
      if (Speicher.hinweis) html += `<div class="hinweis"><p>${esc(Speicher.hinweis)}</p></div>`;
      if (navigator.standalone === false && !window.TRAINER_TEST) {
        html += '<div class="hinweis"><p><b>Zuerst auf den Home-Bildschirm legen</b></p><p>Tippe in Safari auf „Teilen“ (evtl. hinter „…“), dann auf „Zum Home-Bildschirm“. Trage Trainings erst in der App dort ein: Was du hier in Safari eingibst, erscheint dort nicht.</p></div>';
      }
      if (L.sicherungVeraltet(meta, Date.now())) {
        html += `<div class="hinweis" id="sicherung-alt"><p>${meta.gesichert ? `Letzte Sicherung: ${L.fmtTag(L.alsTag(new Date(meta.gesichert)))}. Seitdem hat sich etwas geändert.` : 'Deine Daten sind noch nicht gesichert.'}</p><button type="button" data-tun="sichern">Jetzt sichern</button></div>`;
      }
      const last = L.belastung(trainings, h);
      if (last.warnung) html += `<div class="hinweis" id="belastung-warnung"><p><b>Viel auf einmal</b></p><p>Diese Woche liegst du ${last.prozent} % über dem Schnitt der letzten vier Wochen. Achte auf Erholung.</p><p><a href="#belastung">Belastung ansehen</a></p></div>`;
      html += `<p class="klein">${L.fmtTag(von, kurzTag)} bis ${L.fmtTag(bis, kurzTag)}</p>${zielbalken()}`;
      html += '<h2>Trainings diese Woche</h2>';
      html += inWoche.length ? liste(inWoche) : '<p class="kasten">Diese Woche steht noch kein Training an.</p>';
      if (alt.length) html += `<h2>Noch offen von früher</h2>${liste(alt)}`;
      const heuteEintrag = tage.some((t) => t.datum === h);
      html += `<div class="knoepfe stapel"><a class="knopf" href="#kopieren">Woche kopieren</a><a class="knopf" href="#tag${heuteEintrag ? `-${h.replaceAll('-', '')}` : ''}">Schlaf und Beschwerden ${heuteEintrag ? 'von heute ändern' : 'eintragen'}</a></div>`;
      return kopf('Aktuelle Woche', NEU, countdown()) + html;
    },

    trainings() {
      const alle = [...Speicher.daten.trainings].sort(L.nachDatum);
      const geplant = alle.filter((t) => !t.ist), fertig = alle.filter((t) => t.ist).reverse();
      let html = kopf('Trainings', NEU);
      if (!alle.length) return `${html}<p class="kasten">Noch keine Trainings. Mit „+ Training“ trägst du das erste ein.</p>`;
      if (geplant.length) html += `<h2>Geplant und offen</h2>${liste(geplant)}`;
      const gruppen = {};
      for (const t of fertig) (gruppen[t.datum.slice(0, 7)] ||= []).push(t);
      for (const [m, ts] of Object.entries(gruppen)) html += `<h2>${L.fmtTag(`${m}-01`, { month: 'long', year: 'numeric' })}</h2>${liste(ts)}`;
      return html;
    },

    training(id) {
      const t = finde(id);
      if (!t) return nichtDa();
      const koppel = t.sport === 'koppel';
      const tempoText = (s, w) => { const x = w && L.tempo(s, w.distanz, w.dauer); return x ? L.fmtTempo(s, x) : null; };
      const dauer = (s) => (s == null ? null : L.fmtDauer(s));
      const zeilen = [['Datum', t.plan && L.fmtTag(t.plan.datum), t.ist && L.fmtTag(t.datum)]];
      const je = (name, f) => zeilen.push([name, t.plan && f(t.plan.werte), t.ist && f(t.ist.werte)]);
      const block = (s, g, vor) => {
        je(`${vor}Distanz`, (w) => L.fmtDistanz(s, g(w).distanz));
        je(`${vor}Dauer`, (w) => dauer(g(w).dauer));
        je(`${vor}Tempo`, (w) => tempoText(s, g(w)));
      };
      if (koppel) {
        block('rad', (w) => w.rad, 'Rad: ');
        je('Wechselzeit', (w) => dauer(w.wechsel));
        block('lauf', (w) => w.lauf, 'Laufen: ');
        je('Gesamtdauer', (w) => dauer(L.gesamtdauer('koppel', w)));
      } else if (t.sport === 'hyrox') {
        je('Art', (w) => (w.art === 'ganz' ? 'Ganzes Hyrox' : 'Einzelne Stationen'));
        je('Gesamtdauer', (w) => dauer(w.dauer));
        for (const x of L.HYROX_REIHE) {
          const teil = (w) => w && L.hyroxTeile(w).find((y) => y.k === x.k);
          if (!teil(t.plan?.werte) && !teil(t.ist?.werte)) continue;
          je(x.name, (w) => { const y = teil(w); return y ? `${y.dauer ? `<b>${L.fmtDauer(y.dauer)}</b><br>` : ''}<span class="klein">${mengeText(x, y)}</span>` : null; });
        }
      } else if (DISZIPLINEN.includes(t.sport)) block(t.sport, (w) => w, '');
      else je('Dauer', (w) => dauer(w.dauer));
      const beide = t.plan && t.ist;
      const zelle = (x) => (x == null ? '<span class="fehlt">–</span>' : x);
      let html = kopf(`${symbol(t.sport)}${SPORT[t.sport]}`);
      if (lob) html += `<div class="lob" role="status">${lob.erfolg ? `<b>${lob.erfolg}</b>` : ''}<p>${lob.spruch}</p></div>`;
      html += `<p class="stand ${t.ist ? 'fertig' : 'offen'}">${t.ist ? '✓ erledigt' : t.datum < heute() ? 'offen, noch nicht abgehakt' : 'geplant'}</p>`;
      if (!t.ist) html += `<div class="knoepfe" style="margin:0 0 14px"><a class="knopf haupt" href="#abhaken-${t.id}">Abhaken</a></div>`;
      html += `<table>${beide ? '<thead><tr><th scope="col"></th><th scope="col">Geplant</th><th scope="col">Erledigt</th></tr></thead>' : ''}<tbody>${
        zeilen.map(([n, p, i]) => `<tr><th scope="row">${n}</th>${beide ? `<td>${zelle(p)}</td><td>${zelle(i)}</td>` : `<td>${zelle(t.ist ? i : p)}</td>`}</tr>`).join('')}</tbody></table>`;
      if (t.ist) {
        const i = t.ist;
        html += `<h2>So war es</h2><table><tbody>
          <tr><th scope="row">Gefühl</th><td>${i.gefuehl ? `${smiley(i.gefuehl)} ${SMILEYS[i.gefuehl - 1].t}` : FEHLT}</td></tr>
          <tr><th scope="row">Anstrengung</th><td>${i.anstrengung ? `${i.anstrengung} von 10` : FEHLT}</td></tr>
          <tr><th scope="row">Puls</th><td>${i.puls ? `${i.puls} Schläge/min` : FEHLT}</td></tr>
          ${['rad', 'lauf', 'koppel'].includes(t.sport) ? `<tr><th scope="row">Höhenmeter</th><td>${i.hoehe != null ? `${L.zahl(i.hoehe)} m` : FEHLT}</td></tr>` : ''}
          ${i.notiz ? `<tr><th scope="row">Notiz</th><td class="notiz">${esc(i.notiz)}</td></tr>` : ''}</tbody></table>`;
      }
      return `${html}<div class="knoepfe"><a class="knopf" href="#aendern-${t.id}">${t.ist ? 'Ändern' : 'Ändern, verschieben'}</a><button type="button" class="weg" data-tun="loeschen" data-id="${t.id}">Löschen</button></div>`;
    },

    neu: () => trainingsformular(null, 'neu'),
    aendern: (id) => (finde(id) ? trainingsformular(finde(id), 'aendern') : nichtDa()),
    abhaken: (id) => (finde(id) && !finde(id).ist ? trainingsformular(finde(id), 'abhaken') : nichtDa()),

    vergleich() {
      const { trainings } = Speicher.daten;
      if (!vergleich.sport) {
        const letzte = trainings.filter((t) => t.ist && L.teile(t.sport, t.ist.werte).length).sort(L.nachDatum).pop();
        vergleich.sport = letzte?.sport === 'hyrox' ? 'hyrox' : letzte ? L.teile(letzte.sport, letzte.ist.werte).pop().sport : 'lauf';
      }
      const s = vergleich.sport, werte = L.vergleichsliste(trainings, s);
      let html = kopf('Vergleich');
      html += auswahl('v-sport', 'Sportart', [...DISZIPLINEN, 'hyrox'].map((d) => [d, SPORT[d]]), s);
      if (s === 'hyrox') return html + hyroxVergleich(trainings);
      if (!werte.length) return `${html}<p class="kasten">Noch kein erledigtes Training in dieser Sportart.</p>`;
      html += '<h2>Verlauf</h2>';
      html += `<div class="feld"><label for="v-wert">Wert</label><select id="v-wert">${Object.entries(MERKMALE).filter(([k]) => k !== 'zeit').map(([k, m]) => `<option value="${k}"${k === vergleich.wert ? ' selected' : ''}>${m.name}</option>`).join('')}</select></div>`;
      html += `<div class="kasten verlauf">${kurve(werte, s, vergleich.wert)}</div>`;
      html += `<ul class="liste">${werte.map((w) => `<li><a href="#training-${w.id}">${symbol(s)}<span class="zeile"><b>${L.fmtTag(w.datum)}</b>${marke(w, true)}</span><span>${L.fmtDistanz(s, w.distanz)} · ${w.dauer ? L.fmtDauer(w.dauer) : `Dauer ${FEHLT}`}</span><span class="zeile"><span>${w.tempo ? L.fmtTempo(s, w.tempo) : `Tempo ${FEHLT}`} · Puls ${w.puls || FEHLT}</span>${w.gefuehl ? smiley(w.gefuehl) : `<span>Gefühl ${FEHLT}</span>`}</span></a></li>`).join('')}</ul>`;
      html += '<h2>Zwei Trainings direkt</h2>';
      if (werte.length < 2) return `${html}<p class="kasten">Dafür brauchst du mindestens zwei Trainings in dieser Sportart.</p>`;
      const da = (id) => werte.find((w) => w.id === id);
      const a = da(vergleich.a) || werte.at(-2), b = da(vergleich.b) || werte.at(-1);
      const wahl = (id, name, x) => `<div class="feld"><label for="${id}">${name}</label><select id="${id}">${[...werte].reverse().map((w) => `<option value="${w.id}"${w.id === x.id ? ' selected' : ''}>${L.fmtTag(w.datum)}, ${L.fmtDistanz(s, w.distanz)}${w.dauer ? `, ${L.fmtDauer(w.dauer)}` : ''}${w.koppel ? ' (Koppel)' : w.hyrox ? ' (Hyrox)' : ''}</option>`).join('')}</select></div>`;
      html += wahl('v-a', 'Erstes Training', a) + wahl('v-b', 'Zweites Training', b);
      const spalte = (w) => `<th scope="col">${L.fmtTag(w.datum, { day: '2-digit', month: '2-digit', year: '2-digit' })}${marke(w) ? `<br>${marke(w)}` : ''}</th>`;
      return `${html}<table id="v-tabelle"><thead><tr><th scope="col"></th>${spalte(a)}${spalte(b)}</tr></thead><tbody>${
        ['distanz', 'dauer', 'tempo', 'puls', 'gefuehl'].map((k) => `<tr><th scope="row">${MERKMALE[k].name}</th>${[a, b].map((w) => `<td>${w[k] == null ? FEHLT : k === 'gefuehl' ? smiley(w[k]) : MERKMALE[k].text(w[k], s)}</td>`).join('')}</tr>`).join('')}</tbody></table>${
        [a, b].some((w) => w.koppel || w.hyrox) ? '<p class="klein">Bei Koppeltraining und Hyrox gelten Puls und Gefühl für die ganze Einheit.</p>' : ''}`;
    },

    ziele() {
      const { trainings, wettkampf: w } = Speicher.daten;
      let html = `${kopf('Ziele')}<h2 style="margin-top:0">Diese Woche</h2>${zielbalken()}<a class="knopf" href="#wochenziele">Wochenziele ändern</a><h2>Triathlon</h2>`;
      if (!w) return `${html}<p class="kasten">Noch kein Wettkampf eingetragen.</p><a class="knopf haupt" href="#wettkampf">Wettkampf eintragen</a>${hyroxZiel()}`;
      html += `<div class="kasten"><b>${esc(w.name || 'Wettkampf')}</b><br>${L.fmtTag(w.datum)}<br>Zielzeit gesamt: <b id="ziel-gesamt">${L.fmtDauer(L.zielGesamt(w))}</b> <span class="klein">(davon Wechsel ${L.fmtDauer(w.wechsel)})</span></div>`;
      for (const d of DISZIPLINEN) {
        const noetig = L.tempo(d, w[d].distanz, w[d].zeit), alle = L.vergleichsliste(trainings, d).filter((x) => !x.hyrox);
        const zeile = (name, x) => {
          const u = L.tempoUrteil(d, x.tempo, noetig);
          return `<tr><th scope="row">${name}<br>${L.fmtTag(x.datum, { day: '2-digit', month: '2-digit' })}, ${L.fmtDistanz(d, x.distanz)}${x.koppel ? ' <span class="marke">Koppel</span>' : ''}</th><td><b>${L.fmtTempo(d, x.tempo)}</b><br><span class="${u.erreicht ? 'gut' : 'mies'}">${u.text}</span></td></tr>`;
        };
        const letztes = alle.at(-1), bestes = alle.reduce((m, x) => (!m || L.schneller(d, x.tempo, m.tempo) ? x : m), null);
        html += `<h2>${symbol(d)}${SPORT[d]}</h2><table class="halb" id="ziel-${d}"><tbody><tr><th scope="row">Nötig im Wettkampf<br>${L.fmtDistanz(d, w[d].distanz)} in ${L.fmtDauer(w[d].zeit)}</th><td><b>${L.fmtTempo(d, noetig)}</b></td></tr>${
          letztes ? zeile('Letztes Training', letztes) + (bestes.id !== letztes.id ? zeile('Schnellstes Training', bestes) : '') : '<tr><th scope="row">Dein Training</th><td class="fehlt">noch keins erledigt</td></tr>'}</tbody></table>`;
      }
      return `${html}<div class="knoepfe"><a class="knopf" href="#wettkampf">Wettkampf ändern</a><button type="button" class="weg" data-tun="wettkampf-loeschen">Löschen</button></div>${hyroxZiel()}`;
    },

    wochenziele() {
      const z = Speicher.daten.wochenziele;
      return `${kopf('Wochenziele')}<p class="klein">Kilometer je Woche. Leer heißt: kein Ziel.</p><form id="formular" data-art="wochenziele" novalidate>${
        DISZIPLINEN.map((d) => feld(`z-${d}`, SPORT[d], { einheit: 'km', wert: kmText(z[d]) })).join('')}${ENDE}</form>`;
    },

    wettkampf() {
      const w = Speicher.daten.wettkampf;
      return `${kopf('Wettkampf')}${LEGENDE}<form id="formular" data-art="wettkampf" novalidate>
        ${feld('w-name', 'Name', { frei: true, wert: w?.name, modus: 'text' })}${feld('w-datum', 'Termin', { typ: 'date', wert: w?.datum })}
        ${DISZIPLINEN.map((d) => `<h2>${SPORT[d]}</h2>${feld(`w-${d}`, 'Distanz', { einheit: d === 'schwimmen' ? 'm' : 'km', wert: w && (d === 'schwimmen' ? w[d].distanz : kmText(w[d].distanz)) })}${dauerfeld(`w-${d}-zeit`, 'Zielzeit', w?.[d].zeit)}<p class="tempo" data-tempo="${d}"></p>`).join('')}
        <h2>Wechsel</h2>${dauerfeld('w-wechsel', 'Zielzeit für beide Wechsel zusammen', w?.wechsel)}
        <p class="kasten">Gesamtzeit: <b id="w-gesamt"></b></p>${ENDE}</form>`;
    },

    hyrox() {
      const z = Speicher.daten.hyrox;
      return `${kopf('Hyrox-Wettkampf')}${LEGENDE}<form id="formular" data-art="hyrox" novalidate>${feld('h-name', 'Name', { frei: true, wert: z?.name, modus: 'text' })}${feld('h-datum', 'Termin', { typ: 'date', wert: z?.datum })}${dauerfeld('h-zeit', 'Zielzeit gesamt', z?.zeit)}${ENDE}</form>`;
    },

    auswertung: () => `${kopf('Auswertung')}<ul class="liste menue">${[
      ['vergleich', 'Vergleich', 'Verlauf je Sportart und zwei Trainings nebeneinander'],
      ['uebersicht', 'Wochen und Monate', 'Kilometer, Stunden und Plan gegen Ist'],
      ['bestleistungen', 'Bestleistungen', 'Längste Strecke und schnellstes Tempo'],
      ['belastung', 'Belastung', 'Trainingszeit pro Woche'],
      ['puls', 'Puls und Gefühl', 'Wirst du bei gleichem Puls schneller?'],
      ['tage', 'Schlaf und Beschwerden', 'Deine Einträge nach Datum'],
    ].map(([z, n, t]) => `<li><a href="#${z}"><b>${n}</b><span class="klein">${t}</span></a></li>`).join('')}</ul>`,

    uebersicht() {
      const { trainings } = Speicher.daten, woche = uebersicht.art === 'woche', h = heute();
      let von, bis, titel;
      if (woche) {
        von = L.plusTage(L.montag(h), -7 * uebersicht.zurueck);
        bis = L.plusTage(von, 6);
        titel = `${L.fmtTag(von, { day: '2-digit', month: '2-digit' })} bis ${L.fmtTag(bis, { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
      } else {
        const m = Number(h.slice(0, 4)) * 12 + Number(h.slice(5, 7)) - 1 - uebersicht.zurueck;
        von = `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-01`;
        bis = L.plusTage(`${Math.floor((m + 1) / 12)}-${String(((m + 1) % 12) + 1).padStart(2, '0')}-01`, -1);
        titel = L.fmtTag(von, { month: 'long', year: 'numeric' });
      }
      const z = L.zeitraum(trainings, von, bis);
      const zeilen = Object.entries(z.je).filter(([d, x]) => DISZIPLINEN.includes(d) || x.dauer);
      let html = `${kopf('Wochen und Monate')}${auswahl('u-art', 'Zeitraum', [['woche', 'Woche'], ['monat', 'Monat']], uebersicht.art)}
        <div class="blaettern"><button type="button" data-tun="blaettern" data-n="1" aria-label="${woche ? 'Woche' : 'Monat'} davor">‹</button><b id="u-titel">${titel}</b><button type="button" data-tun="blaettern" data-n="-1" aria-label="${woche ? 'Woche' : 'Monat'} danach"${uebersicht.zurueck ? '' : ' disabled'}>›</button></div>
        <table id="u-summe"><thead><tr><th scope="col">Sportart</th><th scope="col">Strecke</th><th scope="col">Zeit</th></tr></thead><tbody>${zeilen.map(([d, x]) => `<tr><th scope="row">${SPORT[d]}</th><td>${DISZIPLINEN.includes(d) ? L.fmtKm(x.distanz) : '–'}</td><td>${kmH(x.dauer)}</td></tr>`).join('')}<tr><th scope="row"><b>Gesamt</b></th><td>${z.anzahl} ${z.anzahl === 1 ? 'Training' : 'Trainings'}</td><td><b>${kmH(z.gesamt)}</b></td></tr></tbody></table>`;
      const notizen = [z.wechsel && 'Die Gesamtzeit enthält auch Wechselzeiten aus Koppeltrainings.', z.je.hyrox.dauer && 'Laufkilometer aus Hyrox zählen bei Laufen, die Zeit steht bei Hyrox.'].filter(Boolean);
      if (notizen.length) html += `<p class="klein">${notizen.join(' ')}</p>`;
      if (woche) {
        const p = L.planGegenIst(trainings, von);
        html += `<h2>Plan gegen Ist</h2><div class="kasten" id="u-plan"><b>${p.geplant ? `${p.geschafft} von ${p.geplant} geplant geschafft` : 'Nichts geplant'}</b>${p.geplant ? `<div class="balken" style="--f:var(--haupt)"><i style="width:${(p.geschafft / p.geplant) * 100}%"></i></div>` : ''}${p.extra ? `<p>${p.extra} zusätzlich</p>` : ''}</div>`;
        const da = DISZIPLINEN.filter((d) => Object.values(p.km[d]).some((x) => x));
        if (da.length) html += `<table id="u-km" class="eng"><thead><tr><th scope="col">km</th><th scope="col">Geplant</th><th scope="col">Geschafft</th><th scope="col">Zusätzlich</th></tr></thead><tbody>${da.map((d) => `<tr><th scope="row">${SPORT[d]}</th>${['plan', 'ist', 'extra'].map((k) => `<td>${L.zahl(p.km[d][k] / 1000, 1)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      }
      return html;
    },

    belastung() {
      const b = L.belastung(Speicher.daten.trainings, heute()), max = Math.max(...b.reihe.map((w) => w.dauer), 1);
      let html = `${kopf('Belastung')}<p>Trainingszeit pro Woche, alle Sportarten zusammen.</p><div class="kasten" id="b-reihe">${b.reihe.map((w, i) => `<div class="ziel" style="--f:var(--haupt)"><div><span>${i === b.reihe.length - 1 ? '<b>Diese Woche</b>' : `ab ${L.fmtTag(w.montag, { day: '2-digit', month: '2-digit' })}`}</span><span>${kmH(w.dauer)}</span></div><div class="balken"><i style="width:${(w.dauer / max) * 100}%"></i></div></div>`).join('')}</div>`;
      if (b.schnitt == null) html += '<p class="kasten">Für einen Vergleich braucht die App vier volle Wochen mit Trainings.</p>';
      else html += `<div class="${b.warnung ? 'hinweis' : 'kasten'}"><p style="margin:0">Der Schnitt der vier Wochen davor ist <b>${kmH(b.schnitt)}</b> ${b.warnung ? `Diese Woche liegst du ${b.prozent} % darüber. Achte auf Erholung.` : 'Diese Woche liegst du nicht zu weit darüber.'}</p></div>`;
      return `${html}<p class="klein">Die App warnt bei mehr als 30 % über dem Schnitt. Das ist ein grober Richtwert und keine medizinische Beurteilung.</p>`;
    },

    bestleistungen() {
      const { trainings } = Speicher.daten;
      return kopf('Bestleistungen') + DISZIPLINEN.map((d) => {
        const b = L.bestleistungen(trainings, d);
        const zeile = (name, x, wert) => `<li><a href="#training-${x.id}">${symbol(d)}<span class="klein">${name}</span><span class="zeile"><b>${wert}</b>${marke(x)}</span><span class="klein">${L.fmtTag(x.datum)}</span></a></li>`;
        return `<h2>${SPORT[d]}</h2>${b.laengste ? `<ul class="liste" id="best-${d}">${zeile('Längste Strecke', b.laengste, L.fmtDistanz(d, b.laengste.distanz))}${zeile('Schnellstes Tempo', b.schnellste, L.fmtTempo(d, b.schnellste.tempo))}</ul>` : '<p class="kasten">Noch kein erledigtes Training.</p>'}`;
      }).join('') + '<p class="klein">Das Tempo ist der Durchschnitt des ganzen Trainings. Läufe aus Hyrox zählen hier nicht.</p>';
    },

    puls() {
      const s = pulswahl.sport, gruppen = L.pulsgruppen(Speicher.daten.trainings, s);
      let html = `${kopf('Puls und Gefühl')}${auswahl('p-sport', 'Sportart', DISZIPLINEN.map((d) => [d, SPORT[d]]), s)}`;
      const fuss = '<p class="klein">Verglichen werden Trainings mit höchstens 5 Schlägen Unterschied. Koppeltraining und Hyrox fehlen, weil ihr Puls für die ganze Einheit gilt. Strecke, Höhenmeter und Wetter sind nicht herausgerechnet.</p>';
      if (!gruppen.length) return `${html}<p class="kasten">Noch zu wenige Trainings: Du brauchst mindestens drei mit ähnlichem Puls.</p>${fuss}`;
      const g = gruppen[pulswahl.gruppe] || gruppen[0], bereich = (x) => (x.von === x.bis ? `${x.von}` : `${x.von} bis ${x.bis}`);
      if (gruppen.length > 1) html += `<div class="feld"><label for="p-gruppe">Pulsbereich</label><select id="p-gruppe">${gruppen.map((x, i) => `<option value="${i}"${x === g ? ' selected' : ''}>${bereich(x)} (${x.liste.length} Trainings)</option>`).join('')}</select></div>`;
      const satzTrend = g.trend.richtung === 'gleich' ? 'Dein Tempo ist etwa gleich geblieben.' : `Du bist ${g.trend.richtung} geworden: rund ${L.fmtTempo(s, g.trend.diff)}.`;
      html += `<div class="kasten" id="p-trend"><b>Bei Puls ${bereich(g)}</b><p style="margin-bottom:0">${satzTrend}</p></div><div class="kasten verlauf">${kurve(g.liste, s, 'tempo')}</div>`;
      return `${html}<ul class="liste">${g.liste.map((w) => `<li><a href="#training-${w.id}">${symbol(s)}<b>${L.fmtTag(w.datum)}</b><span class="zeile"><span>${L.fmtTempo(s, w.tempo)} · Puls ${w.puls}</span>${w.gefuehl ? smiley(w.gefuehl) : `<span>Gefühl ${FEHLT}</span>`}</span></a></li>`).join('')}</ul>${fuss}`;
    },

    tage() {
      const tage = [...Speicher.daten.tage].sort((a, b) => (a.datum < b.datum ? 1 : -1));
      return `${kopf('Schlaf und Beschwerden', '<a class="knopf" href="#tag">+ Eintrag</a>')}${tage.length ? `<ul class="liste menue">${tage.map((t) => `<li><a href="#tag-${t.datum.replaceAll('-', '')}"><span class="zeile"><b>${L.fmtTag(t.datum)}</b><span>${t.schlaf != null ? `${L.zahl(t.schlaf, 2)}\u00a0Std. Schlaf` : ''}</span></span>${t.beschwerden ? `<span class="notiz">${esc(t.beschwerden)}</span>` : ''}</a></li>`).join('')}</ul>` : '<p class="kasten">Noch keine Einträge.</p>'}<p class="klein">Die App wertet das nicht medizinisch aus. Hast du länger Beschwerden, frag eine Ärztin oder einen Arzt.</p>`;
    },
    tag(id) {
      const t = Speicher.daten.tage.find((x) => x.datum.replaceAll('-', '') === id);
      return `${kopf(t ? 'Eintrag ändern' : 'Neuer Eintrag')}${LEGENDE}<form id="formular" data-art="tag" data-alt="${t?.datum ?? ''}" novalidate>${feld('t-datum', 'Datum', { typ: 'date', wert: t?.datum ?? heute() })}${feld('t-schlaf', 'Schlaf', { frei: true, einheit: 'Stunden', wert: t?.schlaf == null ? '' : String(t.schlaf).replace('.', ',') })}<div class="feld"><label for="t-text">Beschwerden <small>(freiwillig)</small></label><textarea id="t-text" rows="3">${esc(t?.beschwerden ?? '')}</textarea></div>${ENDE}</form>${t ? `<div class="knoepfe"><button type="button" class="weg" data-tun="tag-loeschen" data-id="${t.datum}">Eintrag löschen</button></div>` : ''}`;
    },

    kopieren() {
      const { trainings } = Speicher.daten, mo = L.montag(heute());
      const quellen = [...new Set(trainings.filter((t) => t.plan).map((t) => L.montag(t.plan.datum)))].sort().reverse();
      if (!quellen.length) return `${kopf('Woche kopieren')}<p class="kasten">Es gibt noch keine geplanten Trainings.</p>`;
      const name = (w) => `${w === mo ? 'Diese Woche: ' : w === L.plusTage(mo, 7) ? 'Nächste Woche: ' : ''}${L.fmtTag(w, { day: '2-digit', month: '2-digit' })} bis ${L.fmtTag(L.plusTage(w, 6), { day: '2-digit', month: '2-digit', year: '2-digit' })}`;
      const von = quellen.includes(mo) ? mo : quellen[0];
      const ziele = Array.from({ length: 27 }, (_, i) => L.plusTage(mo, 7 * i)), nach = L.plusTage(von < mo ? mo : von, von < mo ? 0 : 7);
      const opt = (w, x) => `<option value="${w}"${w === x ? ' selected' : ''}>${name(w)}</option>`;
      return `${kopf('Woche kopieren')}<p>Übernommen werden alle geplanten Trainings der Woche, auch schon abgehakte. Ergebnisse kommen nicht mit.</p><form id="formular" data-art="kopieren" novalidate><div class="feld"><label for="k-von">Diese Woche kopieren</label><select id="k-von">${quellen.map((w) => opt(w, von)).join('')}</select></div><ul class="kasten" id="k-liste"></ul>
        <div class="feld" data-feld="k-nach"><label for="k-nach">In diese Woche</label><select id="k-nach">${ziele.map((w) => opt(w, nach)).join('')}</select><p class="fehler" id="k-nach-f"></p></div><div class="knoepfe"><button type="button" data-tun="zurueck">Abbrechen</button><button class="haupt">Kopieren</button></div></form>`;
    },

    mehr() {
      const { meta } = Speicher.daten;
      return `${kopf('Mehr')}<h2 style="margin-top:0">Daten sichern</h2><div class="kasten"><p style="margin-top:0">Deine Daten liegen nur auf diesem Gerät. Sichere sie regelmäßig in eine Datei, zum Beispiel über „In Dateien sichern“.</p><p id="letzte-sicherung"><b>Letzte Sicherung:</b> ${meta.gesichert ? `${L.fmtTag(L.alsTag(new Date(meta.gesichert)))}, ${new Date(meta.gesichert).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` : 'noch keine'}</p>
        <div class="knoepfe stapel"><button type="button" class="haupt" data-tun="sichern">Daten sichern</button><button type="button" data-tun="wiederherstellen">Aus Datei wiederherstellen</button></div><input type="file" id="datei" accept=".json,application/json" hidden></div>
        <h2>Feedback</h2><button type="button" data-tun="feedback">Feedback geben</button><p class="klein" style="margin-top:28px">Trainer, Version ${VERSION}${window.TRAINER_TEST ? ' (Testfassung)' : ''}</p>`;
    },
  };
  const mengeText = (x, y) => `${L.zahl(y.menge)}\u00a0${x.einheit}${y.kg ? `, ${L.zahl(y.kg, 1)}\u00a0kg` : ''}`;
  const nichtDa = () => `${kopf('Nicht gefunden')}<p class="kasten">Dieses Training gibt es nicht mehr.</p><a class="knopf" href="#trainings">Zu den Trainings</a>`;

  function hyroxZiel() {
    const { hyrox: z, trainings } = Speicher.daten, titel = `<h2>${symbol('hyrox')}Hyrox</h2>`;
    if (!z) return `${titel}<p class="kasten">Noch kein Hyrox-Wettkampf eingetragen.</p><a class="knopf" href="#hyrox">Hyrox eintragen</a>`;
    const alle = L.hyroxListe(trainings, 'gesamt').filter((x) => x.voll);
    const zeile = (name, x) => {
      const d = x.zeit - z.zeit;
      return `<tr><th scope="row">${name}<br>${L.fmtTag(x.datum, { day: '2-digit', month: '2-digit', year: '2-digit' })}</th><td><b>${L.fmtDauer(x.zeit)}</b><br><span class="${d <= 0 ? 'gut' : 'mies'}">${d === 0 ? 'genau die Zielzeit' : `${L.fmtDauer(Math.abs(d))} ${d < 0 ? 'schneller' : 'langsamer'} als das Ziel`}</span></td></tr>`;
    };
    const letztes = alle.at(-1), bestes = alle.reduce((m, x) => (!m || x.zeit < m.zeit ? x : m), null);
    return `${titel}<div class="kasten"><b>${esc(z.name || 'Hyrox')}</b><br>${L.fmtTag(z.datum)}</div><table class="halb" id="ziel-hyrox"><tbody><tr><th scope="row">Zielzeit</th><td><b>${L.fmtDauer(z.zeit)}</b></td></tr>${letztes ? zeile('Letztes ganzes Hyrox', letztes) + (bestes.id !== letztes.id ? zeile('Schnellstes ganzes Hyrox', bestes) : '') : '<tr><th scope="row">Dein Training</th><td class="fehlt">noch kein ganzes Hyrox mit den Wettkampfstrecken</td></tr>'}</tbody></table><div class="knoepfe"><a class="knopf" href="#hyrox">Hyrox ändern</a><button type="button" class="weg" data-tun="hyrox-loeschen">Löschen</button></div>`;
  }
  function hyroxVergleich(trainings) {
    const alle = trainings.filter((t) => t.ist && t.sport === 'hyrox').sort(L.nachDatum);
    if (!alle.length) return '<p class="kasten">Noch kein erledigtes Hyrox-Training.</p>';
    const werte = L.hyroxWerte(trainings);
    if (!werte.some((w) => w.wert === vergleich.hyWert)) vergleich.hyWert = 'gesamt';
    const punkte = L.hyroxListe(trainings, vergleich.hyWert);
    let html = `<h2>Verlauf</h2><div class="feld"><label for="v-hy">Wert</label><select id="v-hy">${werte.map((w) => `<option value="${w.wert}"${w.wert === vergleich.hyWert ? ' selected' : ''}>${w.name}</option>`).join('')}</select></div>`;
    html += punkte.length ? `<div class="kasten verlauf">${kurve(punkte, 'hyrox', 'zeit')}</div><ul class="liste">${punkte.map((p) => `<li><a href="#training-${p.id}">${symbol('hyrox')}<span class="zeile"><b>${L.fmtTag(p.datum)}</b><span class="klein">${p.ganz ? 'Ganzes Hyrox' : 'Einzeln'}</span></span><span>${L.fmtDauer(p.zeit)}${p.kg ? ` · ${L.zahl(p.kg, 1)}\u00a0kg` : ''}</span>${p.ganz && !p.voll && vergleich.hyWert === 'gesamt' ? '<span class="klein">mit geänderten Strecken</span>' : ''}</a></li>`).join('')}</ul>` : '<p class="kasten">Noch kein ganzes Hyrox. Wähle oben eine Station.</p>';
    html += '<h2>Zwei Trainings direkt</h2>';
    if (alle.length < 2) return `${html}<p class="kasten">Dafür brauchst du mindestens zwei Hyrox-Trainings.</p>`;
    const da = (id) => alle.find((t) => t.id === id), a = da(vergleich.a) || alle.at(-2), b = da(vergleich.b) || alle.at(-1);
    html += [['v-a', 'Erstes Training', a], ['v-b', 'Zweites Training', b]].map(([id, name, x]) => `<div class="feld"><label for="${id}">${name}</label><select id="${id}">${[...alle].reverse().map((t) => `<option value="${t.id}"${t.id === x.id ? ' selected' : ''}>${L.fmtTag(t.datum)}, ${kurz(t)}</option>`).join('')}</select></div>`).join('');
    const zeile = (name, f) => `<tr><th scope="row">${name}</th>${[a, b].map((t) => `<td>${f(t) ?? '<span class="fehlt">–</span>'}</td>`).join('')}</tr>`;
    let anders = false;
    const teile = L.HYROX_REIHE.map((x) => {
      const [p, q] = [a, b].map((t) => L.hyroxTeile(t.ist.werte).find((y) => y.k === x.k));
      if (!p && !q) return '';
      if (p && q && p.menge !== q.menge) anders = true;
      return zeile(x.name, (t) => { const y = t === a ? p : q; return y && `${y.dauer ? `<b>${L.fmtDauer(y.dauer)}</b>` : FEHLT}<br><span class="klein">${mengeText(x, y)}</span>`; });
    }).join('');
    return `${html}<table id="v-tabelle"><thead><tr><th scope="col"></th>${[a, b].map((t) => `<th scope="col">${L.fmtTag(t.datum, { day: '2-digit', month: '2-digit', year: '2-digit' })}</th>`).join('')}</tr></thead><tbody>${zeile('Art', (t) => (t.ist.werte.art === 'ganz' ? 'Ganz' : 'Einzeln'))}${zeile('Dauer', (t) => L.fmtDauer(t.ist.werte.dauer))}${teile}${zeile('Puls', (t) => t.ist.puls || FEHLT)}${zeile('Gefühl', (t) => smiley(t.ist.gefuehl))}</tbody></table>${anders ? '<p class="klein">Achtung: Bei unterschiedlicher Strecke oder Wiederholungszahl sind die Zeiten nicht vergleichbar.</p>' : ''}`;
  }

  // ---- Verlaufskurve ----
  const MERKMALE = {
    tempo: { name: 'Tempo', text: (v, s) => L.fmtTempo(s, v), achse: (v, s) => (s === 'rad' ? L.zahl(v, 1) : L.uhr(v)), zeit: (s) => s !== 'rad' },
    distanz: { name: 'Distanz', text: (v, s) => L.fmtDistanz(s, v), achse: (v, s) => (s === 'schwimmen' ? L.zahl(v) : L.zahl(v / 1000, 1)), zeit: () => false },
    dauer: { name: 'Dauer', text: (v) => L.fmtDauer(v), achse: (v) => (v >= 3600 ? `${L.uhr(v).slice(0, -3)} h` : `${v / 60} min`), zeit: () => true },
    puls: { name: 'Puls', text: (v) => `${v} Schläge/min`, achse: (v) => L.zahl(v), zeit: () => false },
    zeit: { name: 'Zeit', text: (v) => L.fmtDauer(v), achse: (v) => (v >= 3600 ? `${L.uhr(v).slice(0, -3)} h` : L.uhr(v)), zeit: () => true },
    gefuehl: { name: 'Gefühl', text: (v) => SMILEYS[v - 1].t, achse: (v) => SMILEYS[v - 1].z, zeit: () => false },
  };
  function stufen(min, max, zeit) {
    const spanne = max - min || Math.max(1, max * 0.1);
    let schritt;
    if (zeit) schritt = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400].find((x) => spanne / x <= 4) || 28800;
    else { const p = 10 ** Math.floor(Math.log10(spanne / 3)); schritt = [1, 2, 5, 10].map((x) => x * p).find((x) => spanne / x <= 4); }
    let von = Math.floor(min / schritt), bis = Math.ceil(max / schritt);
    if (von === bis) { von = Math.max(0, von - 1); bis += 1; }
    return Array.from({ length: bis - von + 1 }, (_, i) => Math.round((von + i) * schritt * 1000) / 1000);
  }
  function kurve(alle, sport, art) {
    const m = MERKMALE[art], punkte = alle.filter((w) => w[art] != null), ohne = alle.length - punkte.length;
    const luecke = ohne ? `<p class="klein">${ohne === 1 ? 'Bei 1 Training fehlt' : `Bei ${ohne} Trainings fehlt`} dieser Wert.</p>` : '';
    if (!punkte.length) return luecke;
    const B = 330, H = 190, l = 50, r = 14, o = 12, u = 26;
    const st = art === 'gefuehl' ? [1, 2, 3, 4, 5] : stufen(Math.min(...punkte.map((p) => p[art])), Math.max(...punkte.map((p) => p[art])), m.zeit(sport));
    const um = art === 'zeit' || (art === 'tempo' && sport !== 'rad');
    const y = (v) => { const q = (v - st[0]) / (st.at(-1) - st[0]); return o + (H - o - u) * (um ? q : 1 - q); };
    const t0 = punkte[0].datum, tage = L.tageBis(t0, punkte.at(-1).datum);
    // Mehrere Trainings am selben Tag: nebeneinander statt übereinander.
    const x = (p, i) => l + 6 + (B - l - r - 12) * (tage ? L.tageBis(t0, p.datum) / tage : punkte.length > 1 ? i / (punkte.length - 1) : 0.5);
    const xy = punkte.map((p, i) => [x(p, i), y(p[art])]);
    const farbe = `var(--${sport})`, datum = (d) => L.fmtTag(d, { day: '2-digit', month: '2-digit', year: '2-digit' });
    const satz = (p) => `${L.fmtTag(p.datum)}: ${m.text(p[art], sport)}${p.koppel ? ' (Koppeltraining)' : p.hyrox ? ' (Hyrox)' : ''}`;
    const hohl = (p) => p.koppel || p.hyrox;
    return `<svg viewBox="0 0 ${B} ${H}" role="img" aria-label="${m.name} im Verlauf, ${punkte.length} Trainings. Alle Werte stehen in der Liste darunter.">
      ${st.map((v) => `<path d="M${l} ${y(v)}H${B - r}" stroke="#e1e7e6"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${m.achse(v, sport)}</text>`).join('')}
      <path d="M${xy.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="${farbe}" stroke-width="2" stroke-linejoin="round"/>
      ${punkte.map((p, i) => `<circle class="punkt" data-satz="${esc(satz(p))}" cx="${xy[i][0].toFixed(1)}" cy="${xy[i][1].toFixed(1)}" r="5" fill="${hohl(p) ? '#fff' : farbe}" stroke="${hohl(p) ? farbe : '#fff'}" stroke-width="2"/>`).join('')}
      ${tage ? `<text x="${l}" y="${H - 6}">${datum(t0)}</text><text x="${B - r}" y="${H - 6}" text-anchor="end">${datum(punkte.at(-1).datum)}</text>` : `<text x="${(l + B - r) / 2}" y="${H - 6}" text-anchor="middle">${datum(t0)}</text>`}</svg>
      <p class="klein" id="v-punkt" role="status">${satz(punkte.at(-1))}</p>
      <p class="klein">${art === 'tempo' ? `In ${L.TEMPO_EINHEIT[sport]}, weiter oben ist schneller. ` : art === 'zeit' ? 'Weiter oben ist schneller. ' : art === 'distanz' ? `In ${sport === 'schwimmen' ? 'Metern' : 'Kilometern'}. ` : ''}${punkte.some(hohl) ? 'Hohler Punkt: Teil von Koppeltraining oder Hyrox. ' : ''}Tippe auf einen Punkt für seinen Wert.</p>${luecke}`;
  }
  function zeigePunkt(e) {
    const svg = e.target.closest('.verlauf svg');
    if (!svg) return;
    let nah = null, weit = Infinity;
    for (const c of svg.querySelectorAll('.punkt')) {
      const k = c.getBoundingClientRect(), d = Math.hypot(k.x + k.width / 2 - e.clientX, k.y + k.height / 2 - e.clientY);
      if (d < weit) { weit = d; nah = c; }
    }
    for (const c of svg.querySelectorAll('.punkt')) c.setAttribute('r', c === nah ? 7 : 5);
    $('v-punkt').textContent = nah.dataset.satz;
  }

  // ---- Formularbausteine ----
  const kmText = (m) => (m == null ? '' : String(m / 1000).replace('.', ','));
  const LEGENDE = '<p class="klein legende"><i></i>Gelb: muss ausgefüllt werden</p>';
  const ENDE = '<div class="knoepfe"><button type="button" data-tun="zurueck">Abbrechen</button><button class="haupt">Speichern</button></div>';
  function feld(name, titel, { einheit, wert, typ = 'text', modus = 'decimal', frei = false } = {}) {
    return `<div class="feld" data-feld="${name}"><label for="${name}">${titel}${frei ? ' <small>(freiwillig)</small>' : ''}</label><div class="einheit"><input id="${name}" type="${typ}" ${typ === 'text' ? `inputmode="${modus}"` : ''} autocomplete="off" value="${esc(wert ?? '')}">${einheit ? `<span>${einheit}</span>` : ''}</div><p class="fehler" id="${name}-f"></p></div>`;
  }
  function dauerfeld(name, titel, sek) {
    const w = sek == null ? ['', '', ''] : [Math.floor(sek / 3600), Math.floor((sek % 3600) / 60), sek % 60];
    return `<fieldset data-feld="${name}"><legend>${titel} <small class="frei" hidden>(freiwillig)</small></legend><div class="dauer">${
      [['h', 'Std.', 'Stunden'], ['m', 'Min.', 'Minuten'], ['s', 'Sek.', 'Sekunden']].map(([k, t, lang], i) => `<div><input id="${name}-${k}" inputmode="numeric" autocomplete="off" maxlength="4" value="${w[i]}" aria-label="${titel}, ${lang}"><label for="${name}-${k}">${t}</label></div>`).join('')}</div><p class="fehler" id="${name}-f"></p></fieldset>`;
  }
  function auswahl(name, titel, werte, gewaehlt) {
    return `<fieldset data-feld="${name}"><legend>${titel}</legend><div class="wahl" style="--n:${werte.length % 2 ? 3 : 2}">${
      werte.map(([k, t]) => `<label><input type="radio" name="${name}" value="${k}"${k === gewaehlt ? ' checked' : ''}>${t}</label>`).join('')}</div><p class="fehler" id="${name}-f"></p></fieldset>`;
  }
  const radio = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value ?? null;
  // null: leer, NaN: ungültig
  function liesDauer(name) {
    const teile = ['h', 'm', 's'].map((k) => $(`${name}-${k}`).value.trim());
    if (teile.every((t) => t === '')) return null;
    if (teile.some((t) => !/^\d*$/.test(t))) return NaN;
    return Number(teile[0]) * 3600 + Number(teile[1]) * 60 + Number(teile[2]);
  }
  const einheitVon = (name) => (name === 'distM' || name === 'w-schwimmen' ? 'm' : 'km');
  const istDauer = (name) => /dauer$|zeit$|wechsel$/i.test(name);
  const lies = (name) => (istDauer(name) ? liesDauer(name) : L.liesDistanz($(name).value, einheitVon(name)));
  function istLeer(name) {
    if (name === 'hyS') return !document.querySelector('[name=hyS]:checked');
    if (name.startsWith('hy-')) return !liesHyrox(name.slice(3)).menge;
    if (name === 'sport') return !radio('sport');
    if (/datum$/.test(name)) return !$(name).value;
    return !lies(name);
  }

  function hyroxZeile(x, w) {
    const f = (k, titel, wert, mehr = '') => `<div><input id="hy-${x.k}-${k}" inputmode="${k === 'kg' ? 'decimal' : 'numeric'}" autocomplete="off" value="${wert ?? ''}" aria-label="${x.name}, ${titel}"${mehr}><label for="hy-${x.k}-${k}">${titel}</label></div>`;
    return `<fieldset class="hy" data-feld="hy-${x.k}"><legend>${x.name}</legend><div class="dauer" style="--n:${x.kg ? 4 : 3}">${f('n', x.einheit, w?.menge ?? x.menge)}${f('m', 'Min.', w?.dauer ? Math.floor(w.dauer / 60) : '')}${f('s', 'Sek.', w?.dauer ? w.dauer % 60 : '')}${x.kg ? f('kg', 'kg', w?.kg == null ? '' : String(w.kg).replace('.', ',')) : ''}</div><p class="fehler" id="hy-${x.k}-f"></p></fieldset>`;
  }
  // null: leer, NaN: ungültig
  function liesHyrox(k) {
    const text = (f) => $(`hy-${k}-${f}`)?.value.trim() ?? '';
    const ganz = (s) => (s === '' ? 0 : /^\d+$/.test(s) ? Number(s) : NaN);
    const kg = L.liesDistanz(text('kg'), 'km');
    return { menge: L.liesDistanz(text('n'), 'm'), dauer: ganz(text('m')) * 60 + ganz(text('s')) || (text('m') + text('s') === '' || Number(text('m') + text('s')) === 0 ? null : NaN), kg: kg === null ? null : kg / 1000 };
  }
  const hyroxAktiv = () => (radio('hyArt') === 'ganz' ? L.HYROX_REIHE.map((x) => x.k) : [...document.querySelectorAll('[name=hyS]:checked')].map((e) => e.value));
  function hyroxWerteLesen() {
    const teil = (k) => { const { menge, dauer } = liesHyrox(k); return { menge, dauer }; };
    const aktiv = hyroxAktiv();
    return {
      art: radio('hyArt'), dauer: lies('dauer') || null, laeufe: aktiv.filter((k) => /^l\d$/.test(k)).map(teil),
      stationen: L.STATIONEN.filter((x) => aktiv.includes(x.k)).map((x) => ({ k: x.k, ...teil(x.k), kg: liesHyrox(x.k).kg })),
    };
  }

  // ---- Trainingsformular ----
  let form = null; // {training, art, gefuehl}
  function trainingsformular(t, art) {
    const ist = t?.ist, w = (ist || t?.plan)?.werte || {};
    const koppel = t?.sport === 'koppel', schwimm = t?.sport === 'schwimmen';
    form = { training: t, art, gefuehl: ist?.gefuehl ?? null };
    // Beim Abhaken gilt der geplante Tag; liegt er in der Zukunft, wurde heute trainiert.
    const datum = art === 'neu' ? heute() : art === 'abhaken' && t.datum > heute() ? heute() : t.datum;
    const titel = { neu: 'Neues Training', aendern: 'Training ändern', abhaken: 'Training abhaken' }[art];
    const fest = art === 'abhaken' || (art === 'aendern' && t.plan && ist);
    return `${kopf(titel)}${art === 'abhaken' ? '<p>Prüfe die geplanten Werte und speichere.</p>' : ''}${LEGENDE}<form id="formular" data-art="training" novalidate>
      ${art === 'neu' ? auswahl('modus', 'Was möchtest du eintragen?', [['ist', 'Erledigt'], ['plan', 'Geplant']], 'ist') : ''}
      ${art === 'aendern' ? '' : '<div class="feld" id="gpx"><button type="button" data-tun="gpx">Aus GPX-Datei übernehmen</button><input type="file" id="gpx-datei" hidden><p class="klein" id="gpx-info" role="status"></p></div>'}
      ${fest ? `<p class="kasten"><b>${SPORT[t.sport]}</b></p><input type="radio" name="sport" value="${t.sport}" checked hidden>` : auswahl('sport', 'Sportart', Object.entries({ ...SPORT, koppel: 'Koppeln' }), t?.sport)}
      ${feld('datum', 'Datum', { typ: 'date', wert: datum })}
      <div data-fuer="schwimmen">${feld('distM', 'Distanz', { einheit: 'm', wert: schwimm ? w.distanz : '' })}</div>
      <div data-fuer="rad lauf">${feld('distKm', 'Distanz', { einheit: 'km', wert: schwimm ? '' : kmText(w.distanz) })}</div>
      <div data-fuer="hyrox">${auswahl('hyArt', 'Umfang', [['ganz', 'Ganzes Hyrox'], ['einzeln', 'Einzelne Stationen']], w.art || 'ganz')}
        <fieldset data-feld="hyS"><legend>Stationen</legend><div class="wahl" style="--n:2">${L.STATIONEN.map((x) => `<label><input type="checkbox" name="hyS" value="${x.k}"${w.art === 'einzeln' && w.stationen.some((y) => y.k === x.k) ? ' checked' : ''}>${x.name}</label>`).join('')}</div><p class="fehler" id="hyS-f"></p></fieldset></div>
      <div data-fuer="schwimmen rad lauf kraft dehnen hyrox">${dauerfeld('dauer', 'Dauer', koppel ? null : w.dauer)}<p class="tempo" data-tempo="einzeln"></p></div>
      <div data-fuer="hyrox"><p class="klein">Zeiten je Teil sind freiwillig. Strecken und Wiederholungen sind mit den Wettkampfwerten ausgefüllt.</p>${L.HYROX_REIHE.map((x) => hyroxZeile(x, t?.sport === 'hyrox' ? L.hyroxTeile(w).find((y) => y.k === x.k) : null)).join('')}<p class="tempo" id="hy-summe"></p></div>
      <div data-fuer="koppel"><div class="gruppe">${feld('radKm', 'Rad: Distanz', { einheit: 'km', wert: kmText(w.rad?.distanz) })}${dauerfeld('radDauer', 'Rad: Dauer', w.rad?.dauer)}<p class="tempo" data-tempo="rad"></p>
        ${dauerfeld('wechsel', 'Wechselzeit', w.wechsel)}
        ${feld('laufKm', 'Laufen: Distanz', { einheit: 'km', wert: kmText(w.lauf?.distanz) })}${dauerfeld('laufDauer', 'Laufen: Dauer', w.lauf?.dauer)}<p class="tempo" data-tempo="lauf"></p></div></div>
      <div id="freiwillig"><fieldset><legend>Wie hast du dich gefühlt? <small>(freiwillig)</small></legend><div class="smileys">${SMILEYS.map((s, i) => `<button type="button" data-tun="smiley" data-n="${i + 1}" aria-label="${s.t}" aria-pressed="${form.gefuehl === i + 1}">${s.z}</button>`).join('')}</div></fieldset>
        <div class="feld"><label for="anstrengung">Anstrengung <small>(freiwillig)</small></label><select id="anstrengung"><option value="">keine Angabe</option>${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}"${ist?.anstrengung === i + 1 ? ' selected' : ''}>${i + 1}${{ 1: ' (sehr leicht)', 5: ' (mittel)', 10: ' (alles gegeben)' }[i + 1] || ''}</option>`).join('')}</select></div>
        ${feld('puls', 'Durchschnittspuls', { frei: true, wert: ist?.puls, modus: 'numeric', einheit: 'Schläge/min' })}
        <div data-fuer="rad lauf koppel">${feld('hoehe', 'Höhenmeter', { frei: true, wert: ist?.hoehe, modus: 'numeric', einheit: 'm' })}</div>
        <div class="feld"><label for="notiz">Notiz <small>(freiwillig)</small></label><textarea id="notiz" rows="3">${esc(ist?.notiz ?? '')}</textarea></div></div>${ENDE}</form>`;
  }
  const alsPlan = () => (form.art === 'neu' ? radio('modus') === 'plan' : form.art === 'aendern' && !form.training.ist);
  function pflichtfelder(art) {
    if (art === 'training') return ['sport', 'datum', ...L.pflicht(radio('sport'), alsPlan()), ...(radio('sport') === 'hyrox' ? [...(radio('hyArt') === 'einzeln' ? ['hyS'] : []), ...hyroxAktiv().map((k) => `hy-${k}`)] : [])];
    if (art === 'hyrox') return ['h-datum', 'h-zeit'];
    if (art === 'tag') return ['t-datum'];
    if (art === 'wettkampf') return ['w-datum', ...DISZIPLINEN.flatMap((d) => [`w-${d}`, `w-${d}-zeit`]), 'w-wechsel'];
    return [];
  }
  // Hält Sichtbarkeit, gelbe Felder und berechnete Werte nach jeder Eingabe aktuell.
  function aktualisiere() {
    const f = $('formular');
    if (!f) return;
    const tempoText = (s, d, z) => { const x = L.tempo(s, d, z); return x ? `Tempo: ${L.fmtTempo(s, x)}` : ''; };
    const setze = (n, text) => { const e = f.querySelector(`[data-tempo="${n}"]`); e.textContent = text; e.hidden = !text; };
    if (f.dataset.art === 'training') {
      const s = radio('sport');
      for (const e of f.querySelectorAll('[data-fuer]')) e.hidden = !s || !e.dataset.fuer.split(' ').includes(s);
      $('freiwillig').hidden = !s || alsPlan();
      if ($('gpx')) $('gpx').hidden = alsPlan() || s === 'koppel' || s === 'hyrox';
      setze('einzeln', tempoText(s, lies(s === 'schwimmen' ? 'distM' : 'distKm'), lies('dauer')));
      if (s === 'hyrox') {
        const aktiv = hyroxAktiv();
        f.querySelector('[data-feld=hyS]').hidden = radio('hyArt') === 'ganz';
        for (const x of L.HYROX_REIHE) f.querySelector(`[data-feld="hy-${x.k}"]`).hidden = !aktiv.includes(x.k);
        const summe = aktiv.reduce((n, k) => n + (liesHyrox(k).dauer || 0), 0);
        $('hy-summe').textContent = summe ? `Summe der Einzelzeiten: ${L.fmtDauer(summe)}` : '';
      }
      setze('rad', tempoText('rad', lies('radKm'), lies('radDauer')));
      setze('lauf', tempoText('lauf', lies('laufKm'), lies('laufDauer')));
    }
    if (f.dataset.art === 'wettkampf') {
      for (const d of DISZIPLINEN) setze(d, tempoText(d, lies(`w-${d}`), lies(`w-${d}-zeit`)).replace('Tempo', 'Nötiges Tempo'));
      const z = [...DISZIPLINEN.map((d) => `w-${d}-zeit`), 'w-wechsel'].map(lies);
      $('w-gesamt').textContent = z.every((x) => x > 0) ? L.fmtDauer(z.reduce((a, b) => a + b)) : 'noch nicht vollständig';
    }
    if (f.dataset.art === 'kopieren') {
      const von = $('k-von').value;
      $('k-liste').innerHTML = Speicher.daten.trainings.filter((t) => t.plan && L.montag(t.plan.datum) === von).sort((a, b) => (a.plan.datum < b.plan.datum ? -1 : 1)).map((t) => `<li>${L.fmtTag(t.plan.datum, { weekday: 'short' })} ${SPORT[t.sport]}: ${kurz({ ...t, ist: null })}</li>`).join('');
    }
    const muss = pflichtfelder(f.dataset.art);
    for (const e of f.querySelectorAll('[data-feld]')) {
      const p = muss.includes(e.dataset.feld);
      e.classList.toggle('leer', p && istLeer(e.dataset.feld));
      const frei = e.querySelector('.frei');
      if (frei) frei.hidden = p;
      for (const i of e.querySelectorAll('input')) i.setAttribute('aria-required', p);
    }
  }
  function pruefe(namen, weitere = []) {
    const fehler = [];
    for (const n of namen) {
      if (istLeer(n)) fehler.push([n, n === 'sport' ? 'Bitte wähle eine Sportart.' : n === 'hyS' ? 'Bitte wähle mindestens eine Station.' : n.startsWith('hy-') ? 'Bitte die Strecke oder Anzahl ausfüllen.' : !/datum$/.test(n) && Number.isNaN(lies(n)) ? 'Bitte nur Zahlen eingeben.' : 'Bitte ausfüllen.']);
    }
    fehler.push(...weitere.filter(([n]) => !fehler.some(([m]) => m === n)));
    for (const e of document.querySelectorAll('#formular [data-feld]')) {
      const f = fehler.find(([n]) => n === e.dataset.feld);
      e.classList.toggle('falsch', !!f);
      $(`${e.dataset.feld}-f`).textContent = f ? f[1] : '';
      for (const i of e.querySelectorAll('input')) {
        i.setAttribute('aria-invalid', !!f);
        i.setAttribute('aria-describedby', `${e.dataset.feld}-f`);
      }
    }
    if (!fehler.length) return true;
    const erstes = document.querySelector('#formular .falsch');
    erstes.querySelector('input, select').focus();
    erstes.scrollIntoView({ block: 'center' });
    melde('Noch nicht gespeichert. Bitte prüfe die markierten Felder.');
    return false;
  }
  function ganzzahl(name, min, max) {
    const s = $(name).value.trim();
    if (s === '') return [null];
    const n = Number(s);
    return /^\d+$/.test(s) && n >= min && n <= max ? [n] : [null, [name, `Bitte eine ganze Zahl von ${min} bis ${L.zahl(max)} eingeben.`]];
  }

  const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const speichern = {
    training() {
      const s = radio('sport'), plan = alsPlan(), datum = $('datum').value, weitere = [];
      if (!plan && datum > heute()) weitere.push(['datum', 'Das Datum liegt in der Zukunft. Trage das Training als „Geplant“ ein.']);
      const [puls, pf] = ganzzahl('puls', 30, 250), [hoehe, hf] = ganzzahl('hoehe', 0, 20000);
      const hatHoehe = ['rad', 'lauf', 'koppel'].includes(s);
      if (!plan && pf) weitere.push(pf);
      if (!plan && hf && hatHoehe) weitere.push(hf);
      const zeiten = s === 'koppel' ? ['radDauer', 'wechsel', 'laufDauer'] : ['dauer'];
      for (const z of zeiten) if (Number.isNaN(lies(z))) weitere.push([z, 'Bitte nur Zahlen eingeben.']);
      if (s === 'hyrox') {
        const zeilen = hyroxAktiv().map((k) => [k, liesHyrox(k)]);
        for (const [k, x] of zeilen) if ([x.menge, x.dauer, x.kg].some(Number.isNaN)) weitere.push([`hy-${k}`, 'Bitte nur Zahlen eingeben.']);
        const summe = zeilen.reduce((n, [, x]) => n + (x.dauer || 0), 0);
        if (lies('dauer') && lies('dauer') < summe) weitere.push(['dauer', `Die Einzelzeiten ergeben zusammen schon ${L.fmtDauer(summe)}.`]);
      }
      if (!pruefe(pflichtfelder('training'), weitere)) return;
      const z = (n) => lies(n) || null;
      const werte = s === 'hyrox' ? hyroxWerteLesen() : s === 'koppel'
        ? { rad: { distanz: z('radKm'), dauer: z('radDauer') }, wechsel: lies('wechsel'), lauf: { distanz: z('laufKm'), dauer: z('laufDauer') } }
        : DISZIPLINEN.includes(s) ? { distanz: z(s === 'schwimmen' ? 'distM' : 'distKm'), dauer: z('dauer') } : { dauer: z('dauer') };
      const ist = plan ? null : {
        werte, puls, hoehe: hatHoehe ? hoehe : null, anstrengung: Number($('anstrengung').value) || null, gefuehl: form.gefuehl, notiz: $('notiz').value.trim(),
      };
      const id = form.training?.id || neueId();
      let neuesLob = null;
      const ok = aendern((d) => {
        let t = d.trainings.find((x) => x.id === id);
        if (!t) { t = { id, angelegt: Date.now(), plan: null, ist: null }; d.trainings.push(t); }
        t.sport = s;
        t.datum = datum;
        if (plan) t.plan = { datum, werte }; else t.ist = ist;
        if (!plan && form.art !== 'aendern') {
          const zuletzt = d.meta.sprueche || [];
          neuesLob = { id, ...L.motivation(d, t, heute(), zuletzt) };
          d.meta.sprueche = [...zuletzt, neuesLob.spruch].slice(-10);
        }
      });
      if (ok) { lob = neuesLob; gehe(`training-${id}`); if (!lob) melde('Gespeichert'); }
    },
    wettkampf() {
      if (!pruefe(pflichtfelder('wettkampf'))) return;
      const ok = aendern((d) => {
        d.wettkampf = { name: $('w-name').value.trim(), datum: $('w-datum').value, wechsel: lies('w-wechsel') };
        for (const x of DISZIPLINEN) d.wettkampf[x] = { distanz: lies(`w-${x}`), zeit: lies(`w-${x}-zeit`) };
      });
      if (ok) { gehe('ziele'); melde('Gespeichert'); }
    },
    hyrox() {
      if (!pruefe(pflichtfelder('hyrox'))) return;
      if (aendern((d) => { d.hyrox = { name: $('h-name').value.trim(), datum: $('h-datum').value, zeit: lies('h-zeit') }; })) { gehe('ziele'); melde('Gespeichert'); }
    },
    tag() {
      const alt = $('formular').dataset.alt, datum = $('t-datum').value, roh = L.liesDistanz($('t-schlaf').value, 'km'), beschwerden = $('t-text').value.trim();
      const schlaf = roh === null ? null : roh / 1000, weitere = [];
      if (datum > heute()) weitere.push(['t-datum', 'Das Datum liegt in der Zukunft.']);
      if (datum !== alt && Speicher.daten.tage.some((t) => t.datum === datum)) weitere.push(['t-datum', 'Für diesen Tag gibt es schon einen Eintrag. Ändere ihn unter „Auswertung“, „Schlaf und Beschwerden“.']);
      if (Number.isNaN(schlaf) || schlaf > 24) weitere.push(['t-schlaf', 'Bitte Stunden von 0 bis 24 eingeben, zum Beispiel 6,5.']);
      else if (schlaf === null && !beschwerden) weitere.push(['t-schlaf', 'Bitte Schlaf oder Beschwerden eintragen.']);
      if (!pruefe(pflichtfelder('tag'), weitere)) return;
      if (aendern((d) => { d.tage = [...d.tage.filter((t) => t.datum !== alt), { datum, schlaf, beschwerden }]; })) { gehe('tage'); melde('Gespeichert'); }
    },
    async kopieren() {
      const von = $('k-von').value, nach = $('k-nach').value;
      if (!pruefe([], von === nach ? [['k-nach', 'Bitte wähle eine andere Woche als oben.']] : [])) return;
      const da = Speicher.daten.trainings.filter((t) => L.montag(t.datum) === nach).length;
      if (da && !await frage(`In der Zielwoche ${da === 1 ? 'steht schon 1 Training. Es bleibt' : `stehen schon ${da} Trainings. Sie bleiben`} erhalten. Trotzdem kopieren?`, 'Kopieren')) return;
      let n = 0;
      if (aendern((d) => { const neu = L.kopiereWoche(d.trainings, von, nach, neueId, Date.now()); n = neu.length; d.trainings.push(...neu); })) { gehe(nach === L.montag(heute()) ? 'woche' : 'trainings'); melde(`${n} ${n === 1 ? 'Training' : 'Trainings'} kopiert`); }
    },
    wochenziele() {
      const falsch = DISZIPLINEN.filter((d) => Number.isNaN(lies(`z-${d}`))).map((d) => [`z-${d}`, 'Bitte nur Zahlen eingeben.']);
      if (!pruefe([], falsch)) return;
      if (aendern((d) => { for (const x of DISZIPLINEN) d.wochenziele[x] = lies(`z-${x}`) || null; })) { gehe('ziele'); melde('Gespeichert'); }
    },
  };

  // ---- Sicherung ----
  async function sichern() {
    if (window.self !== window.top) { melde('In dieser Vorschau lassen sich keine Dateien speichern.'); return; }
    const jetzt = Date.now();
    const datei = new File([L.sicherungsdatei(Speicher.daten, jetzt)], `trainer-sicherung-${heute()}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [datei] })) {
      try { await navigator.share({ files: [datei] }); } catch (e) {
        melde(e.name === 'AbortError' ? 'Nicht gesichert: Du hast abgebrochen.' : 'Sichern hat nicht geklappt. Bitte versuche es noch einmal.');
        return;
      }
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(datei);
      a.download = datei.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    Speicher.gesichert(jetzt);
    zeige();
    melde('Sicherung erstellt');
  }
  async function wiederherstellen(datei) {
    let neu;
    try { neu = L.liesSicherung(await datei.text()); } catch (e) { melde(`${e.message}. Es wurde nichts geändert.`); return; }
    const n = (k) => `${k} ${k === 1 ? 'Training' : 'Trainings'}`;
    const ja = await frage(`Sicherung vom ${L.fmtTag(L.alsTag(new Date(neu.meta.gesichert)))} mit ${n(neu.trainings.length)} einspielen? Sie ersetzt alles, was jetzt in der App steht (${n(Speicher.daten.trainings.length)}).`, 'Ersetzen');
    if (!ja) { melde('Nichts geändert'); return; }
    if (Speicher.ersetzen(neu)) { gehe('woche'); melde('Daten wiederhergestellt'); } else melde('Nicht gespeichert: Der Speicher des Geräts ist voll oder gesperrt.');
  }

  // ---- GPX-Import ----
  // Füllt nur das Formular. Gespeichert wird erst nach dem Prüfen, die Strecke selbst nie.
  async function gpxLesen(datei) {
    const sagt = (text) => { $('gpx-info').textContent = text; };
    const xml = new DOMParser().parseFromString(await datei.text(), 'text/xml');
    if (!$('gpx')) return; // Formular inzwischen verlassen
    const alle = (von, name) => [...von.getElementsByTagNameNS('*', name)];
    const wert = (p, name) => { const n = parseFloat(alle(p, name)[0]?.textContent); return Number.isFinite(n) ? n : null; };
    const abschnitte = alle(xml, 'trkseg').map((s) => alle(s, 'trkpt').map((p) => {
      const zeit = Date.parse(alle(p, 'time')[0]?.textContent);
      return { lat: parseFloat(p.getAttribute('lat')), lon: parseFloat(p.getAttribute('lon')), hoehe: wert(p, 'ele'), puls: wert(p, 'hr'), zeit: Number.isNaN(zeit) ? null : zeit };
    }).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)));
    if (abschnitte.flat().length < 2) { sagt('In dieser Datei ist keine aufgezeichnete Strecke. Es wurde nichts übernommen.'); return; }
    const w = L.gpxWerte(abschnitte);
    const art = L.gpxSport(alle(xml, 'trk').flatMap((t) => [...t.children].filter((k) => k.localName === 'type')).map((k) => k.textContent).join(' '));
    if (art && form.art === 'neu') document.querySelector(`[name=sport][value=${art}]`).checked = true;
    if (w.datum) $('datum').value = w.datum;
    $('distM').value = w.distanz || '';
    $('distKm').value = w.distanz ? kmText(Math.round(w.distanz / 10) * 10) : '';
    const d = w.dauer;
    ['h', 'm', 's'].forEach((k, i) => { $(`dauer-${k}`).value = d ? [Math.floor(d / 3600), Math.floor((d % 3600) / 60), d % 60][i] : ''; });
    $('puls').value = w.puls ?? '';
    $('hoehe').value = w.hoehe ?? '';
    aktualisiere();
    const s = radio('sport');
    sagt(['Werte übernommen. Bitte prüfen und speichern.',
      !s && 'Wähle noch die Sportart.',
      art && s && art !== s && `Achtung: Die Datei enthält ${SPORT[art]}, geplant war ${SPORT[s]}.`,
      !d && 'Die Datei enthält keine Zeiten, trage die Dauer selbst ein.',
      w.pause >= 60 && d && `Pausen von ${L.fmtDauer(w.pause)} sind nicht mitgezählt.`].filter(Boolean).join(' '));
  }

  // ---- Feedback ----
  async function feedbackSenden() {
    const text = $('feedback-text').value.trim(), info = $('feedback-info');
    if (!text) { info.textContent = 'Bitte schreibe erst etwas.'; $('feedback-text').focus(); return; }
    const ganz = `Feedback zu Trainer, Version ${VERSION}${window.TRAINER_TEST ? ' (Testfassung)' : ''}\n${text}\n\nAnsicht: ${location.hash.replace(/-.*/, '') || '#woche'}\nGerät: ${navigator.userAgent}, ${innerWidth} × ${innerHeight}`;
    try { if (navigator.share) { await navigator.share({ text: ganz }); info.textContent = 'Danke!'; $('feedback-text').value = ''; return; } } catch (e) {
      if (e.name === 'AbortError') return;
    }
    try { await navigator.clipboard.writeText(ganz); info.textContent = 'Kopiert. Füge den Text jetzt im Chat ein.'; } catch {
      $('feedback-text').value = ganz;
      $('feedback-text').select();
      info.textContent = 'Bitte kopiere den Text und füge ihn im Chat ein.';
    }
  }

  // ---- Bedienung ----
  const tun = {
    zurueck: () => (history.length > 1 ? history.back() : gehe('woche')),
    sichern,
    gpx: () => $('gpx-datei').click(),
    wiederherstellen: () => $('datei').click(),
    feedback: () => { $('feedback-info').textContent = ''; $('feedback').showModal(); },
    smiley(e) {
      const n = Number(e.dataset.n);
      form.gefuehl = form.gefuehl === n ? null : n;
      for (const b of document.querySelectorAll('.smileys button')) b.setAttribute('aria-pressed', Number(b.dataset.n) === form.gefuehl);
    },
    async loeschen(e) {
      const t = finde(e.dataset.id);
      if (!await frage(`${SPORT[t.sport]} vom ${L.fmtTag(t.datum)} löschen?`, 'Löschen')) return;
      if (aendern((d) => { d.trainings = d.trainings.filter((x) => x.id !== t.id); })) { gehe('trainings'); melde('Gelöscht'); }
    },
    blaettern(e) {
      uebersicht.zurueck = Math.max(0, uebersicht.zurueck + Number(e.dataset.n));
      const n = e.dataset.n, y = scrollY;
      zeige(false);
      const k = document.querySelector(`[data-tun=blaettern][data-n="${n}"]`);
      (k.disabled ? document.querySelector('[data-tun=blaettern]') : k).focus({ preventScroll: true });
      scrollTo(0, y);
    },
    async 'tag-loeschen'(e) {
      if (await frage(`Eintrag vom ${L.fmtTag(e.dataset.id)} löschen?`, 'Löschen') && aendern((d) => { d.tage = d.tage.filter((t) => t.datum !== e.dataset.id); })) { gehe('tage'); melde('Gelöscht'); }
    },
    async 'hyrox-loeschen'() {
      if (await frage('Hyrox-Wettkampf mit Zielzeit löschen?', 'Löschen') && aendern((d) => { d.hyrox = null; })) { zeige(); melde('Gelöscht'); }
    },
    async 'wettkampf-loeschen'() {
      if (await frage('Wettkampf mit allen Zielzeiten löschen?', 'Löschen') && aendern((d) => { d.wettkampf = null; })) { zeige(); melde('Gelöscht'); }
    },
  };
  document.addEventListener('click', (e) => {
    const k = e.target.closest('[data-tun]');
    if (k) tun[k.dataset.tun](k); else zeigePunkt(e);
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'formular') return;
    e.preventDefault();
    speichern[e.target.dataset.art]();
  });
  ansicht.addEventListener('input', aktualisiere);
  ansicht.addEventListener('change', (e) => {
    const n = e.target.id || e.target.name;
    if (n === 'datei' && e.target.files[0]) { wiederherstellen(e.target.files[0]); e.target.value = ''; }
    if (n === 'gpx-datei' && e.target.files[0]) { gpxLesen(e.target.files[0]); e.target.value = ''; }
    if (n === 'u-art') { uebersicht.art = e.target.value; uebersicht.zurueck = 0; neuMitFokus(n); }
    if (n === 'p-sport') { pulswahl.sport = e.target.value; pulswahl.gruppe = 0; neuMitFokus(n); }
    if (n === 'p-gruppe') { pulswahl.gruppe = Number(e.target.value); neuMitFokus(n); }
    const feldname = { 'v-sport': 'sport', 'v-wert': 'wert', 'v-hy': 'hyWert', 'v-a': 'a', 'v-b': 'b' }[n];
    if (feldname) {
      const w = e.target.value;
      // Beide Auswahlen festhalten, sonst springt die andere mit.
      if ($('v-a')) { vergleich.a = $('v-a').value; vergleich.b = $('v-b').value; }
      if (feldname === 'sport') { vergleich.a = null; vergleich.b = null; }
      vergleich[feldname] = w;
      neuMitFokus(n);
    }
  });
  $('feedback-senden').addEventListener('click', feedbackSenden);

  // Zeichnet neu, ohne dass Tastaturfokus und Bildlauf verloren gehen.
  function neuMitFokus(n) {
    const y = scrollY;
    zeige(false);
    ($(n) || document.querySelector(`[name="${n}"]:checked`)).focus({ preventScroll: true });
    scrollTo(0, y);
  }
  function zeige(neueSeite = true) {
    const [name, id] = (location.hash.slice(1) || 'woche').split('-');
    const seite = Object.hasOwn(ansichten, name) ? name : 'woche';
    if (lob && !(seite === 'training' && id === lob.id)) lob = null;
    ansicht.innerHTML = ansichten[seite](id);
    gezeigterTag = heute();
    aktualisiere();
    const bereich = { training: 'trainings', aendern: 'trainings', abhaken: 'trainings', neu: 'trainings', wettkampf: 'ziele', wochenziele: 'ziele', hyrox: 'ziele', kopieren: 'woche', vergleich: 'auswertung', uebersicht: 'auswertung', bestleistungen: 'auswertung', belastung: 'auswertung', puls: 'auswertung', tage: 'auswertung', tag: 'auswertung' }[seite] || seite;
    for (const a of $('leiste').children) {
      if (a.hash === `#${bereich}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    if (neueSeite) { scrollTo(0, 0); ansicht.querySelector('h1').focus({ preventScroll: true }); }
  }

  // ---- Start ----
  function beispieldaten() {
    const h = heute(), tag = (n) => L.plusTage(h, n), mo = L.montag(h);
    let n = 0;
    const ist = (sport, datum, werte, puls, gefuehl, plan = null) => ({ id: `beispiel${n += 1}`, sport, datum, angelegt: n, plan, ist: { werte, puls, hoehe: null, anstrengung: gefuehl ? 6 : null, gefuehl, notiz: '' } });
    const plan = (sport, datum, werte) => ({ id: `beispiel${n += 1}`, sport, datum, angelegt: n, plan: { datum, werte }, ist: null });
    const hy = (art, dauer, l, z) => ({ art, dauer, laeufe: l.map((x) => ({ menge: 1000, dauer: x })), stationen: L.STATIONEN.filter((x) => x.k in z).map((x) => ({ k: x.k, menge: x.menge, dauer: z[x.k], kg: x.k === 'wall' ? 6 : null })) });
    const e = (distanz, min, s = 0) => ({ distanz, dauer: min * 60 + s });
    Speicher.aendern((d) => {
      d.trainings = [
        ist('lauf', tag(-31), e(6000, 35, 30), 152, 3), ist('schwimmen', tag(-29), e(1000, 25), null, 2),
        ist('rad', tag(-27), e(32000, 76), 138, 4), ist('lauf', tag(-24), e(8000, 46, 10), 150, 3),
        ist('schwimmen', tag(-20), e(1200, 28, 50), null, 3), ist('rad', tag(-18), e(40500, 93), null, 3),
        ist('lauf', tag(-15), e(8000, 45), null, 4), ist('kraft', tag(-13), { dauer: 2400 }, null, 3),
        ist('koppel', tag(-10), { rad: e(25000, 55), wechsel: 105, lauf: e(4000, 22, 20) }, 149, 2),
        ist('schwimmen', tag(-9), e(1500, 34, 45), 136, 4),
        ist('lauf', h > mo ? tag(-1) : h, e(10000, 53, 20), 148, 5, { datum: h > mo ? tag(-1) : h, werte: e(10000, 55) }),
        { ...ist('hyrox', tag(-12), hy('ganz', 5520, [300, 305, 312, 318, 320, 325, 331, 340], { ski: 262, push: 170, pull: 245, burpee: 330, rudern: 275, carry: 125, lunges: 290, wall: 395 }), 164, 3) },
        ist('hyrox', tag(-4), hy('einzeln', 1800, [], { rudern: 266, wall: 372 }), 155, 4),
        plan('rad', tag(-8), { distanz: 30000, dauer: null }), plan('schwimmen', h, e(1500, 35)),
        plan('koppel', L.plusTage(mo, 6), { rad: e(30000, 65), wechsel: null, lauf: e(5000, 27) }),
      ];
      d.wochenziele = { schwimmen: 3000, rad: 80000, lauf: 25000 };
      d.hyrox = { name: 'Beispiel-Hyrox', datum: tag(64), zeit: 5100 };
      d.tage = [{ datum: tag(-1), schlaf: 7.5, beschwerden: '' }, { datum: tag(-3), schlaf: 6, beschwerden: 'Knie zieht leicht' }];
      d.wettkampf = { name: 'Beispiel-Triathlon', datum: tag(150), schwimmen: { distanz: 1500, zeit: 1980 }, rad: { distanz: 40000, zeit: 4800 }, lauf: { distanz: 10000, zeit: 3000 }, wechsel: 300 };
    });
  }
  const vorhanden = Speicher.laden();
  if (window.TRAINER_TEST) {
    $('testleiste').hidden = false;
    if (!vorhanden) beispieldaten();
  }
  addEventListener('hashchange', () => zeige());
  addEventListener('storage', (e) => { if (e.key === Speicher.SCHLUESSEL) { Speicher.laden(); if (!$('formular')) zeige(); } });
  // Die App bleibt auf dem iPhone oft tagelang offen: beim Zurückkehren Tag und Sicherungshinweis neu prüfen.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || $('formular') || document.querySelector('dialog[open]')) return;
    const seite = location.hash.slice(1) || 'woche';
    if (gezeigterTag !== heute() || (seite === 'woche' && !$('sicherung-alt'))) zeige();
  });
  zeige();
  navigator.storage?.persist?.().catch(() => {});
  if (!window.TRAINER_TEST && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
