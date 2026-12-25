/* Sternwall – Ablauf: verbindet Kampf, Darstellung, Oberfläche und Spielstand.
   Feste Zeitschritte, Zeitlupe beim Ziehen, Pause, Sichern und Wiederaufnahme mitten im Kampf. */
(function (root) {
  'use strict';
  const TD = root.TD, S = TD.Save, M = TD.Meta, SICHERN_ALLE = 6;
  let view = null, ui = null, szene = null; // 'menu' oder 'kampf'
  let startet = false, acc = 0, zuletzt = 0, schluss = null, gestartet = false, anlauf = 0, seitSichern = 0, sichernGleich = false;

  const app = TD.app = {
    save: S, view: null, ui: null, game: null, screen: 'start', paused: false, bericht: null,
    get p() { return S.p; }, get kampf() { return S.kampf; }, get settings() { return S.data.settings; },

    // Zeigt einen Bildschirm; aus dem Kampf heraus wird vorher gesichert
    go(screen, daten) {
      if (app.screen === 'kampf') { sichern(); return ui.vorhang('', '', () => { verlassen(); zeigeMenue(); wechseln(screen, daten); }); }
      wechseln(screen, daten);
    },
    // ziel = { level, stufe } oder { sektor }
    starten(ziel) {
      if (startet || !M.modusOffen(S.p, ziel)) return;
      S.kampf = M.kampf(S.p, ziel, (Math.random() * 0xffffffff) >>> 0); S.touch(); app.fortsetzen();
    },
    fortsetzen() {
      const k = S.kampf; if (!k || startet) return; startet = true; app.bericht = null;
      const q = k.level && TD.LEVEL[k.level - 1];
      ui.vorhang(q ? q.name : TD.SECTORS[k.sektor].name, q ? 'Level ' + k.level + ' · ' + TD.STUFEN[k.stufe].name : k.jagd ? 'Bossjagd' : 'Endlos', () => {
        startet = false; const da = S.kampf; if (!da) { verlassen(); zeigeMenue(); return wechseln('heim'); } // währenddessen kam ein anderer Stand
        let g = null; try { g = TD.createGame(M.kampfOpts(da)); if (!Array.isArray(g.towers) || g.wave > g.waveCount || g.state === 'gewonnen' || g.state === 'verloren') g = null; } catch (e) { console.warn('Kampfstand unbrauchbar', e); }
        if (!g) { da.save = null; g = TD.createGame(M.kampfOpts(da)); }
        beginne(g, da);
      });
    },
    // Nochmal dasselbe
    nochmal() { const k = app.bericht ? app.bericht.kampf : S.kampf, g = app.game; if (!k || startet) return; if (g && !app.bericht) { if ((g.endlos || k.jagd) && M.geschafft(g) > 0) { werten(); const B = app.bericht.beute; if (B.length) setTimeout(() => ui.toast('Beute: ' + B.map(q => q.n + '× ' + TD.MODULE[q.id].name.replace(/\u00AD/g, '')).join(', '), 'gold', 3500), 1600); } else M.titanenMerken(S.p, g); S.kampf = null; schluss = -1; } app.starten(k.level ? { level: k.level, stufe: k.stufe } : { sektor: k.sektor, jagd: k.jagd }); },
    // Kampf ohne Wertung verlassen; im Endlos zählt der Rekord
    aufgeben() { if (!app.game) return; ui.dialogWeg(); if ((app.game.endlos || S.kampf.jagd) && M.geschafft(app.game) > 0) return beende(); M.titanenMerken(S.p, app.game); S.kampf = null; S.touch(); schluss = -1; ui.vorhang('', '', () => { verlassen(); zeigeMenue(); wechseln('heim'); }); },
    ueberspringen() { if (app.game && app.game.state === 'gewonnen' && schluss > 0) beende(); },
    welle() { const g = app.game; if (!g || !g.canStartWave()) return false; g.startWave(); sichernGleich = true; return true; },
    pauseMenu() { if (app.screen !== 'kampf' || app.paused || schluss != null || !app.game) return; pausieren(true); ui.pause(); },
    weiter() { ui.dialogWeg(); pausieren(false); },
    sichernBald() { sichernGleich = true; },
    setting(k, v) { S.data.settings[k] = v; S.touch(); anwenden(); ui.settingsGeaendert(); }
  };

  function anwenden() { const s = S.data.settings, k = document.documentElement.classList; k.toggle('ruhig', s.effekte === 'ruhig'); k.toggle('links', s.links); if (view.effekte !== s.effekte) view.effekte = s.effekte; if (anwenden.q !== s.quality) view.setQuality(anwenden.q = s.quality); }
  function wechseln(screen, daten) { view.optikSetzen(M.optiken(S.p)); app.screen = screen; ui.show(screen, daten); }
  function verlassen() { if (app.game) { ui.kampfEndet(); view.attach(null); app.game = null; } schluss = null; pausieren(false); }
  function zeigeMenue() { szene = 'menu'; view.attach(null); view.showMenu(ui ? ui.sektor() : 'aurora'); }
  function pausieren(an) { if (app.paused === an) return; app.paused = an; acc = 0; if (an) ui.loslassen(); }
  function beginne(g, k) {
    if (app.game) verlassen(); pausieren(false); app.game = g; app.bericht = null; anlauf = g.state === 'welle' ? 1.6 : 0; // nach dem Fortsetzen erst umsehen
    acc = 0; schluss = null; seitSichern = 0; szene = 'kampf'; view.optikSetzen(M.optiken(S.p)); ui.farben(k.sektor); view.loadMap(g.map, k.sektor); view.attach(g); wechseln('kampf'); view.vorbereiten(g);
  }

  /* ---------- Spielstand und Ende ---------- */
  function sichern() {
    const g = app.game, k = S.kampf; if (!g || !k || startet || app.screen !== 'kampf' || g.state === 'gewonnen' || g.state === 'verloren') return; seitSichern = 0; sichernGleich = false;
    try { const d = g.serialize(); if (d) { k.save = d; S.touch(); } } catch (e) { console.warn('Sichern', e); }
  }
  // Wertet sofort und speichert; gezeigt wird der Bericht erst nach dem letzten Funken
  function werten() { const k = S.kampf; if (!k || app.bericht) return; app.bericht = M.abrechnen(S.p, k, app.game); k.save = null; S.kampf = null; S.touch(); S.flush(true); }
  function beende() { werten(); schluss = -1; ui.vorhang('', '', () => { const b = app.bericht; verlassen(); app.bericht = b; zeigeMenue(); wechseln(b ? 'bericht' : 'heim'); }); }

  /* ---------- Schleife ---------- */
  function schritt(dt) {
    const g = app.game; if (anlauf > 0) { anlauf -= dt; return; }
    acc += dt * S.data.settings.speed * view.tempo * ui.zeitlupe();
    // Safari rundet die Bildzeit auf ganze Millisekunden: Mit etwas Vorgriff bleiben es bei 60 Hz trotzdem gleich viele Schritte je Bild
    let n = Math.max(0, Math.min(8, Math.floor(acc / TD.DT + 0.25))); acc -= n * TD.DT; if (acc > TD.DT) acc = 0; // Rückstand verwerfen statt aufholen
    while (n-- > 0) g.step();
    if (g.state === 'gewonnen' || g.state === 'verloren') {
      if (schluss == null) { schluss = g.state === 'gewonnen' ? 3 : 2.4; ui.loslassen(); werten(); } else if (schluss > 0 && (schluss -= dt) <= 0) beende();
    } else if ((seitSichern += dt) > SICHERN_ALLE || sichernGleich) sichern();
  }
  function meldungen(g) {
    const ev = g.events; if (!ev.length) return;
    view.onEvents(ev); if (view.finaleDauer && schluss > 0 && ev.some(e => e.t === 'won')) schluss = view.finaleDauer;
    ui.onEvents(ev); if (ev.some(e => e.t === 'pause' || e.t === 'titan' || e.t === 'funde')) sichernGleich = true; ev.length = 0;
  }
  let grafikWeg = 0;
  function bild(jetzt) {
    requestAnimationFrame(bild); const dt = Math.min(0.1, Math.max(0, (jetzt - zuletzt) / 1000)); zuletzt = jetzt; if (document.hidden) return;
    if (view.verloren) { // Grafikspeicher entzogen: Kampf anhalten, notfalls Neuladen anbieten
      if (!grafikWeg) app.pauseMenu(); if ((grafikWeg += dt) > 6 && !app.gemeldet) { app.gemeldet = true; root.ladeFehler('Dein Gerät hat die 3D-Grafik beendet. Dein Stand ist gesichert, lade die Seite neu.'); } return ui.tick(dt);
    }
    grafikWeg = 0; ui.vorBild(dt); if (app.screen === 'kampf' && app.game && !app.paused && view.bereit()) schritt(dt); if (app.game) meldungen(app.game);
    view.frame(app.paused ? 0 : dt * (szene === 'kampf' ? view.tempo * ui.zeitlupe(true) : 1)); ui.tick(dt);
  }

  /* ---------- Start ---------- */
  function start(alt) {
    if (gestartet) return; gestartet = true; clearTimeout(root.ladeUhr);
    if (!root.THREE) return root.ladeFehler('Die 3D-Bibliothek ließ sich nicht laden. Prüfe deine Verbindung und versuch es nochmal.');
    S.load();
    try { view = app.view = TD.createView(document.getElementById('szene')); } catch (e) { console.error(e); return root.ladeFehler('Dein Browser konnte die 3D-Ansicht nicht starten. Schließ andere Tabs und versuch es nochmal.'); }
    ui = app.ui = TD.createUI(app); anwenden(); zeigeMenue(); wechseln('heim'); const mitten = alt && alt.screen === 'kampf' && S.kampf;
    zuletzt = performance.now(); requestAnimationFrame(t => { zuletzt = t; bild(t); });
    const laden = document.getElementById('laden'); requestAnimationFrame(() => requestAnimationFrame(() => { laden.classList.add('weg'); setTimeout(() => { if (laden.className === 'weg') laden.hidden = true; }, 500); }));
    if (mitten) app.fortsetzen(); // Seite wurde mitten im Kampf erneuert

    // Konto-Speicher kommt irgendwann oder nie. Mitten im Kampf läuft der Kampf weiter, der Fortschritt wird vereint.
    S.connect(neu => {
      const imKampf = !!app.game || startet; if (imKampf) neu.spiel.kampf = S.kampf; S.data = neu; anwenden(); ui.settingsGeaendert();
      if (!imKampf && app.screen !== 'bericht') ui.frisch(); // offene Seiten zeigen und ändern sonst weiter den alten Stand
    });
  }

  // touchstart steht hier, weil Safari :active (Knopf gibt nach) nur mit einem touchstart-Horcher zeigt
  addEventListener('touchstart', () => {}, { passive: true });
  // Safari: kein Zoomen der Seite, kein Gummiband; rollen darf nur, was mit data-rollt gekennzeichnet ist und auch wirklich überläuft
  const rollt = z => { const r = z.closest && z.closest('[data-rollt]'); return !!r && (r.scrollHeight > r.clientHeight + 1 || r.scrollWidth > r.clientWidth + 1); };
  for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', e => { if (e.cancelable && !rollt(e.target)) e.preventDefault(); }, { passive: false });
  document.addEventListener('selectstart', e => { if (!(e.target.closest && e.target.closest('textarea'))) e.preventDefault(); });
  document.addEventListener('contextmenu', e => e.preventDefault());

  addEventListener('resize', () => { if (view) { view.resize(); ui.messen(); } });
  document.addEventListener('visibilitychange', () => { if (!view) return; if (document.hidden) { if (app.screen === 'kampf') { sichern(); app.pauseMenu(); } S.flush(true); } else zuletzt = performance.now(); });
  addEventListener('pagehide', () => { if (view) { sichern(); S.flush(true); } });

  // Neue Fassung der Seite im offenen Tab: Stand mitnehmen und dort weitermachen
  const hot = root.claude && root.claude.hot;
  if (hot && typeof hot.snapshot === 'function') hot.snapshot(() => { if (view) { sichern(); S.flush(true); } return { screen: app.screen }; });
  if (hot && typeof hot.ready === 'function') hot.ready(start); else start((hot && hot.data) || null);
})(typeof globalThis !== 'undefined' ? globalThis : this);
