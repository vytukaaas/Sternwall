/* Sternwall – Bedienung im Kampf. Eine Geste für alles: ziehen.
   Karte aufs Feld baut, Turm ziehen versetzt, zwei verbundene Höchststufen aufeinander werden zum Titan, Turm in die Leiste verkauft, Kraft aufs Feld löst aus.
   Tippen geht auch: Karte oder Kraft antippen, dann das Feld. Der Turm läuft dem Finger voraus, damit der Daumen unten bleiben kann.
   Türme stehen auf Feldern: g.ziehen liefert zu jeder Fingerstelle das nächste freie, die Ansicht gleitet weich dorthin. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, clamp = TD.clamp;
  const GRUND = { weg: '', voll: 'Mehr Türme gehen nicht', energie: 'Zu wenig Energie', max: 'Schon Höchststufe', gesperrt: 'Nicht in deinem Team' }, WETTER = { meteor: 'flamme', sonne: 'sonne', finsternis: 'loch' };
  const GREIFEN = 230; // ms Halten auf freiem Feld, bis der Zielring kommt

  TD.createHud = function (app, ui) {
    const U = TD.U, { h, put, flag, stil, nf, icon, knopf, werteZeile } = U, M = TD.Meta, S = TD.Save, V = () => app.view, G = () => app.game, canvas = document.getElementById('szene');
    const el = h('div', { class: 'hud', hidden: true });

    /* ---------- Oben: nur Anzeigen ---------- */
    const huelle = h('div', { class: 'wert huelle' }, icon('huelle'), h('b')), welleN = h('b'), wellenBalken = h('i'), wellen = h('div', { class: 'wellen' }, welleN, h('span', { class: 'balken' }, wellenBalken)), energie = h('div', { class: 'energie' }, icon('energie'), h('b'));
    const oben = h('div', { class: 'oben' }, energie, wellen, huelle), ansage = h('div', { class: 'ansage', 'aria-hidden': 'true' }, h('b'), h('span'));
    /* ---------- Unten: Kräfte, Welle, Karten ---------- */
    const kraftBox = h('div', { class: 'kraefte' }), deckBox = h('div', { class: 'deck' }), vorschau = knopf('vorschau', () => wellenAuf(), { 'aria-label': 'Nächste Welle ansehen' });
    const los = knopf('los', () => rufen(), null, h('b', null, 'Los')), pause = knopf('rund pause', () => app.pauseMenu(), { 'aria-label': 'Pause' }, icon('pause'));
    const leiste = h('div', { class: 'griffe' }, pause, vorschau, kraftBox, los), muell = h('div', { class: 'muell' }, icon('muell'), h('b'), h('small')), unten = h('div', { class: 'unten' }, leiste, deckBox, muell);
    /* ---------- Über dem Feld ---------- */
    const zettel = h('div', { class: 'zettel', 'aria-hidden': 'true' }), ring = h('div', { class: 'greifring', 'aria-hidden': 'true' }), tipp = h('div', { class: 'tipp' }), hand = h('div', { class: 'hand', 'aria-hidden': 'true' }), karte = h('section', { class: 'turmkarte', hidden: true }), info = h('section', { class: 'turmkarte welleninfo', hidden: true }), funde = h('section', { class: 'funde', hidden: true, 'aria-label': 'Wähle einen Fund' });
    el.append(oben, ansage, tipp, karte, info, unten, zettel, ring, hand, funde);

    let karten = [], kraefte = [], wahl = null, scharf = null, z = null, zeit = 1, uhr = 0, tippUhr = 0, tippJetzt = null, fundAuf = false, fundWarte = 0, energieZeigt = 0, fundAb = 0, feldY = [0, 0], zelle = 50, quer = false, welleSumme = 0, welleWeg = 0, vorNr = '';

    /* ---------- Aufbau je Kampf ---------- */
    function start() { setTimeout(vorzeichnen, 60);
      const g = G(); wahl = scharf = z = null; zeit = 1; fundAuf = false; fundWarte = 0; vorNr = ''; welleSumme = g.state === 'welle' ? summe(g.wave) : 0; welleWeg = Math.max(0, welleSumme - g.enemies.length - g.anmarsch.length); energieZeigt = g.energy; tippJetzt = null; tippUhr = 0; karte.hidden = info.hidden = funde.hidden = true; flag(el, 'offen', false); zettel.className = 'zettel'; ring.className = 'greifring'; ansage.className = 'ansage'; hand.className = 'hand'; tipp.className = 'tipp'; flag(el, 'zieht', false);
      karten = g.deck.map(kind => { const p = h('b'), b = h('button', { type: 'button', class: 'karte', 'aria-label': TD.TOWERS[kind].name }, U.bild('tower', kind, 1, null, 62), h('span', null, TD.TOWERS[kind].mini), h('em', null, icon('blitz'), p), h('i', { class: 'fuell' })); greifbar(b, () => ({ art: 'karte', karte: kind, el: b })); return { kind, b, p }; });
      deckBox.replaceChildren(...karten.map(k => k.b)); { const zwei = karten.length > 6; stil(deckBox, '--n', zwei ? Math.ceil(karten.length / 2) : karten.length); flag(el, 'zwei', zwei); }
      kraefte = g.bord.map(id => { const s = h('small'), b = h('button', { type: 'button', class: 'kraft', 'aria-label': TD.ABILITIES[id].name }, icon(id), s); greifbar(b, () => ({ art: 'kraft', kraft: id, el: b })); return { id, b, s }; });
      kraftBox.replaceChildren(...kraefte.map(k => k.b)); tick(1);
    }
    const summe = n => G().waveInfo(n).reduce((s, q) => s + q.count, 0);
    function ende() { loslassen(); karteZu(); }
    function messen(W, H, q) {
      quer = q; stil(el, '--uh', q ? '0px' : Math.round(H - unten.getBoundingClientRect().top) + 'px'); const o = oben.getBoundingClientRect(), u = unten.getBoundingClientRect(), s = energie.getBoundingClientRect(), l = S.data.settings.links;
      if (q) V().setInsets(o.bottom + 2, l ? 6 : W - u.left + 4, 6, l ? u.right + 4 : 6); else V().setInsets(o.bottom + 2, 4, H - u.top + 2, 4);
      V().setCoinTarget(s.left + 16, s.top + s.height / 2);
    }

    /* ---------- Die Zieh-Steuerung ----------
       z = { id, art: 'karte' | 'turm' | 'kraft' | 'leer' | 'ring' | 'wisch', x0, y0, x, y (Finger), an: zieht wirklich, drin: über dem Feld, a: was dort geschähe, … } */
    const bereit = () => { const g = G(); return g && app.screen === 'kampf' && !app.paused && !fundAuf && !ui.dialogOffen() && g.state !== 'gewonnen' && g.state !== 'verloren'; };
    function greifbar(b, was) { b.addEventListener('pointerdown', e => { if (e.button || z || !bereit()) return; e.preventDefault(); beginn(e, was()); }); }
    function beginn(e, q) { const s = V().project(3, 0, 0), t = V().project(3, TD.ROWS - 1, 0); feldY = [s.y + V().hub(), t.y + V().hub()]; zelle = (t.y - s.y) / (TD.ROWS - 1); z = Object.assign(q, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), an: false }); try { e.target.setPointerCapture(e.pointerId); } catch (x) { /* Finger schon weg */ } }
    // Startpunkt ohne das Hochrücken merken: Schließt beim Anheben die Turmkarte, rückt das Bild zurück und der Turm bleibt trotzdem an seiner Stelle
    function fassen(t) { const p = V().project(t.x, t.y, 0); z.rueck = V().hub(); z.sx = p.x; z.sy = p.y + z.rueck; }
    // Turm unter dem Finger, etwas großzügig
    function turmBei(x, y, weit) { let gut = null, d0 = zelle * (weit || 0.72); for (const t of G().towers) { const p = V().project(t.x, t.y, 0.3), d = Math.hypot(p.x - x, (p.y - y) * 0.9); if (d < d0) { d0 = d; gut = t; } } return gut; }
    canvas.addEventListener('pointerdown', e => {
      if (e.button || z || app.screen !== 'kampf' || app.paused) return; e.preventDefault(); const g = G(); if (!g) return; if (g.state === 'gewonnen') return app.ueberspringen(); if (!bereit()) return;
      beginn(e, { art: 'leer' }); const t = !scharf && turmBei(e.clientX, e.clientY); if (t) { z.art = 'turm'; z.turm = t; fassen(t); }
    });
    addEventListener('pointermove', e => { if (z && e.pointerId === z.id) { z.x = e.clientX; z.y = e.clientY; bewegt(); } });
    addEventListener('pointerup', e => { if (z && e.pointerId === z.id) { z.x = e.clientX; z.y = e.clientY; los_(); } });
    addEventListener('pointercancel', e => { if (z && e.pointerId === z.id) abbruch(); });

    function bewegt() {
      const dx = z.x - z.x0, dy = z.y - z.y0, d = Math.hypot(dx, dy);
      if (!z.an) {
        if (z.art === 'leer') { if (dx > 16 && dx > Math.abs(dy) * 1.5) { z.art = 'wisch'; z.an = true; } else { if (d > 16) z.tot = true; return; } }
        else { if (d < 8) return; anheben(); }
      }
      if (z.art === 'wisch') { ui.wischZeigen(z.x - z.x0, z.y); return; } zielen();
    }
    function anheben() { z.an = true; schliessen(); if (z.art !== 'kraft') flag(el, 'zieht', true); flag(el, 'turmzug', z.art === 'turm'); if (z.el) z.el.classList.add('weg'); if (z.art === 'turm') { put(muell.children[1], 'Verkaufen'); put(muell.lastChild, '+' + G().sellValue(z.turm)); } }
    // Wo das Gezogene schwebt: dem Finger voraus, je weiter er sich bewegt
    function spitze() {
      if (z.art === 'turm' || z.art === 'ring') { const f = z.art === 'ring' ? 1.7 : 1.3, d = Math.hypot(z.x - z.x0, z.y - z.y0), hub = Math.min(1, d / 46) * (z.hub == null ? 46 : z.hub); return [z.sx + (z.x - z.x0) * f, z.sy + (z.y - z.y0) * f - hub - (z.art === 'turm' ? V().hub() + Math.max(0, z.rueck - V().hub()) * Math.min(1, d / 200) : 0)]; }
      if (quer) return [z.x, z.y - 46];
      // Von der Leiste aus: Der Daumenweg über gut die halbe Bildschirmhöhe erreicht das ganze Feld
      const u = unten.getBoundingClientRect().top + 6, r = V().hub(), w = Math.min(u - feldY[0] * 0.5, 400), f = Math.max(1, (feldY[1] - feldY[0]) / w); return [z.x0 + (z.x - z.x0) * 1.15, (z.y > u ? feldY[1] + (z.y - u) * 0.8 : feldY[1] - (u - z.y) * f) - r];
    }
    const wegRichtung = (x, y) => { let b = null, d0 = 1e9; for (const p of G().map.paths) for (let i = 1; i < p.length; i++) { const [ax, ay] = p[i - 1], [bx, by] = p[i], l = Math.hypot(bx - ax, by - ay) || 1, t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l / l, 0, 1), d = Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y); if (d < d0) { d0 = d; b = [(bx - ax) / l, (by - ay) / l]; } } return b || [0, 1]; };
    function zielKraft(id, x, y) { const A = G().kraefte[id], q = { id, x: clamp(x, 0, TD.COLS - 1), y: clamp(y, 0, TD.ROWS - 1), r: A.r }; if (A.aim === 'linie') { const [a, b] = wegRichtung(q.x, q.y), l = A.len / 2; q.x2 = q.x + a * l; q.y2 = q.y + b * l; q.x -= a * l; q.y -= b * l; } return q; }
    const quelle = q => Object.assign(q.art === 'karte' ? { karte: q.karte } : { turm: q.turm }, { halt: q.a && q.a.x != null ? q.a : null });
    function zielen() {
      const g = G(), v = V(); let [sx, sy] = spitze(); const p = v.pick(sx, sy);
      if (z.art === 'ring') { ring.style.transform = `translate(${sx}px, ${sy}px)`; const t = turmBei(sx, sy, 0.6); flag(ring, 'da', !!t); if (t !== z.auf) { z.auf = t; z.seit = performance.now(); } return; }
      const uR = unten.getBoundingClientRect(), inLeiste = quer ? (S.data.settings.links ? z.x < uR.right : z.x > uR.left) : z.y > uR.top + 4;
      if (z.art === 'kraft') { if (G().kraefte[z.kraft].aim === 'sofort') { z.ziel = inLeiste ? null : { id: z.kraft }; zettelAn(z.ziel && 'Loslassen: ' + TD.ABILITIES[z.kraft].name, sx, sy); return; } z.ziel = inLeiste ? null : zielKraft(z.kraft, p.x, p.y); v.setAim(z.ziel); return; }
      const turm = z.turm, kind = z.karte || turm.kind, q = quelle(z); if (turm && !g.towers.includes(turm)) return abbruch();
      const fx = clamp(p.x, -0.6, TD.COLS - 0.4), fy = clamp(p.y, -0.6, TD.ROWS - 0.4), drin = !inLeiste && p.x > -2 && p.x < TD.COLS + 1 && p.y > -2.5, a = drin ? g.ziehen(q, fx, fy) : { art: null, grund: null }; z.drin = drin; z.a = a; z.fx = fx; z.fy = fy; z.muell = inLeiste && !!turm;
      const da = a.x != null, st = a.titan ? TD.TITANEN[a.titan].lv[0] : g.statsAt(kind, turm ? turm.lvl : 1, turm ? turm.branch : null, da ? a.x : fx, da ? a.y : fy), B = da && a.art !== 'titan' ? g.bund(q, a.x, a.y) : null;
      v.setZug({ kind, lvl: turm ? turm.lvl : 1, branch: turm ? turm.branch : null, quelle: turm || null, fx: p.x, fy: drin ? fy : p.y, x: da ? a.x : null, y: da ? a.y : null, art: a.art, grund: a.grund, titan: a.titan || null, range: st ? st.range : 0, bund: B ? B.bund : [], weg: z.muell });
      flag(muell, 'an', z.muell); let text = '', cls = '';
      if (z.muell || !drin) text = ''; else if (a.grund) { text = GRUND[a.grund]; cls = 'nein'; } else if (a.art === 'titan') { text = 'Titan: ' + (S.p.titanen[a.titan] ? TD.TITANEN[a.titan].name : '???'); cls = 'titan'; }
      else if (da) { // Was dieser Platz bringt: besonderes Feld, benannte Verbindungen, Länge der Kette
        const F = g.feldAn(a.x, a.y), N = [...new Set(B.bund.filter(b => b.id !== 'strom').map(b => TD.COMBOS[b.id].name))], L = []; if (F) L.push(TD.FELDER[F.art].kurz); if (N.length) L.push(N.join(' + ')); if (B.kette > 2 || (B.kette === 2 && !N.length)) L.push('Kette ' + B.kette + ': +' + Math.round(g.kettenBonus(B.kette) * 100) + '\u00A0%'); text = L.join(' · '); cls = text ? 'gut' : '';
        if (kind !== 'relais' && st && TD.mapGeo(g.map).naechst(a.x, a.y, {}).d > st.range) { text = 'Erreicht die Bahn nicht'; cls = 'nein'; }
      }
      const o = da ? v.project(a.x, a.y, 1.55) : { x: sx, y: sy }; zettelAn(text, o.x, o.y, cls);
    }
    function zettelAn(text, x, y, cls) { zettel.className = 'zettel' + (text ? ' da ' + (cls || '') : ''); if (!text) return; put(zettel, text); const b = zettel.offsetWidth / 2 + 8; zettel.style.transform = `translate(${clamp(x, b, innerWidth - b)}px, ${Math.max(70, y - 26)}px)`; }
    function aufraeumen() { if (z && z.el) z.el.classList.remove('weg'); z = null; zettelAn(''); ring.className = 'greifring'; flag(el, 'zieht', false); flag(el, 'turmzug', false); flag(muell, 'an', false); }
    function abbruch() { const q = z; aufraeumen(); if (q && q.art === 'wisch') ui.wischEnde(); V().setZug(null); V().setAim(null); }
    function los_() {
      const q = z, g = G(); if (!q.an) { aufraeumen(); return tippen(q); }
      if (q.art === 'wisch') { aufraeumen(); ui.wischEnde(); if (q.x - q.x0 > 80) zurueck(); return; }
      if (q.art === 'ring') { aufraeumen(); if (q.auf) waehlen(q.auf); return; }
      aufraeumen(); V().setZug(null); V().setAim(null);
      if (q.art === 'kraft') { if (q.ziel) feuern(q.ziel); return; }
      if (q.muell) { verkaufen(q.turm); return; }
      if (q.drin) ausfuehren(quelle(q), q.fx, q.fy, q.a);
    }
    function ausfuehren(q, x, y, a) {
      const g = G(); a = a || g.ziehen(q, x, y); if (!a.art || a.grund) { if (a.grund && GRUND[a.grund]) { ui.toast(GRUND[a.grund], 'nein', 1500); if (a.grund === 'energie') U.ruckeln(energie); } return false; }
      return !!g.tu(q, x, y);
    }
    function feuern(o) { const g = G(); if (g.angebot) return; if (!g.useAbility(o.id, o.x, o.y, o.x2, o.y2)) { ui.toast(g.state === 'bereit' ? 'Erst wenn die Welle läuft' : 'Lädt noch', 'nein', 1300); return; } scharf = null; }
    function verkaufen(t) { const n = G().sell(t); if (n) ui.toast('+' + n + ' Energie', 'gold', 1200); if (wahl === t) schliessen(); }

    /* ---------- Die nächste Welle: wer kommt, was hilft, welches Wetter ---------- */
    const kommt = () => { const g = G(), n = g.wave + 1; return { n, liste: g.waveInfo(n).sort((a, b) => TD.ENEMIES[b.type].w - TD.ENEMIES[a.type].w), wetter: g.himmelPlan && g.himmelPlan[n] }; };
    function vorschauMalen() {
      const g = G(), nr = g.wave + '/' + g.waveCount; if (nr === vorNr) return; vorNr = nr; if (g.wave >= g.waveCount) return vorschau.replaceChildren(); const k = kommt();
      vorschau.replaceChildren(...[k.wetter && h('i', { class: 'wetter', style: '--z:' + TD.HIMMEL[k.wetter].farbe }, icon(WETTER[k.wetter])), ...k.liste.slice(0, 5 - (k.wetter ? 1 : 0)).map(q => h('i', { class: TD.ENEMIES[q.type].boss ? 'boss' : '' }, U.bild('enemy', q.type, 1, null, 44), h('b', null, q.count > 1 ? String(q.count) : '')))].filter(Boolean));
    }
    function wellenAuf() {
      if (!info.hidden) { info.hidden = true; return; } if (!bereit()) return; schliessen(); const g = G(), k = kommt(); if (k.n > g.waveCount) return; lernen('vorschau');
      info.replaceChildren(h('div', { class: 'kopf' }, h('div', null, h('h2', null, k.n === g.waveCount ? 'Letzte Welle' : 'Welle ' + k.n))),
        ...k.liste.map(q => { const E = TD.ENEMIES[q.type], T = TD.TAGS[E.tag], hilft = g.deck.filter(d => TD.TOWERS[d].gut.includes(E.tag)); return h('div', { class: 'zeile' }, U.bild('enemy', q.type, 1, null, 48), h('p', null, h('b', null, (q.count > 1 ? q.count + ' × ' : '') + E.name), h('span', null, E.boss ? E.desc : T ? T.tipp : 'Jeder Turm hilft')), h('span', { class: 'hilft' }, hilft.slice(0, 3).map(d => U.bild('tower', d, 2, null, 34)))); }),
        k.wetter && h('div', { class: 'zeile wetter', style: '--z:' + TD.HIMMEL[k.wetter].farbe }, icon(WETTER[k.wetter]), h('p', null, h('b', null, TD.HIMMEL[k.wetter].name), h('span', null, TD.HIMMEL[k.wetter].gut + '. ' + TD.HIMMEL[k.wetter].schlecht + '.'))));
      for (const c of [...info.childNodes]) if (c.nodeType === 3) c.remove(); info.hidden = false;
    }

    /* ---------- Tippen ---------- */
    function tippen(q) {
      const g = G(); if (q.art === 'karte') { const an = scharf && scharf.karte === q.karte; schliessen(); if (!an) { scharf = { karte: q.karte, el: q.el }; q.el.classList.add('an'); tippSetzen(TD.TOWERS[q.karte].name + ': ' + TD.TOWERS[q.karte].short, 'karte'); } return; }
      if (q.art === 'kraft') { const an = scharf && scharf.kraft === q.kraft; schliessen(); if (an) return; const A = g.kraefte[q.kraft], ab = g.abilities[q.kraft]; if (ab.left > 0) { ui.toast(TD.ABILITIES[q.kraft].name + ' lädt noch ' + Math.ceil(ab.left) + ' s', '', 1300); return; } if (A.aim === 'sofort') { feuern({ id: q.kraft }); return; } scharf = { kraft: q.kraft, el: q.el }; q.el.classList.add('an'); tippSetzen('Tippe aufs Feld: ' + A.desc, 'karte'); return; }
      const p = V().pick(q.x, q.y);
      if (scharf && scharf.kraft) { const s = scharf; schliessen(); if (p.inside) feuern(zielKraft(s.kraft, p.x, p.y)); return; }
      if (scharf) { const s = scharf; if (!p.inside || !ausfuehren({ karte: s.karte }, p.x, p.y)) schliessen(); else if (g.energy < g.price(s.karte, 1, null)) { s.el.classList.remove('an'); scharf = null; tippWeg('karte'); } return; }
      if (q.art === 'turm' && q.turm !== wahl) return waehlen(q.turm); if (!schliessen()) V().filmAus();
    }
    // Schließt die oberste Ebene im Kampf → true, wenn etwas offen war
    function schliessen() { if (!info.hidden) { info.hidden = true; return true; } if (scharf) { scharf.el.classList.remove('an'); scharf = null; tippWeg('karte'); return true; } if (wahl) { karteZu(); return true; } return false; }
    function karteZu() { wahl = null; karte.hidden = true; flag(el, 'offen', false); V().setSelected(null); }
    function zurueck() { if (z) { abbruch(); return true; } if (!fundAuf && schliessen()) return true; app.pauseMenu(); return true; }
    function loslassen() { tippWeg(); if (z) abbruch(); info.hidden = true; if (scharf) schliessen(); }

    /* ---------- Turmkarte ---------- */
    let karteNr = '', karteTeile = null, karteWeg = false, wegAb = 0;
    function waehlen(t) { schliessen(); wahl = t; karteNr = ''; karteWeg = false; karte.hidden = false; flag(el, 'offen', true); karteMalen(); V().setSelected(t); }
    function karteMalen() {
      const g = G(), t = wahl; if (!t) return; if (!g.towers.includes(t)) { schliessen(); return; }
      const O = g.upgradeOptions(t), W = g.titanVon(t), nr = t.id + '/' + t.kind + t.lvl + (t.branch || '') + t.mode + (W ? W.titan : '') + t.kette + t.links.map(l => l.id).join() + Math.round((t.stats.dmg || t.stats.dps || 0) * 10) + Math.round((t.stats.rate || 0) * 100);
      if (nr !== karteNr) {
        if (O.length > 1 && !karteWeg) wegAb = performance.now() + 380; karteWeg = O.length > 1; // Doppeltipp auf „Stufe 2“ darf keinen Weg kaufen
        karteNr = nr; const T = TD.turm(t.kind), titan = !!T.titan, name = t.branch ? T[t.branch].name : T.name, Z = TD.TARGETS.find(q => q.id === t.mode), zielt = !!(t.stats.dmg || t.stats.dps) && !t.stats.strongest && !['nova', 'hangar', 'miner'].includes(t.kind) && t.stats.werk !== 'mahl' && !(t.stats.kegel > 3), N = [...new Set(t.links.filter(l => l.id !== 'strom').map(l => l.id))];
        // Was ein Ausbau bringt: nur die Werte, die sich ändern
        const mehr = o => { const A = U.werte(t.kind, t.stats), B = o.stats ? U.werte(t.kind, o.stats) : []; return B.map(([n, w]) => { const a = A.find(q => q[0] === n); return a && a[1] !== w ? h('span', null, n + ' ', h('i', null, a[1]), ' → ', h('b', null, w)) : null; }).filter(Boolean); };
        const hoch = O.map(o => { const b = knopf('knopf haupt hoch', () => { if (O.length > 1 && performance.now() < wegAb) return; if (!g.upgrade(t, o.branch)) { ui.toast(GRUND.energie, 'nein', 1200); U.ruckeln(energie); } }, null, O.length > 1 && U.bild('tower', t.kind, o.lvl, o.branch, 44), h('span', null, h('b', null, O.length > 1 ? o.name : 'Stufe ' + o.lvl), h('small', null, O.length > 1 ? o.desc : mehr(o))), h('em', null, icon('blitz'), String(o.cost))); return { o, b }; });
        let sicher = 0; const vk = knopf('kk', () => { if (performance.now() < sicher) return verkaufen(t); sicher = performance.now() + 2500; vk.classList.add('sicher'); put(vk.lastChild, 'Sicher?'); setTimeout(() => { vk.classList.remove('sicher'); put(vk.lastChild, '+' + g.sellValue(t)); }, 2500); }, { 'aria-label': 'Verkaufen' }, icon('muell'), h('small', null, '+' + g.sellValue(t)));
        karteTeile = { hoch };
        const chips = [t.kette > 1 ? h('span', { style: '--z:' + TD.STROM.farbe }, 'Kette +' + Math.round(g.kettenBonus(t.kette) * 100) + '\u00A0%') : h('span', { class: 'leer' }, 'Ohne Verbindung'), ...N.map(id => h('span', { style: '--z:' + TD.COMBOS[id].farbe }, TD.COMBOS[id].name)), t.feld && h('span', { style: '--z:' + TD.FELDER[t.feld].farbe }, TD.FELDER[t.feld].name)].filter(Boolean);
        const taten = [...hoch.map(q => q.b), W && knopf('knopf haupt hoch titan', () => { const w = g.titanVon(t); if (w) g.titan(t); }, null, h('span', null, h('b', null, 'Zum Titan verschmelzen'), h('small', null, S.p.titanen[W.titan] ? TD.TITANEN[W.titan].name : 'Unbekannter Titan'))), !O.length && !W && h('div', { class: 'voll' }, werteZeile(t.kind, t.stats), !titan && h('p', { class: 'fein' }, TD.TITAN_ORDER.some(id => TD.TITANEN[id].a === t.kind || TD.TITANEN[id].b === t.kind) ? 'Höchststufe. Mit dem passenden Partner auf Stufe 4 wird ein Titan daraus.' : 'Höchststufe erreicht.'))].filter(Boolean);
        karte.replaceChildren(h('div', { class: 'kopf' }, U.bild('tower', t.kind, t.lvl, t.branch, 48), h('div', null, h('h2', null, name), h('div', { class: 'bund' }, !titan && h('span', { class: 'punkte' }, [1, 2, 3, 4].map(i => h('i', { class: i <= t.lvl ? 'an' : '' }))), chips)),
          zielt && knopf('kk', () => { const i = TD.TARGETS.findIndex(q => q.id === t.mode); g.setMode(t, TD.TARGETS[(i + 1) % TD.TARGETS.length].id); }, { 'aria-label': 'Ziel wechseln' }, icon('ziel'), h('small', null, Z ? Z.name : 'Ziel')), vk, knopf('kk zu', () => schliessen(), { 'aria-label': 'Schließen' }, icon('zu'))), h('div', { class: 'taten' + (O.length > 1 ? ' zwei' : '') }, taten));
        V().setSelected(t, O.length === 1 && O[0].stats ? O[0].stats.range : 0); V().deckel = innerHeight - karte.getBoundingClientRect().top;
      }
      for (const q of karteTeile.hoch) flag(q.b, 'arm', g.energy < q.o.cost);
    }

    /* ---------- Funde: 1 aus 3 ---------- */
    function fundeAuf() {
      const g = G(); fundAuf = true; fundAb = performance.now() + 380; schliessen(); funde.replaceChildren(h('h2', null, 'Wähle einen Fund'), ...g.angebot.map((id, i) => {
        const F = TD.FUNDE[id], A = TD.FUND_ARTEN[F.art];
        return knopf('fund', () => { if (performance.now() < fundAb || !fundAuf) return; if (g.nimm(id)) { S.p.funde.includes(id) || S.p.funde.push(id); fundAuf = false; funde.hidden = true; } }, { style: `--z:${A.farbe};--i:${i}` }, F.nur ? U.bild('tower', F.nur, 2, null, 72) : icon(FUNDBILD[id] || FUNDBILD[F.art], 'gross'), h('div', null, h('small', null, A.name), h('b', null, F.name), h('p', null, F.desc)));
      }));
      funde.hidden = false; funde.classList.remove('rein'); void funde.offsetWidth; funde.classList.add('rein');
    }
    const FUNDBILD = { netz: 'welle', umbau: 'regler', regel: 'geschenk', glaskanone: 'wucht', weitblick: 'ziel', lauffeuer: 'flamme', sproede: 'splitter', notstrom: 'blitz', ladegeraet: 'zeitriss', vorrat: 'beute', starkstrom: 'blitz', verteiler: 'endlos', einzel: 'turm' };

    /* ---------- Hinweise: jeder kommt genau dann, wenn er hilft, und geht, sobald man es getan hat ---------- */
    const gelernt = id => M.gesehen(S.p, id), lernen = id => { if (M.merken(S.p, id)) S.touch(); if (tippJetzt && tippJetzt.id === id) tippWeg(id); };
    function tippSetzen(text, id, von, nach) { tippJetzt = { id, von, nach, t: 0 }; put(tipp, text); tipp.className = 'tipp da'; }
    function tippWeg(id) { if (tippJetzt && (!id || tippJetzt.id === id)) { tippJetzt = null; tipp.className = 'tipp'; hand.className = 'hand'; } }
    // Guter Platz für den nächsten Turm: nah an viel Bahn und, wenn schon einer steht, mit Verbindung
    function bestesFeld(kind) {
      const g = G(), geo = TD.mapGeo(g.map); let b = null, s0 = -1; for (const { x, y } of geo.plaetze) {
        if (y < 1 || y > TD.ROWS - 3 || g.frei(x, y)) continue; let s = 0; for (const p of geo.paths) for (let d = 0; d < p.len; d += 0.4) { const q = p.at(d); if (TD.dist2(q.x, q.y, x, y) < 4) s += 1; } if (g.towers.length) { const B = g.bund({ karte: kind }, x, y).bund; if (!B.length) continue; s += B.some(q => q.id !== 'strom') ? 30 : 0; } if (s > s0) { s0 = s; b = [x, y]; }
      } return b;
    }
    const amFeld = (x, y) => () => V().project(x, y, 0.3), amKnopf = b => () => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    function hinweise() {
      const g = G(); if (z || fundAuf || scharf || !info.hidden || g.state === 'gewonnen' || g.state === 'verloren') return; const j = tippJetzt && tippJetzt.id, ruhe = g.state === 'bereit';
      if (ruhe && !g.towers.length) { if (j !== 'bauen') { const k = karten[0], f = bestesFeld(k.kind); if (f) tippSetzen('Zieh einen Turm auf ein Feld neben der Bahn', 'bauen', gelernt('bauen') ? null : amKnopf(k.b), amFeld(f[0], f[1])); } return; } if (j === 'bauen') tippWeg('bauen');
      if (ruhe && !gelernt('verbinden')) { if (j === 'verbinden') { if (karten.some(q => q.kind !== g.towers[0].kind && g.energy >= g.price(q.kind, 1, null))) return; tippWeg('verbinden'); } const a = g.towers[0], k = karten.find(q => TD.comboVon(q.kind, a.kind) && g.energy >= g.price(q.kind, 1, null)) || karten.find(q => q.kind !== a.kind && g.energy >= g.price(q.kind, 1, null)), f = k && bestesFeld(k.kind); if (f) return tippSetzen('Setz einen anderen Turm daneben: Sie verbinden sich', 'verbinden', amKnopf(k.b), amFeld(f[0], f[1])); }
      else if (j === 'verbinden') tippWeg('verbinden');
      if (ruhe && !gelernt('los')) { if (j !== 'los') tippSetzen('Unten siehst du, wer kommt. Bereit? Dann drück Los', 'los'); return; } if (j === 'los') tippWeg('los');
      if (tippJetzt) { tippJetzt.t += 0.5; if (tippJetzt.t > 9) { const id = tippJetzt.id; lernen(id); tippWeg(id); } return; }
      if (!gelernt('titan')) { const t = g.towers.find(q => g.titanVon(q)); if (t) { const o = g.titanVon(t).ziel; return tippSetzen('Diese zwei werden zum Titan. Zieh sie zusammen!', 'titan', amFeld(t.x, t.y), amFeld(o.x, o.y)); } }
      if (!gelernt('stufe') && g.wave > 0) { const t = g.towers.find(q => g.upgradeOptions(q).some(o => o.ok)); if (t && !wahl) return tippSetzen('Tippe auf einen Turm, um ihn auszubauen', 'stufe', amFeld(t.x, t.y), amFeld(t.x, t.y)); }
      if (!gelernt('feld') && ruhe && g.wave > 1 && g.map.felder.length && g.energy > 90) { const f = g.map.felder.find(q => !g.towers.some(t => g.feldAn(t.x, t.y) === q)), t = g.towers[0]; if (f) return tippSetzen(TD.FELDER[f.art].name + ': ' + TD.FELDER[f.art].desc, 'feld', t ? amFeld(t.x, t.y) : null, amFeld(f.x, f.y)); }
      if (!gelernt('kraft') && !ruhe && g.wave > 2 && g.enemies.length > 9) { const k = kraefte.find(q => g.abilities[q.id].left <= 0 && g.kraefte[q.id].aim !== 'sofort'); if (k) { const e = g.enemies[Math.floor(g.enemies.length / 2)]; return tippSetzen('Superkraft bereit: zieh sie auf die Gegner', 'kraft', amKnopf(k.b), amFeld(e.x, e.y)); } }
    }

    /* ---------- Meldungen aus dem Kampf ---------- */
    // Unter dem Vorhang einmal unsichtbar zeichnen, was sonst mitten im Kampf zum ersten Mal erscheint und dabei stockt
    function vorzeichnen() {
      put(ansage.firstChild, 'Letzte Welle 1234567890 Koloss Titan'); put(ansage.lastChild, 'Meteoritenschauer, Sonnensturm'); ansage.className = 'ansage probe'; ui.vorzeichnen(true);
      const g = G(), arten = new Set(); if (!g) return; for (let n = 1; n <= Math.min(g.waveCount, 20); n++) for (const q of g.waveInfo(n)) arten.add(q.type);
      const P = h('div', { class: 'probe probekasten' }, h('button', { class: 'kraft', tabindex: -1 }, icon('ziel')), h('button', { class: 'kraft laedt', tabindex: -1, style: '--v:.4' }, icon('ziel'), h('small', null, '12')), h('button', { class: 'los ruft', tabindex: -1 }, h('b', null, 'Los')), h('div', { class: 'vorschau' }, [...arten].map(a => h('i', null, U.bild('enemy', a, 1, null, 44), h('b', null, '9')))),
        h('div', { class: 'turmkarte' }, h('div', { class: 'kopf' }, h('div', { class: 'bund' }, h('span', { style: '--z:#7FE9FF' }, 'Kette')), h('button', { class: 'kk', tabindex: -1 }, icon('ziel'), h('small', null, 'Ziel'))), h('div', { class: 'taten zwei' }, h('button', { class: 'knopf haupt hoch', tabindex: -1 }, h('b', null, 'Stufe')), h('button', { class: 'knopf haupt hoch titan', tabindex: -1 }, 'Titan'))), h('button', { class: 'fund', tabindex: -1, style: '--z:#FFC65C' }, icon('geschenk', 'gross'), 'Fund'), h('div', { class: 'zettel da gut' }, 'Funkenmunition'), h('div', { class: 'zettel da nein' }, 'Energie'));
      el.append(P); setTimeout(() => P.remove(), 1200);
      setTimeout(() => { if (ansage.classList.contains('probe')) ansage.className = 'ansage'; ui.vorzeichnen(false); }, 1200);
    }
    let ansageUhr = 0; function rufeAus(a, b, farbe, cls) { put(ansage.firstChild, a); put(ansage.lastChild, b || ''); stil(ansage, '--z', farbe || 'var(--a)'); ansage.className = 'ansage'; void ansage.offsetWidth; ansage.className = 'ansage da ' + (cls || ''); clearTimeout(ansageUhr); ansageUhr = setTimeout(() => { ansage.className = 'ansage'; }, 2200); }
    function rufen() { const g = G(); if (!bereit() || g.state !== 'bereit' || g.angebot) return; info.hidden = true; if (!g.towers.length) { ui.toast('Bau erst einen Turm', 'nein'); return; } if (app.welle()) lernen('los'); }
    function onEvents(ev) {
      const g = G();
      for (const e of ev) switch (e.t) {
        case 'build': lernen('bauen'); break; case 'link': lernen('verbinden'); if (TD.COMBOS[e.id] && !gelernt('bund-' + e.id) && !tippJetzt) { tippSetzen(TD.COMBOS[e.id].name + ': ' + TD.COMBOS[e.id].desc, 'bund-' + e.id); tippJetzt.t = 4; } break; case 'upgrade': lernen('stufe'); break; case 'ability': lernen('kraft'); break;
        case 'versetzt': if (e.tower === wahl) schliessen(); lernen('feld'); break;
        case 'titan': lernen('titan'); if (wahl) schliessen(); rufeAus(TD.TITANEN[e.id].name, S.p.titanen[e.id] ? 'Titan' : 'Neuer Titan entdeckt', TD.TITANEN[e.id].farbe, 'titan'); break;
        case 'wave': lernen('los'); welleSumme = summe(e.n); welleWeg = 0; if (e.art === 'boss') { const b = g.waveInfo(e.n).find(q => TD.ENEMIES[q.type].boss); rufeAus(b ? TD.ENEMIES[b.type].name : 'Boss', b ? TD.ENEMIES[b.type].desc : '', 'var(--f)', 'boss'); } else rufeAus(e.n === g.waveCount ? 'Letzte Welle' : 'Welle ' + e.n, '', 'var(--a)', 'klein'); break;
        case 'pause': fundWarte = e.fund ? 1.1 : 0; if (!e.fund) ui.toast('Welle geschafft', '', 1400); break;
        case 'himmel': if (e.an) { const H = TD.HIMMEL[e.id]; rufeAus(H.name, H.kurz, H.farbe); } break;
        case 'notstrom': ui.toast('Notstrom: Alle Türme feuern doppelt', 'gold', 1600); break;
        case 'kill': welleWeg++; break; case 'split': case 'summon': welleSumme++; break;
        case 'leak': welleWeg++; huelle.classList.remove('trifft'); void huelle.offsetWidth; huelle.classList.add('trifft'); break;
        case 'won': rufeAus('Gewonnen', '', 'var(--gold)', 'titan'); break; case 'lost': rufeAus('Der Kern fällt', '', 'var(--rot)'); break;
      }
    }

    /* ---------- Je Bild ---------- */
    function vorBild(dt) {
      if (app.screen !== 'kampf') { zeit = 1; return; } const soll = z && z.an && z.art !== 'wisch' ? 0.7 : 1; zeit += (soll - zeit) * Math.min(1, dt * 5); // beim Umbauen nur ein wenig und weich langsamer
      if (Math.abs(soll - zeit) < 0.01) zeit = soll;
      if (z && !z.an && z.art === 'leer' && !z.tot && !scharf && performance.now() - z.t > GREIFEN && G().towers.length) { z.art = 'ring'; z.an = true; z.sx = z.x; z.sy = z.y; z.x0 = z.x; z.y0 = z.y; z.hub = 0; z.sy -= 74; ring.className = 'greifring da'; zielen(); }
      if (z && z.art === 'ring' && z.auf && performance.now() - z.seit > 150) { const t = z.auf; z.art = 'turm'; z.turm = t; z.x0 = z.x; z.y0 = z.y; fassen(t); z.hub = 0; ring.className = 'greifring'; anheben(); zielen(); }
      if (z && z.an && z.art !== 'wisch' && z.art !== 'ring') zielen();
    }
    function zeitlupe(sicht) { return fundAuf ? sicht ? 0.35 : 0 : zeit; }
    let halb = 0;
    function tick(dt) {
      const g = G(); if (!g) return; uhr += dt; if (fundWarte > 0) fundWarte -= dt; if (!fundAuf && g.angebot && !z && !app.paused && g.state === 'bereit' && fundWarte <= 0) fundeAuf(); if (fundAuf && !g.angebot) { fundAuf = false; funde.hidden = true; }
      if (tippJetzt && tippJetzt.von && !z && !app.paused) { const a = tippJetzt.von(), b = tippJetzt.nach(), u = (uhr % 1.9) / 1.9, k = clamp((u - 0.15) / 0.55, 0, 1), e = k * k * (3 - 2 * k); hand.className = 'hand da' + (u > 0.08 && u < 0.78 ? ' druck' : ''); hand.style.transform = `translate(${a.x + (b.x - a.x) * e}px, ${a.y + (b.y - a.y) * e}px)`; hand.style.opacity = u > 0.85 ? (1 - u) / 0.15 : Math.min(1, u * 10); } else hand.className = 'hand';
      if ((halb += dt) < 0.08) return; tippUhr += halb; const DT = halb; halb = 0; if (tippUhr > 0.5) { tippUhr = 0; if (!app.paused) hinweise(); }
      const an = g.state === 'welle', dE = g.energy - energieZeigt; energieZeigt = Math.abs(dE) < 1 ? g.energy : energieZeigt + dE * Math.min(1, DT * 9);
      put(energie.children[1], nf[0].format(Math.floor(energieZeigt)));
      put(huelle.lastChild, String(g.hull)); flag(huelle, 'knapp', g.hull <= g.maxHull * 0.35);
      put(welleN, g.wave ? 'Welle ' + g.wave + (g.endlos ? '' : ' von ' + g.waveCount) : g.endlos ? 'Endlos' : g.waveCount + ' Wellen'); stil(wellenBalken, 'transform', `scaleX(${an ? clamp(welleWeg / Math.max(1, welleSumme), 0, 1).toFixed(3) : g.waveCount ? 1 : 0})`);
      flag(el, 'planung', !an && g.state === 'bereit'); { const aus = g.state === 'gewonnen' || g.state === 'verloren'; flag(el, 'vorbei', aus); if (aus && wahl) karteZu(); } flag(los, 'ruht', !g.canStartWave()); flag(los, 'ruft', g.canStartWave() && g.towers.length > 1); if (!an) vorschauMalen(); else if (!info.hidden) info.hidden = true;
      for (const k of karten) { const p = g.price(k.kind, 1, null); put(k.p, String(p)); flag(k.b, 'arm', g.energy < p); stil(k.b, '--v', clamp(g.energy / p, 0, 1).toFixed(2)); }
      for (const k of kraefte) { const a = g.abilities[k.id]; flag(k.b, 'laedt', a.left > 0); flag(k.b, 'ruht', !an); stil(k.b, '--v', (1 - a.left / a.max).toFixed(3)); put(k.s, a.left > 0 ? String(Math.ceil(a.left)) : ''); }
      if (wahl) karteMalen();
    }
    return { el, start, ende, messen, zurueck, loslassen, vorBild, zeitlupe, tick, onEvents, neu() { karteNr = ''; } };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
