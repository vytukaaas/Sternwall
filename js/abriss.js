/* Sternwall – Abriss: Nach dem letzten Boss geht der Schauplatz unter, jeder auf seine Weise.
   welten.js teilt Boden, Bahn und Ausstattung beim Laden in Schollen; hier steht, wie sie fliegen und was dabei aufleuchtet.
   Je Schauplatz: c Schollengröße · unruhe 0 = gerade Segmente · innen/stein Farben der Bruchflächen · tief Dicke
   flug [Auftrieb, Auseinander, Schwere, Drall] · verzug Sekunden, bis der Bruch den Rand erreicht · sog 1 = ein Schwarzes Loch holt alles
   bild(t, dt, fx, P, S): läuft je Bild ab dem Bruch; P = Schollen auf dem Feld als { x, z, w Verzug, an } */
(function (root) {
  'use strict';
  const O = root.TD.Welten.orte, { RX, RZ } = root.TD.Welten.hilfe, R = Math.random, TAU = Math.PI * 2, zuf = (a, b) => a + R() * (b - a), eins = P => P[Math.floor(R() * P.length)];
  // Schollen, die seit dem letzten Bild losgebrochen sind
  const frisch = (P, t, f) => { for (const p of P) if (!p.an && t >= p.w) { p.an = true; f(p); } };
  const kernlicht = (fx, t, f, g) => { const a = Math.min(1, t * 1.4) * Math.max(0, 1 - Math.max(0, t - 2.6) / 0.9); fx.bild.setz('schein', 0, -2.6, 0, g, g, 0, f[0], f[1], f[2], a, 1, 0); fx.bild.setz('platzer', 0, -2.6, 0, g * 0.62, g * 0.62, t * 0.15, f[0], f[1], f[2], a * 0.35, 1, 0); };
  const schaft = (fx, p, f, h, a) => fx.strahlen.setz(p.x, -1.2, p.z, p.x * 1.18, h, p.z * 1.12, 0.1, 0.42, f[0], f[1], f[2], a, 3, 0.5);

  // Der Mond bricht auf, die Platten treiben schwerelos davon
  O.mond.abriss = {
    c: 1.75, unruhe: 0.38, innen: '#FFD9A0', stein: '#5B5A66', tief: 0.9, flug: [0.85, 0.8, 0, 0.75], verzug: 0.9, sog: 0,
    bild(t, dt, fx, P) {
      const f = [1, 0.84, 0.58]; kernlicht(fx, t, f, 9 + 3 * t); for (let i = 0; i < 9; i++) { const p = P[(i * 7) % P.length]; if (t > p.w) schaft(fx, p, f, 4.5, 0.5 * Math.max(0, 1 - (t - p.w) / 2.4)); }
      frisch(P, t, p => { if (R() < 0.5) fx.explosion(p.x, 0.15, p.z, zuf(0.5, 0.95), '#FFD9A0', 0.4); for (let i = 0; i < 3; i++) { const q = fx.qualm(p.x + zuf(-0.7, 0.7), 0.1, p.z + zuf(-0.7, 0.7), zuf(1.2, 2.2), 0.4, 1.7, '#B9B4BE', 0.42); q.vy = zuf(0.3, 1); q.vx = p.x * 0.2; q.vz = p.z * 0.2; } });
      if (dt > 0 && t < 2.6) for (let i = 0; i < 2; i++) { const p = eins(P), q = fx.neu('funke', p.x + zuf(-0.8, 0.8), 0.1, p.z + zuf(-0.8, 0.8), zuf(1, 2), 0.09, 0.03, '#FFF2DC', 0.9, 1); q.vy = zuf(0.5, 1.6); }
    }
  };

  // Der Vulkan explodiert, Lava schießt aus allen Rissen
  O.glut.abriss = {
    c: 1.6, unruhe: 0.42, innen: '#FF7A22', stein: '#33262C', tief: 0.8, flug: [2.7, 0.85, 2.5, 1.15], verzug: 0.8, sog: 0,
    bild(t, dt, fx, P, S) {
      kernlicht(fx, t, [1, 0.42, 0.1], 11 + 2 * t); const [x, y, z] = S.krater;
      if (!this.los) { this.los = true; fx.explosion(x, y, z, 2.6, '#FF8A2E', 1); fx.druck(x, y, z, 1.4, 0.05, 1); fx.wackeln(0.9); for (let i = 0; i < 26; i++) fx.brocken(x + zuf(-0.6, 0.6), y, z, zuf(0.25, 0.55), [1, 0.5, 0.16], zuf(1.4, 2.4), zuf(1.5, 5), zuf(5, 10)); }
      if (dt > 0 && t < 2.9) {
        for (let i = 0; i < 5; i++) { const q = fx.neu(i % 2 ? 'flamme' : 'strich', x + zuf(-0.35, 0.35), y, z + zuf(-0.2, 0.2), zuf(0.7, 1.3), i % 2 ? 0.95 : 0.2, 0.2, i % 3 ? '#FF8A2E' : '#FFE09A', 1, 1); q.vy = zuf(5, 9); q.vx = zuf(-1.8, 1.8); q.vz = zuf(-0.5, 2); q.schwer = 7; if (i % 2 === 0) q.zug = 0.16; }
        if (R() < 0.5) { const q = fx.qualm(x + zuf(-0.6, 0.6), y + 1, z, zuf(1.2, 2), 0.8, 3, '#3A2A30', 0.6); q.vy = zuf(1.6, 3); }
      }
      if (dt > 0 && t < 2.7) for (let i = 0; i < 8; i++) { const p = P[(i * 7 + 3) % P.length], u = t - p.w; if (u < 0) continue; const q = fx.neu(R() < 0.6 ? 'flamme' : 'strich', p.x + 0.8 + zuf(-0.15, 0.15), -0.1, p.z + 0.4 + zuf(-0.15, 0.15), zuf(0.6, 1.1), 0.55, 0.12, R() < 0.6 ? '#FF7A22' : '#FFE09A', 1, 1); q.vy = zuf(4, 7.5); q.vx = zuf(-0.7, 0.7); q.vz = zuf(-0.6, 0.6); q.schwer = 7; }
      frisch(P, t, p => { if (R() < 0.45) fx.explosion(p.x, 0.1, p.z, zuf(0.5, 1), '#FF7A2E', 0.45); const n = 8; for (let i = 0; i < n; i++) { const q = fx.neu('flamme', p.x + zuf(-0.4, 0.4), 0, p.z + zuf(-0.4, 0.4), zuf(0.6, 1.2), 0.6, 0.15, i % 3 ? '#FF7A22' : '#FFD98A', 1, 1); q.vy = zuf(3, 6.5); q.vx = zuf(-0.6, 0.6); q.schwer = 6; q.warte = i * 0.05; } for (let i = 0; i < 2; i++) fx.brocken(p.x, 0.1, p.z, zuf(0.15, 0.3), [1, 0.46, 0.14], zuf(0.8, 1.6), zuf(0.5, 2), zuf(3, 6)); });
    }
  };

  // Das Eis zerspringt in große Schollen, Fontänen schießen hoch
  O.eis.abriss = {
    c: 2.35, unruhe: 0.36, innen: '#8FE6FF', stein: '#2F6FA6', tief: 0.7, flug: [0.55, 0.85, 0.42, 0.42], verzug: 0.7, sog: 0,
    bild(t, dt, fx, P) {
      kernlicht(fx, t, [0.3, 0.72, 1], 11);
      if (dt > 0 && t < 2.8) for (let i = 0; i < 7; i++) { const p = P[(i * 5 + 2) % P.length], u = t - p.w; if (u < 0) continue; const X = p.x + 0.9, Z = p.z + 0.5; for (let k = 0; k < 2; k++) { const q = fx.neu('strich', X + zuf(-0.12, 0.12), 0, Z + zuf(-0.12, 0.12), zuf(0.7, 1.2), 0.2, 0.07, k ? '#FFFFFF' : '#9FE4FF', 0.95, 1); q.vy = zuf(5, 8); q.vx = zuf(-0.7, 0.7); q.vz = zuf(-0.7, 0.7); q.schwer = 7; q.zug = 0.15; } if (R() < 0.22) { const q = fx.qualm(X, zuf(0.4, 2), Z, zuf(0.9, 1.5), 0.5, 1.8, '#E4F7FF', 0.45); q.vy = 1.2; } }
      frisch(P, t, p => { fx.ringWelle(p.x, 0.06, p.z, 0.2, 1.6, 0.5, '#BFEFFF', 0.9); fx.funken(p.x, 0.2, p.z, 12, 5, '#DFF7FF', 0.12); for (let i = 0; i < 5; i++) { const q = fx.neu('splitter', p.x + zuf(-1, 1), 0.1, p.z + zuf(-1, 1), zuf(1, 1.8), zuf(0.2, 0.4), 0.1, i % 2 ? '#E8FAFF' : '#8FDFFF', 0.95, 0.3); q.vy = zuf(2, 4.5); q.vx = zuf(-1.2, 1.2); q.vz = zuf(-1.2, 1.2); q.schwer = 3; q.vd = zuf(-9, 9); } });
    }
  };

  // Die Kristalle zerplatzen als Kettenreaktion in allen Farben
  const BUNT = ['#5FFFD0', '#FF7AE0', '#8F8CFF', '#FFD166', '#5FC8FF'];
  O.dschungel.abriss = {
    c: 1.4, unruhe: 0.42, innen: '#7DFFD8', stein: '#3A2A6A', tief: 0.6, flug: [2.1, 1.35, 1.1, 1.9], verzug: 1.5, sog: 0,
    bild(t, dt, fx, P) {
      kernlicht(fx, t, [0.45, 1, 0.8], 10);
      frisch(P, t, p => { const f = p.f || BUNT[0]; fx.blitzen(p.x, 0.4, p.z, 0.45, 3.2, f, 1); fx.funken(p.x, 0.3, p.z, 10, 5, f, 0.15); fx.ringWelle(p.x, 0.07, p.z, 0.2, 2.2, 0.6, f, 1); for (let i = 0; i < 9; i++) { const a = R() * TAU, q = fx.neu(i % 3 ? 'splitter' : 'glanz', p.x, 0.25, p.z, zuf(0.8, 1.6), i % 3 ? zuf(0.18, 0.36) : 0.5, 0.06, i % 2 ? f : '#FFFFFF', 1, i % 3 ? 0.5 : 1); q.vx = Math.cos(a) * zuf(0.8, 3); q.vz = Math.sin(a) * zuf(0.8, 3); q.vy = zuf(2, 5.5); q.schwer = 3.5; q.vd = zuf(-10, 10); } });
      for (const p of P) { const u = t - p.w; if (u > -0.25 && u < 0) { if (!p.f) p.f = eins(BUNT); const n = parseInt(p.f.slice(1), 16), g = 0.6 + 6 * (0.25 + u); fx.bild.setz('schein', p.x, 0.25, p.z, g, g, 0, (n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, 1, 1, 0); } }
    }
  };

  // Die Station reißt in Segmente, Luft und Trümmer entweichen
  O.station.abriss = {
    c: 2.2, unruhe: 0, innen: '#FFB45A', stein: '#3B4660', tief: 0.42, flug: [0.12, 0.95, 0, 0.3], verzug: 0.8, sog: 0, fest: (x, y, z) => { const a = Math.abs(x) - RX - 0.95, b = Math.abs(z) - RZ - 0.95; return Math.max(a, b, (a + b) * 0.7071 + 0.42) < 0.02; },
    bild(t, dt, fx, P) {
      if (t < 1.6) fx.bild.setz('schein', 0, -1.4, 0, 9, 9, 0, 1, 0.6, 0.25, (1 - t / 1.6) * 0.9, 1, 0);
      if (dt > 0 && t < 2.8) for (let i = 0; i < 6; i++) { const p = P[(i * 5 + 1) % P.length], u = t - p.w; if (u < 0 || u > 1.9) continue; const s = i % 2 ? 1 : -1; for (let k = 0; k < 2; k++) { const q = fx.neu(k ? 'rauch' : 'strich', p.x + s * 1.1, 0.05, p.z + zuf(-0.5, 0.5), zuf(0.4, 0.9), k ? 0.25 : 0.12, k ? 1.1 : 0.05, '#EAF4FF', k ? 0.35 : 0.8, k ? 0.5 : 1); q.vx = s * zuf(2, 5); q.vy = zuf(0.4, 2.2); q.brems = 1.5; if (!k) q.zug = 0.2; } }
      if (dt > 0 && t < 2.4 && R() < 0.3) { const p = eins(P); fx.funken(p.x + 1.1, 0.1, p.z + zuf(-1, 1), 8, 4, R() < 0.5 ? '#8FD8FF' : '#FFD38A', 0.12); fx.blitzen(p.x + 1.1, 0.2, p.z, 0.15, 1.6, '#9FDCFF', 0.9); }
      frisch(P, t, p => { fx.explosion(p.x + zuf(-0.6, 0.6), 0.15, p.z + 1, zuf(0.6, 1.1), R() < 0.6 ? '#FFA94D' : '#8FD8FF', 0.6); for (let i = 0; i < 4; i++) { const q = fx.neu('splitter', p.x + zuf(-1, 1), 0.1, p.z + zuf(-1, 1), zuf(1.6, 2.6), zuf(0.12, 0.3), 0.1, i % 2 ? '#C9D3E4' : '#7C8AA6', 1, 0); q.vx = p.x * 0.4 + zuf(-0.8, 0.8); q.vz = p.z * 0.4 + zuf(-0.8, 0.8); q.vy = zuf(0.4, 2); q.vd = zuf(-4, 4); } });
    }
  };

  // Reaktoren zünden der Reihe nach, dann verschlingt ein Schwarzes Loch alles
  O.wrack.abriss = {
    c: 1.7, unruhe: 0.42, innen: '#C08CFF', stein: '#372C46', tief: 0.8, flug: [0.5, 0.25, 0, 0.9], verzug: 0.7, sog: 1, fest: (x, y) => y > -1.7,
    bild(t, dt, fx, P) {
      for (let i = 0; i < 5; i++) if (t > i * 0.2 && !(this.z > i)) { this.z = i + 1; const p = P[(i * 11 + 3) % P.length]; fx.explosion(p.x, 0.3, p.z, 1.5, i % 2 ? '#8FD8FF' : '#C08CFF', 1); fx.druck(p.x, 0.3, p.z, 0.7, 0.035, 0.6); fx.wackeln(0.35); for (let k = 0; k < 8; k++) fx.brocken(p.x, 0.2, p.z, 0.26, [0.55, 0.45, 0.75], zuf(0.8, 1.5), zuf(1, 4), zuf(2, 6)); }
      const auf = Math.max(0, Math.min(1, (t - 0.7) / 0.9)), zu = Math.max(0, Math.min(1, (3.15 - t) / 0.35)), a = auf * auf * (3 - 2 * auf) * zu, B = fx.bild, Y = 0.7; if (a > 0.01) {
        for (let i = 0; i < 4; i++) B.setz('wirbel', 0, Y - 0.25 + i * 0.12, 0, 8.4 * a * (1 - i * 0.2), 8.4 * a * (1 - i * 0.2), t * (3 + i * 2), 0.66, 0.42, 1, 0.85, 1, 1);
        B.setz('schein', 0, Y, 0, 6.4 * a, 6.4 * a, 0, 0.62, 0.4, 1, 0.55, 1, 0); for (let i = 0; i < 3; i++) B.setz('schatten', 0, Y, 0, 3.6 * a, 3.6 * a, 0, 0, 0, 0, 1, 0, 0); for (let i = 0; i < 2; i++) B.setz('welle', 0, Y, 0, (2.75 + 0.5 * i) * a, (2.75 + 0.5 * i) * a, 0, 1, 0.82, 1, 1 - 0.45 * i, 1, 0); B.setz('schein', 0, Y, 0, 9 * a, 1.3 * a, 0, 0.85, 0.65, 1, 0.8, 1, 0);
        if (dt > 0 && zu >= 1) for (let i = 0; i < 4; i++) { const w = R() * TAU, r = zuf(3, 6), q = fx.neu('strich', Math.cos(w) * r, Y + zuf(-0.3, 1), Math.sin(w) * r, 0.6, 0.16, 0.05, i % 2 ? '#C9A8FF' : '#FFFFFF', 1, 1); q.vx = -Math.cos(w) * r * 1.5 - Math.sin(w) * 1.6; q.vz = -Math.sin(w) * r * 1.5 + Math.cos(w) * 1.6; q.zug = 0.2; }
      }
      if (t > 3.1 && !this.aus) { this.aus = true; fx.neu('platzer', 0, Y, 0, 0.45, 7, 0.3, '#E6D4FF', 1, 1); fx.druck(0, Y, 0, 1.8, 0.06, 0.9); fx.ringWelle(0, Y, 0, 0.3, 9, 0.8, '#C08CFF', 1); fx.funken(0, Y, 0, 40, 8, '#D9C2FF', 0.18); }
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
