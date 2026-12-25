/* Sternwall – Simulation eines Kampfes: rein, deterministisch, ohne DOM und ohne THREE.
   Einziger Zufall ist TD.rng(seed). Schnittstelle siehe SPEC.md. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {};
  const DT = TD.DT;

  /* ---------- Feste Regeln ---------- */
  const FLY_H = 1.1;          // Flughöhe der Gegner
  const SLOW_MAX = 0.75;      // stärker wird niemand gebremst
  const BOSS_SLOW = 0.5;      // Bosse spüren nur die Hälfte der Bremse …
  const BOSS_STUN = 0.35;     // … ein Drittel der Lähmung …
  const BOSS_PUSH = 0.25;     // … und ein Viertel des Rückstoßes
  const STUN_PAUSE = 1.6;     // nach einer Lähmung so lange immun
  const PUSH_FADE = 0.75;     // jeder weitere Rückstoß wirkt auf denselben Gegner schwächer
  const PUSH_SPEED = 6;       // Zellen/s beim Zurückstoßen
  const ARMOR_FLOOR = 0.2;    // so viel Schaden kommt immer durch
  const LIGHT_SHIELD = 1.6;   // Schildpunkte, die ein Strahl je Sekunde abträgt
  const JUMP_TIME = 0.35;     // Dauer eines Phasensprungs
  const PULS_SPEED = 13;      // Pulse fliegen flach und schnell
  const GRAVITY = 16;         // Bögen der Plasmakugeln
  const TURN = 13;            // rad/s der Turmköpfe
  const HIT_RATE = 8;         // höchstens so viele hit-Ereignisse je Turm und Sekunde
  const VOLL = 170;           // mehr Gegner kommen nicht gleichzeitig aufs Feld
  const NAH = { bahn: 0.72, kern: 0.95 }; // so weit muss ein Feld von Bahn und Kern weg sein, damit dort ein Turm stehen darf
  const GRIFF = 0.55;         // so nah am Partner gilt ein Zug als Verschmelzen zum Titan
  const BURN_OUT = 2.2;       // ein Brand gibt seinen Vorrat in etwa so vielen Sekunden ab
  const ENEMY_KEYS = ['id', 'type', 'path', 'd', 'h', 'hp', 'maxHp', 'shield', 'maxShield', 'shred', 'burn', 'rage', 'wave', 'gross', 'r', 'speed', 'bites',
    'reward', 'armor', 'lane', 'slow', 'frost', 'frostT', 'stun', 'stunPause', 'push', 'pushN', 'pushPause', 'jump', 'tJump', 'ghost', 'tGhost', 'tStomp',
    'tSummon', 'tHeal', 'tJam', 'healed', 'gap', 'mark', 'auf', 'sog', 'sogZu'];
  const SHOT_KEYS = ['id', 'kind', 'x', 'y', 'h', 'vx', 'vy', 'vh', 'r', 'life', 'age', 'speed', 'dmg', 'splash', 'inc', 'tx', 'ty', 'th', 'funken'];
  const TOWER_KEYS = ['id', 'kind', 'lvl', 'branch', 'x', 'y', 'mode', 'spent', 'fresh', 'kills', 'dmgDone', 'stun', 'aim', 'cd', 'tok',
    'tFire', 'tPush', 'tHit', 'tSeek', 'heat', 'salve', 'rest', 'flug', 'schub', 'glut'];
  // Nur was nicht 0, false oder null ist, kommt in den Spielstand
  const pick = (o, keys) => { const r = {}; for (const k of keys) if (o[k]) r[k] = o[k]; return r; };
  const fill = (o, saved, keys) => { for (const k of keys) o[k] = saved[k] === undefined ? (typeof o[k] === 'boolean' ? false : o[k] === null ? null : 0) : saved[k]; return o; };

  // Höhe der Mündung über dem Brett: wächst mit jedem Ausbau
  TD.muzzleHeight = (kind, lvl, branch) => TD.TITANEN[kind] ? 1.15 : kind === 'tesla' ? 0.45 + 0.09 * lvl : kind === 'relais' || kind === 'rakete' || kind === 'hangar' ? 0.6 : kind === 'miner' ? 0.35 : 0.42 + 0.02 * lvl;

  /* ---------- Bahnen eines Kampffelds (einmal je Karte berechnet) ---------- */
  const geoCache = new WeakMap();
  TD.mapGeo = function (L) {
    let q = geoCache.get(L);
    if (q) return q;
    const paths = L.paths.map(c => {
      const p = TD.buildPath(c);
      for (let i = 0; i < p.pts.length - 1; i++) p.pts[i].a = Math.atan2(p.pts[i + 1].y - p.pts[i].y, p.pts[i + 1].x - p.pts[i].x);
      return p;
    });
    const air = L.paths.map(c => {
      const dx = L.goal[0] - c[0][0], dy = L.goal[1] - c[0][1], len = Math.hypot(dx, dy) || 1;
      return { x: c[0][0], y: c[0][1], ux: dx / len, uy: dy / len, len, a: Math.atan2(dy, dx) };
    });
    q = { paths, air, steine: L.blocked.map(b => ({ x: b[0], y: b[1], r: b[2] || 0.42 })), felder: L.felder || [], naechst: (x, y, out) => TD.anBahn(paths, x, y, out) };
    // Je Feld: null = bebaubar, sonst der Grund; plaetze = alle bebaubaren Felder
    q.sperre = []; q.plaetze = []; const nb = {};
    for (let y = 0; y < TD.ROWS; y++) for (let x = 0; x < TD.COLS; x++) {
      const f = q.naechst(x, y, nb).d < NAH.bahn || TD.dist2(x, y, L.goal[0], L.goal[1]) < NAH.kern * NAH.kern ? 'weg' : q.steine.some(s => TD.dist2(s.x, s.y, x, y) < (s.r + 0.38) * (s.r + 0.38)) ? 'besetzt' : null;
      q.sperre.push(f); if (!f) q.plaetze.push({ x, y });
    }
    geoCache.set(L, q);
    return q;
  };

  /* ---------- Effekte ---------- */
  TD.mix = function (...list) {
    const E = {};
    for (const e of list) if (e) for (const k in e) E[k] = (E[k] || 0) + e[k];
    return E;
  };
  // Aufgelöste Turmwerte: Grundwerte dieser Ausbaustufe plus alle Effekte
  TD.towerStats = function (kind, lvl, branch, E) {
    const T = TD.turm(kind), e = E || {}, n = k => e[k] || 0;
    const s = Object.assign({ air: T.air, type: T.type }, branch ? T[branch].lv[lvl - 3] : T.lv[lvl - 1]);
    const d = 1 + n('dmg'), q = 1 + n('rate');
    if (s.dmg) s.dmg *= d;
    if (s.clusterDmg) s.clusterDmg *= d;
    if (s.burnBase) s.burnBase *= d;
    if (s.rate) s.rate *= q;
    if (s.range < 50) s.range *= 1 + n('range');
    if (s.splash) s.splash *= 1 + n('splash');
    if (kind === 'laser') { s.dps *= d * q; s.dpsMax = s.dps * s.ramp; s.beams = (s.beams || 1) + n('multi'); }
    else s.multi = (s.multi || 1) + (T.titan ? 0 : n('multi'));
    if (kind === 'anker') { s.slow = Math.min(SLOW_MAX, s.slow + n('slow')); s.vuln = (s.vuln || 0) + n('vuln'); s.sight = n('sight'); }
    if (kind === 'hangar') { s.drohnen += n('multi'); s.multi = 1; }
    if (kind === 'miner') { s.vorrat += 3 * n('multi'); s.multi = 1; }
    if (kind === 'schall') { s.stoss *= 1 + n('stoss'); s.multi = 1; }
    if (kind === 'gravi') { s.sog *= 1 + n('splash'); if (s.knall) s.knall *= d; s.multi = 1; }
    if (T.titan && s.knall) s.knall *= d;
    if (kind === 'relais') { s.haste += n('haste'); s.dmgBuff = (s.dmgBuff || 0) + n('dmgBuff'); }
    s.bountyAura = (s.bountyAura || 0) + n('bountyAura');
    s.crit = (s.crit || 0) + n('crit');
    s.critMul = (s.critMul || 2) + n('critMul');
    s.chain = (s.chain || 0) + n('chain');
    s.chainR = s.chainR || 1.35;
    s.stun = (s.stun || 0) + n('stun');
    s.shred = (s.shred || 0) + n('shred');
    s.burn = (s.burn || 0) + n('burn'); s.frost = Math.min(0.6, n('frost')); s.execute = n('execute'); s.boom = n('boom');
    s.pierce = n('pierce'); s.double = n('double'); s.vsBoss = n('boss'); s.vsAir = n('air'); s.vsCold = n('kalt');
    if (s.double && (kind === 'nova' || kind === 'laser' || kind === 'hangar')) { if (s.dmg) s.dmg *= 1 + s.double; if (kind === 'laser') { s.dps *= 1 + s.double; s.dpsMax = s.dps * s.ramp; } s.double = 0; } // Dauerfeuer: Doppelschuss als Mehrschaden
    if (s.dmg && s.rate) s.dps = s.dmg * s.rate * (1 + Math.min(1, s.crit) * (s.critMul - 1)) * (kind === 'tesla' || kind === 'nova' ? 1 : s.multi) * (s.drohnen || s.dauer || 1);
    return s;
  };
  TD.price = (base, E) => Math.max(5, Math.round(base * Math.max(0.4, 1 - ((E && E.cost) || 0)) / 5) * 5);

  // Zähigkeit in Welle n
  TD.waveScale = (o, n) => (o.zaeh || 1) * Math.pow(o.grow || TD.RULES.grow, n - 1);
  /* ========== Ein Kampf ==========
     opts: { map, sektor, waves: [Welle] oder n => Welle, zahl (Infinity = endlos), zaeh: Zähigkeit, grow, tiefe: für Panzerung, himmel: { Welle: Ereignis }, seed, hull, start, topf,
             deck: [Turm], kraefte: [{ id, stufe }], gear: { Turm: Effekte }, affix, resume }
     Welle: { art: 'vorhut' | 'ansturm' | 'boss', g: [{ e, n, gap, at, path, hp, gross }] }
     Zustände: bereit (planen, solange man will) → welle → bereit → … → gewonnen | verloren.
     g.angebot != null: In der Planpause liegt ein Fund bereit; die nächste Welle wartet, bis g.nimm(id) einen wählt.
     Türme stehen auf Feldern: g.frei(x, y) prüft ein Feld, g.platz(x, y) nennt das nächste freie. */
  TD.createGame = function (opts) {
    const L = opts.map, R = TD.RULES;
    let saved = opts.resume || null;
    if (typeof saved === 'string') saved = JSON.parse(saved);
    const seed = (opts.seed == null ? 20261224 : opts.seed) >>> 0, sektor = opts.sektor || L.sektor;
    const lage = { sektor, tiefe: opts.tiefe || 1, zaeh: opts.zaeh || 1, grow: opts.grow || R.grow };
    const affix = TD.AFFIXES[opts.affix] || {};
    const rng = TD.rng(seed);
    const geo = TD.mapGeo(L);
    const waves = opts.waves, welle = typeof waves === 'function' ? waves : n => waves[n - 1], anzahl = opts.zahl || (typeof waves === 'function' ? Infinity : waves.length);
    const deck = opts.deck || TD.TOWER_ORDER, topf = opts.topf || R.topf;
    const ort = TD.ORTE[TD.SECTORS[sektor].ort] || {}, plan = opts.himmel || {};
    const kraefte = {}, bord = (opts.kraefte || TD.ABILITY_START.map(id => ({ id, stufe: 1 }))).map(q => { kraefte[q.id] = TD.kraft(q.id, q.stufe); return q.id; });

    // Funde auflösen: Effekte für alle, für einzelne Türme und Wirkungen aufs Spiel
    const alle = {}, nur = {}, boon = {}, form = {}, funde = {};
    const effCache = {}, statCache = {};
    const eff = kind => effCache[kind] || (effCache[kind] = TD.mix((opts.gear || {})[kind], alle, nur[kind]));
    function rechneFunde() {
      for (const o of [alle, nur, boon, form, effCache, statCache]) for (const k in o) delete o[k];
      const add = (o, e, n) => { for (const k in e || {}) o[k] = (o[k] || 0) + e[k] * n; };
      for (const id in funde) {
        const b = TD.FUNDE[id], n = funde[id];
        add(b.nur ? nur[b.nur] = nur[b.nur] || {} : alle, b.e, n); add(boon, b.g, n);
        if (b.form) form[b.nur] = b.form;
      }
      for (const id of bord) { const a = g.abilities[id]; a.max = kraefte[id].cd * Math.max(0.4, 1 - (boon.cooldown || 0)); a.left = Math.min(a.left, a.max); }
      netz(true); neuRechnen();
    }

    const events = [];
    const emit = e => { if (events.length > 3000) events.length = 0; events.push(e); };

    const enemies = [], towers = [], shots = [], shotPool = [];
    const runs = [];        // laufende Wellen {n, t, groups, open}
    const trains = [];      // Segmente, die noch kommen {last, left, wave, path}
    const anmarsch = [];    // noch außerhalb des Felds, siehe spawn()
    const alive = [];       // alive[n] = Gegner der Welle n auf dem Feld
    const strikes = [], holes = [], knalle = [], fluege = [], feuer = []; // Orbitalschläge, Schwarze Löcher, Todesexplosionen, Überflüge, brennender Boden
    const wachen = [], kugeln = [], minen = []; // Wachdrohnen, Kugelblitze, Minen {id, x, y, x0, y0, t: Sekunden bis scharf, von}
    const links = [];       // Verbindungen {id, a: Turm, b: Turm}
    const meteore = [];     // angekündigte Einschläge
    let nextId = 1, coin = 0;

    const g = {
      map: L, lage, affix: opts.affix || null, seed, deck, endlos: anzahl === Infinity,
      state: 'bereit', time: 0,
      energy: opts.start || R.start,
      hull: opts.hull || R.hull, maxHull: opts.hull || R.hull, 
      wave: 0, waveCount: anzahl,
      towers, enemies, anmarsch, shots, events, strikes, holes, fluege, feuer, links, wachen, kugeln, minen, kraefte, bord,
      funde, form, fundNr: 0, angebot: null, // Funde: genommen, laufende Nummer, Auswahl
      ort, himmel: null, himmelPlan: plan, meteore, not: 0, kuppel: 0,
      abilities: {}, freeze: 0, score: 0, tally: {}, kombis: {}, titanen: [], kills: 0,
      zahl: { gebaut: 0, gestuft: 0, versetzt: 0 }, kette: 0 // kette = längste bisher
    };
    for (const id of bord) g.abilities[id] = { left: 0, max: kraefte[id].cd };
    const scale = n => TD.waveScale(lage, n);
    g.scale = scale;

    /* ---------- Wellen ---------- */
    const groupsOf = n => n <= anzahl && welle(n) ? welle(n).g : [];
    g.waveGroups = groupsOf;
    g.wellenArt = n => n <= anzahl && welle(n) ? welle(n).art : null;
    g.waveInfo = function (n) {
      const out = [];
      for (const w of groupsOf(n)) {
        let o = out.find(q => q.type === w.e);
        if (!o) out.push(o = { type: w.e, count: 0 });
        o.count += w.n;
        if (w.gross) o.gross = true;
      }
      return out;
    };
    // Energie einer Welle ist fest und verteilt sich auf ihre Gegner: Mehr Gegner bringen einzeln weniger
    const anteil = {};
    const topfVon = n => topf[0] + topf[1] * Math.min(n, 24);
    const teil = n => anteil[n] || (anteil[n] = topfVon(n) / Math.max(1, groupsOf(n).reduce((s, w) => s + TD.ENEMIES[w.e].reward * w.n * (w.gross ? 4 : 1), 0)));
    g.canStartWave = () => g.state === 'bereit' && g.wave < anzahl && !g.angebot;
    g.startWave = function () {
      if (!g.canStartWave()) return false;
      const n = ++g.wave, W = welle(n);
      for (const t of towers) t.fresh = 0;
      runs.push({ n, t: 0, open: true, groups: W.g.map(w => ({ e: w.e, left: w.n, gap: w.gap || 1, next: w.at || 0, path: w.path, hp: w.hp || 1, gross: !!w.gross, k: 0 })) });
      alive[n] = 0; g.state = 'welle';
      emit({ t: 'wave', n, art: W.art });
      if (plan[n]) himmelAn(plan[n]);
      return true;
    };

    /* ---------- Funde: 1 aus 3, zweimal je Kampf nach einem und nach zwei Dritteln, im Endlos nach jeder fünften Welle ---------- */
    g.fundNach = n => anzahl === Infinity ? n > 0 && n % 5 === 0 : n > 0 && (n === Math.round(anzahl / 3) || n === Math.round(anzahl * 2 / 3));
    function auswahl() {
      const r = TD.rng((seed ^ 0x5bd1e995) + 7919 * g.fundNr), L = [], out = [];
      for (const id of TD.FUND_ORDER) { const b = TD.FUNDE[id]; if ((funde[id] || 0) < (b.max || 1) && (!b.nur || towers.some(t => t.kind === b.nur))) L.push([id, b.art]); }
      while (out.length < 3 && L.length) { // möglichst drei verschiedene Arten
        const M = L.filter(q => !out.some(id => TD.FUNDE[id].art === q[1])), Q = M.length ? M : L, q = Q[Math.floor(r() * Q.length)]; out.push(q[0]); L.splice(L.indexOf(q), 1);
      }
      return out;
    }
    g.nimm = function (id) {
      if (!g.angebot || !g.angebot.includes(id)) return null;
      const b = TD.FUNDE[id]; funde[id] = (funde[id] || 0) + 1; g.angebot = null; g.fundNr++;
      if (b.sofort) { g.energy += Math.round(topfVon(Math.max(1, g.wave)) * (b.sofort.energie || 0)); g.maxHull = Math.max(4, g.maxHull + b.sofort.hull); g.hull = TD.clamp(g.hull + b.sofort.hull, 1, g.maxHull); }
      rechneFunde();
      emit({ t: 'funde', id });
      return b;
    };

    /* ---------- Gegner ---------- */
    let spur = 0;
    function make(type, path, d, wave, hpMul, gross) {
      const D = TD.ENEMIES[type], tief = Math.min(30, wave) + (lage.tiefe - 1) * 2;
      const hp = Math.max(1, Math.round(D.hp * scale(wave) * (hpMul || 1)));
      const shield = (D.shield ? D.shield + Math.min(10, Math.floor(tief / 3)) : 0) + (affix.shield || 0), len = D.fly ? geo.air[path].len : geo.paths[path].len;
      const armor = (D.armor || 0) * (1 + Math.min(2, R.armorGrow * tief)) + (D.soft ? 0 : Math.min(10, R.armorWave * tief)) + (affix.armor || 0);
      const e = {
        id: nextId++, type, x: 0, y: 0, h: D.fly ? FLY_H : 0, a: 0, d, path,
        hp, maxHp: hp, shield: shield, maxShield: shield,
        slow: 0, frost: 0, frostT: 0, stun: 0, burn: 0, shred: 0, gross: !!gross, ghost: false, rage: false, jump: 0,
        fly: !!D.fly, boss: !!D.boss, r: D.r * (gross ? 1.35 : 1), dead: false,
        // ab hier intern
        def: D, len, rest: len - d, seg: 0, wave, reward: D.reward * (gross ? 4 : 1) * teil(wave), bites: D.bites * (gross ? 2 : 1), speed: D.speed * R.tempo * (affix.speed || 1) * (gross ? 0.8 : 1) * (D.boss || type === 'segment' ? 1 : 0.94 + 0.12 * rng()), armor,
        lane: 0, zoegert: 1, wantSlow: 0, vuln: 0, seen: false, stunPause: 0, push: 0, pushN: 0, pushPause: 0, inc: 0,
        tJump: 0, tGhost: 0, tStomp: 0, tSummon: 0, tHeal: 0, tJam: 0, healed: 0, front: null, gap: 0, burnBy: null, leaked: false, mark: 0, auf: 0, sog: 0, sogZu: 0
      };
      // Rudel laufen abwechselnd links und rechts versetzt, Schweres und Schienenfahrzeuge mittig
      if (!e.boss && type !== 'segment' && !gross) e.lane = ((spur = (spur + 1) % 3) - 1 + (rng() - 0.5) * 0.5) * (D.r < 0.22 ? 0.27 : D.r < 0.3 ? 0.2 : D.r < 0.38 ? 0.1 : 0.04);
      if (D.jump) e.tJump = D.jumpEvery * (0.35 + 0.4 * rng());
      if (D.ghostOn) e.tGhost = D.ghostOff * (0.5 + 0.5 * rng());
      if (D.stunEvery) e.tStomp = D.stunEvery * 0.8;
      if (D.summon) e.tSummon = D.summonEvery * 0.6;
      if (D.heal) e.tHeal = 1;
      if (D.jamEvery) e.tJam = D.jamEvery * (0.4 + 0.4 * rng());
      place(e);
      enemies.push(e);
      alive[wave] = (alive[wave] || 0) + 1;
      return e;
    }
    /* Anmarsch: Neue Gegner starten außerhalb des Bilds und laufen auf der verlängerten Bahn herein (d < 0). Bis zum Feldrand stehen sie in einer eigenen
       Liste: Kein Turm sieht sie, keine Kraft trifft sie. Bosse treten durch ihr Sprungtor. */
    function spawn(type, path, wave, hpMul, gross) {
      const e = make(type, path, 0, wave, hpMul, gross);
      if (!e.boss) { enemies.pop(); e.d = -R.anmarsch; place(e); anmarsch.push(e); }
      emit({ t: 'spawn', enemy: e });
      if (e.boss) emit({ t: 'boss', enemy: e });
      if (e.def.wagons) trains.push({ last: e, left: e.def.wagons, wave, path, hp: hpMul });
      return e;
    }
    // Bringt x, y, a auf den Stand von d
    function place(e) {
      if (e.fly) {
        const f = geo.air[e.path], q = e.d < f.len ? e.d : f.len;
        e.x = f.x + f.ux * q - f.uy * e.lane;
        e.y = f.y + f.uy * q + f.ux * e.lane;
        e.a = f.a;
        return;
      }
      const p = geo.paths[e.path].pts, last = p.length - 2;
      let i = e.seg;
      while (i < last && p[i + 1].d <= e.d) i++;
      while (i > 0 && p[i].d > e.d) i--;
      e.seg = i;
      const a = p[i], b = p[i + 1];
      let t = (e.d - a.d) / (b.d - a.d);
      if (t > 1) t = 1;
      e.a = a.a;
      e.x = a.x + (b.x - a.x) * t - Math.sin(a.a) * e.lane;
      e.y = a.y + (b.y - a.y) * t + Math.cos(a.a) * e.lane;
    }
    // Wo steht e in t Sekunden? (für das Vorhalten)
    const ahead = { x: 0, y: 0, a: 0 };
    function predict(e, t) {
      if (e.fly) {
        const f = geo.air[e.path], q = Math.min(f.len, e.d + speedOf(e) * t);
        ahead.x = f.x + f.ux * q; ahead.y = f.y + f.uy * q;
        return ahead;
      }
      return geo.paths[e.path].at(e.d + speedOf(e) * t, ahead);
    }
    function speedOf(e) {
      if (g.freeze > 0 || e.stun > 0) return 0;
      let h = e;
      while (h.front) h = h.front;
      return h.speed * (h.rage ? h.def.rage : 1) * (1 - h.slow);
    }

    function kill(e, t) {
      if (e.dead) return;
      e.dead = true;
      e.hp = 0;
      let gold = 0;
      for (const m of towers) {
        const s = m.stats;
        if (s.bountyAura > gold && m.stun <= 0 && TD.dist2(m.x, m.y, e.x, e.y) <= s.range * s.range) gold = s.bountyAura;
      }
      const v = e.reward * (1 + (boon.bounty || 0) + gold + (g.himmel && g.himmel.id === 'finsternis' ? TD.HIMMEL.finsternis.gold : 0) + (t && t.feld === 'ader' ? TD.FELDER.ader.gold : 0));
      verdiene(v);
      if (e.boss || e.gross) emit({ t: 'pick', x: e.x, y: e.y, h: e.h, v });
      g.kills++;
      g.score += Math.round(e.maxHp / 5) + (e.boss ? 500 : 0);
      if (t) t.kills++;
      emit({ t: 'kill', enemy: e, x: e.x, y: e.y, h: e.h, by: t ? t.kind : null });
      if (t && t.stats && t.stats.boom && knalle.length < 40) knalle.push({ x: e.x, y: e.y, dmg: e.maxHp * t.stats.boom * (e.boss || e.gross ? 0.3 : 1), t, zeit: 0.09 });
      if (t && t.kind === 'moerser' && t.k && t.k.splittereis && e.slow > 0.05 && knalle.length < 40) { knalle.push({ x: e.x, y: e.y, dmg: e.maxHp * (e.boss || e.gross ? 0.06 : 0.24), t, zeit: 0.05, eis: true }); wirkt('splittereis', t, e.x, e.y, e.h); }
      const klein = e.boss || e.gross ? 0.3 : 1;
      if (boon.splitter && e.slow > 0.05 && knalle.length < 40) knalle.push({ x: e.x, y: e.y, dmg: e.maxHp * boon.splitter * klein, t: t && t.stats ? t : null, zeit: 0.06, eis: true });
      const D = e.def;
      if (D.inner) for (let i = 0; i < D.innerN; i++) {
        const off = D.innerN > 1 ? (i / (D.innerN - 1) - 0.5) * (D.innerN > 3 ? 1.5 : 0.6) : 0;
        const c = make(D.inner, e.path, Math.max(0, Math.min(e.len - 0.05, e.d + off)), e.wave, e.gross ? 2 : 1);
        c.slow = e.slow; c.reward = e.reward * 0.18;
        emit({ t: 'split', enemy: c, x: e.x, y: e.y });
      }
      alive[e.wave]--;
    }

    // Energie geht sofort aufs Konto
    function verdiene(v) { coin += v; const c = Math.floor(coin + 1e-6); coin -= c; g.energy += c; }
    const verbundZeit = {}, wirkt = (id, t, x, y, h) => { g.kombis[id] = (g.kombis[id] || 0) + 1; const k = id + t.id; if (g.time - (verbundZeit[k] || -9) < 0.22) return; verbundZeit[k] = g.time; emit({ t: 'verbund', id, tower: t, x, y, h }); };

    /* Schaden austeilen. type: 'kinetik' | 'explosiv' | 'energie' | 'brand'. sp = Schildpunkte, die dieser Treffer abzieht. */
    function hurt(e, dmg, type, t, sp) {
      if (e.dead || (e.ghost && !e.seen && type !== 'energie' && type !== 'brand')) return 0;
      // Zielart passt zum Turm: mehr Schaden, Schilde fallen doppelt so schnell
      const T = t && t.kind && TD.turm(t.kind), tag = TD.ENEMIES[e.type].tag, gut = !!(T && tag && T.gut.includes(tag));
      if (T) e.gut = gut;
      if (gut) dmg *= 1 + R.gut; else if (T && tag && T.schwach && T.schwach.includes(tag)) dmg *= 1 - R.schwach;
      if (e.shield > 0) {
        if (type === 'brand') return 0;
        const was = Math.ceil(e.shield);
        e.shield = Math.max(0, e.shield - (sp == null ? 1 : sp) * (gut ? 2 : 1));
        const now = Math.ceil(e.shield - 1e-9);
        if (now < was) emit({ t: 'shield', enemy: e, left: now });
        return 0;
      }
      if (type !== 'energie' && type !== 'brand' && e.armor > 0) dmg = Math.max(dmg * ARMOR_FLOOR, dmg - e.armor * (1 - e.shred) * (type === 'explosiv' ? 0.5 : 1));
      dmg *= (1 + e.vuln) * (boon.zunder && e.burn > 0 ? 1 + boon.zunder : 1);
      const real = Math.min(dmg, e.hp);
      e.hp -= dmg;
      if (t) { t.dmgDone += real; if (t.kind) g.tally[t.kind] = (g.tally[t.kind] || 0) + real; }
      const x = t && t.stats && t.stats.execute;
      if (x && e.hp > 0 && e.hp < e.maxHp * x * (e.boss || e.gross ? 0.35 : 1)) { e.hp = 0; emit({ t: 'execute', x: e.x, y: e.y, h: e.h }); }
      if (e.hp <= 0.001) kill(e, t);
      return dmg;
    }
    /* Ein Treffer eines Turms mit allem Drum und Dran. k = Anteil der Auslöser (schnelle Waffen lösen seltener aus), kette = darf weiterspringen */
    let warCrit = false;
    function treffer(t, e, base, type, k, kette, kind) {
      const s = t.stats;
      let d = base;
      warCrit = false;
      if (e.boss && s.vsBoss) d *= 1 + s.vsBoss;
      if (e.fly && s.vsAir) d *= 1 + s.vsAir;
      if (s.vsCold && (e.slow > 0.05 || e.stun > 0 || g.freeze > 0)) d *= 1 + s.vsCold;
      const kalt = e.slow > 0.05 || g.freeze > 0;
      if (t.k.splittereis && kalt && t.kind === 'moerser') d *= 1.3;
      if (t.k.kollaps && e.sog > 0 && t.kind === 'moerser') { d *= 1.7; wirkt('kollaps', t, e.x, e.y, e.h); }
      if (t.k.eisklang && kalt && t.kind === 'schall') { d *= 1.35; wirkt('eisklang', t, e.x, e.y, e.h); }
      if (t.k.dampf && kalt && t.kind === 'brenner') { d *= 1.4; wirkt('dampf', t, e.x, e.y, e.h); }
      if (t.k.plasmasturm) { if (t.kind === 'nova') { if (e.auf <= 0) wirkt('plasmasturm', t, e.x, e.y, e.h); e.auf = 2.5; } else if (t.kind === 'tesla' && e.auf > 0) d *= 1.6; }
      const cr = s.crit + (e.mark > 0 ? 0.3 : 0);
      if (cr && rng() < cr) { d *= s.critMul; warCrit = true; if (e.mark > 0) wirkt('markierung', t, e.x, e.y, e.h); }
      const schild = e.shield > 0, crit = warCrit;
      const got = hurt(e, d, type, t, 1 + s.pierce);
      if (got > 0) hitEvent(t, e, kind, got, crit);
      if (!e.dead && !schild) {
        if (s.burn) { e.burn += got * s.burn; e.burnBy = t; }
        if (t.k.glutklinge && t.kind === 'klinge') { e.burn += got * 0.45; e.burnBy = t; wirkt('glutklinge', t, e.x, e.y, e.h); }
        if (s.shred) e.shred = Math.min(1, e.shred + s.shred);
        if (s.stun && rng() < s.stun * k) stunEnemy(e, 0.7);
        if (t.k.schockfrost && kalt && t.kind === 'tesla' && rng() < 0.35) { if (stunEnemy(e, 0.6)) { wirkt('schockfrost', t, e.x, e.y, e.h); } }
      }
      if (!e.dead && s.frost) { if (s.frost >= e.frost || e.frostT <= 0) e.frost = s.frost; e.frostT = 1.2; }
      if (kette && s.chain && (k >= 1 || rng() < k)) blitz(t, e, base * (t.kind === 'tesla' ? 0.85 : 0.45), s.chain, s.chainR);
      return got;
    }
    // Kettenblitz: springt jeweils zum nächsten noch nicht getroffenen Gegner
    const kettenZiele = [];
    function blitz(t, von, dmg, n, r) {
      kettenZiele.length = 0; kettenZiele.push(von);
      const pts = [von.x, von.y, von.h + von.r];
      let c = von;
      for (let i = 0; i < n; i++) {
        let best = null, bd = r * r;
        for (const e of enemies) {
          if (e.dead || kettenZiele.indexOf(e) >= 0) continue;
          const d = TD.dist2(e.x, e.y, c.x, c.y);
          if (d < bd) { bd = d; best = e; }
        }
        if (!best) break;
        kettenZiele.push(best);
        pts.push(best.x, best.y, best.h + best.r);
        c = best;
      }
      if (kettenZiele.length < 2) return;
      emit({ t: 'arc', pts, kind: t.kind });
      for (const e of kettenZiele.slice(1)) { treffer(t, e, dmg, 'energie', 1, false, 'blitz'); if (t.kind === 'tesla') dmg *= 0.88; }
    }
    function knallStep() {
      for (let i = knalle.length - 1; i >= 0; i--) {
        const q = knalle[i];
        if ((q.zeit -= DT) > 0) continue;
        knalle.splice(i, 1);
        emit({ t: 'boom', x: q.x, y: q.y, r: 0.95, kind: q.eis ? 'eis' : 'tod' });
        const n = enemies.length;
        for (let j = 0; j < n; j++) { const e = enemies[j]; if (!e.dead && TD.dist2(e.x, e.y, q.x, q.y) < 0.95) hurt(e, q.dmg, 'energie', q.t); }
      }
    }
    function hitEvent(t, e, kind, dmg, crit) {
      if (t) { if (t.tok < 1) return; t.tok -= 1; }
      emit({ t: 'hit', x: e.x, y: e.y, h: e.h + (e.fly ? 0 : e.r * 0.9), kind, dmg, crit: !!crit, enemy: e });
    }
    function stunEnemy(e, s) {
      if (e.dead || e.front || e.stunPause > 0) return false;
      e.stun = e.boss ? s * BOSS_STUN : s;
      e.stunPause = e.stun + STUN_PAUSE;
      return true;
    }

    /* ---------- Türme ---------- */
    g.stats = function (kind, lvl, branch) {
      const key = kind + lvl + (branch || '');
      return statCache[key] || (statCache[key] = TD.towerStats(kind, lvl, branch, eff(kind)));
    };
    // Werte an einem bestimmten Platz: besondere Felder, Schauplatz und Finsternis ändern sie
    const feldAn = (x, y) => { for (const f of geo.felder) if (TD.dist2(f.x, f.y, x, y) < TD.FELD_R * TD.FELD_R) return f; return null; };
    g.feldAn = feldAn;
    g.statsAt = function (kind, lvl, branch, x, y) {
      const s = g.stats(kind, lvl, branch), f = feldAn(x, y), F = f && TD.FELDER[f.art], ty = TD.turm(kind).type, dunkel = g.himmel && g.himmel.id === 'finsternis';
      const reich = (ort.reich && (ty === 'kinetik' || ty === 'explosiv') ? ort.reich : 1) * (F && F.reich || 1) * (dunkel ? TD.HIMMEL.finsternis.sicht : 1), stark = F && F.stark || 1;
      if ((reich === 1 || s.range > 50) && stark === 1) return s;
      const key = kind + lvl + (branch || '') + '|' + reich.toFixed(3) + '|' + stark;
      if (statCache[key]) return statCache[key];
      const n = statCache[key] = Object.assign({}, s); if (s.range < 50) n.range *= reich;
      if (stark !== 1) for (const k of ['dmg', 'dps', 'dpsMax', 'clusterDmg', 'burnBase', 'haste']) if (n[k]) n[k] *= stark;
      if (stark !== 1 && n.slow) n.slow = Math.min(SLOW_MAX, n.slow * stark);
      return n;
    };
    const neuRechnen = () => { for (const t of towers) { const f = feldAn(t.x, t.y); t.feld = f ? f.art : null; t.stats = g.statsAt(t.kind, t.lvl, t.branch, t.x, t.y); } auras(); };
    g.price = (kind, lvl, branch) => { const T = TD.turm(kind); return T.titan ? 0 : TD.price((branch ? T[branch].lv[lvl - 3] : T.lv[lvl - 1]).cost, eff(kind)); };
    // Der nächste Turm im Umkreis r um (x, y)
    g.turmBei = function (x, y, r, ohne) { let b = null, bd = r * r; for (const t of towers) { const d = TD.dist2(t.x, t.y, x, y); if (t !== ohne && d < bd) { bd = d; b = t; } } return b; };
    /* ---------- Felder: Türme stehen immer in der Mitte eines Feldes (ganze Zahlen) ---------- */
    g.frei = function (x, y, ohne) { // null = hier kann ein Turm stehen
      const X = Math.round(x), Y = Math.round(y); if (Math.abs(X - x) > 1e-6 || Math.abs(Y - y) > 1e-6 || !(X >= 0 && Y >= 0 && X < TD.COLS && Y < TD.ROWS)) return 'rand';
      const f = geo.sperre[Y * TD.COLS + X]; if (f) return f;
      for (const t of towers) if (t !== ohne && t.x === X && t.y === Y) return 'besetzt';
      return null;
    };
    // Das nächste freie Feld zu (x, y). halt = bisheriges Zielfeld: bleibt es fast genauso nah, wechselt das Ziel nicht (sonst flackert es an der Grenze)
    g.platz = function (x, y, ohne, halt) {
      let b = null, bd = 1e9; for (const p of geo.plaetze) { const d = Math.hypot(p.x - x, p.y - y) - (halt && halt.x === p.x && halt.y === p.y ? 0.12 : 0); if (d < bd && !g.frei(p.x, p.y, ohne)) { bd = d; b = p; } }
      return b && { x: b.x, y: b.y };
    };
    g.canBuild = function (kind) {
      if (!TD.TOWERS[kind] || !deck.includes(kind)) return 'gesperrt';
      if (towers.length >= R.plaetze) return 'voll';
      return g.energy < g.price(kind, 1, null) ? 'energie' : null;
    };
    const over = () => g.state === 'gewonnen' || g.state === 'verloren';
    function addTower(kind, x, y) {
      const t = {
        id: nextId++, kind, lvl: 1, branch: null, x, y, aim: Math.PI / 2, target: null, mode: 'erster',
        spent: 0, kills: 0, dmgDone: 0, cd: 0, stun: 0, haste: 0, beams: [], schwarm: [], glut: 0, heat: 0, stats: g.statsAt(kind, 1, null, x, y), k: {}, links: [], kette: 1, feld: null, flug: 0, schub: 0,
        // intern
        salve: 0, rest: 0, fresh: 0, dmgBuff: 0, tok: HIT_RATE, tFire: 0, tPush: 0, beamHeat: [], beamAcc: [], tHit: 0, tSeek: 0
      };
      const f = feldAn(x, y); t.feld = f ? f.art : null;
      towers.push(t);
      return t;
    }
    // Was seit der letzten Welle ausgegeben wurde, gibt es beim Abbauen voll zurück
    function pay(t, cost) {
      g.energy -= cost;
      t.spent += cost;
      if (g.state === 'bereit') t.fresh += cost;
    }
    g.build = function (kind, x, y) {
      const p = !over() && !g.canBuild(kind) && g.platz(x, y); if (!p) return null;
      const t = addTower(kind, p.x, p.y);
      pay(t, g.price(kind, 1, null));
      netz(true, t); auras();
      g.zahl.gebaut++;
      emit({ t: 'build', tower: t });
      return t;
    };
    const istTitan = t => !!TD.TITANEN[t.kind];
    const titanAus = (a, b) => a.lvl === TD.MAX_LVL && b.lvl === TD.MAX_LVL && a.links.some(l => l.a === b || l.b === b) ? TD.titanVon(a.kind, b.kind) : null;
    // Welcher Titan ließe sich jetzt aus t machen? → { ziel, titan } oder null
    g.titanVon = t => { for (const l of t.links) { const o = l.a === t ? l.b : l.a, T = titanAus(t, o); if (T) return { ziel: o, titan: T }; } return null; };
    /* Ziehen: die eine Stelle, die sagt, was geht. q = { karte: Turmart } oder { turm: Turm }, dazu halt = bisheriges Zielfeld; (x, y) = wohin der Finger zeigt.
       → { art: 'bauen' | 'versetzen' | 'titan' | null, grund, x, y: wo er stehen wird, kosten, ziel, titan } */
    g.ziehen = function (q, x, y) {
      const t = q.turm; if (t && towers.indexOf(t) < 0) return { art: null, grund: 'weg' };
      if (t) { const o = g.turmBei(x, y, GRIFF, t), T = o && titanAus(t, o); if (T) return { art: 'titan', grund: null, x: o.x, y: o.y, ziel: o, titan: T }; }
      const p = g.platz(x, y, t, q.halt); if (!p) return { art: null, grund: 'voll' };
      return t ? { art: 'versetzen', grund: null, x: p.x, y: p.y } : { art: 'bauen', grund: g.canBuild(q.karte), x: p.x, y: p.y, kosten: g.price(q.karte, 1, null) };
    };
    // Führt aus, was ziehen() meldet → Turm oder null
    g.tu = function (q, x, y) {
      const z = g.ziehen(q, x, y); if (over() || !z.art || z.grund) return null;
      return z.art === 'bauen' ? g.build(q.karte, z.x, z.y) : z.art === 'titan' ? titan(z.ziel, q.turm, z.titan) : versetze(q.turm, z.x, z.y);
    };
    g.titan = function (t) { const z = !over() && g.titanVon(t); return z ? titan(t, z.ziel, z.titan) : null; };
    function versetze(t, x, y) {
      if (t.x === x && t.y === y) return t; // zurück auf das eigene Feld: abgebrochen, kostet nichts
      emit({ t: 'versetzt', tower: t, x0: t.x, y0: t.y }); t.x = x; t.y = y; t.flug = R.flug; t.target = null; dropBeams(t);
      if (g.state !== 'bereit') g.zahl.versetzt++;
      netz(true, t); neuRechnen(); return t;
    }
    // Nimmt einen Turm vom Feld. Was noch von ihm unterwegs ist, gehört danach dem Erben (oder niemandem)
    function raus(t, erb) {
      towers.splice(towers.indexOf(t), 1); dropBeams(t); t.target = null;
      const n = erb || null; for (const s of shots) if (s.tower === t) s.tower = n; for (const e of enemies) if (e.burnBy === t) e.burnBy = n;
      for (const q of feuer) if (q.von === t) q.von = n; for (const q of kugeln) if (q.von === t) q.von = n; for (const q of holes) if (q.von === t) q.von = n; for (let i = minen.length - 1; i >= 0; i--) if (minen[i].von === t) { if (n) minen[i].von = n; else minen.splice(i, 1); } for (const q of knalle) if (q.t === t) q.t = n;
    }
    function erbe(a, b) { a.spent += b.spent; a.fresh += b.fresh; a.kills += b.kills; a.dmgDone += b.dmgDone; a.stun = 0; a.schub = R.schub; a.cd = 0; }
    // Die Wucht, wenn ein Titan entsteht: wirft und trifft alles ringsum
    function druck(t, r, dmg) {
      const n = enemies.length;
      for (let i = 0; i < n; i++) { const e = enemies[i]; if (e.dead || TD.dist2(e.x, e.y, t.x, t.y) > r * r) continue; hurt(e, dmg, 'energie', t, 3); if (!e.dead && !e.front && !e.boss) { e.push = Math.min(e.d, 0.9); e.pushPause = 1; } if (!e.dead) stunEnemy(e, 0.8); }
      sweep(); // läuft zwischen zwei Schritten: Besiegte sofort vom Feld
    }
    // Der Titan steht, wo a stand, und behält die Partner beider Türme: Die Kette reißt nicht
    function titan(a, b, id) {
      const x0 = b.x, y0 = b.y, x = a.x, y = a.y, nachbarn = new Set(); for (const q of [a, b]) for (const l of q.links) { nachbarn.add(l.a); nachbarn.add(l.b); } nachbarn.delete(a); nachbarn.delete(b);
      raus(b, a); raus(a); for (let i = links.length - 1; i >= 0; i--) if ([a, b].includes(links[i].a) || [a, b].includes(links[i].b)) links.splice(i, 1);
      const t = addTower(id, x, y); erbe(t, a); erbe(t, b); if (t.stats.strongest) t.mode = 'staerkster';
      for (const o of nachbarn) links.push({ id: 'strom', a: o, b: t });
      g.titanen.push(id); netz(true, t); neuRechnen(); emit({ t: 'titan', tower: t, id, x0, y0 }); druck(t, 3.2, 150 * scale(Math.max(1, g.wave)));
      return t;
    }
    // Stufe 1 → 2, dann ein Weg: 3 und 4
    g.upgradeOptions = function (t) {
      const T = TD.TOWERS[t.kind], out = [], lvl = t.lvl + 1;
      if (!T || lvl > TD.MAX_LVL) return out;
      for (const b of lvl < 3 ? [null] : t.branch ? [t.branch] : ['a', 'b']) {
        const cost = g.price(t.kind, lvl, b);
        out.push({ branch: b, lvl, name: b ? T[b].name : 'Stufe 2', desc: b ? T[b].desc : T.short, cost, stats: g.statsAt(t.kind, lvl, b, t.x, t.y), ok: g.energy >= cost });
      }
      return out;
    };
    g.upgrade = function (t, branch) {
      if (over() || towers.indexOf(t) < 0) return false;
      const L = g.upgradeOptions(t), o = L.length === 1 && !branch ? L[0] : L.find(q => q.branch === (branch || null));
      if (!o || !o.ok) return false;
      pay(t, o.cost);
      t.branch = o.branch; t.lvl = o.lvl;
      t.stats = o.stats;
      if (t.stats.strongest) t.mode = 'staerkster';
      if (t.stats.pushEvery && !t.tPush) t.tPush = t.stats.pushEvery * 0.4;
      dropBeams(t); g.zahl.gestuft++;
      auras();
      emit({ t: 'upgrade', tower: t });
      return true;
    };
    g.sellValue = t => Math.floor((t.spent - t.fresh) * R.sell + t.fresh + 1e-6);
    g.sell = function (t) {
      const i = towers.indexOf(t);
      if (i < 0 || over()) return 0;
      const amount = g.sellValue(t);
      raus(t);
      g.energy += amount;
      netz(false); auras();
      emit({ t: 'sell', tower: t, x: t.x, y: t.y, amount });
      return amount;
    };
    g.setMode = function (t, mode) {
      if (!TD.TARGETS.some(m => m.id === mode)) return;
      t.mode = mode;
      t.target = null;
      dropBeams(t);
    };
    function dropBeams(t) { t.beams.length = 0; t.beamHeat.length = 0; t.beamAcc.length = 0; t.heat = 0; }

    /* Verbindungen: Verschiedene Türme in Reichweite spannen ein Seil, höchstens zwei je Turm (Titanen vier). Acht Paare bilden dabei
       eine besondere Verbindung (TD.COMBOS), alle anderen geben Strom weiter. Bestehende Seile halten, bis ein Ende zu weit weg ist. */
    const seil = (a, b) => R.band * (1 + (boon.band || 0)) * (istTitan(a) || istTitan(b) ? 1.7 : 1), steckplaetze = t => (istTitan(t) ? 4 : 2) + (boon.draht || 0);
    const artVon = (a, b) => a.kind === b.kind ? null : TD.comboVon(a.kind, b.kind) || 'strom', haelt = (a, b) => { const r = seil(a, b) + 1e-6; return TD.dist2(a.x, a.y, b.x, b.y) <= r * r; };
    // Wen t von (x, y) aus erreicht: besondere zuerst, dann die nächsten
    function partner(t, x, y, belegt) {
      const out = [], q = { kind: t.kind, x, y }; for (const o of towers) { if (o === t || belegt(o) >= steckplaetze(o)) continue; const id = artVon(q, o); if (id && haelt(q, o)) out.push({ id, tower: o, d: TD.dist2(o.x, o.y, x, y) + (id === 'strom' ? 100 : 0) }); }
      return out.sort((a, b) => a.d - b.d || a.tower.id - b.tower.id);
    }
    function netz(melden, zuerst) { // zuerst = der gerade gesetzte Turm sucht sich seine Partner vor allen anderen
      const alt = melden && new Set(links.map(l => l.a.id + '-' + l.b.id)), da = links.filter(l => towers.indexOf(l.a) >= 0 && towers.indexOf(l.b) >= 0);
      links.length = 0; for (const t of towers) { t.k = {}; t.links = []; }
      const spann = (id, a, b) => { const l = { id, a, b }; links.push(l); a.links.push(l); b.links.push(l); if (id !== 'strom') a.k[id] = b.k[id] = true; };
      for (const l of da) if (haelt(l.a, l.b) && l.a.links.length < steckplaetze(l.a) && l.b.links.length < steckplaetze(l.b)) spann(l.id, l.a, l.b);
      for (const t of zuerst ? [zuerst, ...towers] : towers) for (const q of partner(t, t.x, t.y, o => o.links.length)) if (t.links.length < steckplaetze(t) && q.tower.links.length < steckplaetze(q.tower) && !t.links.some(l => l.a === q.tower || l.b === q.tower)) { spann(q.id, q.tower, t); if (melden && !alt.has(q.tower.id + '-' + t.id)) emit({ t: 'link', id: q.id, a: q.tower, b: t }); }
      for (const t of towers) t.kette = 0;
      for (const t of towers) if (!t.kette) { const K = [t]; t.kette = -1; for (const o of K) for (const l of o.links) for (const n of [l.a, l.b]) if (!n.kette) { n.kette = -1; K.push(n); } for (const o of K) o.kette = K.length; if (K.length > g.kette) g.kette = K.length; }
    }
    /* Was entstünde, wenn q (Karte oder Turm) hier stünde? → { bund: [{ id, tower }], kette: Länge } */
    g.bund = function (q, x, y) {
      const t = q.turm || { kind: q.karte }, ohne = l => l.a !== t && l.b !== t, L = o => o.links.filter(ohne).length, eigene = q.turm ? q.turm.links : [];
      const P = partner(t, x, y, L), war = o => eigene.some(l => l.a === o || l.b === o); P.sort((a, b) => war(b.tower) - war(a.tower) || a.d - b.d);
      const bund = P.slice(0, istTitan(t) ? 4 : steckplaetze(t)), K = bund.map(b => b.tower); for (const o of K) for (const l of o.links) if (ohne(l)) for (const n of [l.a, l.b]) if (!K.includes(n)) K.push(n);
      return { bund, kette: K.length + 1 };
    };
    // Zuschlag für einen Turm in einer Kette aus n Türmen
    g.kettenBonus = n => R.kette * (1 + (boon.kette || 0)) * Math.min(R.kettenMax - 1, Math.max(0, n - 1));

    // Relais und Anker: es zählt jeweils nur der stärkste Einfluss
    const magnets = [];
    function auras() {
      magnets.length = 0;
      for (const t of towers) { t.haste = 0; t.dmgBuff = t.kette > 1 ? g.kettenBonus(t.kette) : boon.einzel || 0; t.hB = 0; t.dB = 0; if (t.kind === 'anker' || t.stats.werk === 'komet') magnets.push(t); }
      for (const m of towers) {
        if ((m.kind !== 'relais' && m.stats.werk !== 'flotte') || m.stun > 0) continue;
        const R = m.stats.range, q = 1 + m.dmgBuff * 0.5, h = m.stats.haste * q, b = (m.stats.dmgBuff || 0) * q;
        for (const t of towers) {
          if (t === m || t.kind === 'relais' || TD.dist2(t.x, t.y, m.x, m.y) > R * R + 1e-6) continue;
          if (h > t.hB) t.hB = h;
          if (b > t.dB) t.dB = b;
        }
      }
      for (const t of towers) { t.haste += t.hB; t.dmgBuff += t.dB; }
    }
    function magnetStep() {
      for (const e of enemies) { e.wantSlow = e.frostT > 0 ? e.frost : 0; e.vuln = 0; e.seen = false; }
      for (const t of magnets) {
        const s = t.stats, titan = s.werk === 'komet', R = titan ? s.feld : s.range, slow = Math.min(SLOW_MAX, s.slow * (1 + t.dmgBuff * 0.4)), vuln = s.vuln * (1 + t.dmgBuff * 0.5); let nah = null;
        if (!titan) t.target = null;
        if (t.stun > 0 || t.flug > 0) continue;
        for (const e of enemies) {
          const q = R + e.r * 0.5;
          if (TD.dist2(t.x, t.y, e.x, e.y) > q * q) continue;
          if (!nah || e.rest < nah.rest) nah = e;
          const br = e.def.tag === 'schnell' ? Math.min(SLOW_MAX, slow * (1 + TD.RULES.gut)) : slow;
          if (br > e.wantSlow) e.wantSlow = br;
          if (vuln > e.vuln) e.vuln = vuln;
          if (s.sight) e.seen = true;
          if (s.frost) { if (s.frost >= e.frost || e.frostT <= 0) e.frost = s.frost; e.frostT = 1.2; } // Kryospule: wirkt nach dem Verlassen nach
        }
        if (!titan) t.target = nah;
        if (s.push && nah) {
          t.tPush -= DT * (1 + t.haste);
          if (t.tPush <= 0 && g.freeze <= 0) {
            t.tPush = s.pushEvery;
            for (const e of enemies) { const q = R + e.r * 0.5; if (TD.dist2(t.x, t.y, e.x, e.y) <= q * q) stossen(e, s.push); }
            emit({ t: 'push', tower: t, x: t.x, y: t.y, r: R });
          }
        }
      }
      for (const e of enemies) {
        const w = Math.min(SLOW_MAX, e.wantSlow) * (e.boss ? BOSS_SLOW : 1);
        e.slow += (w - e.slow) * 0.2;
        if (e.slow < 0.004) e.slow = 0;
      }
    }

    /* ---------- Zielwahl ----------
       Füllt picks[0..n-1] mit den besten Zielen in Reichweite. Restweg zählt, damit zwei Wege vergleichbar sind. */
    const picks = [], keys = [];
    function seek(t, range, n, skipDoomed) {
      const mode = t.mode, air = t.stats.air || t.k.plasmasturm, light = t.stats.type === 'energie';
      let c = 0;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.dead || (e.fly && !air) || (e.ghost && !light && !e.seen)) continue;
        const q = range + e.r * 0.5, d2 = TD.dist2(t.x, t.y, e.x, e.y);
        if (d2 > q * q) continue;
        let k = mode === 'erster' ? -e.rest : mode === 'staerkster' ? e.hp + e.shield * 20 - e.rest * 0.01 : mode === 'naechster' ? -d2 : e.rest;
        if (skipDoomed && e.shield <= 0 && e.inc >= e.hp) k -= 1e6; // bekommt schon genug ab
        let j = c < n ? c++ : n;
        if (j === n) { if (k <= keys[n - 1]) continue; j = n - 1; }
        while (j > 0 && keys[j - 1] < k) { keys[j] = keys[j - 1]; picks[j] = picks[j - 1]; j--; }
        keys[j] = k; picks[j] = e;
      }
      return c;
    }
    function valid(t, e, range) {
      if (!e || e.dead || (e.fly && !t.stats.air && !t.k.plasmasturm) || (e.ghost && !e.seen && t.stats.type !== 'energie')) return false;
      const q = range + e.r * 0.5;
      return TD.dist2(t.x, t.y, e.x, e.y) <= q * q;
    }
    // Dreht den Kopf auf (x, y) zu; true, wenn er nah genug dran ist
    function turn(t, x, y) {
      const want = Math.atan2(y - t.y, x - t.x);
      let d = want - t.aim;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const m = TURN * DT;
      t.aim += d > m ? m : d < -m ? -m : d;
      if (t.aim > Math.PI) t.aim -= 2 * Math.PI; else if (t.aim < -Math.PI) t.aim += 2 * Math.PI;
      return Math.abs(d) < 0.3;
    }

    // Rückstoß auf der eigenen Bahn: jeder weitere wirkt schwächer, damit niemand ewig hängen bleibt
    function stossen(e, weit, echo) {
      if (e.dead || e.front || e.jump > 0 || (e.pushPause > 0 && !echo) || g.freeze > 0) return false;
      e.push = Math.max(Math.min(e.push, e.d), Math.min(e.d, weit * (e.boss ? BOSS_PUSH : 1) * Math.pow(PUSH_FADE, e.pushN))); e.pushN++; e.pushPause = 1.5; return true;
    }

    /* ---------- Geschosse ---------- */
    function shoot(kind, t, x, y, h) {
      const s = shotPool.pop() || {};
      s.id = nextId++; s.kind = kind; s.x = x; s.y = y; s.h = h; s.vx = 0; s.vy = 0; s.vh = 0; s.r = 0.09; s.life = 2;
      s.tower = t; s.target = null; s.dmg = 0; s.splash = 0; s.stats = t.stats; s.age = 0; s.speed = 0; s.inc = 0;
      s.tx = 0; s.ty = 0; s.th = 0; s.dead = false; s.funken = 0;
      shots.push(s);
      return s;
    }
    function fireEvent(t, kind) {
      emit({ t: 'fire', tower: t, kind, x: t.x, y: t.y, h: TD.muzzleHeight(t.kind, t.lvl, t.branch), a: t.aim });
    }
    function reserve(s, e, dmg) { s.target = e; s.inc = dmg; e.inc += dmg; }
    function release(s) { if (s.target) { s.target.inc -= s.inc; s.inc = 0; } }

    function firePuls(t, e) {
      const st = t.stats, h = TD.muzzleHeight(t.kind, t.lvl, t.branch);
      let time = Math.hypot(e.x - t.x, e.y - t.y) / PULS_SPEED;
      let p = predict(e, time);
      time = Math.max(0.05, Math.hypot(p.x - t.x, p.y - t.y) / PULS_SPEED);
      const a = Math.atan2(p.y - t.y, p.x - t.x);
      const s = shoot('puls', t, t.x + Math.cos(a) * 0.28, t.y + Math.sin(a) * 0.28, h);
      s.vx = Math.cos(a) * PULS_SPEED; s.vy = Math.sin(a) * PULS_SPEED;
      s.vh = (e.h + (e.fly ? 0 : e.r) - h) / time;
      s.dmg = st.dmg * (1 + t.dmgBuff);
      s.life = st.range / PULS_SPEED + 0.35;
      s.r = t.branch === 'b' ? 0.12 : 0.08;
      if (t.k.funken && (t.salve = (t.salve + 1) % 4) === 0) s.funken = 1;
      reserve(s, e, s.dmg);
    }
    // Plasma: Flugzeit nach Entfernung, Landepunkt vorausberechnet, Bogen ergibt sich aus der Schwerkraft
    function lob(s, x, y, time) {
      s.tx = x; s.ty = y; s.life = time;
      s.vx = (x - s.x) / time; s.vy = (y - s.y) / time;
      s.vh = (0.1 - s.h) / time + GRAVITY * time / 2;
    }
    function leadPlasma(t, e) {
      let time = 0.34 + 0.13 * Math.hypot(e.x - t.x, e.y - t.y), p = null;
      for (let k = 0; k < 2; k++) { p = predict(e, time); time = 0.34 + 0.13 * Math.hypot(p.x - t.x, p.y - t.y); }
      return time;
    }
    function firePlasma(t, e, streu) {
      const st = t.stats, time = leadPlasma(t, e), a = Math.atan2(ahead.y - t.y, ahead.x - t.x);
      const s = shoot('plasma', t, t.x + Math.cos(a) * 0.3, t.y + Math.sin(a) * 0.3, TD.muzzleHeight(t.kind, t.lvl, t.branch));
      s.dmg = st.dmg * (1 + t.dmgBuff);
      s.splash = st.splash;
      s.r = st.werk ? 0.3 : st.stunBase ? 0.2 : 0.14;
      const q = streu ? 0.55 : 0, w = q && rng() * 6.283;
      lob(s, ahead.x + Math.cos(w) * q, ahead.y + Math.sin(w) * q, time + (streu ? 0.12 : 0));
    }
    function fireRocket(t, e, dreh) {
      const st = t.stats, a = t.aim + (dreh || 0), gross = !!st.strongest;
      const s = shoot(gross ? 'brecher' : 'rakete', t, t.x, t.y, TD.muzzleHeight(t.kind, t.lvl, t.branch));
      s.speed = gross ? 2.6 : 3.2;
      const up = 0.93, out = 0.37;
      s.vx = Math.cos(a) * out * s.speed; s.vy = Math.sin(a) * out * s.speed; s.vh = up * s.speed;
      s.dmg = st.dmg * (1 + t.dmgBuff);
      s.splash = st.splash;
      s.r = gross ? 0.17 : 0.12;
      s.life = 6;
      s.tx = e.x; s.ty = e.y; s.th = e.h + (e.fly ? 0 : e.r * 0.6);
      reserve(s, e, s.dmg);
    }

    // Einschlag mit Umkreis
    function blast(s, x, y, r, voll, type, air, ground) {
      const st = s.stats, t = s.tower;
      emit({ t: 'boom', x, y, r, kind: s.kind });
      if (t && (t.k.teppich || (t.kind === 'moerser' && form.moerser === 'magma') || st.werk === 'salve') && s.kind !== 'splitter' && feuer.length < 26) { feuer.push({ id: nextId++, x, y, r: Math.min(1.05, r * 0.85), t: 3.2, dps: voll * 0.17, von: t }); if (t.k.teppich) wirkt('teppich', t, x, y, 0.1); }
      let gesprungen = false;
      const n = enemies.length; // was dabei erst frei wird, bleibt verschont
      for (let i = 0; i < n; i++) {
        const e = enemies[i];
        if (e.dead || (e.fly ? !air : !ground)) continue;
        const q = r + e.r * 0.5;
        const d2 = TD.dist2(x, y, e.x, e.y); if (d2 > q * q) continue;
        const dmg = voll * (1 - 0.45 * Math.max(0, Math.sqrt(d2) / q - 0.25)); // außen schwächer
        if (t) treffer(t, e, dmg, type, s.kind === 'splitter' ? 0.4 : 1, !gesprungen, s.kind); else hurt(e, dmg, type, null);
        gesprungen = true; // je Einschlag nur eine Kette
        if (e.dead) continue;
        if (st.stunBase && s.kind === 'plasma' && e.shield <= 0) stunEnemy(e, st.stunBase);
        if (st.burnBase && e.shield <= 0) { e.burn = Math.max(e.burn, st.burnBase * 3 + st.dmg * (st.burn || 0)); e.burnBy = t; }
      }
    }
    const OHNE = { air: false, type: 'explosiv' }; // Geschosse, deren Turm verkauft wurde
    function shotStep() {
      let w = 0;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        s.age += DT; s.life -= DT; s.stats = s.tower ? s.tower.stats : OHNE;
        if (s.kind === 'puls') pulsStep(s);
        else if (s.kind === 'saege') saegeStep(s);
        else if (s.kind === 'klinge') klingeStep(s);
        else if (s.kind === 'rakete' || s.kind === 'brecher') rocketStep(s);
        else { // Plasma fliegt im Bogen
          s.x += s.vx * DT; s.y += s.vy * DT;
          s.h += s.vh * DT - GRAVITY * DT * DT / 2;
          s.vh -= GRAVITY * DT;
          if (s.life <= 0) {
            s.x = s.tx; s.y = s.ty; s.h = 0.1; if (s.kind === 'loch') { if (s.tower) sogAuf(s); s.dead = true; continue; }
            blast(s, s.x, s.y, s.splash, s.dmg, 'explosiv', !!s.stats.air, true);
            if (s.kind === 'plasma' && s.stats.cluster) burst(s);
            s.dead = true;
          }
        }
      }
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (s.dead) { release(s); s.target = null; s.tower = null; if (shotPool.length < 80) shotPool.push(s); }
        else shots[w++] = s;
      }
      shots.length = w;
    }
    function burst(s) {
      const st = s.stats, n = st.cluster, a0 = rng() * 6.283;
      for (let k = 0; k < n; k++) {
        const c = shoot('splitter', s.tower, s.x, s.y, 0.18);
        const a = a0 + k * 6.283 / n, R = 0.55 + 0.3 * rng();
        c.dmg = st.clusterDmg * (s.dmg / st.dmg);
        c.splash = st.clusterR || 0.5;
        c.r = 0.07;
        lob(c, s.x + Math.cos(a) * R, s.y + Math.sin(a) * R, 0.36 + 0.1 * rng());
      }
    }
    function strike(s, e) {
      release(s);
      if (s.tower) {
        treffer(s.tower, e, s.dmg, 'kinetik', 1, true, 'puls');
        if (s.funken) { blitz(s.tower, e, s.dmg * 0.8, 3, 1.5); wirkt('funken', s.tower, e.x, e.y, e.h); }
      }
      s.dead = true;
    }
    function pulsStep(s) {
      const e = s.target;
      if (e && !e.dead && (!e.ghost || e.seen)) { // leichtes Nachführen, damit gezielte Schüsse sitzen
        const dx = e.x - s.x, dy = e.y - s.y, d = Math.hypot(dx, dy);
        if (d <= PULS_SPEED * DT + e.r * 0.7) return strike(s, e);
        const time = d / PULS_SPEED;
        s.vx = dx / d * PULS_SPEED; s.vy = dy / d * PULS_SPEED;
        s.vh = (e.h + (e.fly ? 0 : e.r) - s.h) / time;
      } else {
        if (e) { release(s); s.target = null; s.vh = Math.min(s.vh, -1); }
        for (let i = 0; i < enemies.length; i++) { // verwaister Puls trifft, was ihr in den Weg kommt
          const o = enemies[i];
          if (o.dead || o.ghost || (o.fly ? s.h < 0.7 : s.h > 0.9)) continue;
          const q = o.r + s.r;
          if (TD.dist2(s.x, s.y, o.x, o.y) <= q * q) return strike(s, o);
        }
        if (s.h <= 0.05) s.dead = true;
      }
      s.x += s.vx * DT; s.y += s.vy * DT; s.h += s.vh * DT;
      if (s.life <= 0) s.dead = true;
    }
    function rocketStep(s) {
      let e = s.target;
      if (e && e.dead) { // Ziel weg: nächstes in der Nähe suchen, sonst dort einschlagen
        release(s); s.target = null; e = null;
        let best = 9;
        for (const o of enemies) {
          if (o.dead || o.ghost) continue;
          const d = TD.dist2(o.x, o.y, s.tx, s.ty);
          if (d < best) { best = d; e = o; }
        }
        if (e) reserve(s, e, s.dmg); else s.th = 0.1;
      }
      if (e) { s.tx = e.x; s.ty = e.y; s.th = e.h + (e.fly ? 0 : e.r * 0.6); }
      const gross = s.kind === 'brecher';
      s.speed = Math.min(gross ? 9.5 : 7.5, s.speed + (gross ? 8 : 9) * DT);
      const dx = s.tx - s.x, dy = s.ty - s.y, dh = s.th - s.h, d = Math.hypot(dx, dy, dh) || 1e-6;
      if (d <= s.speed * DT + 0.14 || s.life <= 0 || (s.h < 0.04 && s.age > 0.4)) {
        s.dead = true;
        release(s);
        blast(s, s.x, s.y, s.splash, s.dmg, 'explosiv', true, true);
        return;
      }
      // erst steil hinauf, dann immer entschlossener aufs Ziel zu
      const k = Math.min(1, (s.age < 0.22 ? 0.6 : 2.2 + (s.age - 0.22) * 14) * DT);
      const v = Math.hypot(s.vx, s.vy, s.vh) || 1e-6;
      const nx = s.vx / v + (dx / d - s.vx / v) * k, ny = s.vy / v + (dy / d - s.vy / v) * k, nh = s.vh / v + (dh / d - s.vh / v) * k;
      const l = Math.hypot(nx, ny, nh) || 1e-6;
      s.vx = nx / l * s.speed; s.vy = ny / l * s.speed; s.vh = nh / l * s.speed;
      s.x += s.vx * DT; s.y += s.vy * DT; s.h += s.vh * DT;
    }

    /* ---------- Turmschritt ---------- */
    function towerStep(t) {
      if (t.tok < HIT_RATE) t.tok = Math.min(HIT_RATE, t.tok + HIT_RATE * DT);
      if (t.tFire > 0) t.tFire -= DT;
      if (t.schub > 0) t.schub -= DT;
      if (t.flug > 0) { if ((t.flug -= DT) <= 0) { t.flug = 0; emit({ t: 'landet', tower: t }); } return; }
      if (t.stun > 0) {
        t.stun = Math.max(0, t.stun - DT);
        if (t.beams.length) dropBeams(t);
        t.target = null;
        if (t.stun === 0 && (t.kind === 'relais' || t.stats.werk === 'flotte')) auras();
        return;
      }
      const kind = t.kind;
      if (kind === 'anker' || kind === 'relais') return;
      const st = t.stats, speed = Math.max(0.2, 1 + t.haste) * (t.schub > 0 || g.not > 0 ? 2 : 1) * (g.himmel && g.himmel.id === 'sonne' && st.type === 'energie' ? TD.HIMMEL.sonne.tempo : 1);
      if (kind === 'laser') return laserStep(t, st, speed);
      if (kind === 'brenner') return brennerStep(t, st, speed);
      if (kind === 'hangar' || st.werk === 'flotte') return hangarStep(t, st, speed);
      if (kind === 'miner') return minerStep(t, st, speed);
      if (kind === 'schall' && t.rest > 0 && (t.rest -= DT) <= 0) { t.rest = 0; if (enemies.length) { schallwelle(t, st, 0.5); wirkt('echo', t); } }
      if (t.cd > 0) t.cd -= DT * speed;
      if (!enemies.length) { t.target = null; return; }
      if (kind === 'nova') return novaStep(t, st);
      if (st.werk === 'mahl') return mahlStep(t, st);
      if (st.werk === 'lanze' || st.werk === 'krone' || st.werk === 'sonne') return titanStep(t, st);

      // Puls, Mörser, Torpedo, Tesla: Ziel halten, Kopf mitdrehen, bei Ladung neu wählen und feuern
      t.tSeek -= DT;
      const ready = t.cd <= 0, lost = t.target !== null && !valid(t, t.target, st.range);
      if (t.tSeek <= 0 || (ready && lost)) {
        t.tSeek = 0.1;
        t.target = seek(t, st.range, 1, kind !== 'moerser') ? picks[0] : null;
      } else if (lost) t.target = null;
      const e = t.target;
      if (!e) return;
      const on = turn(t, e.x, e.y);
      if (!ready || !(on || st.strongest)) return;
      t.cd += 1 / st.rate;
      const mal = st.double && rng() < st.double ? 2 : 1;
      for (let m = 0; m < mal; m++) feuern(t, e, st, m);
    }
    function feuern(t, e, st, m) {
      const kind = t.kind;
      if (st.werk === 'komet') { firePlasma(t, e, 0); fireEvent(t, 'komet'); }
      else if (st.werk === 'schlund') { fireLoch(t, e); fireEvent(t, 'loch'); }
      else if (st.werk === 'salve') { const n = seek(t, st.range, 8, false); for (let i = 0; i < st.multi; i++) fireRocket(t, picks[i % n] || e, i * 0.628); fireEvent(t, 'salve'); }
      else if (kind === 'puls') {
        const n = st.multi > 1 ? seek(t, st.range, Math.min(8, st.multi), true) : 0;
        if (n) for (let i = 0; i < n; i++) firePuls(t, picks[i]); else firePuls(t, e);
        fireEvent(t, 'puls');
      } else if (kind === 'klinge') { for (let i = 0; i < st.multi; i++) wurf(t, t.aim + (i - (st.multi - 1) / 2) * 0.42 + m * 0.24); fireEvent(t, 'klinge'); }
      else if (kind === 'schall') { schallwelle(t, st, 1); if (t.k.echo) t.rest = 0.36; }
      else if (kind === 'gravi') { fireLoch(t, e); fireEvent(t, 'loch'); }
      else if (kind === 'moerser') { for (let i = 0; i < st.multi; i++) firePlasma(t, e, m || i); fireEvent(t, 'plasma'); }
      else if (kind === 'tesla') {
        fireEvent(t, 'blitz');
        emit({ t: 'arc', pts: [t.x, t.y, TD.muzzleHeight(t.kind, t.lvl, t.branch) + 0.12, e.x, e.y, e.h + e.r], kind });
        treffer(t, e, st.dmg * (1 + t.dmgBuff), 'energie', 1, true, 'blitz');
        if (form.tesla === 'kugel' && (t.salve = (t.salve + 1) % 5) === 0 && kugeln.length < 12 && !e.fly) { kugeln.push({ id: nextId++, path: e.path, d: e.d, x: e.x, y: e.y, t: 3.4, next: 0, dmg: st.dmg * 0.13 * (1 + t.dmgBuff), von: t }); emit({ t: 'kugel', x: t.x, y: t.y }); }
      } else {
        let zahl = st.multi;
        if (t.k.doppelstart && (t.salve = (t.salve + 1) % 3) === 0) { zahl++; wirkt('doppelstart', t); }
        const n = zahl > 1 && !st.strongest ? seek(t, st.range, Math.min(8, zahl), true) : 0;
        for (let i = 0; i < zahl; i++) fireRocket(t, n ? picks[i % n] : e, (i + m) * 0.7 * (i % 2 ? -1 : 1));
        fireEvent(t, st.strongest ? 'brecher' : 'rakete');
      }
    }

    /* Sonnenbrenner: solange etwas in Reichweite ist, steht die Flamme (t.glut 0…1). Trifft alles im Kegel. */
    function brennerStep(t, st, speed) {
      if (t.cd > 0) t.cd -= DT * speed;
      const e = t.target = enemies.length && seek(t, st.range, 1, false) ? picks[0] : null; t.glut = TD.clamp(t.glut + (e ? 6 : -5) * DT, 0, 1);
      if (!e || !turn(t, e.x, e.y) || t.cd > 0) return;
      t.cd += 1 / st.rate; if (t.tFire <= 0) { t.tFire = 0.45; fireEvent(t, 'flamme'); }
      const n = enemies.length, dmg = st.dmg * (1 + t.dmgBuff), ux = Math.cos(t.aim), uy = Math.sin(t.aim), c = Math.cos(st.kegel);
      for (let i = 0; i < n; i++) { // Der Kegel ist um den Gegnerradius breiter
        const o = enemies[i], dx = o.x - t.x, dy = o.y - t.y, d = Math.hypot(dx, dy), l = dx * ux + dy * uy; if (o.dead || (o.ghost && !o.seen) || d > st.range + o.r * 0.5) continue;
        if (l < d * c && !(l > 0 && Math.abs(dx * uy - dy * ux) < o.r + l * Math.tan(st.kegel))) continue; treffer(t, o, dmg, 'explosiv', 0.16, false, 'flamme');
      }
    }
    /* Drohnenhangar: Jede Drohne verfolgt ihr eigenes Ziel und kreist sonst um den Hangar. */
    const DROHNEN_TEMPO = 3.6;
    function hangarStep(t, st, speed) {
      const Q = t.schwarm, n = st.drohnen + (t.k.geschwader ? 1 : 0), m = enemies.length ? seek(t, st.range, Math.min(8, n), false) : 0, dmg = st.dmg * (1 + t.dmgBuff); t.target = m ? picks[0] : null;
      const Z = m ? picks.slice(0, m) : null; while (Q.length < n) Q.push({ x: t.x, y: t.y, cd: 0.3 * Q.length, a: 0 }); Q.length = n; t.rest = (t.rest + DT * 1.7) % 6.283185307179586;
      for (let i = 0; i < n; i++) {
        const q = Q[i], e = Z && Z[i % m], w = t.rest * (e ? 1.6 : 1) + i * 2.4, r = e ? 0.6 : 0.42 + 0.1 * (i % 3), zx = (e ? e.x : t.x) + Math.cos(w) * r, zy = (e ? e.y : t.y) + Math.sin(w) * r, dx = zx - q.x, dy = zy - q.y, d = Math.hypot(dx, dy), s = Math.min(d, DROHNEN_TEMPO * DT * (d > 1 ? 1.3 : 1));
        if (d > 1e-6) { q.x += dx / d * s; q.y += dy / d * s; } q.a = e ? Math.atan2(e.y - q.y, e.x - q.x) : Math.atan2(dy, dx); if (q.cd > 0) q.cd -= DT * speed;
        if (!e || e.dead || q.cd > 0 || TD.dist2(q.x, q.y, e.x, e.y) > 1.1) continue;
        q.cd = 1 / st.rate; if (t.k.geschwader) { q.cd *= 0.8; wirkt('geschwader', t, q.x, q.y, 0.9); } emit({ t: 'drohne', tower: t, x: q.x, y: q.y, tx: e.x, ty: e.y, th: e.h + e.r, schwer: !!st.splash });
        if (st.splash) { const S = { stats: st, tower: t, kind: 'bordrakete' }; blast(S, e.x, e.y, st.splash, dmg, 'kinetik', true, true); } else treffer(t, e, dmg, 'kinetik', 0.5, true, 'puls');
      }
    }
    /* Minenleger: legt nach und nach Minen auf die Bahn in Reichweite, bis der Vorrat liegt. */
    function minerStep(t, st, speed) {
      if (t.cd > 0) { t.cd -= DT * speed; return; } let n = 0, fern = null; for (const q of minen) if (q.von === t) { n++; if (!fern && TD.dist2(q.x, q.y, t.x, t.y) > (st.range + 0.2) ** 2) fern = q; } if (n >= st.vorrat && !fern) return; t.cd = 0.2;
      for (let i = 0; i < 10; i++) {
        const a = rng() * 6.283, r = Math.sqrt(rng()) * st.range; geo.naechst(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, nb); const p = geo.paths[nb.p], x = nb.x - Math.sin(nb.a) * (rng() - 0.5) * 0.3, y = nb.y + Math.cos(nb.a) * (rng() - 0.5) * 0.3;
        if (TD.dist2(x, y, t.x, t.y) > st.range * st.range || nb.s < 1.4 || p.len - nb.s < 0.8 || minen.some(q => TD.dist2(q.x, q.y, x, y) < 0.09)) continue;
        if (n >= st.vorrat) minen.splice(minen.indexOf(fern), 1); // nach dem Versetzen ziehen die alten Minen nach und nach mit um
        minen.push({ id: nextId++, x, y, x0: t.x, y0: t.y, t: 0.55, von: t }); t.aim = Math.atan2(y - t.y, x - t.x); t.cd = 1 / st.rate; fireEvent(t, 'mine'); return;
      }
    }
    const nb = {};
    function minenStep() {
      for (let i = minen.length - 1; i >= 0; i--) {
        const q = minen[i], t = q.von; if (q.t > 0) { q.t -= DT; continue; } if (!enemies.some(e => !e.dead && !e.fly && e.jump <= 0 && (!e.ghost || e.seen) && TD.dist2(e.x, e.y, q.x, q.y) < (e.r + 0.12) * (e.r + 0.12))) continue;
        minen.splice(i, 1); const st = t.stats, dmg = st.dmg * (1 + t.dmgBuff), n = enemies.length; let erster = null; emit({ t: 'boom', x: q.x, y: q.y, r: st.splash, kind: st.stunBase ? 'schockmine' : 'mine' });
        for (let j = 0; j < n; j++) {
          const e = enemies[j], w = st.splash + e.r * 0.5, d2 = TD.dist2(e.x, e.y, q.x, q.y); if (e.dead || e.fly || d2 > w * w) continue;
          if (st.schild && e.shield > 0) { e.shield = Math.max(0, e.shield - st.schild); emit({ t: 'shield', enemy: e, left: Math.ceil(e.shield) }); }
          treffer(t, e, dmg * (1 - 0.4 * Math.sqrt(d2) / w), 'explosiv', 1, !erster, 'mine'); if (st.stunBase && !e.dead) stunEnemy(e, st.stunBase); erster = erster || e;
        }
        if (erster && t.k.elektromine) { blitz(t, erster, dmg * 0.6, 4, 1.7); wirkt('elektromine', t, q.x, q.y, 0.1); }
      }
    }
    // Gravitationswerfer: Kugel im Bogen, am Ziel öffnet sich ein kleines Schwarzes Loch
    function fireLoch(t, e) {
      const time = leadPlasma(t, e), s = shoot('loch', t, t.x, t.y, TD.muzzleHeight(t.kind, t.lvl, t.branch) + 0.1); s.dmg = t.stats.dmg * (1 + t.dmgBuff); s.splash = t.stats.sog; s.r = 0.13; lob(s, ahead.x, ahead.y, time);
    }
    function sogAuf(s) { const st = s.tower.stats; holes.push({ id: nextId++, x: s.x, y: s.y, r: s.splash, t: st.dauer, dps: s.dmg, von: s.tower, klein: true, knall: (st.knall || 0) * (1 + s.tower.dmgBuff) }); emit({ t: 'sog', x: s.x, y: s.y, r: s.splash }); }

    // Titanen, die nicht schießen, sondern schlagen: Blitzkrone und Sonnenlanze
    function titanStep(t, st) {
      if (t.cd > 0) return;
      const n = seek(t, st.range, st.werk === 'krone' ? Math.min(8, st.multi) : 1, false); t.target = n ? picks[0] : null;
      if (!n) { t.cd = 0.1; return; }
      const dmg = st.dmg * (1 + t.dmgBuff), h = TD.muzzleHeight(t.kind); t.cd += 1 / st.rate;
      if (st.werk === 'krone') {
        const Z = picks.slice(0, n); t.aim += 0.35;
        for (let i = 0; i < st.multi; i++) { const e = Z[i % n]; if (e.dead) continue; emit({ t: 'arc', pts: [t.x, t.y, h + 0.3, e.x, e.y, e.h + e.r], kind: t.kind }); treffer(t, e, dmg, 'energie', 1, true, 'blitz'); }
        if (t.tFire <= 0) { t.tFire = 0.4; fireEvent(t, 'krone'); }
        return;
      }
      if (st.werk === 'sonne') { // ein Ring über alles im Umkreis, danach brennt es weiter
        emit({ t: 'sonne', tower: t, x: t.x, y: t.y, r: st.range });
        for (let i = 0, m = enemies.length; i < m; i++) { const e = enemies[i], q = st.range + e.r * 0.5; if (e.dead || (e.ghost && !e.seen) || TD.dist2(t.x, t.y, e.x, e.y) > q * q) continue; treffer(t, e, dmg, 'explosiv', 0.6, false, 'sonne'); if (!e.dead) { e.burn = Math.max(e.burn, dmg * 0.22); e.burnBy = t; } }
        return;
      }
      const z = picks[0], a = t.aim = Math.atan2(z.y - t.y, z.x - t.x), ux = Math.cos(a), uy = Math.sin(a), m = enemies.length;
      emit({ t: 'lanze', tower: t, x: t.x, y: t.y, h, a });
      for (let i = 0; i < m; i++) { const e = enemies[i], dx = e.x - t.x, dy = e.y - t.y, w = st.breit + e.r * 0.5; if (e.dead || dx * ux + dy * uy < -0.2 || Math.abs(dx * uy - dy * ux) > w) continue; treffer(t, e, dmg, 'energie', 0.6, false, 'lanze'); if (!e.dead) { e.burn = Math.max(e.burn, dmg * 0.25); e.burnBy = t; } }
    }

    function novaStep(t, st) {
      if (t.cd > 0) return;
      const R = st.range, n = enemies.length, dmg = st.dmg * (1 + t.dmgBuff);
      let first = null;
      for (let i = 0; i < n; i++) {
        const e = enemies[i];
        if (e.dead || (e.ghost && !e.seen) || (e.fly && !st.air && !t.k.plasmasturm)) continue;
        const q = R + e.r * 0.5;
        if (TD.dist2(t.x, t.y, e.x, e.y) > q * q) continue;
        if (!first || e.rest < first.rest) first = e;
        treffer(t, e, dmg, 'kinetik', 0.25, true, 'nova');
      }
      t.target = first;
      if (first) {
        t.cd += 1 / st.rate;
        if (t.tFire <= 0) { t.tFire = 0.5; fireEvent(t, 'nova'); }
        if (form.nova === 'saege' && (t.salve = (t.salve + 1) % 6) === 0) for (let i = 0; i < 6; i++) saege(t, i * 1.0472 + t.kills, dmg * 2.2);
      } else t.cd = 0.05;
    }

    /* Klingenwerfer: Die Scheibe fliegt bis zum Wendepunkt (tx, ty), bleibt dort st.steht Sekunden und kehrt zum Turm zurück, auch wenn er umgezogen ist.
       age zählt den Hinflug; danach ist speed das Tempo des Rückflugs. th = schon ein zweites Mal unterwegs (Schwungrad). */
    const KLINGE_HIN = 0.6;
    function wurf(t, a, nochmal) {
      const st = t.stats, s = shoot('klinge', t, t.x, t.y, 0.3), R = st.range + 0.25; s.tx = t.x + Math.cos(a) * R; s.ty = t.y + Math.sin(a) * R; s.vx = Math.cos(a); s.vy = Math.sin(a);
      s.dmg = st.dmg * (1 + t.dmgBuff); s.r = 0.26 + (st.breit || 0); s.life = 6; s.th = nochmal ? 1 : 0;
    }
    function klingeStep(s) {
      const t = s.tower; if (!t || s.life <= 0) { s.dead = true; return; } const steht = s.stats.steht || 0, hin = s.age < KLINGE_HIN;
      if (hin || s.age > KLINGE_HIN + steht) {
        const zx = hin ? s.tx : t.x, zy = hin ? s.ty : t.y, dx = zx - s.x, dy = zy - s.y, d = Math.hypot(dx, dy) || 1e-6;
        if (hin) s.speed = 2 * (s.stats.range + 0.25) / KLINGE_HIN * (1 - s.age / KLINGE_HIN); else s.speed = Math.min(10, (s.speed || 0) + 15 * DT);
        const w = Math.min(d, s.speed * DT); s.vx = dx / d; s.vy = dy / d; s.x += s.vx * w; s.y += s.vy * w;
        if (!hin && d - w < 0.12) { s.dead = true; if (t.k.schwungrad && !s.th && !(t.stun > 0) && !(t.flug > 0) && enemies.length && seek(t, s.stats.range, 1, false)) { const e = picks[0]; wurf(t, Math.atan2(e.y - t.y, e.x - t.x), true); wirkt('schwungrad', t); } return; }
      } else s.speed = 0;
      if ((s.funken -= DT) > 0) return; s.funken = 0.08;
      for (let i = 0, n = enemies.length; i < n; i++) { const e = enemies[i], q = s.r + e.r; if (!e.dead && (!e.fly || s.stats.air) && (!e.ghost || e.seen) && TD.dist2(e.x, e.y, s.x, s.y) < q * q) treffer(t, e, s.dmg, 'kinetik', 0.2, false, 'klinge'); }
    }
    // Schallwelle: trifft alles im Kegel, schiebt zurück, bricht Schilde
    function schallwelle(t, st, k) {
      const dmg = st.dmg * (1 + t.dmgBuff) * k, ux = Math.cos(t.aim), uy = Math.sin(t.aim), rund = st.kegel > 3, c = Math.cos(st.kegel); fireEvent(t, 'schall'); emit({ t: 'schall', tower: t, x: t.x, y: t.y, a: t.aim, r: st.range, kegel: st.kegel, k });
      for (let i = 0, n = enemies.length; i < n; i++) {
        const e = enemies[i], dx = e.x - t.x, dy = e.y - t.y, d = Math.hypot(dx, dy), l = dx * ux + dy * uy; if (e.dead || d > st.range + e.r * 0.5) continue;
        if (!rund && l < d * c && !(l > 0 && Math.abs(dx * uy - dy * ux) < e.r + l * Math.tan(st.kegel))) continue;
        if (st.schild && e.shield > 0) { e.shield = Math.max(0, e.shield - st.schild * k); emit({ t: 'shield', enemy: e, left: Math.ceil(e.shield) }); }
        const kalt = t.k.eisklang && e.slow > 0.05; treffer(t, e, dmg, 'energie', 1, false, 'schall'); stossen(e, st.stoss * (kalt ? 2 : 1) * k, k < 1);
      }
    }
    // Mahlstrom: Klingen kreisen, ihr Kreis weitet und verengt sich (t.rest = Uhr). Ansicht rechnet mit derselben Formel.
    TD.mahlRadius = (uhr, range) => range * (0.62 - 0.36 * Math.cos(uhr * 1.5));
    function mahlStep(t, st) {
      t.rest += DT; t.tPush -= DT; const n = enemies.length, R = TD.mahlRadius(t.rest, st.range), dmg = st.dmg * (1 + t.dmgBuff); t.target = null; let nah = false;
      for (let i = 0; i < n && !nah; i++) nah = !enemies[i].dead && TD.dist2(enemies[i].x, enemies[i].y, t.x, t.y) < st.range * st.range;
      if (!nah) return;
      if (t.tPush <= 0) { t.tPush = st.stossTakt; for (const e of enemies) if (TD.dist2(e.x, e.y, t.x, t.y) < st.range * st.range) stossen(e, st.stoss); emit({ t: 'push', tower: t, x: t.x, y: t.y, r: st.range }); }
      if (t.cd > 0) return; t.cd += 1 / st.rate; if (t.tFire <= 0) { t.tFire = 0.8; fireEvent(t, 'mahl'); }
      for (let i = 0; i < n; i++) { const e = enemies[i], d = Math.hypot(e.x - t.x, e.y - t.y); if (!e.dead && Math.abs(d - R) < 0.5 + e.r) treffer(t, e, dmg, 'kinetik', 0.2, false, 'klinge'); }
    }

    function saege(t, a, dmg) { const s = shoot('saege', t, t.x + Math.cos(a) * 0.3, t.y + Math.sin(a) * 0.3, 0.3); s.vx = Math.cos(a) * 5.5; s.vy = Math.sin(a) * 5.5; s.dmg = dmg; s.life = 0.62; s.r = 0.2; s.funken = 0; }
    // Sägeblatt fliegt geradeaus und trifft alles auf seinem Weg, je Gegner höchstens alle 0,2 Sekunden
    function saegeStep(s) {
      s.x += s.vx * DT; s.y += s.vy * DT; if ((s.funken -= DT) <= 0) { s.funken = 0.1; const n = enemies.length; for (let i = 0; i < n; i++) { const e = enemies[i], q = 0.32 + e.r; if (!e.dead && !e.fly && TD.dist2(e.x, e.y, s.x, s.y) < q * q) { if (s.tower) treffer(s.tower, e, s.dmg, 'kinetik', 0.2, false, 'saege'); else hurt(e, s.dmg, 'kinetik', null); }; } }
      if (s.life <= 0) s.dead = true;
    }

    function laserStep(t, st, speed) {
      const max = st.beams || 1, B = t.beams, H = t.beamHeat, A = t.beamAcc;
      let w = 0;
      for (let i = 0; i < B.length; i++) if (valid(t, B[i], st.range)) { B[w] = B[i]; H[w] = H[i]; A[w] = A[i]; w++; } else if (H[i] > t.rest) t.rest = H[i];
      B.length = H.length = A.length = w;
      t.tSeek -= DT;
      if (w < max && t.tSeek <= 0 && enemies.length) {
        t.tSeek = 0.1;
        const had = w, n = seek(t, st.range, max + w > 8 ? 8 : max + w, false);
        for (let i = 0; i < n && B.length < max; i++) if (B.indexOf(picks[i]) < 0) { if (t.k.dauerstrahl && t.rest > 0.1) wirkt('dauerstrahl', t); B.push(picks[i]); H.push(t.k.dauerstrahl ? t.rest * 0.5 : 0); A.push(0); t.rest = 0; }
        if (!had && B.length && t.tFire <= 0) { t.tFire = 0.25; turn(t, B[0].x, B[0].y); fireEvent(t, 'laser'); }
      }
      t.target = B[0] || null;
      t.heat = 0;
      if (!t.target) return;
      turn(t, t.target.x, t.target.y);
      const base = st.dps * (1 + t.dmgBuff) * speed * DT;
      for (let i = 0; i < B.length; i++) {
        H[i] = Math.min(1, H[i] + DT / st.rampTime);
        if (H[i] > t.heat) t.heat = H[i];
        const e = B[i];
        let d = base * (1 + (st.ramp - 1) * H[i]) * (1 + st.crit * (st.critMul - 1));
        if (e.boss) d *= 1 + st.vsBoss;
        if (e.fly) d *= 1 + st.vsAir;
        if (st.vsCold && (e.slow > 0.05 || e.stun > 0 || g.freeze > 0)) d *= 1 + st.vsCold;
        const got = hurt(e, d, 'energie', t, LIGHT_SHIELD * (1 + st.pierce) * DT);
        A[i] += got; if (t.k.markierung) e.mark = 0.5;
        if (got && !e.dead) {
          if (st.burn) { e.burn += got * st.burn; e.burnBy = t; }
          if (st.frost) { if (st.frost >= e.frost || e.frostT <= 0) e.frost = st.frost; e.frostT = 0.6; }
          if (st.shred) e.shred = Math.min(1, e.shred + st.shred * DT);
        }
      }
      t.tHit += DT;
      if (t.tHit >= 0.2) { // gesammelt melden: der stärkste Strahl steht für alle
        t.tHit = 0;
        let m = 0;
        for (let i = 1; i < A.length; i++) if (A[i] > A[m]) m = i;
        if (A[m] > 0) { hitEvent(t, B[m], 'laser', A[m], false); if (st.chain && rng() < 0.3 && !B[m].dead) blitz(t, B[m], A[m] * 1.4, st.chain, st.chainR); A[m] = 0; }
      }
    }

    /* ---------- Gegnerschritt ---------- */
    // Abstand halten: Wer aufläuft, geht vom Gas und weicht zur Seite aus
    function abstandStep() {
      const n = enemies.length;
      for (let i = 0; i < n; i++) enemies[i].zoegert = 1;
      for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) {
        const a = enemies[i], b = enemies[j]; if (a.path !== b.path || a.fly !== b.fly || a.front || b.front || a.jump > 0 || b.jump > 0) continue;
        const need = (a.r + b.r) * 1.15, dd = a.d - b.d, dl = a.lane - b.lane; if (dd > need || dd < -need || dl > need || dl < -need) continue;
        const h = dd < 0 || (dd === 0 && a.id > b.id) ? a : b; h.zoegert = Math.min(h.zoegert, 0.6);
        const w = 0.22 * DT, s = dl >= 0 ? w : -w; if (!a.boss) a.lane = TD.clamp(a.lane + s, -0.32, 0.32); if (!b.boss) b.lane = TD.clamp(b.lane - s, -0.32, 0.32);
      }
    }
    function enemyStep() {
      const n = enemies.length, frozen = g.freeze > 0;
      for (let i = 0; i < n; i++) {
        const e = enemies[i], D = e.def;
        if (e.dead) continue;
        if (e.burn > 0) {
          const b = Math.max(e.burn / BURN_OUT, e.maxHp * 0.004) * DT;
          hurt(e, Math.min(b, e.burn), 'brand', e.burnBy);
          e.burn = Math.max(0, e.burn - b);
          if (e.dead) continue;
        }
        if (e.mark > 0) e.mark -= DT;
        if (e.auf > 0) e.auf -= DT;
        if (e.sog > 0) e.sog -= DT; if (e.sogZu > 0) e.sogZu -= DT;
        if (frozen) continue;
        if (e.frostT > 0) e.frostT -= DT;
        if (affix.regen && e.hp < e.maxHp && e.burn <= 0) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * affix.regen * (e.boss || e.gross ? 0.3 : 1) * DT);
        if (e.healed > 0) e.healed -= DT;
        if (e.stunPause > 0) e.stunPause -= DT;
        if (e.pushPause > 0) e.pushPause -= DT;
        if (D.rage && !e.rage && e.hp < e.maxHp / 2) { e.rage = true; emit({ t: 'rage', enemy: e }); }

        // Zug: Segmente hängen starr am Vordermann, fällt einer aus, rückt die Kupplung auf
        while (e.front && e.front.dead) { e.gap += e.front.gap; e.front = e.front.front; }
        if (e.front) {
          e.stun = 0;
          e.d = e.front.d - e.gap;
        } else if (e.jump > 0) {
          e.jump += DT / JUMP_TIME;
          e.d += D.jump / JUMP_TIME * DT;
          if (e.jump >= 1) { e.jump = 0; e.h = 0; } else e.h = 0;
        } else if (e.push > 0) {
          const s = Math.min(e.push, PUSH_SPEED * DT);
          e.push -= s;
          e.d = Math.max(0, e.d - s);
        } else if (e.stun > 0) {
          e.stun = Math.max(0, e.stun - DT);
        } else {
          e.d += e.speed * (e.rage ? D.rage : 1) * (1 - e.slow) * e.zoegert * DT;
          if (D.jump && (e.tJump -= DT) <= 0) {
            e.tJump = D.jumpEvery;
            e.jump = 0.001;
            emit({ t: 'jump', enemy: e });
          }
        }
        if (e.d < 0) e.d = 0;
        place(e);
        e.rest = e.len - e.d;
        if (e.rest <= 0.02) { leak(e); if (g.state === 'verloren') return; continue; }

        if (e.stun > 0) continue; // gelähmt: keine Kunststücke
        if (D.ghostOn && (e.tGhost -= DT) <= 0) { e.ghost = !e.ghost; e.tGhost = e.ghost ? D.ghostOn : D.ghostOff; }
        if (D.heal && (e.tHeal -= DT) <= 0) {
          e.tHeal = 1;
          for (let j = 0; j < n; j++) {
            const o = enemies[j];
            if (o === e || o.dead || o.healed > 0 || o.hp >= o.maxHp || TD.dist2(o.x, o.y, e.x, e.y) > D.healR * D.healR) continue;
            o.healed = 0.9;
            o.hp = Math.min(o.maxHp, o.hp + o.maxHp * D.heal * (o.boss ? 0.3 : 1));
            emit({ t: 'heal', enemy: o, x: o.x, y: o.y });
          }
        }
        if (D.stunEvery && e.d > 1 && (e.tStomp -= DT) <= 0) {
          e.tStomp = D.stunEvery;
          emit({ t: 'stomp', enemy: e, x: e.x, y: e.y, r: D.stunR });
          let quiet = false;
          for (const t of towers) if (TD.dist2(t.x, t.y, e.x, e.y) <= D.stunR * D.stunR) {
            t.stun = D.stunFor;
            if (t.kind === 'relais' || t.stats.werk === 'flotte') quiet = true;
            emit({ t: 'stunned', tower: t });
          }
          if (quiet) auras();
        }
        if (D.jamEvery && e.d > 1 && (e.tJam -= DT) <= 0) {
          let best = null, bd = D.jamR * D.jamR;
          for (const t of towers) { const q = TD.dist2(t.x, t.y, e.x, e.y); if (t.stun <= 0 && q < bd) { bd = q; best = t; } }
          e.tJam = best ? D.jamEvery : 0.5;
          if (best) { best.stun = D.jamFor; if (best.kind === 'relais' || best.stats.werk === 'flotte') auras(); emit({ t: 'jam', enemy: e, tower: best }); }
        }
        if (D.summon && e.d > 1 && (e.tSummon -= DT) <= 0) {
          e.tSummon = D.summonEvery * (e.rage ? 0.75 : 1);
          emit({ t: 'summon', enemy: e });
          for (let k = 0; k < D.summonN; k++) {
            const m = make(D.summon, e.path, Math.max(0, Math.min(e.len - 0.5, e.d - 0.7 + 1.4 * k / Math.max(1, D.summonN - 1))), e.wave, 1);
            m.reward = 0.5;
            emit({ t: 'spawn', enemy: m });
          }
        }
      }
    }
    function leak(e) {
      if (g.kuppel > 0) { // Schildkuppel: Kleines verglüht, Riesen prallen einmal ab, dann bricht sie
        emit({ t: 'kuppel', x: e.x, y: e.y, bricht: e.boss || e.gross });
        if (e.boss || e.gross) { g.kuppel = 0; e.d = Math.max(0, e.d - 0.2); e.push = Math.min(e.d, 4.5); place(e); e.rest = e.len - e.d; return; }
        e.dead = true; alive[e.wave]--; emit({ t: 'kill', enemy: e, x: e.x, y: e.y, h: e.h, by: null }); return;
      }
      e.dead = true;
      e.leaked = true;
      alive[e.wave]--;
      const bites = Math.min(g.hull, e.bites);
      g.hull -= bites;
      emit({ t: 'leak', enemy: e, bites });
      if (boon.notstrom) { g.not = 5; emit({ t: 'notstrom' }); }
      if (g.hull <= 0) {
        g.state = 'verloren';
        emit({ t: 'lost' });
      }
    }

    /* ---------- Fähigkeiten ---------- */
    g.useAbility = function (id, x, y, x2, y2) {
      const A = kraefte[id], st = g.abilities[id];
      if (!A || !st || st.left > 0 || g.state !== 'welle') return false;
      if (A.aim !== 'sofort' && !(x >= -1 && y >= -1 && x <= TD.COLS && y <= TD.ROWS)) return false;
      const k = scale(g.wave);
      if (id === 'orbital') {
        strikes.push({ x, y, r: A.r, t: A.delay, dmg: A.dmg * k });
      } else if (id === 'loch') holes.push({ id: nextId++, x, y, r: A.r, t: A.time, dps: A.dps * k });
      else if (id === 'ueberflug') { // von (x, y) in Richtung (x2, y2); ohne Richtung quer übers Feld
        let dx = (x2 == null ? x : x2) - x, dy = (y2 == null ? y : y2) - y, l = Math.hypot(dx, dy);
        if (l < 0.6) { dx = 0; dy = -1; y += A.len / 2; l = 1; } // nur ein Punkt: von unten nach oben
        fluege.push({ id: nextId++, x, y, ux: dx / l, uy: dy / l, len: A.len, d: -5, next: 0, dmg: A.dmg * k });
      } else if (id === 'ionen') strikes.push({ x, y, r: A.r, t: A.delay, dmg: A.dmg * k, art: 'ionen' });
      else if (id === 'schub') {
        for (const e of enemies) {
          const q = A.r + e.r * 0.5; if (e.dead || e.front || e.jump > 0 || TD.dist2(e.x, e.y, x, y) > q * q) continue;
          e.push = Math.max(Math.min(e.push, e.d), Math.min(e.d, A.weit * (e.boss ? BOSS_PUSH : 1) * Math.pow(PUSH_FADE, e.pushN))); e.pushN++; e.pushPause = 1.5;
        }
      } else if (id === 'kuppel') g.kuppel = A.time;
      else if (id === 'drohnen') wachen.push({ id: nextId++, x, y, r: A.r, t: A.time, next: 0.5, dmg: A.dmg * k, n: 0 });
      else g.freeze = A.time;
      emit({ t: 'ability', id, x: x == null ? L.goal[0] : x, y: y == null ? L.goal[1] : y, r: A.r || 0 });
      st.left = st.max;
      return true;
    };
    function flaeche(x, y, r, dmg, kind) {
      emit({ t: 'boom', x, y, r, kind });
      const n = enemies.length;
      for (let i = 0; i < n; i++) {
        const e = enemies[i], q = r + e.r * 0.5;
        if (e.dead || TD.dist2(e.x, e.y, x, y) > q * q) continue;
        const got = hurt(e, dmg, 'energie', null, 6);
        if (got > 0) emit({ t: 'hit', x: e.x, y: e.y, h: e.h + e.r, kind, dmg: got, crit: true, enemy: e });
      }
    }
    function abilityStep() {
      for (let i = strikes.length - 1; i >= 0; i--) {
        const q = strikes[i];
        if ((q.t -= DT) > 0) continue;
        strikes.splice(i, 1);
        if (q.art === 'ionen') {
          for (const e of enemies) { const w = q.r + e.r * 0.5; if (!e.dead && e.shield > 0 && TD.dist2(e.x, e.y, q.x, q.y) <= w * w) { e.shield = 0; emit({ t: 'shield', enemy: e, left: 0 }); } }
          flaeche(q.x, q.y, q.r, q.dmg, 'ionen');
          for (const e of enemies) { const w = q.r + e.r * 0.5; if (!e.dead && TD.dist2(e.x, e.y, q.x, q.y) <= w * w) { e.stunPause = 0; stunEnemy(e, kraefte.ionen ? kraefte.ionen.stun : 2); } }
        } else flaeche(q.x, q.y, q.r, q.dmg, 'orbital');
      }
      if (g.kuppel > 0 && (g.kuppel = Math.max(0, g.kuppel - DT)) === 0) emit({ t: 'kuppelEnde' });
      for (let i = wachen.length - 1; i >= 0; i--) {
        const q = wachen[i]; if ((q.t -= DT) <= 0) { wachen.splice(i, 1); continue; }
        if ((q.next -= DT) > 0) continue;
        let z = null; for (const e of enemies) { const w = q.r + e.r * 0.5; if (!e.dead && TD.dist2(e.x, e.y, q.x, q.y) <= w * w && (!z || e.rest < z.rest)) z = e; }
        if (!z) { q.next = 0.1; continue; }
        q.next += TD.ABILITIES.drohnen.takt; q.n = (q.n + 1) % 3;
        emit({ t: 'wache', id: q.id, n: q.n, x: z.x, y: z.y, h: z.h + z.r }); hurt(z, q.dmg, 'energie', null, 1.5);
      }
      const U = kraefte.ueberflug || TD.ABILITIES.ueberflug;
      for (let i = fluege.length - 1; i >= 0; i--) {
        const q = fluege[i];
        q.d += U.tempo * DT;
        while (q.next <= q.len && q.d >= q.next) { flaeche(q.x + q.ux * q.next, q.y + q.uy * q.next, U.r, q.dmg, 'bombe'); q.next += U.abstand; }
        if (q.d > q.len + 7) fluege.splice(i, 1);
      }
      for (let i = feuer.length - 1; i >= 0; i--) {
        const q = feuer[i], n = enemies.length;
        for (let j = 0; j < n; j++) { const e = enemies[j]; if (!e.dead && !e.fly && TD.dist2(e.x, e.y, q.x, q.y) < q.r * q.r) hurt(e, q.dps * DT, 'brand', q.von); }
        if ((q.t -= DT) <= 0) feuer.splice(i, 1);
      }
      for (let i = holes.length - 1; i >= 0; i--) {
        const q = holes[i], n = enemies.length;
        q.t -= DT;
        for (let j = 0; j < n; j++) {
          const e = enemies[j];
          if (e.dead || TD.dist2(e.x, e.y, q.x, q.y) > (q.r + (q.klein ? e.r * 0.4 : 0)) ** 2) continue;
          if (q.klein) { // vom Gravitationswerfer: schwächer, und wer gerade frei kam, wird nicht gleich wieder gehalten
            if (!e.front) { e.frost = Math.max(e.frost, e.sogZu > 0 ? 0.2 : 0.55); e.frostT = Math.max(e.frostT, 0.15); if (e.sogZu <= 0 && !e.boss && !e.gross && !e.fly) { const dir = Math.cos(e.a) * (q.x - e.x) + Math.sin(e.a) * (q.y - e.y); e.d = Math.max(0, Math.min(e.len - 0.1, e.d + TD.clamp(dir * 1.6, -1, 1) * 1.1 * DT)); } }
            e.sog = 0.12; if (q.t <= DT) e.sogZu = 2.2; hurt(e, q.dps * DT * (q.von && q.von.stats.crit ? 1 + q.von.stats.crit : 1), 'energie', q.von, LIGHT_SHIELD * DT); continue;
          }
          if (e.front) continue;
          e.frost = Math.max(e.frost, 0.75); e.frostT = Math.max(e.frostT, 0.15);
          if (!e.boss && !e.gross) { // zieht entlang der eigenen Bahn zur Mitte
            const dir = Math.cos(e.a) * (q.x - e.x) + Math.sin(e.a) * (q.y - e.y);
            e.d = Math.max(0, Math.min(e.len - 0.1, e.d + TD.clamp(dir, -1, 1) * 1.7 * DT));
          }
          hurt(e, q.dps * DT, 'energie', null, 2 * DT);
        }
        if (q.t <= 0) {
          holes.splice(i, 1); emit({ t: 'lochEnde', x: q.x, y: q.y, klein: q.klein, knall: !!q.knall });
          if (q.knall) { emit({ t: 'boom', x: q.x, y: q.y, r: q.r, kind: 'implosion' }); const n = enemies.length; for (let j = 0; j < n; j++) { const e = enemies[j]; if (!e.dead && TD.dist2(e.x, e.y, q.x, q.y) < q.r * q.r) { if (q.von) treffer(q.von, e, q.knall, 'energie', 1, false, 'implosion'); else hurt(e, q.knall, 'energie', null); } } }
        }
      }
    }

    /* ---------- Himmel ---------- */
    function himmelAn(id) {
      if (g.himmel) himmelAus();
      g.himmel = { id, t: TD.HIMMEL[id].time, next: 1 };
      emit({ t: 'himmel', id, an: true });
      if (id === 'finsternis') neuRechnen();
    }
    function himmelAus() { const id = g.himmel.id; g.himmel = null; emit({ t: 'himmel', id, an: false }); if (id === 'finsternis') neuRechnen(); }
    function lahm(x, y, r, s) { // Türme im Umkreis fallen aus
      let quiet = false; for (const t of towers) if (TD.dist2(t.x, t.y, x, y) <= r * r) { t.stun = Math.max(t.stun, s); if (t.kind === 'relais' || t.stats.werk === 'flotte') quiet = true; emit({ t: 'stunned', tower: t }); }
      if (quiet) auras();
    }
    function himmelStep() {
      const k = scale(Math.max(1, g.wave)), q = g.himmel;
      for (let i = meteore.length - 1; i >= 0; i--) {
        const m = meteore[i]; if ((m.t -= DT) > 0) continue; meteore.splice(i, 1);
        flaeche(m.x, m.y, m.r, TD.HIMMEL.meteor.dmg * k, 'meteor'); lahm(m.x, m.y, m.r * 0.75, TD.HIMMEL.meteor.stun);
      }
      if (!q) return;
      const H = TD.HIMMEL[q.id];
      if (q.id === 'meteor' && q.t > H.warn && (q.next -= DT) <= 0) {
        q.next += H.takt; let x, y; const n = enemies.length;
        if (n && rng() < 0.75) { const e = enemies[Math.floor(rng() * n)], p = predict(e, H.warn); x = p.x + (rng() - 0.5) * 1.1; y = p.y + (rng() - 0.5) * 1.1; }
        else { x = rng() * (TD.COLS - 1); y = rng() * (TD.ROWS - 1); }
        x = TD.clamp(x, 0, TD.COLS - 1); y = TD.clamp(y, 0, TD.ROWS - 1);
        meteore.push({ id: nextId++, x, y, r: H.r, t: H.warn }); emit({ t: 'meteor', x, y, r: H.r, zeit: H.warn });
      } else if (q.id === 'sonne') for (const e of enemies) if (e.shield > 0 && !e.dead) {
        const was = Math.ceil(e.shield); e.shield = Math.max(0, e.shield - H.schild * DT); const now = Math.ceil(e.shield - 1e-9);
        if (now < was) emit({ t: 'shield', enemy: e, left: now });
      }
      if ((q.t -= DT) <= 0) himmelAus();
    }
    /* ---------- Was Funde von selbst tun ---------- */
    function setStep() {
      const n = enemies.length;
      if (g.not > 0) g.not -= DT;
      for (let i = kugeln.length - 1; i >= 0; i--) { // Kugelblitz rollt der Bahn entgegen
        const q = kugeln[i]; q.t -= DT; q.d -= 1.5 * DT; if (q.t <= 0 || q.d <= 0 || !q.von) { kugeln.splice(i, 1); continue; }
        const p = geo.paths[q.path].at(q.d, ahead); q.x = p.x; q.y = p.y; if ((q.next -= DT) > 0) continue; q.next = 0.22;
        for (let j = 0, c = 0; j < n && c < 4; j++) { const e = enemies[j]; if (e.dead || TD.dist2(e.x, e.y, q.x, q.y) > 1.1) continue; c++; emit({ t: 'arc', pts: [q.x, q.y, 0.45, e.x, e.y, e.h + e.r], kind: 'tesla' }); hurt(e, q.dmg, 'energie', q.von, 1); }
      }
    }

    /* ---------- Ein Schritt ---------- */
    function anmarschStep() {
      if (g.freeze > 0) return; let w = 0;
      for (let i = 0; i < anmarsch.length; i++) { const e = anmarsch[i]; e.d += Math.max(1.5, e.speed * 1.7) * DT; if (e.d >= 0) { e.d = 0; enemies.push(e); } else anmarsch[w++] = e; place(e); }
      anmarsch.length = w;
    }
    function spawnStep() {
      for (const r of runs) {
        r.t += DT;
        if (!r.open) continue;
        let open = false;
        for (const w of r.groups) {
          while (w.left > 0 && r.t >= w.next && enemies.length + anmarsch.length < VOLL) {
            const path = w.path == null ? w.k % geo.paths.length : w.path;
            spawn(w.e, path, r.n, w.hp, w.gross);
            w.k++; w.left--;
            w.next += w.gap * (0.92 + 0.16 * rng());
          }
          if (w.left > 0) open = true;
        }
        r.open = open;
      }
      for (let i = trains.length - 1; i >= 0; i--) {
        const q = trains[i], f = q.last, gap = f.r + TD.ENEMIES.segment.r + 0.05;
        if (!f.dead && f.d < gap) continue;
        const e = make('segment', q.path, 0, q.wave, q.hp);
        if (!f.dead) { e.front = f; e.gap = f.d; }
        emit({ t: 'spawn', enemy: e });
        q.last = e;
        if (--q.left <= 0) trains.splice(i, 1);
      }
    }
    g.step = function () {
      g.time += DT;
      if (over()) return;
      const busy = g.state === 'welle';
      if (busy) {
        for (const id of bord) { const a = g.abilities[id]; if (a.left > 0) a.left = Math.max(0, a.left - (g.himmel && g.himmel.id === 'sonne' ? DT * TD.HIMMEL.sonne.laden : DT)); }
        if (g.freeze > 0) g.freeze = Math.max(0, g.freeze - DT); else { anmarschStep(); spawnStep(); }
        magnetStep();
        if (g.freeze <= 0 && (g.himmel || meteore.length)) himmelStep();
        if (g.freeze <= 0) abstandStep();
        enemyStep();
        if (g.state === 'verloren') return sweep();
        abilityStep(); setStep();
        if (knalle.length) knallStep();
      }
      else for (let i = fluege.length - 1; i >= 0; i--) { const q = fluege[i]; q.d += (kraefte.ueberflug || TD.ABILITIES.ueberflug).tempo * DT; if (q.d > q.len + 7) fluege.splice(i, 1); } // nach der Welle leer ausfliegen
      for (let i = 0; i < towers.length; i++) towerStep(towers[i]);
      if (minen.length) minenStep();
      if (shots.length) shotStep();
      if (busy) { sweep(); checkWaves(); }
    };
    function sweep() {
      let w = 0;
      for (let i = 0; i < enemies.length; i++) if (!enemies[i].dead) enemies[w++] = enemies[i];
      enemies.length = w;
    }
    function checkWaves() {
      for (let i = 0; i < runs.length; i++) {
        const r = runs[i];
        if (r.open || alive[r.n] > 0 || trains.some(q => q.wave === r.n)) continue;
        runs.splice(i--, 1);
        g.score += 50 + 10 * r.n;
        emit({ t: 'waveClear', n: r.n });
      }
      if (runs.length || enemies.length || anmarsch.length || trains.length) return;
      g.freeze = 0; g.kuppel = 0; g.not = 0; feuer.length = wachen.length = kugeln.length = meteore.length = strikes.length = holes.length = knalle.length = 0; for (const q of fluege) q.next = 1e9; if (g.himmel) himmelAus();
      for (const t of towers) t.stun = 0; auras();
      if (g.wave >= anzahl) { g.state = 'gewonnen'; g.score += 100 * g.hull; emit({ t: 'won' }); return; }
      g.state = 'bereit'; if (g.fundNach(g.wave)) { g.angebot = auswahl(); if (!g.angebot.length) g.angebot = null; }
      emit({ t: 'pause', n: g.wave + 1, fund: !!g.angebot });
    }

    /* ---------- Speichern ----------
       Immer der genaue Stand, auch mitten in einer Welle: Wer weggeht und wiederkommt, spielt dort weiter und gewinnt nichts dabei. */
    g.serialize = function () {
      if (over()) return null;
      for (const t of towers) t.beams.forEach((e, i) => { if (e.dead && t.beamHeat[i] > (t.rest || 0)) t.rest = t.beamHeat[i]; }); // wie im nächsten Schritt: Hitze toter Ziele bleibt
      const live = enemies.filter(e => !e.dead), at = (list, o) => o ? list.indexOf(o) : -1;
      return JSON.parse(JSON.stringify({
        v: TD.STAND, rng: rng.state(), spur, time: g.time, wave: g.wave, energy: g.energy, coin, hull: g.hull, maxHull: g.maxHull, state: g.state,
        score: g.score, nextId, freeze: g.freeze, funde, fundNr: g.fundNr, angebot: g.angebot, kette: g.kette, zahl: g.zahl, titanen: g.titanen,
        kills: g.kills, tally: g.tally, kombis: g.kombis,
        abilities: bord.reduce((o, id) => { o[id] = g.abilities[id].left; return o; }, {}),
        himmel: g.himmel, not: g.not, meteore, kuppel: g.kuppel, wachen, kugeln: kugeln.map(q => Object.assign({}, q, { von: at(towers, q.von) })), links: links.map(l => [l.id, at(towers, l.a), at(towers, l.b)]),
        strikes, holes: holes.map(q => Object.assign({}, q, { von: at(towers, q.von) })), minen: minen.map(q => Object.assign({}, q, { von: at(towers, q.von) })), fluege, feuer: feuer.map(q => Object.assign({}, q, { von: at(towers, q.von) })),
        knalle: knalle.map(q => ({ x: q.x, y: q.y, dmg: q.dmg, zeit: q.zeit, eis: q.eis, t: at(towers, q.t) })),
        towers: towers.map(t => Object.assign(pick(t, TOWER_KEYS), { x: t.x, y: t.y, schwarm: t.schwarm.length ? t.schwarm : undefined, target: at(live, t.target), beams: t.beams.map(e => at(live, e)).filter(i => i >= 0), beamHeat: t.beamHeat.filter((q, i) => !t.beams[i].dead), beamAcc: t.beamAcc.filter((q, i) => !t.beams[i].dead) })),
        anmarsch: anmarsch.map(e => pick(e, ENEMY_KEYS)),
        enemies: live.map(e => Object.assign(pick(e, ENEMY_KEYS), { front: at(live, e.front), burnBy: at(towers, e.burnBy) })),
        shots: shots.map(s => Object.assign(pick(s, SHOT_KEYS), { tower: at(towers, s.tower), target: at(live, s.target) })),
        runs,
        trains: trains.map(q => Object.assign({}, q, { last: at(live, q.last) }))
      }));
    };
    rechneFunde();
    if (saved && saved.v === TD.STAND) load(JSON.parse(JSON.stringify(saved)));
    function load(q) {
      for (const k of ['time', 'wave', 'energy', 'hull', 'maxHull', 'score', 'freeze', 'kills', 'fundNr', 'kuppel', 'not', 'kette']) if (typeof q[k] === 'number') g[k] = q[k];
      coin = q.coin || 0; spur = q.spur || 0;
      Object.assign(g.tally, q.tally); Object.assign(g.kombis, q.kombis); Object.assign(g.zahl, q.zahl);
      for (const id of q.titanen || []) if (TD.TITANEN[id]) g.titanen.push(id);
      for (const id in q.funde || {}) if (TD.FUNDE[id]) funde[id] = q.funde[id];
      if (q.himmel && TD.HIMMEL[q.himmel.id]) g.himmel = q.himmel; // vor den Türmen: Finsternis verkürzt die Sicht
      for (const o of q.meteore || []) meteore.push(o);
      rechneFunde();
      for (const o of q.wachen || []) wachen.push(o);
      for (const id of bord) g.abilities[id].left = Math.min(g.abilities[id].max, (q.abilities && q.abilities[id]) || 0);
      const T = (q.towers || []).map(s => {
        if (!TD.turm(s.kind)) return null;
        const t = fill(addTower(s.kind, s.x, s.y), s, TOWER_KEYS);
        t.stats = g.statsAt(t.kind, t.lvl, t.branch, t.x, t.y);
        return t;
      });
      const list = q.enemies || [];
      const E = list.map(s => {
        const e = fill(make(s.type, s.path || 0, s.d || 0, s.wave, 1, s.gross), s, ENEMY_KEYS);
        place(e);
        e.rest = e.len - e.d;
        return e;
      });
      for (const s of q.anmarsch || []) { const e = fill(make(s.type, s.path || 0, 0, s.wave, 1, s.gross), s, ENEMY_KEYS); enemies.pop(); place(e); anmarsch.push(e); }
      list.forEach((s, i) => { E[i].front = E[s.front] || null; E[i].burnBy = T[s.burnBy] || null; });
      (q.towers || []).forEach((s, i) => {
        const t = T[i];
        if (!t) return;
        t.target = E[s.target] || null; for (const o of s.schwarm || []) t.schwarm.push(o);
        (s.beams || []).forEach((j, k) => { if (E[j]) { t.beams.push(E[j]); t.beamHeat.push(s.beamHeat[k] || 0); t.beamAcc.push(s.beamAcc[k] || 0); } });
      });
      for (const s of q.shots || []) {
        const t = T[s.tower] || null, n = fill(shoot(s.kind, t || { stats: null }, s.x || 0, s.y || 0, s.h || 0), s, SHOT_KEYS);
        n.tower = t; n.target = E[s.target] || null;
        if (n.target) n.target.inc += n.inc;
      }
      for (const r of q.runs || []) { runs.push(r); alive[r.n] = alive[r.n] || 0; }
      for (const o of q.fluege || []) fluege.push(o);
      for (const o of q.feuer || []) feuer.push(Object.assign(o, { von: T[o.von] || null }));
      for (const o of q.strikes || []) strikes.push(o);
      for (const o of q.holes || []) holes.push(Object.assign(o, { von: T[o.von] || null }));
      for (const o of q.minen || []) if (T[o.von]) minen.push(Object.assign(o, { von: T[o.von] }));
      for (const o of q.knalle || []) knalle.push(Object.assign(o, { t: T[o.t] || null }));
      for (const o of q.kugeln || []) kugeln.push(Object.assign(o, { von: T[o.von] || null }));
      for (const [id, a, b] of q.links || []) if (T[a] && T[b]) links.push({ id, a: T[a], b: T[b] });
      for (const r of q.trains || []) trains.push(Object.assign(r, { last: E[r.last] || { dead: true, d: 0, r: TD.ENEMIES.segment.r } })); // Zugkopf schon besiegt
      if (q.state === 'welle') g.state = 'welle';
      if (q.angebot) { g.angebot = q.angebot.filter(id => TD.FUNDE[id]); if (!g.angebot.length) g.angebot = null; }
      rng.restore(q.rng);
      nextId = Math.max(nextId, q.nextId || 1);
      spur = q.spur || 0; // das Anlegen der Gegner hat weitergezählt
      netz(false); auras();
    }
    return g;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
