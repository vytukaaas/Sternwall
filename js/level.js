/* Sternwall – Level der Kampagne: Bahnen, besondere Orte, Wellen, Wetter. Rein, deterministisch, ohne DOM.
   bahnen: Stützpunkte je Bahn, erster Punkt liegt außerhalb, letzter ist der Kern; die Bahn schwingt weich daran entlang.
   felder: [Art, x, y], steine: [x, y, Radius]. folge: eine Zeile je Welle, Gegnerarten. himmel: { Welle: Ereignis }.
   zaeh = Zähigkeit auf Normal, Schwer, Albtraum (tools/bot.js eichen, nicht raten). */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, L = (sektor, name, text, o) => Object.assign({ sektor, name, text }, o);
  TD.LEVEL = [
    L('aurora', 'Landezone', 'Verbinde deine Türme zu Ketten. Am Ende kommt der Koloss.', { boss: 'koloss', topf: [150, 30],
      bahnen: [[[1.1, -1.6], [1.1, 1.7], [6.1, 2.1], [6.1, 5.2], [1.2, 5.3], [1.2, 8.9], [5.7, 8.9]]],
      felder: [['kristall', 3.5, 3.7], ['quelle', 3.4, 7.1], ['ader', 7.0, 7.2]], steine: [[3.9, 0.3, 0.5], [6.6, 0.4, 0.36], [0.1, 3.6, 0.44], [7.1, 3.6, 0.3], [5.3, 6.9, 0.38]],
      himmel: { 5: 'meteor', 8: 'sonne' }, zaeh: [2.85, 2.7, 2.7], hart: ['springer', 'stoerer'],
      folge: ['laeufer', 'drohne laeufer', 'waechter laeufer', 'brecher', 'drohne gleiter', 'waechter springer', 'brecher mechaniker laeufer', 'gleiter drohne waechter', 'springer brecher drohne', 'laeufer mechaniker drohne'] })
  ];
  const lv = nr => TD.LEVEL[nr - 1];
  TD.levelTiefe = nr => 1 + Math.floor(nr / 3);

  const karten = new Map();
  TD.levelMap = function (nr) {
    if (karten.has(nr)) return karten.get(nr);
    const q = lv(nr), paths = q.bahnen.map(p => p.map(c => c.slice())), m = { sektor: q.sektor, seed: 9000 + nr, level: nr, paths, goal: paths[0][paths[0].length - 1].slice(), blocked: q.steine || [], felder: (q.felder || []).map(f => ({ art: f[0], x: f[1], y: f[2] })) };
    karten.set(nr, m); return m;
  };

  /* ---------- Eine Welle aus einer Liste von Arten ----------
     Jede Art bekommt einen Teil des Budgets und kommt in Trupps mit Lücken dazwischen: dicht, aber nie als Klumpen. */
  function bauWelle(r, typen, n, o) {
    const E = TD.ENEMIES, g = [], dauer = 20 + Math.min(10, n * 0.8), budget = (14 + 8.2 * n) * o.dichte * (o.boss ? 0.6 : 1);
    typen.forEach((t, i) => {
      const w = E[t].w, c = Math.max(w > 3 ? 1 : 2, Math.round(budget / typen.length / w * (t === 'mechaniker' ? 0.5 : 1))), trupp = Math.max(1, Math.round(c / (w < 0.8 ? 7 : w < 1.6 ? 5 : w < 3 ? 3 : 1)));
      for (let j = 0, rest = c; j < trupp; j++) { const m = Math.round(rest / (trupp - j)); rest -= m; g.push({ e: t, n: m, gap: +((E[t].r * 2.3) / (E[t].speed * TD.RULES.tempo) * (0.85 + 0.3 * r())).toFixed(2), at: +(i * 1.5 + (j + 0.35 * r()) * dauer / trupp).toFixed(2), path: o.bahnen > 1 ? j % o.bahnen : null }); }
    });
    if (o.boss) g.push({ e: o.boss, n: 1, gap: 1, at: 5, hp: 1 });
    return { art: o.boss ? 'boss' : typen.length > 2 ? 'ansturm' : 'vorhut', g };
  }
  TD.levelWaves = function (nr, stufe) {
    const q = lv(nr), r = TD.rng(nr * 131 + 7), N = q.folge.length;
    return q.folge.map((zeile, i) => {
      const n = i + 1, typen = zeile.split(' '); if (stufe && n > 2 && n % (stufe > 1 ? 2 : 3) === 0) { const h = q.hart[Math.floor(i / 2) % q.hart.length]; if (!typen.includes(h)) typen.push(h); }
      return bauWelle(r, typen, n, { bahnen: q.bahnen.length, dichte: TD.STUFEN[stufe || 0].dichte * (q.dichte || 1), boss: n === N ? q.boss : null });
    });
  };
  // Alles, was TD.createGame für ein Level braucht, außer Deck und Kräften
  TD.levelOpts = (nr, stufe) => { const q = lv(nr); return { map: TD.levelMap(nr), waves: TD.levelWaves(nr, stufe), zaeh: q.zaeh[stufe || 0], tiefe: TD.levelTiefe(nr), himmel: q.himmel, topf: q.topf, seed: 9000 + nr * 10 + (stufe || 0) }; };

  // Sterne nach verbliebener Hülle: 3 fast unversehrt, 2 mindestens die Hälfte, 1 geschafft
  TD.sterneFuer = (hull, max) => hull >= max * 0.9 ? 3 : hull >= max * 0.5 ? 2 : 1;

  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
