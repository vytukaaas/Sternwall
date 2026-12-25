/* Sternwall – die Titanen: entstehen aus zwei Türmen auf Höchststufe, stehen auf einem Feld und überragen alles.
   Bauplan wie BAU in models.js: → { y: Kopfhöhe, R, muzzle, ruck, h: Höhe, anim }. */
(function (root) {
  'use strict';
  const TD = root.TD, M = TD.Models, { box, plate, cyl, prism, lathe, sphere, dome, sweep, kurve, rund, eckig, wulst, reif, okta, lauf, niet, rundum, T, laengsX, STAHL, EISEN, GOLD, ME, LACK, MATT, sin, cos, PI, H, TAU } = M.form;
  const WEISS = '#EEF3F9', DUNKEL = '#222838', X = M.TITAN = {};
  // Schweres Fundament: achteckige Plattform mit goldenem Rand, vier Klauen und leuchtenden Kanälen
  function sockel(B, hell, dunkel, licht) {
    B.add(prism(8, 0.6, 0.12, 0.03), dunkel, null, LACK); B.add(prism(8, 0.53, 0.08, 0.02), EISEN, T(0, 0.11, 0), ME); B.add(wulst(0.5, 0.022, 32), GOLD, T(0, 0.195, 0), ME);
    rundum(4, PI / 4, (a, c, s) => { B.push(T(0, 0, 0, 0, -a, 0)); B.add(plate([[0.44, 0], [0.72, 0], [0.74, 0.07], [0.62, 0.3], [0.52, 0.3], [0.44, 0.17]], 0.17, 0.03), hell, null, LACK); B.licht(box(0.02, 0.15, 0.07, 0.004), T(0.695, 0.15, 0, 0, 0, 0.42), licht); B.add(box(0.12, 0.03, 0.2, 0.008), GOLD, T(0.57, 0.305, 0), ME); B.pop(); });
    rundum(4, 0, (a, c, s) => { B.licht(box(0.13, 0.012, 0.05, 0), T(0.42 * c, 0.196, 0.42 * s, 0, -a, 0), licht); B.add(niet(0.03), STAHL, T(0.55 * c, 0.12, 0.55 * s), ME); });
  }
  const kristall = (B, r, h, tf, f) => B.add(lathe([[r * 0.7, 0], [r, h * 0.22, 'w'], [r * 0.62, h * 0.7, 'w'], [0, h]], 6, { flat: true }), f || '#A8E4FF', tf, { gloss: 1, edge: 1 });

  // Gletscher: Eismörser in einem Kranz aus Kristallen
  X.gletscher = B => {
    sockel(B, '#DDF1FB', '#2F5F83', '#8DEBFF'); rundum(8, PI / 8, (a, c, s, i) => kristall(B, 0.075 + 0.02 * (i % 2), 0.36 + 0.16 * (i % 2), T(0.42 * c, 0.17, 0.42 * s, s * 0.42, 0, -c * 0.42), i % 2 ? '#C9F0FF' : '#7CC9F0'));
    B.bone('kopf', 'basis', [0, 0.24, 0]); B.add(cyl(0.33, 0.08, 0.02, 24), STAHL, null, ME); for (const s of [-1, 1]) B.add(plate([[-0.22, 0], [0.22, 0], [0.12, 0.46], [-0.12, 0.46]], 0.1, 0.03), '#4C86AD', T(0, 0.05, s * 0.32), LACK);
    B.bone('waffe', 'kopf', [0, 0.44, 0], [0, 0, 0.85]); B.add(lathe([[0, -0.3], [0.2, -0.28], [0.3, -0.16], [0.31, 0.05], [0.26, 0.3, 'w'], [0.33, 0.34, 'w'], [0.34, 0.5, 'w'], [0.29, 0.54], [0.22, 0.54], [0.2, 0.36], [0, 0.34]], 24), '#E9F7FF', laengsX(0, 0, 0), LACK); for (const x of [-0.08, 0.1]) B.licht(wulst(0.305, 0.022, 28), T(x, 0, 0, 0, 0, H), '#8DEBFF'); B.licht(cyl(0.2, 0.014, 0, 18), laengsX(0.37, 0, 0), '#DFFBFF'); rundum(6, 0, (a, c, s) => kristall(B, 0.045, 0.2, T(0.42, 0.33 * c, 0.33 * s, 0, 0, -H).multiply(T(0, 0, 0, 0, 0, 0)), '#C9F0FF'));
    B.bone('ring1', 'basis', [0, 0.95, 0]); rundum(7, 0, (a, c, s, i) => B.licht(okta(0.045, 0.1 + 0.03 * (i % 2), 5), T(0.62 * c, 0, 0.62 * s, 0, -a, 0.3), '#BFF3FF', 0.95));
    return { y: 0.24, R: 0.6, muzzle: ['waffe', 0.62, 0, 0], ruck: 0.2, hocke: 0.09, h: 1.35, anim(s, c, t) { s.b.ring1.rotation.y = t * 0.7; s.b.ring1.position.y = 0.95 + 0.06 * sin(t * 1.5); } };
  };
  // Sturmkrone: sechs gebogene Zinken halten eine Kugel aus Blitzen
  X.sturmkrone = B => {
    sockel(B, '#7E45EE', '#2E1C66', '#D3A9FF'); B.add(lathe([[0.36, 0.18], [0.26, 0.3], [0.2, 0.5, 'w'], [0.24, 0.55, 'w'], [0.24, 0.62], [0.14, 0.66], [0, 0.66]], 24), '#3A2580', null, LACK); for (const y of [0.34, 0.43]) B.licht(wulst(y < 0.4 ? 0.245 : 0.22, 0.018, 28), T(0, y, 0), '#D3A9FF');
    B.bone('kopf', 'basis', [0, 0.6, 0]); B.add(wulst(0.25, 0.045, 30), GOLD, T(0, 0.02, 0), ME); rundum(6, 0, (a, c, s, i) => { B.push(T(0, 0, 0, 0, -a, 0)); B.add(sweep(kurve([[0.24, 0, 0], [0.42, 0.16, 0], [0.42, 0.4, 0], [0.26, 0.6, 0]], 9), eckig(0.075, 0.1, 0.02), { rad: q => 1.25 - 0.85 * q }), i % 2 ? '#7E45EE' : WEISS, null, LACK); B.licht(okta(0.045, 0.09, 6), T(0.24, 0.65, 0, 0, 0, 0.5), '#F0DCFF'); B.licht(box(0.014, 0.16, 0.035, 0), T(0.462, 0.28, 0), '#D3A9FF'); B.pop(); });
    B.bone('kugel', 'basis', [0, 0.98, 0]); B.licht(sphere(0.15, 16, 11), null, '#EFE2FF', 1); B.bone('ring1', 'basis', [0, 0.98, 0]); B.licht(reif(0.235, 0.014, 32), null, '#C79BFF'); B.bone('ring2', 'basis', [0, 0.98, 0]); B.add(reif(0.285, 0.014, 32), GOLD, null, ME);
    return { y: 0.6, R: 0.6, muzzle: ['kugel', 0, 0, 0], h: 1.2, hocke: 0, anim(s, c, t) { const k = s.b.kugel; k.scale.setScalar(1 + 0.1 * sin(t * 13) + 0.35 * c.k); s.b.ring1.rotation.set(t * 2.1, t * 1.3, 0); s.b.ring2.rotation.set(1.1, t * -1.7, t * 0.8); s.b.kopf.position.y += 0.02 * sin(t * 2); } };
  };
  // Sonnenlanze: Riesenlinse in einer Gabel, zwei Sonnensegel
  X.sonnenlanze = B => {
    sockel(B, '#F3EFF4', '#5A3A12', '#FFD27A'); B.bone('kopf', 'basis', [0, 0.22, 0]); B.add(cyl(0.34, 0.09, 0.02, 26), STAHL, null, ME); B.add(cyl(0.25, 0.07, 0.02, 24), GOLD, T(0, 0.08, 0), ME); for (const s of [-1, 1]) { B.add(plate([[-0.2, 0], [0.2, 0], [0.13, 0.42], [0.02, 0.56], [-0.13, 0.46]], 0.09, 0.025), WEISS, T(0, 0.08, s * 0.3), LACK); B.add(cyl(0.1, 0.05, 0.015, 16), GOLD, T(0, 0.5, s * 0.335, s * H, 0, 0), ME); B.licht(cyl(0.055, 0.012, 0, 14), T(0, 0.5, s * 0.39, s * H, 0, 0), '#FFE9A8'); }
    B.bone('waffe', 'kopf', [0, 0.5, 0]); B.add(lathe([[0, -0.4], [0.12, -0.38], [0.19, -0.26, 'w'], [0.2, 0.05], [0.15, 0.3, 'w'], [0.2, 0.36, 'w'], [0.26, 0.56, 'w'], [0.24, 0.6], [0.2, 0.6], [0.17, 0.5], [0, 0.48]], 24), WEISS, laengsX(0, 0, 0), LACK); B.licht(dome(0.19, 0.07, 20, 5), laengsX(0.5, 0, 0), '#FFE08A', 1); for (const x of [-0.2, -0.05, 0.1]) B.add(wulst(0.205, 0.022, 26), GOLD, T(x, 0, 0, 0, 0, H), ME); B.licht(box(0.34, 0.03, 0.05, 0.008), T(0, 0.2, 0), '#FF4F7C'); B.licht(sphere(0.085, 12, 8), T(-0.4, 0, 0), '#FFD27A');
    rundum(3, H, (a, c, s) => B.add(sweep([[0.28, 0.21 * c, 0.21 * s], [0.52, 0.31 * c, 0.31 * s], [0.74, 0.24 * c, 0.24 * s]], eckig(0.05, 0.05, 0.01), { rad: q => 1.2 - 0.6 * q }), GOLD, null, ME));
    for (const s of [-1, 1]) { B.bone('segel' + (s > 0 ? 1 : 0), 'kopf', [-0.1, 0.62, s * 0.36]); B.add(plate([[-0.22, 0], [0.2, 0], [0.12, 0.34], [-0.26, 0.34]], 0.03, 0.008), '#2A3E86', T(0, 0, 0, s * 0.95, 0, 0), { gloss: 1, edge: 1 }); for (const y of [0.09, 0.17, 0.25]) B.licht(box(0.36, 0.008, 0.036, 0), T(-0.02, y * cos(0.95), s * y * sin(0.95), s * 0.95, 0, 0), '#6FA8FF', 0.8); B.add(box(0.44, 0.03, 0.045, 0.008), GOLD, T(-0.02, 0, 0), ME); }
    return { y: 0.22, R: 0.6, muzzle: ['waffe', 0.7, 0, 0], ruck: 0.12, hocke: 0.03, h: 1.3, anim(s, c, t) { for (const i of [0, 1]) s.b['segel' + i].rotation.x = (i ? 1 : -1) * (0.08 * sin(t * 1.3) - 0.35 * c.k); } };
  };
  // Weltenbrand: zehn Raketenrohre rund um einen glühenden Reaktor
  X.weltenbrand = B => {
    sockel(B, '#E2542E', '#4A1C12', '#FFB04A'); B.bone('kopf', 'basis', [0, 0.22, 0]); B.add(cyl(0.44, 0.12, 0.03, 28), '#3A2A2C', null, LACK); B.add(cyl(0.3, 0.42, 0.04, 20, 0.22), '#5B2B14', T(0, 0.1, 0), LACK); for (const y of [0.2, 0.3, 0.4]) B.licht(wulst(0.292 - (y - 0.1) * 0.18, 0.018, 26), T(0, y, 0), '#FF8A2E'); B.licht(dome(0.17, 0.12, 16, 6), T(0, 0.52, 0), '#FFE08A', 1); B.add(wulst(0.2, 0.035, 26), GOLD, T(0, 0.52, 0), ME);
    rundum(10, 0, (a, c, s, i) => { B.push(T(0.4 * c, 0.1, 0.4 * s, 0, -a, 0).multiply(T(0, 0, 0, 0, 0, -0.3))); B.add(cyl(0.085, 0.44, 0.012, 10, null, true), i % 2 ? '#E2542E' : '#77923B', null, LACK); B.add(wulst(0.085, 0.014, 14), GOLD, T(0, 0.43, 0), ME); B.add(cyl(0.055, 0.06, 0.02, 9), WEISS, T(0, 0.41, 0), LACK); B.licht(lathe([[0.05, 0], [0.03, 0.05], [0, 0.08]], 9), T(0, 0.465, 0), '#FF7A2E', 0.9); B.licht(box(0.012, 0.2, 0.05, 0), T(0.085, 0.2, 0), '#FFD34D'); B.pop(); });
    B.bone('ring1', 'basis', [0, 0.95, 0]); B.licht(reif(0.27, 0.016, 32), null, '#FF9A3C');
    return { y: 0.22, R: 0.6, muzzle: ['kopf', 0, 0.75, 0], hocke: 0.12, h: 1.2, anim(s, c, t) { s.b.ring1.position.y = 0.92 + 0.05 * sin(t * 2); s.b.ring1.scale.setScalar(1 + 0.25 * c.k + 0.05 * sin(t * 6)); s.b.ring1.rotation.set(0.2 * sin(t), t, 0.2 * cos(t)); } };
  };
  // Supernova: eine gefangene Sonne zwischen drei Klauen, darum ein Düsenkranz
  X.supernova = B => {
    sockel(B, '#FFB21F', '#5A2408', '#FFE08A'); B.add(cyl(0.36, 0.16, 0.03, 26, 0.28), '#6B2A10', T(0, 0.18, 0), LACK); for (const y of [0.22, 0.29]) B.licht(wulst(0.36 - (y - 0.18) * 0.5, 0.017, 30), T(0, y, 0), '#FF8A2E');
    B.bone('kopf', 'basis', [0, 0.4, 0]); B.add(wulst(0.3, 0.05, 32), GOLD, null, ME); rundum(9, 0, (a, c, s, i) => { B.push(T(0.33 * c, 0, 0.33 * s, 0, -a, 0)); B.add(lathe([[0.075, 0], [0.05, 0.08, 'w'], [0.06, 0.13], [0.085, 0.24], [0.065, 0.24], [0, 0.17]], 12), i % 3 ? '#E9402A' : WEISS, T(0, 0, 0, 0, 0, -H * 0.86), LACK); B.licht(cyl(0.05, 0.012, 0, 10), T(0.215, 0.045, 0, 0, 0, -H * 0.86), '#FFD34D'); B.pop(); });
    rundum(3, H, (a, c, s) => { B.push(T(0, 0.12, 0, 0, -a, 0)); B.add(sweep(kurve([[0.3, 0, 0], [0.5, 0.3, 0], [0.46, 0.68, 0], [0.24, 0.92, 0]], 10), eckig(0.1, 0.12, 0.025), { rad: q => 1.3 - 0.85 * q }), '#FFB21F', null, LACK); B.licht(box(0.014, 0.26, 0.04, 0), T(0.545, 0.42, 0), '#FFF1C0'); B.add(okta(0.05, 0.1, 6), WEISS, T(0.21, 0.94, 0, 0, 0, 0.8), LACK); B.pop(); });
    B.bone('kugel', 'basis', [0, 0.98, 0]); B.licht(sphere(0.2, 20, 14), null, '#FFE9A0', 1); rundum(8, 0, (a, c, s, i) => B.licht(okta(0.035, 0.11, 5), T(0.215 * c, 0.05 * (i % 2 ? 1 : -1), 0.215 * s, 0, -a, -H), i % 2 ? '#FF7A1F' : '#FFC23C', 0.95)); B.bone('ring1', 'basis', [0, 0.98, 0]); B.licht(reif(0.31, 0.014, 36), null, '#FF9A3C'); B.bone('ring2', 'basis', [0, 0.98, 0]); B.add(reif(0.36, 0.016, 36), GOLD, null, ME);
    return { y: 0.4, R: 0.6, muzzle: ['kugel', 0, 0, 0], h: 1.3, hocke: 0.08, anim(s, c, t) { s.b.kugel.scale.setScalar(1 + 0.05 * sin(t * 7) + 0.5 * c.k); s.b.kugel.rotation.set(0.3 * sin(t * 0.7), t * 1.6, 0); s.b.ring1.rotation.set(0.5 + 0.2 * sin(t), t * 1.4, 0); s.b.ring2.rotation.set(-0.6, t * -0.9, t * 0.5); } };
  };
  // Weltenschlund: ein Schwarzes Loch in kardanischen Ringen, umkreist von schweren Minen
  X.weltenschlund = B => {
    sockel(B, '#4A3AA8', '#14122E', '#C27BFF'); B.add(lathe([[0.4, 0.18], [0.3, 0.28], [0.17, 0.36, 'w'], [0.14, 0.46], [0.2, 0.52], [0, 0.52]], 28), '#1E1B44', null, LACK); for (const y of [0.24, 0.4]) B.licht(wulst(y < 0.3 ? 0.35 : 0.165, 0.016, 28), T(0, y, 0), '#C27BFF');
    B.bone('kopf', 'basis', [0, 0.5, 0]); for (const s of [-1, 1]) { B.add(sweep(kurve([[0, 0, s * 0.1], [0, 0.12, s * 0.4], [0, 0.42, s * 0.5]], 9), eckig(0.13, 0.08, 0.02), { rad: q => 1.2 - 0.4 * q }), '#4A3AA8', null, LACK); B.add(cyl(0.07, 0.07, 0.015, 16), GOLD, T(0, 0.45, s * 0.46, s * H, 0, 0), ME); B.licht(cyl(0.036, 0.01, 0, 12), T(0, 0.45, s * 0.532, s * H, 0, 0), '#E6C8FF'); }
    B.bone('ring1', 'basis', [0, 0.95, 0]); B.add(reif(0.42, 0.04, 44), '#D9B4FF', null, LACK); rundum(6, 0, (a, c, s) => B.licht(box(0.03, 0.05, 0.07, 0.006), T(0.42 * c, 0, 0.42 * s, 0, -a, 0), '#C27BFF')); B.bone('ring2', 'basis', [0, 0.95, 0]); B.add(reif(0.33, 0.026, 40), GOLD, null, ME);
    B.bone('kugel', 'basis', [0, 0.95, 0]); B.add(sphere(0.17, 20, 14), '#05030D', null, { gloss: 1, edge: 1 }); B.licht(reif(0.215, 0.026, 36), null, '#E6C8FF', 1); B.licht(reif(0.265, 0.012, 36), null, '#A46BFF', 0.9);
    B.bone('minen', 'basis', [0, 0.72, 0]); rundum(3, 0.4, (a, c, s) => { B.push(T(0.62 * c, 0, 0.62 * s, 0, -a, 0)); B.add(sphere(0.075, 12, 9), '#3B4152', null, LACK); rundum(4, 0, (b, d, e) => B.add(cyl(0.012, 0.05, 0, 6), GOLD, T(0.07 * d, 0, 0.07 * e, 0, -b, -H), ME)); B.licht(sphere(0.026, 8, 6), T(0, 0.07, 0), '#FF5A3C', 1); B.pop(); });
    return { y: 0.5, R: 0.6, muzzle: ['kugel', 0, 0, 0], h: 1.35, hocke: 0.04, anim(s, c, t) { s.b.ring1.rotation.set(H + 0.5 * sin(t * 0.6), 0, t * 0.8); s.b.ring2.rotation.set(t * 1.1, t * 0.4, 0); s.b.kugel.rotation.set(0.45, t * 2.2, 0.2); s.b.kugel.scale.setScalar(1 + 0.04 * sin(t * 5) - 0.45 * c.k); s.b.minen.rotation.y = -t * 0.6; s.b.minen.position.y = 0.72 + 0.05 * sin(t * 1.7); } };
  };
  // Mahlstrom: zwei gegenläufige Sägekränze um eine Turbine, obenauf vier Schalltrichter
  X.mahlstrom = B => {
    const S = M.saegeblatt; sockel(B, '#D62F6B', '#451029', '#FF9CBC'); B.add(cyl(0.34, 0.2, 0.03, 26, 0.24), '#5C1838', T(0, 0.18, 0), LACK); B.licht(wulst(0.3, 0.018, 30), T(0, 0.28, 0), '#FF9CBC');
    B.bone('kopf', 'basis', [0, 0.36, 0]); B.add(cyl(0.13, 0.62, 0.02, 18), EISEN, null, ME); for (const y of [0.1, 0.3]) B.licht(wulst(0.135, 0.014, 22), T(0, y, 0), '#DCFF62');
    B.bone('ring1', 'basis', [0, 0.46, 0]); S(B, 0.52, 18, null, '#D62F6B', '#FF9CBC'); B.bone('ring2', 'basis', [0, 0.68, 0]); S(B, 0.4, 14, null, GOLD, '#DCFF62');
    B.bone('krone', 'basis', [0, 0.92, 0]); rundum(4, PI / 4, a => { B.push(T(0, 0, 0, 0, -a, 0)); B.add(lathe([[0.05, 0], [0.08, 0.06], [0.16, 0.22, 'w'], [0.165, 0.24], [0.145, 0.235], [0.05, 0.08], [0, 0.08]], 22), '#8FCB1B', laengsX(0.06, 0, 0), LACK); B.add(wulst(0.158, 0.014, 24), GOLD, T(0.3, 0, 0, 0, 0, H), ME); B.licht(reif(0.09, 0.012, 20), T(0.19, 0, 0, 0, 0, H), '#DCFF62'); B.pop(); }); B.add(sphere(0.13, 16, 10), '#26380F', null, LACK); B.licht(sphere(0.07, 14, 9), T(0, 0.13, 0), '#F0FFC0', 1);
    return { y: 0.36, R: 0.6, muzzle: ['krone', 0, 0.1, 0], h: 1.25, hocke: 0.03, anim(s, c, t) { s.b.ring1.rotation.y = -t * 7; s.b.ring2.rotation.y = t * 9; s.b.krone.rotation.y = t * 0.8; s.b.krone.position.y = 0.94 + 0.03 * sin(t * 2.2); s.b.krone.scale.setScalar(1 + 0.25 * c.k); } };
  };
  // Mutterschiff: ein kleiner Träger schwebt über seinem Dock, Landedeck obenauf, Drohnen in den Schächten
  X.mutterschiff = B => {
    sockel(B, WEISS, '#1F4A3A', '#8FFFB4'); B.add(cyl(0.2, 0.2, 0.03, 20, 0.12), '#23443A', T(0, 0.18, 0), LACK); B.licht(cyl(0.11, 0.02, 0, 18), T(0, 0.385, 0), '#8FFFB4', 1);
    B.bone('kopf', 'basis', [0, 0.72, 0]); const rumpf = [[-0.62, -0.17], [-0.5, -0.27], [0.28, -0.24], [0.72, -0.07], [0.72, 0.07], [0.28, 0.24], [-0.5, 0.27], [-0.62, 0.17]];
    B.add(plate(rumpf, 0.15, 0.045), WEISS, T(0, 0, 0, -H, 0, 0), LACK); B.add(plate(rumpf.map(([x, y]) => [x * 0.86, y * 0.8]), 0.09, 0.03), '#23443A', T(0, -0.1, 0, -H, 0, 0), LACK); B.add(plate(rumpf.map(([x, y]) => [x * 0.9, y * 0.76]), 0.025, 0.008), '#2A3B4A', T(0.02, 0.085, 0, -H, 0, 0), MATT);
    for (const s of [-1, 1]) { B.licht(box(0.7, 0.008, 0.014, 0), T(0.02, 0.101, s * 0.13), '#8FFFB4'); B.licht(box(0.62, 0.025, 0.01, 0), T(-0.08, 0.005, s * 0.262), '#6BFFB0', 0.9); for (let i = 0; i < 3; i++) { B.add(box(0.1, 0.07, 0.05, 0.012), DUNKEL, T(-0.36 + i * 0.22, -0.03, s * 0.255), MATT); B.licht(box(0.07, 0.012, 0.012, 0), T(-0.36 + i * 0.22, -0.055, s * 0.283), '#FFD66B', 0.9); } B.add(lathe([[0, -0.1], [0.075, -0.09], [0.085, 0.04, 'w'], [0.062, 0.12], [0.045, 0.12], [0, 0.07]], 16), GOLD, T(-0.6, -0.02, s * 0.13, 0, 0, H), ME); B.licht(cyl(0.046, 0.01, 0, 12), T(-0.71, -0.02, s * 0.13, 0, 0, H), '#8FFFD8', 1); }
    for (let i = 0; i < 5; i++) B.licht(box(0.06, 0.006, 0.012, 0), T(-0.3 + i * 0.17, 0.101, 0), '#FFFFFF', 0.8);
    B.add(box(0.2, 0.14, 0.1, 0.025), WEISS, T(-0.26, 0.16, 0.2), LACK); B.add(box(0.13, 0.07, 0.085, 0.018), '#2FBF6E', T(-0.25, 0.265, 0.2), LACK); B.licht(box(0.012, 0.03, 0.075, 0.003), T(-0.157, 0.18, 0.2), '#BFF3FF'); B.bone('schirm', 'kopf', [-0.27, 0.32, 0.2]); B.add(cyl(0.012, 0.1, 0, 7), STAHL, null, ME); B.add(lathe([[0, 0], [0.07, 0.02], [0.11, 0.06], [0.1, 0.065], [0, 0.02]], 16), WEISS, T(0, 0.1, 0, 0, 0, -0.9), LACK); B.licht(sphere(0.02, 8, 6), T(0.05, 0.14, 0), '#6BFFB0', 1);
    B.bone('ring1', 'basis', [0, 0.52, 0]); B.licht(reif(0.33, 0.014, 34), null, '#8FFFB4');
    return { y: 0.72, R: 0.6, muzzle: ['kopf', 0.5, 0.1, 0], h: 1.15, hocke: 0, anim(s, c, t) { s.b.kopf.position.y = 0.76 + 0.05 * sin(t * 1.4); s.b.kopf.rotation.z = 0.03 * sin(t * 0.9); s.b.schirm.rotation.y = t * 1.2; const u = (t * 0.55) % 1; s.b.ring1.position.y = 0.42 + 0.22 * u; s.b.ring1.scale.setScalar(1 - 0.35 * u); } };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
