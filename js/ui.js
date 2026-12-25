/* Sternwall – Oberfläche: Seiten, Dialoge, Zurück-Schicht. Die Kampfbedienung liegt in hud.js.
   Alles Wichtige sitzt unten. Zurück geht überall gleich: nach rechts wischen, daneben tippen oder der Pfeil unten.
   Texte kommen über textContent ins Dokument; innerHTML nur für die eigenen, festen SVG-Zeichen. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, U = TD.U = {};

  /* ---------- Kleine Helfer ---------- */
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k]; if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k === 'svg') e.innerHTML = v; else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c);
    return e;
  }
  const put = (node, text) => { if (node._t !== text) { node._t = text; node.textContent = text; } };
  const flag = (node, cls, on) => { on = !!on; const k = '_' + cls; if (node[k] !== on) { node[k] = on; node.classList.toggle(cls, on); } };
  const stil = (node, name, wert) => { const k = '$' + name; if (node[k] !== wert) { node[k] = wert; node.style.setProperty(name, wert); } };
  const nf = [0, 1, 2].map(n => new Intl.NumberFormat('de-DE', { maximumFractionDigits: n }));
  const zahl = v => v >= 20 ? nf[0].format(v) : v >= 5 ? nf[1].format(v) : nf[2].format(v);
  const kurz = v => v >= 1e6 ? nf[1].format(v / 1e6) + ' Mio.' : v >= 1e4 ? nf[1].format(v / 1e3) + ' Tsd.' : nf[0].format(v);
  const pct = v => nf[0].format(v * 100) + ' %', dauer = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  /* ---------- Zeichen ---------- */
  const L = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
  const svg = inner => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${inner}</svg>`;
  const ICON = {
    energie: svg('<path d="M12 2l8.7 5v10L12 22l-8.7-5V7z" fill="currentColor" opacity=".22"/><path d="M13.5 5.5L7 13h4.5l-1 5.5L17 11h-4.5z" fill="currentColor"/>'),
    huelle: svg(`<path d="M12 2.8l7.5 2.7v5.8c0 4.7-3.1 8-7.5 9.9-4.4-1.9-7.5-5.2-7.5-9.9V5.5z" ${L}/>`),
    pause: svg('<rect x="7" y="5.5" width="3.3" height="13" rx="1" fill="currentColor"/><rect x="13.7" y="5.5" width="3.3" height="13" rx="1" fill="currentColor"/>'),
    zurueck: svg(`<path d="M14.5 5.5L8 12l6.5 6.5" ${L}/>`),
    vor: svg(`<path d="M9.5 5.5L16 12l-6.5 6.5" ${L}/>`),
    zu: svg(`<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" ${L}/>`),
    haken: svg(`<path d="M5 12.5l4.5 4.5L19 7.5" ${L}/>`),
    plus: svg(`<path d="M12 5.5v13M5.5 12h13" ${L}/>`),
    schloss: svg(`<rect x="5.5" y="11" width="13" height="9" rx="2" ${L}/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" ${L}/>`),
    regler: svg(`<path d="M4 7h9M17 7h3M4 17h3M11 17h9" ${L}/><circle cx="15" cy="7" r="2" ${L}/><circle cx="9" cy="17" r="2" ${L}/>`),
    welle: svg(`<path d="M5 6l6 6-6 6M12.5 6l6 6-6 6" ${L}/>`),
    orbital: svg(`<circle cx="12" cy="15.5" r="4.5" ${L}/><path d="M12 2v10.5" ${L} stroke-width="3"/><path d="M3.5 15.5h2M18.5 15.5h2M12 20v2" ${L}/>`),
    loch: svg(`<circle cx="12" cy="12" r="3.4" fill="currentColor"/><path d="M4 12a8 8 0 0 1 13.5-5.8M20 12a8 8 0 0 1-13.5 5.8" ${L}/>`),
    zeitriss: svg(`<circle cx="12" cy="12" r="8.5" ${L}/><path d="M12 7v5l3 2.5" ${L}/>`),
    ueberflug: svg(`<path d="M13 3l3.5 8 4.5 3-7 .5L12 21l-1.5-6.5-7.5-.5 5-3z" fill="currentColor" transform="rotate(38 12 12)"/><path d="M3 21l4-4M7.5 21.5l2-2M2.5 16.5l2-2" ${L}/>`),
    ionen: svg(`<path d="M7.5 3.5L4 11h4l-2.5 7M14 2.5L10 11.5h5L11.5 21M19 6l-2 5h3l-2.5 6" ${L}/>`),
    schub: svg(`<circle cx="18" cy="12" r="2.8" fill="currentColor"/><path d="M13.5 5.5a9 9 0 0 0 0 13M9 7a11 11 0 0 0 0 10M4.8 8.5a13 13 0 0 0 0 7" ${L}/>`),
    kuppel: svg(`<path d="M3 18.5a9 9.5 0 0 1 18 0z" ${L}/><path d="M12 9v9.5M7.5 11.5c-.8 2-1 4.5-1 7M16.5 11.5c.8 2 1 4.5 1 7" ${L} opacity=".55"/><circle cx="12" cy="4" r="1.5" fill="currentColor"/>`),
    drohnen: svg(`<circle cx="12" cy="6" r="2.6" fill="currentColor"/><circle cx="6" cy="16.5" r="2.6" fill="currentColor"/><circle cx="18" cy="16.5" r="2.6" fill="currentColor"/><path d="M8.5 6.8A8 8 0 0 0 4 12.5M15.5 6.8a8 8 0 0 1 4.5 5.7M9.5 19.5a8 8 0 0 0 5 0" ${L}/>`),
    sonne: svg(`<circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" ${L}/>`),
    feld: svg(`<circle cx="12" cy="12" r="2.5" fill="currentColor"/><circle cx="12" cy="12" r="6" ${L} stroke-dasharray="4 3"/><circle cx="12" cy="12" r="9.5" ${L} stroke-dasharray="6 4" opacity=".6"/>`),
    boss: svg('<path d="M3.5 7l4.7 4L12 4l3.8 7 4.7-4-1.8 11.5H5.3z" fill="currentColor"/>'),
    turm: svg(`<path d="M6 20h12M8 20l1-6h6l1 6M7 14V8h3V5h4v3h3v6z" ${L}/>`),
    stern: svg('<path d="M12 2.5l2.7 6.3 6.8.6-5.2 4.5 1.6 6.7L12 17l-5.9 3.6 1.6-6.7L2.5 9.4l6.8-.6z" fill="currentColor"/>'),
    flamme: svg('<path d="M12 2.5c1 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2.3 1.9 2.7C10 8.5 10.5 5.5 12 2.5z" fill="currentColor"/>'),
    frost: svg(`<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5" ${L}/>`),
    blitz: svg('<path d="M13.5 2.5L5 13.5h6l-1.5 8L19 10.5h-6z" fill="currentColor"/>'),
    splitter: svg('<path d="M11 2.5l3 8.5-3.5 3.5L7.5 9zM16 12l5.5 4.5-1.5 4-6-4zM8.5 15.5l2.5 1.5-1.5 4.5-6-1z" fill="currentColor"/>'),
    wucht: svg(`<path d="M12 2.5l2 5.5 5.5-2-2 5.5 4 3-5.5 1.5L15 21.5l-3-4-4 3 .5-5.5L3 13l4.5-2.5L6 5l5 2z" ${L}/>`),
    beute: svg(`<ellipse cx="12" cy="6.5" rx="7" ry="3" ${L}/><path d="M5 6.5V17c0 1.7 3.1 3 7 3s7-1.3 7-3V6.5M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" ${L}/>`),
    spielen: svg('<path d="M8 4.5v15l12-7.5z" fill="currentColor"/>'),
    endlos: svg(`<path d="M12 12c-2-3-3.7-4.5-5.7-4.5a4.5 4.5 0 0 0 0 9c2 0 3.7-1.5 5.7-4.5s3.7-4.5 5.7-4.5a4.5 4.5 0 0 1 0 9c-2 0-3.7-1.5-5.7-4.5z" ${L}/>`),
    karte: svg(`<circle cx="12" cy="12" r="5.5" ${L}/><path d="M7 14.5c-3 2-4.5 3.5-4 4.3.8 1.2 6-1 11.5-4.8S23 6.3 22 5.2c-.7-.8-3 0-6 1.6" ${L}/>`),
    ziel: svg(`<circle cx="12" cy="12" r="6.5" ${L}/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" ${L}/>`),
    geschenk: svg(`<path d="M4.5 10.5h15v9h-15zM3.5 7h17v3.5h-17zM12 7v12.5M12 7c-1-3-5-4-5.5-1.5C6.2 7 9 7 12 7c3 0 5.8 0 5.5-1.5C17 3 13 4 12 7z" ${L}/>`),
    haken2: svg(`<path d="M5 12.5l4.5 4.5L19 7.5" ${L}/>`), pinsel: svg(`<path d="M19.5 4.5c-4 1.5-8.5 5.5-10 8.5l1.8 1.8c3-1.5 7-6 8.2-10.3zM9 13.5c-2.5-.3-3.8 1.3-4 3.2-.1 1.2-.8 2-1.5 2.3 3 1 7 .2 7.2-3.5" ${L}/>`),
    takter: svg(`<circle cx="12" cy="13" r="7" ${L}/><path d="M12 13V9M9.5 3h5M12 13l3 2" ${L}/>`), zielrechner: svg(`<path d="M4 8.5V4h4.500M15.500 4H20v4.500M20 15.500V20h-4.500M8.500 20H4v-4.500" ${L}/><circle cx="12" cy="12" r="3" ${L}/>`),
    doppler: svg(`<path d="M4 9h11M11.500 5.500L15 9l-3.500 3.500M8 16h12M16.500 12.500L20 16l-3.500 3.500" ${L}/>`), henker: svg(`<path d="M12 3a7 7 0 0 0-7 7c0 2.500 1.200 4 2.500 5v3.500h9V15c1.300-1 2.500-2.500 2.500-5a7 7 0 0 0-7-7zM10.300 18.500v-2M13.700 18.500v-2" ${L}/><circle cx="9.300" cy="10.500" r="1.400" fill="currentColor"/><circle cx="14.700" cy="10.500" r="1.400" fill="currentColor"/>`),
    verstaerker: svg(`<path d="M5 14.500l7-7 7 7M5 20l7-7 7 7M8.500 6L12 2.500 15.500 6" ${L}/>`), linse: svg(`<path d="M2.500 12C5 7.500 8.300 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.800 6.500-9.500 6.500S5 16.500 2.500 12z" ${L}/><circle cx="12" cy="12" r="3" ${L}/>`),
    kaeltebrand: svg(`<path d="M12 2.500v19M4 7l16 10M20 7L4 17M12 6l-2.500-2M12 6l2.500-2M12 18l-2.500 2M12 18l2.500 2" ${L}/>`), jagdmodul: svg(`<path d="M12 2.500l2.500 6 6.500.500-5 4.200L17.700 20 12 16.500 6.300 20 8 13.200 3 9l6.500-.500z" ${L}/><circle cx="12" cy="11.500" r="1.500" fill="currentColor"/>`),
    sprengsatz: svg(`<circle cx="12" cy="12" r="3.200" fill="currentColor"/><path d="M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4M5.300 5.300l2.800 2.800M15.900 15.900l2.800 2.800M18.700 5.300l-2.800 2.800M8.100 15.900l-2.800 2.800" ${L}/>`), brandsatz: svg(`<path d="M12.500 2.500c.500 3.500 5.500 6 5.500 11a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5.500.500 1.500 1.200 2 2 2.500 1-2.500.500-5.500 2-8z" ${L}/>`),
    todesknall: svg(`<path d="M12 2.500l2.300 5 4.700-2.500-1.500 5 4 2-4 2 1.500 5-4.700-2.500-2.300 5-2.300-5L5 19l1.500-5-4-2 4-2L5 5l4.700 2.500z" ${L}/>`), zersetzer: svg(`<path d="M12 3l7 2.500V11c0 5-3 8-7 10-4-2-7-5-7-10V5.500zM12.500 6l-2.500 5 3.500 1.500L11 18" ${L}/>`),
    weitfeld: svg(`<circle cx="12" cy="12" r="2.200" fill="currentColor"/><circle cx="12" cy="12" r="6" ${L} stroke-dasharray="3 2.700"/><circle cx="12" cy="12" r="9.700" ${L}/>`), feldkern: svg(`<path d="M12 3l7.800 4.500v9L12 21l-7.800-4.500v-9z" ${L}/><path d="M12 8l3.500 2v4L12 16l-3.500-2v-4z" fill="currentColor"/>`),
    sparkern: svg(`<circle cx="12" cy="12" r="8.500" ${L}/><path d="M13 7l-3.500 5.500h5L11 17.500" ${L}/>`), bergung: svg(`<path d="M12 3v10M8 9.500l4 4 4-4M4 14v4.500A1.500 1.500 0 0 0 5.500 20h13a1.500 1.500 0 0 0 1.500-1.500V14" ${L}/>`),
    pokal: svg(`<path d="M7 4h10v5.500a5 5 0 0 1-10 0zM7 5.500H3.500c0 3.500 1.300 5.200 4 5.700M17 5.500h3.500c0 3.500-1.300 5.200-4 5.700M12 14.500V18M8 20.500h8M9.500 20.500c0-1.500 1-2.500 2.500-2.500s2.500 1 2.500 2.500" ${L}/>`), geschenk2: svg(`<path d="M4 11h16v9H4zM3 7.500h18V11H3zM12 7.500V20M12 7.500C8 7.500 7 6.500 7 5s2-2.500 3.500-1S12 7.500 12 7.500zM12 7.500c4 0 5-1 5-2.500s-2-2.500-3.500-1-1.500 3.500-1.500 3.500" ${L}/>`),
    muell: svg(`<path d="M5 7h14M9.5 7V4.5h5V7M7 7l1 12.5h8L17 7M10.5 10.5v5.5M13.5 10.5v5.5" ${L}/>`)
  };
  const icon = (id, cls) => h('span', { class: 'zeichen' + (cls ? ' ' + cls : ''), svg: ICON[id] });
  const sterne = (n, cls) => h('span', { class: 'sterne' + (cls ? ' ' + cls : ''), 'aria-label': n + ' von 3 Sternen' }, [0, 1, 2].map(i => icon('stern', i < n ? 'an' : '')));

  /* ---------- Turmwerte ---------- */
  const WERTE = {
    dmg: s => ['Schaden', zahl(s.dmg) + (s.multi > 1 ? ' ×' + s.multi : '')], dps: s => ['Schaden/s', zahl(s.dps) + (s.beams > 1 ? ' ×' + s.beams : '')], dpsMax: s => ['Aufgeheizt', zahl(s.dpsMax)], rate: s => ['Schuss/s', zahl(s.rate)],
    range: s => ['Reichweite', s.range > 50 ? 'überall' : nf[1].format(s.range)], splash: s => ['Umkreis', nf[2].format(s.splash)], chain: s => ['Sprünge', String(s.chain)], slow: s => ['Bremst', pct(s.slow)], haste: s => ['Tempo', '+' + pct(s.haste)],
    drohnen: s => ['Drohnen', String(s.drohnen)], vorrat: s => ['Minen', String(s.vorrat)], sog: s => ['Sog', nf[1].format(s.sog)], dauer: s => ['Hält', nf[1].format(s.dauer) + ' s'], proSek: s => ['Schaden/s', zahl(s.dmg * s.rate)], wurf: s => ['Schaden', zahl(s.dmg * s.dauer) + (s.multi > 1 ? ' ×' + s.multi : '')], stoss: s => ['Rückstoß', nf[1].format(s.stoss)], burn: s => ['Brennt nach', pct(s.burn)]
  };
  const SPALTEN = { puls: ['dmg', 'rate', 'range'], moerser: ['dmg', 'splash', 'range'], anker: ['slow', 'range'], nova: ['dmg', 'rate', 'range'], laser: ['dps', 'dpsMax', 'range'], rakete: ['dmg', 'rate', 'range'], tesla: ['dmg', 'chain', 'range'], relais: ['haste', 'range'], brenner: ['proSek', 'range', 'burn'], hangar: ['dmg', 'drohnen', 'range'], miner: ['dmg', 'vorrat', 'range'], gravi: ['sog', 'dauer', 'range'], klinge: ['wurf', 'rate', 'range'], schall: ['dmg', 'stoss', 'range'] };
  const werte = (kind, s) => (SPALTEN[kind] || ['dmg', 'rate', 'range']).filter(k => s[k] || k === 'proSek' || k === 'wurf').map(k => WERTE[k](s));
  const werteZeile = (kind, s) => h('dl', { class: 'werte' }, werte(kind, s).map(([n, w]) => h('div', null, h('dt', null, n), h('dd', null, w))));
  const knopf = (cls, tap, attrs, ...kids) => h('button', Object.assign({ type: 'button', class: cls, onclick: tap }, attrs), kids);
  Object.assign(U, { h, put, flag, stil, nf, zahl, kurz, pct, dauer, icon, sterne, werte, werteZeile, knopf, ruckeln: el => { el.classList.remove('ruckelt'); void el.offsetWidth; el.classList.add('ruckelt'); } });

  TD.createUI = function (app) {
    const S = TD.Save, M = TD.Meta, ui = {}, wurzel = document.getElementById('ui'), V = () => app.view, P = () => S.p;
    const ruhig = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- Vorschaubilder: nach und nach gerendert, damit nichts hakt ---------- */
    const fertig = new Map(), offen = []; let bilderAb = 0, sektorId = 'aurora';
    U.bild = function (art, id, lvl, branch, px, cls, optik) {
      const img = h('img', { alt: '', draggable: 'false', class: 'bild' + (cls ? ' ' + cls : ''), width: px, height: px }), rein = Math.round((px <= 48 ? 48 : px <= 72 ? 72 : 112) * Math.min(2, root.devicePixelRatio || 1));
      const a = [art, id, lvl || 1, branch || null, rein, art === 'tower' ? (optik != null ? optik : V().optik[id] || 0) : 0], key = (art === 'enemy' ? sektorId : '') + a.join('/');
      if (fertig.has(key)) img.src = fertig.get(key); else { img.classList.add('leer'); offen.push({ img, key, a }); }
      return img;
    };
    function bilderMalen(ms) {
      const t0 = performance.now(); if (t0 < bilderAb) return;
      while (offen.length && performance.now() - t0 < ms) {
        const o = offen.shift(); if (!o.img.isConnected && (o.w = (o.w || 0) + 1) > 3) continue; // Seite längst gewechselt
        if (!fertig.has(o.key)) {
          let url = ''; try { url = V().thumb(...o.a) || ''; } catch (e) { console.warn('Vorschaubild', o.key, e); }
          if (!url) { if ((o.n = (o.n || 0) + 1) < 40) offen.push(o); bilderAb = performance.now() + 500; return; } // Grafik gerade weg
          if (fertig.size > 300) fertig.clear(); fertig.set(o.key, url);
        }
        o.img.src = fertig.get(o.key); o.img.classList.remove('leer');
      }
    }

    /* ---------- Grundgerüst ---------- */
    const seite = h('main', { class: 'seite', hidden: true }), schicht = h('div', { class: 'schleier', hidden: true }), pfeil = h('div', { class: 'wischpfeil', 'aria-hidden': 'true' }, icon('zurueck'));
    const vorhang = h('div', { class: 'vorhang', 'aria-hidden': 'true' }, h('b'), h('span')), meldung = h('div', { class: 'meldung', role: 'status', 'aria-live': 'polite' });
    const hud = TD.createHud(app, ui); wurzel.append(seite, hud.el, schicht, pfeil, vorhang, meldung);
    ui.sektor = () => sektorId;
    ui.farben = function (id) { if (sektorId === id && ui.farben.an) return; ui.farben.an = true; sektorId = id; const f = TD.SECTORS[id].farbe, s = document.documentElement.style; for (const k in f) s.setProperty('--' + k, f[k]); V().sektor(id); };
    let meldeUhr = 0;
    ui.vorzeichnen = an => { if (an && !meldung.classList.contains('da')) { meldung.textContent = 'Welle geschafft 1234567890'; meldung.classList.add('probe'); } else meldung.classList.remove('probe'); };
    ui.toast = function (text, art, ms) { meldung.textContent = text; meldung.className = 'meldung da' + (art ? ' ' + art : ''); clearTimeout(meldeUhr); meldeUhr = setTimeout(() => meldung.classList.remove('da'), ms || 2000); };
    let vorhangLauf = 0;
    ui.vorhang = function (name, sub, fn) {
      const nr = ++vorhangLauf; put(vorhang.firstChild, name || ''); put(vorhang.lastChild, sub || ''); vorhang.classList.add('zu');
      setTimeout(() => { try { fn(); } finally { const auf = () => { if (nr !== vorhangLauf) return; if (V().bereit()) vorhang.classList.remove('zu'); else setTimeout(auf, 50); }; setTimeout(auf, name ? 700 : 80); } }, ruhig ? 40 : 230);
    };

    /* ---------- Dialog: liegt unten, daneben tippen schließt ---------- */
    let dialog = null; // { zu: was beim Schließen passiert }
    ui.dialog = function (titel, inhalt, zu) {
      dialog = { zu }; schicht.classList.remove('blass'); schicht.replaceChildren(h('section', { class: 'tafel', role: 'dialog', 'aria-modal': 'true', 'aria-label': titel, 'data-rollt': true }, titel && h('header', null, h('h2', null, titel), knopf('rund klein leise', dialogZu, { 'aria-label': 'Schließen' }, icon('zu'))), inhalt)); schicht.hidden = false; return schicht.firstChild;
    };
    ui.dialogWeg = function () { if (!dialog) return; dialog = null; schicht.classList.add('blass'); setTimeout(() => { if (!dialog) { schicht.hidden = true; schicht.replaceChildren(); schicht.classList.remove('blass'); } }, 170); };
    const dialogZu = () => { const d = dialog; ui.dialogWeg(); if (d && d.zu) d.zu(); };
    schicht.addEventListener('click', e => { if (e.target === schicht) dialogZu(); });

    /* ---------- Zurück: genau eine Ebene ---------- */
    const pfad = []; let daten = null, unter = null; // unter = offene Ebene innerhalb einer Seite
    const geh = (screen, d) => { pfad.push([app.screen, daten]); app.go(screen, d); };
    ui.zurueck = function () {
      if (vorhang.classList.contains('zu')) return false;
      if (dialog) { dialogZu(); return true; }
      if (app.screen === 'kampf') return hud.zurueck();
      if (unter) { const f = unter; unter = null; f(); return true; }
      if (app.screen === 'heim') return false;
      const [s, d] = pfad.pop() || ['heim']; app.go(s, d); return true;
    };
    addEventListener('keydown', e => { if (e.key === 'Escape') ui.zurueck(); });
    // Nach rechts wischen: Die Seite folgt dem Finger
    const RAND = 26; let w = null; const ziel = () => dialog ? schicht.firstChild : app.screen === 'kampf' ? null : unter || app.screen !== 'heim' ? seite : null;
    ui.wischZeigen = (dx, y) => { const k = TD.clamp(dx / 90, 0, 1); pfeil.style.transform = `translate(${-54 + 66 * k}px, ${y - 24}px)`; pfeil.style.opacity = k; flag(pfeil, 'reif', dx > 80); };
    ui.wischEnde = () => { pfeil.style.opacity = 0; flag(pfeil, 'reif', false); };
    wurzel.addEventListener('pointerdown', e => { const z = ziel(); if (!z || w || (e.target.closest && e.target.closest('textarea')) || (!dialog && e.clientX > RAND && e.target.closest && e.target.closest('.wischt, .streifen'))) return; w = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), el: z, an: false }; });
    addEventListener('pointermove', e => {
      if (!w || e.pointerId !== w.id) return; const dx = e.clientX - w.x, dy = e.clientY - w.y;
      if (!w.an) { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { w = null; return; } if (dx < 14 || dx < Math.abs(dy) * 1.4) return; w.an = true; w.el.style.transition = 'none'; try { wurzel.setPointerCapture(w.id); } catch (x) { /* Finger schon weg */ } }
      w.dx = Math.max(0, dx - 14); w.el.style.transform = `translateX(${w.dx}px)`; w.el.style.opacity = 1 - 0.5 * Math.min(1, w.dx / 300); ui.wischZeigen(dx, e.clientY);
    });
    const wischZu = ok => e => {
      if (!w || e.pointerId !== w.id) return; const q = w; w = null; if (!q.an) return; klickWeg = performance.now(); ui.wischEnde(); q.el.style.transition = 'transform .22s var(--weich), opacity .22s'; const v = q.dx / Math.max(1, performance.now() - q.t);
      if (ok && (q.dx > 80 || (v > 0.5 && q.dx > 30))) { q.el.style.transform = q.el.style.opacity = q.el.style.transition = ''; ui.zurueck(); } else { q.el.style.transform = q.el.style.opacity = ''; setTimeout(() => { q.el.style.transition = ''; }, 240); }
    };
    let klickWeg = -1e9; // Ein Wischen ist kein Tippen
    addEventListener('pointerup', wischZu(true)); addEventListener('pointercancel', wischZu(false));
    wurzel.addEventListener('click', e => { if (performance.now() - klickWeg < 120) { e.stopPropagation(); e.preventDefault(); } }, true);

    /* ---------- Bausteine der Seiten ----------
       Seiten bleiben beim Umschalten stehen: form merkt sich ihre Teile, getauscht wird nur, was sich ändert. So springt und bricht nichts um. */
    let form = null; const blende = ruhig ? 10 : 240;
    const pfeilKnopf = () => knopf('rund zurueck', () => ui.zurueck(), { 'aria-label': 'Zurück' }, icon('zurueck'));
    const stufenWahl = (L, an, tap) => h('div', { class: 'stufen' }, L.map(q => knopf(q.id === an ? 'an' : '', () => tap(q.id), { disabled: q.zu, 'aria-pressed': String(q.id === an) }, h('span', null, q.name))));
    function zeigen(screen, ...kids) { seite.className = 'seite ' + screen; form = null; seite.replaceChildren(...kids.flat().filter(Boolean)); }
    // Freie Fläche über der Welt: daneben tippen geht zurück; seitlich wischen blättert oder dreht
    function freiraum(o) {
      o = o || {}; const el = h('div', { class: 'freiraum' + (o.wisch || o.zug ? ' wischt' : ''), 'aria-hidden': 'true' }); let f = null;
      const aus = ok => e => { if (!f || e.pointerId !== f.id) return; const q = f, dx = e.clientX - q.x; f = null; if (q.an) { if (o.wisch) { V().schieben(null); const v = Math.abs(dx) / Math.max(1, performance.now() - q.t); if (ok && (Math.abs(dx) > 46 || (v > 0.4 && Math.abs(dx) > 18))) o.wisch(dx < 0 ? 1 : -1); } if (o.los) o.los(); return; } if (ok && !w?.an && Math.hypot(dx, e.clientY - q.y) < 12) (o.tap || (() => ui.zurueck()))(e); };
      el.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary) return; // ein neuer erster Finger ersetzt einen, dessen Ende das Randwischen geschluckt hat
        f = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, t: performance.now(), an: false, rand: e.clientX <= RAND }; });
      el.addEventListener('pointermove', e => { if (!f || e.pointerId !== f.id || f.rand || !(o.wisch || o.zug)) return; const dx = e.clientX - f.x; if (!f.an) { if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - f.y)) return; f.an = true; f.lx = e.clientX; try { el.setPointerCapture(f.id); } catch (x) { /* Finger schon weg */ } } if (o.zug) o.zug(e.clientX - f.lx); else V().schieben(dx); f.lx = e.clientX; });
      el.addEventListener('pointerup', aus(true)); el.addEventListener('pointercancel', aus(false)); return el;
    }
    // Text oder Teile mit kurzer Schiebeblende tauschen; richt 1 = Neues kommt von rechts
    function tausch(el, was, richt, schluessel) {
      const k = schluessel != null ? schluessel : typeof was === 'string' ? was : null; if (k != null && el._k === k) return; el._k = k; const alt = [...el.children], neu = h('span', { class: 'innen' + (alt.length ? ' rein1' : '') }, was); el.style.setProperty('--d', richt < 0 ? -1 : 1); if (el.tagName === 'H1' && was.length > 15) neu.style.fontSize = was.length > 19 ? '.76em' : '.88em';
      for (const q of alt) { if (q.classList.contains('geht')) { q.remove(); continue; } q.className = 'innen geht'; q.setAttribute('aria-hidden', 'true'); setTimeout(() => q.remove(), blende); } el.append(neu);
    }
    const tauscher = (tag, cls) => h(tag, { class: 'tausch ' + (cls || '') });
    /* Auswahlleiste mit gleitender Markierung: L = [{ id, kids, cls, style, name }]. setz(id) lässt sie gleiten und rollt den Punkt in die Mitte */
    function streifen(cls, L, tap) {
      const marke = h('i', { class: 'marker', 'aria-hidden': 'true' }), T = new Map(), reihe = h('div', { class: 'schiene' }, marke, L.map(q => { const b = knopf('punkt ' + (q.cls || ''), () => tap(q.id), { 'aria-label': q.name, style: q.style }, q.kids); T.set(q.id, b); return b; })), el = h('div', { class: 'streifen ' + cls, 'data-rollt': true }, reihe); let an = null;
      return { el, T, setz(id, sofort) { const b = T.get(id); if (!b) return; if (an && an !== b) { an.classList.remove('an'); an.removeAttribute('aria-current'); } an = b; b.classList.add('an'); b.setAttribute('aria-current', 'true'); const x = b.offsetLeft, br = b.offsetWidth; if (!br) return; marke.style.transition = sofort ? 'none' : ''; marke.style.width = br + 'px'; marke.style.transform = `translateX(${x}px)`; marke.style.cssText += ';' + (b.style.cssText || ''); if (sofort) void marke.offsetWidth; if (el.scrollWidth > el.clientWidth + 1) el.scrollTo({ left: x - (el.clientWidth - br) / 2, behavior: sofort || ruhig ? 'auto' : 'smooth' }); } };
    }
    const huepfen = el => { el.classList.remove('huepft'); void el.offsetWidth; el.classList.add('huepft'); };
    let losUhr = 0; const kampfLos = ziel => kampfFrage(() => { V().abheben(); clearTimeout(losUhr); losUhr = setTimeout(() => app.starten(ziel), ruhig ? 0 : 280); }); // Zurück oder ein anderes Level bricht noch ab
    const bord = () => { const p = P(); return M.tuerme(p).length > 3 ? h('div', { class: 'bord' }, knopf('rund klein' + (M.hangarNeu(p) ? ' neu' : ''), () => geh('tuerme'), { 'aria-label': 'Türme' }, icon('turm')), knopf('rund klein', () => geh('kraefte'), { 'aria-label': 'Superkräfte' }, icon('orbital'))) : null; };
    // Umschalter: ein Tippen schaltet weiter, Punkte zeigen, wo man ist
    function pille(tap) { const name = tauscher('b'), pips = h('span', { class: 'pips' }), el = knopf('knopf gross pille', tap, null, name, pips); return { el, setz(text, n, von, zuAb, richt) { tausch(name, text, richt); pips.replaceChildren(...Array.from({ length: von }, (_, i) => i >= zuAb ? icon('schloss') : h('i', { class: i === n ? 'an' : '' }))); el.setAttribute('aria-label', text + ', antippen zum Wechseln'); } }; }
    function losKnopf() { const t = tauscher('span'), el = knopf('knopf haupt gross los1', () => el._tap && el._tap(), null, t); return { el, setz(auf, text, tap) { el._tap = tap; el.classList.toggle('zu', !auf); tausch(t, auf ? 'Los' : [icon('schloss'), text], 1, auf ? 'los' : text); } }; }

    /* ---------- Hangar: Bausteine ---------- */
    const view_optik = () => V().optikSetzen(M.optiken(P()));
    const stufenPunkte = r => h('span', { class: 'seltenheit', 'aria-label': TD.SELTEN[r].name }, TD.SELTEN.map((q, i) => h('i', { class: i <= r ? 'an' : '' })));
    const beuteKarte = (id, n, neu) => h('div', { class: 'modul' + (neu ? ' neu' : ''), style: `--z:${TD.SELTEN[P().modul[id] ? P().modul[id].r : 0].farbe};--k:${TD.KLASSEN[TD.MODULE[id].klasse].farbe}` }, icon(id), h('b', null, TD.MODULE[id].name), h('small', null, neu ? n > 1 ? 'Neu, ' + n + '×' : 'Neu' : n + ' Stück'));
    function modulWahl(kind, i, voll) {
      const p = P(), jetzt = M.turmStand(p, kind).mod, k = TD.KLASSEN[TD.klasseVon(kind)];
      ui.dialog(i + 1 + '. Modulplatz', [h('div', { class: 'wahlliste' }, TD.moduleFuer(kind).map(id => { const q = p.modul[id], wo = jetzt.indexOf(id); return knopf('wahl' + (wo === i ? ' an' : ''), () => { if (!q) return ui.toast('Noch nicht gefunden. Module bekommst du für Siege.'); if (wo === i) return ui.dialogWeg(); M.modulSetzen(p, kind, i, id); ui.dialogWeg(); voll(() => V().halle('einsetzen', kind, i, TD.SELTEN[q.r].farbe))(); }, { style: `--z:${TD.SELTEN[q ? q.r : 0].farbe};--k:${k.farbe}`, 'aria-disabled': String(!q) }, icon(q ? id : 'schloss'), h('p', null, h('b', null, TD.MODULE[id].name, q && h('em', null, TD.SELTEN[q.r].name)), q ? TD.modulText(id, q.r) : 'Noch nicht gefunden'), wo >= 0 && h('small', null, wo === i ? 'Drin' : 'Platz ' + (wo + 1))); })),
        jetzt[i] && h('div', { class: 'fuss' }, knopf('knopf gross', () => { M.modulSetzen(p, kind, i, null); ui.dialogWeg(); voll()(); }, null, 'Herausnehmen'))]);
    }
    function talentWahl(kind, i, voll) {
      const p = P(), an = M.turmStand(p, kind).tal[i];
      ui.dialog(i + 1 + '. Talent', [h('div', { class: 'wahlliste' }, TD.TALENTE[kind][i].map((q, w) => knopf('wahl talent' + (an === w ? ' an' : ''), () => { M.talentWaehlen(p, kind, i, w); ui.dialogWeg(); voll(() => V().halle('impuls', kind, '#FFD66B'))(); }, null, icon(an === w ? 'haken2' : 'plus'), h('p', null, h('b', null, q.name), q.desc))))]);
    }
    function lackWahl(kind, voll) {
      const p = P(), an = M.turmStand(p, kind).lack;
      ui.dialog('Lack', [h('div', { class: 'lacke' }, TD.LACKE.map((q, i) => { const da = M.platzFrei(p, kind, 'lack', i); return knopf('fach' + (an === i ? ' an' : '') + (da ? '' : ' zu'), () => { if (!da) return ui.toast('Öffnet sich mit Rang ' + M.rangFuer('lack', i)); M.lackWaehlen(p, kind, i); ui.dialogWeg(); voll(() => V().halle('impuls', kind, q.h || '#FFFFFF'))(); }, { 'aria-label': q.name }, U.bild('tower', kind, 2, null, 72, '', M.optik(p, kind, i)), h('small', null, da ? q.name : 'Rang ' + M.rangFuer('lack', i))); }))]);
    }
    // Was der Turm im Kampf werden kann
    function wege(kind) {
      const p = P(), T = TD.TOWERS[kind], gear = M.hangarOffen(p) && M.hat(p, kind) ? M.wirkung(kind, M.ruestung(p, [kind])[kind] || { rang: 1, tal: [], mod: [] }) : null, wirkt = gear && M.wirktText(kind, gear);
      ui.dialog(T.name, [werteZeile(kind, TD.towerStats(kind, 1, null, gear)), wirkt && h('p', { class: 'wirkt' }, wirkt), h('div', { class: 'wahlliste' }, ['a', 'b'].map(w => h('div', { class: 'wahl weg' }, U.bild('tower', kind, 4, w, 72), h('p', null, h('b', null, T[w].name), T[w].desc)))),
        h('p', { class: 'fein' }, 'Verbindet sich mit ' + (TD.COMBO_ORDER.filter(c => TD.COMBOS[c].a === kind || TD.COMBOS[c].b === kind).map(c => TD.TOWERS[TD.COMBOS[c].a === kind ? TD.COMBOS[c].b : TD.COMBOS[c].a].mini).join(', ') || 'allen Türmen'))]);
    }
    /* Die drei Teile des Hangars. Jeder liefert { kids, neu(d, richt, erst) }: kids stehen fest, neu() tauscht nur, was sich ändert. */
    function turmTeil(um) {
      const p = P(), auf = M.hangarOffen(p), name = tauscher('h1'), rang = tauscher('span', 'stand2'), info = knopf('rund klein leise', () => wege(daten.kind), { 'aria-label': 'Werte und Ausbau' }, h('b', { class: 'i1' }, 'i')), plaetze = tauscher('div', 'platzreihe');
      const reihe = streifen('turmreihe', TD.TOWER_ORDER.map(k => { const da = M.hat(p, k); return { id: k, name: TD.TOWERS[k].name, cls: da ? '' : 'zu', style: '--x:' + TD.KLASSEN[TD.klasseVon(k)].farbe, kids: [U.bild('tower', k, 2, null, 46, da ? '' : 'umriss'), !da && icon('schloss')] }; }), kind => um({ kind }));
      const neu = (d, richt, erst) => {
        const kind = d.kind, hat = M.hat(p, kind), T = TD.TOWERS[kind], t = p.turm[kind] || { mod: [], tal: [], lack: 0 }, R = M.rang(p, kind), r = hat && auf, kl = TD.KLASSEN[TD.klasseVon(kind)], voll = f => () => { S.touch(); view_optik(); um({}); if (f) f(); };
        tausch(name, T.name, richt); tausch(rang, r ? h('span', { class: 'rang' }, 'Rang ' + R.rang, h('i', { style: `transform:scaleX(${R.bis ? (R.rest / R.bis).toFixed(3) : 1})` })) : '', richt, r ? kind + R.rang + '/' + R.rest : '-'); info.style.visibility = hat ? '' : 'hidden';
        const platz = (art, i, zeichen, was, farbe, tap) => { const da = M.platzFrei(p, kind, art, i); return knopf('platz p' + art + (da ? zeichen ? ' voll' : ' leer' : ' zu'), e => { if (da) return tap(); U.ruckeln(e.currentTarget); ui.toast('Öffnet sich mit Rang ' + M.rangFuer(art, i)); }, { style: farbe ? '--z:' + farbe : null, 'aria-label': da ? was || (art === 'modul' ? 'Freier Modulplatz' : 'Talent wählen') : 'Zu bis Rang ' + M.rangFuer(art, i) }, da ? zeichen || icon('plus') : icon('schloss')); };
        const inhalt = r ? [[0, 1, 2].map(i => { const id = t.mod[i], q = id && p.modul[id]; return platz('modul', i, q && icon(id), q && TD.MODULE[id].name, q && TD.SELTEN[q.r].farbe, () => modulWahl(kind, i, voll)); }), h('i', { class: 'strich' }), [0, 1, 2].map(i => { const w = t.tal[i], q = w != null && TD.TALENTE[kind][i][w]; return platz('talent', i, q && icon('stern'), q && q.name, null, () => talentWahl(kind, i, voll)); }), h('i', { class: 'strich' }), knopf('platz plack', () => lackWahl(kind, voll), { 'aria-label': 'Lack: ' + TD.LACKE[t.lack || 0].name, style: '--h:' + (TD.LACKE[t.lack || 0].h || kl.farbe) }, icon('pinsel'))]
          : hat ? h('p', { class: 'hinweis1' }, 'Module und Talente gibt es nach Level 3') : knopf('hinweis1 tippt', () => geh('kampagne', { nr: Math.min(M.turmAus(kind), M.naechstes(p)) }), null, icon('schloss'), 'Kommt mit Level ' + M.turmAus(kind), icon('vor'));
        tausch(plaetze, inhalt, richt, [kind, r, t.mod, t.tal, t.lack, R.rang].join()); for (const k of TD.TOWER_ORDER) reihe.T.get(k).classList.toggle('neu', M.hat(p, k) && auf && (M.talentOffen(p, k) || M.modulLeer(p, k))); reihe.setz(kind, erst);
      };
      return { kids: [h('div', { class: 'kopf' }, name, rang, info), plaetze, reihe.el], neu };
    }
    // Module: eine Farbe auf einmal. Was ein Modul bewirkt, steht in einer Zeile unter dem Namen.
    function modulTeil(um) {
      const p = P(), name = tauscher('h1'), art = tauscher('span', 'stand2'), text = tauscher('div', 'satz'), tat = h('div', { class: 'tat1' }), acht = tauscher('div', 'viermal'), kl0 = TD.KLASSE_ORDER.map(k => ({ id: k, name: TD.KLASSEN[k].name, style: '--x:' + TD.KLASSEN[k].farbe, kids: h('i') }));
      const farben = streifen('farben', kl0, k => um({ kind: TD.klasseVon(daten.kind) === k ? daten.kind : TD.KLASSEN[k].tuerme.find(t => M.hat(p, t)) || TD.KLASSEN[k].tuerme[0], modul: null }));
      const steig = L => { let hoch = 0; for (const k of L) while (M.verschmelzen(p, k)) hoch = Math.max(hoch, p.modul[k].r); S.touch(); um({ modul: L.includes(daten.modul) ? daten.modul : L[0] }); const e = seite.querySelector('.modul.an'); if (e) e.classList.add('blitzt'); V().halle('impuls', daten.kind, TD.SELTEN[hoch].farbe); ui.toast(L.length > 1 ? L.length + ' Module verschmolzen' : TD.MODULE[L[0]].name + ' ist jetzt ' + TD.SELTEN[hoch].name, 'gold'); };
      const neu = (d, richt, erst) => {
        const K = TD.klasseVon(d.kind), L = TD.MODUL_ORDER.filter(i => TD.MODULE[i].klasse === K); if (!L.includes(d.modul)) d.modul = L.find(i => M.kannSteigen(p, i)) || L.find(i => p.modul[i]) || L[0]; const id = d.modul, q = p.modul[id], m = TD.MODULE[id], braucht = q && TD.STUECKE[q.r];
        tausch(name, m.name, richt); tausch(art, q ? h('em', { style: '--z:' + TD.SELTEN[q.r].farbe }, TD.SELTEN[q.r].name) : '', richt, q ? id + q.r : '-'); tausch(text, h('p', null, q ? TD.modulText(id, q.r) : 'Noch nicht gefunden. Module gibt es für Siege.'), richt, id + (q ? q.r : '-')); farben.setz(K, erst);
        tat.replaceChildren(...[braucht && knopf('knopf klein' + (q.n >= braucht ? ' haupt' : ''), e => { if (q.n >= braucht) return steig([id]); U.ruckeln(e.currentTarget); ui.toast('Dir fehlen noch ' + (braucht - q.n) + ' Stück'); }, { 'aria-disabled': String(q.n < braucht), 'aria-label': 'Verschmelzen' }, icon('doppler'), Math.min(q.n, 999) + '/' + braucht)].filter(Boolean));
        tausch(acht, L.map(i => { const e = p.modul[i], n = e && TD.STUECKE[e.r]; return knopf('modul' + (i === id ? ' an' : '') + (e ? '' : ' zu') + (M.kannSteigen(p, i) ? ' reif' : ''), () => um({ modul: i }), { style: '--z:' + TD.SELTEN[e ? e.r : 0].farbe, 'aria-label': TD.MODULE[i].name }, icon(e ? i : 'schloss'), e && stufenPunkte(e.r), e && n && h('span', { class: 'balken' }, h('i', { style: `transform:scaleX(${Math.min(1, e.n / n).toFixed(3)})` }))); }), richt, K + JSON.stringify(L.map(i => p.modul[i] || 0)));
        [...acht.lastChild.children].forEach((b, i) => b.classList.toggle('an', L[i] === id));
      };
      return { kids: [h('div', { class: 'kopf' }, name, art, farben.el), h('div', { class: 'textzeile' }, text, tat), acht], neu };
    }
    function titanTeil() {
      const p = P(), genau = id => { const T = TD.TITANEN[id], n = p.titanen[id], kann = M.hat(p, T.a) && M.hat(p, T.b); ui.dialog(n || kann ? T.name : 'Unbekannt', [h('div', { class: 'grossbild', style: '--z:' + T.farbe }, U.bild('tower', id, 1, null, 112, n ? '' : 'umriss')), h('p', null, n ? T.desc : 'Verbinde beide Türme auf Stufe 4, dann verschmelzen sie.')]); };
      const reihe = h('div', { class: 'streifen titanreihe', 'data-rollt': true }, h('div', { class: 'schiene' }, TD.TITAN_ORDER.map(id => { const T = TD.TITANEN[id], n = p.titanen[id], kann = M.hat(p, T.a) && M.hat(p, T.b); return knopf('titan1' + (n ? '' : ' zu'), () => genau(id), { style: '--z:' + T.farbe, 'aria-label': n || kann ? T.name : 'Unbekannt' }, U.bild('tower', id, 1, null, 92, n ? '' : 'umriss'), h('b', null, n || kann ? T.name : '???'), h('span', { class: 'formel' }, [T.a, T.b].map((k, i) => [i ? h('i', null, '+') : null, M.hat(p, k) ? U.bild('tower', k, 4, 'a', 38) : icon('schloss')]))); })));
      return { kids: [reihe], neu() {} };
    }

    const SEITE = {
      heim() {
        const p = P(), k = S.kampf, nr = M.naechstes(p), frei = M.sterneFrei(p), kaufbar = TD.ABILITY_ORDER.some(id => M.kraftPreis(id, M.kraftStufe(p, id)) <= frei);
        ui.farben(k ? k.sektor : TD.LEVEL[nr - 1].sektor); V().zeig({ ort: 'aussen', blick: 'heim' });
        const q = k && k.level ? TD.LEVEL[k.level - 1] : null;
        V().vorrat([TD.levelMap(nr)]);
        zeigen('heim', freiraum({ tap: () => V().tippen() }), h('h1', { class: 'marke' }, 'Sternwall'), h('div', { class: 'luecke durch' }),
          k && knopf('knopf haupt gross', () => app.fortsetzen(), null, icon('spielen'), h('span', null, 'Weiterspielen', h('small', null, (q ? q.name : (k.jagd ? 'Bossjagd ' : 'Endlos ') + TD.SECTORS[k.sektor].name) + (k.save ? ', Welle ' + Math.max(1, k.save.wave || 1) : '')))),
          knopf(k ? 'knopf gross' : 'knopf haupt gross', () => geh('kampagne'), null, icon(k ? 'karte' : 'spielen'), h('span', null, k ? 'Kampagne' : 'Spielen', h('small', null, M.fertig(p) ? M.sterne(p) + ' von ' + TD.LEVEL.length * 9 + ' Sternen' : 'Level ' + nr + ': ' + TD.LEVEL[nr - 1].name))),
          h('div', { class: 'kacheln' },
            TD.endlosOpts && knopf('kachel', () => TD.SECTOR_ORDER.some(s => M.endlosOffen(p, s)) ? geh('endlos') : ui.toast('Endlos öffnet sich nach Level 1'), null, icon('endlos'), 'Endlos'),
            knopf('kachel' + (M.hangarNeu(p) ? ' neu' : ''), () => geh('tuerme'), null, icon('turm'), 'Hangar'),
            knopf('kachel' + (kaufbar ? ' neu' : ''), () => geh('kraefte'), null, icon('orbital'), 'Kräfte'),
            knopf('kachel' + (M.erfolgeBereit(p).length ? ' neu' : ''), () => geh('erfolge'), null, icon('pokal'), 'Erfolge'),
            knopf('kachel', () => einstellungen(), null, icon('regler'), 'Optionen')));
      },

      // Levelauswahl: Die Welt ist die Bühne, unten nur eine flache Leiste. Über die Welt wischen blättert.
      kampagne(d) {
        const p = P(); d = Object.assign({ nr: M.naechstes(p), stufe: 0 }, d); if (!M.stufeOffen(p, d.nr, d.stufe)) d.stufe = 0; const alt = form && form.art === 'kampagne' ? form.d : null, q = TD.LEVEL[d.nr - 1], auf = M.levelOffen(p, d.nr), richt = alt && d.nr < alt.nr ? -1 : 1, n = TD.LEVEL.length; daten = d;
        if (!alt) {
          const um = o => { clearTimeout(losUhr); SEITE.kampagne(Object.assign({}, daten, o)); }, F = { art: 'kampagne', name: tauscher('h1'), sterne: h('span', { class: 'sternreihe' }), neu: tauscher('div', 'neuturm') };
          F.weg = streifen('weg', TD.LEVEL.map((l, i) => { const nr = i + 1, o = M.levelOffen(p, nr), st = M.sterneVon(p, nr, 0); return { id: nr, name: 'Level ' + nr + ': ' + l.name, cls: (o ? '' : 'zu') + (l.boss ? ' boss' : ''), style: `--x:${TD.SECTORS[l.sektor].farbe.a}`, kids: [o ? l.boss ? icon('boss') : h('b', null, String(nr)) : icon('schloss'), h('span', { class: 'pips' }, [0, 1, 2].map(k => h('i', { class: k < st ? 'an' : '' })))] }; }), nr => um({ nr }));
          F.stufe = pille(() => { const { nr, stufe } = daten; if (M.stufeOffen(p, nr, (stufe + 1) % 3)) return um({ stufe: (stufe + 1) % 3 }); if (stufe) return um({ stufe: 0 }); U.ruckeln(F.stufe.el); ui.toast('Gewinne zuerst auf ' + TD.STUFEN[stufe].name); });
          F.los = losKnopf(); zeigen('kampagne', freiraum({ wisch: r => { const nr = daten.nr + r; if (nr < 1 || nr > n) return U.ruckeln(F.weg.el); um({ nr }); } }), F.neu, h('div', { class: 'leiste' }, h('div', { class: 'kopf' }, F.name, F.sterne, bord()), F.weg.el, h('div', { class: 'fuss' }, pfeilKnopf(), F.stufe.el, F.los.el))); form = F;
        }
        const F = form; F.d = d; ui.farben(q.sektor); V().zeig({ ort: 'feld', map: TD.levelMap(d.nr), seite: richt }); V().vorrat([d.nr + richt, d.nr - richt].filter(i => i >= 1 && i <= n).map(TD.levelMap));
        tausch(F.name, q.name, richt); if (!alt || alt.nr !== d.nr || alt.stufe !== d.stufe) { F.sterne.replaceChildren(sterne(M.sterneVon(p, d.nr, d.stufe))); huepfen(F.sterne); } F.weg.setz(d.nr, !alt);
        const k = q.frei && !M.hat(p, q.frei) ? q.frei : null; tausch(F.neu, k ? h('span', { class: 'chip' }, U.bild('tower', k, 1, null, 46), h('span', null, h('small', null, 'Neuer Turm'), h('b', null, TD.TOWERS[k].name))) : '', richt, k || '-');
        F.stufe.setz(TD.STUFEN[d.stufe].name, d.stufe, 3, [1, 2].find(i => !M.stufeOffen(p, d.nr, i)) || 3, alt && d.stufe < alt.stufe ? -1 : 1);
        F.los.setz(auf, 'Level ' + (d.nr - 1), auf ? () => kampfLos({ level: d.nr, stufe: d.stufe }) : () => { U.ruckeln(F.los.el); ui.toast('Schaffe zuerst Level ' + (d.nr - 1)); });
      },

      // Endlos und Bossjagd: dieselbe Leiste, statt der Nummern acht Planeten
      endlos(d) {
        const p = P(), alt = form && form.art === 'endlos' ? form.d : null, jagd = !!(d && d.jagd), offen = (s, j) => (j == null ? jagd : j) ? M.jagdOffen(p, s) : M.endlosOffen(p, s); d = Object.assign({ sektor: TD.SECTOR_ORDER.find(s => offen(s)) || TD.SECTOR_ORDER[0] }, d, { jagd }); daten = d;
        const nr = TD.SECTOR_ORDER.indexOf(d.sektor), auf = offen(d.sektor), r = p.endlos[d.sektor], n = TD.SECTOR_ORDER.length, richt = alt && nr < TD.SECTOR_ORDER.indexOf(alt.sektor) ? -1 : 1, karte = i => TD.endlosOpts(TD.SECTOR_ORDER[i], 1).map;
        if (!alt) {
          const um = o => { clearTimeout(losUhr); SEITE.endlos(Object.assign({}, daten, o)); }, F = { art: 'endlos', name: tauscher('h1'), stand: tauscher('span', 'stand') };
          F.weg = streifen('weg welten', TD.SECTOR_ORDER.map(s => { const f = TD.SECTORS[s].farbe; return { id: s, name: TD.SECTORS[s].name, style: `--x:${f.a};--y:${f.f}`, kids: [h('i', { class: 'planet' }), icon('schloss')] }; }), sektor => um({ sektor }));
          F.stufe = pille(() => um({ jagd: !daten.jagd })); F.los = losKnopf();
          zeigen('endlos', freiraum({ wisch: r => { const i = TD.SECTOR_ORDER.indexOf(daten.sektor) + r; if (i < 0 || i >= n) return U.ruckeln(F.weg.el); um({ sektor: TD.SECTOR_ORDER[i] }); } }), h('div', { class: 'leiste' }, h('div', { class: 'kopf' }, F.name, F.stand, bord()), F.weg.el, h('div', { class: 'fuss' }, pfeilKnopf(), F.stufe.el, F.los.el))); form = F;
        }
        const F = form, erst = 'Level ' + (jagd ? TD.JAGD_AB : TD.ENDLOS_AB)[d.sektor]; F.d = d; for (const s of TD.SECTOR_ORDER) F.weg.T.get(s).classList.toggle('zu', !offen(s));
        ui.farben(d.sektor); V().zeig({ ort: 'feld', map: karte(nr), seite: richt }); V().vorrat([nr + richt, nr - richt].filter(i => i >= 0 && i < n).map(karte)); tausch(F.name, TD.SECTORS[d.sektor].name, richt); F.weg.setz(d.sektor, !alt);
        const pok = M.pokale(p, d.sektor); tausch(F.stand, jagd ? h('span', { class: 'pokale' }, TD.JAGD_POKALE.map((a, i) => h('span', { class: i < pok ? 'an' : '' }, icon('pokal')))) : r ? [icon('pokal'), 'Welle ' + r.welle] : '', richt, d.sektor + jagd);
        F.stufe.setz(jagd ? 'Bossjagd' : 'Endlos', +jagd, 2, 9, jagd ? 1 : -1); F.los.setz(auf, erst, auf ? () => kampfLos({ sektor: d.sektor, jagd }) : () => { U.ruckeln(F.los.el); ui.toast('Öffnet sich nach ' + erst); });
      },
      erfolge() {
        const p = P(), reif = M.erfolgeBereit(p), auf = M.hangarOffen(p); V().zeig({ ort: 'aussen', blick: 'weit' });
        const holen = L => { const G = {}; for (const id of L) for (let q; (q = M.erfolgHolen(p, id));) { G[q.id] = G[q.id] || { n: 0, neu: false }; G[q.id].n += q.n; G[q.id].neu = G[q.id].neu || q.neu; } S.touch(); const y = seite.querySelector('.roll').scrollTop; SEITE.erfolge(); ui.messen(); seite.querySelector('.roll').scrollTop = y; ui.dialog('Belohnung', h('div', { class: 'beute' }, Object.keys(G).map(id => beuteKarte(id, G[id].n, G[id].neu)))); };
        const L = TD.ERFOLG_ORDER.map(id => [id, M.erfolg(p, id)]).sort((a, b) => b[1].bereit - a[1].bereit || a[1].fertig - b[1].fertig);
        zeigen('liste', freiraum(), h('div', { class: 'leiste' }, h('div', { class: 'kopf' }, h('h1', null, 'Erfolge'), h('span', { class: 'stand' }, icon('pokal'), TD.ERFOLG_ORDER.reduce((n, id) => n + M.erfolg(p, id).geholt, 0) + ' von ' + TD.ERFOLG_ORDER.length * 3)),
          h('div', { class: 'erfolgliste roll', 'data-rollt': true }, L.map(([id, q]) => { const E = TD.ERFOLGE[id], m = TD.MODULE[q.modul]; return knopf('erfolg' + (q.bereit && auf ? ' reif' : '') + (q.fertig ? ' fertig' : ''), () => q.bereit ? auf ? holen([id]) : ui.toast('Belohnungen gibt es nach Level 3') : null, { 'aria-label': E.name },
            h('span', { class: 'pokale' }, [0, 1, 2].map(i => h('span', { class: i < q.geholt ? 'an' : '' }, icon('pokal')))), h('p', null, h('b', null, E.name), q.text, h('span', { class: 'balken' }, h('i', { style: `transform:scaleX(${Math.min(1, q.wert / q.ziel).toFixed(3)})` }))),
            h('small', null, q.fertig ? 'Fertig' : q.bereit && auf ? 'Abholen' : kurz(Math.min(q.wert, q.ziel)) + ' / ' + kurz(q.ziel), !q.fertig && h('span', { class: 'lohn', style: '--z:' + TD.KLASSEN[m.klasse].farbe }, q.lohn + '×', icon(q.modul)))); })),
          h('div', { class: 'fuss' }, pfeilKnopf(), reif.length > 0 && auf && knopf('knopf haupt gross', () => holen(reif), null, reif.length > 1 ? 'Alle abholen' : 'Abholen'))));
      },

      /* Hangar: Alle Türme stehen auf einer Drehbühne. Der Finger dreht sie, die Leiste unten bleibt gleich groß. Drei Reiter: Türme, Module, Titanen. */
      tuerme(d) {
        const p = P(), auf = M.hangarOffen(p), alt = form && form.art === 'tuerme' ? form.d : null; d = Object.assign({ teil: 'tuerme', kind: p.deck[0], modul: null }, d); if (d.teil === 'module' && !auf) d.teil = 'tuerme'; daten = d; const um = o => SEITE.tuerme(Object.assign({}, daten, o));
        const gabe = M.hangarGeschenk(p); if (gabe) { S.touch(); setTimeout(() => app.screen === 'tuerme' && ui.dialog('Der Hangar ist offen', [h('div', { class: 'beute' }, gabe.map(([id, n]) => beuteKarte(id, n))), h('p', null, 'Module machen deine Türme stärker. Eins wirkt in allen Türmen seiner Farbe zugleich.'), h('div', { class: 'fuss' }, knopf('knopf haupt gross', () => ui.dialogWeg(), null, 'Ansehen'))]), 300); }
        if (!alt) {
          const F = { art: 'tuerme', mitte: h('div', { class: 'mitte1' }), chip: tauscher('div', 'neuturm rechts') };
          F.teile = streifen('reiter', [{ id: 'tuerme', name: 'Türme', kids: 'Türme' }, { id: 'module', name: 'Module', kids: 'Module', cls: auf ? '' : 'zu' }, { id: 'titanen', name: 'Titanen', kids: 'Titanen' }], teil => teil === 'module' && !auf ? ui.toast('Module gibt es nach Level 3') : um({ teil }));
          const zuTurm = k => { if (k && k !== daten.kind) um({ kind: k, teil: daten.teil === 'titanen' ? 'tuerme' : daten.teil }); };
          zeigen('hangar', freiraum({ zug: dx => zuTurm(V().ringZiehen(dx)), los: () => zuTurm(V().ringLos()), tap: e => { const k = V().hallenTreffer(e.clientX, e.clientY); if (!k) return ui.zurueck(); if (k !== daten.kind) zuTurm(k); else if (daten.teil === 'tuerme' && M.hat(p, k)) wege(k); } }), F.chip, h('div', { class: 'leiste' }, F.mitte, h('div', { class: 'fuss' }, pfeilKnopf(), F.teile.el))); form = F;
        }
        const F = form, kl = TD.klasseVon(d.kind), kerne = k => { const q = p.turm[k] || { mod: [] }; return [0, 1, 2].filter(i => M.platzFrei(p, k, 'modul', i)).map(i => q.mod[i] && p.modul[q.mod[i]] ? TD.SELTEN[p.modul[q.mod[i]].r].farbe : null); };
        V().zeig({ ort: 'halle', blick: 'turm', wahl: d.kind, tuerme: TD.TOWER_ORDER.map(k => { const da = M.hat(p, k); return { k, frei: da, lvl: 2, branch: null, opt: da ? M.optik(p, k) : 0, kerne: da && auf ? kerne(k) : [], ruft: da && auf && (M.talentOffen(p, k) || M.modulLeer(p, k)), matt: d.teil === 'module' && TD.klasseVon(k) !== kl }; }) });
        F.d = d; F.teile.setz(d.teil, !alt); F.teile.T.get('module').classList.toggle('neu', auf && d.teil !== 'module' && M.steigbar(p).length > 0);
        if (!alt || alt.teil !== d.teil) { F.t = { tuerme: turmTeil, module: modulTeil, titanen: titanTeil }[d.teil](um); const vor = ['tuerme', 'module', 'titanen']; F.mitte.style.setProperty('--d', alt && vor.indexOf(d.teil) < vor.indexOf(alt.teil) ? -1 : 1); F.mitte.replaceChildren(...F.t.kids); F.mitte.classList.remove('neu1'); void F.mitte.offsetWidth; if (alt) F.mitte.classList.add('neu1'); }
        const nr = TD.TOWER_ORDER.indexOf(d.kind), an = alt ? TD.TOWER_ORDER.indexOf(alt.kind) : nr; let richt = nr < an ? -1 : 1; if (Math.abs(nr - an) > TD.TOWER_ORDER.length / 2) richt = -richt; F.t.neu(d, richt, !alt || alt.teil !== d.teil);
        const leer = auf && d.teil === 'tuerme' ? M.bestuecken(p, true) : 0; tausch(F.chip, leer > 0 ? knopf('chip tippt', () => { M.bestuecken(p); S.touch(); um({}); V().halle('impuls', daten.kind, TD.KLASSEN[TD.klasseVon(daten.kind)].farbe); ui.toast('Alle Türme bestückt', 'gold'); }, null, icon('haken2'), 'Alle bestücken') : '', 1, leer > 0 ? 'ja' : '-');
      },

      // Superkräfte: Symbolreihe, ein Satz, ein Knopf. Der Kreuzer zeigt die passende Anlage.
      kraefte(d) {
        const p = P(), alt = form && form.art === 'kraefte' ? form.d : null; d = Object.assign({ id: p.kraft.wahl[0] }, d); daten = d; const n = M.kraftStufe(p, d.id), A = TD.ABILITIES[d.id], pr = M.kraftPreis(d.id, n), frei = M.sterneFrei(p), an = p.kraft.wahl.includes(d.id), um = o => SEITE.kraefte(Object.assign({}, daten, o)), O = TD.ABILITY_ORDER, richt = alt && O.indexOf(d.id) < O.indexOf(alt.id) ? -1 : 1;
        if (!alt) {
          const F = { art: 'kraefte', name: tauscher('h1'), stufe: tauscher('span', 'stand2'), geld: tauscher('span', 'stand'), text: tauscher('div', 'satz'), taten: h('div', { class: 'taten1' }) };
          F.reihe = streifen('kraftreihe', O.map(id => ({ id, name: TD.ABILITIES[id].name, kids: [icon(id), icon('haken')] })), id => um({ id }));
          zeigen('kraefte', freiraum({ wisch: r => { const i = O.indexOf(daten.id) + r; if (i < 0 || i >= O.length) return U.ruckeln(F.reihe.el); um({ id: O[i] }); } }), h('div', { class: 'leiste' }, h('div', { class: 'kopf' }, F.name, F.stufe, F.geld), F.text, F.reihe.el, h('div', { class: 'fuss' }, pfeilKnopf(), F.taten))); form = F;
        }
        const F = form; F.d = d; V().zeig({ ort: 'aussen', blick: 'dock', kraft: A.teil }); tausch(F.name, A.name, richt); tausch(F.stufe, h('span', { class: 'punkte' }, [1, 2, 3].map(i => h('i', { class: i <= n ? 'an' : '' }))), richt, d.id + n); tausch(F.geld, [icon('stern'), String(frei)], 1, String(frei));
        const naechste = n === 1 ? A.stufe2[0] : n === 2 ? A.stufe3[0] : null; tausch(F.text, h('p', null, n ? TD.kraft(d.id, n).desc : A.desc, naechste && h('em', null, ' Nächste Stufe: ' + naechste)), richt, d.id + n);
        for (const id of O) { const b = F.reihe.T.get(id); b.classList.toggle('dabei', p.kraft.wahl.includes(id)); b.classList.toggle('zu', !M.kraftStufe(p, id)); } F.reihe.setz(d.id, !alt);
        F.taten.replaceChildren(...[
          n > 0 && knopf('knopf gross' + (an ? ' drin' : ''), () => { if (an) return ui.toast('Schon an Bord'); ui.dialog('Welche Kraft bleibt zu Hause?', h('div', { class: 'reihe5' }, p.kraft.wahl.map(id => knopf('fach gross kraftfach', () => { M.kraftWaehlen(p, d.id, id); S.touch(); ui.dialogWeg(); um({}); }, null, icon(id), h('span', null, TD.ABILITIES[id].name))))); }, null, an ? [icon('haken2'), 'An Bord'] : 'Mitnehmen'),
          pr < Infinity && knopf('knopf gross' + (pr <= frei ? ' haupt' : ''), e => { if (!M.kraftKaufen(p, d.id)) { U.ruckeln(e.currentTarget); return ui.toast('Dafür fehlen noch ' + (pr - frei) + ' Sterne', 'nein'); } S.touch(); um({}); V().zeig({ ort: 'aussen', blick: 'dock', kraft: A.teil, puls: true }); ui.toast(n ? A.name + ' verbessert' : A.name + ' freigeschaltet', 'gold'); }, { 'aria-disabled': String(pr > frei) }, h('span', { class: 'preisstern' }, n ? 'Verbessern' : 'Freischalten', icon('stern'), String(pr)))].filter(Boolean));
      },

      bericht() {
        const b = app.bericht; if (!b) return app.go('heim'); const k = b.kampf, q = k.level && TD.LEVEL[k.level - 1]; ui.farben(k.sektor); V().zeig({ ort: 'aussen', blick: 'heim' }); pfad.length = 0;
        const weiter = b.sieg && k.level && k.level < TD.LEVEL.length, neues = [], ende = b.sieg && k.level === TD.LEVEL.length;
        if (ende) neues.push(h('div', { class: 'fundstueck klein gold' }, icon('stern'), h('p', null, h('small', null, 'Kampagne geschafft'), h('b', null, 'Das Nest ist zerstört'), k.stufe < 2 ? 'Auf ' + TD.STUFEN[k.stufe + 1].name + ' wartet er mit neuer Kraft.' : 'Mehr geht nicht.')));
        if (b.frei) neues.push(h('div', { class: 'fundstueck' }, U.bild('tower', b.frei, 2, null, 84), h('p', null, h('small', null, 'Neuer Turm'), h('b', null, TD.TOWERS[b.frei].name))));
        for (const id of b.titanNeu) neues.push(h('div', { class: 'fundstueck', style: '--z:' + TD.TITANEN[id].farbe }, U.bild('tower', id, 1, null, 84), h('p', null, h('small', null, 'Titan entdeckt'), h('b', null, TD.TITANEN[id].name))));
        if (b.orte.length) neues.push(h('div', { class: 'fundstueck klein' }, icon('endlos'), h('p', null, h('small', null, 'Endlos geöffnet'), h('b', null, b.orte.map(s => TD.SECTORS[s].name).join(', ')))));
        if (b.hangar) neues.push(h('div', { class: 'fundstueck klein' }, icon('turm'), h('p', null, h('small', null, 'Neu'), h('b', null, 'Der Hangar ist offen'))));
        if (b.jagden.length) neues.push(h('div', { class: 'fundstueck klein' }, icon('pokal'), h('p', null, h('small', null, 'Bossjagd geöffnet'), h('b', null, b.jagden.map(s => TD.SECTORS[s].name).join(', ')))));
        for (const id of b.erfolge) neues.push(h('div', { class: 'fundstueck klein gold' }, icon('pokal'), h('p', null, h('small', null, 'Erfolg geschafft'), h('b', null, TD.ERFOLGE[id].name))));
        if (b.beute.length) neues.push(h('div', { class: 'beute' }, b.beute.map(q => beuteKarte(q.id, q.n, q.neu))));
        const auf = b.raenge.filter(q => q.nach > q.vor); if (auf.length && M.hangarOffen(P())) neues.push(h('div', { class: 'aufstiege' }, auf.map(q => h('div', null, U.bild('tower', q.kind, 2, null, 46), h('p', null, h('b', null, 'Rang ' + q.nach), TD.leiterText(q.nach))))));
        const hangar = M.hangarNeu(P());
        if (weiter) V().vorrat([TD.levelMap(k.level + 1)]);
        zeigen('bericht ' + (b.sieg ? 'sieg' : 'aus'), freiraum(), h('div', { class: 'leiste' },
          h('div', { class: 'titel mitte' }, h('small', null, q ? q.name + ', ' + TD.STUFEN[k.stufe].name : (k.jagd ? 'Bossjagd, ' : 'Endlos, ') + TD.SECTORS[k.sektor].name), h('h1', null, k.jagd && !b.sieg ? b.welle + ' von ' + b.wellen + ' Bosswellen' : ende ? 'Der Schwarm ist besiegt' : b.sieg ? 'Gewonnen' : k.level ? 'Der Kern ist gefallen' : 'Welle ' + b.welle), k.jagd ? h('span', { class: 'pokale gross' }, [0, 1, 2].map(i => h('span', { class: i < b.pokale ? 'an' : '' }, icon('pokal')))) : b.sieg ? sterne(b.sterne, 'gross') : h('p', null, k.level ? `Bis Welle ${b.welle} von ${b.wellen}` : b.rekord ? 'Neuer Rekord' + (b.alt ? ', vorher ' + b.alt : '') : b.alt ? 'Dein Rekord: Welle ' + b.alt : '')),
          h('dl', { class: 'werte breit' }, [['Besiegt', kurz(b.besiegt)], ['Zeit', dauer(b.zeit)], ['Längste Kette', String(b.kette || 0)], ['Titanen', String(b.titanen.length)]].map(([n, w]) => h('div', null, h('dt', null, n), h('dd', null, w)))), h('div', { class: 'neuliste', 'data-rollt': true }, neues),
          h('div', { class: 'fuss' }, pfeilKnopf(), hangar && knopf('rund hangar neu', () => { pfad.push(['heim']); app.go('tuerme'); }, { 'aria-label': 'Zum Hangar' }, icon('turm')), knopf('knopf gross' + (weiter ? '' : ' haupt'), () => kampfFrage(app.nochmal), null, 'Nochmal'), weiter && knopf('knopf haupt gross', () => app.go('kampagne', { nr: k.level + 1 }), null, 'Weiter'))));
      }
    };
    // Ein angefangener Kampf ginge verloren
    function kampfFrage(los) { if (!S.kampf) return los(); ui.dialog('Neuen Kampf starten?', [h('p', null, 'Dein angefangener Kampf geht dabei verloren.'), h('div', { class: 'fuss' }, knopf('knopf gross', () => dialogZu(), null, 'Abbrechen'), knopf('knopf haupt gross', () => { ui.dialogWeg(); los(); }, null, 'Neu starten'))]); }

    ui.frisch = function () { ui.dialogWeg(); unter = null; form = null; if (SEITE[app.screen]) { SEITE[app.screen](daten); ui.messen(); } };
    ui.show = function (screen, d) {
      ui.dialogWeg(); unter = null; form = null; daten = d || null; if (screen === 'heim') pfad.length = 0; hud.el.hidden = screen !== 'kampf'; seite.hidden = screen === 'kampf'; seite.style.cssText = ''; seite['$--lh'] = null; clearTimeout(losUhr);
      if (screen === 'kampf') hud.start(); else { SEITE[screen](d); seite.classList.remove('rein'); void seite.offsetWidth; seite.classList.add('rein'); } ui.messen();
    };

    /* ---------- Einstellungen, Pause ---------- */
    const wahlZeile = (name, feld, L) => h('div', { class: 'einstellung' }, h('span', null, name), stufenWahl(L.map(([id, n]) => ({ id, name: n })), S.data.settings[feld], v => { app.setting(feld, v); }));
    let offeneTafel = null;
    const regler = () => [wahlZeile('Tempo', 'speed', [[1, 'Normal'], [1.5, '1,5×'], [2, '2×']]), wahlZeile('Daumen', 'links', [[false, 'Rechts'], [true, 'Links']]), wahlZeile('Effekte', 'effekte', [['voll', 'Voll'], ['ruhig', 'Ruhig']]), wahlZeile('Grafik', 'quality', [['auto', 'Automatisch'], ['hoch', 'Hoch'], ['niedrig', 'Sparsam']]), messwerte];
    // Echte Werte dieses Geräts: gezeichnete Bildpunkte und Bilder je Sekunde
    const messwerte = h('p', { class: 'messwerte' }); let messUhr = 0;
    function messZeigen(dt) { if ((messUhr += dt) < 0.4 || !messwerte.isConnected) return; messUhr = 0; const q = V().stats; put(messwerte, `Schärfe ${q.breite} × ${q.hoehe} Punkte, zuletzt ${Math.round(app.game ? kampfBilder || q.fps : q.fps)} Bilder je Sekunde`); }
    let kampfBilder = 0;
    function einstellungen() { offeneTafel = einstellungen; ui.dialog('Optionen', [regler(), knopf('knopf', sicherung, null, 'Fortschritt sichern')], () => { offeneTafel = null; }); }
    function sicherung() {
      const code = S.code(), feld = h('textarea', { rows: 3, placeholder: 'Code hier einfügen', 'aria-label': 'Sicherungscode', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });
      ui.dialog('Fortschritt sichern', [h('p', null, 'Kopier den Code in deine Notizen. Auf einem anderen Handy fügst du ihn hier wieder ein.'),
        knopf('knopf haupt', async e => { let ok = false; try { await navigator.clipboard.writeText(code); ok = true; } catch (x) { feld.value = code; feld.select(); try { ok = document.execCommand('copy'); } catch (y) { /* von Hand */ } } ui.toast(ok ? 'Code kopiert' : 'Kopier den markierten Text von Hand', ok ? 'gold' : 'nein', 3000); }, null, 'Code kopieren'), feld,
        knopf('knopf', () => { if (S.einspielen(feld.value)) { ui.dialogWeg(); ui.show('heim'); ui.toast('Fortschritt geladen', 'gold'); } else ui.toast('Der Code stimmt nicht. Kopier ihn vollständig.', 'nein', 3000); }, null, 'Code laden')], einstellungen);
    }
    ui.settingsGeaendert = function () { if (offeneTafel && dialog) { const y = schicht.firstChild.scrollTop; offeneTafel(); schicht.firstChild.scrollTop = y; } hud.neu(); ui.messen(); };
    ui.pause = function () {
      const g = app.game, jagd = S.kampf && S.kampf.jagd, zaehlt = (g.endlos || jagd) && M.geschafft(g) > 0, zaehltText = jagd ? 'Geschaffte Bosswellen und Beute zählen.' : 'Geschaffte Wellen und Beute zählen.'; offeneTafel = ui.pause; const hat = Object.keys(g.funde).filter(id => TD.FUNDE[id]);
      ui.dialog('Pause', [hat.length > 0 && h('div', { class: 'setliste' }, hat.map(id => { const F = TD.FUNDE[id]; return h('div', { style: '--z:' + TD.FUND_ARTEN[F.art].farbe }, icon('geschenk'), h('p', null, h('b', null, F.name), h('span', { class: 'an' }, F.desc))); })), regler(),
        h('div', { class: 'fuss' }, knopf('knopf', () => frage('Kampf beenden?', zaehlt ? zaehltText : 'Dieser Kampf wird nicht gewertet.', 'Beenden', () => app.aufgeben()), null, 'Beenden'), knopf('knopf', () => frage('Von vorn beginnen?', zaehlt ? zaehltText : 'Der jetzige Kampf wird nicht gewertet.', 'Neu starten', () => { ui.dialogWeg(); app.nochmal(); }), null, 'Neu starten')),
        knopf('knopf haupt gross haftet', () => dialogZu(), null, 'Weiter')], () => { offeneTafel = null; app.weiter(); });
    };
    const frage = (t, text, ja, fn) => { offeneTafel = null; ui.dialog(t, [h('p', null, text), h('div', { class: 'fuss' }, knopf('knopf gross', () => dialogZu(), null, 'Zurück'), knopf('knopf rot gross', fn, null, ja))], ui.pause); };

    /* ---------- Verbindung zum Ablauf ---------- */
    ui.messen = function () {
      const W = root.innerWidth, H = root.innerHeight, quer = W > H * 1.05 && H < 560; document.documentElement.classList.toggle('quer', quer);
      if (app.screen === 'kampf') return hud.messen(W, H, quer); const b = seite.querySelector('.leiste, .blatt, .kacheln'); if (!b) return; const r = { top: b.offsetTop, left: b.offsetLeft }; stil(seite, '--lh', Math.round(H - r.top) + 'px');
      if (quer) V().setInsets(8, app.screen === 'heim' ? 0 : W - r.left, 8, 0); else V().setInsets(app.screen === 'heim' ? H * 0.12 : 30, 6, Math.min(H * 0.72, H - r.top + (app.screen === 'heim' ? 150 : 8)), 6);
    };
    ui.vorBild = dt => hud.vorBild(dt);
    ui.tick = function (dt) { if (app.screen === 'kampf') { hud.tick(dt); if (!app.paused) kampfBilder = V().stats.fps; } messZeigen(dt); bilderMalen(app.screen === 'kampf' && !app.paused ? 1.5 : 7); };
    ui.zeitlupe = sicht => hud.zeitlupe(sicht); ui.loslassen = () => hud.loslassen(); ui.kampfEndet = () => hud.ende(); ui.onEvents = ev => hud.onEvents(ev); ui.dialogOffen = () => !!dialog;
    return ui;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
