/* Sternwall – Hangar: Ränge, Module, Talente und Lacke der Türme. Rein und ohne DOM, erweitert TD.Meta.
   Eine Leiter je Turm: Jeder Rang schaltet genau eine Sache frei (TD.LEITER) und macht den Turm etwas stärker.
   Module gehören zu einer Klasse und passen genau in deren Türme. Von jedem Modul gibt es eins; weitere Stücke füllen seine Leiste, dann steigt es eine
   Seltenheit auf. Es darf in mehreren Türmen zugleich stecken. Profil: p.turm[kind] = { xp, mod: [id, id, id], tal: [0|1|null ×3], lack }, p.modul[id] = { r, n }. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, M = TD.Meta;

  TD.SELTEN = [{ name: 'Standard', farbe: '#A9BAD3' }, { name: 'Selten', farbe: '#4FB4FF' }, { name: 'Episch', farbe: '#C57BFF' }, { name: 'Legendär', farbe: '#FFB02E' }, { name: 'Mythisch', farbe: '#FF5470' }];
  TD.STUECKE = [3, 6, 12, 24]; // so viele Stücke kostet der Aufstieg zur nächsten Seltenheit
  TD.KLASSEN = {
    impuls: { name: 'Impuls', farbe: '#5CC8FF', tuerme: ['puls', 'nova', 'hangar', 'klinge'] }, energie: { name: 'Energie', farbe: '#C79BFF', tuerme: ['laser', 'tesla', 'brenner'] },
    wucht: { name: 'Sprengkraft', farbe: '#FF9A5C', tuerme: ['moerser', 'rakete', 'miner'] }, feld: { name: 'Feld', farbe: '#6FF2C4', tuerme: ['anker', 'relais', 'gravi', 'schall'] }
  };
  TD.KLASSE_ORDER = Object.keys(TD.KLASSEN);
  const O = (klasse, name, k, werte, text) => ({ klasse, name, k, werte, text });
  TD.MODULE = {
    takter: O('impuls', 'Takter', 'rate', [0.05, 0.08, 0.12, 0.17, 0.24], '+#\u00A0% Tempo'),
    zielrechner: O('impuls', 'Ziel\u00ADrechner', 'crit', [0.05, 0.08, 0.12, 0.17, 0.24], '+#\u00A0% kritische Treffer'),
    doppler: O('impuls', 'Doppler', 'double', [0.05, 0.08, 0.12, 0.17, 0.24], '#\u00A0% Chance auf Doppelschuss'),
    henker: O('impuls', 'Henker', 'execute', [0.03, 0.05, 0.07, 0.1, 0.14], 'Zerstört Gegner unter #\u00A0% Leben'),
    verstaerker: O('energie', 'Ver\u00ADstärker', 'dmg', [0.06, 0.09, 0.14, 0.2, 0.28], '+#\u00A0% Schaden'),
    linse: O('energie', 'Linse', 'range', [0.04, 0.06, 0.09, 0.12, 0.16], '+#\u00A0% Reichweite'),
    kaeltebrand: O('energie', 'Kälte\u00ADbrand', 'kalt', [0.1, 0.16, 0.24, 0.35, 0.5], '+#\u00A0% gegen Gebremste'),
    jagdmodul: O('energie', 'Jagd\u00ADmodul', 'boss', [0.12, 0.2, 0.3, 0.45, 0.6], '+#\u00A0% gegen Bosse'),
    sprengsatz: O('wucht', 'Spreng\u00ADsatz', 'splash', [0.06, 0.09, 0.13, 0.18, 0.25], '+#\u00A0% Umkreis'),
    brandsatz: O('wucht', 'Brand\u00ADsatz', 'burn', [0.1, 0.16, 0.25, 0.36, 0.5], 'Brennt mit #\u00A0% Schaden nach'),
    todesknall: O('wucht', 'Todes\u00ADknall', 'boom', [0.05, 0.08, 0.13, 0.19, 0.26], 'Zerstörte explodieren mit #\u00A0% Leben'),
    zersetzer: O('wucht', 'Zer\u00ADsetzer', 'shred', [0.04, 0.06, 0.09, 0.13, 0.18], 'Reißt je Treffer #\u00A0% Panzer auf, auch für andere Türme'),
    weitfeld: O('feld', 'Weitfeld', 'range', [0.05, 0.08, 0.11, 0.15, 0.2], '+#\u00A0% Reichweite'),
    feldkern: O('feld', 'Feldkern', 'kern', [0.08, 0.13, 0.19, 0.27, 0.36], '+#\u00A0% Wirkung'),
    sparkern: O('feld', 'Sparkern', 'cost', [0.05, 0.08, 0.12, 0.17, 0.23], '#\u00A0% günstiger'),
    bergung: O('feld', 'Bergung', 'bountyAura', [0.08, 0.12, 0.18, 0.26, 0.36], 'Besiegte nebenan: +#\u00A0% Energie')
  };
  TD.MODUL_ORDER = Object.keys(TD.MODULE);
  TD.klasseVon = kind => TD.KLASSE_ORDER.find(k => TD.KLASSEN[k].tuerme.includes(kind));
  TD.moduleFuer = kind => TD.MODUL_ORDER.filter(id => TD.MODULE[id].klasse === TD.klasseVon(kind));
  TD.modulText = (id, r) => TD.MODULE[id].text.replace('#', String(Math.round(TD.MODULE[id].werte[r] * 1000) / 10).replace('.', ','));
  // Wirkung im Turm: Der Feldkern stärkt, was der jeweilige Feldturm kann
  const KERN = { anker: v => ({ slow: v * 0.3 }), relais: v => ({ haste: v * 0.2 }), gravi: v => ({ dmg: v, splash: v * 0.4 }), schall: v => ({ dmg: v, stoss: v * 0.5 }) };
  TD.modulWirkung = (id, r, kind) => { const m = TD.MODULE[id], v = m.werte[r]; return m.k === 'kern' ? KERN[kind](v) : { [m.k]: v }; };

  /* ---------- Talente: Wahl auf Rang 3, 6 und 9, jederzeit umsteckbar ---------- */
  const T = (name, desc, e) => ({ name, desc, e });
  TD.TALENTE = {
    puls: [[T('Schnell\u00ADlader', '+12\u00A0% Tempo', { rate: 0.12 }), T('Fernlauf', '+12\u00A0% Reichweite', { range: 0.12 })], [T('Brand\u00ADpuls', 'Treffer setzen in Brand', { burn: 0.3 }), T('Schwach\u00ADpunkt', '+12\u00A0% kritische Treffer', { crit: 0.12 })], [T('Zwillings\u00ADrohr', 'Schießt auf ein Ziel mehr', { multi: 1 }), T('Henker', 'Zerstört Gegner unter 10\u00A0% Leben', { execute: 0.1 })]],
    moerser: [[T('Schwere Ladung', '+12\u00A0% Schaden', { dmg: 0.12 }), T('Weite Streuung', '+15\u00A0% Umkreis', { splash: 0.15 })], [T('Klebe\u00ADplasma', 'Getroffene brennen', { burn: 0.35 }), T('Panzer\u00ADfresser', 'Treffer reißen Panzer auf, auch für andere Türme', { shred: 0.2 })], [T('Doppel\u00ADschlag', 'Jeder Schuss kommt mit 34\u00A0% Chance doppelt', { double: 0.34 }), T('Ketten\u00ADreaktion', 'Was er zerstört, explodiert', { boom: 0.2 })]],
    anker: [[T('Starkes Feld', 'Bremst 4\u00A0% stärker', { slow: 0.04 }), T('Weites Feld', '+12\u00A0% Reichweite', { range: 0.12 })], [T('Reißfeld', 'Gebremste nehmen 8\u00A0% mehr Schaden', { vuln: 0.08 }), T('Sicht\u00ADfeld', 'Enttarnt alles im Feld', { sight: 1 })], [T('Tief\u00ADkühler', 'Bremst 8\u00A0% stärker und weiter', { slow: 0.08, range: 0.08 }), T('Zer\u00ADmalmen', 'Gebremste nehmen 15\u00A0% mehr Schaden', { vuln: 0.15 })]],
    tesla: [[T('Hoch\u00ADspannung', '+12\u00A0% Schaden', { dmg: 0.12 }), T('Langer Blitz', '+12\u00A0% Reichweite', { range: 0.12 })], [T('Über\u00ADschlag', 'Blitze springen zweimal mehr', { chain: 2 }), T('Ent\u00ADladung', '+12\u00A0% kritische Treffer', { crit: 0.12 })], [T('Dauer\u00ADstrom', '+25\u00A0% Tempo', { rate: 0.25 }), T('Frost\u00ADleiter', '+40\u00A0% Schaden gegen Gebremste', { kalt: 0.4 })]],
    laser: [[T('Klares Prisma', '+12\u00A0% Schaden', { dmg: 0.12 }), T('Lange Linse', '+10\u00A0% Reichweite', { range: 0.1 })], [T('Schild\u00ADbrecher', 'Zieht Schilde viel schneller ab', { pierce: 2 }), T('Schmelz\u00ADstrahl', 'Ziele brennen nach', { burn: 0.25 })], [T('Zweit\u00ADstrahl', 'Ein Strahl mehr', { multi: 1 }), T('Boss\u00ADjäger', '+40\u00A0% Schaden gegen Bosse', { boss: 0.4 })]],
    rakete: [[T('Spreng\u00ADkopf', '+12\u00A0% Schaden', { dmg: 0.12 }), T('Schnell\u00ADlader', '+12\u00A0% Tempo', { rate: 0.12 })], [T('Großer Radius', '+20\u00A0% Umkreis', { splash: 0.2 }), T('Schock\u00ADwelle', '15\u00A0% Chance zu lähmen', { stun: 0.15 })], [T('Doppel\u00ADtorpedo', 'Ein Torpedo mehr', { multi: 1 }), T('Voll\u00ADtreffer', '+20\u00A0% kritische Treffer', { crit: 0.2 })]],
    nova: [[T('Heißer Ring', '+12\u00A0% Schaden', { dmg: 0.12 }), T('Weiter Ring', '+10\u00A0% Reichweite', { range: 0.1 })], [T('Frost\u00ADring', 'Treffer bremsen', { frost: 0.25 }), T('Glutring', 'Treffer setzen in Brand', { burn: 0.3 })], [T('Raserei', '+25\u00A0% Tempo', { rate: 0.25 }), T('Ketten\u00ADreaktion', 'Was er zerstört, explodiert', { boom: 0.2 })]],
    brenner: [[T('Hoch\u00ADdruck', '+12\u00A0% Schaden', { dmg: 0.12 }), T('Lange Düse', '+12\u00A0% Reichweite', { range: 0.12 })], [T('Napalm', 'Brennt viel länger nach', { burn: 0.3 }), T('Schweiß\u00ADflamme', 'Flammen schmelzen Panzer', { shred: 0.015 })], [T('Thermo\u00ADschock', '+40\u00A0% Schaden gegen Gebremste', { kalt: 0.4 }), T('Feuer\u00ADsturm', 'Was er zerstört, explodiert', { boom: 0.2 })]],
    hangar: [[T('Schnell\u00ADfeuer', '+12\u00A0% Tempo', { rate: 0.12 }), T('Funkmast', '+12\u00A0% Reichweite', { range: 0.12 })], [T('Ziel\u00ADsucher', '+12\u00A0% kritische Treffer', { crit: 0.12 }), T('Luft\u00ADhoheit', '+40\u00A0% Schaden gegen Flieger', { air: 0.4 })], [T('Verstär\u00ADkung', 'Eine Drohne mehr', { multi: 1 }), T('Gnaden\u00ADlos', 'Zerstört Gegner unter 8\u00A0% Leben', { execute: 0.08 })]],
    miner: [[T('Dicke Minen', '+12\u00A0% Schaden', { dmg: 0.12 }), T('Streu\u00ADminen', '+15\u00A0% Umkreis', { splash: 0.15 })], [T('Großes Lager', 'Drei Minen mehr liegen bereit', { multi: 1 }), T('Blend\u00ADladung', '15\u00A0% Chance zu lähmen', { stun: 0.15 })], [T('Ketten\u00ADreaktion', 'Was sie zerstören, explodiert', { boom: 0.2 }), T('Hohl\u00ADladung', '+60\u00A0% Schaden gegen Bosse', { boss: 0.6 })]],
    relais: [[T('Starkes Signal', 'Nachbarn feuern 4\u00A0% schneller', { haste: 0.04 }), T('Weites Signal', '+12\u00A0% Reichweite', { range: 0.12 })], [T('Ziel\u00ADhilfe', 'Nachbarn: +5\u00A0% Schaden', { dmgBuff: 0.05 }), T('Spar\u00ADschaltung', '20\u00A0% günstiger', { cost: 0.2 })], [T('Kommando\u00ADnetz', 'Nachbarn: +10\u00A0% Schaden', { dmgBuff: 0.1 }), T('Volle Leistung', 'Nachbarn feuern 10\u00A0% schneller', { haste: 0.1 })]],
    gravi: [[T('Weiter Sog', '+12\u00A0% größere Löcher', { splash: 0.12 }), T('Weiter Wurf', '+12\u00A0% Reichweite', { range: 0.12 })], [T('Gezeiten\u00ADkraft', '+25\u00A0% Schaden', { dmg: 0.25 }), T('Schnelle Hand', '+15\u00A0% Tempo', { rate: 0.15 })], [T('Riesen\u00ADloch', '+20\u00A0% größere Löcher, +15\u00A0% Schaden', { splash: 0.2, dmg: 0.15 }), T('Doppel\u00ADschicht', '+30\u00A0% Tempo', { rate: 0.3 })]],
    klinge: [[T('Scharfer Schliff', '+12\u00A0% Schaden', { dmg: 0.12 }), T('Weiter Wurf', '+12\u00A0% Reichweite', { range: 0.12 })], [T('Säge\u00ADzähne', 'Schnitte reißen Panzer auf', { shred: 0.02 }), T('Frost\u00ADstahl', 'Schnitte bremsen', { frost: 0.25 })], [T('Zweite Scheibe', 'Wirft eine Scheibe mehr', { multi: 1 }), T('Ketten\u00ADreaktion', 'Was sie zerstört, explodiert', { boom: 0.2 })]],
    schall: [[T('Lauter', '+12\u00A0% Schaden', { dmg: 0.12 }), T('Weiter Hall', '+12\u00A0% Reichweite', { range: 0.12 })], [T('Wucht', 'Wirft 30\u00A0% weiter zurück', { stoss: 0.3 }), T('Betäubung', '15\u00A0% Chance zu lähmen', { stun: 0.15 })], [T('Schneller Takt', '+25\u00A0% Tempo', { rate: 0.25 }), T('Kälte\u00ADschock', '+40\u00A0% Schaden gegen Gebremste', { kalt: 0.4 })]]
  };

  /* ---------- Lacke: nur Aussehen. Farben h Haupt, l hell, d dunkel, g Leuchten; der Akzent kommt vom Turm selbst (models.js) ---------- */
  TD.LACKE = [{ name: 'Werks\u00ADlack' }, { name: 'Nacht\u00ADflug', h: '#272C3C', d: '#12151F' }, { name: 'Kupfer', h: '#C96F38', l: '#FFDDB0', d: '#4A2413', g: '#FFC98A' }, { name: 'Polar\u00ADlicht', h: '#1FB0A6', l: '#DDB0FF', d: '#2B1F68', g: '#8FFFE0' }, { name: 'Gold', h: '#F0B22C', l: '#FFF3C0', d: '#5C3B0B', g: '#FFE98A' }];

  /* ---------- Rangleiter ---------- */
  TD.LEITER = [null, { art: 'modul', i: 0 }, { art: 'lack', i: 1 }, { art: 'talent', i: 0 }, { art: 'modul', i: 1 }, { art: 'lack', i: 2 }, { art: 'talent', i: 1 }, { art: 'modul', i: 2 }, { art: 'lack', i: 3 }, { art: 'talent', i: 2 }, { art: 'lack', i: 4 }]; // [Rang]
  TD.RANG_MAX = TD.LEITER.length - 1;
  TD.leiterText = r => { const q = TD.LEITER[r]; return q.art === 'modul' ? q.i + 1 + '. Modulplatz' : q.art === 'talent' ? q.i + 1 + '. Talent' : 'Lack ' + TD.LACKE[q.i].name; };
  M.rangFuer = (art, i) => TD.LEITER.findIndex(q => q && q.art === art && q.i === i);
  M.rangXp = l => 40 + 25 * l; // von Rang l zu l + 1
  M.HANGAR_AB = 3;
  M.hangarOffen = p => M.sterneVon(p, M.HANGAR_AB, 0) > 0;

  const leer = () => ({ xp: 0, mod: [null, null, null], tal: [null, null, null], lack: 0 });
  M.turmStand = (p, kind) => p.turm[kind] || (p.turm[kind] = leer());
  M.rang = function (p, kind) { let xp = (p.turm[kind] || leer()).xp, l = 1; while (l < TD.RANG_MAX && xp >= M.rangXp(l)) { xp -= M.rangXp(l); l++; } return { rang: l, rest: xp, bis: l < TD.RANG_MAX ? M.rangXp(l) : 0 }; };
  const frei = (p, kind, art, i) => i === 0 && art === 'lack' ? true : M.rang(p, kind).rang >= M.rangFuer(art, i); M.platzFrei = frei;

  M.modulSetzen = function (p, kind, platz, id) {
    if (!(platz >= 0 && platz < 3) || !frei(p, kind, 'modul', platz)) return false; const t = M.turmStand(p, kind); if (id == null) { t.mod[platz] = null; return true; }
    if (!p.modul[id] || TD.MODULE[id].klasse !== TD.klasseVon(kind)) return false; const alt = t.mod.indexOf(id); if (alt >= 0) t.mod[alt] = t.mod[platz]; t.mod[platz] = id; return true; // steckt es schon hier, tauschen beide Plätze
  };
  M.talentWaehlen = (p, kind, i, w) => { if (!TD.TALENTE[kind][i] || !TD.TALENTE[kind][i][w] || !frei(p, kind, 'talent', i)) return false; M.turmStand(p, kind).tal[i] = w; return true; };
  M.lackWaehlen = (p, kind, i) => { if (!TD.LACKE[i] || !frei(p, kind, 'lack', i)) return false; M.turmStand(p, kind).lack = i; return true; };
  // Leere Plätze füllen, das Seltenste zuerst; probe: nur zählen
  M.bestuecken = function (p, probe) {
    let n = 0; if (!M.hangarOffen(p)) return 0;
    for (const kind of M.tuerme(p)) { const t = p.turm[kind] || leer(), L = TD.moduleFuer(kind).filter(id => p.modul[id] && !t.mod.includes(id)).sort((a, b) => p.modul[b].r - p.modul[a].r); for (let i = 0; i < 3 && L.length; i++) if (!t.mod[i] && frei(p, kind, 'modul', i)) { const id = L.shift(); n++; if (!probe) M.modulSetzen(p, kind, i, id); } }
    return n;
  };
  M.talentOffen = (p, kind) => [0, 1, 2].some(i => frei(p, kind, 'talent', i) && (p.turm[kind] || leer()).tal[i] == null);
  M.modulLeer = (p, kind) => { const t = p.turm[kind] || leer(), da = TD.moduleFuer(kind).filter(id => p.modul[id] && !t.mod.includes(id)).length; return da > 0 && [0, 1, 2].some(i => !t.mod[i] && frei(p, kind, 'modul', i)); };

  /* ---------- Module sammeln und verschmelzen ---------- */
  M.modulGeben = function (p, id, n) { const neu = !p.modul[id]; if (neu) { p.modul[id] = { r: 0, n: 0 }; n--; } p.modul[id].n += n; return neu; };
  M.kannSteigen = (p, id) => { const q = p.modul[id]; return !!q && q.r < TD.STUECKE.length && q.n >= TD.STUECKE[q.r]; };
  M.verschmelzen = function (p, id) { if (!M.kannSteigen(p, id)) return false; const q = p.modul[id]; q.n -= TD.STUECKE[q.r]; q.r++; return true; };
  M.steigbar = p => TD.MODUL_ORDER.filter(id => M.kannSteigen(p, id));
  M.hangarNeu = p => M.hangarOffen(p) && (!p.gesehen.includes('hangar-geschenk') || M.steigbar(p).length > 0 || M.tuerme(p).some(k => M.talentOffen(p, k) || M.modulLeer(p, k)));
  // Zur Eröffnung: aus jeder Klasse ein Modul, eins davon gleich zum Verschmelzen
  M.hangarGeschenk = function (p) { if (!M.hangarOffen(p) || p.gesehen.includes('hangar-geschenk')) return null; p.gesehen.push('hangar-geschenk');
    if (p.zahl.siege && !TD.TOWER_ORDER.some(k => p.turm[k] && p.turm[k].xp)) for (const k of M.tuerme(p)) M.turmStand(p, k).xp = 45 * Math.min(12, p.zahl.siege); // Stand von vor dem Hangar: Erfahrung nachreichen
    const g = [['takter', 1], ['verstaerker', 4], ['sprengsatz', 1], ['weitfeld', 1]]; for (const [id, n] of g) M.modulGeben(p, id, n); return g; };

  // Beute eines Kampfes: ein bis drei Module, davon mehrere Stücke. Noch nie Gefundenes kommt öfter.
  M.beuteFuer = function (p, k, g, sieg, sterne) {
    if (!M.hangarOffen(p)) return []; const r = TD.rng((k.seed ^ 0x5bd1e995) >>> 0);
    let n = k.jagd ? sieg ? 14 : M.geschafft(g) : !k.level ? Math.min(12, Math.floor(M.geschafft(g) / 3)) : sieg ? Math.round((2 + sterne) * [1, 1.5, 2][k.stufe]) : g.wave > g.waveCount / 2 ? 1 : 0; const out = [], arten = Math.min(3, Math.ceil(n / 2));
    for (let i = 0; i < arten && n > 0; i++) {
      const L = TD.MODUL_ORDER.filter(id => !out.some(o => o[0] === id)), W = L.map(id => { const q = p.modul[id]; return !q ? 3 : q.r === TD.STUECKE.length ? 0.1 : 1; }); let w = r() * W.reduce((a, b) => a + b, 0), j = 0; while (j < L.length - 1 && (w -= W[j]) > 0) j++;
      const m = i === arten - 1 ? n : Math.max(1, Math.round(n / (arten - i))); n -= m; out.push([L[j], m]);
    }
    return out;
  };
  // Erfahrung nach investierter Energie; ein Titan zählt für beide Eltern
  M.erfahrung = function (k, g, sieg) {
    const e = {}; let alles = 0; const add = (id, v) => { e[id] = (e[id] || 0) + v; alles += v; };
    for (const t of g.towers) { const v = Math.max(50, t.spent || 0), T = TD.TITANEN[t.kind]; if (T) { add(T.a, v / 2); add(T.b, v / 2); } else add(t.kind, v); }
    const topf = 40 * M.geschafft(g) * (k.level ? [1, 1.25, 1.5][k.stufe] : k.jagd ? 1.5 : 1); for (const id in e) e[id] = Math.round(topf * e[id] / alles); return e;
  };

  /* ---------- Was in den Kampf mitgeht: wird beim Start festgehalten ---------- */
  M.ruestung = function (p, deck) {
    const o = {}; if (!M.hangarOffen(p)) return o;
    for (const kind of deck) { const t = p.turm[kind], r = M.rang(p, kind).rang; if (t) o[kind] = { rang: r, tal: t.tal.map((w, i) => w != null && r >= M.rangFuer('talent', i) ? w : null), mod: t.mod.filter((id, i) => id && p.modul[id] && r >= M.rangFuer('modul', i)).map(id => [id, p.modul[id].r]) }; }
    return o;
  };
  const jeRang = { anker: { slow: 0.004 }, relais: { haste: 0.005 }, gravi: { dmg: 0.02, splash: 0.006 } }, SCHADEN = { dmg: 0.02 };
  M.wirkung = function (kind, q) { // q = { rang, tal, mod: [[id, r]] } → Effekte für TD.towerStats
    const a = jeRang[kind] || SCHADEN, rang = {}; for (const k in a) rang[k] = a[k] * (q.rang - 1);
    return TD.mix(rang, ...q.tal.map((w, i) => w == null ? null : TD.TALENTE[kind][i][w].e), ...q.mod.map(([id, r]) => TD.modulWirkung(id, r, kind)));
  };
  // Dieselben Effekte in Worten, für die Zeile im Hangar
  const WORT = { dmg: '+# Schaden', rate: '+# Tempo', range: '+# Reichweite', splash: '+# Umkreis', crit: '+# kritisch', double: '# Doppelschuss', multi: '+1 Ziel', chain: '+2 Sprünge', burn: '# Brand', kalt: '+# gegen Gebremste', boss: '+# gegen Bosse', air: '+# gegen Flieger', pierce: 'bricht Schilde', shred: '# Panzerbruch', boom: '# Todesknall', execute: 'zerstört unter # Leben', stun: '# Lähmung', stoss: '+# Rückstoß', frost: 'bremst um #', slow: '+# Bremse', vuln: '+# Schaden an Gebremsten', sight: 'enttarnt', haste: 'Nachbarn +# Tempo', dmgBuff: 'Nachbarn +# Schaden', bountyAura: '+# Energie von Besiegten', cost: '# günstiger' };
  const MEHR = { hangar: '+1 Drohne', miner: '+3 Minen', rakete: '+1 Torpedo', laser: '+1 Strahl', klinge: '+1 Scheibe' };
  M.wirktText = (kind, e) => Object.keys(WORT).filter(k => e[k] > 0.0005).map(k => (k === 'multi' && MEHR[kind] || WORT[k]).replace('#', String(Math.round(e[k] * 1000) / 10).replace('.', ',') + '\u00A0%').replace(/ /g, '\u00A0')).join(', ');
  M.gear = function (ruest) {
    const o = {}; for (const kind in ruest) o[kind] = M.wirkung(kind, ruest[kind]);
    for (const id of TD.TITAN_ORDER) { const T = TD.TITANEN[id], v = k => { const e = o[k] || {}; return (e.dmg || 0) + (e.rate || 0) + (e.crit || 0) + (e.splash || 0) / 2; }; o[id] = { dmg: (v(T.a) + v(T.b)) / 2 }; }
    return o;
  };
  M.ruestPruefen = function (raw) {
    const o = {}, int = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? Math.floor(TD.clamp(v, a, b)) : d; if (!raw || typeof raw !== 'object') return o;
    for (const kind of TD.TOWER_ORDER) { const q = raw[kind]; if (!q || typeof q !== 'object') continue; const da = new Set(); o[kind] = { rang: int(q.rang, 1, TD.RANG_MAX, 1), tal: [0, 1, 2].map(i => { const w = (q.tal || [])[i]; return w === 0 || w === 1 ? w : null; }), mod: (Array.isArray(q.mod) ? q.mod : []).filter(m => Array.isArray(m) && TD.MODULE[m[0]] && TD.MODULE[m[0]].klasse === TD.klasseVon(kind) && !da.has(m[0]) && da.add(m[0])).slice(0, 3).map(m => [m[0], int(m[1], 0, TD.STUECKE.length, 0)]) }; }
    return o;
  };

  // Aussehen: Schmuck nach Rang (Einer), Lack (Zehner)
  M.optik = (p, kind, lack) => { const r = M.hangarOffen(p) ? M.rang(p, kind).rang : 1; return (r >= 10 ? 4 : r >= 9 ? 3 : r >= 6 ? 2 : r >= 3 ? 1 : 0) + 10 * (lack != null ? lack : (p.turm[kind] || leer()).lack); };
  M.optiken = p => TD.TOWER_ORDER.reduce((o, k) => { o[k] = M.optik(p, k); return o; }, {});

  /* ---------- Prüfen und Vereinen (von meta.js gerufen) ---------- */
  const wert = q => q ? TD.STUECKE.slice(0, q.r).reduce((a, b) => a + b, 1) + q.n : 0;
  M.hangarPruefen = function (p, raw) {
    const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, int = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? Math.floor(TD.clamp(v, a, b)) : d; p.turm = {}; p.modul = {};
    for (const id of TD.MODUL_ORDER) { const q = obj(raw.modul)[id]; if (q && typeof q === 'object') p.modul[id] = { r: int(q.r, 0, TD.STUECKE.length, 0), n: int(q.n, 0, 9999, 0) }; }
    for (const kind of TD.TOWER_ORDER) { const q = obj(raw.turm)[kind]; if (!q || typeof q !== 'object') continue; const t = p.turm[kind] = leer(); t.xp = int(q.xp, 0, 1e6, 0);
      [0, 1, 2].forEach(i => { const id = (q.mod || [])[i], w = (q.tal || [])[i]; if (id && !t.mod.includes(id)) M.modulSetzen(p, kind, i, id); if (w === 0 || w === 1) M.talentWaehlen(p, kind, i, w); }); M.lackWaehlen(p, kind, int(q.lack, 0, TD.LACKE.length - 1, 0)); }
  };
  M.hangarVereinen = function (roh, p, q) { // roh = Kopie des jüngeren
    for (const k in q.turm) if (!roh.turm[k]) roh.turm[k] = q.turm[k]; else roh.turm[k].xp = Math.max(roh.turm[k].xp, q.turm[k].xp);
    for (const id in q.modul) { const a = p.modul[id], b = q.modul[id], r = Math.max(b.r, a ? a.r : 0); roh.modul[id] = { r, n: Math.max(wert(a), wert(b)) - wert({ r, n: 0 }) }; } // die höhere Seltenheit gilt, der größere Wert auch
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
