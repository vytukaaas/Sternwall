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
    muell: svg(`<path d="M5 7h14M9.5 7V4.5h5V7M7 7l1 12.5h8L17 7M10.5 10.5v5.5M13.5 10.5v5.5" ${L}/>`)
  };
  const icon = (id, cls) => h('span', { class: 'zeichen' + (cls ? ' ' + cls : ''), svg: ICON[id] });
  const sterne = (n, cls) => h('span', { class: 'sterne' + (cls ? ' ' + cls : ''), 'aria-label': n + ' von 3 Sternen' }, [0, 1, 2].map(i => icon('stern', i < n ? 'an' : '')));

  /* ---------- Turmwerte ---------- */
  const WERTE = {
    dmg: s => ['Schaden', zahl(s.dmg) + (s.multi > 1 ? ' ×' + s.multi : '')], dps: s => ['Schaden/s', zahl(s.dps) + (s.beams > 1 ? ' ×' + s.beams : '')], dpsMax: s => ['Aufgeheizt', zahl(s.dpsMax)], rate: s => ['Schuss/s', zahl(s.rate)],
    range: s => ['Reichweite', s.range > 50 ? 'überall' : nf[1].format(s.range)], splash: s => ['Umkreis', nf[2].format(s.splash)], chain: s => ['Sprünge', String(s.chain)], slow: s => ['Bremst', pct(s.slow)], haste: s => ['Tempo', '+' + pct(s.haste)],
    drohnen: s => ['Drohnen', String(s.drohnen)], vorrat: s => ['Minen', String(s.vorrat)], sog: s => ['Sog', nf[1].format(s.sog)], dauer: s => ['Hält', nf[1].format(s.dauer) + ' s'], proSek: s => ['Schaden/s', zahl(s.dmg * s.rate)], burn: s => ['Brennt nach', pct(s.burn)]
  };
  const SPALTEN = { puls: ['dmg', 'rate', 'range'], moerser: ['dmg', 'splash', 'range'], anker: ['slow', 'range'], nova: ['dmg', 'rate', 'range'], laser: ['dps', 'dpsMax', 'range'], rakete: ['dmg', 'rate', 'range'], tesla: ['dmg', 'chain', 'range'], relais: ['haste', 'range'], brenner: ['proSek', 'range', 'burn'], hangar: ['dmg', 'drohnen', 'range'], miner: ['dmg', 'vorrat', 'range'], gravi: ['sog', 'dauer', 'range'] };
  const werte = (kind, s) => (SPALTEN[kind] || ['dmg', 'rate', 'range']).filter(k => s[k] || k === 'proSek').map(k => WERTE[k](s));
  const werteZeile = (kind, s) => h('dl', { class: 'werte' }, werte(kind, s).map(([n, w]) => h('div', null, h('dt', null, n), h('dd', null, w))));
  const knopf = (cls, tap, attrs, ...kids) => h('button', Object.assign({ type: 'button', class: cls, onclick: tap }, attrs), kids);
  Object.assign(U, { h, put, flag, stil, nf, zahl, kurz, pct, dauer, icon, sterne, werte, werteZeile, knopf, ruckeln: el => { el.classList.remove('ruckelt'); void el.offsetWidth; el.classList.add('ruckelt'); } });

  TD.createUI = function (app) {
    const S = TD.Save, M = TD.Meta, ui = {}, wurzel = document.getElementById('ui'), V = () => app.view, P = () => S.p;
    const ruhig = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- Vorschaubilder: nach und nach gerendert, damit nichts hakt ---------- */
    const fertig = new Map(), offen = []; let bilderAb = 0, sektorId = 'aurora';
    U.bild = function (art, id, lvl, branch, px, cls) {
      const img = h('img', { alt: '', draggable: 'false', class: 'bild' + (cls ? ' ' + cls : ''), width: px, height: px }), rein = Math.round((px <= 48 ? 48 : px <= 72 ? 72 : 112) * Math.min(2, root.devicePixelRatio || 1));
      const a = [art, id, lvl || 1, branch || null, rein], key = (art === 'enemy' ? sektorId : '') + a.join('/');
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
    ui.farben = function (id) { sektorId = id; const f = TD.SECTORS[id].farbe, s = document.documentElement.style; for (const k in f) s.setProperty('--' + k, f[k]); V().sektor(id); };
    let meldeUhr = 0;
    ui.vorzeichnen = an => { if (an && !meldung.classList.contains('da')) { meldung.textContent = 'Welle geschafft 1234567890'; meldung.classList.add('probe'); } else meldung.classList.remove('probe'); };
    ui.toast = function (text, art, ms) { meldung.textContent = text; meldung.className = 'meldung da' + (art ? ' ' + art : ''); clearTimeout(meldeUhr); meldeUhr = setTimeout(() => meldung.classList.remove('da'), ms || 2000); };
    let vorhangLauf = 0;
    ui.vorhang = function (name, sub, fn) {
      const nr = ++vorhangLauf; put(vorhang.firstChild, name || ''); put(vorhang.lastChild, sub || ''); vorhang.classList.add('zu');
      setTimeout(() => { try { fn(); } finally { setTimeout(() => { if (nr === vorhangLauf) vorhang.classList.remove('zu'); }, name ? 700 : 80); } }, ruhig ? 40 : 230);
    };

    /* ---------- Dialog: liegt unten, daneben tippen schließt ---------- */
    let dialog = null; // { zu: was beim Schließen passiert }
    ui.dialog = function (titel, inhalt, zu) {
      dialog = { zu }; schicht.replaceChildren(h('section', { class: 'tafel', role: 'dialog', 'aria-label': titel, 'data-rollt': true }, titel && h('h2', null, titel), inhalt)); schicht.hidden = false; return schicht.firstChild;
    };
    ui.dialogWeg = function () { dialog = null; schicht.hidden = true; schicht.replaceChildren(); };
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
    let w = null; const ziel = () => dialog ? schicht.firstChild : app.screen === 'kampf' ? null : unter || app.screen !== 'heim' ? seite : null;
    ui.wischZeigen = (dx, y) => { const k = TD.clamp(dx / 90, 0, 1); pfeil.style.transform = `translate(${-54 + 66 * k}px, ${y - 24}px)`; pfeil.style.opacity = k; flag(pfeil, 'reif', dx > 80); };
    ui.wischEnde = () => { pfeil.style.opacity = 0; flag(pfeil, 'reif', false); };
    wurzel.addEventListener('pointerdown', e => { const z = ziel(); if (!z || w || (e.target.closest && e.target.closest('textarea'))) return; w = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), el: z, an: false }; });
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

    /* ---------- Bausteine der Seiten ---------- */
    const pfeilKnopf = () => knopf('rund zurueck', () => ui.zurueck(), { 'aria-label': 'Zurück' }, icon('zurueck'));
    const blatt = (...k) => h('div', { class: 'blatt', 'data-rollt': true }, k);
    const stufenWahl = (L, an, tap) => h('div', { class: 'stufen' }, L.map(q => knopf(q.id === an ? 'an' : '', () => tap(q.id), { disabled: q.zu, 'aria-pressed': String(q.id === an) }, q.zu && icon('schloss'), h('span', null, q.name), q.unten)));
    function zeigen(screen, ...kids) { seite.className = 'seite ' + screen; seite.replaceChildren(...kids.flat().filter(Boolean)); }
    const teamZeile = () => knopf('team' + (P().deck.length > 6 ? ' viele' : ''), () => geh('tuerme'), { 'aria-label': 'Türme ansehen' }, P().deck.slice(-7).map(k => U.bild('tower', k, 1, null, 44)), h('span', null, P().deck.length + ' von ' + TD.TOWER_ORDER.length + ' Türmen'), icon('vor'));
    // Was der Sieg bringt: ein neuer Turm
    const beute = nr => { const k = TD.LEVEL[nr - 1].frei; return k && !M.hat(P(), k) && h('div', { class: 'kommt' }, U.bild('tower', k, 1, null, 48), h('p', null, h('b', null, 'Neuer Turm: ' + TD.TOWERS[k].name), 'Gehört dir nach dem Sieg.')); };
    const kraftZeile = () => knopf('team kraftteam', () => geh('kraefte'), { 'aria-label': 'Superkräfte wählen' }, P().kraft.wahl.map(id => icon(id)), h('span', null, 'Superkräfte'), icon('vor'));

    const SEITE = {
      heim() {
        const p = P(), k = S.kampf, nr = M.naechstes(p), frei = M.sterneFrei(p), kaufbar = TD.ABILITY_ORDER.some(id => M.kraftPreis(id, M.kraftStufe(p, id)) <= frei);
        ui.farben(k ? k.sektor : TD.LEVEL[nr - 1].sektor); V().zeig({ ort: 'aussen', blick: 'heim' });
        const q = k && k.level ? TD.LEVEL[k.level - 1] : null;
        zeigen('heim', h('h1', { class: 'marke' }, 'Sternwall'), h('div', { class: 'luecke' }),
          k && knopf('knopf haupt gross', () => app.fortsetzen(), null, icon('spielen'), h('span', null, 'Weiterspielen', h('small', null, (q ? q.name : 'Endlos ' + TD.SECTORS[k.sektor].name) + (k.save ? ', Welle ' + Math.max(1, k.save.wave || 1) : '')))),
          knopf(k ? 'knopf gross' : 'knopf haupt gross', () => geh('kampagne'), null, icon(k ? 'karte' : 'spielen'), h('span', null, k ? 'Kampagne' : 'Spielen', h('small', null, M.fertig(p) ? M.sterne(p) + ' von ' + TD.LEVEL.length * 9 + ' Sternen' : 'Level ' + nr + ': ' + TD.LEVEL[nr - 1].name))),
          h('div', { class: 'kacheln' },
            TD.endlosOpts && knopf('kachel', () => TD.SECTOR_ORDER.some(s => M.endlosOffen(p, s)) ? geh('endlos') : ui.toast('Endlos öffnet sich nach Level 1'), null, icon('endlos'), 'Endlos'),
            knopf('kachel', () => geh('tuerme'), null, icon('turm'), 'Türme'),
            knopf('kachel' + (kaufbar ? ' neu' : ''), () => geh('kraefte'), null, icon('orbital'), 'Superkräfte'),
            knopf('kachel', () => einstellungen(), null, icon('regler'), 'Optionen')));
      },

      kampagne(d) {
        const p = P(); d = daten = Object.assign({ nr: M.naechstes(p), stufe: 0 }, d); if (!M.stufeOffen(p, d.nr, d.stufe)) d.stufe = 0;
        const q = TD.LEVEL[d.nr - 1], auf = M.levelOffen(p, d.nr), gegner = [...new Set(q.folge.join(' ').split(' ').concat(q.boss || []))], wetter = Object.values(q.himmel || {}); ui.farben(q.sektor); V().zeig({ ort: 'feld', map: TD.levelMap(d.nr) });
        const um = o => { daten = Object.assign({}, d, o); SEITE.kampagne(daten); ui.messen(); };
        zeigen('kampagne', h('div', { class: 'luecke durch' }), blatt(
          TD.LEVEL.length > 1 && h('div', { class: 'route' }, TD.LEVEL.map((l, i) => { const n = i + 1, o = M.levelOffen(p, n); return knopf('knoten' + (n === d.nr ? ' an' : '') + (o ? '' : ' zu') + (l.boss ? ' boss' : ''), () => um({ nr: n, stufe: 0 }), { 'aria-label': 'Level ' + n + ': ' + l.name }, o ? l.boss ? icon('boss') : h('b', null, String(n)) : icon('schloss'), sterne(M.sterneVon(p, n, 0))); })),
          h('div', { class: 'titel' }, h('h1', null, q.name), h('p', null, q.text)),
          h('div', { class: 'gegner' }, h('b', null, q.folge.length + ' Wellen'), gegner.map(e => h('span', { 'aria-label': TD.ENEMIES[e].name }, U.bild('enemy', e, 1, null, 46)))),
          wetter.length > 0 && h('p', { class: 'fein' }, 'Unterwegs: ' + wetter.map(w => TD.HIMMEL[w].name).join(', ')),
          beute(d.nr),
          stufenWahl(TD.STUFEN.map((s, i) => ({ id: i, name: s.name, zu: !M.stufeOffen(p, d.nr, i), unten: M.stufeOffen(p, d.nr, i) && sterne(M.sterneVon(p, d.nr, i)) })), d.stufe, i => um({ stufe: i })),
          M.tuerme(p).length > 3 && h('div', { class: 'teams' }, teamZeile(), kraftZeile()),
          h('div', { class: 'fuss' }, pfeilKnopf(), knopf('knopf haupt gross', () => kampfFrage(() => app.starten({ level: d.nr, stufe: d.stufe })), { disabled: !auf }, auf ? 'Los' : 'Erst Level ' + (d.nr - 1) + ' schaffen'))));
      },

      endlos(d) {
        const p = P(), da = TD.SECTOR_ORDER.filter(s => M.endlosOffen(p, s)); d = daten = Object.assign({ sektor: da[0] }, d); const auf = M.endlosOffen(p, d.sektor), r = p.endlos[d.sektor];
        ui.farben(d.sektor); V().zeig({ ort: 'feld', map: TD.endlosOpts(d.sektor, 1).map }); const um = s => { daten = { sektor: s }; SEITE.endlos(daten); ui.messen(); };
        zeigen('endlos', h('div', { class: 'luecke durch' }), blatt(
          h('div', { class: 'orte' }, TD.SECTOR_ORDER.map(s => { const o = M.endlosOffen(p, s), f = TD.SECTORS[s].farbe; return knopf('ort' + (s === d.sektor ? ' an' : '') + (o ? '' : ' zu'), () => um(s), { style: `--x:${f.a};--y:${f.f}` }, h('i', { class: 'planet' }), h('span', null, TD.SECTORS[s].name.replace('ldsch', 'l\u00ADdsch').replace('lst', 'l\u00ADst')), !o && icon('schloss')); })),
          h('div', { class: 'titel' }, h('h1', null, TD.SECTORS[d.sektor].name), h('p', null, auf ? r ? `Dein Rekord: Welle ${r.welle}, ${kurz(r.besiegt)} besiegt` : 'Halte durch, so lange du kannst.' : 'Öffnet sich nach Level ' + M.endlosAb(d.sektor) + ' der Kampagne.')),
          M.tuerme(p).length > 3 && h('div', { class: 'teams' }, teamZeile(), kraftZeile()),
          h('div', { class: 'fuss' }, pfeilKnopf(), knopf('knopf haupt gross', () => kampfFrage(() => app.starten({ sektor: d.sektor })), { disabled: !auf }, 'Los'))));
      },

      /* Türme: links und rechts blättern, unten die Leiste mit allen; dazu das Rezeptbuch der Titanen */
      tuerme(d) {
        const p = P(); d = daten = Object.assign({ teil: 'tuerme', kind: p.deck[0], weg: null }, d); const um = o => { daten = Object.assign({}, d, o); SEITE.tuerme(daten); ui.messen(); };
        const kopf = stufenWahl([{ id: 'tuerme', name: 'Türme' }, { id: 'titanen', name: 'Titanen' }], d.teil, teil => um({ teil })), fuss = (...k) => h('div', { class: 'fuss' }, pfeilKnopf(), k); let inhalt;
        if (d.teil === 'titanen') {
          V().zeig({ ort: 'aussen', blick: 'weit' });
          return zeigen('tuerme buch', h('div', { class: 'luecke' }), blatt(h('div', { class: 'titel' }, h('h1', null, 'Titanen'), h('p', null, 'Zwei verbundene Türme der Stufe 4 verschmelzen zum Titan.')),
            h('div', { class: 'rezepte', 'data-rollt': true }, TD.TITAN_ORDER.map(id => { const T = TD.TITANEN[id], n = p.titanen[id], kann = M.hat(p, T.a) && M.hat(p, T.b); return h('div', { class: 'rezept' + (n ? '' : ' zu'), style: '--z:' + T.farbe }, U.bild('tower', id, 1, null, 92, n ? '' : 'umriss'), h('div', null, h('b', null, n || kann ? T.name : 'Unbekannt'), h('p', null, n ? T.desc : kann ? T.short : 'Du brauchst noch einen neuen Turm.'), h('span', { class: 'formel' }, [T.a, T.b].map((k, i) => [i ? '+' : null, M.hat(p, k) ? U.bild('tower', k, 4, 'a', 38) : icon('schloss'), h('i', null, M.hat(p, k) ? TD.TOWERS[k].name : 'Level ' + M.turmAus(k))])))); })), kopf, fuss()));
        }
        const hat = M.hat(p, d.kind), T = TD.TOWERS[d.kind], alle = TD.TOWER_ORDER.map(k => ({ k, frei: M.hat(p, k), lvl: k === d.kind && d.weg ? 4 : 2, branch: k === d.kind ? d.weg : null, opt: 0 }));
        V().zeig({ ort: 'halle', blick: 'turm', wahl: d.kind, tuerme: alle }); const st = TD.TOWERS[d.kind][d.weg || 'lv'], s = d.weg ? st.lv[1] : st[0];
        inhalt = [h('div', { class: 'titel' }, h('h1', null, d.weg ? st.name : T.name), h('p', null, hat ? d.weg ? st.desc : T.desc : 'Kommt mit dem Sieg in Level ' + M.turmAus(d.kind) + '.')), werteZeile(d.kind, s),
          stufenWahl([{ id: null, name: 'Anfang' }, { id: 'a', name: T.a.name }, { id: 'b', name: T.b.name }], d.weg, weg => um({ weg })),
          h('div', { class: 'reihe8' }, TD.TOWER_ORDER.map(k => knopf('fach' + (k === d.kind ? ' an' : '') + (M.hat(p, k) ? ' dabei' : ' zu'), () => um({ kind: k, weg: null }), { 'aria-label': TD.TOWERS[k].name }, U.bild('tower', k, 2, null, 46, M.hat(p, k) ? '' : 'umriss'), !M.hat(p, k) && icon('schloss')))), kopf];
        zeigen('tuerme', h('div', { class: 'luecke durch' }), blatt(inhalt, fuss(hat ? h('p', { class: 'fein' }, 'In jedem Kampf dabei') : knopf('knopf gross', () => geh('kampagne', { nr: Math.min(M.turmAus(d.kind), M.naechstes(p)) }), null, 'Zur Kampagne')))); // alles Freigeschaltete kommt mit
      },

      kraefte(d) {
        const p = P(); d = daten = Object.assign({ id: p.kraft.wahl[0] }, d); const n = M.kraftStufe(p, d.id), A = TD.ABILITIES[d.id], pr = M.kraftPreis(d.id, n), frei = M.sterneFrei(p), an = p.kraft.wahl.includes(d.id), um = o => { daten = Object.assign({}, d, o); SEITE.kraefte(daten); ui.messen(); };
        V().zeig({ ort: 'aussen', blick: 'dock', kraft: A.teil }); const naechste = n === 0 ? null : n === 1 ? A.stufe2[0] : n === 2 ? A.stufe3[0] : null;
        zeigen('kraefte', h('div', { class: 'luecke durch' }), blatt(h('div', { class: 'titel' }, h('h1', null, A.name, n > 0 && h('span', { class: 'punkte' }, [1, 2, 3].map(i => h('i', { class: i <= n ? 'an' : '' })))), h('p', null, n ? TD.kraft(d.id, n).desc : A.desc), naechste && h('p', { class: 'naechste' }, 'Nächste Stufe: ' + naechste)),
          h('div', { class: 'reihe4' }, TD.ABILITY_ORDER.map(id => knopf('fach kraftfach' + (id === d.id ? ' an' : '') + (p.kraft.wahl.includes(id) ? ' dabei' : '') + (M.kraftStufe(p, id) ? '' : ' zu'), () => um({ id }), { 'aria-label': TD.ABILITIES[id].name }, icon(id), p.kraft.wahl.includes(id) && icon('haken')))),
          h('div', { class: 'guthaben' }, icon('stern'), h('b', null, String(frei)), h('span', null, 'Sterne frei. Du bekommst sie in der Kampagne.')),
          h('div', { class: 'fuss' }, pfeilKnopf(),
            n > 0 && knopf('knopf gross', () => { if (an) return ui.toast('Schon an Bord'); ui.dialog('Welche Kraft bleibt zu Hause?', h('div', { class: 'reihe5' }, p.kraft.wahl.map(id => knopf('fach gross kraftfach', () => { M.kraftWaehlen(p, d.id, id); S.touch(); ui.dialogWeg(); um({}); }, null, icon(id), h('span', null, TD.ABILITIES[id].name))))); }, null, an ? 'An Bord' : 'An Bord nehmen'),
            pr < Infinity && knopf('knopf gross' + (pr <= frei ? ' haupt' : ''), () => { if (!M.kraftKaufen(p, d.id)) return ui.toast('Dafür fehlen noch ' + (pr - frei) + ' Sterne', 'nein'); S.touch(); um({}); ui.toast(n ? A.name + ' verbessert' : A.name + ' freigeschaltet', 'gold'); }, { 'aria-disabled': String(pr > frei) }, h('span', { class: 'preisstern' }, n ? 'Verbessern' : 'Freischalten', icon('stern'), String(pr))))));
      },

      bericht() {
        const b = app.bericht; if (!b) return app.go('heim'); const k = b.kampf, q = k.level && TD.LEVEL[k.level - 1]; ui.farben(k.sektor); V().zeig({ ort: 'aussen', blick: 'heim' }); pfad.length = 0;
        const weiter = b.sieg && k.level < TD.LEVEL.length, neues = [];
        if (b.frei) neues.push(h('div', { class: 'fundstueck' }, U.bild('tower', b.frei, 2, null, 84), h('p', null, h('small', null, 'Neuer Turm'), h('b', null, TD.TOWERS[b.frei].name), TD.TOWERS[b.frei].desc)));
        for (const id of b.titanNeu) neues.push(h('div', { class: 'fundstueck', style: '--z:' + TD.TITANEN[id].farbe }, U.bild('tower', id, 1, null, 84), h('p', null, h('small', null, 'Titan entdeckt'), h('b', null, TD.TITANEN[id].name), TD.TITANEN[id].desc)));
        if (b.orte.length) neues.push(h('div', { class: 'fundstueck klein' }, icon('endlos'), h('p', null, h('small', null, 'Endlos geöffnet'), h('b', null, b.orte.map(s => TD.SECTORS[s].name).join(', ')))));
        zeigen('bericht ' + (b.sieg ? 'sieg' : 'aus'), h('div', { class: 'luecke' }), blatt(
          h('div', { class: 'titel mitte' }, h('small', null, q ? q.name + ', ' + TD.STUFEN[k.stufe].name : 'Endlos, ' + TD.SECTORS[k.sektor].name), h('h1', null, b.sieg ? 'Gewonnen' : k.level ? 'Der Kern ist gefallen' : 'Welle ' + b.welle), b.sieg ? sterne(b.sterne, 'gross') : h('p', null, k.level ? `Bis Welle ${b.welle} von ${b.wellen}` : b.rekord ? 'Neuer Rekord' + (b.alt ? ', vorher ' + b.alt : '') : b.alt ? 'Dein Rekord: Welle ' + b.alt : 'Ab Welle 2 zählt dein Rekord')),
          h('dl', { class: 'werte breit' }, [['Besiegt', kurz(b.besiegt)], ['Zeit', dauer(b.zeit)], ['Längste Kette', String(b.kette || 0)], ['Titanen', String(b.titanen.length)]].map(([n, w]) => h('div', null, h('dt', null, n), h('dd', null, w)))), h('div', { class: 'neuliste', 'data-rollt': true }, neues),
          h('div', { class: 'fuss' }, pfeilKnopf(), knopf('knopf gross' + (weiter ? '' : ' haupt'), () => kampfFrage(app.nochmal), null, 'Nochmal'), weiter && knopf('knopf haupt gross', () => app.go('kampagne', { nr: k.level + 1 }), null, 'Weiter'))));
      }
    };
    // Ein angefangener Kampf ginge verloren
    function kampfFrage(los) { if (!S.kampf) return los(); ui.dialog('Neuen Kampf starten?', [h('p', null, 'Dein angefangener Kampf geht dabei verloren.'), h('div', { class: 'fuss' }, knopf('knopf gross', () => dialogZu(), null, 'Abbrechen'), knopf('knopf haupt gross', () => { ui.dialogWeg(); los(); }, null, 'Neu starten'))]); }

    ui.frisch = function () { ui.dialogWeg(); unter = null; if (SEITE[app.screen]) { SEITE[app.screen](daten); ui.messen(); } };
    ui.show = function (screen, d) {
      ui.dialogWeg(); unter = null; daten = d || null; if (screen === 'heim') pfad.length = 0; hud.el.hidden = screen !== 'kampf'; seite.hidden = screen === 'kampf'; seite.style.cssText = '';
      if (screen === 'kampf') hud.start(); else { SEITE[screen](d); seite.classList.remove('rein'); void seite.offsetWidth; seite.classList.add('rein'); } ui.messen();
    };

    /* ---------- Einstellungen, Pause ---------- */
    const wahlZeile = (name, feld, L) => h('div', { class: 'einstellung' }, h('span', null, name), stufenWahl(L.map(([id, n]) => ({ id, name: n })), S.data.settings[feld], v => { app.setting(feld, v); }));
    let offeneTafel = null;
    const regler = () => [wahlZeile('Tempo im Kampf', 'speed', [[1, 'Normal'], [1.5, '1,5×'], [2, '2×']]), wahlZeile('Daumen', 'links', [[false, 'Rechts'], [true, 'Links']]), wahlZeile('Effekte', 'effekte', [['voll', 'Voll'], ['ruhig', 'Ruhig']]), wahlZeile('Grafik', 'quality', [['auto', 'Automatisch'], ['hoch', 'Hoch'], ['niedrig', 'Sparsam']]), messwerte];
    // Echte Werte dieses Geräts: gezeichnete Bildpunkte und Bilder je Sekunde
    const messwerte = h('p', { class: 'messwerte' }); let messUhr = 0;
    function messZeigen(dt) { if ((messUhr += dt) < 0.4 || !messwerte.isConnected) return; messUhr = 0; const q = V().stats; put(messwerte, `Schärfe ${q.breite} × ${q.hoehe} Punkte, zuletzt ${Math.round(app.game ? kampfBilder || q.fps : q.fps)} Bilder je Sekunde`); }
    let kampfBilder = 0;
    function einstellungen() { offeneTafel = einstellungen; ui.dialog('Optionen', [regler(), knopf('knopf', sicherung, null, 'Fortschritt sichern'), h('div', { class: 'fuss' }, knopf('rund zurueck', dialogZu, { 'aria-label': 'Schließen' }, icon('zurueck')))], () => { offeneTafel = null; }); }
    function sicherung() {
      const code = S.code(), feld = h('textarea', { rows: 3, placeholder: 'Code hier einfügen', 'aria-label': 'Sicherungscode', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });
      ui.dialog('Fortschritt sichern', [h('p', null, 'Kopier den Code in deine Notizen. Auf einem anderen Handy fügst du ihn hier wieder ein.'),
        knopf('knopf haupt', async e => { let ok = false; try { await navigator.clipboard.writeText(code); ok = true; } catch (x) { feld.value = code; feld.select(); try { ok = document.execCommand('copy'); } catch (y) { /* von Hand */ } } ui.toast(ok ? 'Code kopiert' : 'Kopier den markierten Text von Hand', ok ? 'gold' : 'nein', 3000); }, null, 'Code kopieren'), feld,
        knopf('knopf', () => { if (S.einspielen(feld.value)) { ui.dialogWeg(); ui.show('heim'); ui.toast('Fortschritt geladen', 'gold'); } else ui.toast('Der Code stimmt nicht. Kopier ihn vollständig.', 'nein', 3000); }, null, 'Code laden'),
        h('div', { class: 'fuss' }, knopf('rund zurueck', dialogZu, { 'aria-label': 'Zurück' }, icon('zurueck')))], einstellungen);
    }
    ui.settingsGeaendert = function () { if (offeneTafel && dialog) { const y = schicht.firstChild.scrollTop; offeneTafel(); schicht.firstChild.scrollTop = y; } hud.neu(); ui.messen(); };
    ui.pause = function () {
      const g = app.game, zaehlt = g.endlos && g.wave > 1; offeneTafel = ui.pause; const hat = Object.keys(g.funde).filter(id => TD.FUNDE[id]);
      ui.dialog('Pause', [hat.length > 0 && h('div', { class: 'setliste' }, hat.map(id => { const F = TD.FUNDE[id]; return h('div', { style: '--z:' + TD.FUND_ARTEN[F.art].farbe }, icon('geschenk'), h('p', null, h('b', null, F.name), h('span', { class: 'an' }, F.desc))); })), regler(),
        h('div', { class: 'fuss' }, knopf('knopf', () => frage('Kampf beenden?', zaehlt ? 'Deine Welle zählt für den Rekord.' : 'Dieser Kampf wird nicht gewertet.', 'Beenden', () => app.aufgeben()), null, 'Beenden'), knopf('knopf', () => frage('Von vorn beginnen?', zaehlt ? 'Deine Welle zählt für den Rekord.' : 'Der jetzige Kampf wird nicht gewertet.', 'Neu starten', () => { ui.dialogWeg(); app.nochmal(); }), null, 'Neu starten')),
        knopf('knopf haupt gross haftet', () => dialogZu(), null, 'Weiter')], () => { offeneTafel = null; app.weiter(); });
    };
    const frage = (t, text, ja, fn) => { offeneTafel = null; ui.dialog(t, [h('p', null, text), h('div', { class: 'fuss' }, knopf('knopf gross', () => dialogZu(), null, 'Zurück'), knopf('knopf rot gross', fn, null, ja))], ui.pause); };

    /* ---------- Verbindung zum Ablauf ---------- */
    ui.messen = function () {
      const W = root.innerWidth, H = root.innerHeight, quer = W > H * 1.05 && H < 560; document.documentElement.classList.toggle('quer', quer);
      if (app.screen === 'kampf') return hud.messen(W, H, quer); const b = seite.querySelector('.blatt, .kacheln'); if (!b) return; const r = b.getBoundingClientRect();
      if (quer) V().setInsets(8, app.screen === 'heim' ? 0 : W - r.left, 8, 0); else V().setInsets(app.screen === 'heim' ? H * 0.12 : 30, 6, Math.min(H * 0.72, H - r.top + (app.screen === 'heim' ? 150 : 8)), 6);
    };
    ui.vorBild = dt => hud.vorBild(dt);
    ui.tick = function (dt) { if (app.screen === 'kampf') { hud.tick(dt); if (!app.paused) kampfBilder = V().stats.fps; } messZeigen(dt); bilderMalen(app.screen === 'kampf' && !app.paused ? 1.5 : 7); };
    ui.zeitlupe = sicht => hud.zeitlupe(sicht); ui.loslassen = () => hud.loslassen(); ui.kampfEndet = () => hud.ende(); ui.onEvents = ev => hud.onEvents(ev); ui.dialogOffen = () => !!dialog;
    return ui;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
