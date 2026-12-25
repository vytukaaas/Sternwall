/* Sternwall – Spielinhalte: Türme, Titanen, Gegner, Sektoren, Himmel, Superkräfte, Funde, Talente, Module.
   IDs sind fest (Darstellung und Spielstände hängen daran). Zahlen gehören dem Balancing. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {};

  /* ---------- Türme ----------
     lv[0..1] = Stufe 1 und 2, danach ein Weg a oder b mit Stufe 3 und 4 (a.lv[0..1]). cost = Energie für diesen Schritt.
     Schritte kosten 1 · 1,3 · 2,6 · 5 mal den Grundpreis.
     type: 'kinetik' (Panzer schützt, zieht je Treffer einen Schildpunkt), 'energie' (ignoriert Panzer, trifft Getarnte, schwach gegen Schilde),
     'explosiv' (Panzer schützt halb), 'feld' und 'hilfe' (kein Schaden). */
  TD.TOWERS = {
    puls: {
      name: 'Pulsgeschütz', short: 'Schnell, einzeln', air: true, type: 'kinetik', gut: ['schild', 'flieger'], schwach: ['panzer'],
      desc: 'Feuert schnell auf ein Ziel. Knackt Schilde.',
      lv: [{ cost: 50, dmg: 10.2, rate: 1.9, range: 2.3 }, { cost: 65, dmg: 18.1, rate: 2.1, range: 2.45 }],
      a: { name: 'Drillingspuls', desc: 'Feuert auf mehrere Ziele zugleich.', lv: [{ cost: 130, dmg: 19.2, rate: 2.2, range: 2.6, multi: 2 }, { cost: 180, dmg: 27.1, rate: 2.4, range: 2.7, multi: 3 }] },
      b: { name: 'Railgun', desc: 'Weit und hart, oft kritisch.', lv: [{ cost: 130, dmg: 56, rate: 0.85, range: 3.1, crit: 0.2, critMul: 2.2 }, { cost: 180, dmg: 100, rate: 0.85, range: 3.5, crit: 0.25, critMul: 2.5 }] }
    },
    moerser: {
      name: 'Plasmamörser', short: 'Trifft ganze Gruppen', air: false, type: 'explosiv', gut: ['schwarm', 'panzer'], schwach: ['schild'],
      desc: 'Plasmakugel mit Flächenschaden. Nur am Boden.',
      lv: [{ cost: 80, dmg: 25.4, rate: 0.62, range: 2.4, splash: 0.85 }, { cost: 105, dmg: 49, rate: 0.67, range: 2.5, splash: 0.92 }],
      a: { name: 'Erschütterer', desc: 'Riesige Kugel, die Getroffene betäubt.', lv: [{ cost: 210, dmg: 98, rate: 0.52, range: 2.65, splash: 1.12, stunBase: 0.45 }, { cost: 290, dmg: 170, rate: 0.52, range: 2.8, splash: 1.35, stunBase: 0.7 }] },
      b: { name: 'Streuplasma', desc: 'Jede Kugel platzt in viele kleine.', lv: [{ cost: 210, dmg: 55, rate: 0.75, range: 2.65, splash: 0.9, cluster: 3, clusterDmg: 28, clusterR: 0.5 }, { cost: 290, dmg: 85, rate: 0.85, range: 2.8, splash: 0.95, cluster: 5, clusterDmg: 42, clusterR: 0.55 }] }
    },
    anker: {
      name: 'Kryoturm', short: 'Bremst alles', air: true, type: 'feld', gut: ['schnell'],
      desc: 'Frostfeld, das alles bremst. Kein eigener Schaden.',
      lv: [{ cost: 65, range: 1.7, slow: 0.28 }, { cost: 85, range: 1.85, slow: 0.36 }],
      a: { name: 'Nullpunkt', desc: 'Tiefkälte: Gebremste nehmen mehr Schaden.', lv: [{ cost: 170, range: 2.0, slow: 0.43, vuln: 0.12 }, { cost: 235, range: 2.2, slow: 0.5, vuln: 0.25 }] },
      b: { name: 'Frostwelle', desc: 'Eine Kältewelle wirft regelmäßig alles zurück.', lv: [{ cost: 170, range: 1.95, slow: 0.38, push: 1.0, pushEvery: 6 }, { cost: 235, range: 2.1, slow: 0.42, push: 1.6, pushEvery: 5 }] }
    },
    nova: {
      name: 'Novaring', short: 'Rundum, ganz nah', air: false, type: 'kinetik', gut: ['schild', 'schnell'], schwach: ['panzer'],
      desc: 'Trifft ständig alles direkt um sich herum.',
      lv: [{ cost: 80, dmg: 7.4, rate: 4, range: 1.4 }, { cost: 105, dmg: 12.9, rate: 4, range: 1.5 }],
      a: { name: 'Supernova', desc: 'Größerer Ring, erwischt auch Flieger.', lv: [{ cost: 210, dmg: 15.7, rate: 4, range: 1.75, air: true }, { cost: 290, dmg: 23.5, rate: 4, range: 2.05, air: true }] },
      b: { name: 'Zerreißer', desc: 'Reißt Panzer dauerhaft auf.', lv: [{ cost: 210, dmg: 20.2, rate: 4, range: 1.52, shred: 0.03 }, { cost: 290, dmg: 32.5, rate: 4, range: 1.58, shred: 0.06 }] }
    },
    laser: {
      name: 'Prismenlaser', short: 'Strahl durch Panzer', air: true, type: 'energie', gut: ['panzer', 'boss'], schwach: ['schwarm'],
      desc: 'Wird stärker, je länger er ein Ziel hält. Ignoriert Panzer.',
      lv: [{ cost: 100, dps: 24.4, range: 2.6, ramp: 2.5, rampTime: 3 }, { cost: 130, dps: 49, range: 2.75, ramp: 2.5, rampTime: 3 }],
      a: { name: 'Brennpunkt', desc: 'Brennt sich fest, bis zu achtfacher Schaden.', lv: [{ cost: 260, dps: 68, range: 2.9, ramp: 5, rampTime: 5 }, { cost: 360, dps: 100, range: 3.0, ramp: 8, rampTime: 6 }] },
      b: { name: 'Spektrum', desc: 'Mehrere Strahlen auf einmal.', lv: [{ cost: 260, dps: 41, range: 2.8, ramp: 2, rampTime: 2.5, beams: 3 }, { cost: 360, dps: 55, range: 2.9, ramp: 2, rampTime: 2.5, beams: 5 }] }
    },
    rakete: {
      name: 'Torpedowerfer', short: 'Weit und wuchtig', air: true, type: 'explosiv', gut: ['flieger', 'boss'], schwach: ['schwarm'],
      desc: 'Sucht sein Ziel über das halbe Feld. Lädt langsam.',
      lv: [{ cost: 110, dmg: 63, rate: 0.32, range: 3.8, splash: 0.55 }, { cost: 145, dmg: 120, rate: 0.34, range: 4.0, splash: 0.6 }],
      a: { name: 'Glutsturm', desc: 'Großer Knall, danach brennt es heftig nach.', lv: [{ cost: 285, dmg: 140, rate: 0.35, range: 4.2, splash: 0.9, burnBase: 24 }, { cost: 395, dmg: 210, rate: 0.36, range: 4.4, splash: 1.15, burnBase: 46 }] },
      b: { name: 'Sternenbrecher', desc: 'Reicht überall hin und trifft das stärkste Ziel.', lv: [{ cost: 285, dmg: 460, rate: 0.15, range: 99, splash: 0.3, strongest: true }, { cost: 395, dmg: 920, rate: 0.16, range: 99, splash: 0.35, strongest: true }] }
    },
    tesla: {
      name: 'Teslaspule', short: 'Blitz springt weiter', air: true, type: 'energie', gut: ['schwarm', 'tarn'], schwach: ['panzer', 'boss'],
      desc: 'Der Blitz springt von Ziel zu Ziel. Trifft Getarnte.',
      lv: [{ cost: 90, dmg: 21.5, rate: 1.0, range: 2.1, chain: 2, chainR: 1.45 }, { cost: 115, dmg: 37.8, rate: 1.05, range: 2.2, chain: 3, chainR: 1.4 }],
      a: { name: 'Gewitterfront', desc: 'Springt auf sehr viele Ziele.', lv: [{ cost: 235, dmg: 50, rate: 1.1, range: 2.35, chain: 5, chainR: 1.55 }, { cost: 325, dmg: 71, rate: 1.15, range: 2.45, chain: 7, chainR: 1.7 }] },
      b: { name: 'Lähmspule', desc: 'Blitze können Ziele kurz lähmen.', lv: [{ cost: 235, dmg: 69, rate: 1.05, range: 2.25, chain: 3, chainR: 1.45, stun: 0.18 }, { cost: 325, dmg: 110, rate: 1.05, range: 2.35, chain: 3, chainR: 1.5, stun: 0.3 }] }
    },
    relais: {
      name: 'Feldrelais', short: 'Stärkt Nachbarn', air: false, type: 'hilfe', gut: [],
      desc: 'Türme in der Nähe feuern schneller. Das stärkste Relais zählt.',
      lv: [{ cost: 75, range: 1.5, haste: 0.16 }, { cost: 100, range: 1.6, haste: 0.24 }],
      a: { name: 'Übertaktung', desc: 'Nachbarn feuern viel schneller und härter.', lv: [{ cost: 195, range: 1.75, haste: 0.34, dmgBuff: 0.07 }, { cost: 270, range: 1.9, haste: 0.43, dmgBuff: 0.15 }] },
      b: { name: 'Sammelfeld', desc: 'Besiegte in der Nähe bringen mehr Energie.', lv: [{ cost: 195, range: 2.0, haste: 0.27, bountyAura: 0.3 }, { cost: 270, range: 2.3, haste: 0.31, bountyAura: 0.6 }] }
    },
    // kegel = halber Öffnungswinkel, burn = Anteil des Schadens, der nachbrennt
    brenner: {
      name: 'Sonnenbrenner', short: 'Flammen auf alles davor', air: true, type: 'explosiv', gut: ['schwarm', 'heiler'], schwach: ['schild'],
      desc: 'Flammenstoß aus nächster Nähe. Trifft alles davor und brennt nach.',
      lv: [{ cost: 75, dmg: 5.1, rate: 6, range: 1.65, kegel: 0.5, burn: 0.3 }, { cost: 100, dmg: 8.6, rate: 6, range: 1.8, kegel: 0.52, burn: 0.35 }],
      a: { name: 'Drachenatem', desc: 'Viel weiter und breiter.', lv: [{ cost: 195, dmg: 10.5, rate: 6, range: 2.2, kegel: 0.64, burn: 0.4 }, { cost: 275, dmg: 14.8, rate: 6, range: 2.6, kegel: 0.78, burn: 0.5 }] },
      b: { name: 'Weißglut', desc: 'Blaue Flamme, die Panzer schmilzt.', lv: [{ cost: 195, dmg: 14.8, rate: 6, range: 1.85, kegel: 0.42, burn: 0.35, shred: 0.035 }, { cost: 275, dmg: 25, rate: 6, range: 1.95, kegel: 0.44, burn: 0.4, shred: 0.06 }] }
    },
    // drohnen = wie viele kreisen, rate = Schüsse je Drohne
    hangar: {
      name: 'Drohnenhangar', short: 'Jagt weit im Umkreis', air: true, type: 'kinetik', gut: ['flieger', 'heiler', 'stoerer'], schwach: ['panzer'],
      desc: 'Seine Drohnen fliegen los und jagen, was in die Nähe kommt.',
      lv: [{ cost: 105, dmg: 8.1, rate: 2.2, range: 3.0, drohnen: 2 }, { cost: 135, dmg: 10.8, rate: 2.3, range: 3.2, drohnen: 3 }],
      a: { name: 'Schwarmbucht', desc: 'Schickt einen ganzen Schwarm.', lv: [{ cost: 275, dmg: 14.6, rate: 2.4, range: 3.4, drohnen: 5 }, { cost: 380, dmg: 18.4, rate: 2.6, range: 3.6, drohnen: 7 }] },
      b: { name: 'Jagdstaffel', desc: 'Wenige schwere Jäger mit Bordraketen.', lv: [{ cost: 275, dmg: 67, rate: 0.85, range: 3.6, drohnen: 2, splash: 0.5 }, { cost: 380, dmg: 110, rate: 0.95, range: 3.9, drohnen: 3, splash: 0.6 }] }
    },
    // rate = Minen je Sekunde, vorrat = wie viele zugleich liegen
    miner: {
      name: 'Minenleger', short: 'Fallen auf der Bahn', air: false, type: 'explosiv', gut: ['panzer', 'schnell'], schwach: ['boss'],
      desc: 'Legt Minen auf die Bahn in seiner Nähe. Sie bleiben liegen, bis jemand darauftritt.',
      lv: [{ cost: 85, dmg: 49, rate: 0.68, range: 1.75, splash: 0.7, vorrat: 5 }, { cost: 110, dmg: 90, rate: 0.74, range: 1.9, splash: 0.75, vorrat: 6 }],
      a: { name: 'Minenteppich', desc: 'Legt doppelt so schnell und viel mehr.', lv: [{ cost: 220, dmg: 98, rate: 1.4, range: 2.1, splash: 0.8, vorrat: 10 }, { cost: 305, dmg: 140, rate: 1.8, range: 2.3, splash: 0.85, vorrat: 14 }] },
      b: { name: 'Schockminen', desc: 'Lähmen alles ringsum und brechen Schilde.', lv: [{ cost: 220, dmg: 160, rate: 0.74, range: 2.0, splash: 1.0, vorrat: 6, stunBase: 0.8, schild: 6 }, { cost: 305, dmg: 250, rate: 0.81, range: 2.15, splash: 1.15, vorrat: 7, stunBase: 1.2, schild: 12 }] }
    },
    // sog = Umkreis des Feldes, dauer = Sekunden, dmg = Schaden je Sekunde darin
    gravi: {
      name: 'Gravitationswerfer', short: 'Zieht Gegner zusammen', air: true, type: 'energie', gut: ['schnell', 'tarn'], schwach: ['boss'],
      desc: 'Wirft kleine Schwarze Löcher: Gegner werden zusammengezogen und festgehalten.',
      lv: [{ cost: 100, dmg: 15, rate: 0.23, range: 2.5, sog: 0.9, dauer: 1.8 }, { cost: 130, dmg: 26, rate: 0.25, range: 2.7, sog: 1.0, dauer: 2.0 }],
      a: { name: 'Ereignishorizont', desc: 'Größer, stärker und länger.', lv: [{ cost: 260, dmg: 42, rate: 0.26, range: 2.9, sog: 1.2, dauer: 2.4 }, { cost: 360, dmg: 60, rate: 0.26, range: 3.1, sog: 1.45, dauer: 2.8 }] },
      b: { name: 'Implosion', desc: 'Am Ende stürzt alles in sich zusammen und explodiert.', lv: [{ cost: 260, dmg: 30, rate: 0.26, range: 2.8, sog: 1.0, dauer: 1.8, knall: 130 }, { cost: 360, dmg: 42, rate: 0.27, range: 2.9, sog: 1.1, dauer: 1.8, knall: 250 }] }
    }
  };
  // Kurze Namen für die Karten im Kampf
  for (const [k, n] of Object.entries({ puls: 'Puls', moerser: 'Mörser', anker: 'Kryo', nova: 'Nova', laser: 'Laser', rakete: 'Torpedo', tesla: 'Tesla', relais: 'Relais', brenner: 'Brenner', hangar: 'Drohnen', miner: 'Minen', gravi: 'Gravi' })) TD.TOWERS[k].mini = n;
  TD.MAX_LVL = 4;
  TD.STAND = 7; // Fassung des Zwischenstands im Kampf; erhöhen, wenn alte Stände nicht mehr passen

  /* ---------- Verbindungen ----------
     Zwei verschiedene Türme in Reichweite (RULES.band) spannen ein Seil, höchstens zwei je Turm. So entstehen Ketten: Jeder Turm darin wird mit jedem
     weiteren stärker. Diese Paare können zusammen mehr, alle anderen geben nur Strom weiter. */
  TD.COMBOS = {
    schockfrost: { a: 'anker', b: 'tesla', name: 'Schockfrost', desc: 'Blitze lähmen Unterkühlte.', farbe: '#A9E8FF' },
    splittereis: { a: 'anker', b: 'moerser', name: 'Splittereis', desc: 'Der Mörser trifft Unterkühlte härter. Sie zerspringen und verletzen Nachbarn.', farbe: '#D6F4FF' },
    funken: { a: 'tesla', b: 'puls', name: 'Funkenmunition', desc: 'Jeder vierte Pulsschuss springt als Blitz weiter.', farbe: '#B49BFF' },
    teppich: { a: 'moerser', b: 'rakete', name: 'Feuerteppich', desc: 'Einschläge beider Türme hinterlassen brennenden Boden.', farbe: '#FF9A4A' },
    markierung: { a: 'laser', b: 'puls', name: 'Zielmarkierung', desc: 'Alle Türme treffen Laserziele viel öfter kritisch.', farbe: '#FF6F92' },
    plasmasturm: { a: 'nova', b: 'tesla', name: 'Plasmasturm', desc: 'Der Novaring erfasst auch Flieger und lädt sie auf: Blitze treffen Geladene härter.', farbe: '#FFE066' },
    dauerstrahl: { a: 'laser', b: 'relais', name: 'Dauerstrahl', desc: 'Der Laser behält beim Zielwechsel die halbe Hitze.', farbe: '#FF9DB4' },
    doppelstart: { a: 'rakete', b: 'relais', name: 'Doppelstart', desc: 'Jeder dritte Torpedo kommt doppelt.', farbe: '#7DFFE0' },
    dampf: { a: 'anker', b: 'brenner', name: 'Dampfschlag', desc: 'Flammen treffen Unterkühlte viel härter.', farbe: '#FFD9C2' },
    kollaps: { a: 'gravi', b: 'moerser', name: 'Kollaps', desc: 'Der Mörser trifft Gegner im Loch des Gravitationswerfers viel härter.', farbe: '#B08CFF' },
    elektromine: { a: 'miner', b: 'tesla', name: 'Elektromine', desc: 'Jede Mine schickt einen Blitz durch die Umstehenden.', farbe: '#8FD0FF' },
    geschwader: { a: 'hangar', b: 'relais', name: 'Geschwader', desc: 'Eine Drohne mehr, und alle schießen schneller.', farbe: '#A8FFB0' }
  };
  TD.STROM = { name: 'Stromkette', desc: 'Je länger die Kette, desto stärker jeder Turm darin.', farbe: '#7FE9FF' };
  TD.COMBO_ORDER = Object.keys(TD.COMBOS);
  TD.bund = id => TD.COMBOS[id] || TD.STROM;
  TD.comboVon = (k, l) => TD.COMBO_ORDER.find(id => { const c = TD.COMBOS[id]; return (c.a === k && c.b === l) || (c.a === l && c.b === k); }) || null;

  /* ---------- Titanen: zwei passende Türme auf Höchststufe werden eins ----------
     Verhalten in sim.js über st.werk: 'komet' (Mörser mit Kältefeld), 'krone' (Blitze auf viele), 'lanze' (Strahl quer durchs Feld), 'salve' (Raketenregen). */
  TD.TITANEN = {
    gletscher: { a: 'anker', b: 'moerser', titan: true, name: 'Gletscher', short: 'Eiskometen', air: true, type: 'explosiv', gut: ['schwarm', 'schnell'], farbe: '#9BE4FF',
      desc: 'Wirft Eiskometen. Alles im Umkreis friert ein, sein Kältefeld bremst dauernd.',
      lv: [{ cost: 0, werk: 'komet', dmg: 430, rate: 0.62, range: 3.5, splash: 1.7, stunBase: 1.1, slow: 0.5, vuln: 0.2, feld: 2.4 }] },
    sturmkrone: { a: 'puls', b: 'tesla', titan: true, name: 'Sturmkrone', short: 'Dauergewitter', air: true, type: 'energie', gut: ['schwarm', 'tarn', 'flieger'], farbe: '#B79BFF',
      desc: 'Schleudert pausenlos Blitze auf vier Ziele zugleich. Jeder springt weiter.',
      lv: [{ cost: 0, werk: 'krone', dmg: 105, rate: 2.4, range: 3.4, multi: 4, chain: 3, chainR: 1.5, stun: 0.06 }] },
    sonnenlanze: { a: 'laser', b: 'puls', titan: true, name: 'Sonnenlanze', short: 'Strahl durchs Feld', air: true, type: 'energie', gut: ['panzer', 'boss'], farbe: '#FFD27A',
      desc: 'Ein Strahl quer über das ganze Feld. Er durchschlägt alles in der Linie.',
      lv: [{ cost: 0, werk: 'lanze', dmg: 620, rate: 0.5, range: 99, breit: 0.55, strongest: true }] },
    weltenbrand: { a: 'moerser', b: 'rakete', titan: true, name: 'Weltenbrand', short: 'Raketenregen', air: true, type: 'explosiv', gut: ['schwarm', 'panzer', 'boss'], farbe: '#FF8A3C',
      desc: 'Zehn Raketen auf einmal. Wo sie einschlagen, brennt der Boden.',
      lv: [{ cost: 0, werk: 'salve', dmg: 135, rate: 0.36, range: 5.5, splash: 0.95, multi: 10 }] }
  };
  TD.TITAN_ORDER = Object.keys(TD.TITANEN);
  TD.titanVon = (k, l) => TD.TITAN_ORDER.find(id => { const c = TD.TITANEN[id]; return (c.a === k && c.b === l) || (c.a === l && c.b === k); }) || null;
  TD.turm = kind => TD.TOWERS[kind] || TD.TITANEN[kind]; // Turm oder Titan

  TD.TOWER_ORDER = ['puls', 'moerser', 'anker', 'tesla', 'laser', 'rakete', 'nova', 'brenner', 'hangar', 'miner', 'relais', 'gravi'];
  TD.DECK_SIZE = 12; // alles, was freigeschaltet ist, kommt mit in den Kampf
  TD.TOWERS_START = ['puls', 'moerser', 'anker', 'tesla', 'laser', 'rakete']; // der Rest kommt mit den Leveln (level.js: frei)

  TD.TARGETS = [
    { id: 'erster', name: 'Vorderstes' },
    { id: 'staerkster', name: 'Stärkstes' },
    { id: 'naechster', name: 'Nächstes' },
    { id: 'letzter', name: 'Hinterstes' }
  ];

  /* ---------- Gegner ----------
     hp Grundwert, speed Zellen/s, armor Abzug je Treffer, reward Energie, bites Hülle, r Größe, w = Gewicht im Wellenbudget,
     tag = Eigenschaft, auf die man sich einstellen kann. */
  TD.ENEMIES = {
    drohne: { name: 'Drohne', desc: 'Schnell, schwach, viele.', tag: 'schwarm', hp: 32, soft: true, speed: 1.75, reward: 2, bites: 1, r: 0.19, w: 0.5 },
    laeufer: { name: 'Läufer', desc: 'Marschiert unbeirrt vorwärts.', hp: 55, speed: 1.05, reward: 3, bites: 1, r: 0.26, w: 1 },
    brecher: { name: 'Brecher', desc: 'Dicker Panzer. Kleine Treffer prallen ab.', tag: 'panzer', hp: 230, speed: 0.64, armor: 11, reward: 10, bites: 2, r: 0.36, w: 4 },
    gleiter: { name: 'Gleiter', desc: 'Fliegt auf kürzestem Weg zum Kern.', tag: 'flieger', hp: 58, speed: 0.85, fly: true, reward: 7, bites: 1, r: 0.28, w: 1.5 },
    bomber: { name: 'Bomber', desc: 'Langsamer, gepanzerter Flieger.', tag: 'flieger', hp: 210, speed: 0.55, fly: true, armor: 7, reward: 16, bites: 3, r: 0.38, w: 4.4 },
    waechter: { name: 'Wächter', desc: 'Schild schluckt Treffer, egal wie hart. Schnellfeuer hilft.', tag: 'schild', hp: 80, speed: 0.88, shield: 10, reward: 8, bites: 1, r: 0.27, w: 2.2 },
    spalter: { name: 'Spalter', desc: 'Zerfällt in kleinere Spalter.', tag: 'schwarm', hp: 130, speed: 0.8, inner: 'spalter2', innerN: 2, reward: 5, bites: 3, r: 0.34, w: 4 },
    spalter2: { name: 'Splitter', hidden: true, tag: 'schwarm', desc: '', hp: 55, speed: 1.05, inner: 'spalter3', innerN: 2, reward: 2, bites: 1, r: 0.25, w: 1.4 },
    spalter3: { name: 'Kleiner Splitter', hidden: true, tag: 'schwarm', desc: '', hp: 24, speed: 1.4, reward: 1, bites: 1, r: 0.17, w: 0.4 },
    springer: { name: 'Phasenspringer', desc: 'Teleportiert sich ein Stück nach vorn.', tag: 'schnell', hp: 115, speed: 0.74, jump: 1.8, jumpEvery: 4, reward: 9, bites: 1, r: 0.27, w: 2 },
    mechaniker: { name: 'Mechaniker', desc: 'Repariert alle um sich herum. Zuerst ausschalten.', tag: 'heiler', hp: 95, speed: 0.86, heal: 0.05, healR: 1.4, reward: 10, bites: 1, r: 0.25, w: 2.2 },
    phantom: { name: 'Phantom', desc: 'Tarnt sich. Dann treffen nur Energiewaffen.', tag: 'tarn', hp: 95, soft: true, speed: 0.95, ghostOn: 3.4, ghostOff: 1.5, reward: 9, bites: 1, r: 0.27, w: 2.2 },
    stoerer: { name: 'Störer', desc: 'Legt regelmäßig den nächsten Turm lahm.', tag: 'stoerer', hp: 125, speed: 0.78, jamEvery: 5, jamR: 2.3, jamFor: 2.2, reward: 11, bites: 1, r: 0.28, w: 2.6 },
    traeger: { name: 'Träger', desc: 'Platzt und entlässt sechs Drohnen.', tag: 'schwarm', hp: 260, speed: 0.6, armor: 4, inner: 'drohne', innerN: 6, reward: 9, bites: 4, r: 0.4, w: 6 },
    segment: { name: 'Segment', hidden: true, desc: '', hp: 150, speed: 0.62, armor: 6, inner: 'laeufer', innerN: 2, reward: 12, bites: 2, r: 0.34, w: 4 },
    koloss: { name: 'Koloss', boss: true, tag: 'boss', desc: 'Sein Stampfen legt Türme lahm.', hp: 1500, speed: 0.5, armor: 9, stunEvery: 6, stunR: 2.2, stunFor: 2.2, reward: 120, bites: 8, r: 0.52, w: 30 },
    leviathan: { name: 'Leviathan', boss: true, tag: 'boss', desc: 'Zieht Segmente voller Läufer hinter sich her.', hp: 1300, speed: 0.6, armor: 10, wagons: 5, reward: 150, bites: 8, r: 0.48, w: 34 },
    koenigin: { name: 'Schwarmkönigin', boss: true, tag: 'boss', desc: 'Ruft Drohnen und rast, wenn sie halb zerstört ist.', hp: 1900, speed: 0.44, armor: 10, summon: 'drohne', summonN: 5, summonEvery: 6.5, rage: 1.7, reward: 220, bites: 10, r: 0.52, w: 40 }
  };
  TD.ENEMY_ORDER = ['drohne', 'laeufer', 'brecher', 'gleiter', 'waechter', 'spalter', 'springer', 'mechaniker', 'phantom', 'stoerer', 'bomber', 'traeger', 'koloss', 'leviathan', 'koenigin'];
  TD.TAGS = {
    schwarm: { name: 'Schwarm', tipp: 'Flächenschaden hilft' }, panzer: { name: 'Panzer', tipp: 'Kleine Treffer prallen ab' },
    schild: { name: 'Schilde', tipp: 'Schnellfeuer hilft' }, flieger: { name: 'Flieger', tipp: 'Mörser, Nova und Minen verfehlen' },
    tarn: { name: 'Tarnung', tipp: 'Nur Energie trifft' }, schnell: { name: 'Sprung', tipp: 'Bremsen und lähmen' },
    heiler: { name: 'Reparatur', tipp: 'Zuerst ausschalten' }, stoerer: { name: 'Störsender', tipp: 'Früh abfangen' }, boss: { name: 'Boss', tipp: 'Viel Schaden auf ein Ziel' }
  };

  // Alle Gegner eines Kampfes tragen eine Verstärkung (Endlos, spätere Etappen)
  TD.AFFIXES = {
    gepanzert: { name: 'Gepanzert', desc: 'Alle Gegner haben mehr Panzer', armor: 5 },
    geschirmt: { name: 'Geschirmt', desc: 'Alle Gegner tragen drei Schildpunkte', shield: 3 },
    rasend: { name: 'Rasend', desc: 'Alle Gegner sind schneller', speed: 1.2 },
    heilend: { name: 'Heilend', desc: 'Alle Gegner reparieren sich selbst', regen: 0.02 }
  };

  /* ---------- Völker: je Welt eins ---------- */
  TD.VOELKER = {
    rost: { name: 'Rostkompanie', desc: 'Alte Kriegsmaschinen, die niemand mehr abgeschaltet hat.' }
  };

  /* ---------- Sektoren ----------
     pool = Gegner nach Tiefe (ab welchem Kampf), hp = Grundzähigkeit. ort = Schauplatz, farbe: a eigene Seite, b Nebenfarbe, f Feind, r Raum. */
  TD.SECTORS = {
    aurora: {
      name: 'Mondbasis', ort: 'mond', volk: 'rost', order: 1, hp: 0.95, boss: 'koloss', farbe: { a: '#25E6FF', b: '#7C8CFF', f: '#FF2E88', r: '#070B1E', n1: '#123A7A', n2: '#5A1B78' },
      pool: { drohne: 1, laeufer: 1, waechter: 1, gleiter: 2, brecher: 2, spalter: 3, springer: 4, mechaniker: 5 }
    },
    glut: {
      name: 'Glutwelt', ort: 'glut', order: 2, hp: 0.95, boss: 'leviathan', farbe: { a: '#8FE3FF', b: '#FFD166', f: '#FF5A1F', r: '#120807', n1: '#6B1E0E', n2: '#7A4A12' },
      pool: { drohne: 1, laeufer: 1, brecher: 1, gleiter: 1, springer: 2, stoerer: 2, traeger: 3, bomber: 3, mechaniker: 4 }
    },
    eis: {
      name: 'Eismond', ort: 'eis', order: 3, hp: 0.89, boss: 'koenigin', farbe: { a: '#8FE6FF', b: '#7C8CFF', f: '#FF5C6E', r: '#06101F', n1: '#1B4A78', n2: '#46398C' },
      pool: { drohne: 1, laeufer: 1, springer: 1, waechter: 1, gleiter: 2, phantom: 2, mechaniker: 3, brecher: 3, traeger: 4 }
    },
    smaragd: {
      name: 'Kristalldschungel', ort: 'dschungel', order: 4, hp: 1.05, boss: 'leviathan', farbe: { a: '#5CFFC2', b: '#C9A8FF', f: '#FF4FB0', r: '#0A0A1C', n1: '#0D4A4C', n2: '#4A1470' },
      pool: { drohne: 1, laeufer: 1, phantom: 1, spalter: 1, stoerer: 2, bomber: 3, traeger: 3, mechaniker: 3, springer: 2 }
    },
    station: {
      name: 'Orbitalstation', ort: 'station', order: 5, hp: 1.05, boss: 'koloss', farbe: { a: '#FFC65C', b: '#5CC8FF', f: '#FF4B3A', r: '#090D16', n1: '#24406B', n2: '#6B4314' },
      pool: { drohne: 1, laeufer: 1, waechter: 1, stoerer: 1, brecher: 1, mechaniker: 2, gleiter: 2, bomber: 3, phantom: 3 }
    },
    wrack: {
      name: 'Wrackfeld', ort: 'wrack', order: 6, hp: 0.93, boss: 'koenigin', farbe: { a: '#B79BFF', b: '#7CE0FF', f: '#FF7A2E', r: '#0B0716', n1: '#3B2378', n2: '#14506B' },
      pool: { drohne: 1, laeufer: 1, spalter: 1, bomber: 1, brecher: 1, phantom: 1, stoerer: 2, springer: 2, traeger: 2, mechaniker: 2 }
    }
  };
  TD.SECTOR_ORDER = ['aurora', 'glut', 'eis', 'smaragd', 'station', 'wrack'];

  /* ---------- Allgemeine Werte ---------- */
  TD.RULES = {
    hull: 20, start: 340, sell: 0.75, gut: 0.6, schwach: 0.5, // Bonus gegen die Zielart eines Turms, Abzug gegen seine Schwäche
    anmarsch: 3.9,                    // so viele Felder vor dem Rand starten Gegner, außerhalb des Bilds
    plaetze: 24,                      // Obergrenze für die Leistung, im Spiel praktisch nie erreicht
    band: 1.5,                        // so weit reicht ein Seil: alle acht Nachbarfelder
    kette: 0.11, kettenMax: 6,        // Zuschlag je weiterem Turm in der Kette, höchstens fünfmal
    tempo: 0.9,                       // Faktor auf das Tempo aller Gegner
    grow: 1.24,                       // Zähigkeit je Welle
    armorGrow: 0.05, armorWave: 0.3,
    topf: [150, 30],                  // Energie, die Welle n insgesamt bringt: a + b * n
    flug: 0.4, schub: 5               // Versetzen: Sekunden in der Luft; neuer Titan: Sekunden doppeltes Tempo
  };
  // Schwierigkeit: dichte = Umfang der Wellen; die Zähigkeit steht je Level in level.js
  TD.STUFEN = [
    { id: 'normal', name: 'Normal', dichte: 1 },
    { id: 'schwer', name: 'Schwer', dichte: 1.12 },
    { id: 'albtraum', name: 'Albtraum', dichte: 1.25 }
  ];

  /* ---------- Fähigkeiten ---------- */
  // stufe2/stufe3 = was der Ausbau mit Kampagnensternen ändert; teil = Teil des Kreuzers, von dem die Kraft ausgeht
  TD.ABILITIES = {
    orbital: { name: 'Orbitalschlag', desc: 'Strahl vom Kreuzer: sehr viel Schaden im Kreis.', teil: 'bug', cd: 42, aim: 'punkt', r: 1.25, dmg: 210, delay: 0.7, stufe2: ['+30\u00A0% Schaden', { dmg: 273 }], stufe3: ['Größerer Kreis', { r: 1.55 }] },
    loch: { name: 'Schwarzes Loch', desc: 'Zieht Gegner drei Sekunden lang zusammen und hält sie fest.', teil: 'ring', cd: 55, aim: 'punkt', r: 1.9, dps: 16, time: 3.2, stufe2: ['Hält eine Sekunde länger', { time: 4.2 }], stufe3: ['Größerer Sog', { r: 2.3 }] },
    zeitriss: { name: 'Zeitriss', desc: 'Alle Gegner stehen vier Sekunden lang still.', teil: 'uhr', cd: 70, aim: 'sofort', time: 4, stufe2: ['Hält eine Sekunde länger', { time: 5 }], stufe3: ['Lädt 12 Sekunden schneller', { cd: 58 }] },
    ueberflug: { name: 'Überflug', desc: 'Dein Jäger wirft Bomben entlang einer Linie.', teil: 'hangar', cd: 48, aim: 'linie', r: 0.8, dmg: 88, len: 5.5, abstand: 0.62, tempo: 9, stufe2: ['+30\u00A0% Schaden', { dmg: 114 }], stufe3: ['Längere Linie', { len: 7.4 }] },
    ionen: { name: 'Ionensturm', desc: 'Bricht alle Schilde im Kreis und lähmt die Gegner.', teil: 'mast', cd: 48, aim: 'punkt', r: 1.9, dmg: 45, delay: 0.45, stun: 2.4, stufe2: ['Lähmt länger', { stun: 3.2 }], stufe3: ['Größerer Kreis', { r: 2.35 }] },
    schub: { name: 'Gravitationsschub', desc: 'Wirft Gegner auf ihrer Bahn weit zurück.', teil: 'fluegel', cd: 40, aim: 'punkt', r: 1.9, weit: 4.2, stufe2: ['Wirft weiter', { weit: 5.4 }], stufe3: ['Größerer Kreis', { r: 2.4 }] },
    kuppel: { name: 'Schildkuppel', desc: 'Schützt den Kern neun Sekunden lang. Ein Boss prallt ab, danach zerbricht sie.', teil: 'kuppel', cd: 80, aim: 'sofort', time: 9, stufe2: ['Hält vier Sekunden länger', { time: 13 }], stufe3: ['Lädt 15 Sekunden schneller', { cd: 65 }] },
    drohnen: { name: 'Wachdrohnen', desc: 'Drei Drohnen kreisen zehn Sekunden lang und schießen.', teil: 'buchten', cd: 58, aim: 'punkt', r: 1.8, dmg: 13, time: 10, takt: 0.24, stufe2: ['+35\u00A0% Schaden', { dmg: 17.5 }], stufe3: ['Bleiben vier Sekunden länger', { time: 14 }] }
  };
  TD.ABILITY_ORDER = ['orbital', 'ueberflug', 'loch', 'zeitriss', 'ionen', 'schub', 'kuppel', 'drohnen'];
  TD.ABILITY_START = ['orbital', 'zeitriss']; // von Anfang an da
  TD.BORD = 2;                                     // so viele fliegen mit
  TD.KRAFT_PREIS = { neu: 6, 2: 4, 3: 8 };                          // Sterne für Freischalten, Stufe II und III
  const kraftWerte = {};
  const DAUER = { 3: 'drei', 4: 'vier', 5: 'fünf', 9: 'neun', 10: 'zehn', 13: 'dreizehn', 14: 'vierzehn' }; // Sekunden in der Beschreibung wachsen mit dem Ausbau
  TD.kraft = function (id, stufe) {
    const n = Math.max(1, Math.min(3, stufe || 1)), k = id + n, A = TD.ABILITIES[id];
    if (kraftWerte[k]) return kraftWerte[k];
    const q = kraftWerte[k] = Object.assign({}, A, n > 1 && A.stufe2[1], n > 2 && A.stufe3[1], { id, stufe: n });
    if (A.time) q.desc = A.desc.replace(DAUER[Math.round(A.time)] + ' Sekunden', DAUER[Math.round(q.time)] + ' Sekunden');
    return q;
  };

  /* ---------- Himmelsereignisse: in der Planpause angekündigt ---------- */
  TD.HIMMEL = {
    meteor: { name: 'Meteoritenschauer', gut: 'Einschläge treffen Gegner hart', schlecht: 'Getroffene Türme fallen kurz aus', kurz: 'Kreise zeigen, wo es einschlägt.', farbe: '#FF9A4A', time: 15, takt: 1.15, warn: 1.7, r: 0.95, dmg: 70, stun: 2.4 },
    sonne: { name: 'Sonnensturm', gut: 'Tesla, Laser und Gravi feuern 40\u00A0% schneller, Schilde brechen', schlecht: 'Superkräfte laden halb so schnell', kurz: 'Tesla, Laser und Gravi sind jetzt stärker.', farbe: '#FFD166', time: 22, tempo: 1.4, schild: 1.3, laden: 0.5 },
    finsternis: { name: 'Finsternis', gut: 'Gegner bringen 60\u00A0% mehr Energie', schlecht: 'Türme sehen 15\u00A0% weniger weit', kurz: 'Mehr Energie, aber weniger Sicht.', farbe: '#9A8CFF', time: 24, gold: 0.6, sicht: 0.85 }
  };
  TD.HIMMEL_ORDER = Object.keys(TD.HIMMEL);

  /* ---------- Eigenheit je Schauplatz (die übrigen Welten folgen mit ihren Leveln) ---------- */
  TD.ORTE = {
    mond: { name: 'Geringe Schwerkraft', desc: 'Impuls- und Explosivtürme schießen 12\u00A0% weiter.', reich: 1.12 }
  };
  /* ---------- Besondere Orte auf dem Feld: Wer einen Turm daraufstellt, hat etwas davon ---------- */
  TD.FELD_R = 0.5;
  TD.FELDER = {
    kristall: { name: 'Energiekristall', kurz: '+25\u00A0% Wirkung', desc: 'Der Turm darauf wirkt 25\u00A0% stärker.', farbe: '#5CF0FF', stark: 1.25 },
    quelle: { name: 'Gravitationsquelle', kurz: '+22\u00A0% Reichweite', desc: 'Der Turm darauf reicht 22\u00A0% weiter.', farbe: '#C79BFF', reich: 1.22 },
    ader: { name: 'Erzader', kurz: '+60\u00A0% Energie', desc: 'Was der Turm darauf zerstört, bringt 60\u00A0% mehr Energie.', farbe: '#FFC65C', gold: 0.6 }
  };

  /* ---------- Talente: Wahl bei Turmstufe 5, 10, 15 und 20 ---------- */
  const T = (name, desc, e) => ({ name, desc, e });
  TD.TALENT_AT = [5, 10, 15, 20];
  TD.TALENTS = {
    puls: [
      [T('Schnelllader', '+15\u00A0% Tempo', { rate: 0.15 }), T('Fernlauf', '+15\u00A0% Reichweite', { range: 0.15 })],
      [T('Brandpuls', 'Treffer setzen in Brand', { burn: 0.35 }), T('Schwachpunkt', '+15\u00A0% kritische Treffer', { crit: 0.15 })],
      [T('Splitterschuss', 'Treffer springen auf ein weiteres Ziel', { chain: 1 }), T('Flakmodus', '+50\u00A0% Schaden gegen Flieger', { air: 0.5 })],
      [T('Zwillingsrohr', 'Feuert immer auf ein Ziel mehr', { multi: 1 }), T('Henker', 'Zerstört Gegner unter 12\u00A0% sofort', { execute: 0.12 })]
    ],
    moerser: [
      [T('Schwere Ladung', '+15\u00A0% Schaden', { dmg: 0.15 }), T('Weite Streuung', '+15\u00A0% Umkreis', { splash: 0.15 })],
      [T('Klebeplasma', 'Getroffene brennen', { burn: 0.4 }), T('Kälteplasma', 'Getroffene werden gebremst', { frost: 0.35 })],
      [T('Panzerfresser', 'Treffer reißen Panzer auf', { shred: 0.12 }), T('Sparladung', '15\u00A0% günstiger', { cost: 0.15 })],
      [T('Doppelschlag', 'Jeder dritte Schuss kommt doppelt', { double: 0.34 }), T('Kettenreaktion', 'Was er zerstört, explodiert', { boom: 0.25 })]
    ],
    anker: [
      [T('Starkes Feld', 'Bremst 6\u00A0% stärker', { slow: 0.06 }), T('Weites Feld', '+15\u00A0% Reichweite', { range: 0.15 })],
      [T('Reißfeld', 'Gebremste nehmen 10\u00A0% mehr Schaden', { vuln: 0.1 }), T('Sparfeld', '20\u00A0% günstiger', { cost: 0.2 })],
      [T('Sichtfeld', 'Enttarnt alles im Feld', { sight: 1 }), T('Bergung', 'Besiegte im Feld bringen 25\u00A0% mehr', { bountyAura: 0.25 })],
      [T('Ereignishorizont', 'Bremst 10\u00A0% stärker und weiter', { slow: 0.1, range: 0.1 }), T('Zermalmen', 'Gebremste nehmen 20\u00A0% mehr Schaden', { vuln: 0.2 })]
    ],
    nova: [
      [T('Heißer Ring', '+15\u00A0% Schaden', { dmg: 0.15 }), T('Weiter Ring', '+12\u00A0% Reichweite', { range: 0.12 })],
      [T('Frostring', 'Treffer bremsen', { frost: 0.25 }), T('Glutring', 'Treffer setzen in Brand', { burn: 0.3 })],
      [T('Sparring', '15\u00A0% günstiger', { cost: 0.15 }), T('Bohrkranz', 'Treffer reißen Panzer auf', { shred: 0.03 })],
      [T('Kettenreaktion', 'Was er zerstört, explodiert', { boom: 0.25 }), T('Raserei', '+30\u00A0% Tempo', { rate: 0.3 })]
    ],
    tesla: [
      [T('Hochspannung', '+15\u00A0% Schaden', { dmg: 0.15 }), T('Langer Blitz', '+15\u00A0% Reichweite', { range: 0.15 })],
      [T('Überschlag', 'Zwei Sprünge mehr', { chain: 2 }), T('Entladung', '+15\u00A0% kritische Treffer', { crit: 0.15 })],
      [T('Lähmstrom', '10\u00A0% Chance zu lähmen', { stun: 0.1 }), T('Schildbrecher', 'Zieht zwei Schildpunkte mehr', { pierce: 2 })],
      [T('Dauerstrom', '+30\u00A0% Tempo', { rate: 0.3 }), T('Kältebrand', '+50\u00A0% Schaden gegen Gebremste', { kalt: 0.5 })]
    ],
    laser: [
      [T('Klares Prisma', '+15\u00A0% Schaden', { dmg: 0.15 }), T('Lange Linse', '+12\u00A0% Reichweite', { range: 0.12 })],
      [T('Schildbrecher', 'Zieht Schilde schneller ab', { pierce: 2 }), T('Schmelzstrahl', 'Ziele brennen nach', { burn: 0.3 })],
      [T('Bossjäger', '+30\u00A0% Schaden gegen Bosse', { boss: 0.3 }), T('Kältebrand', '+40\u00A0% Schaden gegen Gebremste', { kalt: 0.4 })],
      [T('Zweitstrahl', 'Ein Strahl mehr', { multi: 1 }), T('Henker', 'Zerstört Gegner unter 10\u00A0% sofort', { execute: 0.1 })]
    ],
    rakete: [
      [T('Schwerer Sprengkopf', '+15\u00A0% Schaden', { dmg: 0.15 }), T('Schnelllader', '+15\u00A0% Tempo', { rate: 0.15 })],
      [T('Brandsatz', 'Getroffene brennen', { burn: 0.35 }), T('Großer Radius', '+25\u00A0% Umkreis', { splash: 0.25 })],
      [T('Bossjäger', '+30\u00A0% Schaden gegen Bosse', { boss: 0.3 }), T('Schockwelle', '20\u00A0% Chance zu lähmen', { stun: 0.2 })],
      [T('Zwillingstorpedo', 'Feuert einen Torpedo mehr', { multi: 1 }), T('Volltreffer', '+25\u00A0% kritische Treffer', { crit: 0.25 })]
    ],
    relais: [
      [T('Starkes Signal', '+5\u00A0% Tempo für Nachbarn', { haste: 0.05 }), T('Weites Signal', '+15\u00A0% Reichweite', { range: 0.15 })],
      [T('Zielhilfe', 'Nachbarn: +6\u00A0% Schaden', { dmgBuff: 0.06 }), T('Sparschaltung', '20\u00A0% günstiger', { cost: 0.2 })],
      [T('Bergung', 'Besiegte in der Nähe bringen 25\u00A0% mehr', { bountyAura: 0.25 }), T('Taktgeber', '+7\u00A0% Tempo für Nachbarn', { haste: 0.07 })],
      [T('Kommandonetz', 'Nachbarn: +12\u00A0% Schaden', { dmgBuff: 0.12 }), T('Volle Leistung', '+12\u00A0% Tempo für Nachbarn', { haste: 0.12 })]
    ]
  };

  /* ---------- Module ----------
     werte = Stärke je Seltenheit; fuer: 'schaden' (alle mit eigenem Schaden), 'alle', sonst Liste. text: # wird durch den Wert ersetzt. */
  TD.RARITY = [
    { id: 'standard', name: 'Standard', farbe: '#8FA3B8', kristall: 2, ersatz: 12 }, { id: 'selten', name: 'Selten', farbe: '#3FA9FF', kristall: 7, ersatz: 50 },
    { id: 'episch', name: 'Episch', farbe: '#B25CFF', kristall: 24, ersatz: 180 }, { id: 'legendaer', name: 'Legendär', farbe: '#FFB02E', kristall: 90, ersatz: 600 },
    { id: 'mythisch', name: 'Mythisch', farbe: '#FF3B4E', kristall: 320 } // nur durch Verschmelzen, nie als Fund
  ];
  TD.RMAX = TD.RARITY.length - 1;
  // Module einer Klasse wirken in deren Türmen stärker (KLASSE_MAL), passen aber fast überall
  TD.KLASSEN = {
    impuls: { name: 'Impuls', farbe: '#5CC8FF', tuerme: ['puls', 'nova', 'hangar'], module: ['takter', 'zielrechner', 'doppler', 'zersetzer'] },
    energie: { name: 'Energie', farbe: '#C79BFF', tuerme: ['tesla', 'laser', 'gravi'], module: ['kettenglied', 'schocker', 'flakrechner', 'verstaerker'] },
    explosiv: { name: 'Explosiv', farbe: '#FF9A5C', tuerme: ['moerser', 'rakete', 'brenner', 'miner'], module: ['brandsatz', 'todesknall', 'jagdmodul', 'henker'] },
    feld: { name: 'Feld', farbe: '#6FF2C4', tuerme: ['anker', 'relais'], module: ['linse', 'sparkern', 'kryospule', 'feldspule', 'signalkern'] }
  };
  TD.KLASSE_ORDER = Object.keys(TD.KLASSEN);
  TD.KLASSE_MAL = 1.5;
  const klasseVon = {};
  for (const k of TD.KLASSE_ORDER) for (const id of TD.KLASSEN[k].tuerme.concat(TD.KLASSEN[k].module)) klasseVon[id] = k;
  TD.klasse = id => klasseVon[id]; // Turm oder Modul → Klasse
  TD.passtGut = (id, kind) => !!kind && klasseVon[id] === klasseVon[kind];
  const M = (name, k, werte, text, fuer) => ({ name, k, werte, text, fuer: fuer || 'schaden' });
  TD.MODULES = {
    verstaerker: M('Verstärker', 'dmg', [0.08, 0.13, 0.2, 0.3, 0.42], '+#\u00A0% Schaden'),
    takter: M('Takter', 'rate', [0.07, 0.11, 0.17, 0.25, 0.35], '+#\u00A0% Tempo'),
    linse: M('Linse', 'range', [0.05, 0.08, 0.12, 0.17, 0.23], '+#\u00A0% Reichweite', 'alle'),
    sparkern: M('Sparkern', 'cost', [0.05, 0.08, 0.12, 0.18, 0.25], '#\u00A0% günstiger', 'alle'),
    zielrechner: M('Zielrechner', 'crit', [0.06, 0.1, 0.15, 0.22, 0.3], '+#\u00A0% kritische Treffer', ['puls', 'moerser', 'nova', 'tesla', 'rakete']),
    brandsatz: M('Brandsatz', 'burn', [0.15, 0.24, 0.36, 0.55, 0.77], 'Brand: #\u00A0% Schaden dazu'),
    kryospule: M('Kryospule', 'frost', [0.12, 0.18, 0.26, 0.36, 0.48], 'Treffer bremsen um #\u00A0%', ['puls', 'moerser', 'nova', 'tesla', 'laser', 'rakete', 'anker']),
    kettenglied: M('Kettenglied', 'chain', [0, 1, 2, 3, 4], 'Springt auf # weitere', ['puls', 'moerser', 'tesla', 'laser', 'rakete']),
    schocker: M('Schocker', 'stun', [0.03, 0.05, 0.08, 0.12, 0.165], '#\u00A0% Chance zu lähmen', ['puls', 'moerser', 'tesla', 'rakete']),
    zersetzer: M('Zersetzer', 'shred', [0.02, 0.03, 0.05, 0.08, 0.11], 'Reißt je Treffer #\u00A0% Panzer auf', ['puls', 'moerser', 'nova', 'rakete']),
    henker: M('Henker', 'execute', [0, 0.05, 0.08, 0.12, 0.165], 'Zerstört Gegner unter #\u00A0% sofort'),
    todesknall: M('Todesknall', 'boom', [0, 0.1, 0.16, 0.25, 0.35], 'Zerstörte explodieren mit #\u00A0% ihres Lebens'),
    jagdmodul: M('Jagdmodul', 'boss', [0.12, 0.2, 0.3, 0.45, 0.63], '+#\u00A0% gegen Bosse'),
    flakrechner: M('Flakrechner', 'air', [0.15, 0.25, 0.4, 0.6, 0.84], '+#\u00A0% gegen Flieger', ['puls', 'tesla', 'laser', 'rakete']),
    doppler: M('Doppler', 'double', [0, 0.1, 0.16, 0.25, 0.35], '#\u00A0% Chance auf Doppelschuss', ['puls', 'moerser', 'nova', 'tesla', 'rakete']),
    feldspule: M('Feldspule', 'slow', [0.02, 0.03, 0.05, 0.08, 0.11], 'Bremst #\u00A0% stärker', ['anker']),
    signalkern: M('Signalkern', 'haste', [0.03, 0.045, 0.065, 0.1, 0.14], 'Nachbarn: +#\u00A0% Tempo', ['relais'])
  };
  TD.MODULE_ORDER = Object.keys(TD.MODULES);
  TD.moduleFits = function (id, kind) {
    const f = TD.MODULES[id].fuer;
    return f === 'alle' || (Array.isArray(f) ? f.includes(kind) : kind !== 'anker' && kind !== 'relais');
  };
  // Wert im Turm kind: in der eigenen Klasse stärker, Sprünge zählen ganz
  TD.moduleWert = function (id, r, kind) {
    const m = TD.MODULES[id], v = m.werte[r];
    return !TD.passtGut(id, kind) || !v ? v : m.k === 'chain' ? v + 1 : v * TD.KLASSE_MAL;
  };
  TD.moduleText = function (id, r, kind) {
    const m = TD.MODULES[id], v = TD.moduleWert(id, r, kind);
    return (id === 'kryospule' && kind === 'anker' ? 'Bremst danach weiter um #\u00A0%' : m.text).replace('#', m.k === 'chain' ? v : String(Math.round(v * 1000) / 10).replace('.', ','));
  };

  // Nur die Zahl, für Kacheln
  TD.moduleKurz = function (id, r, kind) {
    const m = TD.MODULES[id], v = TD.moduleWert(id, r, kind);
    return m.k === 'chain' ? '+' + v : (m.k === 'cost' ? '−' : ['dmg', 'rate', 'range', 'crit', 'boss', 'air', 'haste', 'burn', 'slow'].includes(m.k) ? '+' : '') + String(Math.round(v * 1000) / 10).replace('.', ',') + '\u00A0%';
  };

  /* ---------- Funde: zweimal je Kampf 1 aus 3 ----------
     Sie ändern, wie man spielt, statt nur Zahlen zu heben. art: 'netz' (Verbindungen), 'umbau' (verwandelt einen Turm), 'regel' (Kompromiss für alle).
     e = Effekte für alle Türme, nur = gilt nur für diesen Turm (kommt nur, wenn er steht), g = Wirkung aufs Spiel, form = sim.js: form, sofort = einmalig. */
  const B = (art, name, desc, o) => Object.assign({ art, name, desc }, o), P = '\u00A0%';
  TD.FUND_ARTEN = { netz: { name: 'Verbindung', farbe: '#5CF0FF' }, umbau: { name: 'Umbau', farbe: '#C79BFF' }, regel: { name: 'Kompromiss', farbe: '#FFC65C' } };
  TD.FUNDE = {
    leitung: B('netz', 'Lange Leitung', 'Verbindungen reichen 40' + P + ' weiter', { g: { band: 0.4 } }),
    verteiler: B('netz', 'Verteiler', 'Jeder Turm hält eine Verbindung mehr, Ketten wirken 35' + P + ' schwächer', { g: { draht: 1, kette: -0.35 } }),
    starkstrom: B('netz', 'Starkstrom', 'Ketten wirken 30' + P + ' stärker, Bauen kostet 15' + P + ' mehr', { g: { kette: 0.3 }, e: { cost: -0.15 } }),
    einzel: B('netz', 'Einzelgänger', 'Türme ohne Verbindung machen 60' + P + ' mehr Schaden', { g: { einzel: 0.6 } }),
    magma: B('umbau', 'Magmawerfer', 'Plasmamörser: Jeder Einschlag hinterlässt brennenden Boden', { form: 'magma', nur: 'moerser', e: { dmg: -0.08 } }),
    eispuls: B('umbau', 'Eispuls', 'Pulsgeschütz: Schüsse bremsen und treffen Gebremste härter', { form: 'eis', nur: 'puls', e: { frost: 0.1, kalt: 0.08 } }),
    kugelblitz: B('umbau', 'Kugelblitz', 'Teslaspule: schickt Kugelblitze die Bahn entlang', { form: 'kugel', nur: 'tesla' }),
    prisma: B('umbau', 'Prisma', 'Prismenlaser: zwei Strahlen mehr, dafür alle deutlich schwächer', { form: 'prisma', nur: 'laser', e: { multi: 2, dmg: -0.6 } }),
    saegen: B('umbau', 'Sägewerk', 'Novaring: schleudert Sägeblätter in alle Richtungen', { form: 'saege', nur: 'nova' }),
    schwarmkopf: B('umbau', 'Schwarmköpfe', 'Torpedowerfer: vier kleine statt eines großen', { form: 'schwarm', nur: 'rakete', e: { multi: 3, dmg: -0.62 } }),
    kaeltekern: B('umbau', 'Kältekern', 'Kryoturm: Feld 25' + P + ' weiter, Gebremste nehmen mehr Schaden', { nur: 'anker', e: { range: 0.25, vuln: 0.06 } }),
    glaskanone: B('regel', 'Glaskanone', '+12' + P + ' Schaden, aber sechs Hülle weniger', { e: { dmg: 0.12 }, sofort: { hull: -6 } }),
    weitblick: B('regel', 'Weitblick', '+18' + P + ' Reichweite, dafür 12' + P + ' langsamer', { e: { range: 0.18, rate: -0.12 } }),
    lauffeuer: B('regel', 'Lauffeuer', 'Treffer setzen in Brand, treffen selbst aber 15' + P + ' schwächer', { e: { burn: 0.24, dmg: -0.15 }, g: { zunder: 0.05 } }),
    sproede: B('regel', 'Sprödes Metall', 'Gebremste Gegner zerspringen und verletzen Nachbarn', { g: { splitter: 0.16 } }),
    notstrom: B('regel', 'Notstrom', 'Verlierst du Hülle, feuern alle Türme fünf Sekunden doppelt so schnell', { g: { notstrom: 1 } }),
    ladegeraet: B('regel', 'Schnelllader', 'Superkräfte laden 40' + P + ' schneller', { g: { cooldown: 0.4 } }),
    vorrat: B('regel', 'Reserven', 'Sofort Energie einer Drittelwelle und zwei Hülle', { sofort: { energie: 0.3, hull: 2 } })
  };
  TD.FUND_ORDER = Object.keys(TD.FUNDE);

  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
