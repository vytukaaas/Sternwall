/* Sternwall – Fortschritt: Sterne, freigeschaltete Türme, Team, Superkräfte, Rekorde, entdeckte Titanen.
   Rein und ohne DOM. p = Profil aus M.neu(); alles, was von außen kommt, geht vorher durch M.pruefen(). */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, M = TD.Meta = {};
  const int = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? Math.floor(TD.clamp(v, a, b)) : d;
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, arr = v => Array.isArray(v) ? v : [];
  const ZAHLEN = ['kaempfe', 'siege', 'besiegt', 'gebaut', 'gestuft', 'versetzt', 'titanen', 'bosse', 'kette'];

  M.neu = () => ({ level: {}, endlos: {}, deck: TD.TOWERS_START.slice(), kraft: { wahl: TD.ABILITY_START.slice(), st: {} }, titanen: {}, funde: [], turm: {}, modul: {}, jagd: {}, erfolg: {}, gesehen: [], zahl: ZAHLEN.reduce((o, k) => (o[k] = 0, o), {}) });

  M.pruefen = function (raw) {
    raw = obj(raw); const p = M.neu();
    TD.LEVEL.forEach((q, i) => { const s = arr(obj(raw.level)[i + 1]); const t = [0, 1, 2].map(k => int(s[k], 0, 3, 0)); if (t.some(Boolean)) p.level[i + 1] = t; });
    for (const id of TD.SECTOR_ORDER) { const e = obj(obj(raw.endlos)[id]), w = int(e.welle, 0, 9999, 0); if (w) p.endlos[id] = { welle: w, besiegt: int(e.besiegt, 0, 1e9, 0), zeit: int(e.zeit, 0, 1e7, 0) }; }
    for (const id of TD.TITAN_ORDER) { const n = int(obj(raw.titanen)[id], 0, 1e6, 0); if (n) p.titanen[id] = n; }
    p.funde = TD.FUND_ORDER.filter(id => arr(raw.funde).includes(id));
    p.gesehen = [...new Set(arr(raw.gesehen).filter(s => typeof s === 'string' && s.length < 40))].slice(0, 200);
    for (const k of ZAHLEN) p.zahl[k] = int(obj(raw.zahl)[k], 0, 1e9, 0);
    p.deck = arr(raw.deck).filter(k => typeof k === 'string'); if (!p.deck.length) p.deck = TD.TOWERS_START.slice(); M.deckPruefen(p);
    M.hangarPruefen(p, raw); M.jagdPruefen(p, raw);
    const st = obj(obj(raw.kraft).st); let rest = M.sterne(p);
    for (const id of TD.ABILITY_ORDER) { // Nur was die Sterne auch hergeben
      const start = TD.ABILITY_START.includes(id), n = int(st[id], 0, 3, 0); let hat = start ? 1 : 0;
      while (hat < n && M.kraftPreis(id, hat) <= rest) { rest -= M.kraftPreis(id, hat); hat++; }
      if (hat > (start ? 1 : 0)) p.kraft.st[id] = hat;
    }
    p.kraft.wahl = arr(obj(raw.kraft).wahl).filter(id => typeof id === 'string'); M.kraftPruefen(p);
    return p;
  };

  /* ---------- Kampagne ---------- */
  M.sterneVon = (p, nr, stufe) => (p.level[nr] || [0, 0, 0])[stufe || 0];
  M.levelOffen = (p, nr) => nr >= 1 && nr <= TD.LEVEL.length && (nr === 1 || M.sterneVon(p, nr - 1, 0) > 0);
  M.stufeOffen = (p, nr, st) => M.levelOffen(p, nr) && (!st || M.sterneVon(p, nr, st - 1) > 0);
  M.sterne = p => Object.values(p.level).reduce((s, l) => s + l[0] + l[1] + l[2], 0);
  M.naechstes = p => { for (let i = 1; i <= TD.LEVEL.length; i++) if (!M.sterneVon(p, i, 0)) return i; return TD.LEVEL.length; };
  M.fertig = p => TD.LEVEL.every((q, i) => M.sterneVon(p, i + 1, 0) > 0);
  M.endlosOffen = (p, sektor) => M.sterneVon(p, TD.ENDLOS_AB[sektor], 0) > 0;
  M.endlosAb = sektor => TD.ENDLOS_AB[sektor];

  /* ---------- Türme: der erste Sieg in einem Level bringt einen neuen ---------- */
  M.turmAus = kind => TD.TOWERS_START.includes(kind) ? 0 : TD.LEVEL.findIndex(q => q.frei === kind) + 1; // 0 = von Anfang an
  M.hat = (p, kind) => { const n = M.turmAus(kind); return n === 0 || M.sterneVon(p, n, 0) > 0; };
  M.tuerme = p => TD.TOWER_ORDER.filter(k => M.hat(p, k));
  M.deckPruefen = p => { p.deck = [...new Set(p.deck)].filter(k => TD.TOWERS[k] && M.hat(p, k)).slice(0, TD.DECK_SIZE); for (const k of M.tuerme(p)) if (p.deck.length < TD.DECK_SIZE && !p.deck.includes(k)) p.deck.push(k); };
  // Ins Team; ist es voll, geht der Turm an Stelle von statt
  M.insTeam = function (p, kind, statt) {
    if (!M.hat(p, kind) || p.deck.includes(kind)) return false;
    if (p.deck.length < TD.DECK_SIZE) { p.deck.push(kind); return true; }
    const i = p.deck.indexOf(statt); if (i < 0) return false; p.deck[i] = kind; return true;
  };

  /* ---------- Superkräfte: bezahlt mit Sternen, die Sterne bleiben auf der Karte stehen ---------- */
  M.kraftStufe = (p, id) => p.kraft.st[id] || (TD.ABILITY_START.includes(id) ? 1 : 0);
  M.kraftPreis = (id, stufe) => stufe >= 3 ? Infinity : stufe ? TD.KRAFT_PREIS[stufe + 1] : TD.KRAFT_PREIS.neu;
  M.ausgegeben = p => TD.ABILITY_ORDER.reduce((s, id) => { for (let n = TD.ABILITY_START.includes(id) ? 1 : 0; n < M.kraftStufe(p, id); n++) s += M.kraftPreis(id, n); return s; }, 0);
  M.sterneFrei = p => M.sterne(p) - M.ausgegeben(p);
  M.kraftKaufen = function (p, id) { const n = M.kraftStufe(p, id); if (!TD.ABILITIES[id] || M.kraftPreis(id, n) > M.sterneFrei(p)) return false; p.kraft.st[id] = n + 1; return true; };
  M.kraftPruefen = p => { p.kraft.wahl = [...new Set(p.kraft.wahl)].filter(id => TD.ABILITIES[id] && M.kraftStufe(p, id)).slice(0, TD.BORD); for (const id of TD.ABILITY_START) if (p.kraft.wahl.length < TD.BORD && !p.kraft.wahl.includes(id)) p.kraft.wahl.push(id); };
  // An Bord: tauscht gegen statt (oder die erste)
  M.kraftWaehlen = function (p, id, statt) { if (!M.kraftStufe(p, id) || p.kraft.wahl.includes(id)) return false; const i = Math.max(0, p.kraft.wahl.indexOf(statt)); p.kraft.wahl[i] = id; return true; };

  M.gesehen = (p, id) => p.gesehen.includes(id);
  // Entdeckte Titanen bleiben auch dann im Buch, wenn der Kampf abgebrochen wird
  M.titanenMerken = (p, g) => { for (const id of g.titanen) p.titanen[id] = (p.titanen[id] || 0) + 1; };
  M.merken = (p, id) => { if (p.gesehen.includes(id)) return false; p.gesehen.push(id); return true; };

  /* ---------- Kampf ----------
     k = { level, stufe } oder { sektor }, dazu seed, deck, kraefte (beim Start festgehalten) und save (Zwischenstand) */
  M.kampf = function (p, ziel, seed) {
    const k = { seed: seed >>> 0, deck: p.deck.slice(), kraefte: p.kraft.wahl.map(id => ({ id, stufe: M.kraftStufe(p, id) })), ruest: M.ruestung(p, p.deck), save: null };
    if (ziel.level) { k.level = ziel.level; k.stufe = ziel.stufe || 0; k.sektor = TD.LEVEL[ziel.level - 1].sektor; } else { k.sektor = ziel.sektor; if (ziel.jagd) k.jagd = true; }
    return k;
  };
  M.kampfPruefen = function (raw) {
    const q = obj(raw), k = { seed: int(q.seed, 0, 0xffffffff, 1), deck: [...new Set(arr(q.deck))].filter(id => TD.TOWERS[id]).slice(0, TD.DECK_SIZE), kraefte: [], ruest: M.ruestPruefen(q.ruest), save: null };
    const da = new Set(); for (const a of arr(q.kraefte)) { const id = obj(a).id; if (TD.ABILITIES[id] && !da.has(id) && k.kraefte.length < TD.BORD) { da.add(id); k.kraefte.push({ id, stufe: int(a.stufe, 1, 3, 1) }); } }
    if (!k.deck.length || !k.kraefte.length) return null;
    if (q.level != null) { if (!TD.LEVEL[q.level - 1]) return null; k.level = q.level; k.stufe = int(q.stufe, 0, 2, 0); k.sektor = TD.LEVEL[q.level - 1].sektor; } else if (TD.endlosOpts && TD.SECTORS[q.sektor]) { k.sektor = q.sektor; if (q.jagd === true) k.jagd = true; } else return null;
    if (q.save && typeof q.save === 'object') { const text = JSON.stringify(q.save); if (text.length < 4e5) k.save = JSON.parse(text); if (k.save && k.save.v !== TD.STAND) return null; } // Zwischenstand nach alten Regeln: lieber neu beginnen als ein leeres Feld
    return k;
  };
  // Geschaffte Wellen: In der Planpause ist die letzte schon geschafft, mitten im Kampf zählt sie noch nicht
  M.geschafft = g => g.state === 'bereit' || g.state === 'gewonnen' ? g.wave : Math.max(0, g.wave - 1);
  M.kampfOpts = k => Object.assign({}, k.level ? TD.levelOpts(k.level, k.stufe) : k.jagd ? TD.jagdOpts(k.sektor, k.seed) : TD.endlosOpts(k.sektor, k.seed), { sektor: k.sektor, seed: k.seed, deck: k.deck, kraefte: k.kraefte, gear: M.gear(k.ruest || {}), resume: k.save });

  // Rechnet einen beendeten Kampf ab → Bericht für die Oberfläche
  M.abrechnen = function (p, k, g) {
    const sieg = g.state === 'gewonnen', b = { sieg, kampf: k, welle: g.wave, wellen: g.waveCount, besiegt: g.kills, zeit: Math.round(g.time), huelle: g.hull, maxHuelle: g.maxHull, zahl: Object.assign({}, g.zahl), titanen: g.titanen.slice(), funde: Object.assign({}, g.funde), kette: g.kette, sterne: 0, neueSterne: 0, frei: null, orte: [], titanNeu: [], rekord: false, alt: 0, beute: [], hangar: false, raenge: [], jagden: [], pokale: 0, neuePokale: 0, erfolge: [] };
    const jagden = TD.SECTOR_ORDER.filter(s => M.jagdOffen(p, s)), bereit = M.erfolgeBereit(p).map(id => id + M.erfolg(p, id).da); const orte = TD.SECTOR_ORDER.filter(s => M.endlosOffen(p, s)), hatte = M.tuerme(p), offen = M.hangarOffen(p);
    if (k.level && sieg) {
      b.sterne = TD.sterneFuer(g.hull, g.maxHull); const s = p.level[k.level] || (p.level[k.level] = [0, 0, 0]); b.neueSterne = Math.max(0, b.sterne - s[k.stufe]); s[k.stufe] = Math.max(s[k.stufe], b.sterne);
      b.frei = M.tuerme(p).find(t => !hatte.includes(t)) || null; b.orte = TD.SECTOR_ORDER.filter(s => M.endlosOffen(p, s) && !orte.includes(s)); if (b.frei) M.insTeam(p, b.frei); b.jagden = TD.SECTOR_ORDER.filter(s => M.jagdOffen(p, s) && !jagden.includes(s));
    }
    if (k.jagd) { const n = M.geschafft(g), vor = M.pokale(p, k.sektor); b.alt = p.jagd[k.sektor] || 0; b.welle = n; if (n > b.alt) { b.rekord = true; p.jagd[k.sektor] = n; } b.pokale = TD.JAGD_POKALE.filter(a => n >= a).length; b.neuePokale = M.pokale(p, k.sektor) - vor; }
    else if (!k.level) { const e = p.endlos[k.sektor], w = M.geschafft(g); b.alt = e ? e.welle : 0; b.welle = w; if (w > b.alt) { b.rekord = true; p.endlos[k.sektor] = { welle: w, besiegt: g.kills, zeit: b.zeit }; } }
    for (const id of g.titanen) { if (!p.titanen[id] && !b.titanNeu.includes(id)) b.titanNeu.push(id); p.titanen[id] = (p.titanen[id] || 0) + 1; }
    p.funde = TD.FUND_ORDER.filter(id => p.funde.includes(id) || g.funde[id]);
    // Hangar: Module und Erfahrung
    b.hangar = !offen && M.hangarOffen(p); const xp = M.erfahrung(k, g, sieg); for (const kind of TD.TOWER_ORDER) if (xp[kind]) { const vor = M.rang(p, kind).rang; M.turmStand(p, kind).xp += xp[kind]; const nach = M.rang(p, kind).rang; b.raenge.push({ kind, xp: xp[kind], vor, nach }); }
    if (offen) { b.beute = M.beuteFuer(p, k, g, sieg, b.sterne).map(([id, n]) => ({ id, n, neu: M.modulGeben(p, id, n) })); }
    const z = p.zahl, q = k.level && TD.LEVEL[k.level - 1]; z.bosse += q ? sieg && q.boss ? q.bosse || 1 : 0 : k.jagd ? [0, 1, 2, 3, 5, 7, 9, 11, 14][b.welle] : Math.floor(M.geschafft(g) / 8); z.kette = Math.max(z.kette, g.kette); z.kaempfe++; if (sieg) z.siege++; z.besiegt += g.kills; z.titanen += g.titanen.length; for (const n of ['gebaut', 'gestuft', 'versetzt']) z[n] += g.zahl[n];
    b.erfolge = M.erfolgeBereit(p).filter(id => !bereit.includes(id + M.erfolg(p, id).da));
    // Meister dieses Kampfes: der Turm mit dem meisten Schaden
    const t = g.towers.slice().sort((a, b) => b.dmgDone - a.dmgDone)[0]; b.held = t && t.dmgDone > 0 ? { kind: t.kind, lvl: t.lvl, branch: t.branch, besiegt: t.kills } : null;
    return b;
  };

  // Zwei Stände desselben Spielers: Gewonnenes geht nie verloren, Auswahl und Käufe kommen vom jüngeren
  M.vereinen = function (jung, alt) {
    const p = M.pruefen(jung), q = M.pruefen(alt), roh = JSON.parse(JSON.stringify(p));
    for (const nr in q.level) roh.level[nr] = q.level[nr].map((n, i) => Math.max(n, (p.level[nr] || [0, 0, 0])[i]));
    for (const s in q.endlos) if (!p.endlos[s] || q.endlos[s].welle > p.endlos[s].welle) roh.endlos[s] = q.endlos[s];
    for (const id in q.titanen) roh.titanen[id] = Math.max(q.titanen[id], p.titanen[id] || 0);
    M.hangarVereinen(roh, p, q); M.jagdVereinen(roh, p, q); roh.funde = p.funde.concat(q.funde); roh.gesehen = p.gesehen.concat(q.gesehen); for (const k of ZAHLEN) roh.zahl[k] = Math.max(p.zahl[k], q.zahl[k]);
    return M.pruefen(roh);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
