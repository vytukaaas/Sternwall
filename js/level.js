/* Sternwall – Level der Kampagne: Bahnen, besondere Orte, Wellen, Wetter. Rein, deterministisch, ohne DOM.
   bahnen: Stützpunkte je Bahn auf ganzen Feldern, erster Punkt liegt außerhalb, letzter ist der Kern; die Ecken werden weich gerundet.
   frei = neuer Turm nach dem ersten Sieg. bosse = wie viele Bosse in der letzten Welle kommen.
   felder: [Art, x, y], steine: [x, y, Radius]. folge: eine Zeile je Welle, Gegnerarten. himmel: { Welle: Ereignis }.
   zaeh = Zähigkeit auf Normal, Schwer, Albtraum (tools/bot.js eichen, nicht raten). */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, L = (sektor, name, text, o) => Object.assign({ sektor, name, text }, o);
  TD.LEVEL = [
    L('aurora', 'Landezone', 'Verbinde deine Türme zu Ketten. Je länger, desto stärker.', { frei: 'nova', topf: [150, 30],
      bahnen: [[[1, -1.6], [1, 2], [6, 2], [6, 5], [1, 5], [1, 9], [6, 9]]],
      felder: [['kristall', 3, 3], ['quelle', 3, 7], ['ader', 7, 7]], steine: [[4, 0, 0.5], [6, 0, 0.36], [0, 4, 0.44], [7, 4, 0.3], [5, 7, 0.4]],
      himmel: { 5: 'meteor' }, zaeh: [2.93, 7.07, 10.82], hart: ['springer', 'stoerer'],
      folge: ['laeufer', 'drohne laeufer', 'waechter laeufer', 'brecher', 'drohne gleiter', 'waechter springer', 'brecher laeufer drohne', 'gleiter drohne waechter'] }),
    L('aurora', 'Der Koloss', 'Am Ende kommt ein Riese. Sein Stampfen legt Türme lahm.', { frei: 'brenner', boss: 'koloss',
      bahnen: [[[-1.6, 1], [6, 1], [6, 9], [1, 9], [1, 4], [4, 4], [4, 6.6]]],
      felder: [['kristall', 5, 5], ['quelle', 2, 6], ['ader', 3, 2]], steine: [[1, 0, 0.4], [7, 4, 0.5], [0, 6, 0.36], [4, 10, 0.44], [0, 3, 0.32]],
      himmel: { 5: 'sonne', 8: 'meteor' }, zaeh: [3.05, 8.02, 11.25], hart: ['springer', 'mechaniker'],
      folge: ['laeufer', 'drohne', 'brecher laeufer', 'waechter laeufer', 'gleiter drohne', 'brecher drohne', 'waechter springer', 'gleiter laeufer', 'brecher waechter', 'drohne laeufer'] }),
    L('glut', 'Zwei Schlünde', 'Sie kommen von beiden Seiten. Teile deine Türme auf.', { frei: 'hangar',
      bahnen: [[[-1.6, 1], [2, 1], [2, 4], [0, 4], [0, 9], [4, 9]], [[8.6, 1], [5, 1], [5, 4], [7, 4], [7, 9], [4, 9]]],
      felder: [['kristall', 3, 3], ['quelle', 4, 6], ['ader', 1, 6]], steine: [[3, 0, 0.5], [0, 2, 0.4], [6, 6, 0.4], [2, 7, 0.36], [5, 7, 0.3]],
      himmel: { 4: 'sonne', 8: 'meteor' }, zaeh: [1.23, 3.1, 3.9], hart: ['bomber', 'mechaniker'],
      folge: ['laeufer', 'drohne', 'brecher laeufer', 'gleiter', 'springer drohne', 'brecher drohne', 'stoerer laeufer', 'gleiter springer', 'brecher stoerer', 'drohne stoerer gleiter'] }),
    L('glut', 'Der Tiefenwurm', 'Lange Bahn, dicke Panzer und ein Wurm voller Läufer.', { frei: 'miner', boss: 'leviathan',
      bahnen: [[[4, -1.6], [4, 1], [0, 1], [0, 3], [7, 3], [7, 5], [0, 5], [0, 7], [6, 7], [6, 9], [2, 9]]],
      felder: [['kristall', 3, 4], ['quelle', 2, 2], ['ader', 5, 6]], steine: [[2, 0, 0.4], [6, 1, 0.5], [7, 1, 0.3], [4, 8, 0.36], [0, 10, 0.44]],
      himmel: { 4: 'meteor', 7: 'sonne', 10: 'finsternis' }, zaeh: [3.9, 8.5, 11.67], hart: ['mechaniker', 'waechter'],
      folge: ['laeufer', 'brecher', 'drohne laeufer', 'traeger', 'springer brecher', 'drohne laeufer', 'bomber gleiter', 'stoerer brecher', 'traeger laeufer', 'gleiter bomber', 'drohne laeufer'] }),
    L('eis', 'Kurzer Weg', 'Schnelle Gegner auf kurzer Bahn. Bremsen und lähmen hilft.', { frei: 'relais', start: 420,
      bahnen: [[[-1.6, 8], [2, 8], [2, 2], [6, 2], [6, 8]]],
      felder: [['kristall', 4, 4], ['quelle', 1, 5], ['ader', 5, 1]], steine: [[0, 2, 0.5], [0, 6, 0.36], [4, 7, 0.44], [7, 0, 0.4], [3, 10, 0.4]],
      himmel: { 5: 'finsternis', 9: 'sonne' }, zaeh: [4.24, 8.23, 11.8], hart: ['stoerer', 'brecher'],
      folge: ['laeufer', 'springer', 'drohne laeufer', 'waechter springer', 'phantom', 'springer laeufer', 'drohne waechter', 'mechaniker springer', 'phantom drohne', 'springer drohne laeufer'] }),
    L('eis', 'Luftbrücke', 'Flieger nehmen die Abkürzung. Der Bodenweg ist lang.', { frei: 'gravi',
      bahnen: [[[0, -1.6], [0, 9], [2, 9], [2, 1], [5, 1], [5, 9], [7, 9], [7, 4]]],
      felder: [['kristall', 3, 5], ['quelle', 6, 6], ['ader', 1, 4]], steine: [[3, 9, 0.4], [4, 3, 0.36], [6, 0, 0.5], [1, 0, 0.3], [4, 7, 0.32]],
      himmel: { 4: 'sonne', 9: 'meteor' }, zaeh: [4.4, 9.05, 11.9], hart: ['mechaniker', 'phantom'],
      folge: ['laeufer', 'gleiter laeufer', 'waechter', 'gleiter drohne', 'bomber laeufer', 'springer waechter', 'gleiter brecher', 'bomber laeufer', 'brecher gleiter', 'gleiter bomber drohne'] }),
    L('smaragd', 'Unsichtbar', 'Phantome tarnen sich. Tesla, Laser und Gravitation finden sie trotzdem.', {
      bahnen: [[[-1.6, 9], [6, 9], [6, 5], [3, 5]], [[8.6, 1], [1, 1], [1, 5], [3, 5]]],
      felder: [['kristall', 4, 7], ['quelle', 3, 3], ['ader', 5, 2]], steine: [[0, 7, 0.5], [7, 3, 0.4], [5, 3, 0.3], [2, 7, 0.4], [4, 0, 0.36]],
      himmel: { 5: 'finsternis', 8: 'sonne' }, zaeh: [2.39, 4.64, 5.59], hart: ['stoerer', 'gleiter'],
      folge: ['laeufer', 'phantom', 'spalter laeufer', 'drohne phantom', 'waechter laeufer', 'phantom springer', 'spalter drohne', 'phantom mechaniker', 'waechter spalter', 'phantom spalter drohne'] }),
    L('smaragd', 'Die Brutkönigin', 'Sie ruft Drohnen und rast, sobald sie verwundet ist.', { frei: 'klinge', boss: 'koenigin',
      bahnen: [[[3, -1.6], [3, 1], [7, 1], [7, 3], [1, 3], [1, 5], [6, 5], [6, 7], [1, 7], [1, 9], [5, 9]]],
      felder: [['kristall', 4, 4], ['quelle', 5, 2], ['ader', 3, 6]], steine: [[0, 1, 0.5], [1, 0, 0.36], [7, 8, 0.44], [0, 6, 0.3], [4, 8, 0.32]],
      himmel: { 4: 'meteor', 7: 'finsternis', 10: 'sonne' }, zaeh: [2.95, 6.44, 10.98], hart: ['waechter', 'brecher'],
      folge: ['laeufer', 'drohne laeufer', 'spalter', 'phantom laeufer', 'traeger drohne', 'springer drohne', 'bomber laeufer', 'spalter mechaniker', 'phantom traeger', 'stoerer spalter', 'bomber phantom', 'drohne spalter'] }),
    L('station', 'Andockmanöver', 'Störer schalten Türme ab. Verlass dich nicht auf einen Punkt.', { start: 400,
      bahnen: [[[-1.6, 1], [4, 1], [4, 4], [1, 4], [1, 8], [6, 8]], [[8.6, 1], [4, 1], [4, 4], [1, 4], [1, 8], [6, 8]]],
      felder: [['kristall', 3, 6], ['quelle', 5, 3], ['ader', 2, 2]], steine: [[6, 5, 0.5], [0, 6, 0.36], [7, 3, 0.36], [3, 10, 0.44], [5, 6, 0.32]],
      himmel: { 5: 'sonne', 9: 'meteor' }, zaeh: [2.77, 6.54, 7.89], hart: ['phantom', 'springer'],
      folge: ['laeufer', 'waechter', 'stoerer laeufer', 'drohne waechter', 'brecher', 'stoerer drohne', 'gleiter waechter', 'brecher mechaniker', 'stoerer bomber', 'brecher stoerer gleiter'] }),
    L('station', 'Zwillinge', 'Zwei Kolosse zugleich. Verteile deinen Schaden gut.', { frei: 'schall', boss: 'koloss', bosse: 2,
      bahnen: [[[1, -1.6], [1, 9], [6, 9], [6, 2], [3, 2], [3, 6.6]]],
      felder: [['kristall', 4, 4], ['quelle', 2, 5], ['ader', 5, 7]], steine: [[4, 0, 0.5], [0, 3, 0.36], [7, 5, 0.4], [3, 10, 0.4], [0, 8, 0.3]],
      himmel: { 4: 'finsternis', 8: 'sonne' }, zaeh: [4.5, 11.02, 12.72], hart: ['springer', 'traeger'],
      folge: ['laeufer', 'brecher laeufer', 'waechter', 'gleiter drohne', 'stoerer brecher', 'phantom drohne', 'waechter mechaniker', 'bomber laeufer', 'phantom stoerer', 'brecher bomber', 'drohne waechter', 'brecher laeufer'] }),
    L('wrack', 'Bergungstrupp', 'Träger und Spalter platzen in Schwärme. Du brauchst Fläche.', {
      bahnen: [[[8.6, 0], [0, 0], [0, 2], [6, 2], [6, 4], [1, 4], [1, 7], [7, 7], [7, 9], [3, 9]]],
      felder: [['kristall', 4, 3], ['quelle', 3, 6], ['ader', 5, 8]], steine: [[0, 5, 0.4], [7, 5, 0.44], [5, 5, 0.32], [0, 9, 0.5], [7, 1, 0.3]],
      himmel: { 4: 'meteor', 7: 'finsternis', 10: 'meteor' }, zaeh: [4.7, 8.63, 9.34], hart: ['waechter', 'springer'],
      folge: ['laeufer', 'spalter', 'drohne laeufer', 'traeger', 'bomber laeufer', 'spalter drohne', 'phantom brecher', 'traeger spalter', 'stoerer drohne', 'traeger mechaniker', 'bomber phantom', 'traeger spalter drohne'] }),
    L('wrack', 'Der letzte Wall', 'Zwei Bahnen, zwei Bosse. Dahinter liegt der Weg zu ihrem Nest.', { boss: 'koenigin', bosse: 2, start: 420,
      bahnen: [[[0, -1.6], [0, 3], [2, 3], [2, 6], [0, 6], [0, 9], [4, 9]], [[7, -1.6], [7, 3], [5, 3], [5, 6], [7, 6], [7, 9], [4, 9]]],
      felder: [['kristall', 3, 4], ['quelle', 4, 7], ['ader', 4, 1]], steine: [[0, 4, 0.4], [7, 4, 0.36], [2, 0, 0.44], [6, 8, 0.32], [2, 8, 0.3]],
      himmel: { 4: 'sonne', 7: 'meteor', 10: 'finsternis' }, zaeh: [2.28, 4.38, 5.89], hart: ['stoerer', 'waechter'],
      folge: ['laeufer', 'drohne waechter', 'brecher laeufer', 'phantom springer', 'gleiter bomber', 'spalter stoerer', 'traeger drohne', 'brecher mechaniker', 'phantom drohne', 'bomber stoerer', 'traeger springer', 'drohne laeufer'] }),
    L('meer', 'Die Muschel', 'Die Bahn rollt sich ein wie eine Muschel. Wer die Mitte hält, gewinnt.', {
      bahnen: [[[-1.6, 0], [7, 0], [7, 9], [1, 9], [1, 3], [4, 3], [4, 6]]],
      felder: [['kristall', 5, 5], ['quelle', 3, 8], ['ader', 5, 2]], steine: [[3, 1, 0.4], [6, 7, 0.44], [0, 6, 0.4], [6, 3, 0.3], [2, 5, 0.32]],
      himmel: { 4: 'sonne', 7: 'finsternis', 10: 'meteor' }, zaeh: [4.0, 7.82, 10.74], hart: ['brecher', 'phantom'],
      folge: ['laeufer', 'springer drohne', 'gleiter laeufer', 'waechter spalter', 'bomber drohne', 'traeger laeufer', 'springer waechter', 'spalter gleiter', 'stoerer traeger', 'bomber springer', 'mechaniker spalter', 'traeger gleiter drohne'] }),
    L('meer', 'Zwei Strömungen', 'Zwei Schlangenbahnen und in jeder ein Tiefenwurm.', { boss: 'leviathan', bosse: 2, start: 420,
      bahnen: [[[2, -1.6], [2, 1], [0, 1], [0, 4], [3, 4], [3, 6], [0, 6], [0, 9], [3, 9]], [[8.6, 0], [5, 0], [5, 2], [7, 2], [7, 5], [5, 5], [5, 7], [7, 7], [7, 9], [3, 9]]],
      felder: [['kristall', 4, 3], ['quelle', 1, 7], ['ader', 6, 6]], steine: [[3, 2, 0.4], [1, 0, 0.36], [6, 8, 0.36], [2, 8, 0.3], [7, 10, 0.44], [6, 3, 0.3]],
      himmel: { 4: 'finsternis', 7: 'meteor', 9: 'sonne' }, zaeh: [2.82, 5.31, 6.54], hart: ['stoerer', 'waechter'],
      folge: ['laeufer', 'gleiter drohne', 'springer laeufer', 'waechter drohne', 'spalter bomber', 'traeger laeufer', 'phantom springer', 'stoerer spalter', 'bomber waechter', 'mechaniker traeger', 'gleiter springer', 'drohne laeufer'] }),
    L('nest', 'Brückenkopf', 'Du bist gelandet, mitten in ihrer Brut. Halte den Kern am Ende der Schlucht.', { start: 400,
      bahnen: [[[8.6, 10], [1, 10], [1, 7], [6, 7], [6, 4], [1, 4], [1, 1], [5, 1]]],
      felder: [['kristall', 4, 6], ['quelle', 3, 2], ['ader', 3, 9]], steine: [[7, 8, 0.44], [7, 1, 0.44], [0, 3, 0.4], [2, 6, 0.34], [6, 2, 0.3], [0, 8, 0.36]],
      himmel: { 4: 'meteor', 7: 'finsternis', 10: 'sonne' }, zaeh: [4.45, 7.2, 7.79], hart: ['mechaniker', 'springer'],
      folge: ['drohne', 'spalter laeufer', 'phantom drohne', 'traeger', 'brecher drohne', 'spalter bomber', 'traeger phantom', 'waechter brecher', 'stoerer spalter', 'bomber traeger', 'brecher phantom', 'traeger spalter drohne'] }),
    L('nest', 'Das Herz des Schwarms', 'Hier kommen sie her. Drei Bosse schützen das Nest. Beende es.', { boss: 'koenigin', bosse: 3, start: 450,
      bahnen: [[[0, -1.6], [0, 8], [2, 8], [2, 2], [4, 2], [4, 5]], [[8.6, 0], [6, 0], [6, 10], [4, 10], [4, 5]]],
      felder: [['kristall', 3, 6], ['quelle', 5, 4], ['ader', 1, 5]], steine: [[7, 3, 0.4], [7, 8, 0.44], [1, 0, 0.36], [0, 10, 0.4], [4, 0, 0.36], [2, 10, 0.32]],
      himmel: { 4: 'sonne', 7: 'meteor', 10: 'finsternis' }, zaeh: [3.4, 6, 7.39], hart: ['stoerer', 'waechter'],
      folge: ['drohne laeufer', 'spalter drohne', 'brecher laeufer', 'phantom gleiter', 'traeger waechter', 'springer bomber', 'stoerer drohne', 'spalter brecher', 'phantom traeger', 'mechaniker bomber', 'traeger spalter', 'drohne laeufer'] })
  ];
  const lv = nr => TD.LEVEL[nr - 1];
  TD.levelTiefe = nr => 1 + Math.floor(nr / 3);

  const karten = new Map(), karteAus = (q, seed) => { const paths = q.bahnen.map(p => p.map(c => c.slice())); return { sektor: q.sektor, seed, paths, goal: paths[0][paths[0].length - 1].slice(), blocked: q.steine || [], felder: (q.felder || []).map(f => ({ art: f[0], x: f[1], y: f[2] })) }; };
  TD.levelMap = function (nr) {
    if (karten.has(nr)) return karten.get(nr);
    const m = karteAus(lv(nr), 9000 + nr); m.level = nr; karten.set(nr, m); return m;
  };

  /* ---------- Eine Welle aus einer Liste von Arten ----------
     Jede Art bekommt einen Teil des Budgets und kommt in Trupps mit Lücken dazwischen: dicht, aber nie als Klumpen. */
  function bauWelle(r, typen, n, o) {
    const E = TD.ENEMIES, g = [], dauer = 20 + Math.min(10, n * 0.8), budget = (14 + 8.2 * n) * o.dichte * (o.boss ? 0.6 : 1);
    typen.forEach((t, i) => {
      const w = E[t].w, c = Math.max(w > 3 ? 1 : 2, Math.round(budget / typen.length / w * (t === 'mechaniker' ? 0.5 : 1))), trupp = Math.max(1, Math.round(c / (w < 0.8 ? 7 : w < 1.6 ? 5 : w < 3 ? 3 : 1)));
      for (let j = 0, rest = c; j < trupp; j++) { const m = Math.round(rest / (trupp - j)); rest -= m; g.push({ e: t, n: m, gap: +((E[t].r * 2.3) / (E[t].speed * TD.RULES.tempo) * (0.85 + 0.3 * r())).toFixed(2), at: +(i * 1.5 + (j + 0.35 * r()) * dauer / trupp).toFixed(2), path: o.bahnen > 1 ? j % o.bahnen : null }); }
    });
    if (o.boss) for (let i = 0; i < (o.bosse || 1); i++) g.push({ e: i && o.boss === 'koenigin' ? ['koloss', 'leviathan'][i - 1] : o.boss, n: 1, gap: 1, at: 5 + i * 5, hp: o.bosse > 2 ? 0.5 : o.bosse > 1 ? 0.65 : 1, path: o.bahnen > 1 ? i % o.bahnen : null });
    return { art: o.boss ? 'boss' : typen.length > 2 ? 'ansturm' : 'vorhut', g };
  }
  TD.levelWaves = function (nr, stufe) {
    const q = lv(nr), r = TD.rng(nr * 131 + 7), N = q.folge.length;
    return q.folge.map((zeile, i) => {
      const n = i + 1, typen = zeile.split(' '); if (stufe && n > 2 && n % (stufe > 1 ? 2 : 3) === 0) { const h = q.hart[Math.floor(i / 2) % q.hart.length]; if (!typen.includes(h)) typen.push(h); }
      return bauWelle(r, typen, n, { bahnen: q.bahnen.length, dichte: TD.STUFEN[stufe || 0].dichte * (q.dichte || 1), boss: n === N ? q.boss : null, bosse: q.bosse });
    });
  };
  // Alles, was TD.createGame für ein Level braucht, außer Deck und Kräften
  TD.levelOpts = (nr, stufe) => { const q = lv(nr); return { map: TD.levelMap(nr), waves: TD.levelWaves(nr, stufe), zaeh: q.zaeh[stufe || 0], tiefe: TD.levelTiefe(nr), himmel: q.himmel, topf: q.topf, start: q.start, seed: 9000 + nr * 10 + (stufe || 0) }; };

  /* ---------- Endlos: die zweite Karte jeder Welt ohne Ende, alle acht Wellen ein Boss ---------- */
  TD.ENDLOS_AB = {}; for (const s of TD.SECTOR_ORDER) TD.ENDLOS_AB[s] = TD.LEVEL.findIndex(q => q.sektor === s) + 1; // öffnet sich mit dem Sieg dort
  const endlosKarten = {};
  TD.endlosOpts = function (sektor, seed) {
    const S = TD.SECTORS[sektor], q = TD.LEVEL.filter(l => l.sektor === sektor).pop(), map = endlosKarten[sektor] || (endlosKarten[sektor] = karteAus(q, 700 + S.order)), cache = [], pool = Object.keys(S.pool).filter(t => t !== 'laeufer' && t !== 'drohne');
    const waves = n => cache[n] || (cache[n] = (() => {
      const r = TD.rng((seed ^ 0x5F3759DF) + n * 7919), da = pool.filter(t => S.pool[t] * 1.6 <= n + 1), typen = [r() < 0.5 ? 'laeufer' : 'drohne'];
      if (r() < 0.45) typen.push(typen[0] === 'drohne' ? 'laeufer' : 'drohne'); for (const t of TD.mische(da.slice(), r).slice(0, n < 3 ? 1 : n < 12 ? 2 : 3)) typen.push(t);
      return bauWelle(r, typen, Math.min(n, 14), { bahnen: q.bahnen.length, dichte: 1, boss: n % 8 === 0 ? ['koloss', 'leviathan', 'koenigin'][(n / 8 - 1 + S.order) % 3] : null, bosse: n >= 24 ? 2 : 1 });
    })()), H = {}; { const r = TD.rng(seed ^ 0x3A7F19C5); for (let n = 4 + Math.floor(r() * 2); n < 200; n += 3 + Math.floor(r() * 3)) H[n] = TD.HIMMEL_ORDER[Math.floor(r() * 3)]; }
    return { map, waves, zahl: Infinity, zaeh: q.zaeh[0] * 0.95, grow: 1.2, tiefe: 1, himmel: H, start: q.start, seed };
  };

  // Sterne nach verbliebener Hülle: 3 fast unversehrt, 2 mindestens die Hälfte, 1 geschafft
  TD.sterneFuer = (hull, max) => hull >= max * 0.9 ? 3 : hull >= max * 0.5 ? 2 : 1;

  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
