/* Sternwall – Bossjagd und Erfolge.
   Bossjagd: acht Bosse hintereinander auf der Endloskarte jeder Welt, mit viel Startenergie. Drei Pokale für 4, 6 und 8 Wellen.
   Erfolge: zwölf Ziele mit je drei Stufen; jede Stufe bringt Module zum Abholen. Rein und ohne DOM. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, M = TD.Meta;
  const int = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? Math.floor(TD.clamp(v, a, b)) : d, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

  /* ---------- Bossjagd ---------- */
  TD.JAGD_BOSSE = 8; TD.JAGD_POKALE = [4, 6, 8];
  TD.JAGD_ZAEH = { aurora: 2.66, glut: 1.45, eis: 1.66, smaragd: 2.2, station: 1.59, wrack: 1.74, meer: 1.32, nest: 1.52 }; // tools/bot.js jagd
  TD.JAGD_AB = {}; for (const s of TD.SECTOR_ORDER) TD.JAGD_AB[s] = TD.LEVEL.reduce((a, q, i) => q.sektor === s ? i + 1 : a, 0); // öffnet sich mit dem letzten Level der Welt
  TD.jagdOpts = function (sektor, seed) {
    const S = TD.SECTORS[sektor], E = TD.endlosOpts(sektor, seed), B = ['koloss', 'leviathan', 'koenigin'], i0 = B.indexOf(S.boss), zwei = E.map.paths.length > 1, pool = Object.keys(S.pool).filter(t => t !== 'laeufer' && t !== 'drohne' && TD.ENEMIES[t].w < 5);
    const waves = Array.from({ length: TD.JAGD_BOSSE }, (_, i) => {
      const n = i + 1, zahl = n === 8 ? 3 : n > 3 ? 2 : 1, g = []; // die letzte Welle: alle drei zugleich
      for (let j = 0; j < zahl; j++) g.push({ e: B[(i0 + i + j) % 3], n: 1, gap: 1, at: 3 + j * 6, hp: [1, 0.68, 0.56][zahl - 1], path: zwei ? (i + j) % 2 : null });
      // Geleit: wechselt zwischen Schwarm und den Eigenheiten der Welt, damit Bossjäger allein nicht reichen
      const e = i % 2 ? pool[(i >> 1) % pool.length] : i % 4 ? 'drohne' : 'laeufer', viel = Math.max(1, Math.round((3 + n) / TD.ENEMIES[e].w)); for (let j = 0; j < 4; j++) g.push({ e, n: viel, gap: +(TD.ENEMIES[e].r * 2.6 / TD.ENEMIES[e].speed).toFixed(2), at: 1 + j * 6, path: zwei ? j % 2 : null });
      return { art: 'boss', g };
    });
    return { map: E.map, waves, zaeh: E.zaeh * TD.JAGD_ZAEH[sektor], grow: 1.4, tiefe: 2, himmel: {}, start: 1100, topf: [260, 40], seed };
  };
  M.jagdOffen = (p, sektor) => M.sterneVon(p, TD.JAGD_AB[sektor], 0) > 0;
  M.pokale = (p, sektor) => TD.JAGD_POKALE.filter(n => (p.jagd[sektor] || 0) >= n).length;
  M.modusOffen = (p, z) => z.level ? M.stufeOffen(p, z.level, z.stufe) : z.jagd ? M.jagdOffen(p, z.sektor) : M.endlosOffen(p, z.sektor);

  /* ---------- Erfolge ---------- */
  const e = (name, text, ab, wert, namen) => ({ name, text: i => text.replace('#', namen ? namen[i] : ab[i].toLocaleString('de-DE')), ab, wert });
  TD.ERFOLGE = {
    besiegt: e('Verteidiger', '# Gegner besiegt', [300, 3000, 15000], p => p.zahl.besiegt),
    sterne: e('Sternensammler', '# Sterne gesammelt', [12, 50, 120], p => M.sterne(p)),
    heil: e('Unversehrt', '# Level mit drei Sternen', [3, 14, 32], p => Object.values(p.level).reduce((s, l) => s + l.filter(n => n === 3).length, 0)),
    bosse: e('Bossjäger', '# Bosse zerstört', [3, 25, 100], p => p.zahl.bosse),
    pokale: e('Trophäenwand', '# Pokale aus der Bossjagd', [2, 9, 24], p => TD.SECTOR_ORDER.reduce((s, k) => s + M.pokale(p, k), 0)),
    endlos: e('Ausdauer', 'Welle # im Endlos', [10, 20, 30], p => TD.SECTOR_ORDER.reduce((s, k) => Math.max(s, p.endlos[k] ? p.endlos[k].welle : 0), 0)),
    kette: e('Netzbauer', 'Kette aus # Türmen', [4, 7, 10], p => p.zahl.kette),
    titanen: e('Titanenschmied', 'Titanen gebaut: #', [1, 12, 50], p => p.zahl.titanen),
    gebaut: e('Baumeister', '# Türme gebaut', [60, 400, 1500], p => p.zahl.gebaut),
    gestuft: e('Ausbauer', '# Mal ausgebaut', [60, 500, 2000], p => p.zahl.gestuft),
    rang: e('Meister', 'Ein Turm auf Rang #', [4, 7, 10], p => TD.TOWER_ORDER.reduce((s, k) => Math.max(s, M.rang(p, k).rang), 0)),
    modul: e('Veredler', 'Ein Modul wird #', [2, 3, 5], p => Object.values(p.modul).reduce((s, q) => Math.max(s, q.r + 1), 0), ['selten', 'episch', 'mythisch'])
  };
  TD.ERFOLG_ORDER = Object.keys(TD.ERFOLGE); TD.ERFOLG_LOHN = [3, 6, 12];
  // Stand: abgeholte Stufen, erreichte Stufen, nächstes Ziel
  M.erfolg = function (p, id) { const E = TD.ERFOLGE[id], wert = E.wert(p), geholt = p.erfolg[id] || 0, da = E.ab.filter(n => wert >= n).length, i = Math.min(geholt, 2); return { wert, geholt, da, bereit: geholt < da, fertig: geholt === 3, ziel: E.ab[i], text: E.text(i), lohn: TD.ERFOLG_LOHN[i], modul: lohnModul(id, i) }; };
  const lohnModul = (id, i) => TD.MODUL_ORDER[(TD.ERFOLG_ORDER.indexOf(id) * 5 + i * 7) % TD.MODUL_ORDER.length];
  M.erfolgeBereit = p => M.hangarOffen(p) ? TD.ERFOLG_ORDER.filter(id => M.erfolg(p, id).bereit) : [];
  M.erfolgHolen = function (p, id) { const q = M.erfolg(p, id); if (!q.bereit || !M.hangarOffen(p)) return null; p.erfolg[id] = q.geholt + 1; const neu = M.modulGeben(p, q.modul, q.lohn); return { id: q.modul, n: q.lohn, neu }; };

  M.jagdPruefen = function (p, raw) {
    for (const s of TD.SECTOR_ORDER) { const n = int(obj(raw.jagd)[s], 0, TD.JAGD_BOSSE, 0); if (n) p.jagd[s] = n; }
    for (const id of TD.ERFOLG_ORDER) { const n = int(obj(raw.erfolg)[id], 0, 3, 0); if (n) p.erfolg[id] = n; }
  };
  M.jagdVereinen = function (roh, p, q) { for (const s in q.jagd) roh.jagd[s] = Math.max(q.jagd[s], p.jagd[s] || 0); for (const id in q.erfolg) roh.erfolg[id] = Math.max(q.erfolg[id], p.erfolg[id] || 0); };

  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
