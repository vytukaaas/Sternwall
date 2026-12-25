/* Sternwall – Gestalten der Völker. Je Volk: farben (für alte Gestalten, die es mitbenutzt), art { Gegner: Bauplan }, hoch { Gegner: Höhe }.
   Baupläne wie in models.js: schauen entlang +X, Boden auf Y = 0, basis → rumpf → Teile. anim(s, t) muss sich nach einem Umlauf wiederholen:
   lauf.w = Weg je Umlauf (dann ist s.p der Weg), lauf.z = Sekunden je Umlauf (dann ist t die Zeit), rund = Anfang und Ende passen schon zusammen. */
(function (root) {
  'use strict';
  const TD = root.TD, M = TD.Models, { box, plate, cyl, prism, lathe, sphere, dome, sweep, kurve, rund, wulst, reif, okta, lauf, niet, rundum, T, laengsX, EISEN, GUMMI, ME, LACK, MATT, sin, cos, abs, max, PI, H, TAU } = M.form;
  const SEITEN = [-1, 1], n01 = s => s > 0 ? 1 : 0;

  /* ==========================================================================================
     ROSTKOMPANIE  kantige alte Kriegsmaschinen: dunkler Stahl, rostrote und gelbe Platten, glühende Sehschlitze */
  const R = {}, ST = '#4A5266', DU = '#262B38', RO = '#D4562A', TI = '#8F3420', GE = '#F2A93B', AUGE = '#FFD84A', HEISS = '#FF6A2A', HELL = '#C9CED8';
  const auge = (B, x, y, z, b, h, rz) => { B.add(box(0.03, h * 2.2, b * 1.25, 0.008), DU, T(x - 0.012, y, z, 0, 0, rz || 0), MATT); B.licht(box(0.024, h, b, 0.004), T(x + 0.004, y, z, 0, 0, rz || 0), AUGE); };
  const warn = (B, x, y, z, b, n) => { for (let i = 0; i < n; i++) B.add(box(0.012, 0.045, b / n * 0.5, 0), i % 2 ? DU : GE, T(x, y, z + (i - (n - 1) / 2) * b / n), MATT); };
  // Kette mit Laufrollen, deren Glieder sich mit dem Weg drehen: kette0/kette1 sind Knochen je Rolle
  function kette(B, s, z, l, h, rollen) {
    const a = l / 2; B.on('basis').add(plate([[a - 0.05, 0], [a, h * 0.45], [a - 0.03, h], [0.03 - a, h], [-a, h * 0.45], [0.05 - a, 0]], 0.13, 0.02), GUMMI, T(0, 0.005, s * z), MATT);
    for (let i = 0; i < 9; i++) B.add(box(0.022, 0.012, 0.135, 0), EISEN, T(-a + 0.05 + (l - 0.1) * i / 8, h + 0.004, s * z), ME);
    for (let i = 0; i < rollen; i++) { const x = (i - (rollen - 1) / 2) * (l - 0.16) / (rollen - 1); B.bone('rad' + n01(s) + i, 'basis', [x, h * 0.46, s * (z + 0.062)]); B.add(cyl(h * 0.36, 0.022, 0.008, 8), ST, T(0, 0, 0, s * H, 0, 0), ME); B.add(box(h * 0.5, 0.03, 0.012, 0), GE, T(0, 0, s * 0.02), MATT); }
  }
  const raeder = (s, rollen, r) => { for (const k of [0, 1]) for (let i = 0; i < rollen; i++) s.b['rad' + k + i].rotation.z = -s.p / r; };

  // Läufer: vierbeiniger Späher mit Kanone unter der Nase
  R.laeufer = B => {
    B.bone('rumpf', 'basis', [0, 0.27, 0]); B.add(plate([[0.24, -0.02], [0.17, 0.09], [-0.12, 0.13], [-0.23, 0.05], [-0.19, -0.07], [0.14, -0.08]], 0.21, 0.035), ST, null, LACK);
    B.add(plate([[0.2, 0.05], [0.1, 0.14], [-0.13, 0.18], [-0.24, 0.09], [-0.12, 0.09]], 0.27, 0.03), RO, null, LACK); B.add(box(0.13, 0.05, 0.09, 0.015), TI, T(-0.09, 0.185, 0, 0, 0, -0.18), LACK); auge(B, 0.205, 0.045, 0, 0.13, 0.03, 0.75);
    B.add(cyl(0.03, 0.17, 0.008, 8, 0.024), DU, laengsX(0.15, -0.055, 0), ME); B.licht(cyl(0.017, 0.012, 0, 7), laengsX(0.315, -0.055, 0), HEISS); for (const s of SEITEN) { B.add(cyl(0.026, 0.1, 0.008, 7), DU, T(-0.2, 0.06, s * 0.08, 0, 0, 0.5), MATT); B.licht(cyl(0.018, 0.01, 0, 6), T(-0.249, 0.147, s * 0.08, 0, 0, 0.5), HEISS); }
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, v = i < 2 ? 1 : -1; B.bone('bein' + i, 'rumpf', [v * 0.11, 0.02, s * 0.11]); B.add(sphere(0.045, 8, 6), GE, null, LACK); B.add(sweep([[0, 0, 0], [v * 0.07, 0.11, s * 0.12]], M.form.eckig(0.05, 0.045, 0.01)), ST, null, ME); B.add(sweep([[v * 0.07, 0.12, s * 0.12], [v * 0.13, -0.27, s * 0.17]], M.form.eckig(0.055, 0.04, 0.01), { rad: t => 1.15 - 0.6 * t }), RO, null, LACK); }
    return { lauf: { w: 0.62 }, anim(s) { const w = s.p * TAU / 0.62; for (let i = 0; i < 4; i++) { const q = w + (i === 0 || i === 3 ? 0 : PI), b = s.b['bein' + i]; b.rotation.y = 0.42 * sin(q) * (i % 2 ? 1 : -1); b.position.y = 0.02 + max(0, cos(q)) * 0.07; } s.b.rumpf.position.y = 0.27 + 0.014 * sin(w * 2); s.b.rumpf.rotation.x = 0.05 * sin(w); } };
  };
  // Drohne: kleine Kreissäge auf zwei Schwebedüsen
  R.drohne = B => {
    B.bone('rumpf', 'basis', [0, 0.18, 0]); B.add(prism(6, 0.105, 0.075, 0.02), RO, T(-0.02, -0.03, 0), LACK); B.add(prism(6, 0.07, 0.04, 0.015), ST, T(-0.03, 0.045, 0), LACK); auge(B, 0.075, 0.012, 0, 0.09, 0.024); for (const s of SEITEN) { B.add(box(0.05, 0.03, 0.09, 0.008), ST, T(-0.03, 0, s * 0.12), ME); B.add(cyl(0.05, 0.06, 0.012, 9), DU, T(-0.03, -0.03, s * 0.175), LACK); B.licht(cyl(0.036, 0.01, 0, 8), T(-0.03, -0.045, s * 0.175), HEISS); B.licht(cyl(0.028, 0.006, 0, 8), T(-0.03, 0.028, s * 0.175), GE); }
    B.bone('saege', 'rumpf', [0.12, -0.02, 0]); B.add(lathe([[0.075, -0.008], [0.085, 0, 'w'], [0.03, 0.01], [0, 0.012]], 10, { flat: true }), HELL, null, ME); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; B.add(lathe([[0.02, 0], [0, 0.045]], 3, { flat: true }), HELL, T(0.078 * cos(a), 0, 0.078 * sin(a), 0, -a, -H - 0.5), ME); }
    return { lauf: { z: 1.2, rund: true }, anim(s, t) { const w = t * TAU / 1.2; s.b.rumpf.position.y = 0.18 + 0.025 * sin(w); s.b.rumpf.rotation.x = 0.16 * sin(w); s.b.rumpf.rotation.z = -0.1; s.b.saege.rotation.y = w * 6 / 8 * 2; } };
  };
  // Brecher: schwerer Rammpanzer auf Ketten
  R.brecher = B => {
    for (const s of SEITEN) kette(B, s, 0.29, 0.82, 0.2, 3);
    B.bone('rumpf', 'basis', [0, 0.2, 0]); B.add(plate([[0.36, -0.08], [0.33, 0.06], [0.14, 0.17], [-0.3, 0.17], [-0.38, 0.03], [-0.34, -0.08]], 0.42, 0.04), ST, null, ME); for (const s of SEITEN) { B.add(plate([[0.36, 0], [0.3, 0.09], [-0.36, 0.09], [-0.42, 0]], 0.17, 0.025), RO, T(0, 0.02, s * 0.29), LACK); for (let i = 0; i < 4; i++) B.add(niet(0.018), HELL, T(0.2 - i * 0.15, 0.11, s * 0.3), ME); B.add(cyl(0.045, 0.16, 0.01, 8), DU, T(-0.3, 0.14, s * 0.12), MATT); B.licht(cyl(0.032, 0.01, 0, 8), T(-0.3, 0.296, s * 0.12), HEISS); }
    B.bone('schaufel', 'rumpf', [0.42, -0.03, 0]); for (const s of SEITEN) B.add(plate([[0.1, -0.15], [0.02, -0.14], [-0.04, 0.02], [-0.01, 0.17], [0.05, 0.18], [0.03, 0.03]], 0.4, 0.02), GE, T(-0.03, 0, s * 0.18, 0, -s * 0.32, 0), LACK); for (let i = 0; i < 4; i++) for (const s of SEITEN) B.add(box(0.014, 0.06, 0.035, 0), DU, T(0.075 - (i + 0.5) * 0.029, 0.09, s * (0.05 + i * 0.09), 0, -s * 0.32, 0.25), MATT); B.add(lathe([[0.05, 0], [0, 0.17]], 4, { flat: true }), HELL, T(0.08, -0.06, 0, 0, 0, -H), ME);
    B.bone('turm', 'rumpf', [-0.02, 0.17, 0]); B.add(prism(6, 0.17, 0.12, 0.03), RO, null, LACK); B.add(prism(6, 0.1, 0.05, 0.015), TI, T(-0.02, 0.12, 0), LACK); auge(B, 0.155, 0.07, 0, 0.16, 0.032); for (const s of SEITEN) { B.add(cyl(0.032, 0.26, 0.008, 8, 0.027), DU, laengsX(0.1, 0.03, s * 0.11), ME); B.licht(cyl(0.018, 0.008, 0, 7), laengsX(0.36, 0.03, s * 0.11), HEISS); }
    return { lauf: { w: 0.5 }, anim(s) { const w = s.p * TAU / 0.5; raeder(s, 3, 0.5 / TAU * 2); s.b.rumpf.position.y = 0.2 + 0.006 * sin(w * 3); s.b.rumpf.rotation.z = 0.014 * sin(w); s.b.schaufel.rotation.z = 0.05 * sin(w + 1); s.b.turm.rotation.y = 0.22 * sin(w); } };
  };
  // Wächter: Zweibeiner hinter einem Energieschild
  R.waechter = B => {
    B.bone('rumpf', 'basis', [0, 0.4, 0]); B.add(plate([[0.13, -0.09], [0.16, 0.05], [0.06, 0.16], [-0.13, 0.15], [-0.17, -0.02], [-0.08, -0.12]], 0.25, 0.035), ST, null, LACK); B.add(plate([[0.17, 0.04], [0.07, 0.19], [-0.15, 0.18], [-0.18, 0.08], [0.02, 0.08]], 0.31, 0.03), RO, null, LACK); auge(B, 0.155, 0.02, 0, 0.14, 0.03, 0.2); B.add(cyl(0.05, 0.1, 0.01, 8), DU, T(-0.17, 0.06, 0), MATT); B.licht(cyl(0.036, 0.012, 0, 8), T(-0.17, 0.158, 0), '#7FD8FF');
    for (const s of SEITEN) { const n = n01(s); B.on('rumpf').add(box(0.13, 0.1, 0.09, 0.025), GE, T(-0.01, 0.13, s * 0.19), LACK); B.bone('bein' + n, 'basis', [0, 0.32, s * 0.1]); B.add(box(0.08, 0.17, 0.075, 0.02), ST, T(0.02, -0.07, 0, 0, 0, 0.3), ME); B.add(box(0.075, 0.17, 0.08, 0.02), RO, T(0.02, -0.2, 0, 0, 0, -0.25), LACK); B.add(box(0.2, 0.06, 0.13, 0.02), DU, T(0.04, -0.29, 0), MATT); }
    B.bone('schild', 'rumpf', [0.27, -0.03, 0]); B.add(plate([[-0.24, 0.2], [-0.26, -0.12], [-0.13, -0.27], [0.13, -0.27], [0.26, -0.12], [0.24, 0.2], [0.12, 0.27], [-0.12, 0.27]], 0.035, 0.012), DU, T(0, 0, 0, 0, H, 0), ME); B.licht(plate([[-0.19, 0.16], [-0.2, -0.1], [-0.1, -0.21], [0.1, -0.21], [0.2, -0.1], [0.19, 0.16], [0.09, 0.21], [-0.09, 0.21]], 0.02, 0.004), T(0.016, 0, 0, 0, H, 0), '#59C8FF', 0.85); for (const y of [-0.08, 0.08]) B.add(box(0.02, 0.022, 0.4, 0), HELL, T(0.03, y, 0), ME); B.add(box(0.13, 0.05, 0.05, 0.01), EISEN, T(-0.07, 0, 0), ME);
    return { lauf: { w: 0.66 }, anim(s) { const w = s.p * TAU / 0.66; for (const i of [0, 1]) { const q = w + i * PI, b = s.b['bein' + i]; b.rotation.z = 0.5 * sin(q); b.position.y = 0.32 + max(0, cos(q)) * 0.05; } s.b.rumpf.position.y = 0.4 + 0.018 * abs(sin(w)); s.b.rumpf.rotation.x = 0.05 * sin(w); s.b.schild.rotation.z = 0.04 * sin(w * 2); } };
  };
  // Phasenspringer: Geschützlafette auf federnden Beinen mit Spulenring
  R.springer = B => {
    B.bone('rumpf', 'basis', [0, 0.3, 0]); B.add(prism(8, 0.13, 0.12, 0.03), ST, T(0, -0.06, 0), LACK); B.add(prism(8, 0.09, 0.06, 0.02), RO, T(0, 0.06, 0), LACK); auge(B, 0.125, 0, 0, 0.1, 0.03); B.licht(sphere(0.05, 8, 6), T(0, 0.13, 0), '#C58BFF');
    B.bone('ring1', 'rumpf', [0, 0.02, 0]); B.licht(reif(0.2, 0.014, 20), null, '#C58BFF'); rundum(4, 0, (a, c, s) => B.add(box(0.07, 0.07, 0.05, 0.012), GE, T(0.2 * c, 0, 0.2 * s, 0, -a, 0), LACK));
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, v = i < 2 ? 1 : -1; B.bone('bein' + i, 'rumpf', [v * 0.08, -0.03, s * 0.08]); B.add(sweep([[0, 0, 0], [v * 0.13, 0.02, s * 0.12], [v * 0.05, -0.13, s * 0.06], [v * 0.16, -0.26, s * 0.14]], M.form.eckig(0.04, 0.04, 0.008)), i < 2 ? RO : TI, null, LACK); B.add(cyl(0.035, 0.02, 0.005, 7), DU, T(v * 0.16, -0.275, s * 0.14), MATT); }
    return { lauf: { w: 0.7 }, anim(s) { const w = s.p * TAU / 0.7, h = abs(sin(w)); s.b.rumpf.position.y = 0.29 + 0.09 * h; s.b.rumpf.rotation.z = 0.12 * cos(w); s.b.ring1.rotation.set(0.35 * sin(w), w, 0); for (let i = 0; i < 4; i++) { const v = i < 2 ? 1 : -1; s.b['bein' + i].rotation.z = -v * 0.35 * h; } } };
  };
  // Gleiter: Abfangjäger mit abgewinkelten Flügeln
  R.gleiter = B => {
    B.bone('rumpf', 'basis', [0, 0.18, 0]); B.add(plate([[0.36, 0], [0.08, 0.075], [-0.24, 0.08], [-0.28, -0.03], [0.05, -0.055]], 0.12, 0.028), ST, null, LACK); B.licht(plate([[0.2, 0.025], [0.05, 0.095], [-0.05, 0.09], [0.0, 0.04]], 0.07, 0.008), null, AUGE, 0.95); B.add(box(0.1, 0.03, 0.13, 0.008), GE, T(-0.13, 0.085, 0), LACK);
    for (const s of SEITEN) { const f = [[0.12, 0.04 * s], [-0.08, 0.36 * s], [-0.24, 0.4 * s], [-0.2, 0.04 * s]]; B.add(plate(s > 0 ? f : f.slice().reverse(), 0.03, 0.01), RO, T(0, 0.0, 0, H + s * 0.16, 0, 0), LACK); B.add(plate([[0.03, -0.06], [-0.14, -0.07], [-0.22, 0.12], [-0.12, 0.12]], 0.025, 0.008), TI, T(-0.1, 0.05, s * 0.38), LACK); B.add(cyl(0.05, 0.16, 0.015, 9), DU, laengsX(-0.33, 0.0, s * 0.11), ME); B.licht(cyl(0.036, 0.012, 0, 8), laengsX(-0.342, 0.0, s * 0.11), HEISS); B.add(cyl(0.014, 0.16, 0.003, 6), DU, laengsX(0.0, -0.03, s * 0.25), ME); }
    return { lauf: { z: 2.4, rund: true }, anim(s, t) { const w = t * TAU / 2.4; s.b.rumpf.position.y = 0.18 + 0.035 * sin(w); s.b.rumpf.rotation.x = 0.16 * sin(w + 1); } };
  };
  // Bomber: breites Nurflügel-Flugzeug mit vier Triebwerken und offenem Bombenschacht
  R.bomber = B => {
    B.bone('rumpf', 'basis', [0, 0.14, 0]); B.add(plate([[0.34, 0], [0.2, 0.16], [-0.1, 0.58], [-0.26, 0.58], [-0.16, 0.2], [-0.3, 0.1], [-0.3, -0.1], [-0.16, -0.2], [-0.26, -0.58], [-0.1, -0.58], [0.2, -0.16]], 0.09, 0.03), RO, T(0, 0, 0, H, 0, 0), LACK); B.add(plate([[0.3, 0], [0.12, 0.1], [-0.2, 0.12], [-0.26, 0]], 0.2, 0.035), ST, T(0, 0.03, 0), LACK); auge(B, 0.2, 0.075, 0, 0.15, 0.03, 0.6);
    for (const s of SEITEN) { for (const z of [0.22, 0.38]) { B.add(cyl(0.055, 0.2, 0.015, 9), DU, laengsX(-0.24 - z * 0.2, 0.055, s * z), ME); B.licht(cyl(0.04, 0.012, 0, 8), laengsX(-0.253 - z * 0.2, 0.055, s * z), HEISS); } B.add(plate([[0.05, 0], [-0.12, 0], [-0.18, 0.15], [-0.08, 0.15]], 0.025, 0.008), TI, T(-0.13, 0.03, s * 0.55), LACK); B.add(box(0.05, 0.012, 0.2, 0), GE, T(0.0, 0.05, s * 0.36, 0, s * -0.62, 0), MATT); B.add(cyl(0.045, 0.17, 0.02, 8), GE, laengsX(-0.05, -0.08, s * 0.08), LACK); }
    B.licht(box(0.2, 0.012, 0.09, 0), T(0.02, -0.05, 0), HEISS);
    return { lauf: { z: 4, rund: true }, anim(s, t) { const w = t * TAU / 4; s.b.rumpf.position.y = 0.14 + 0.03 * sin(w); s.b.rumpf.rotation.x = 0.08 * sin(w + 1); } };
  };
  // Mechaniker: Bergungswagen mit Kranarm und grünem Kreuz
  R.mechaniker = B => {
    for (const s of SEITEN) kette(B, s, 0.16, 0.44, 0.13, 3);
    B.bone('rumpf', 'basis', [0, 0.13, 0]); B.add(box(0.42, 0.1, 0.26, 0.025), HELL, T(0, 0.04, 0), LACK); B.add(box(0.16, 0.13, 0.22, 0.03), RO, T(0.11, 0.14, 0), LACK); auge(B, 0.19, 0.15, 0, 0.14, 0.035); B.add(box(0.2, 0.06, 0.2, 0.015), ST, T(-0.1, 0.11, 0), LACK); for (const [a, b] of [[0.13, 0.045], [0.045, 0.13]]) B.licht(box(a, 0.02, b, 0.004), T(0.11, 0.212, 0), '#6BFF9A');
    B.bone('arm', 'rumpf', [-0.12, 0.14, 0]); B.add(cyl(0.05, 0.04, 0.01, 8), DU, null, ME); B.add(sweep([[0, 0.02, 0], [-0.07, 0.2, 0], [0.09, 0.27, 0]], M.form.eckig(0.04, 0.04, 0.008)), GE, null, LACK); B.add(cyl(0.008, 0.07, 0, 5), DU, T(0.09, 0.2, 0), ME); B.licht(sphere(0.032, 8, 6), T(0.09, 0.19, 0), '#6BFF9A');
    return { lauf: { w: 0.42 }, anim(s) { const w = s.p * TAU / 0.42; raeder(s, 3, 0.42 / TAU); s.b.rumpf.position.y = 0.13 + 0.005 * sin(w * 2); s.b.arm.rotation.y = 0.7 * sin(w); } };
  };
  // Störer: Horchwagen mit kreisender Schüssel und Antennenmast
  R.stoerer = B => {
    for (const s of SEITEN) kette(B, s, 0.17, 0.46, 0.13, 3);
    B.bone('rumpf', 'basis', [0, 0.13, 0]); B.add(plate([[0.24, -0.02], [0.2, 0.09], [-0.22, 0.12], [-0.25, -0.02]], 0.27, 0.03), ST, null, LACK); B.add(plate([[0.15, 0.07], [0.09, 0.16], [-0.18, 0.17], [-0.21, 0.08]], 0.23, 0.025), RO, null, LACK); auge(B, 0.2, 0.05, 0, 0.14, 0.03, 0.35); for (const s of SEITEN) { B.add(cyl(0.008, 0.3, 0, 5), EISEN, T(-0.19, 0.13, s * 0.09, s * 0.18, 0, 0.12), ME); B.licht(sphere(0.022, 7, 5), T(-0.226, 0.43, s * 0.145), '#FF5FD0'); }
    B.bone('ring1', 'rumpf', [-0.02, 0.18, 0]); B.add(cyl(0.035, 0.08, 0.008, 8), DU, null, ME); B.add(lathe([[0, 0], [0.09, 0.012], [0.17, 0.07, 'w'], [0.18, 0.085, 'w'], [0.09, 0.034], [0, 0.022]], 12, { flat: true }), HELL, T(0.02, 0.13, 0, 0, 0, -1.05), LACK); B.licht(sphere(0.035, 8, 6), T(0.12, 0.19, 0), '#FF5FD0'); B.add(cyl(0.007, 0.12, 0, 5), DU, laengsX(0.02, 0.13, 0).multiply(T(0, 0, 0, 0, 0, 0.5)), ME);
    return { lauf: { w: 0.42 }, anim(s) { const w = s.p * TAU / 0.42; raeder(s, 3, 0.42 / TAU); s.b.rumpf.position.y = 0.13 + 0.005 * sin(w * 2); s.b.ring1.rotation.y = w; } };
  };
  // Phantom: Tarnkeil, schwebt flach über dem Boden
  R.phantom = B => {
    B.bone('rumpf', 'basis', [0, 0.17, 0]); const V = '#4B4170'; for (const s of SEITEN) { const f = [[0.34, 0], [-0.12, 0.27 * s], [-0.26, 0.2 * s], [-0.16, 0]]; B.add(plate(s > 0 ? f : f.slice().reverse(), 0.05, 0.018), V, T(0, 0.02, 0, H - s * 0.28, 0, 0), { edge: 1, gloss: 0.9 }); B.licht(box(0.3, 0.012, 0.014, 0), T(0.1, 0.0, s * 0.145, 0, s * 0.53, 0), '#D98BFF'); B.licht(box(0.02, 0.03, 0.09, 0), T(-0.2, 0.02, s * 0.1), '#D98BFF'); }
    B.add(plate([[0.2, 0.03], [0.0, 0.14], [-0.17, 0.1], [-0.18, 0.03]], 0.12, 0.03), '#2E2948', null, { edge: 1, gloss: 0.9 }); auge(B, 0.09, 0.085, 0, 0.08, 0.02, 0.9);
    return { geist: true, lauf: { z: 2.6, rund: true }, anim(s, t) { const w = t * TAU / 2.6; s.b.rumpf.position.y = 0.17 + 0.03 * sin(w); s.b.rumpf.rotation.x = 0.12 * sin(w + 1); } };
  };
  // Spalter: gekoppelte Container, die sich beim Bersten trennen
  const kisten = (B, n, g) => { const L = n === 3 ? [[0.13, 0, 0.13], [0.13, 0, -0.13], [-0.13, 0, 0]] : n === 2 ? [[0, 0, 0.12], [0, 0, -0.12]] : [[0, 0, 0]]; L.forEach((p, i) => { B.bone('k' + i, 'rumpf', p); const c = [RO, GE, TI][i]; B.add(box(g, g * 0.9, g, 0.03), c, null, LACK); for (const s of SEITEN) { B.add(box(g * 1.04, g * 0.16, g * 0.2, 0.006), ST, T(0, s * g * 0.36, g * 0.42), ME); B.add(box(g * 1.04, g * 0.16, g * 0.2, 0.006), ST, T(0, s * g * 0.36, -g * 0.42), ME); } B.licht(box(0.012, g * 0.3, g * 0.42, 0), T(g / 2 + 0.002, 0, 0), HEISS); B.licht(cyl(g * 0.24, 0.012, 0, 6), T(0, g * 0.45, 0), AUGE); B.licht(cyl(g * 0.3, 0.012, 0, 8), T(0, -g * 0.47, 0), HEISS); }); };
  const kSchritt = (n, h) => (s, t) => { const w = t * TAU / 2; s.b.rumpf.position.y = h + 0.02 * sin(w); s.b.rumpf.rotation.x = 0.05 * sin(w + 1); for (let i = 0; i < n; i++) s.b['k' + i].rotation.z = 0.07 * sin(w + i * 2); };
  [['spalter', 3, 0.24, 0.25], ['spalter2', 2, 0.2, 0.2], ['spalter3', 1, 0.17, 0.17]].forEach(([id, n, g, h]) => { R[id] = B => { B.bone('rumpf', 'basis', [0, h, 0]); kisten(B, n, g); return { lauf: { z: 2, rund: true }, anim: kSchritt(n, h) }; }; });
  // Träger: Truppentransporter, an den Seiten hängen die Drohnen
  R.traeger = B => {
    for (const s of SEITEN) kette(B, s, 0.25, 0.94, 0.17, 4);
    B.bone('rumpf', 'basis', [0, 0.17, 0]); B.add(box(0.86, 0.1, 0.42, 0.03), ST, T(0, 0.05, 0), ME); B.add(plate([[0.44, 0.08], [0.38, 0.27], [0.2, 0.31], [0.16, 0.08]], 0.36, 0.035), RO, null, LACK); auge(B, 0.415, 0.2, 0, 0.24, 0.045, 0.3); B.add(box(0.56, 0.2, 0.34, 0.03), TI, T(-0.16, 0.2, 0), LACK); B.add(box(0.5, 0.03, 0.12, 0.008), GE, T(-0.16, 0.31, 0), LACK);
    for (const s of SEITEN) for (let i = 0; i < 3; i++) { const x = 0.02 - i * 0.18; B.add(cyl(0.065, 0.04, 0.01, 8), DU, T(x, 0.2, s * 0.17, s * H, 0, 0), MATT); B.licht(cyl(0.045, 0.014, 0, 8), T(x, 0.2, s * 0.21, s * H, 0, 0), HEISS); } for (const s of SEITEN) { B.add(cyl(0.035, 0.14, 0.008, 7), DU, T(-0.42, 0.18, s * 0.13), MATT); B.licht(cyl(0.024, 0.01, 0, 7), T(-0.42, 0.316, s * 0.13), HEISS); }
    return { lauf: { w: 0.5 }, anim(s) { const w = s.p * TAU / 0.5; raeder(s, 4, 0.5 / TAU); s.b.rumpf.position.y = 0.17 + 0.005 * sin(w * 2); s.b.rumpf.rotation.z = 0.01 * sin(w); } };
  };

  M.VOLK.rost = {
    farben: [ST, RO, TI, GE, HEISS, AUGE, HELL], art: R,
    hoch: { drohne: 0.3, laeufer: 0.5, brecher: 0.6, gleiter: 0.36, bomber: 0.32, waechter: 0.66, spalter: 0.42, spalter2: 0.34, spalter3: 0.28, springer: 0.5, mechaniker: 0.5, phantom: 0.36, stoerer: 0.58, traeger: 0.52 }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
