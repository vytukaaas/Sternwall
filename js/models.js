/* Sternwall – Modelle: Türme, Gegner, Held, Kern, Trümmer, Geschosse.
   Jedes Modell ist EIN SkinnedMesh (ein Zeichenaufruf), bewegliche Teile hängen an Knochen.
   Kräftige Farben und Formen: Fasen fangen als helle Kanten das Licht, Umgebungsverschattung ist in die Ecken eingerechnet,
   Sonne, Himmel und Schattenbild kommen aus M.sonne (gemeinsame Uniforms, auch für die Schauplätze in welten.js).
   Farben sind Bildschirmwerte, gerechnet wird annähernd linear. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {};
  const M = TD.Models = {};
  const PI = Math.PI, TAU = PI * 2, H = PI / 2;
  const sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max, min = Math.min, exp = Math.exp, hypot = Math.hypot;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const step01 = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let T3 = null; // THREE, gesetzt in init

  // Körperfarben und Kernfarben je Turm
  const D1 = '#2A1C2C', D2 = '#A8362B', D3 = '#D9A24A', DD = '#160F1A'; // nur noch für Gegner, die ihren neuen Körper erst bekommen

  /* ---------- Grundformen ----------
     Rohform { p, n, g, c, w, i }: Lage, Normale, Maserungs-uv, Farbvorrang, Kantenanteil, Dreiecke.
     Normalen gelten als wahr; Builder.add dreht falsch orientierte Dreiecke um. */
  const raw = () => ({ p: [], n: [], g: [], c: [], w: [], i: [] });
  function vert(o, x, y, z, nx, ny, nz, u, v, c, w) {
    o.p.push(x, y, z); o.n.push(nx, ny, nz); o.g.push(u, v); o.c.push(c || null); o.w.push(w || 0);
    return o.p.length / 3 - 1;
  }

  // Quader mit gefasten Kanten, Mitte im Ursprung. open = ohne Unterseite (steht ohnehin auf etwas).
  function box(w, h, d, b, open) {
    const o = raw(), S3 = [w / 2, h / 2, d / 2];
    if (b == null) b = 0.025;
    b = min(b, w / 2.2, h / 2.2, d / 2.2);
    const long = w >= h && w >= d ? 0 : d >= h ? 2 : 1;
    const mk = (s, a, edge) => {
      const q = [0, 0, 0], n = [0, 0, 0];
      for (let k = 0; k < 3; k++) q[k] = s[k] * (S3[k] - (k === a || (open && k === 1 && s[1] < 0) ? 0 : b));
      n[a] = s[a];
      const u = a === long ? (a + 1) % 3 : long, v = 3 - a - u;
      return vert(o, q[0], q[1], q[2], n[0], n[1], n[2], q[u], q[v] + a * 0.37, null, edge ? 1 : 0);
    };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      if (open && a === 1 && s < 0) continue;
      const u = (a + 1) % 3, v = (a + 2) % 3, c = [];
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0]; q[a] = s; q[u] = x; q[v] = y; c.push(mk(q, a)); }
      o.i.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
    if (b > 0) {
      for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const t of [-1, 1]) { // Kanten längs Achse a
        const u = (a + 1) % 3, v = (a + 2) % 3, q0 = [0, 0, 0], q1 = [0, 0, 0];
        q0[a] = -1; q1[a] = 1; q0[u] = q1[u] = s; q0[v] = q1[v] = t;
        if (open && (u === 1 ? s : v === 1 ? t : 1) < 0) continue;
        const A = mk(q0, u, 1), B = mk(q1, u, 1), D = mk(q1, v, 1), E = mk(q0, v, 1);
        o.i.push(A, B, D, A, D, E);
      }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
        if (open && y < 0) continue;
        const q = [x, y, z];
        o.i.push(mk(q, 0, 1), mk(q, 1, 1), mk(q, 2, 1));
      }
    }
    return o;
  }

  /* Drehkörper um Y. pts von unten außen herum nach oben: [r, y, Farbe?|'w'], die Angabe gilt für das Stück ab hier.
     Doppelter Punkt = harte Kante. Normalen werden nach Stücklänge gewichtet, dadurch wirken kurze Stücke als weiche Fase. */
  function lathe(pts, seg, o2) {
    o2 = o2 || {};
    const o = raw(), n = pts.length, start = o2.start || 0, len = o2.len || TAU, tw = o2.twist || 0, flat = o2.flat;
    const sn = []; // Normale je Stück
    for (let j = 0; j < n - 1; j++) { const dr = pts[j + 1][0] - pts[j][0], dy = pts[j + 1][1] - pts[j][1]; sn.push([dy, -dr, hypot(dr, dy)]); }
    const nAt = (j, sj) => { // Normale am Punkt j, gesehen vom Stück sj
      let a = sn[sj][0], b = sn[sj][1];
      const k = j === sj ? sj - 1 : sj + 1; // Nachbarstück
      if (!flat && k >= 0 && k < n - 1 && sn[k][2] > 1e-6) { a += sn[k][0]; b += sn[k][1]; }
      const l = hypot(a, b) || 1; return [a / l, b / l];
    };
    for (let j = 0; j < n - 1; j++) {
      if (sn[j][2] < 1e-6) continue;
      const A = pts[j], B = pts[j + 1], na = nAt(j, j), nb = nAt(j + 1, j), tag = A[2], w = tag === 'w' ? 1 : 0, c = w ? null : (o2.pick ? null : tag);
      const cap = abs(na[1]) > 0.92 && abs(nb[1]) > 0.92, rm = (A[0] + B[0]) / 2;
      const put = (P, N, t, tn, col) => {
        const a = start + len * t + tw * P[1], b = start + len * tn + tw * P[1], x = P[0] * cos(a), z = P[0] * sin(a);
        return vert(o, x, P[1], z, N[0] * cos(b), N[1], N[0] * sin(b), cap ? x : P[1], cap ? z : a * max(rm, 0.05), col, w);
      };
      let p0, p1;
      if (!flat) { p0 = put(A, na, 0, 0, c); p1 = put(B, nb, 0, 0, c); }
      for (let k = 0; k < seg; k++) {
        const t1 = (k + 1) / seg, col = o2.pick ? o2.pick(k, j) : c;
        let q0, q1;
        if (flat || o2.pick) {
          const tm = flat ? (k + 0.5) / seg : null;
          p0 = put(A, na, k / seg, flat ? tm : k / seg, col); p1 = put(B, nb, k / seg, flat ? tm : k / seg, col);
          q0 = put(A, na, t1, flat ? tm : t1, col); q1 = put(B, nb, t1, flat ? tm : t1, col);
        } else { q0 = put(A, na, t1, t1, c); q1 = put(B, nb, t1, t1, c); }
        if (A[0] > 1e-5) o.i.push(p0, q0, q1);
        if (B[0] > 1e-5) o.i.push(p0, q1, p1);
        p0 = q0; p1 = q1;
      }
    }
    return o;
  }

  // Zylinder/Kegelstumpf auf y = 0 mit gefasten Kanten. full = mit Boden.
  function cyl(r, h, b, seg, r2, full) {
    if (b == null) b = 0.02;
    if (r2 == null) r2 = r;
    b = min(b, h / 2.2, r / 1.5);
    const p = full ? [[0, 0], [r - b, 0, 'w'], [r, b]] : [[r, 0]];
    p.push([r2, h - b, 'w'], [max(r2 - b, 0), h]);
    if (r2 - b > 1e-4) p.push([0, h]);
    return lathe(p, seg || 20);
  }
  const prism = (n, r, h, b) => lathe([[r, 0], [r, h - b, 'w'], [r - b, h], [0, h]], n, { flat: true, start: PI / n });
  function sphere(r, seg, rings, o2) {
    const p = [];
    for (let k = 0; k <= rings; k++) { const a = -H + PI * k / rings; p.push([k === 0 || k === rings ? 0 : r * cos(a), r * sin(a)]); }
    return lathe(p, seg, o2);
  }
  function dome(r, h, seg, rings) {
    const p = [];
    for (let k = 0; k <= rings; k++) { const a = H * k / rings; p.push([k === rings ? 0 : r * cos(a), h * sin(a)]); }
    return lathe(p, seg);
  }
  // Sparsame Zutaten: flacher Punkt, Zierband (ohne Deckel)
  const punkt = (r, h, seg) => lathe([[r, 0], [r * 0.7, h * 0.8], [0, h]], seg || 7);
  const band = (r, h, seg) => lathe([[r - 0.012, 0], [r, 0.005], [r, h - 0.005], [r - 0.012, h]], seg || 16);
  const niet = r => lathe([[r, 0], [r * 0.7, r * 0.6], [0, r * 0.8]], 5);

  // Profil entlang eines Wegs ziehen. path [[x,y,z],…], sec [[u,v],…] geschlossen; o2: closed, caps, rad(t), up
  function sweep(path, sec, o2) {
    o2 = o2 || {};
    const o = raw(), n = path.length, m = sec.length, closed = o2.closed;
    const V = (a) => new T3.Vector3(a[0], a[1], a[2]);
    const P = path.map(V), tan = [];
    for (let k = 0; k < n; k++) {
      const a = P[closed ? (k - 1 + n) % n : max(k - 1, 0)], b = P[closed ? (k + 1) % n : min(k + 1, n - 1)];
      tan.push(new T3.Vector3().subVectors(b, a).normalize());
    }
    const secN = sec.map((q, k) => {
      const a = sec[(k - 1 + m) % m], c = sec[(k + 1) % m];
      const x = (q[1] - a[1]) + (c[1] - q[1]), y = -(q[0] - a[0]) - (c[0] - q[0]), l = hypot(x, y) || 1;
      return x * q[0] + y * q[1] < 0 ? [-x / l, -y / l] : [x / l, y / l];
    });
    let N = o2.up ? V(o2.up) : new T3.Vector3(0, 1, 0);
    if (abs(N.dot(tan[0])) > 0.95) N.set(0, 0, 1);
    const Bn = new T3.Vector3(), rows = [], total = n + (closed ? 1 : 0);
    let run = 0;
    for (let k = 0; k < total; k++) {
      const q = k % n, t = tan[q];
      N.addScaledVector(t, -N.dot(t)).normalize();
      Bn.crossVectors(t, N);
      if (k) run += P[q].distanceTo(P[(k - 1) % n]);
      const s = o2.rad ? o2.rad(k / (total - 1)) : 1, row = [];
      for (let j = 0; j <= m; j++) {
        const e = sec[j % m], f = secN[j % m];
        row.push(vert(o, P[q].x + (N.x * e[0] + Bn.x * e[1]) * s, P[q].y + (N.y * e[0] + Bn.y * e[1]) * s, P[q].z + (N.z * e[0] + Bn.z * e[1]) * s,
          N.x * f[0] + Bn.x * f[1], N.y * f[0] + Bn.y * f[1], N.z * f[0] + Bn.z * f[1], run, j / m * 0.4, o2.color ? o2.color(k / (total - 1)) : null, 0));
      }
      rows.push(row);
      if (k) for (let j = 0; j < m; j++) o.i.push(rows[k - 1][j], row[j], row[j + 1], rows[k - 1][j], row[j + 1], rows[k - 1][j + 1]);
      if (!closed && o2.caps !== false && (k === 0 || k === total - 1)) {
        const d = k ? 1 : -1, c = vert(o, P[q].x, P[q].y, P[q].z, t.x * d, t.y * d, t.z * d, 0, 0), e = [];
        for (let j = 0; j <= m; j++) e.push(vert(o, o.p[row[j] * 3], o.p[row[j] * 3 + 1], o.p[row[j] * 3 + 2], t.x * d, t.y * d, t.z * d, sec[j % m][0], sec[j % m][1]));
        for (let j = 0; j < m; j++) o.i.push(c, e[j], e[j + 1]);
      }
    }
    return o;
  }
  const rund = (r, n) => Array.from({ length: n }, (_, k) => [r * cos(TAU * (k + 0.5) / n), r * sin(TAU * (k + 0.5) / n)]);
  const eckig = (w, d, b) => [[w / 2, d / 2 - b], [w / 2 - b, d / 2], [b - w / 2, d / 2], [-w / 2, d / 2 - b], [-w / 2, b - d / 2], [b - w / 2, -d / 2], [w / 2 - b, -d / 2], [w / 2, b - d / 2]];
  // Glatte Kurve durch Stützpunkte
  function kurve(pts, n, closed) {
    return new T3.CatmullRomCurve3(pts.map(a => new T3.Vector3(a[0], a[1], a[2])), !!closed, 'catmullrom', 0.5).getPoints(n).slice(0, closed ? n : n + 1).map(v => [v.x, v.y, v.z]);
  }
  const ring = (R, n) => Array.from({ length: n }, (_, k) => [R * cos(TAU * k / n), 0, R * sin(TAU * k / n)]);
  const torus = (R, r, n, m) => sweep(ring(R, n), rund(r, m), { closed: true, up: [0, 1, 0] });

  // Umriss (gegen den Uhrzeigersinn, XY) zur gefasten Platte entlang Z, Mitte im Ursprung
  function plate(poly, d, b) {
    const o = raw(), n = poly.length, hz = d / 2;
    let area = 0;
    for (let k = 0; k < n; k++) { const a = poly[k], c = poly[(k + 1) % n]; area += a[0] * c[1] - c[0] * a[1]; }
    if (area < 0) poly = poly.slice().reverse();
    const en = poly.map((a, k) => { const c = poly[(k + 1) % n], x = c[1] - a[1], y = a[0] - c[0], l = hypot(x, y) || 1; return [x / l, y / l]; });
    const inn = poly.map((a, k) => {
      const e = en[(k - 1 + n) % n], f = en[k], x = e[0] + f[0], y = e[1] + f[1], q = x * x + y * y, s = q > 0.15 ? 2 / q : 2;
      return [a[0] - x * b * s / 2 * 1, a[1] - y * b * s / 2 * 1];
    });
    const tris = T3.ShapeUtils.triangulateShape(inn.map(a => new T3.Vector2(a[0], a[1])), []);
    for (const s of [-1, 1]) {
      const id = inn.map(a => vert(o, a[0], a[1], s * hz, 0, 0, s, a[0], a[1]));
      for (const t of tris) o.i.push(id[t[0]], id[t[1]], id[t[2]]);
    }
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n, e = en[k], pr = en[(k - 1 + n) % n], nx = en[k2];
      const mix = (f) => { if (e[0] * f[0] + e[1] * f[1] < 0.72) return e; const x = e[0] + f[0], y = e[1] + f[1], l = hypot(x, y); return [x / l, y / l]; };
      const na = mix(pr), nb = mix(nx), a = poly[k], c = poly[k2], ia = inn[k], ic = inn[k2];
      const A = vert(o, a[0], a[1], -hz + b, na[0], na[1], 0, 0, 0), B = vert(o, c[0], c[1], -hz + b, nb[0], nb[1], 0, 0.1, 0);
      const D = vert(o, c[0], c[1], hz - b, nb[0], nb[1], 0, 0.1, d), E = vert(o, a[0], a[1], hz - b, na[0], na[1], 0, 0, d);
      o.i.push(A, B, D, A, D, E);
      if (b > 0) for (const s of [-1, 1]) {
        const p = vert(o, a[0], a[1], s * (hz - b), na[0], na[1], 0, 0, 0, null, 1), q = vert(o, c[0], c[1], s * (hz - b), nb[0], nb[1], 0, 0, 0, null, 1);
        const r = vert(o, ic[0], ic[1], s * hz, 0, 0, s, 0, 0, null, 1), t = vert(o, ia[0], ia[1], s * hz, 0, 0, s, 0, 0, null, 1);
        o.i.push(p, q, r, p, r, t);
      }
    }
    return o;
  }
  const stern = (R, r, n, off) => Array.from({ length: n * 2 }, (_, k) => { const q = k % 2 ? r : R, a = (off == null ? H : off) + PI * k / n; return [q * cos(a), q * sin(a)]; });
  const kreuz = (a, b) => [[b, b], [a, b], [a, -b], [b, -b], [b, -a], [-b, -a], [-b, -b], [-a, -b], [-a, b], [-b, b], [-b, a], [b, a]].reverse();

  // Lage nachträglich verbiegen und Normalen glatt neu berechnen
  function warp(o, f) {
    for (let k = 0; k < o.p.length; k += 3) { const q = f(o.p[k], o.p[k + 1], o.p[k + 2]); o.p[k] = q[0]; o.p[k + 1] = q[1]; o.p[k + 2] = q[2]; }
    const acc = new Map(), key = k => Math.round(o.p[k * 3] * 2e3) + ',' + Math.round(o.p[k * 3 + 1] * 2e3) + ',' + Math.round(o.p[k * 3 + 2] * 2e3);
    for (let k = 0; k < o.i.length; k += 3) {
      const [a, b, c] = [o.i[k] * 3, o.i[k + 1] * 3, o.i[k + 2] * 3], p = o.p;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * o.n[a] + ny * o.n[a + 1] + nz * o.n[a + 2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
      for (const v of [a, b, c]) { const h = key(v / 3), q = acc.get(h) || [0, 0, 0]; q[0] += nx; q[1] += ny; q[2] += nz; acc.set(h, q); }
    }
    for (let k = 0; k < o.p.length / 3; k++) { const q = acc.get(key(k)); if (!q) continue; const l = hypot(q[0], q[1], q[2]) || 1; o.n[k * 3] = q[0] / l; o.n[k * 3 + 1] = q[1] / l; o.n[k * 3 + 2] = q[2] / l; }
    return o;
  }

  /* ---------- Lage: T(x, y, z, rx, ry, rz, Maßstab) ---------- */
  function T(x, y, z, rx, ry, rz, s) {
    const m = new T3.Matrix4(), q = new T3.Quaternion().setFromEuler(new T3.Euler(rx || 0, ry || 0, rz || 0));
    const sc = s == null ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : s;
    return m.compose(new T3.Vector3(x || 0, y || 0, z || 0), q, new T3.Vector3(sc[0], sc[1], sc[2]));
  }
  const laengsX = (x, y, z, s) => T(x, y, z, 0, 0, -H, s);          // Drehachse Y → +X
  const querZ = (x, y, z, h) => T(x, y, z - (h || 0) / 2, H, 0, 0); // Drehachse Y → +Z, mittig bei z

  const colCache = new Map();
  function lin(hex) {
    let c = colCache.get(hex);
    if (!c) { const q = new T3.Color(hex); c = [q.r, q.g, q.b]; colCache.set(hex, c); }
    return c;
  }

  /* ---------- Baumeister: sammelt Formen zu einer Geometrie ---------- */
  const RICHTUNG = []; for (let i = 0; i < 26; i++) { const y = 1 - (i + 0.5) / 13, r = Math.sqrt(max(0, 1 - y * y)), a = i * 2.399963; RICHTUNG.push([cos(a) * r, y, sin(a) * r]); }
  class Builder {
    constructor() {
      this.p = []; this.n = []; this.c = []; this.s = []; this.k = []; this.i = [];
      this.bones = [{ name: 'basis', parent: -1, pos: [0, 0, 0], rot: [0, 0, 0] }];
      this.cur = 0; this.stack = [new T3.Matrix4()]; this.teile = []; // teile: erste Ecke jeder Form
    }
    bone(name, parent, pos, rot) { // anlegen und zum aktuellen machen; Formen danach liegen in seinem Raum
      const p = this.bones.findIndex(b => b.name === parent);
      this.bones.push({ name, parent: max(p, 0), pos: pos || [0, 0, 0], rot: rot || [0, 0, 0] });
      this.cur = this.bones.length - 1;
      return this;
    }
    on(name) { this.cur = max(this.bones.findIndex(b => b.name === name), 0); return this; }
    push(m) { this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m)); return this; }
    pop() { this.stack.pop(); return this; }
    /* o: edge = Aufhellung der Fasen (0…1), glow = Leuchten der Fläche, own = eigene Farbe statt Teamfarbe, gloss = Glanz, metal = Metall */
    add(q, color, tf, o) { this.teile.push(this.p.length / 3);
      o = o || {};
      const m = tf ? this.stack[this.stack.length - 1].clone().multiply(tf) : this.stack[this.stack.length - 1];
      const nm = new T3.Matrix3().getNormalMatrix(m), v = new T3.Vector3(), base = this.p.length / 3;
      const edge = (o.edge == null ? 0.75 : o.edge) * 0.42, glow = o.glow || 0, own = o.own ? 1 : 0, gloss = o.gloss == null ? 0.4 : o.gloss, metal = o.metal || 0;
      for (let k = 0; k < q.p.length / 3; k++) {
        const c = lin(q.c[k] || color), w = q.w[k] && !glow ? edge : 0;
        v.set(q.p[k * 3], q.p[k * 3 + 1], q.p[k * 3 + 2]).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
        v.set(q.n[k * 3], q.n[k * 3 + 1], q.n[k * 3 + 2]).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
        for (let j = 0; j < 3; j++) this.c.push(c[j] + (1 - c[j]) * w);
        this.s.push(gloss, glow, glow ? own : metal, 1);
        this.k.push(this.cur);
      }
      const P = this.p, N = this.n;
      for (let k = 0; k < q.i.length; k += 3) {
        const a = q.i[k] + base, b = q.i[k + 1] + base, c = q.i[k + 2] + base, A = a * 3, B = b * 3, D = c * 3;
        const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], wx = P[D] - P[A], wy = P[D + 1] - P[A + 1], wz = P[D + 2] - P[A + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const d = nx * (N[A] + N[B] + N[D]) + ny * (N[A + 1] + N[B + 1] + N[D + 1]) + nz * (N[A + 2] + N[B + 2] + N[D + 2]);
        if (nx * nx + ny * ny + nz * nz < 1e-18) continue;
        if (d >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
      }
      return this;
    }
    // Leuchtende Form: ohne Farbe in Teamfarbe
    licht(q, tf, farbe, k) { return this.add(q, farbe || '#FFFFFF', tf, { glow: k == null ? 1 : k, own: !!farbe }); }
    /* Umgebungsverschattung je Ecke: Formen in ein grobes Raster legen, dann von jeder Ecke ein paar Strahlen in die Halbkugel tasten.
       Gerechnet in Ruhestellung der Knochen; der Boden (y = 0) zählt mit. */
    verschatten(boden) { for (const _ of this.verschattenG(boden)); return this; }
    *verschattenG(boden) { // in Häppchen, damit das Bild nicht steht
      const n = this.p.length / 3, Z = this.zelle || 0.055, W = new Float32Array(n * 3), NN = new Float32Array(n * 3), mats = [], v = new T3.Vector3();
      for (const b of this.bones) { const m = T(b.pos[0], b.pos[1], b.pos[2], b.rot[0], b.rot[1], b.rot[2]); if (b.parent >= 0) m.premultiply(mats[b.parent]); mats.push(m); }
      for (let k = 0; k < n; k++) { if ((k & 511) === 511) yield;
        const m = mats[this.k[k]]; v.set(this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]).applyMatrix4(m); W[k * 3] = v.x; W[k * 3 + 1] = v.y; W[k * 3 + 2] = v.z;
        v.set(this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2]).transformDirection(m); NN[k * 3] = v.x; NN[k * 3 + 1] = v.y; NN[k * 3 + 2] = v.z;
      }
      const voll = new Set(), key = (x, y, z) => (Math.floor(x / Z) + 512) * 1048576 + (Math.floor(y / Z) + 512) * 1024 + Math.floor(z / Z) + 512;
      for (let k = 0, z = 0; k < this.i.length; k += 3) { if ((++z & 127) === 0) yield;
        const [a, b, c] = [this.i[k] * 3, this.i[k + 1] * 3, this.i[k + 2] * 3], l = max(hypot(W[b] - W[a], W[b + 1] - W[a + 1], W[b + 2] - W[a + 2]), hypot(W[c] - W[a], W[c + 1] - W[a + 1], W[c + 2] - W[a + 2])), t = min(24, Math.ceil(l / Z * 1.3));
        for (let i = 0; i <= t; i++) for (let j = 0; j <= t - i; j++) { const u = i / (t || 1), w = j / (t || 1), q = 1 - u - w; voll.add(key(W[a] * q + W[b] * u + W[c] * w, W[a + 1] * q + W[b + 1] * u + W[c + 1] * w, W[a + 2] * q + W[b + 2] * u + W[c + 2] * w)); }
      }
      const merk = new Map();
      for (let k = 0; k < n; k++) { if ((k & 63) === 63) yield;
        const i = k * 3, x = W[i], y = W[i + 1], z = W[i + 2], nx = NN[i], ny = NN[i + 1], nz = NN[i + 2], kk = Math.round(x * 400) + ',' + Math.round(y * 400) + ',' + Math.round(z * 400) + ',' + Math.round(nx * 4) + ',' + Math.round(ny * 4) + ',' + Math.round(nz * 4);
        let o = merk.get(kk);
        if (o == null) {
          let zu = 0, von = 0;
          for (const d of RICHTUNG) {
            const c = d[0] * nx + d[1] * ny + d[2] * nz; if (c < 0.2) continue; von += c;
            for (let s = 1; s <= 5; s++) { const q = Z * (0.9 + s * 1.05), px = x + nx * Z * 1.25 + d[0] * q, py = y + ny * Z * 1.25 + d[1] * q, pz = z + nz * Z * 1.25 + d[2] * q; if ((boden !== false && py < 0) || voll.has(key(px, py, pz))) { zu += c * (1.12 - s * 0.16); break; } }
          }
          o = clamp(1 - 0.9 * zu / (von || 1), 0.12, 1); merk.set(kk, o);
        }
        this.s[k * 4 + 3] = o;
      }
    }
    geometry(skinned, boden) { const g = this.geometryG(skinned, boden); for (let q; ;) if ((q = g.next()).done) return q.value; }
    *geometryG(skinned, boden) {
      yield* this.verschattenG(boden); const feld = function* (A, L, f) { const a = new A(L.length); for (let i = 0; i < a.length; i++) { if ((i & 16383) === 16383) yield; a[i] = f(L[i]); } return a; };
      const g = new T3.BufferGeometry(), n = this.p.length / 3;
      g.setAttribute('position', new T3.BufferAttribute(new Float32Array(this.p), 3));
      g.setAttribute('normal', new T3.BufferAttribute(yield* feld(Int8Array, this.n, v => Math.round(v * 127)), 3, true)); yield;
      g.setAttribute('color', new T3.BufferAttribute(yield* feld(Uint8Array, this.c, v => Math.round(v * 255)), 3, true)); yield;
      g.setAttribute('aSurf', new T3.BufferAttribute(yield* feld(Uint8Array, this.s, v => Math.round(clamp(v, 0, 1) * 255)), 4, true)); yield;
      if (skinned) {
        const a = new Uint8Array(n * 4), w = new Uint8Array(n * 4);
        for (let k = 0; k < n; k++) { a[k * 4] = this.k[k]; w[k * 4] = 255; }
        g.setAttribute('skinIndex', new T3.BufferAttribute(a, 4));
        g.setAttribute('skinWeight', new T3.BufferAttribute(w, 4, true));
      }
      g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox();
      return g;
    }
  }

  /* ---------- Licht und Material ----------
     M.sonne: gemeinsame Uniforms. sMat rechnet Weltpunkte ins Schattenbild (Tiefenbild mit Vergleich, vier weiche Abfragen). */
  const TEAM = { a: null, b: null, f: null, n: null };
  M.setFarben = function (c) { M.init(); for (const k in TEAM) if (c[k]) TEAM[k].value.set(c[k]); };
  M.GLSL = `
    uniform vec3 sRicht, sFarbe, sHimmel, sBoden; uniform vec4 lOrt[3]; uniform vec3 lFarbe[3]; uniform mat4 sMat; uniform highp sampler2DShadow sMap; uniform vec3 sArt;
    float schatten(vec3 p, vec3 N) {
      if (sArt.x < .01) return 1.;
      vec3 q = (sMat * vec4(p + N * .035, 1.)).xyz * .5 + .5; vec2 r = abs(q.xy - .5); if (max(r.x, r.y) > .495 || q.z > 1.) return 1.;
      q.z -= .0012; vec2 e = sArt.yz;
      float s = texture(sMap, q + vec3(-.45, -.9, 0.) * vec3(e, 0.)) + texture(sMap, q + vec3(.9, -.45, 0.) * vec3(e, 0.)) + texture(sMap, q + vec3(.45, .9, 0.) * vec3(e, 0.)) + texture(sMap, q + vec3(-.9, .45, 0.) * vec3(e, 0.));
      return mix(1., s * .25, sArt.x);
    }
    // alb = Körperfarbe (linear), g = Glanz, m = Metall, ao = Verschattung
    vec3 beleuchten(vec3 p, vec3 N, vec3 V, vec3 alb, float g, float m, float ao) {
      float l = max(dot(N, sRicht), 0.), s = l > 0. ? schatten(p, N) : 0.; vec3 um = mix(sBoden, sHimmel, N.y * .5 + .5);
      vec3 c = alb * (um * ao * (1. - .45 * m) + sFarbe * l * s * mix(1., ao, .35) * (1. - .35 * m));
      vec3 H = normalize(sRicht + V); float nh = max(dot(N, H), 0.), f = pow(max(1. - max(dot(N, V), 0.), 0.), 4.), e = mix(14., 110., g * g);
      vec3 sp = mix(vec3(.55), alb * 2.2, m); c += sp * sFarbe * pow(nh, e) * s * g * mix(.5, 1.5, m);
      vec3 R = reflect(-V, N); vec3 sk = mix(sBoden * .7, sHimmel * 1.7 + sFarbe * .12, smoothstep(-.25, .75, R.y)); c += sk * ao * mix(vec3(.05 + .5 * f) * g, alb * (.75 + f), m);
      // Lichtblitze von Explosionen und Schüssen: lOrt.w = 1 / Reichweite²
      for (int i = 0; i < 3; i++) if (lOrt[i].w > 0.) { vec3 d = lOrt[i].xyz - p; float q = dot(d, d), k = max(0., 1. - q * lOrt[i].w); c += (alb + .04) * lFarbe[i] * k * k * (.3 + .7 * max(0., dot(N, d * inversesqrt(q + .02)))); }
      return c;
    }
    // weiche Schulter, dann zurück in Bildschirmwerte
    vec3 abbilden(vec3 c) { vec3 h = .62 + .38 * (1. - exp(-(c - .62) / .38)); return sqrt(clamp(mix(c, h, step(.62, c)), 0., 1.)); }`;
  /* Horde: alle Gegner einer Art in einem Zeichenaufruf. Die Knochenbewegung liegt als Tabelle in einer Textur (Zeile = Bild, je Knochen drei Punkte = Matrixzeilen).
     iOrt = x, y, z, Größe · iLage = Drehung, Bild, Leuchten, Kipp · iFx = Aufblitzen, Kälte, Brand, Deckkraft */
  const SKIN = `#ifdef HORDE
          { int k = int(skinIndex.x) * 3, n0 = textureSize(uPosen, 0).y, f0 = int(iLage.y) % n0, f1 = (f0 + 1) % n0; float fr = fract(iLage.y);
            vec4 a0 = mix(texelFetch(uPosen, ivec2(k, f0), 0), texelFetch(uPosen, ivec2(k, f1), 0), fr), a1 = mix(texelFetch(uPosen, ivec2(k + 1, f0), 0), texelFetch(uPosen, ivec2(k + 1, f1), 0), fr), a2 = mix(texelFetch(uPosen, ivec2(k + 2, f0), 0), texelFetch(uPosen, ivec2(k + 2, f1), 0), fr);
            vec4 q = vec4(p.xyz, 1.); vec3 e = vec3(dot(a0, q), dot(a1, q), dot(a2, q)), m = vec3(dot(a0.xyz, n), dot(a1.xyz, n), dot(a2.xyz, n)); float st = 1. - .1 * iFx.x, c = cos(iLage.x), s = sin(iLage.x), kc = cos(iLage.w), ks = sin(iLage.w);
            e *= vec3(2. - st, st, 2. - st) * iOrt.w; e = vec3(e.x * kc - e.y * ks, e.x * ks + e.y * kc, e.z); m = vec3(m.x * kc - m.y * ks, m.x * ks + m.y * kc, m.z);
            p = vec4(e.x * c - e.z * s + iOrt.x, e.y + iOrt.y, e.x * s + e.z * c + iOrt.z, 1.); n = vec3(m.x * c - m.z * s, m.y, m.x * s + m.z * c); }
          #endif
          #ifdef USE_SKINNING
          mat4 b = getBoneMatrix(skinIndex.x); p = b * p; n = mat3(b) * n; // Knochen liefern Weltkoordinaten
          #endif
          #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
          #endif
          #if !defined(USE_SKINNING) && !defined(HORDE)
          p = modelMatrix * p; n = mat3(modelMatrix) * n;
          #endif`;
  const HORDE = `#ifdef HORDE
        attribute vec4 skinIndex, iOrt, iLage, iFx; uniform highp sampler2D uPosen;
        #endif`;
  // Jede Ecke hängt an genau einem Knochen: eine Matrix statt vier. Vormultipliziertes Alpha.
  function stoff(team, o) {
    return new T3.ShaderMaterial(Object.assign({
      uniforms: Object.assign({ uTeam: TEAM[team || 'a'], uFlash: { value: 0 }, uGlow: { value: 1 }, uAlpha: { value: 1 }, uTint: { value: new T3.Vector4(1, 1, 1, 0) }, uRiss: { value: 0 } }, M.sonne),
      vertexShader: `attribute vec4 aSurf; attribute vec3 color; varying vec3 vN, vP, vC; varying vec4 vS;
        #ifdef USE_SKINNING
        varying vec3 vO;
        #endif
        #ifdef USE_INSTANCING_COLOR
        varying vec3 vI;
        #endif
        #include <skinning_pars_vertex>
        ${HORDE}
        #ifdef HORDE
        varying vec4 vFx; varying float vGl;
        #endif
        void main() {
          #ifdef HORDE
          vFx = iFx; vGl = iLage.z;
          #endif
          vec4 p = vec4(position, 1.); vec3 n = normal;
          ${SKIN}
          #ifdef USE_INSTANCING_COLOR
          vI = instanceColor;
          #endif
          #ifdef USE_SKINNING
          vO = position;
          #endif
          vP = p.xyz; vN = n; vC = color; vS = aSurf;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `uniform vec3 uTeam; uniform float uRiss; uniform vec4 uTint;
        #ifndef HORDE
        uniform float uFlash, uGlow, uAlpha;
        #endif
        varying vec3 vN, vP, vC; varying vec4 vS;
        #ifdef USE_SKINNING
        varying vec3 vO;
        #endif
        #ifdef USE_COLOR // three setzt im Farbteil nur USE_COLOR
        varying vec3 vI;
        #endif
        #ifdef HORDE
        varying vec4 vFx; varying float vGl;
        #define uFlash vFx.x
        #define uAlpha vFx.w
        #define uGlow vGl
        #endif
        ${M.GLSL}
        void main() {
          vec3 team = uTeam, alb = vC;
          #ifdef USE_COLOR // three setzt im Farbteil nur USE_COLOR
          team = vI; alb = vI;
          #endif
          vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float leucht = vS.y, nv = max(dot(N, V), 0.);
          #ifdef HORDE
          { float g = dot(alb, vec3(.4, .5, .3)); alb = mix(alb, vec3(.55, .85, 1.5) * (g + .12), min(.55, vFx.y * .8)); alb = mix(alb, vec3(1.6, .7, .2) * (g + .1), vFx.z); }
          #else
          alb = mix(alb, uTint.rgb * dot(alb, vec3(.4, .5, .3)), uTint.a);
          #endif
          vec3 c = beleuchten(vP, N, V, alb * alb, vS.x, vS.z * (1. - leucht), vS.w);
          c += team * team * pow(max(1. - nv, 0.), 3.) * .3 * (N.y * .4 + .6);
          c = abbilden(c);
          vec3 g = mix(team, vC, vS.z); g = mix(g, vec3(1.), pow(nv, 3.) * .45);
          c = mix(c, g * (.3 + .8 * uGlow), leucht);
          #ifdef USE_SKINNING
          if (uRiss > 0.) { vec3 o = vO * 1.5; float z = abs(sin(dot(o, vec3(11., 6., 5.)) + 1.7 * sin(o.z * 12.) + 1.3 * sin(o.y * 10. + o.x * 4.))), w = smoothstep(.3 - uRiss * .9, .9 - uRiss * .9, sin(o.x * 5. + 1.) * sin(o.z * 6. + 2.) + .4); c = mix(c, vec3(.05, .03, .04), smoothstep(.34, .1, z) * w * .8); c = mix(c, vec3(1., .62, .22), smoothstep(.17, .04, z) * w); }
          #endif
          c = mix(c, vec3(1.), uFlash * .8);
          gl_FragColor = vec4(c * uAlpha, uAlpha);
        }`,
      transparent: false, blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor, blendEquation: T3.AddEquation
    }, o));
  }
  M.stoff = stoff;

  M.init = function (THREE) {
    if (T3) return M;
    T3 = THREE || root.THREE;
    T3.ColorManagement.enabled = false; // alle Farben sind Bildschirmwerte
    TEAM.a = { value: new T3.Color('#6FD0FF') }; TEAM.b = { value: new T3.Color('#7C8CFF') }; TEAM.f = { value: new T3.Color('#FF6A3C') }; TEAM.n = { value: new T3.Color('#4A4650') };
    const tief = new T3.DepthTexture(1, 1, T3.UnsignedIntType); tief.compareFunction = T3.LessEqualCompare; tief.minFilter = tief.magFilter = T3.LinearFilter;
    // sArt: Schattenstärke, Abtastweite in x und y
    M.sonne = { lOrt: { value: [0, 1, 2].map(() => new T3.Vector4(0, 0, 0, 0)) }, lFarbe: { value: [0, 1, 2].map(() => new T3.Vector3()) }, sRicht: { value: new T3.Vector3(-0.5, 0.75, 0.42).normalize() }, sFarbe: { value: new T3.Color(1.5, 1.42, 1.25) }, sHimmel: { value: new T3.Color(0.42, 0.5, 0.72) }, sBoden: { value: new T3.Color(0.2, 0.18, 0.22) }, sMat: { value: new T3.Matrix4() }, sMap: { value: tief }, sArt: { value: new T3.Vector3(0, 0, 0) } };
    M.schattenRT = new T3.WebGLRenderTarget(1, 1, { depthTexture: tief, minFilter: T3.NearestFilter, magFilter: T3.NearestFilter, generateMipmaps: false });
    // Tiefenbild: alles auf Ebene 1 wirft Schatten
    const schattenStoff = o => new T3.ShaderMaterial(Object.assign({ vertexShader: `#include <skinning_pars_vertex>
      ${HORDE}
      void main() { vec4 p = vec4(position, 1.); vec3 n = normal;
          ${SKIN}
          gl_Position = projectionMatrix * viewMatrix * p; }`, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }', side: T3.DoubleSide, colorWrite: false }, o)); M.schattenStoff = schattenStoff(); M.schattenHorde = posen => schattenStoff({ defines: { HORDE: 1 }, uniforms: { uPosen: { value: posen } } });
    M.materials = { netz: stoff('a'), feind: stoff('f'), land: stoff('n') };
    return M;
  };

  /* ---------- Instanzen und Vorrat ---------- */
  const defs = new Map();
  function definition(id, build, boden) {
    let d = defs.get(id);
    if (!d) { const B = new Builder(), r = build(B) || {}; d = Object.assign({ id, bones: B.bones, geometry: B.geometry(true, boden), tris: B.i.length / 3 }, r); defs.set(id, d); }
    return d;
  }
  function instance(def, team) {
    const rootG = new T3.Group(), mat = stoff(team), mesh = new T3.SkinnedMesh(def.geometry, mat), b = {}, list = [];
    for (const q of def.bones) {
      const o = new T3.Bone(); o.name = q.name; o.position.fromArray(q.pos); o.rotation.set(q.rot[0], q.rot[1], q.rot[2]);
      list.push(o); b[q.name] = o; if (q.parent >= 0) list[q.parent].add(o);
    }
    mesh.add(list[0]);
    // Formen liegen im Raum ihres Knochens, deshalb Bindung = Einheitsmatrix
    mesh.bind(new T3.Skeleton(list, list.map(() => new T3.Matrix4())), new T3.Matrix4());
    mesh.frustumCulled = false; mesh.layers.enable(1);
    rootG.add(mesh);
    return { def, root: rootG, mesh, mat, b, u: mat.uniforms };
  }
  function ablegen(vorrat, id, self, s, viele) {
    let l = vorrat.get(id); if (!l) vorrat.set(id, l = []);
    if (l.includes(self)) return;
    if (l.length < viele) l.push(self); else { s.mesh.skeleton.dispose(); s.mat.dispose(); }
  }
  M.stats = () => [...defs.values()].map(d => ({ id: d.id, tris: d.tris, bones: d.bones.length }));

  /* ==========================================================================================
     TÜRME  basis (steht) → kopf (dreht nach aim) → Teile.
     Stufe 1, 2, dann Weg a oder b mit Stufe 3 und 4. Jede Art hat eigenen Sockel, eigene Farben (h Haupt, l hell, d dunkel, g Leuchten) und Silhouette. */
  const PAL = {
    puls: { h: '#2E78F0', l: '#A9CCFF', d: '#18305F', g: '#8FE6FF' }, moerser: { h: '#F5801E', l: '#FFCB86', d: '#5B2B14', g: '#FFC04D' },
    anker: { h: '#DDF1FB', l: '#FFFFFF', d: '#4C86AD', g: '#8DEBFF' }, nova: { h: '#F8C21C', l: '#FFF0A6', d: '#5E4A12', g: '#FFF38A' },
    tesla: { h: '#7E45EE', l: '#CFB4FF', d: '#2E1C66', g: '#D3A9FF' }, laser: { h: '#F3EFF4', l: '#DC1F4B', d: '#6A1830', g: '#FF4F7C' },
    rakete: { h: '#77923B', l: '#CBDB92', d: '#2F3D1C', g: '#FFD34D' }, relais: { h: '#14AE9E', l: '#B4FBEF', d: '#0D4648', g: '#74FFE6' },
    brenner: { h: '#E23A1C', l: '#FFC98A', d: '#4A1610', g: '#FFB03C' }, hangar: { h: '#EDF2F6', l: '#2FBF6E', d: '#23443A', g: '#8FFFB4' },
    miner: { h: '#4C5568', l: '#FFC93A', d: '#22262F', g: '#FF5A3C' }, gravi: { h: '#2C2F6B', l: '#D9B4FF', d: '#14153A', g: '#C27BFF' },
    klinge: { h: '#D62F6B', l: '#FFC4D6', d: '#451029', g: '#FF9CBC' }, schall: { h: '#8FCB1B', l: '#F0FFC0', d: '#26380F', g: '#DCFF62' }
  };
  M.farben = PAL;
  // Lack: andere Grundfarben, der Akzent bleibt die Erkennungsfarbe des Turms (TD.LACKE in hangar.js)
  const AKZENT = { anker: 'd', laser: 'l', hangar: 'l', miner: 'l', gravi: 'l' };
  function lackiert(kind, i, baue) { const L = i && TD.LACKE && TD.LACKE[i], alt = PAL[kind]; if (!L || !alt) return baue(); const { h, l, d, g } = L; PAL[kind] = { h, l: l || alt[AKZENT[kind] || 'h'], d, g: g || alt.g }; try { return baue(); } finally { PAL[kind] = alt; } }
  const STAHL = '#97A5B9', EISEN = '#525E76', DUNKEL = '#2A3145', WEISS = '#EEF3F9', KUPFER = '#D88646', GOLD = '#FFC23D', GUMMI = '#23262F';
  const ME = { metal: 0.85, gloss: 0.75, edge: 0.6 }, LACK = { gloss: 0.6, edge: 0.75 }, MATT = { gloss: 0.12, edge: 0.45 };
  const lauf = (r, l, extra) => lathe([[r * 1.2, 0], [r * 1.2, l * 0.24, 'w'], [r, l * 0.3], [r, l * 0.78, 'w'], [r * 1.32, l * 0.82, 'w'], [r * 1.32, l * 0.97, 'w'], [r * 1.18, l], [r * 0.72, l], [r * 0.66, l * 0.86], [0, l * 0.86]], extra || 14);
  const okta = (r, h, n) => lathe([[0, -h], [r, 0], [0, h]], n || 4, { flat: true });
  const reif = (R, r, n) => torus(R, r, n || 28, 6);
  const wulst = (R, r, n) => torus(R, r, n || 24, 6);
  const rundum = (n, off, f) => { for (let i = 0; i < n; i++) { const a = i * TAU / n + (off || 0); f(a, cos(a), sin(a), i); } };

  // Dauerhafte Turmstufe 5 / 10 / 15 / 20: goldener Schmuck am Sockel, zuletzt ein schwebender Ring
  function schmuck(B, opt, R, y) {
    B.on('basis');
    if (opt > 0) B.add(wulst(R + 0.015, 0.018, 34), GOLD, T(0, 0.035, 0), ME);
    if (opt > 1) rundum(4, PI / 4, (a, c, s) => B.add(prism(4, 0.055, 0.1, 0.012), GOLD, T((R + 0.0) * c, 0, (R + 0.0) * s, 0, -a, 0), ME));
    if (opt > 2) rundum(4, PI / 4, (a, c, s) => B.licht(okta(0.034, 0.055), T((R + 0.0) * c, 0.155, (R + 0.0) * s), '#FFE58A'));
    if (opt > 3) { B.bone('halo', 'basis', [0, y + 0.12, 0]); B.licht(reif(R + 0.05, 0.012, 40), null, '#FFD45E', 0.95); rundum(4, 0, (a, c, s) => B.licht(okta(0.035, 0.05), T((R + 0.05) * c, 0, (R + 0.05) * s), '#FFF2BE')); }
  }

  const BAU = {};
  /* Pulsgeschütz: blau, eckiger Panzersockel, gedrungener Geschützturm mit dicken Rohren */
  BAU.puls = (B, st, w) => {
    const K = PAL.puls, y = 0.24;
    B.add(box(0.86, 0.13, 0.86, 0.045), K.d, T(0, 0.065, 0), MATT); B.add(box(0.7, 0.1, 0.7, 0.035), STAHL, T(0, 0.165, 0), ME);
    for (const a of [-1, 1]) for (const b of [-1, 1]) B.add(cyl(0.055, 0.05, 0.015, 8), K.l, T(a * 0.34, 0.12, b * 0.34), LACK);
    if (st > 1) for (const s of [-1, 1]) B.add(box(0.5, 0.12, 0.1, 0.03), K.h, T(0, 0.15, s * 0.42), LACK);
    B.bone('kopf', 'basis', [0, y, 0]); B.add(cyl(0.29, 0.08, 0.02, 20), EISEN, null, ME);
    B.bone('waffe', 'kopf', [0, 0.22, 0]);
    if (w === 'b') { // Railgun: zwei lange Schienen mit Lichtbogenkern
      const L = st > 3 ? 0.98 : 0.84;
      B.add(box(0.5, 0.28, 0.4, 0.06), K.h, T(-0.1, 0, 0), LACK); B.add(box(0.2, 0.2, 0.46, 0.04), K.d, T(-0.3, 0, 0), MATT);
      for (const s of [-1, 1]) { B.add(box(L, 0.13, 0.075, 0.022), K.l, T(0.12 + L / 2, 0.03, s * 0.095), LACK); B.add(box(L * 0.92, 0.05, 0.05, 0.012), EISEN, T(0.12 + L / 2, -0.07, s * 0.095), ME); }
      B.licht(box(L * 0.94, 0.045, 0.07, 0), T(0.13 + L / 2, 0.03, 0), K.g);
      for (let i = 0; i < (st > 3 ? 4 : 3); i++) B.add(box(0.07, 0.24, 0.32, 0.02), i % 2 ? K.h : K.d, T(0.24 + i * 0.2, 0.0, 0), LACK);
      if (st > 3) for (const s of [-1, 1]) { B.add(cyl(0.075, 0.34, 0.02, 14, null, true), STAHL, laengsX(-0.3, 0.17, s * 0.12), ME); B.licht(reif(0.078, 0.012, 16), T(-0.14, 0.17, s * 0.12, 0, 0, H), K.g); }
      return { y, R: 0.5, muzzle: ['waffe', 0.16 + L, 0.03, 0], ruck: 0.2, h: 0.85 };
    }
    if (w === 'a') { // Drillingspuls: breiter Turm, drei Rohre im Fächer
      B.add(box(0.44, 0.27, 0.62, 0.07), K.h, T(-0.06, 0.02, 0), LACK); B.add(box(0.26, 0.09, 0.42, 0.03), K.l, T(-0.1, 0.18, 0), LACK);
      for (const i of [-1, 0, 1]) { B.bone('rohr' + (i + 1), 'waffe', [0.1, i ? 0 : 0.05, i * 0.2], [0, -i * 0.17, 0]); B.add(lauf(st > 3 ? 0.085 : 0.072, st > 3 ? 0.46 : 0.4), STAHL, laengsX(0, 0, 0), ME); B.licht(cyl(0.045, 0.01, 0, 10), laengsX(st > 3 ? 0.4 : 0.345, 0, 0), K.g); }
      B.on('waffe').licht(box(0.1, 0.03, 0.26, 0.008), T(0.02, 0.235, 0), K.g);
      if (st > 3) for (const s of [-1, 1]) B.add(plate([[-0.26, -0.12], [0.18, -0.12], [0.26, 0.02], [0.1, 0.24], [-0.22, 0.2]], 0.07, 0.022), K.d, T(-0.02, 0.02, s * 0.37), LACK);
      return { y, R: 0.5, muzzle: ['waffe', 0.52, 0.04, 0], rohre: 3, h: 0.8 };
    }
    const k = st > 1 ? 1.1 : 1;
    B.add(box(0.42 * k, 0.25 * k, 0.4 * k, 0.07), K.h, T(-0.05, 0.02, 0), LACK); B.add(box(0.15, 0.18 * k, 0.3 * k, 0.03), K.d, T(-0.27 * k, 0.02, 0), MATT);
    B.add(dome(0.11, 0.09, 14, 4), K.l, T(-0.1, 0.14 * k, 0), LACK); B.licht(box(0.03, 0.045, 0.12, 0.01), T(0.0, 0.17 * k, 0), K.g);
    for (const s of [0, 1]) { const z = (s ? 1 : -1) * 0.105 * k; B.bone('rohr' + s, 'waffe', [0.12, 0, z]); B.add(lauf(0.068 * k, 0.36 + 0.06 * (st - 1)), STAHL, laengsX(0, 0, 0), ME); if (st > 1) B.add(cyl(0.088, 0.09, 0.018, 14), K.l, laengsX(0.06, 0, 0), LACK); B.licht(cyl(0.04, 0.01, 0, 10), laengsX((0.36 + 0.06 * (st - 1)) * 0.865, 0, 0), K.g); }
    if (st > 1) { B.on('waffe'); for (const s of [-1, 1]) B.add(plate([[-0.2, -0.1], [0.14, -0.1], [0.2, 0.0], [0.1, 0.14], [-0.2, 0.14]], 0.05, 0.018), K.l, T(-0.03, 0.02, s * 0.25), LACK); B.add(cyl(0.012, 0.28, 0, 6), EISEN, T(-0.24, 0.14, 0.12), ME); B.licht(sphere(0.022, 8, 6), T(-0.24, 0.43, 0.12), '#FF5A4D'); }
    return { y, R: 0.5, muzzle: ['waffe', 0.52, 0, 0], rohre: 2, h: 0.75 };
  };

  /* Plasmamörser: orange, runde Bettung mit Stützen, dicker kurzer Kessel steil nach oben */
  BAU.moerser = (B, st, w) => {
    const K = PAL.moerser, y = 0.2, k = [0, 1, 1.12, 1.2, 1.32][st];
    B.add(cyl(0.44, 0.13, 0.03, 26), EISEN, null, ME); B.add(cyl(0.36, 0.08, 0.02, 24), K.d, T(0, 0.13, 0), MATT);
    rundum(4, PI / 4, (a, c, s) => { B.push(T(0, 0, 0, 0, -a, 0)); B.add(plate([[0.34, 0], [0.55, 0], [0.55, 0.05], [0.36, 0.16]], 0.13, 0.02), K.h, null, LACK); B.pop(); });
    if (st > 1) rundum(8, PI / 8, (a, c, s) => B.add(niet(0.035), GOLD, T(0.4 * c, 0.12, 0.4 * s), ME));
    B.bone('kopf', 'basis', [0, y, 0]); B.add(cyl(0.27, 0.05, 0.015, 22), STAHL, null, ME);
    for (const s of [-1, 1]) B.add(plate([[-0.19, 0], [0.19, 0], [0.1, 0.3 * k], [-0.1, 0.3 * k]], 0.08, 0.022), K.d, T(0, 0.03, s * 0.25 * k), LACK);
    B.bone('waffe', 'kopf', [0, 0.27 * k, 0], [0, 0, 0.95]);
    const kessel = (R, L, tf) => { B.add(lathe([[0, -L * 0.42], [R * 0.6, -L * 0.4], [R * 0.95, -L * 0.26], [R, -L * 0.05], [R * 0.93, L * 0.2], [R * 0.86, L * 0.36, 'w'], [R * 1.1, L * 0.4, 'w'], [R * 1.12, L * 0.5], [R * 1.1, L * 0.6, 'w'], [R * 0.98, L * 0.62], [R * 0.74, L * 0.62], [R * 0.68, L * 0.4], [0, L * 0.38]], 24), K.h, tf, LACK); B.licht(cyl(R * 0.68, 0.012, 0, 18), tf ? tf.clone().multiply(T(0, L * 0.42, 0)) : T(0, L * 0.42, 0), K.g); };
    if (w === 'b') { // Streuplasma: Bündel aus fünf Rohren
      const n = st > 3 ? 6 : 5, q = 0.15 * (st > 3 ? 1.08 : 1);
      B.add(sphere(0.2, 18, 11), K.h, T(-0.08, 0, 0), LACK); B.add(cyl(0.27, 0.09, 0.02, 20, null, true), K.d, laengsX(0.0, 0, 0), LACK);
      for (let i = 0; i < n; i++) { const a = i * TAU / n; B.add(lauf(0.076, 0.42), i % 2 ? K.l : K.h, laengsX(0.03, q * cos(a), q * sin(a)), LACK); B.licht(cyl(0.05, 0.012, 0, 12), laengsX(0.395, q * cos(a), q * sin(a)), K.g); }
      if (st > 3) { B.add(lauf(0.09, 0.48), GOLD, laengsX(0.03, 0, 0), ME); B.licht(cyl(0.058, 0.012, 0, 12), laengsX(0.45, 0, 0), K.g); } else B.add(cyl(0.06, 0.4, 0.01, 10), EISEN, laengsX(0, 0, 0), ME);
      return { y, R: 0.5, muzzle: ['waffe', 0.5, 0, 0], ruck: 0.13, hocke: 0.07, h: 0.95 };
    }
    const R = 0.225 * k * (w ? 1.1 : 1), L = 0.6 * k * (w ? 0.95 : 1);
    kessel(R, L, laengsX(0, 0, 0)); for (const u of st > 1 ? [-0.02, 0.13] : [0.05]) B.add(wulst(R * 1.0, 0.022, 26), K.l, T(u * k, 0, 0, 0, 0, H), LACK);
    if (w === 'a') { // Erschütterer: wuchtiger Kragen mit Rammzähnen und Druckkolben
      rundum(st > 3 ? 8 : 6, 0, (a, c, s) => B.add(box(0.14, 0.09, 0.09, 0.02), GOLD, T(L * 0.5, R * 1.16 * c, R * 1.16 * s, a, 0, 0), ME));
      for (const s of [-1, 1]) { B.add(cyl(0.05, 0.42, 0.012, 12, null, true), STAHL, laengsX(-0.2, 0.06, s * R * 1.18), ME); if (st > 3) B.licht(reif(0.056, 0.012, 14), T(0.0, 0.06, s * R * 1.18, 0, 0, H), K.g); }
    }
    return { y, R: 0.5, muzzle: ['waffe', L * 0.6, 0, 0], ruck: 0.12, hocke: 0.09, h: 0.95 };
  };

  /* Kryoturm (Kennung anker): eisweiß, Sockel aus Eisschollen, hoher Kristall zwischen Kühlrippen */
  BAU.anker = (B, st, w) => {
    const K = PAL.anker, y = 0.16, k = [0, 0.92, 1.04, 1.1, 1.22][st], EIS = '#BFEBFF', kr = { gloss: 1, edge: 1 };
    B.add(prism(6, 0.44, 0.12, 0.03), K.d, null, MATT); B.add(prism(6, 0.34, 0.07, 0.02), K.h, T(0, 0.12, 0), LACK);
    rundum(6, 0.2, (a, c, s, i) => B.add(lathe([[0.075, 0], [0.06, 0.07 + 0.05 * (i % 2), 'w'], [0, 0.17 + 0.09 * (i % 3)]], 5, { flat: true }), EIS, T(0.4 * c, 0, 0.4 * s, 0.25 * s, i, -0.25 * c), kr));
    B.bone('kopf', 'basis', [0, y, 0]);
    const kristall = (r, h, tf, f) => B.add(lathe([[r * 0.55, 0], [r, h * 0.3, 'w'], [r * 0.98, h * 0.34], [r * 0.72, h * 0.72, 'w'], [r * 0.66, h * 0.75], [0, h]], 6, { flat: true }), f || EIS, tf, kr);
    const rippe = (a, hoch) => { B.push(T(0, 0, 0, 0, -a, 0)); B.add(plate([[0.24, 0], [0.38, 0.02], [0.4, 0.2], [0.32, hoch], [0.26, hoch * 0.98], [0.29, 0.22]], 0.09, 0.022), K.h, null, LACK); B.licht(box(0.018, hoch * 0.4, 0.035, 0), T(0.392, 0.2, 0, 0, 0, 0.12), K.g); B.pop(); };
    if (w === 'a') { // Singularität: Eiskern in einem Käfig aus großen Hörnern
      rundum(st > 3 ? 6 : 5, 0, a => { B.push(T(0, 0, 0, 0, -a, 0)); B.add(sweep(kurve([[0.3, 0, 0], [0.44, 0.24, 0], [0.36, 0.52, 0], [0.13, 0.7 * k, 0]], 10), rund(0.055, 6), { rad: t => 1.15 - 0.9 * t }), K.h, null, LACK); B.pop(); });
      B.bone('kern', 'kopf', [0, 0.36, 0]); B.add(sphere(0.17, 20, 13), '#123A5A', null, { gloss: 1 }); B.licht(okta(0.09, 0.13, 6), T(0, 0.0, 0), K.g, 1);
      B.bone('ring1', 'kern'); B.licht(reif(0.25, 0.018, 30), null, K.g); if (st > 3) { B.bone('ring2', 'kern'); B.licht(reif(0.2, 0.013, 28), null, '#FFFFFF'); }
    } else if (w === 'b') { // Repulsor: breite Schallteller übereinander
      B.add(cyl(0.12, 0.62 * k, 0.02, 14), K.d, null, LACK);
      for (let i = 0; i < (st > 3 ? 4 : 3); i++) { const r = 0.4 - i * 0.075; B.add(lathe([[0.1, 0], [r, 0.05, 'w'], [r + 0.015, 0.075, 'w'], [r - 0.02, 0.09], [0.1, 0.06]], 26), i % 2 ? EIS : K.h, T(0, 0.08 + i * 0.16, 0), LACK); B.licht(reif(r * 0.72, 0.012, 26), T(0, 0.155 + i * 0.16, 0), K.g); }
      B.bone('kern', 'kopf', [0, 0.72 * k, 0]); B.add(okta(0.13, 0.17, 6), EIS, null, kr); B.licht(okta(0.06, 0.09, 6), T(0, 0.13, 0), '#FFFFFF');
    } else {
      rundum(3, 0.5, a => rippe(a, 0.46 * k)); if (st > 1) rundum(3, 0.5 + PI / 3, (a, c, s) => kristall(0.075, 0.34, T(0.2 * c, 0.0, 0.2 * s, 0.3 * s, 0, -0.3 * c)));
      B.bone('kern', 'kopf', [0, 0.02, 0]); kristall(0.18 * k, 0.86 * k); B.licht(okta(0.06, 0.2, 4), T(0, 0.34, 0), K.g, 0.6);
    }
    return { y, R: 0.48, muzzle: ['kern', 0, 0.2, 0], dreht: false, h: 1.0 * k, anim(s, c, t) { const b = s.b.kern; b.rotation.y = t * (w ? 0.8 : 0.25); if (w) b.position.y = (w === 'a' ? 0.36 : 0.72 * k) + 0.025 * sin(t * 2) + c.k * 0.06; b.scale.setScalar(1 + 0.025 * sin(t * 2.4) + c.k * 0.2); if (s.b.ring1) s.b.ring1.rotation.set(0.5 + 0.3 * sin(t * 0.9), t * 1.4, 0.4 * cos(t * 0.7)); if (s.b.ring2) s.b.ring2.rotation.set(1.3 + 0.4 * sin(t * 0.6), -t * 2, 0.8); } };
  };

  /* Novaring: gelb, flach und breit, großes Schwungrad */
  BAU.nova = (B, st, w) => {
    const K = PAL.nova, y = 0.12, R = [0, 0.38, 0.41, 0.44, 0.47][st], n = w === 'b' ? (st > 3 ? 12 : 9) : st > 1 ? 6 : 5;
    B.add(cyl(0.4, 0.09, 0.025, 30), K.d, null, MATT); B.add(wulst(0.36, 0.035, 30), STAHL, T(0, 0.095, 0), ME);
    B.bone('kopf', 'basis', [0, y, 0]); B.add(lathe([[0.2, 0], [0.13, 0.08], [0.12, 0.2, 'w'], [0.16, 0.24], [0.16, 0.28, 'w'], [0.13, 0.31], [0, 0.31]], 20), EISEN, null, ME);
    B.bone('ring1', 'kopf', [0, 0.17, 0]);
    B.add(lathe([[R - 0.1, -0.05], [R - 0.01, -0.06, 'w'], [R + 0.02, -0.03], [R + 0.02, 0.03, 'w'], [R - 0.01, 0.06], [R - 0.1, 0.05, 'w'], [R - 0.12, 0.03], [R - 0.12, -0.03, 'w'], [R - 0.1, -0.05]], 36), K.h, null, LACK);
    for (let i = 0; i < n; i++) { const a = i * TAU / n; B.push(T(0, 0, 0, 0, -a, 0));
      if (w === 'b') { B.add(plate([[R - 0.02, -0.07], [R + 0.17, 0.07], [R - 0.02, 0.08]], 0.05, 0.014), STAHL, T(0, 0, 0, H, 0, 0), ME); if (i % 3 === 0) B.add(box(R - 0.1, 0.05, 0.08, 0.016), K.d, T((R - 0.1) / 2 + 0.05, 0, 0), LACK); }
      else { B.add(box(R - 0.08, 0.05, 0.085, 0.018), i % 2 ? K.l : K.d, T((R - 0.08) / 2 + 0.04, 0, 0), LACK); B.licht(box(0.075, 0.075, 0.12, 0.016), T(R + 0.005, 0.02, 0), K.g); }
      B.pop(); }
    B.on('kopf'); B.add(dome(0.15, 0.12, 20, 6), K.h, T(0, 0.29, 0), LACK); B.licht(sphere(0.06, 14, 9), T(0, 0.42, 0), K.g);
    if (w === 'a') { B.bone('ring2', 'kopf', [0, 0.42, 0]); B.add(wulst(0.3, 0.032, 30), K.l, null, LACK); rundum(3, 0, (a, c, s) => B.licht(sphere(0.055, 10, 7), T(0.3 * c, 0, 0.3 * s), K.g)); if (st > 3) { B.bone('ring3', 'kopf', [0, 0.42, 0]); B.licht(reif(0.4, 0.016, 34), null, '#FFFFFF', 0.9); } }
    return { y, R: 0.46, muzzle: ['kopf', 0, 0.3, 0], dreht: false, h: 0.65, anim(s, c, t, dt) { s.spin = max(0, s.spin - dt * 0.9); if (c.neu) s.spin = 1; s.w = (s.w || 0) + dt * (0.8 + 15 * min(1, s.spin * 1.4)); s.b.ring1.rotation.y = -s.w; s.b.ring1.position.y = 0.17 + 0.012 * sin(t * 2.4) + 0.04 * min(1, s.spin * 1.4); if (s.b.ring2) s.b.ring2.rotation.set(0.35 * sin(t * 1.3), s.w * 0.6, 0.35 * cos(t)); if (s.b.ring3) s.b.ring3.rotation.set(0.6 * cos(t * 1.1), -s.w * 0.5, 0.6 * sin(t)); } };
  };

  /* Teslaspule: violett mit Kupfer, gestufte Isolatoren, hoch, große Kugel */
  BAU.tesla = (B, st, w) => {
    const K = PAL.tesla, y = 0.18, hoch = [0, 0.42, 0.54, 0.6, 0.68][st];
    B.add(cyl(0.42, 0.09, 0.025, 8), K.d, null, MATT); B.add(cyl(0.34, 0.09, 0.03, 26), K.h, T(0, 0.09, 0), LACK);
    rundum(4, PI / 4, (a, c, s) => { B.add(cyl(0.055, 0.13, 0.015, 10), KUPFER, T(0.37 * c, 0.07, 0.37 * s), ME); B.licht(sphere(0.03, 8, 6), T(0.37 * c, 0.22, 0.37 * s), K.g); });
    B.bone('kopf', 'basis', [0, y, 0]);
    const spule = (r, h, m) => { B.add(cyl(r * 0.62, h, 0.02, 18, r * 0.45), K.d, null, LACK); for (let i = 0; i < m; i++) { const u = (i + 0.6) / m; B.add(torus(r * (0.92 - 0.34 * u), r * 0.13, 18, 5), i % 2 ? K.h : KUPFER, T(0, h * u * 0.94, 0), i % 2 ? LACK : ME); } };
    if (w === 'a') { rundum(3, H, (a, c, s) => { B.push(T(0.23 * c, 0, 0.23 * s)); spule(0.15, hoch * 0.62, 4); B.licht(sphere(0.075, 14, 9), T(0, hoch * 0.62 + 0.06, 0), K.g); B.pop(); }); }
    spule(w === 'b' ? 0.29 : 0.24, hoch, st + 3);
    B.bone('kugel', 'kopf', [0, hoch + 0.12, 0]); const r = [0, 0.13, 0.155, 0.17, 0.2][st];
    B.add(sphere(r, 24, 15), K.l, null, { gloss: 1, metal: 0.5 }); B.licht(reif(r * 1.02, 0.02, 26), null, K.g);
    if (w === 'b') { B.on('kopf'); rundum(4, PI / 4, a => { B.push(T(0, hoch - 0.02, 0, 0, -a, 0)); B.add(sweep(kurve([[0.12, -0.12, 0], [0.34, -0.04, 0], [0.36, 0.2, 0], [0.22, 0.32, 0]], 9), rund(0.042, 6), { rad: t => 1.1 - 0.75 * t }), STAHL, null, ME); B.licht(sphere(0.03, 8, 6), T(0.215, 0.33, 0), K.g); B.pop(); }); }
    else if (st > 1) B.add(lathe([[r * 0.9, 0], [r * 1.75, 0.03, 'w'], [r * 1.8, 0.05, 'w'], [r * 1.6, 0.06], [r * 0.8, 0.05]], 26), KUPFER, T(0, -r * 0.85, 0), ME);
    return { y, R: 0.46, muzzle: ['kugel', 0, 0, 0], dreht: false, h: hoch + 0.5, anim(s, c, t) { const lad = c.P ? clamp(s.tau / c.P, 0, 1) : 0.4; s.b.kugel.scale.setScalar(1 + 0.03 * sin(t * 9) + c.k * 0.35); s.b.kugel.rotation.set(0.3, t * 1.5, 0.2); s.u.uGlow.value = 0.65 + 0.5 * lad + c.k * 0.6; } };
  };

  /* Prismenlaser: rubinrot, Dreibein, langes Teleskop auf Gabel */
  BAU.laser = (B, st, w) => {
    const K = PAL.laser, y = 0.3, k = [0, 0.95, 1.06, 1.1, 1.2][st];
    rundum(3, H, (a, c, s) => { B.push(T(0, 0, 0, 0, -a, 0)); B.add(plate([[0.08, 0.3], [0.14, 0.32], [0.48, 0.07], [0.53, 0], [0.38, 0]], 0.1, 0.024), K.d, null, LACK); B.add(cyl(0.085, 0.045, 0.015, 12), STAHL, T(0.46, 0, 0), ME); B.pop(); });
    B.add(cyl(0.17, 0.2, 0.03, 18), EISEN, T(0, 0.1, 0), ME);
    B.bone('kopf', 'basis', [0, y, 0]); B.add(cyl(0.19, 0.06, 0.018, 20), K.l, null, LACK);
    for (const s of [-1, 1]) B.add(plate([[-0.09, 0], [0.09, 0], [0.07, 0.32], [-0.07, 0.32]], 0.065, 0.02), K.h, T(0, 0.03, s * 0.2), LACK);
    B.bone('waffe', 'kopf', [0, 0.28, 0]);
    if (w === 'b') { // Spektrum: Facettenkugel mit fünf Linsen
      B.add(sphere(0.2 * k, 9, 6, { flat: true }), K.l, null, { gloss: 1, edge: 1 }); const F5 = ['#FF6B6B', '#FFD166', '#7DFF9B', '#6CC8FF', '#D08CFF'];
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.62; B.push(T(0, 0, 0, 0, -a, 0)); B.add(lauf(0.062, 0.2), STAHL, laengsX(0.13 * k, 0.02, 0), ME); B.licht(sphere(0.05, 12, 8), T(0.33 * k, 0.02, 0), F5[i]); B.pop(); }
      if (st > 3) { B.bone('linse', 'waffe', [0, 0.05, 0]); B.licht(reif(0.33, 0.016, 32), null, '#FFFFFF', 0.9); }
      return { y, R: 0.5, muzzle: ['waffe', 0.36, 0.02, 0], h: 0.95, anim(s, c, t) { s.u.uGlow.value = 0.8 + 0.5 * c.heat; if (s.b.linse) s.b.linse.rotation.set(0.5 * sin(t), t, 0.4); } };
    }
    const L = 0.34 * k, R = 0.135 * k * (w ? 1.2 : 1);
    B.add(lathe([[0, -L], [R * 0.8, -L * 0.98, 'w'], [R * 0.9, -L * 0.9], [R * 0.9, -L * 0.2, 'w'], [R * 1.12, -L * 0.14, 'w'], [R * 1.12, L * 0.3, 'w'], [R * 0.95, L * 0.36], [R * 0.95, L * 0.7]], 22), K.h, laengsX(0, 0, 0), LACK);
    for (const u of [-0.7, -0.45]) B.add(wulst(R * 0.93, 0.018, 22), K.l, T(L * u, 0, 0, 0, 0, H), LACK);
    B.add(box(0.2, 0.05, 0.05, 0.014), EISEN, T(-0.05, R * 1.3, 0), ME); if (st > 1) { B.add(cyl(0.05, 0.24, 0.012, 12, null, true), K.d, laengsX(-0.14, R * 1.42, 0), LACK); B.licht(cyl(0.035, 0.01, 0, 10), laengsX(0.1, R * 1.42, 0), K.g); }
    B.bone('tubus', 'waffe', [L * 0.6, 0, 0]); const L2 = w ? 0.3 : 0.24;
    B.add(lathe([[R * 0.78, -0.1], [R * 0.78, L2 * 0.7, 'w'], [R * 1.05, L2 * 0.78, 'w'], [R * 1.05, L2, 'w'], [R * 0.85, L2], [R * 0.8, L2 * 0.8], [0, L2 * 0.8]], 22), STAHL, laengsX(0, 0, 0), ME); B.licht(dome(R * 0.8, 0.05, 18, 5), laengsX(L2 * 0.8, 0, 0), K.g);
    if (w === 'a') { B.bone('linse', 'waffe', [L * 0.6 + L2 + 0.12, 0, 0]); B.add(wulst(R * 1.15, 0.026, 28), GOLD, T(0, 0, 0, 0, 0, H), ME); B.licht(sphere(R * 0.95, 16, 9), T(0, 0, 0, 0, 0, 0, [0.22, 1, 1]), K.l, 0.75); B.on('waffe'); for (const s of [-1, 1]) B.add(box(0.36, 0.03, 0.03, 0.008), EISEN, T(L * 0.6 + 0.18, 0, s * R * 1.15), ME); if (st > 3) for (const s of [-1, 1]) B.add(plate([[-0.2, 0], [0.08, 0], [0.0, 0.16], [-0.24, 0.2]], 0.035, 0.01), K.l, T(-0.05, R * 0.7, s * R * 0.7, s * 0.6, 0, 0), LACK); }
    return { y, R: 0.5, muzzle: ['waffe', L * 0.6 + L2 + (w ? 0.16 : 0), 0, 0], h: 0.95, anim(s, c) { s.aus = lerp(s.aus || 0, c.heat > 0.02 ? 1 : 0, 0.12); s.b.tubus.position.x = L * 0.6 - 0.1 + 0.1 * s.aus; s.u.uGlow.value = 0.7 + 0.6 * c.heat; if (s.b.linse) s.b.linse.scale.setScalar(1 + 0.12 * c.heat); } };
  };

  /* Torpedowerfer: olivgrün, breiter Kettensockel mit Warnstreifen, kantiger Kasten mit Startrohren */
  const GEFECHT = '#E8502E';
  BAU.rakete = (B, st, w) => {
    const K = PAL.rakete, y = 0.22;
    for (const s of [-1, 1]) { B.add(plate([[-0.36, 0], [0.36, 0], [0.46, 0.09], [0.38, 0.18], [-0.38, 0.18], [-0.46, 0.09]], 0.2, 0.03), GUMMI, T(0, 0, s * 0.33), MATT); for (const x of [-0.26, 0, 0.26]) B.add(cyl(0.065, 0.02, 0.008, 12), STAHL, T(x, 0.09, s * 0.43, s * H, 0, 0), ME); }
    B.add(box(0.8, 0.13, 0.5, 0.03), K.d, T(0, 0.13, 0), MATT); for (let i = 0; i < 4; i++) B.add(plate([[0, 0], [0.06, 0], [0.11, 0.09], [0.05, 0.09]], 0.012, 0), i % 2 ? '#1E2016' : GOLD, T(-0.17 + i * 0.09, 0.09, 0.256), MATT);
    B.bone('kopf', 'basis', [0, y, 0]); B.add(cyl(0.22, 0.05, 0.015, 20), STAHL, null, ME);
    if (w === 'b') { // Sternenbrecher: eine riesige Rakete steht auf dem Tisch
      const q = st > 3 ? 1.12 : 1; for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; B.add(plate([[0.19, 0], [0.33, 0], [0.25, 0.44], [0.2, 0.46]], 0.075, 0.02), K.h, T(0, 0.02, 0, 0, -a, 0), LACK); }
      if (st > 3) B.add(wulst(0.225, 0.028, 26), GOLD, T(0, 0.34, 0), ME);
      B.bone('ladung', 'kopf', [0, 0.1, 0]); torpedo(B, 0.15 * q, 0.86 * q, WEISS);
      return { y, R: 0.5, muzzle: ['ladung', 0, 0.6, 0], dreht: false, h: 1.15, anim(s, c) { const g = step01((c.P || 6) * 0.35, (c.P || 6) * 0.7, s.tau); s.b.ladung.scale.setScalar(max(0.01, g)); s.b.ladung.position.y = 0.1 - 0.3 * (1 - g); } };
    }
    for (const s of [-1, 1]) B.add(plate([[-0.14, 0], [0.1, 0], [0.05, 0.26], [-0.09, 0.26]], 0.06, 0.016), K.d, T(-0.02, 0.03, s * 0.26), LACK);
    B.bone('waffe', 'kopf', [0, 0.27, 0], [0, 0, 0.5]);
    const [a, b, r] = w === 'a' ? [2, 2, 0.115] : st === 1 ? [2, 1, 0.095] : [2, 2, 0.085], bw = a * r * 2.25 + 0.06, bh = b * r * 2.25 + 0.06;
    B.add(box(0.5, bh, bw, 0.035), K.h, null, LACK); B.add(box(0.1, bh + 0.05, bw + 0.05, 0.02), K.l, T(-0.12, 0, 0), LACK); B.add(box(0.08, bh * 0.7, bw * 0.7, 0.02), DUNKEL, T(-0.27, 0, 0), MATT);
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const Y = (j - (b - 1) / 2) * r * 2.25, Z = (i - (a - 1) / 2) * r * 2.25; B.add(lathe([[r * 0.98, 0], [r * 0.98, 0.03, 'w'], [r * 0.8, 0.035], [r * 0.78, 0.005], [0, 0.005]], 16), DUNKEL, laengsX(0.248, Y, Z), LACK); B.add(lathe([[r * 0.66, 0], [r * 0.6, 0.05], [r * 0.36, 0.11], [0, 0.15]], 14), GEFECHT, laengsX(0.24, Y, Z), LACK); }
    B.bone('klappe', 'waffe', [0.25, bh / 2, 0]); B.add(box(0.2, 0.03, bw, 0.01), K.l, T(0.09, 0.01, 0), LACK);
    if (w === 'a') { B.on('waffe'); for (const s of [-1, 1]) B.add(cyl(0.06, 0.4, 0.015, 12, null, true), GEFECHT, laengsX(-0.2, bh / 2 + 0.06, s * 0.13), LACK); if (st > 3) for (const s of [-1, 1]) { B.add(box(0.34, bh * 0.6, 0.06, 0.02), GOLD, T(0, 0, s * (bw / 2 + 0.03)), ME); } }
    return { y, R: 0.5, muzzle: ['waffe', 0.36, 0, 0], ruck: 0.1, h: 0.95, anim(s, c) { const auf = 1 - step01(0.25, 0.7, s.tau); s.b.klappe.rotation.z = 0.25 + 1.5 * auf; } };
  };
  function torpedo(B, r, l, farbe) {
    B.add(lathe([[r * 0.7, 0], [r, l * 0.08], [r, l * 0.6, 'w'], [r * 1.05, l * 0.62, 'w'], [r * 1.05, l * 0.66, 'w'], [r, l * 0.68]], 18), farbe || WEISS, null, LACK); B.add(lathe([[r, l * 0.68], [r * 0.82, l * 0.82], [r * 0.45, l * 0.94], [0, l]], 18), GEFECHT, null, LACK); B.licht(cyl(r * 0.6, 0.012, 0, 12), T(0, -0.012, 0), '#FFD34D');
    for (let i = 0; i < 4; i++) B.add(plate([[r * 0.8, l * 0.3], [r * 2, 0], [r * 2, l * 0.1], [r * 0.9, l * 0.42]].reverse(), max(0.02, r * 0.2), 0.005), GEFECHT, T(0, 0, 0, 0, i * H, 0), LACK);
  }

  /* Feldrelais: türkis, achteckiger Betonfuß mit Kabeln, große weiße Schüssel */
  BAU.relais = (B, st, w) => {
    const K = PAL.relais, y = 0.18, k = [0, 1, 1.12, 1.16, 1.28][st];
    B.add(prism(8, 0.42, 0.11, 0.03), '#7F8A95', null, MATT); B.add(prism(8, 0.3, 0.08, 0.02), K.h, T(0, 0.11, 0), LACK);
    rundum(4, 0, a => { B.push(T(0, 0, 0, 0, -a, 0)); B.add(sweep(kurve([[0.24, 0.17, 0], [0.38, 0.17, 0.02], [0.47, 0.03, 0.05]], 7), rund(0.026, 5)), DUNKEL, null, MATT); B.pop(); });
    B.bone('kopf', 'basis', [0, y, 0]); B.add(cyl(0.12, 0.34 * k, 0.02, 14, 0.07), K.d, null, LACK); B.licht(reif(0.115, 0.014, 20), T(0, 0.1, 0), K.g);
    B.bone('schirm', 'kopf', [0, 0.38 * k, 0]);
    const schale = R => { B.add(lathe([[0.04, -0.03], [R * 0.6, 0.02], [R * 0.96, 0.15, 'w'], [R, 0.18, 'w'], [R * 0.96, 0.19], [R * 0.6, 0.065], [0, 0.03]], 28), WEISS, null, LACK); B.add(wulst(R * 0.985, 0.022, 32), K.h, T(0, 0.18, 0), LACK); rundum(3, 0.5, (a, c, s) => B.add(sweep([[R * 0.8 * c, 0.12, R * 0.8 * s], [0.03 * c, 0.32, 0.03 * s]], rund(0.012, 4)), EISEN, null, ME)); B.licht(sphere(0.05, 12, 8), T(0, 0.33, 0), K.g); };
    if (w === 'b') { // Sammelfeld: Trichter mit schwebendem Energiekristall
      const R = 0.36 * (st > 3 ? 1.1 : 1); B.add(lathe([[0.08, -0.06], [0.16, 0.02], [R, 0.2, 'w'], [R + 0.02, 0.24, 'w'], [R - 0.04, 0.24], [0.13, 0.06], [0, 0.05]], 8, { flat: true }), K.h, null, LACK); B.bone('kern', 'schirm', [0, 0.28, 0]); B.licht(okta(0.11, 0.18, 6), null, K.g, 0.95); B.add(wulst(0.17, 0.018, 24), GOLD, null, ME); if (st > 3) rundum(3, 0, (a, c, s) => B.licht(okta(0.04, 0.07), T(0.26 * c, 0.02, 0.26 * s), '#FFF2A8'));
    } else if (w === 'a') { for (const s of st > 3 ? [0, 1, 2] : [0, 1]) { B.push(T(0, st > 3 && s === 2 ? 0.14 : 0, 0, 0, s * (st > 3 ? TAU / 3 : PI), 0)); B.push(T(0.13, 0.02, 0, 0, 0, -0.85)); schale(0.26); B.pop(); B.pop(); } B.add(sphere(0.1, 14, 9), K.d, null, LACK); }
    else { B.push(T(0.02, 0.0, 0, 0, 0, -0.62)); schale(0.34 * k); B.pop(); }
    return { y, R: 0.46, muzzle: ['schirm', 0, 0.1, 0], dreht: false, h: 0.95 * k, anim(s, c, t) { s.b.schirm.rotation.y = t * (w === 'a' ? 1.5 : 0.8); if (s.b.kern) { s.b.kern.position.y = 0.28 + 0.03 * sin(t * 2); s.b.kern.rotation.y = -t * 2; } } };
  };

  /* Sonnenbrenner: glutrot, runder Kesselfuß, zwei Brennstofftanks im Rücken, dickes Flammrohr. a = Drachenkopf mit Zähnen, b = lange blaue Schweißlanze */
  BAU.brenner = (B, st, w) => {
    const K = PAL.brenner, y = 0.2, k = [0, 1, 1.1, 1.16, 1.26][st], blau = w === 'b', G = blau ? '#8FD4FF' : K.g;
    B.add(cyl(0.44, 0.1, 0.03, 28), K.d, null, MATT); B.add(lathe([[0.4, 0.09], [0.36, 0.17], [0.27, 0.2, 'w'], [0, 0.2]], 26), K.h, null, LACK); rundum(6, 0, (a, c, s) => B.licht(box(0.02, 0.035, 0.1, 0.004), T(0.372 * c, 0.14, 0.372 * s, 0, -a, -0.4), G));
    B.bone('kopf', 'basis', [0, y, 0]); B.add(cyl(0.2, 0.06, 0.018, 22), STAHL, null, ME);
    for (const s of [-1, 1]) { const r = 0.115 * k; B.add(lathe([[0, 0], [r * 0.7, 0.01], [r, 0.07], [r, 0.33 * k, 'w'], [r * 0.7, 0.4 * k], [r * 0.3, 0.42 * k, 'w'], [r * 0.3, 0.45 * k], [0, 0.45 * k]], 18), st > 2 ? GOLD : K.l, T(-0.2, 0.05, s * 0.145 * k), st > 2 ? ME : LACK); B.add(wulst(r * 1.02, 0.016, 20), K.d, T(-0.2, 0.17, s * 0.145 * k), LACK); B.add(wulst(r * 1.02, 0.016, 20), K.d, T(-0.2, 0.05 + 0.27 * k, s * 0.145 * k), LACK); }
    for (const s of [-1, 1]) B.add(plate([[-0.1, 0], [0.12, 0], [0.07, 0.24 * k], [-0.06, 0.24 * k]], 0.06, 0.018), K.d, T(0.04, 0.04, s * 0.19), LACK);
    B.bone('waffe', 'kopf', [0.04, 0.27 * k, 0], [0, 0, -0.12]);
    if (blau) { // Weißglut: schlanke Lanze mit Kühlringen
      const L = 0.62 * (st > 3 ? 1.14 : 1); B.add(lathe([[0, -0.2], [0.12, -0.18], [0.15, -0.06], [0.14, 0.1, 'w'], [0.085, 0.16], [0.07, L - 0.08, 'w'], [0.1, L - 0.05, 'w'], [0.085, L], [0.05, L], [0.045, L - 0.06], [0, L - 0.06]], 20), K.h, laengsX(0, 0, 0), LACK);
      for (let i = 0; i < (st > 3 ? 6 : 4); i++) B.add(lathe([[0.075, 0], [0.13 - i * 0.008, 0.004], [0.13 - i * 0.008, 0.02], [0.075, 0.024]], 20), i % 2 ? GOLD : STAHL, laengsX(0.2 + i * 0.062, 0, 0), ME); B.licht(cyl(0.05, 0.014, 0, 14), laengsX(L - 0.055, 0, 0), '#D8F2FF'); B.licht(reif(0.155, 0.014, 26), T(0.02, 0, 0, 0, 0, H), G);
      return { y, R: 0.48, muzzle: ['waffe', L + 0.02, 0, 0], ruck: 0, h: 0.92, anim(s, c, t) { s.u.uGlow.value = 0.85 + 0.25 * sin(t * 7); } };
    }
    if (w === 'a') { // Drachenatem: Kopf mit Ober- und Unterkiefer
      const q = st > 3 ? 1.14 : 1; B.add(lathe([[0, -0.22], [0.15, -0.2], [0.19, -0.05], [0.18, 0.12, 'w'], [0.13, 0.17], [0.11, 0.24], [0.06, 0.24], [0, 0.2]], 20), K.h, laengsX(0, 0, 0), LACK); B.licht(cyl(0.09, 0.02, 0, 16), laengsX(0.2, 0, 0), G);
      const kiefer = (h, l) => { B.add(plate([[-0.04, 0], [l, 0.0], [l * 0.92, h * 0.55], [l * 0.35, h], [-0.04, h * 0.95]], 0.23 * q, 0.03), K.h, null, LACK); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.add(lathe([[0.022, 0], [0, 0.075]], 5, { flat: true }), KNOCHEN, T(l * (0.45 + 0.23 * i), 0.004, s * 0.088 * q, PI, 0, 0), LACK); };
      B.bone('oben', 'waffe', [0.1, 0.07, 0]); kiefer(0.13, 0.36 * q); for (const s of [-1, 1]) { B.licht(sphere(0.028, 9, 7), T(0.1, 0.115, s * 0.095 * q), '#FFF0A0'); B.add(sweep(kurve([[-0.02, 0.1, s * 0.09], [-0.18, 0.2, s * 0.13], [-0.3, 0.32, s * 0.12]], 8), rund(0.034, 6), { rad: u => 1.15 - 0.95 * u }), GOLD, null, ME); }
      B.bone('unten', 'waffe', [0.1, -0.07, 0]); B.push(T(0, 0, 0, PI, 0, 0)); kiefer(0.08, 0.32 * q); B.pop();
      return { y, R: 0.48, muzzle: ['waffe', 0.34 * q, 0, 0], ruck: 0, h: 0.98, anim(s, c, t) { s.auf = lerp(s.auf || 0, c.glut || 0, 0.18); s.b.oben.rotation.z = 0.12 + 0.36 * s.auf + 0.02 * sin(t * 31) * s.auf; s.b.unten.rotation.z = -0.1 - 0.3 * s.auf; s.u.uGlow.value = 0.75 + 0.5 * s.auf; } };
    }
    const L = 0.42 * k; B.add(lathe([[0, -0.2], [0.13 * k, -0.18], [0.165 * k, -0.05], [0.16 * k, 0.06, 'w'], [0.1 * k, 0.12], [0.09 * k, L - 0.13, 'w'], [0.17 * k, L - 0.02, 'w'], [0.175 * k, L, 'w'], [0.15 * k, L], [0.07 * k, L - 0.12], [0, L - 0.12]], 22), K.h, laengsX(0, 0, 0), LACK); B.licht(cyl(0.07 * k, 0.016, 0, 16), laengsX(L - 0.115, 0, 0), G); B.add(wulst(0.17 * k, 0.018, 24), STAHL, T(L - 0.01, 0, 0, 0, 0, H), ME);
    if (st > 1) for (const s of [-1, 1]) B.add(cyl(0.024, L * 0.8, 0.006, 8), KUPFER, laengsX(0.02, 0.09 * k, s * 0.075), ME);
    return { y, R: 0.48, muzzle: ['waffe', L, 0, 0], ruck: 0, h: 0.9, anim(s, c, t) { s.u.uGlow.value = 0.75 + 0.5 * (c.glut || 0) + 0.06 * sin(t * 19); } };
  };

  /* Drohnenhangar: weiß und grün, Landedeck mit Leitlinien, offene Halle, kleiner Tower. a = zwei Decks übereinander, b = Startschienen */
  BAU.hangar = (B, st, w) => {
    const K = PAL.hangar, y = 0.3, k = [0, 1, 1.05, 1.1, 1.16][st];
    B.add(prism(6, 0.45, 0.07, 0.02), K.d, null, MATT); B.add(box(0.5, 0.2, 0.56, 0.035), K.h, T(-0.06, 0.06, 0), LACK); B.add(box(0.03, 0.13, 0.4, 0.008), DUNKEL, T(0.195, 0.085, 0), MATT); B.licht(box(0.012, 0.014, 0.38, 0.003), T(0.213, 0.215, 0), K.g); for (const s of [-1, 1]) { B.add(box(0.3, 0.05, 0.035, 0.01), K.l, T(-0.05, 0.15, s * 0.285), LACK); B.add(plate([[-0.2, 0], [0.3, 0], [0.2, 0.05], [-0.2, 0.05]], 0.05, 0.012), K.d, T(0.04, 0.07, s * 0.33), LACK); }
    const deck = (h, r) => { B.push(T(0.03, h, 0)); B.add(prism(6, r, 0.045, 0.014), EISEN, null, ME); B.add(prism(6, r * 0.93, 0.012, 0.003), '#5B6779', T(0, 0.042, 0), MATT); B.licht(reif(r * 0.56, 0.012, 34), T(0, 0.056, 0), K.g); for (const s of [-1, 1]) B.add(box(0.045, 0.008, r * 0.5, 0.002), WEISS, T(s * r * 0.17, 0.052, 0), MATT); B.add(box(r * 0.34, 0.008, 0.045, 0.002), WEISS, T(0, 0.052, 0), MATT); rundum(6, 0, (a, c, s) => B.licht(sphere(0.02, 8, 6), T(r * 0.9 * c, 0.06, r * 0.9 * s), '#FFFFFF')); B.pop(); };
    B.bone('kopf', 'basis', [0, y, 0]); deck(-0.03, 0.39 * k);
    if (w === 'a') { rundum(3, 0.5, (a, c, s) => B.add(cyl(0.024, 0.2, 0.005, 8), STAHL, T(0.03 + 0.25 * c, 0, 0.25 * s), ME)); deck(0.19, 0.3 * k); if (st > 3) { rundum(3, 1.5, (a, c, s) => B.add(cyl(0.02, 0.17, 0.005, 8), GOLD, T(0.03 + 0.17 * c, 0.22, 0.17 * s), ME)); deck(0.38, 0.22 * k); } }
    if (w === 'b') for (const s of [-1, 1]) { B.push(T(0.05, 0.03, s * 0.2, 0, -s * 0.16, 0.16)); B.add(box(0.62, 0.035, 0.09, 0.012), K.d, null, LACK); for (const q of [-1, 1]) B.add(box(0.6, 0.025, 0.016, 0.004), st > 3 ? GOLD : STAHL, T(0, 0.035, q * 0.034), ME); for (let i = 0; i < 4; i++) B.licht(box(0.05, 0.008, 0.02, 0.002), T(-0.2 + i * 0.14, 0.038, 0), '#FFC46B'); B.pop(); }
    // Tower mit drehendem Radar
    B.push(T(-0.27, -0.24, -0.24)); B.add(cyl(0.05, 0.46 + 0.05 * st, 0.01, 10, 0.036), K.h, null, LACK); B.add(prism(8, 0.1, 0.09, 0.02), K.d, T(0, 0.45 + 0.05 * st, 0), LACK); B.licht(lathe([[0.094, 0], [0.105, 0.045], [0.094, 0.05]], 8, { flat: true }), T(0, 0.475 + 0.05 * st, 0), '#BFF7FF'); B.add(cyl(0.09, 0.02, 0.006, 12), K.l, T(0, 0.54 + 0.05 * st, 0), LACK); B.pop();
    B.bone('radar', 'kopf', [-0.27, 0.33 + 0.05 * st, -0.24]); B.add(cyl(0.012, 0.06, 0, 6), STAHL, null, ME); B.add(box(0.03, 0.05, 0.2, 0.01), WEISS, T(0, 0.08, 0), LACK); B.licht(box(0.006, 0.02, 0.16, 0.002), T(0.018, 0.08, 0), K.g);
    return { y, R: 0.47, muzzle: ['kopf', 0.03, 0.1, 0], dreht: false, h: 0.75, anim(s, c, t) { s.b.radar.rotation.y = t * 2.2; } };
  };

  /* Minenleger: anthrazit und warngelb, flache Lafette, Trommel voller Minen, kurzes Wurfrohr. a = zwei Trommeln, b = Spulenrohr mit Blitzen */
  BAU.miner = (B, st, w) => {
    const K = PAL.miner, y = 0.17, k = [0, 1, 1.08, 1.12, 1.2][st], G = w === 'b' ? '#8FD8FF' : K.g;
    B.add(prism(8, 0.45, 0.08, 0.025), K.d, null, MATT); B.add(prism(8, 0.36, 0.1, 0.03), K.h, T(0, 0.07, 0), LACK); rundum(4, PI / 4, (a, c, s) => { B.push(T(0, 0, 0, 0, -a, 0)); for (let i = 0; i < 4; i++) B.add(box(0.012, 0.05, 0.034, 0.002), i % 2 ? RUSS : K.l, T(0.425, 0.045, (i - 1.5) * 0.034), MATT); B.add(box(0.16, 0.035, 0.1, 0.012), EISEN, T(0.46, 0.0, 0), ME); B.pop(); });
    B.bone('kopf', 'basis', [0, y, 0]); B.add(cyl(0.24, 0.05, 0.015, 22), STAHL, null, ME); B.add(box(0.4, 0.13, 0.26, 0.035), K.h, T(-0.02, 0.09, 0), LACK); B.add(box(0.16, 0.03, 0.27, 0.01), K.l, T(-0.12, 0.165, 0), LACK);
    const mine = (r, tf) => { B.push(tf); B.add(lathe([[0, -r * 0.4], [r * 0.8, -r * 0.35], [r, 0, 'w'], [r * 0.8, r * 0.35], [0, r * 0.4]], 14), K.d, null, LACK); B.licht(sphere(r * 0.34, 8, 6), T(0, r * 0.36, 0), G); B.pop(); };
    const trommel = (name, z) => { B.bone(name, 'kopf', [-0.12, 0.27, z]); const R = 0.17 * k; for (const x of [-0.05, 0.05]) B.add(lathe([[0, 0], [R, 0], [R, 0.018, 'w'], [0, 0.018]], 20), K.l, laengsX(x, 0, 0), LACK); B.add(cyl(0.05, 0.16, 0.01, 12, null, true), STAHL, laengsX(0, 0, 0), ME); rundum(st > 2 ? 7 : 6, 0, (a, c, s) => mine(0.062 * k, T(0, R * 0.72 * c, R * 0.72 * s, a, 0, 0))); };
    if (w === 'a') { trommel('tr0', 0.17); trommel('tr1', -0.17); } else trommel('tr0', 0);
    B.bone('waffe', 'kopf', [0.12, 0.2, 0], [0, 0, 0.75]);
    if (w === 'b') { B.add(lauf(0.095 * k, 0.36), K.h, laengsX(-0.02, 0, 0), LACK); for (let i = 0; i < (st > 3 ? 4 : 3); i++) { B.add(wulst(0.12 * k, 0.018, 20), KUPFER, T(0.09 + i * 0.075, 0, 0, 0, 0, H), ME); B.licht(reif(0.105 * k, 0.01, 18), T(0.125 + i * 0.075, 0, 0, 0, 0, H), G); } }
    else for (const s of w === 'a' ? [-1, 1] : [0]) { B.add(lauf(0.1 * k * (w ? 0.85 : 1), 0.32), K.h, laengsX(-0.02, 0, s * 0.11), LACK); B.add(wulst(0.105 * k * (w ? 0.85 : 1), 0.016, 20), st > 3 ? GOLD : K.l, T(0.14, 0, s * 0.11, 0, 0, H), st > 3 ? ME : LACK); B.licht(cyl(0.062, 0.012, 0, 12), laengsX(0.25, 0, s * 0.11), G); }
    return { y, R: 0.48, muzzle: ['waffe', 0.36, 0, 0], ruck: 0.1, hocke: 0.05, h: 0.75, anim(s, c, t, dt) { s.w = lerp(s.w || 0, dran_(s, c) * TAU / 6, 1 - Math.exp(-dt * 9)); s.b.tr0.rotation.x = s.w; if (s.b.tr1) s.b.tr1.rotation.x = -s.w; } };
  };
  const dran_ = (s, c) => { if (c.neu) s.nr = (s.nr || 0) + 1; return s.nr || 0; };

  /* Gravitationswerfer: nachtblau und violett, drei Greifarme halten eine schwarze Kugel mit Lichtscheibe. a = zweite Scheibe, b = Zackenkranz */
  BAU.gravi = (B, st, w) => {
    const K = PAL.gravi, y = 0.16, k = [0, 1, 1.1, 1.16, 1.28][st], hoch = 0.4 + 0.03 * st, r = 0.125 * k;
    B.add(cyl(0.44, 0.09, 0.03, 9), K.d, null, MATT); B.add(lathe([[0.36, 0.08], [0.31, 0.15, 'w'], [0.14, 0.17], [0.1, 0.24, 'w'], [0, 0.24]], 9, { flat: true }), K.h, null, LACK); B.licht(reif(0.335, 0.016, 36), T(0, 0.125, 0), K.g); B.licht(cyl(0.075, 0.02, 0.004, 14), T(0, 0.235, 0), K.l);
    B.bone('kopf', 'basis', [0, y, 0]);
    for (let i = 0; i < 3; i++) { B.bone('arm' + i, 'kopf', [0, 0, 0], [0, i * TAU / 3 + 0.5, 0]); B.add(sweep(kurve([[0.24, -0.03, 0], [0.38 * k, 0.12, 0], [0.37 * k, hoch * 0.72, 0], [0.21 * k, hoch + 0.1, 0]], 12), eckig(0.05, 0.085, 0.014), { rad: u => 1.25 - 0.75 * u }), i || st < 3 ? K.h : K.h, null, LACK); B.licht(okta(0.034 * k, 0.06 * k), T(0.19 * k, hoch + 0.12, 0, 0, 0, 0.7), K.g); B.add(niet(0.035), st > 2 ? GOLD : STAHL, T(0.365 * k, hoch * 0.45, 0, 0, 0, -H), ME); B.licht(box(0.012, 0.13, 0.026, 0.003), T(0.405 * k, hoch * 0.45, 0), K.g, 0.9); }
    B.bone('kugel', 'kopf', [0, hoch, 0]); B.add(sphere(r, 24, 15), '#07060F', null, { gloss: 1, edge: 1 }); B.licht(reif(r * 1.06, 0.011, 30), T(0, 0, 0, H, 0, 0), '#F3DCFF');
    B.bone('scheibe', 'kopf', [0, hoch, 0]); B.licht(lathe([[r * 1.25, -0.004], [r * 1.8, -0.002, 'w'], [r * 1.8, 0.002, 'w'], [r * 1.25, 0.004]], 40), null, K.g, 0.95); B.licht(reif(r * 1.92, 0.008, 40), null, '#FFD9F7', 0.9);
    if (w === 'a') { B.bone('scheibe2', 'kopf', [0, hoch, 0]); B.licht(reif(r * 2.25, 0.014, 44), null, '#9FA8FF', 0.95); rundum(4, 0, (a, c, s) => B.licht(sphere(0.028, 8, 6), T(r * 2.25 * c, 0, r * 2.25 * s), '#FFFFFF')); if (st > 3) B.licht(reif(r * 2.55, 0.01, 44), null, K.g, 0.9); }
    if (w === 'b') { B.bone('scheibe2', 'kopf', [0, hoch, 0]); rundum(st > 3 ? 8 : 6, 0, (a, c, s) => { B.push(T(0, 0, 0, 0, -a, 0)); B.licht(lathe([[0.03, 0], [0, 0.13]], 4, { flat: true }), T(r * 2.05, 0, 0, 0, 0, -H), i6(a) ? '#FF9AF0' : K.l); B.pop(); }); }
    return { y, R: 0.47, muzzle: ['kugel', 0, 0, 0], dreht: false, h: hoch + 0.3, anim(s, c, t) { const q = 1 + 0.05 * sin(t * 5) - c.k * 0.55; s.b.kugel.scale.setScalar(max(0.05, q)); s.b.kugel.position.y = hoch + 0.02 * sin(t * 2.2) + 0.05 * c.k; s.b.scheibe.rotation.set(0.42, t * 2.4, 0.16 * sin(t * 0.8)); if (s.b.scheibe2) s.b.scheibe2.rotation.set(-0.5 + 0.2 * sin(t * 0.7), -t * 1.7, 0.4); for (let i = 0; i < 3; i++) s.b['arm' + i].rotation.z = 0.02 * sin(t * 2.2 + i) - 0.12 * c.k; s.u.uGlow.value = 0.8 + 0.2 * sin(t * 3) + c.k * 0.6; } };
  };
  const i6 = a => Math.round(a * 100) % 2;

  // Sägeblatt, liegt flach, Radius r mit n Zähnen
  function saegeblatt(B, r, n, tf, farbe, licht) {
    B.push(tf || T(0, 0, 0)); B.add(lathe([[r * 0.3, -0.014], [r * 0.84, -0.014, 'w'], [r * 0.86, 0], [r * 0.84, 0.014, 'w'], [r * 0.3, 0.014], [r * 0.28, 0]], 30), STAHL, null, ME);
    rundum(n, 0, a => { B.push(T(0, 0, 0, 0, -a, 0)); B.add(plate([[r * 0.8, -r * 0.17], [r * 1.02, r * 0.1], [r * 0.8, r * 0.13]], 0.022, 0.005), WEISS, T(0, 0, 0, H, 0, 0), ME); B.pop(); });
    B.add(cyl(r * 0.36, 0.05, 0.012, 18, null, true), farbe, T(0, 0, 0), LACK); rundum(4, 0.4, (a, c, s) => B.add(box(r * 0.2, 0.034, r * 0.09, 0.006), farbe, T(r * 0.54 * c, 0, r * 0.54 * s, 0, -a, 0), LACK)); B.licht(cyl(r * 0.15, 0.062, 0.005, 12, null, true), null, licht); B.pop();
  }
  /* Klingenwerfer: himbeerrot, flacher Drehkranz, zwei Schienen, dazwischen dreht sich ein Sägeblatt. a = Scheiben im Fächer, b = eine riesige Scheibe mit Schutzbügel */
  BAU.klinge = (B, st, w) => {
    const K = PAL.klinge, y = 0.18, k = [0, 1, 1.08, 1.12, 1.2][st], r = w === 'b' ? (st > 3 ? 0.36 : 0.32) : 0.22 * k;
    B.add(cyl(0.44, 0.09, 0.028, 32), K.d, null, MATT); B.add(lathe([[0.4, 0.08], [0.37, 0.15], [0.28, 0.18, 'w'], [0, 0.18]], 32), K.h, null, LACK); rundum(12, 0, (a, c, s, i) => i % 3 ? B.add(box(0.05, 0.03, 0.045, 0.006), STAHL, T(0.405 * c, 0.095, 0.405 * s, 0, -a, 0), ME) : B.licht(box(0.05, 0.034, 0.06, 0.006), T(0.405 * c, 0.095, 0.405 * s, 0, -a, 0), K.g));
    B.bone('kopf', 'basis', [0, y, 0]); B.add(cyl(0.25, 0.06, 0.018, 24), EISEN, null, ME);
    // Motor im Rücken mit Kühlrippen und Auspuff
    B.add(box(0.24, 0.24, 0.34, 0.05), K.h, T(-0.26, 0.16, 0), LACK); for (let i = 0; i < 4; i++) B.add(box(0.02, 0.17, 0.26, 0.005), K.d, T(-0.39 - i * 0.024, 0.15, 0), MATT); for (const s of [-1, 1]) { B.add(cyl(0.036, 0.2, 0.008, 12), KUPFER, T(-0.29, 0.2, s * 0.14, 0, 0, 0.35), ME); B.licht(cyl(0.024, 0.012, 0, 10), T(-0.36, 0.392, s * 0.14, 0, 0, 0.35), '#FFB46B'); }
    B.bone('waffe', 'kopf', [0.02, 0.2, 0]);
    const L = 0.46 * k, z = w === 'b' ? 0.24 : 0.17 * k; for (const s of [-1, 1]) { B.add(plate([[-0.24, -0.05], [L - 0.06, -0.05], [L, 0], [L - 0.06, 0.05], [-0.24, 0.05]], 0.06, 0.018), st > 2 ? K.l : K.h, T(0, -0.05, s * z), LACK); B.licht(box(L * 0.8, 0.012, 0.016, 0.003), T(L * 0.36, 0.008, s * z), K.g); B.add(niet(0.026), GOLD, T(-0.1, -0.05, s * (z + 0.032), s * H, 0, 0), ME); }
    if (w === 'a') { const n = st > 3 ? 3 : 2; for (let i = 0; i < n; i++) { B.bone('blatt' + i, 'waffe', [0.1 - i * 0.05, 0.03 + i * 0.105, 0]); saegeblatt(B, r * (1.06 - i * 0.12), 11, null, i % 2 ? K.l : K.h, K.g); } B.on('waffe').add(cyl(0.026, 0.12 + n * 0.1, 0.006, 10), GOLD, T(0.05, -0.04, 0), ME); }
    else { B.bone('blatt0', 'waffe', [w === 'b' ? 0.12 : 0.1, 0.05, 0]); saegeblatt(B, r, w === 'b' ? 16 : 11, null, K.h, K.g); }
    if (w === 'b') { B.on('waffe'); const p = []; for (let i = 0; i <= 10; i++) { const a = PI * 0.62 + i / 10 * PI * 0.76; p.push([0.12 + (r + 0.07) * cos(a), 0.05, (r + 0.07) * sin(a)]); } B.add(sweep(p, eckig(0.07, 0.13, 0.02)), K.h, null, LACK); B.add(sweep(p.map(q => [q[0], 0.13, q[2]]), rund(0.014, 5)), st > 3 ? GOLD : STAHL, null, ME); }
    else if (st > 1) for (const s of [-1, 1]) B.add(plate([[-0.1, 0], [0.13, 0], [0.05, 0.17], [-0.12, 0.17]], 0.05, 0.014), K.d, T(-0.12, 0.0, s * (z + 0.05)), LACK);
    return { y, R: 0.48, muzzle: ['waffe', L, 0.04, 0], ruck: 0.12, h: 0.7, anim(s, c, t, dt) { const P = c.P || 1; s.spin = max(0.25, s.spin - dt * 0.6); if (c.neu) s.spin = 1; s.w = (s.w || 0) + dt * (4 + 22 * s.spin); for (let i = 0; i < 3; i++) { const b = s.b['blatt' + i]; if (!b) break; const u = clamp((s.tau - P * 0.55 - i * 0.08) / 0.22, 0, 1); b.rotation.y = -s.w * (1 + i * 0.2); b.scale.setScalar(max(0.02, u * (1.25 - 0.25 * u))); } } }; // Scheibe weg nach dem Wurf, dann schiebt sich die nächste ein
  };

  /* Schallwerfer: limettengrün mit dunklem Fuß, großer Trichter mit schwingender Membran. a = vier Hörner rundum, b = Stimmgabel davor */
  BAU.schall = (B, st, w) => {
    const K = PAL.schall, y = 0.2, k = [0, 1, 1.1, 1.14, 1.24][st];
    B.add(prism(6, 0.46, 0.1, 0.03), K.d, null, MATT); B.add(prism(6, 0.36, 0.1, 0.03), K.h, T(0, 0.09, 0), LACK); rundum(6, PI / 6, (a, c, s, i) => { B.licht(box(0.014, 0.045, 0.16, 0.004), T(0.318 * c, 0.14, 0.318 * s, 0, -a, 0), i % 2 ? K.l : K.g); B.add(cyl(0.05, 0.06, 0.012, 12), DUNKEL, T(0.44 * c, 0.02, 0.44 * s), MATT); });
    B.bone('kopf', 'basis', [0, y, 0]); B.add(cyl(0.22, 0.06, 0.018, 24), STAHL, null, ME);
    // Trichter entlang +X: Schale, Goldrand, Ringe, Membran
    const horn = (R, l, bone, eltern, pos, dreh) => {
      B.bone(bone, eltern, pos, dreh); B.add(lathe([[0, -0.13], [R * 0.42, -0.12], [R * 0.5, -0.02, 'w'], [R * 0.5, 0.04], [R * 0.72, l * 0.5], [R, l, 'w'], [R * 1.03, l + 0.025], [R * 0.93, l + 0.02], [R * 0.62, l * 0.5], [R * 0.4, 0.09], [0, 0.09]], 30), K.h, laengsX(0, 0, 0), LACK);
      B.add(wulst(R * 1.0, 0.02, 34), st > 2 ? GOLD : K.l, T(l + 0.012, 0, 0, 0, 0, H), st > 2 ? ME : LACK); for (const u of [0.45, 0.8]) B.licht(reif(R * (0.52 + 0.46 * u), 0.009, 30), T(l * u + 0.03, 0, 0, 0, 0, H), K.g, 0.9);
    };
    const membran = (R, bone, eltern, x) => { B.bone(bone, eltern, [x, 0, 0]); B.add(lathe([[0, 0.03], [R * 0.4, 0.012], [R * 0.52, 0], [0, 0]], 24), K.d, laengsX(0, 0, 0), LACK); B.licht(dome(R * 0.2, 0.05, 14, 5), laengsX(0.02, 0, 0), K.g, 1); };
    if (w === 'a') { // Donnerhall: vier Hörner, darüber eine Glocke
      for (let i = 0; i < 4; i++) { horn(0.17 * (st > 3 ? 1.12 : 1), 0.24, 'horn' + i, 'kopf', [0, 0.2, 0], [0, i * H + PI / 4, 0]); membran(0.2, 'mem' + i, 'horn' + i, 0.11); for (const q of ['horn' + i]) B.on(q); }
      B.on('kopf').add(cyl(0.17, 0.3, 0.03, 20, 0.12), K.d, T(0, 0.05, 0), LACK); B.add(lathe([[0.24, 0], [0.22, 0.03, 'w'], [0.17, 0.09], [0.13, 0.19], [0, 0.22]], 26), st > 3 ? GOLD : K.l, T(0, 0.4, 0), ME); B.licht(reif(0.235, 0.014, 34), T(0, 0.4, 0), K.g); B.licht(sphere(0.045, 12, 8), T(0, 0.65, 0), K.g);
      return { y, R: 0.48, muzzle: ['kopf', 0, 0.35, 0], dreht: false, h: 0.95, anim(s, c, t) { for (let i = 0; i < 4; i++) { s.b['mem' + i].position.x = 0.11 + 0.012 * sin(t * 30 + i) + 0.1 * c.k; s.b['horn' + i].scale.setScalar(1 + 0.08 * c.k); } s.u.uGlow.value = 0.8 + 0.15 * sin(t * 4) + 0.7 * c.k; } };
    }
    for (const s of [-1, 1]) B.add(plate([[-0.13, 0], [0.13, 0], [0.07, 0.34 * k], [-0.07, 0.34 * k]], 0.055, 0.018), K.d, T(-0.02, 0.03, s * 0.2 * k), LACK);
    B.bone('waffe', 'kopf', [0, 0.31 * k, 0], [0, 0, 0.06]); const R = 0.29 * k * (w ? 0.94 : 1), l = 0.27 * k; horn(R, l, 'horn0', 'waffe', [0, 0, 0]); membran(R, 'mem0', 'horn0', 0.11);
    B.on('waffe').add(cyl(0.09, 0.12, 0.02, 16), DUNKEL, laengsX(-0.24, 0, 0), LACK); for (let i = 0; i < 3; i++) B.add(wulst(0.095, 0.012, 18), STAHL, T(-0.14 - i * 0.036, 0, 0, 0, 0, H), ME); for (const s of [-1, 1]) B.add(cyl(0.05, 0.05, 0.01, 14), GOLD, T(0, 0, s * 0.215 * k, s * H, 0, 0), ME);
    if (st > 1 && !w) for (const s of [-1, 1]) { B.add(box(0.2, 0.09, 0.09, 0.02), K.l, T(-0.08, 0.17 * k, s * 0.1), LACK); B.licht(cyl(0.028, 0.012, 0, 10), laengsX(0.022, 0.17 * k, s * 0.1), K.g); }
    if (w === 'b') { B.bone('gabel', 'waffe', [l + 0.06, 0, 0]); for (const s of [-1, 1]) { B.add(sweep(kurve([[-0.16, 0, s * R * 1.02], [0.04, 0, s * R * 0.98], [0.12, 0, s * 0.1], [0.42 + (st > 3 ? 0.1 : 0), 0, s * 0.085]], 12), eckig(0.05, 0.07, 0.012)), st > 3 ? GOLD : STAHL, null, ME); B.licht(sphere(0.034, 10, 7), T(0.42 + (st > 3 ? 0.1 : 0), 0, s * 0.085), K.g, 1); } }
    return { y, R: 0.48, muzzle: ['waffe', l + (w === 'b' ? 0.4 : 0.05), 0, 0], ruck: 0.08, h: 0.95 * k, anim(s, c, t) { s.b.mem0.position.x = 0.11 + 0.01 * sin(t * 34) + 0.13 * c.k; s.b.horn0.scale.set(1 + 0.1 * c.k, 1 + 0.2 * c.k, 1 + 0.2 * c.k); if (s.b.gabel) s.b.gabel.scale.z = 1 + 0.05 * sin(t * 60) * (0.3 + 2 * c.k); s.u.uGlow.value = 0.8 + 0.15 * sin(t * 4) + 0.7 * c.k; } };
  };

  // Bausteine für die Schauplätze
  Object.assign(M, { bau: () => new Builder(), T, box, lathe, cyl, prism, sphere, dome, sweep, plate, warp, kurve, rund, eckig, wulst, reif, okta, niet, laengsX, ME, LACK, MATT, saegeblatt });
  /* Feinheiten je Turm: Leitungen, Nieten, Anzeigen, Warnstreifen, Vorräte. Liegt auf dem Grundkörper, die Silhouette bleibt. */
  const kabel = (B, pts, f, r) => B.add(sweep(kurve(pts, 9), rund(r || 0.018, 5)), f || RUSS, null, { gloss: 0.5 });
  const warnung = (B, l, t) => { for (let i = 0; i < 5; i++) B.add(box(l / 5, 0.012, 0.045, 0.002), i % 2 ? RUSS : GOLD, t.clone().multiply(T((i - 2) * l / 5, 0, 0)), MATT); };
  const lampe = (B, x, y, z, f, r) => { B.add(cyl((r || 0.02) * 1.5, 0.014, 0.003, 10), DUNKEL, T(x, y - 0.012, z), MATT); B.licht(sphere(r || 0.02, 8, 6), T(x, y, z), f); };
  const FEIN = {
    puls(B, st, w) {
      B.on('basis'); warnung(B, 0.42, T(0.42, 0.135, 0, 0, H, 0)); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) B.add(niet(0.016), STAHL, T(-0.27 + i * 0.18, 0.216, s * 0.325), ME); lampe(B, -0.4, 0.145, s * 0.18, s > 0 ? '#6BFF9A' : '#8FE6FF'); }
      kabel(B, [[-0.36, 0.19, 0.12], [-0.42, 0.26, 0.05], [-0.3, 0.3, 0.02]], RUSS, 0.022); B.add(box(0.13, 0.1, 0.2, 0.02), PAL.puls.d, T(-0.35, 0.25, -0.2), LACK); B.licht(box(0.012, 0.05, 0.1, 0.003), T(-0.28, 0.26, -0.2), '#FFD36B');
      B.on('waffe'); for (let i = 0; i < 4; i++) B.add(box(0.02, 0.09, 0.2, 0.004), EISEN, T(-0.3 - i * 0.028, 0.06, 0), ME); for (const s of [-1, 1]) for (const x of [-0.18, 0.04]) B.add(niet(0.015), WEISS, T(x, 0.158, s * 0.15), ME);
    },
    moerser(B, st, w) {
      B.on('basis'); rundum(12, 0.13, (a, c, s) => B.add(niet(0.017), STAHL, T(0.405 * c, 0.128, 0.405 * s), ME)); rundum(4, PI / 4, (a, c, s) => { B.push(T(0, 0, 0, 0, -a, 0)); warnung(B, 0.13, T(0.5, 0.055, 0, 0, H, 0)); B.pop(); });
      for (const s of [-1, 1]) kabel(B, [[-0.25, 0.13, s * 0.27], [-0.42, 0.28, s * 0.2], [-0.24, 0.36, s * 0.13]], KUPFER, 0.026); B.add(cyl(0.075, 0.2, 0.025, 14), PAL.moerser.l, T(-0.4, 0.05, 0), LACK); B.add(wulst(0.076, 0.012, 14), RUSS, T(-0.4, 0.17, 0), MATT); lampe(B, -0.4, 0.262, 0, '#FF5A4D');
      B.on('kopf'); for (const s of [-1, 1]) { B.add(cyl(0.06, 0.035, 0.008, 14), GOLD, T(0, 0.27, s * 0.29, s * H, 0, 0), ME); B.licht(cyl(0.035, 0.01, 0, 10), T(0, 0.27, s * 0.328, s * H, 0, 0), '#FFE6A0'); }
    },
    anker(B, st, w) {
      B.on('basis'); rundum(3, 0.9, (a, c, s, i) => kabel(B, [[0.3 * c, 0.17, 0.3 * s], [0.46 * c, 0.15, 0.46 * s], [0.5 * c, 0.02, 0.5 * s]], '#6FB4D8', 0.024)); rundum(9, 0.5, (a, c, s, i) => B.add(sphere(0.045 + 0.018 * (i % 3), 8, 5), '#F4FBFF', T((0.42 + 0.03 * (i % 2)) * c, 0.0, (0.42 + 0.03 * (i % 2)) * s, 0, 0, 0, [1.3, 0.5, 1]), { gloss: 0.4 }));
      rundum(6, 0, (a, c, s) => B.licht(box(0.012, 0.03, 0.07, 0.003), T(0.335 * c, 0.155, 0.335 * s, 0, -a, 0), '#8DEBFF'));
    },
    nova(B, st, w) {
      B.on('basis'); rundum(12, 0, (a, c, s, i) => i % 2 ? B.add(niet(0.02), GOLD, T(0.375 * c, 0.125, 0.375 * s), ME) : lampe(B, 0.395 * c, 0.1, 0.395 * s, i % 4 ? '#FFF38A' : '#FF9A3C', 0.018)); rundum(3, 0.5, (a, c, s) => kabel(B, [[0.17 * c, 0.2, 0.17 * s], [0.27 * c, 0.24, 0.27 * s], [0.34 * c, 0.1, 0.34 * s]], RUSS, 0.02));
      B.on('kopf'); rundum(8, 0, (a, c, s) => B.add(box(0.03, 0.05, 0.018, 0.004), STAHL, T(0.155 * c, 0.26, 0.155 * s, 0, -a, 0), ME));
    },
    tesla(B, st, w) {
      B.on('basis'); rundum(4, 0, (a, c, s) => { kabel(B, [[0.33 * c, 0.16, 0.33 * s], [0.45 * c, 0.19, 0.45 * s], [0.47 * c, 0.02, 0.47 * s]], RUSS, 0.022); }); rundum(8, PI / 8, (a, c, s) => B.add(niet(0.016), KUPFER, T(0.385 * c, 0.092, 0.385 * s), ME));
      B.push(T(0, 0, 0, 0, -PI / 4 * 3, 0)); B.add(plate([[-0.06, -0.05], [0.06, -0.05], [0, 0.06]], 0.012, 0.003), GOLD, T(0.35, 0.145, 0, 0, H, 0), LACK); B.pop(); rundum(3, 0.4, (a, c, s) => B.add(lathe([[0.03, 0], [0.045, 0.02], [0.03, 0.04], [0.045, 0.06], [0.03, 0.08], [0.02, 0.1]], 10), WEISS, T(0.27 * c, 0.17, 0.27 * s), LACK));
    },
    laser(B, st, w) {
      B.on('basis'); B.add(box(0.15, 0.17, 0.11, 0.02), PAL.laser.h, T(-0.26, 0.085, 0.26, 0, 0.7, 0), LACK); B.licht(box(0.085, 0.06, 0.012, 0.003), T(-0.297, 0.12, 0.3, 0, 0.7, 0), '#8FE6FF'); kabel(B, [[-0.24, 0.16, 0.22], [-0.17, 0.27, 0.16], [-0.1, 0.2, 0.09]], RUSS, 0.02); rundum(3, H, (a, c, s) => { B.add(niet(0.03), STAHL, T(0.46 * c, 0.05, 0.46 * s), ME); B.licht(box(0.02, 0.02, 0.05, 0.004), T(0.34 * c, 0.215, 0.34 * s, 0, -a, 0.75), '#FF4F7C'); }); rundum(10, 0, (a, c, s) => B.add(box(0.014, 0.15, 0.014, 0.003), STAHL, T(0.172 * c, 0.2, 0.172 * s, 0, -a, 0), ME));
      B.on('waffe'); if (w !== 'b') { for (let i = 0; i < 4; i++) B.add(lathe([[0.1, 0], [0.155, 0.004], [0.155, 0.016], [0.1, 0.02]], 18), STAHL, laengsX(-0.2 - i * 0.036, 0, 0), ME); for (const s of [-1, 1]) B.licht(box(0.22, 0.014, 0.014, 0.003), T(0.02, 0.045, s * 0.143), '#FF9DB4'); }
    },
    rakete(B, st, w) {
      B.on('basis'); for (const s of [-1, 1]) { B.add(box(0.5, 0.012, 0.018, 0.003), GOLD, T(0, 0.17, s * 0.42), LACK); lampe(B, 0.43, 0.16, s * 0.25, '#FFE9A8', 0.026); lampe(B, -0.43, 0.16, s * 0.25, '#FF5A4D', 0.02); }
      B.push(T(-0.38, 0.19, 0)); for (const z of [-0.13, 0, 0.13]) { B.add(cyl(0.045, 0.17, 0.012, 12), WEISS, T(0, 0, z), LACK); B.add(lathe([[0.045, 0], [0.03, 0.05], [0, 0.075]], 12), '#E2542E', T(0, 0.17, z), LACK); } B.add(box(0.03, 0.04, 0.38, 0.008), RUSS, T(0.0, 0.08, 0), MATT); B.pop();
      B.add(cyl(0.007, 0.36, 0, 5), STAHL, T(-0.36, 0.17, -0.3), ME); B.licht(sphere(0.018, 8, 6), T(-0.36, 0.54, -0.3), '#FF5A4D');
    },
    relais(B, st, w) {
      B.on('basis'); rundum(8, PI / 8, (a, c, s, i) => lampe(B, 0.36 * c, 0.115, 0.36 * s, i % 2 ? '#74FFE6' : '#FFFFFF', 0.016)); B.add(box(0.12, 0.13, 0.17, 0.02), PAL.relais.d, T(0.34, 0.1, 0, 0, 0, 0), LACK); B.licht(box(0.012, 0.07, 0.12, 0.003), T(0.403, 0.115, 0), '#B4FBEF'); rundum(3, 0.4 + PI / 3, (a, c, s) => kabel(B, [[0.13 * c, 0.22, 0.13 * s], [0.27 * c, 0.24, 0.27 * s], [0.43 * c, 0.03, 0.43 * s]], '#0A2E30', 0.02));
    },
    brenner(B, st, w) {
      B.on('basis'); rundum(10, 0.3, (a, c, s) => B.add(niet(0.017), STAHL, T(0.41 * c, 0.1, 0.41 * s), ME)); rundum(3, 1, (a, c, s) => { B.push(T(0, 0, 0, 0, -a, 0)); warnung(B, 0.14, T(0.425, 0.06, 0, 0, H, 0)); B.pop(); }); lampe(B, 0.3, 0.215, 0.12, '#FFE9A8', 0.02);
      B.on('kopf'); for (const s of [-1, 1]) kabel(B, [[-0.2, 0.42, s * 0.12], [-0.08, 0.5, s * 0.1], [0.04, 0.36, s * 0.06]], KUPFER, 0.022); B.add(cyl(0.04, 0.02, 0.004, 12), WEISS, T(-0.2, 0.3, 0.27, H, 0, 0), LACK); B.licht(box(0.004, 0.03, 0.006, 0.001), T(-0.2, 0.31, 0.288), '#FF4A3A');
    },
    hangar(B, st, w) {
      B.on('basis'); for (const s of [-1, 1]) { warnung(B, 0.22, T(0.06, 0.262, s * 0.283)); lampe(B, 0.36, 0.085, s * 0.2, s > 0 ? '#8FFFB4' : '#FF5A4D', 0.02); } for (let i = 0; i < 4; i++) B.add(box(0.012, 0.1, 0.05, 0.003), i % 2 ? '#C9D2DB' : EISEN, T(-0.315, 0.12, -0.15 + i * 0.1), ME); B.add(box(0.1, 0.09, 0.1, 0.014), '#D88646', T(0.3, 0.07, -0.08, 0, 0.3, 0), LACK); B.add(cyl(0.04, 0.1, 0.01, 10), PAL.hangar.l, T(0.33, 0.07, 0.07), LACK);
      B.push(T(0.32, 0.075, 0.0)); B.add(sphere(0.028, 8, 6), '#FFC93A', T(0, 0.07, 0), LACK); B.add(cyl(0.024, 0.055, 0.006, 8), '#E2542E', null, LACK); B.pop();
    },
    miner(B, st, w) {
      B.on('basis'); rundum(8, PI / 8, (a, c, s, i) => lampe(B, 0.39 * c, 0.095, 0.39 * s, i % 2 ? '#FF5A3C' : '#FFE08A', 0.015)); for (const [x, z] of [[-0.3, 0.24], [-0.24, 0.32]]) { B.add(cyl(0.05, 0.03, 0.01, 12), PAL.miner.d, T(x, 0.08, z), LACK); B.licht(sphere(0.016, 7, 5), T(x, 0.118, z), '#FF5A3C'); }
      B.on('kopf'); for (const s of [-1, 1]) { for (const x of [-0.14, 0, 0.12]) B.add(niet(0.014), WEISS, T(x, 0.11, s * 0.135, s * H, 0, 0), ME); kabel(B, [[-0.18, 0.1, s * 0.12], [-0.28, 0.16, s * 0.08], [-0.2, 0.22, s * 0.05]], RUSS, 0.018); }
    },
    klinge(B, st, w) {
      B.on('basis'); rundum(3, 0.5, (a, c, s) => { B.push(T(0, 0, 0, 0, -a, 0)); warnung(B, 0.15, T(0.425, 0.05, 0, 0, H, 0)); B.pop(); }); for (const [x, z] of [[-0.3, 0.28], [-0.22, 0.34]]) B.add(cyl(0.055, 0.022, 0.005, 14), STAHL, T(x, 0.09, z), ME);
      B.on('kopf'); for (const s of [-1, 1]) { for (const x of [-0.33, -0.2]) B.add(niet(0.016), WEISS, T(x, 0.235, s * 0.172, s * H, 0, 0), ME); kabel(B, [[-0.22, 0.27, s * 0.1], [-0.1, 0.32, s * 0.13], [-0.04, 0.2, s * 0.14]], RUSS, 0.018); } lampe(B, -0.24, 0.295, 0, '#FFE08A', 0.022);
    },
    schall(B, st, w) {
      B.on('basis'); rundum(3, 0.2, (a, c, s) => kabel(B, [[0.2 * c, 0.2, 0.2 * s], [0.38 * c, 0.24, 0.38 * s], [0.44 * c, 0.05, 0.44 * s]], RUSS, 0.022)); B.add(box(0.1, 0.1, 0.17, 0.016), PAL.schall.d, T(-0.36, 0.16, 0), LACK); for (let i = 0; i < 4; i++) B.licht(box(0.012, 0.02 + 0.016 * (i % 3), 0.018, 0.002), T(-0.415, 0.16, -0.054 + i * 0.036), '#DCFF62');
      if (w !== 'a') { B.on('waffe'); rundum(8, 0, (a, c, s) => B.add(niet(0.013), WEISS, T(-0.08, 0.125 * c, 0.125 * s), ME)); }
    },
    gravi(B, st, w) {
      B.on('basis'); rundum(9, 0.2, (a, c, s, i) => i % 3 ? B.add(niet(0.018), PAL.gravi.l, T(0.4 * c, 0.09, 0.4 * s), ME) : lampe(B, 0.4 * c, 0.105, 0.4 * s, '#F3B8FF', 0.018)); rundum(3, 1.5, (a, c, s) => kabel(B, [[0.13 * c, 0.21, 0.13 * s], [0.26 * c, 0.25, 0.26 * s], [0.38 * c, 0.05, 0.38 * s]], '#4A3E9A', 0.022));
    }
  };

  const turmVorrat = new Map(), OHNE = {};
  // lvl 1…4 (ab 3 mit Weg a oder b), opt = Schmuck nach Rang 0…4 plus 10 × Lack
  M.tower = function (kind, lvl, branch, opt, team) {
    M.init(); const riese = M.TITAN && M.TITAN[kind]; if (riese) { lvl = 1; branch = null; opt = 0; }
    lvl = clamp(lvl || 1, 1, 4); if (branch) lvl = max(3, lvl); else lvl = min(2, lvl); opt = opt || 0;
    const id = kind + lvl + (branch || '') + opt, l = turmVorrat.get(id);
    let m = l && l.pop();
    if (!m) m = turmBauen(lackiert(kind, Math.floor(opt / 10), () => definition('turm:' + id, B => { if (riese) { const d = riese(B); return Object.assign(d, { kopfY: d.y }); } const d = BAU[kind](B, lvl, branch); FEIN[kind](B, lvl, branch); schmuck(B, opt % 10, d.R, d.y); return Object.assign(d, { kopfY: d.y }); })), id);
    m.reset(); m.setTeam(team || 'a');
    return m;
  };
  function turmBauen(def, id) {
    const s = instance(def), ud = s.root.userData, b = s.b, c = { k: 0, P: 0, haste: 0, heat: 0, neu: false }, bq = n => def.bones.find(q => q.name === n), wr = b.waffe && bq('waffe'), rohr = def.rohre ? Array.from({ length: def.rohre }, (_, i) => bq('rohr' + i)) : null;
    const muz = new T3.Object3D(); muz.position.set(def.muzzle[1], def.muzzle[2], def.muzzle[3]); b[def.muzzle[0]].add(muz); ud.muzzle = muz;
    let alt = 0, dran = 0;
    const self = {
      root: s.root, kind: id, height: def.h + def.y * 0.5, mesh: s.mesh, mat: s.mat, kopf: b.kopf, basis: b.basis,
      setTeam(t) { s.mat.uniforms.uTeam = TEAM[t]; },
      reset() {
        s.tau = 99; s.stun = 0; s.aim = null; s.spin = 0; s.aus = 0; alt = 0; ud.kick = 0; s.mesh.material = s.mat; s.root.visible = true;
        s.root.position.set(0, 0, 0); s.root.rotation.set(0, 0, 0); s.root.scale.set(1, 1, 1); b.basis.position.set(0, 0, 0); b.basis.scale.set(1, 1, 1);
        s.u.uTint.value.set(1, 1, 1, 0); s.u.uGlow.value = 1; s.u.uAlpha.value = 1; s.u.uFlash.value = 0; self.update(null, 0, 0);
      },
      update(t, dt, time) {
        const q = t || OHNE, st = q.stats || OHNE; dt = dt > 0 ? min(dt, 0.1) : 0; time = time || 0;
        c.haste = q.haste || 0; c.heat = clamp(q.heat || 0, 0, 1); c.glut = q.glut || 0; c.P = st.rate ? 1 / (st.rate * (1 + c.haste)) : 0;
        const k = clamp(ud.kick || 0, 0, 1);
        c.neu = k > alt + 0.02; if (c.neu) { s.tau = 0; dran++; } else s.tau += dt;
        c.k = k; ud.kick = alt = max(0, k - dt * 5.5);
        s.stun = lerp(s.stun, q.stun > 0 ? 1 : 0, 1 - exp(-dt * 9));
        if (def.dreht !== false && t && isFinite(t.aim)) {
          if (s.aim == null) s.aim = -t.aim;
          let d = (-t.aim - s.aim) % TAU; if (d > PI) d -= TAU; else if (d < -PI) d += TAU;
          s.aim += d * (1 - exp(-dt * 16));
        }
        // Ausholen: kurz vor dem nächsten Schuss zieht sich die Waffe zusammen
        const vor = c.P > 0.7 && t && t.target ? step01(c.P - 0.28, c.P - 0.04, s.tau) * (s.tau < c.P + 0.3 ? 1 : 0) : 0;
        b.kopf.rotation.set(0, s.aim || 0, 0); b.kopf.position.set(0, def.kopfY - (def.hocke || 0) * (vor * 0.7 + k * k), 0); b.kopf.scale.set(1, 1, 1);
        if (def.anim) def.anim(s, c, time, dt);
        if (wr && def.ruck) { const z = k * k * def.ruck + vor * 0.04; b.waffe.position.x = wr.pos[0] - z * cos(wr.rot[2]); b.waffe.position.y = wr.pos[1] - z * sin(wr.rot[2]); }
        if (rohr) for (let i = 0; i < rohr.length; i++) { const z = def.rohre === 3 || dran % def.rohre === i ? k * k * 0.12 : 0; b['rohr' + i].position.x = rohr[i].pos[0] - z; }
        if (b.halo) { b.halo.rotation.y = time * 0.9; b.halo.position.y = def.y + 0.12 + 0.04 * sin(time * 1.4); }
        b.kopf.rotation.z -= s.stun * (0.16 + 0.03 * sin(time * 3));
        s.u.uTint.value.set(0.55, 0.6, 0.75, s.stun * 0.75); // gelähmt: Farbe weicht
      },
      dispose() { if (s.root.parent) s.root.parent.remove(s.root); ablegen(turmVorrat, id, self, s, 12); }
    };
    self.reset();
    return self;
  }

  /* ==========================================================================================
     GEGNER  schauen entlang +X, Boden auf Y = 0. basis → rumpf (schwebt) → Teile */
  const G = {};
  const schweb = (h, w, v) => (s, t) => { s.b.rumpf.position.y = h + w * sin(t * (v || 3) + s.ph); s.b.rumpf.rotation.x = 0.06 * sin(t * 2.1 + s.ph); };
  // Gegnerfarben: dunkle Rümpfe, warme Panzer
  let NACHT = '#3B2436', ROT = '#D93A2B', ROST = '#8E2430', BERN = '#FFB02E', GLUT = '#FF7A2E', MAGMA = '#FF4A6E', KNOCHEN = '#F2D9B8', RUSS = '#241A26';
  M.form = { box, plate, cyl, prism, lathe, sphere, dome, sweep, torus, kurve, rund, eckig, wulst, reif, okta, lauf, niet, rundum, T, laengsX, querZ, STAHL, EISEN, GUMMI, GOLD, ME, LACK, MATT, sin, cos, abs, max, min, PI, H, TAU, schweb };
  M.halb = (r, h, i) => lathe([[r, 0], [r * 1.02, h * 0.18, 'w'], [r * 0.93, h * 0.42], [r * 0.6, h * 0.86], [0, h]], 9, { flat: true, start: 0.17 * i });
  // Läufer: gepanzerter Käfer mit sechs Beinen und Glutaugen
  G.laeufer = B => {
    B.bone('rumpf', 'basis', [0, 0.23, 0]); B.add(sphere(0.19, 14, 8), NACHT, T(-0.05, 0.0, 0, 0, 0, 0, [1.25, 0.62, 0.98]), LACK);
    for (let i = 0; i < 3; i++) { const x = 0.1 - i * 0.155, g = [0.205, 0.225, 0.18][i]; B.add(M.halb(g, 0.19 - i * 0.02, i), ROT, T(x, 0.02 - i * 0.01, 0, 0, 0, 0.16), LACK); B.licht(M.halb(g * 0.955, 0.165 - i * 0.02, i), T(x - 0.035, 0.022, 0, 0, 0, 0.16), GLUT, 0.95); B.add(lathe([[0.034, 0], [0.02, 0.07, 'w'], [0, 0.15]], 5, { flat: true }), KNOCHEN, T(x - 0.05, 0.19 - i * 0.03, 0, 0, 0, 0.6), LACK); }
    B.add(plate([[0.2, 0], [0.1, 0.1], [-0.07, 0.12], [-0.1, 0], [-0.07, -0.12], [0.1, -0.1]], 0.12, 0.035), NACHT, T(0.21, 0.02, 0, H, 0, 0), LACK); for (const s of [-1, 1]) { B.licht(box(0.085, 0.028, 0.035, 0.008), T(0.29, 0.085, s * 0.062, 0, s * 0.5, -0.25), BERN); B.add(sweep(kurve([[0.3, -0.03, s * 0.07], [0.43, -0.04, s * 0.13], [0.5, -0.05, s * 0.03]], 6), rund(0.034, 5), { rad: t => 1.2 - 0.95 * t }), KNOCHEN, null, LACK); }
    for (let i = 0; i < 6; i++) { const z = i % 2 ? 1 : -1, x = (Math.floor(i / 2) - 1) * 0.15; B.bone('bein' + i, 'rumpf', [x, 0, z * 0.17]); B.add(sweep([[0, 0, 0], [x * 0.4, 0.08, z * 0.13], [x * 0.75, -0.21, z * 0.21]], rund(0.033, 5), { rad: t => 1.2 - 0.7 * t }), NACHT, null, LACK); }
    return { anim(s, t) { const w = s.p * 11; for (let i = 0; i < 6; i++) { const q = w + (i === 0 || i === 3 || i === 4 ? 0 : PI), b = s.b['bein' + i]; b.rotation.y = 0.4 * sin(q) * (i % 2 ? 1 : -1); b.position.y = max(0, cos(q)) * 0.06; } s.b.rumpf.position.y = 0.23 + 0.015 * sin(w * 2); s.b.rumpf.rotation.z = 0.03 * sin(w); } };
  };
  // Brecher: schwerer Rammpanzer auf Ketten mit Schaufel
  G.brecher = B => {
    B.bone('rumpf', 'basis', [0, 0.2, 0]);
    for (const s of [-1, 1]) { B.add(plate([[0.36, -0.2], [0.46, -0.06], [0.36, 0.09], [-0.36, 0.09], [-0.46, -0.06], [-0.36, -0.2]], 0.19, 0.035), GUMMI, T(0, 0, s * 0.31), MATT); for (const x of [-0.27, 0, 0.27]) B.add(cyl(0.075, 0.025, 0.01, 12), ROST, T(x, -0.06, s * 0.405, s * H, 0, 0), ME); B.add(box(0.74, 0.05, 0.23, 0.018), ROST, T(0, 0.12, s * 0.31), LACK); }
    B.add(plate([[0.34, -0.1], [0.36, 0.06], [0.2, 0.27], [-0.24, 0.3], [-0.38, 0.12], [-0.36, -0.1]], 0.42, 0.045), EISEN, null, ME); B.add(plate([[0.24, 0.2], [0.17, 0.32], [-0.22, 0.35], [-0.3, 0.24]], 0.3, 0.03), ROST, null, LACK);
    B.licht(box(0.03, 0.05, 0.24, 0.01), T(0.32, 0.15, 0, 0, 0, 0.75), BERN); for (const s of [-1, 1]) { B.add(cyl(0.05, 0.2, 0.012, 10), RUSS, T(-0.27, 0.28, s * 0.13), MATT); B.licht(cyl(0.034, 0.008, 0, 9), T(-0.27, 0.478, s * 0.13), GLUT); }
    B.bone('schaufel', 'rumpf', [0.4, -0.06, 0]); B.add(sweep([[0.02, 0.2, 0], [0.1, 0.1, 0], [0.09, -0.04, 0], [0.15, -0.13, 0]].map(a => a), eckig(0.05, 0.8, 0.012), { up: [1, 0, 0] }), BERN, null, LACK); for (let i = 0; i < 5; i++) B.add(lathe([[0.05, 0], [0, 0.13]], 4, { flat: true }), STAHL, T(0.14, -0.1, (i - 2) * 0.165, 0, 0, -1.35), ME);
    return { anim(s, t) { s.b.rumpf.position.y = 0.2 + 0.006 * sin(t * 17); s.b.rumpf.rotation.z = 0.02 * sin(s.p * 5); s.b.schaufel.rotation.z = 0.06 * sin(s.p * 5 + 1); } };
  };
  // Gleiter: durchscheinende Raumqualle mit Tentakeln
  G.gleiter = B => {
    B.bone('rumpf', 'basis', [0, 0.2, 0]); B.bone('glocke', 'rumpf');
    B.add(lathe([[0.1, 0.02], [0.235, -0.045, 'w'], [0.26, -0.02, 'w'], [0.25, 0.05], [0.185, 0.13], [0.09, 0.175], [0, 0.185]], 10, { flat: true }), '#C01F6C', null, { gloss: 1, edge: 1 }); rundum(5, 0.1, a => { B.push(T(0, 0, 0, 0, -a, 0)); B.licht(sweep(kurve([[0.05, 0.19, 0], [0.16, 0.155, 0], [0.245, 0.055, 0]], 6), rund(0.014, 4)), null, '#FF9AD0'); B.add(plate([[0.2, -0.02], [0.43, -0.1], [0.24, 0.05]], 0.035, 0.012), '#E23A86', null, LACK); B.pop(); }); B.licht(okta(0.075, 0.1, 6), T(0, 0.175, 0), '#FFD0EA'); B.licht(sphere(0.1, 12, 8), T(0, -0.02, 0), '#FF5FD8');
    for (let i = 0; i < 5; i++) { const a = PI * 0.62 + i * PI * 0.19; B.bone('arm' + i, 'rumpf', [0.12 * cos(a), -0.03, 0.14 * sin(a)]); B.add(sweep(kurve([[0, 0, 0], [-0.12, -0.07, 0.03 * sin(a) * 3], [-0.27, -0.05, 0.05 * sin(a) * 3], [-0.46, -0.09, 0.03 * sin(a) * 3]], 9), rund(0.036, 5), { rad: t => 1.15 - 0.9 * t }), i % 2 ? '#8E1652' : '#FF9AD0', null, { gloss: 0.8 }); }
    return { anim(s, t) { const w = sin(t * 4.2 + s.ph); s.b.glocke.scale.set(1 + 0.1 * w, 1 - 0.14 * w, 1 + 0.1 * w); s.b.glocke.rotation.y = 0.3 * sin(t * 0.8 + s.ph); s.b.rumpf.position.y = 0.2 + 0.05 * sin(t * 4.2 + s.ph + 1.2); for (let i = 0; i < 5; i++) s.b['arm' + i].rotation.set(0, 0.35 * sin(t * 3 + i * 1.3 + s.ph), 0.15 * sin(t * 4.2 + i + s.ph)); } };
  };
  // Wächter: stämmiger Schildträger auf zwei Beinen, der Schild deckt die ganze Front
  G.waechter = B => {
    B.bone('rumpf', 'basis', [0, 0.36, 0]); B.add(plate([[0.13, -0.12], [0.15, 0.08], [0.06, 0.19], [-0.12, 0.19], [-0.17, 0.05], [-0.1, -0.13]], 0.27, 0.04), '#7E2A3E', null, LACK); B.add(box(0.14, 0.2, 0.2, 0.03), NACHT, T(-0.17, 0.05, 0), LACK); B.licht(cyl(0.05, 0.1, 0.01, 10), T(-0.18, 0.13, 0), MAGMA);
    B.add(sphere(0.095, 14, 9), KNOCHEN, T(0.05, 0.25, 0), LACK); B.licht(box(0.03, 0.03, 0.13, 0.008), T(0.13, 0.265, 0), MAGMA); for (const s of [-1, 1]) { B.add(sphere(0.085, 12, 8), BERN, T(0, 0.14, s * 0.18), LACK); B.bone('bein' + (s > 0 ? 1 : 0), 'basis', [0, 0.25, s * 0.09]); B.add(box(0.1, 0.17, 0.1, 0.025), NACHT, T(0, -0.07, 0), LACK); B.add(box(0.19, 0.08, 0.13, 0.025), BERN, T(0.035, -0.205, 0), LACK); B.on('rumpf'); }
    B.bone('schild', 'rumpf', [0.24, 0.0, 0]); B.add(plate([[-0.21, 0.22], [-0.25, 0.05], [-0.2, -0.2], [0, -0.3], [0.2, -0.2], [0.25, 0.05], [0.21, 0.22], [0, 0.27]], 0.06, 0.022), STAHL, T(0, 0, 0, 0, H, 0), ME); B.licht(plate([[-0.12, 0.13], [-0.14, 0], [0, -0.17], [0.14, 0], [0.12, 0.13]], 0.02, 0.004), T(0.032, 0, 0, 0, H, 0), '#FFB02E', 0.9); B.add(wulst(0.06, 0.02, 14), GOLD, T(0.045, 0, 0, 0, 0, H), ME);
    return { anim(s, t) { const w = s.p * 9; for (const i of [0, 1]) { const q = w + i * PI, b = s.b['bein' + i]; b.rotation.z = 0.55 * sin(q); b.position.y = 0.25 + max(0, cos(q)) * 0.05; } s.b.rumpf.position.y = 0.36 + 0.02 * abs(sin(w)); s.b.rumpf.rotation.x = 0.05 * sin(w); s.b.schild.rotation.z = 0.05 * sin(w * 2); } };
  };
  // Drohne: gestreifte Wespe mit schwirrenden Flügeln
  G.drohne = B => {
    B.bone('rumpf', 'basis', [0, 0.2, 0]); B.add(sphere(0.085, 12, 8), NACHT, T(0.09, 0.01, 0), LACK); for (const s of [-1, 1]) B.licht(sphere(0.036, 8, 6), T(0.135, 0.035, s * 0.05), MAGMA);
    B.add(lathe([[0, -0.2], [0.03, -0.15], [0.075, -0.06], [0.09, 0.02], [0.05, 0.1], [0, 0.11]], 12), BERN, laengsX(-0.09, 0.005, 0), LACK); for (const [x, r] of [[-0.05, 0.088], [-0.115, 0.082], [-0.175, 0.058]]) B.add(wulst(r, 0.017, 14), RUSS, T(x, 0.005, 0, 0, 0, H), LACK); B.add(lathe([[0.018, 0], [0, 0.1]], 5, { flat: true }), KNOCHEN, laengsX(-0.27, 0.005, 0, 0).multiply(T(0, 0, 0, PI, 0, 0)), LACK);
    for (const s of [-1, 1]) { B.bone('fl' + (s > 0 ? 1 : 0), 'rumpf', [0.02, 0.07, s * 0.04]); B.add(plate(s > 0 ? [[0.05, 0], [0.03, 0.27], [-0.1, 0.3], [-0.12, 0.08]] : [[0.05, 0], [-0.12, -0.08], [-0.1, -0.3], [0.03, -0.27]], 0.014, 0.004), '#FFE3C2', T(0, 0, 0, H, 0, 0), { gloss: 1, edge: 1 }); }
    const f = schweb(0.2, 0.03, 6); return { anim(s, t) { f(s, t); s.b.rumpf.rotation.x = 0.25 * sin(t * 3.3 + s.ph); const w = 0.6 * sin(t * 46 + s.ph); s.b.fl1.rotation.x = -0.3 - w; s.b.fl0.rotation.x = 0.3 + w; } };
  };
  // Bomber: dunkler Rochen mit glühendem Bombenschacht
  G.bomber = B => {
    const R = '#6B2450';
    B.bone('rumpf', 'basis', [0, 0.12, 0]); B.add(M.warp(plate([[0.36, 0], [0.16, 0.24], [-0.02, 0.5], [-0.2, 0.5], [-0.12, 0.18], [-0.24, 0], [-0.12, -0.18], [-0.2, -0.5], [-0.02, -0.5], [0.16, -0.24]], 0.1, 0.03), (x, y, z) => [x, y, z]), R, T(0, 0, 0, H, 0, 0), LACK);
    B.add(sphere(0.16, 16, 9), NACHT, T(0.03, 0.04, 0, 0, 0, 0, [1.5, 0.6, 0.9]), LACK); B.licht(sphere(0.075, 12, 8), T(0.2, 0.075, 0, 0, 0, 0, [1.2, 0.7, 1]), BERN); B.licht(cyl(0.09, 0.02, 0, 14), T(0, -0.085, 0), GLUT);
    for (const s of [-1, 1]) { B.add(plate([[0.22, 0.1], [0.0, 0.42], [-0.05, 0.42], [0.05, 0.12]].map(p => [p[0], p[1] * s]).slice()[s > 0 ? 'slice' : 'reverse'](), 0.03, 0.008), BERN, T(0, 0.055, 0, H, 0, 0), LACK); B.add(lauf(0.07, 0.26), EISEN, laengsX(-0.02, -0.04, s * 0.27).multiply(T(0, 0, 0, PI, 0, 0)), ME); B.licht(cyl(0.05, 0.015, 0, 12), laengsX(-0.262, -0.04, s * 0.27), GLUT); B.licht(sphere(0.022, 8, 6), T(-0.12, 0.05, s * 0.48), MAGMA); B.add(plate([[-0.05, 0], [-0.26, 0], [-0.3, 0.17], [-0.2, 0.17]], 0.03, 0.01), ROST, T(0, 0.04, s * 0.1, s * 0.3, 0, 0), LACK); }
    for (let i = 0; i < 3; i++) B.add(niet(0.022), KNOCHEN, T(-0.07 - i * 0.055, 0.1, 0), LACK);
    return { anim(s, t) { s.b.rumpf.position.y = 0.12 + 0.03 * sin(t * 2 + s.ph); s.b.rumpf.rotation.x = 0.1 * sin(t * 1.4 + s.ph); } };
  };
  // Spalter: Magmabrocken, aus deren Rissen es glüht
  const kristalle = (B, n, r) => { for (let i = 0; i < n; i++) { const a = i * TAU / n + 0.4, q = n > 1 ? r * 0.62 : 0; B.bone('k' + i, 'rumpf', [q * cos(a), 0, q * sin(a)]); B.licht(sphere(r * 0.52, 10, 7), null, i % 2 ? GLUT : BERN);
    for (let k = 0; k < 6; k++) { const w = k * TAU / 6 + i, h = k % 2 ? 0.32 : -0.3; B.add(lathe([[0, -r * 0.12], [r * 0.33, -r * 0.05], [r * 0.3, r * 0.16, 'w'], [0, r * 0.3]], 5, { flat: true }), k % 3 ? '#5A1F3C' : ROST, T(r * 0.42 * cos(w), r * h, r * 0.42 * sin(w), sin(w) * 1.25, k, -cos(w) * 1.25), { gloss: 0.4, edge: 0.9 }); }
    B.add(lathe([[r * 0.3, 0], [r * 0.16, r * 0.3, 'w'], [0, r * 0.62]], 5, { flat: true }), '#7A2A4A', T(0, r * 0.4, 0), { gloss: 0.5, edge: 1 }); B.add(lathe([[r * 0.26, 0], [0, r * 0.45]], 5, { flat: true }), '#5A1F3C', T(0, -r * 0.4, 0, PI, 0, 0), { gloss: 0.5, edge: 1 }); } };
  const kAnim = (n, h) => (s, t) => { s.b.rumpf.position.y = h + 0.025 * sin(t * 3 + s.ph); s.b.rumpf.rotation.y = t + s.ph; for (let i = 0; i < n; i++) s.b['k' + i].rotation.set(0.25 * sin(t * 2 + i * 2), t * -2, 0.2); };
  G.spalter = B => { B.bone('rumpf', 'basis', [0, 0.32, 0]); kristalle(B, 3, 0.26); return { anim: kAnim(3, 0.32) }; };
  G.spalter2 = B => { B.bone('rumpf', 'basis', [0, 0.25, 0]); kristalle(B, 2, 0.21); return { anim: kAnim(2, 0.25) }; };
  G.spalter3 = B => { B.bone('rumpf', 'basis', [0, 0.19, 0]); kristalle(B, 1, 0.18); return { anim: kAnim(1, 0.19) }; };
  // Phasenspringer: glühendes Auge in zwei zackigen Kreiselringen
  G.springer = B => {
    B.bone('rumpf', 'basis', [0, 0.28, 0]); B.add(sphere(0.105, 16, 11), KNOCHEN, null, { gloss: 1 }); B.licht(sphere(0.055, 12, 8), T(0.068, 0.02, 0), MAGMA); B.add(sphere(0.026, 8, 6), RUSS, T(0.115, 0.03, 0), { gloss: 1 });
    for (const [i, r, c, z] of [[1, 0.2, ROT, 6], [2, 0.27, NACHT, 8]]) { B.bone('ring' + i, 'rumpf'); B.add(lathe([[r - 0.035, -0.025], [r, -0.025, 'w'], [r + 0.012, 0, 'w'], [r, 0.025], [r - 0.035, 0.025], [r - 0.035, -0.025]], 26), c, null, LACK); rundum(z, 0, (a, x, y) => B.add(lathe([[0.03, 0], [0, 0.09]], 4, { flat: true }), i > 1 ? BERN : KNOCHEN, T(r * x, 0, r * y, 0, -a, -H), LACK)); rundum(4, 0.4, (a, x, y) => B.licht(sphere(0.02, 8, 6), T(r * x, 0.026, r * y), i > 1 ? GLUT : '#FFD0A0')); }
    const f = schweb(0.28, 0.03); return { anim(s, t) { f(s, t); s.b.ring1.rotation.set(t * 2.2, 0, 0.5); s.b.ring2.rotation.set(0.6, t * 1.1, t * 2.2); } };
  };
  // Mechaniker: elfenbeinfarbener Marienkäfer mit grünem Kreuz und vier Rotoren
  G.mechaniker = B => {
    B.bone('rumpf', 'basis', [0, 0.27, 0]); B.add(dome(0.18, 0.13, 20, 7), '#F6EBDD', T(0, -0.02, 0), LACK); B.add(cyl(0.18, 0.06, 0.02, 20), ROST, T(0, -0.07, 0), LACK); B.licht(box(0.17, 0.02, 0.055, 0.006), T(0, 0.112, 0), '#6BFF9A'); B.licht(box(0.055, 0.02, 0.17, 0.006), T(0, 0.112, 0), '#6BFF9A');
    B.licht(box(0.03, 0.03, 0.12, 0.008), T(0.17, 0.0, 0), MAGMA); for (const s of [-1, 1]) { B.add(sweep(kurve([[0.12, -0.05, s * 0.07], [0.24, -0.09, s * 0.12], [0.31, -0.13, s * 0.05]], 6), rund(0.018, 5)), STAHL, null, ME); B.licht(sphere(0.02, 8, 6), T(0.31, -0.135, s * 0.05), '#6BFF9A'); }
    for (let i = 0; i < 4; i++) { const a = i * H + PI / 4, c = 0.29 * cos(a), q = 0.29 * sin(a); B.on('rumpf').add(sweep([[0.12 * cos(a), -0.02, 0.12 * sin(a)], [c, 0.03, q]], rund(0.02, 5)), EISEN, null, ME); B.add(reif(0.085, 0.013, 18), ROST, T(c, 0.045, q), LACK); B.bone('rotor' + i, 'rumpf', [c, 0.05, q]); B.add(box(0.15, 0.008, 0.026, 0.003), KNOCHEN, null, LACK); B.add(cyl(0.018, 0.03, 0.005, 8), RUSS, T(0, -0.01, 0), MATT); }
    const f = schweb(0.27, 0.035, 4); return { anim(s, t) { f(s, t); for (let i = 0; i < 4; i++) s.b['rotor' + i].rotation.y = t * 32 * (i % 2 ? 1 : -1); } };
  };
  // Phantom: verhüllter Geist mit fliegenden Fetzen
  G.phantom = B => {
    B.bone('rumpf', 'basis', [0, 0.27, 0]); B.add(lathe([[0.05, -0.2], [0.14, -0.1, 'w'], [0.16, 0.0], [0.13, 0.12], [0.06, 0.2], [0, 0.22]], 9, { flat: true }), '#4A2340', T(0, 0, 0, 0, 0, -0.25), { edge: 1, gloss: 0.4 }); B.add(sphere(0.095, 12, 8), RUSS, T(0.095, 0.05, 0), MATT);
    for (const s of [-1, 1]) { B.licht(box(0.02, 0.024, 0.055, 0.006), T(0.18, 0.065, s * 0.042, s * 0.45, 0, 0), '#FF9AD0'); B.add(sweep(kurve([[0.05, -0.02, s * 0.12], [0.17, -0.06, s * 0.2], [0.27, -0.03, s * 0.15]], 6), rund(0.022, 5), { rad: t => 1.2 - t }), KNOCHEN, null, LACK); }
    for (let i = 0; i < 5; i++) { B.bone('schweif' + i, 'rumpf', [-0.06, -0.12 + 0.05 * (i % 2), (i - 2) * 0.062]); B.add(plate([[0.02, 0.035], [-0.3 + 0.07 * (i % 2), 0.0], [0.02, -0.035]], 0.014, 0.004), i % 2 ? '#8E2A62' : '#5E2A50', null, { edge: 1 }); }
    const f = schweb(0.27, 0.04, 2.2); return { geist: true, anim(s, t) { f(s, t); for (let i = 0; i < 5; i++) s.b['schweif' + i].rotation.set(0, 0.3 * sin(t * 4 + i), 0.25 + 0.22 * sin(t * 3.4 + i * 1.7)); } };
  };
  // Störer: Schwebekapsel mit kreisender Schüssel und Antennen
  G.stoerer = B => {
    B.bone('rumpf', 'basis', [0, 0.22, 0]); B.add(lathe([[0, -0.12], [0.1, -0.1], [0.2, -0.02, 'w'], [0.21, 0.015, 'w'], [0.13, 0.08], [0.1, 0.12], [0, 0.12]], 20), '#C4571F', null, LACK); B.add(wulst(0.2, 0.02, 24), EISEN, null, ME); rundum(6, 0, (a, c, s) => B.licht(sphere(0.022, 8, 6), T(0.215 * c, 0, 0.215 * s), '#FFE14D')); B.licht(cyl(0.07, 0.015, 0, 12), T(0, -0.13, 0), GLUT);
    for (const s of [-1, 1]) { B.add(sweep(kurve([[-0.08, 0.05, s * 0.09], [-0.17, 0.2, s * 0.14], [-0.2, 0.34, s * 0.12]], 6), rund(0.012, 5)), STAHL, null, ME); B.licht(sphere(0.026, 8, 6), T(-0.2, 0.35, s * 0.12), MAGMA); }
    B.add(cyl(0.03, 0.12, 0.008, 10), EISEN, T(0, 0.11, 0), ME); B.bone('ring1', 'rumpf', [0, 0.27, 0]); B.add(lathe([[0, 0], [0.09, 0.015], [0.16, 0.07, 'w'], [0.17, 0.085, 'w'], [0.09, 0.035], [0, 0.025]], 20), KNOCHEN, T(0, 0, 0, 0, 0, -1.1), LACK); B.add(cyl(0.008, 0.13, 0, 6), EISEN, laengsX(0, 0, 0), ME); B.licht(sphere(0.033, 10, 7), T(0.13, 0.05, 0), '#FFE14D');
    const f = schweb(0.22, 0.02); return { anim(s, t) { f(s, t); s.b.ring1.rotation.y = t * 4; } };
  };
  // Träger: schweres Landungsschiff mit offenen Schächten
  G.traeger = B => {
    B.bone('rumpf', 'basis', [0, 0.32, 0]); B.add(lathe([[0, -0.44], [0.13, -0.42], [0.21, -0.3, 'w'], [0.225, -0.27], [0.225, 0.2, 'w'], [0.2, 0.26], [0.1, 0.4], [0, 0.42]], 10, { flat: true }), '#7E2A3E', laengsX(0, 0, 0), LACK);
    B.add(plate([[0.3, 0.12], [0.16, 0.25], [-0.3, 0.27], [-0.42, 0.14]], 0.15, 0.03), KNOCHEN, null, LACK); B.add(box(0.14, 0.09, 0.12, 0.025), NACHT, T(0.03, 0.29, 0), LACK); B.licht(box(0.02, 0.035, 0.09, 0.005), T(0.105, 0.305, 0), BERN); B.licht(box(0.02, 0.05, 0.15, 0.01), T(0.37, 0.05, 0, 0, 0, 0.8), MAGMA);
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { const x = -0.22 + i * 0.18; B.add(box(0.14, 0.13, 0.05, 0.015), EISEN, T(x, -0.02, s * 0.215), ME); B.licht(box(0.1, 0.08, 0.02, 0), T(x, -0.02, s * 0.238), GLUT); } B.add(lauf(0.075, 0.24), EISEN, laengsX(-0.33, 0.09, s * 0.18).multiply(T(0, 0, 0, PI, 0, 0)), ME); B.licht(cyl(0.052, 0.015, 0, 12), laengsX(-0.555, 0.09, s * 0.18), GLUT); B.add(plate([[0.1, 0], [-0.24, 0], [-0.32, 0.16], [-0.1, 0.14]], 0.03, 0.01), ROST, T(-0.05, 0.1, s * 0.2, s * 1.1, 0, 0), LACK); }
    const f = schweb(0.32, 0.02, 1.8); return { anim(s, t) { f(s, t); s.b.rumpf.rotation.x = 0.04 * sin(t * 1.3 + s.ph); } };
  };
  // Leviathan: gepanzerter Weltraumwurm; Segmente mit Schuppenkranz und Stacheln
  const schuppen = (B, r, x, n, f) => rundum(n, 0.3, (a, c, s, i) => { if (s < -0.75) return; B.add(plate([[0.09, -0.07], [0.09, 0.07], [-0.13, 0.05], [-0.18, 0], [-0.13, -0.05]], 0.03, 0.01), f[i % 2], M.T(x, r * s, r * c, PI / 2 - Math.atan2(s, c), 0, 0).multiply(T(0, 0, 0, H, 0, 0)), LACK); });
  G.segment = B => {
    B.bone('rumpf', 'basis', [0, 0.27, 0]); B.add(sphere(0.2, 14, 10), NACHT, T(0, 0, 0, 0, 0, 0, [1.1, 0.95, 1]), LACK); B.licht(wulst(0.2, 0.02, 20), T(-0.13, 0, 0, 0, 0, H), GLUT); schuppen(B, 0.205, 0.07, 9, [ROT, '#B32A3A']);
    for (const s of [-1, 1]) { B.add(lathe([[0.045, 0], [0.025, 0.12, 'w'], [0, 0.26]], 5, { flat: true }), KNOCHEN, T(-0.02, 0.1, s * 0.17, s * 0.95, 0, 0.35), LACK); B.bone('bein' + (s > 0 ? 1 : 0), 'rumpf', [0, -0.08, s * 0.14]); B.add(sweep([[0, 0, 0], [0.02, 0.02, s * 0.12], [0.05, -0.17, s * 0.17]], rund(0.028, 5), { rad: t => 1.1 - 0.8 * t }), NACHT, null, LACK); } B.on('rumpf').licht(okta(0.05, 0.07, 6), T(0, 0.23, 0), BERN);
    return { anim(s, t) { s.b.rumpf.position.y = 0.27 + 0.03 * sin(s.p * 4); s.b.rumpf.rotation.x = 0.16 * sin(s.p * 4 + 1); s.b.bein1.rotation.y = 0.5 * sin(s.p * 12); s.b.bein0.rotation.y = -0.5 * sin(s.p * 12 + 2); } };
  };
  // Koloss: wandelnder Hochofen mit Schloten und Fäusten
  G.koloss = B => {
    B.bone('rumpf', 'basis', [0, 0.62, 0]);
    B.add(plate([[0.28, -0.12], [0.26, 0.14], [0.05, 0.28], [-0.28, 0.24], [-0.32, -0.04], [-0.14, -0.2], [0.16, -0.2]], 0.46, 0.05), EISEN, null, ME); B.add(plate([[0.34, 0.02], [0.24, 0.26], [-0.04, 0.38], [-0.3, 0.3], [-0.26, 0.2], [0.0, 0.26], [0.18, 0.16], [0.25, 0.0]], 0.56, 0.035), ROT, null, LACK);
    B.licht(cyl(0.125, 0.03, 0.005, 20), laengsX(0.265, 0.0, 0), BERN, 1); B.add(wulst(0.135, 0.028, 24), STAHL, T(0.285, 0, 0, 0, 0, H), ME); for (const z of [-0.06, 0, 0.06]) B.add(box(0.02, 0.24, 0.022, 0.004), RUSS, T(0.305, 0, z), MATT);
    B.add(sphere(0.12, 14, 9), NACHT, T(0.2, 0.3, 0, 0, 0, 0, [1, 0.85, 1.1]), LACK); B.licht(box(0.03, 0.035, 0.17, 0.008), T(0.3, 0.32, 0), MAGMA); for (const s of [-1, 1]) B.add(lathe([[0.035, 0], [0.025, 0.07, 'w'], [0, 0.18]], 6, { flat: true }), KNOCHEN, T(0.17, 0.36, s * 0.1, s * 0.6, 0, 0.1), LACK);
    for (const s of [-1, 1]) {
      const n = s > 0 ? 1 : 0; B.on('rumpf').add(cyl(0.06, 0.3, 0.015, 12, 0.05), RUSS, T(-0.22, 0.24, s * 0.15, 0, 0, 0.12), MATT); B.add(wulst(0.058, 0.014, 14), BERN, T(-0.25, 0.5, s * 0.15), LACK); B.licht(cyl(0.04, 0.01, 0, 10), T(-0.255, 0.535, s * 0.15, 0, 0, 0.12), GLUT);
      B.add(sphere(0.175, 16, 10), ROT, T(0, 0.16, s * 0.37), LACK); B.add(wulst(0.17, 0.02, 20), BERN, T(0, 0.14, s * 0.37), LACK); for (let i = 0; i < 3; i++) B.add(lathe([[0.03, 0], [0, 0.11]], 5, { flat: true }), KNOCHEN, T(0.09 - 0.09 * i, 0.31 - 0.01 * i, s * 0.4, s * 0.35, 0, -0.4 + i * 0.4), LACK);
      B.bone('arm' + n, 'rumpf', [0.02, 0.1, s * 0.42]); B.add(cyl(0.065, 0.26, 0.015, 12), EISEN, T(0.03, -0.27, s * 0.03), ME); B.add(box(0.27, 0.24, 0.23, 0.05), ROST, T(0.12, -0.4, s * 0.03), LACK); for (let k = 0; k < 3; k++) B.add(box(0.07, 0.1, 0.06, 0.018), STAHL, T(0.265, -0.42, s * 0.03 + (k - 1) * 0.073), ME); B.licht(box(0.12, 0.02, 0.16, 0.005), T(0.1, -0.277, s * 0.03), GLUT);
      B.bone('bein' + n, 'basis', [0, 0.5, s * 0.17]); B.add(cyl(0.075, 0.32, 0.015, 12), EISEN, T(0, -0.3, 0), ME); B.add(box(0.19, 0.17, 0.18, 0.035), ROT, T(0.03, -0.2, 0), LACK); B.add(box(0.34, 0.13, 0.24, 0.035), NACHT, T(0.05, -0.425, 0), LACK); for (let k = 0; k < 3; k++) B.add(box(0.06, 0.07, 0.06, 0.015), BERN, T(0.22, -0.45, (k - 1) * 0.075), LACK);
    }
    return { anim(s, t) { const w = s.p * 5.5; for (const i of [0, 1]) { const q = w + i * PI, b = s.b['bein' + i]; b.rotation.z = 0.4 * sin(q); b.position.y = 0.5 + max(0, cos(q)) * 0.1; s.b['arm' + i].rotation.z = -0.45 * sin(q) + 0.2 - s.hub * 1.9; } s.b.rumpf.position.y = 0.62 + 0.03 * abs(sin(w)) + s.hub * 0.12; s.b.rumpf.rotation.z = -0.06 + s.hub * 0.2; } };
  };
  G.leviathan = B => {
    B.bone('rumpf', 'basis', [0, 0.36, 0]); B.add(lathe([[0, -0.4], [0.24, -0.34, 'w'], [0.28, -0.28], [0.31, -0.05], [0.26, 0.2], [0.2, 0.32, 'w'], [0.15, 0.33], [0.1, 0.2], [0, 0.18]], 16), NACHT, laengsX(0, 0, 0), LACK); B.licht(cyl(0.13, 0.02, 0, 16), laengsX(0.22, 0, 0), GLUT);
    schuppen(B, 0.29, 0.1, 11, [ROT, '#B32A3A']); schuppen(B, 0.3, -0.12, 11, ['#B32A3A', ROT]); schuppen(B, 0.26, -0.28, 9, [ROT, ROST]); rundum(9, 0, (a, c, s) => B.add(lathe([[0.03, 0], [0, 0.13]], 5, { flat: true }), KNOCHEN, T(0.31, 0.16 * s, 0.16 * c, 0, 0, -H).multiply(T(0, 0, 0, 0, 0, 0)), LACK));
    for (let i = 0; i < 4; i++) B.add(lathe([[0.05, 0], [0.03, 0.1, 'w'], [0, 0.24 - 0.03 * i]], 5, { flat: true }), KNOCHEN, T(0.12 - i * 0.14, 0.28, 0, 0, 0, 0.55), LACK);
    for (const s of [-1, 1]) { B.on('rumpf').licht(sphere(0.05, 10, 7), T(0.2, 0.2, s * 0.17, 0, 0, 0, [1.4, 0.8, 0.8]), BERN); B.licht(sphere(0.028, 8, 6), T(0.11, 0.25, s * 0.2), BERN); B.add(plate([[0.1, 0], [-0.2, 0], [-0.5, 0.36], [-0.14, 0.18]], 0.05, 0.014), ROST, T(-0.05, 0.12, s * 0.24, s * 0.8, 0, 0), LACK); B.bone('zange' + (s > 0 ? 1 : 0), 'rumpf', [0.28, -0.1, s * 0.18]); B.add(sweep(kurve([[0, 0, 0], [0.18, -0.02, s * 0.12], [0.38, -0.02, -s * 0.05]], 8), rund(0.055, 6), { rad: t => 1.15 - 1.0 * t }), KNOCHEN, null, LACK); }
    return { anim(s, t) { s.b.rumpf.position.y = 0.36 + 0.04 * sin(s.p * 4); const z = 0.32 * (0.5 + 0.5 * sin(t * 4)); s.b.zange1.rotation.y = -z; s.b.zange0.rotation.y = z; } };
  };
  // Schwarmkönigin: Panzerkrone, geschwollener Brutleib mit leuchtenden Waben, vier Flügel, sechs Beine
  G.koenigin = B => {
    B.bone('rumpf', 'basis', [0, 0.5, 0]); B.add(sphere(0.2, 18, 12), ROT, T(0.06, 0.05, 0, 0, 0, 0, [1.1, 1, 1.05]), LACK); B.add(plate([[0.24, 0.02], [0.14, 0.2], [-0.06, 0.25], [-0.16, 0.16], [-0.04, 0.12], [0.1, 0.06]], 0.3, 0.03), ROST, T(0.04, 0.02, 0), LACK); B.licht(reif(0.17, 0.018, 24), T(-0.1, 0.05, 0, 0, 0, H), GLUT);
    B.bone('leib', 'rumpf', [-0.12, 0.04, 0]); B.add(lathe([[0, -0.02], [0.12, 0], [0.24, 0.12], [0.3, 0.27], [0.27, 0.42], [0.17, 0.56], [0.07, 0.66], [0, 0.7]], 20), NACHT, T(0, 0, 0, 0, 0, H + 0.18), LACK);
    for (let i = 0; i < 4; i++) { const u = 0.12 + i * 0.135, R = [0.245, 0.305, 0.29, 0.22][i]; B.add(wulst(R, 0.028, 26), i % 2 ? ROST : ROT, T(-u * 0.985, -u * 0.18, 0, 0, 0, H + 0.18), LACK); }
    for (let i = 0; i < 3; i++) { const u = 0.19 + i * 0.135, R = [0.275, 0.3, 0.255][i]; for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.42; B.licht(sphere(0.052 - 0.004 * abs(k - 3), 8, 6), T(-u + 0.02, -u * 0.18 + R * 0.95 * cos(a), R * 0.95 * sin(a), a, 0, 0, [1, 0.55, 1]), k % 2 ? BERN : MAGMA, 0.95); } }
    B.add(lathe([[0.05, 0], [0.03, 0.1, 'w'], [0, 0.3]], 7, { flat: true }), KNOCHEN, T(-0.63, -0.12, 0, 0, 0, H + 0.3), LACK);
    B.bone('kopf', 'rumpf', [0.27, 0.12, 0]); B.add(sphere(0.135, 16, 10), NACHT, T(0, 0, 0, 0, 0, 0, [1.15, 0.9, 1.1]), LACK); B.add(plate([[0.16, 0.0], [0.05, 0.13], [-0.16, 0.12], [-0.1, 0.03]], 0.18, 0.025), ROT, T(0, 0.03, 0), LACK);
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.36, h = 0.3 - 0.035 * abs(i - 3); B.add(lathe([[0.034, 0], [0.024, h * 0.45, 'w'], [0, h]], 5, { flat: true }), i % 2 ? KNOCHEN : BERN, T(-0.09, 0.09 - 0.02 * abs(i - 3), a * 0.24, a * 1.05, 0, 0.42), LACK); }
    for (const s of [-1, 1]) {
      const n = s > 0 ? 1 : 0; B.on('kopf').licht(sphere(0.048, 10, 7), T(0.105, 0.045, s * 0.08, 0, 0, 0, [1, 0.75, 1]), BERN); B.licht(sphere(0.022, 8, 6), T(0.14, -0.01, s * 0.045), BERN); B.bone('zange' + n, 'kopf', [0.1, -0.06, s * 0.06]); B.add(sweep(kurve([[0, 0, 0], [0.1, -0.03, s * 0.08], [0.2, -0.06, s * 0.015]], 7), rund(0.028, 6), { rad: t => 1.2 - t }), KNOCHEN, null, LACK);
      for (const [q, l, f] of [['fl', 1, '#FFB27A'], ['fk', 0.66, '#E0654A']]) { B.bone(q + n, 'rumpf', [q === 'fl' ? 0.02 : -0.08, 0.22, s * 0.12]); const p = [[0.1, 0], [0.13, 0.3], [-0.02, 0.62], [-0.22, 0.66], [-0.3, 0.42], [-0.16, 0.1]].map(e => [e[0] * l, e[1] * l * s]); B.add(plate(s > 0 ? p : p.slice().reverse(), 0.018, 0.007), f, T(0, 0, 0, H, 0, 0), { gloss: 1, edge: 1 }); B.licht(sweep([[0.06 * l, 0.012, 0], [0.07 * l, 0.014, s * 0.3 * l], [-0.1 * l, 0.012, s * 0.6 * l]], rund(0.011, 4)), null, GLUT, 0.9); B.licht(sweep([[0.0, 0.012, 0], [-0.08 * l, 0.014, s * 0.25 * l], [-0.23 * l, 0.012, s * 0.44 * l]], rund(0.008, 4)), null, GLUT, 0.8); }
      for (let i = 0; i < 3; i++) { B.bone('bein' + n + i, 'rumpf', [0.12 - i * 0.11, -0.04, s * 0.15]); B.add(sweep(kurve([[0, 0, 0], [0.03 - i * 0.05, 0.1, s * 0.17], [0.07 - i * 0.1, -0.12, s * 0.29], [0.08 - i * 0.11, -0.4, s * 0.33]], 10), rund(0.032, 6), { rad: t => 1.2 - 0.85 * t }), i % 2 ? ROST : NACHT, null, LACK); }
    }
    return { anim(s, t) { const w = 0.5 * sin(t * (s.wut ? 26 : 15)), g = s.p * 6; for (const [n, v] of [[1, 1], [0, -1]]) { s.b['fl' + n].rotation.x = -v * (0.35 + w); s.b['fk' + n].rotation.x = -v * (0.2 - w * 0.8); s.b['zange' + n].rotation.y = v * (0.18 + 0.18 * sin(t * 3)); for (let i = 0; i < 3; i++) { s.b['bein' + n + i].rotation.y = 0.28 * sin(g + i * 2.1 + n * PI); s.b['bein' + n + i].rotation.x = -v * 0.14 * max(0, cos(g + i * 2.1 + n * PI)); } } s.b.rumpf.position.y = 0.5 + 0.035 * sin(t * 2.4); const q = 1 + 0.045 * sin(t * (s.wut ? 7 : 3)); s.b.leib.scale.set(1, q, q); s.b.kopf.rotation.y = 0.16 * sin(t * 1.3); } };
  };
  const HOCH = { drohne: 0.32, laeufer: 0.5, brecher: 0.62, gleiter: 0.42, bomber: 0.32, waechter: 0.75, spalter: 0.6, spalter2: 0.46, spalter3: 0.36, springer: 0.55, mechaniker: 0.42, phantom: 0.48, stoerer: 0.55, traeger: 0.58, segment: 0.52, koloss: 1.0, leviathan: 0.72, koenigin: 0.95 };

  const feindVorrat = new Map();
  /* Völker: eigene Gestalten je Art (js/volk.js: M.VOLK[volk].art), was fehlt, bekommt die alte Gestalt in den Farben des Volks */
  M.VOLK = {};
  function feindDef(type, volk) {
    const V = volk && M.VOLK[volk], eigen = V && V.art[type];
    if (!V) return definition('gegner:' + type, G[type]);
    return definition('gegner:' + volk + ':' + type, B => {
      if (eigen) return eigen(B, G); const alt = [NACHT, ROT, ROST, BERN, GLUT, MAGMA, KNOCHEN]; [NACHT, ROT, ROST, BERN, GLUT, MAGMA, KNOCHEN] = V.farben;
      const r = G[type](B); [NACHT, ROT, ROST, BERN, GLUT, MAGMA, KNOCHEN] = alt; return r;
    });
  }
  M.hoch = (type, volk) => (volk && M.VOLK[volk] && M.VOLK[volk].hoch[type]) || HOCH[type];
  // Wie die alten Gestalten laufen: w = eine Schrittfolge je zurückgelegtem Weg, z = Schleife in Sekunden
  const LAUF = { laeufer: { w: TAU / 11 }, brecher: { w: TAU / 5 }, waechter: { w: TAU / 9 }, segment: { w: TAU / 4 }, gleiter: { z: 2.99 }, drohne: { z: 1.047 }, bomber: { z: 4.49 }, spalter: { z: TAU }, spalter2: { z: TAU }, spalter3: { z: TAU }, springer: { z: TAU / 1.1 }, mechaniker: { z: TAU / 4 }, phantom: { z: TAU / 2.2 }, stoerer: { z: TAU / 2 }, traeger: { z: 3.49 } };
  const BILDER = 24;
  function posen(def, lauf) { // Bewegung einmal durchrechnen; das letzte Viertel geht weich in den Anfang über
    const s = instance(def, 'f'), nB = def.bones.length, D = new Float32Array(nB * 3 * 4 * BILDER), roh = [], P = lauf.w || 0, Z = lauf.z || 1, B = Math.ceil(BILDER * 1.25);
    s.ph = 0; s.wut = 0; s.hub = 0; for (let f = 0; f < B; f++) { const u = f / BILDER; s.p = P ? u * P : 0; def.anim(s, P ? u * (lauf.t || 1) : u * Z, 1 / 60); s.root.updateMatrixWorld(true); const L = []; for (const o of s.mesh.skeleton.bones) { const m = o.matrixWorld.elements; for (let r = 0; r < 3; r++) L.push(m[r], m[4 + r], m[8 + r], m[12 + r]); } roh.push(L); }
    const n = nB * 12, ab = B - BILDER; for (let f = 0; f < BILDER; f++) { const k = lauf.w || lauf.rund || f >= ab ? 1 : f / ab; for (let i = 0; i < n; i++) D[f * n + i] = roh[f][i] * k + (k < 1 ? roh[f + BILDER][i] * (1 - k) : 0); }
    const t = new T3.DataTexture(D, nB * 3, BILDER, T3.RGBAFormat, T3.FloatType); t.needsUpdate = true; s.mesh.skeleton.dispose(); s.mat.dispose(); return t;
  }
  M.horde = function (type, volk, max) {
    M.init(); max = max || 200; const def = feindDef(type, volk), lauf = def.lauf || LAUF[type] || { z: 2 }, g = new T3.InstancedBufferGeometry(), src = def.geometry;
    g.index = src.index; for (const k of ['position', 'normal', 'color', 'aSurf', 'skinIndex']) g.setAttribute(k, src.attributes[k]);
    const A = ['iOrt', 'iLage', 'iFx'].map(k => { const a = new T3.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(T3.DynamicDrawUsage); g.setAttribute(k, a); return a; }), [O, L, X] = A.map(a => a.array);
    const tex = posen(def, lauf), mat = stoff('f', { defines: { HORDE: 1 } }); mat.uniforms.uPosen = { value: tex }; mat.transparent = !!def.geist; g.instanceCount = 0;
    const netz = new T3.Mesh(g, mat), dunkel = new T3.Mesh(g, M.schattenHorde(tex)); netz.frustumCulled = dunkel.frustumCulled = false; dunkel.layers.set(2); // Ebene 2: nur fürs Schattenbild
    const root = new T3.Group(); root.add(netz, dunkel); root.visible = false; let n = 0;
    return {
      root, type, height: M.hoch(type, volk), weg: lauf.w || 0, zeit: lauf.z || 1, geist: !!def.geist, tris: def.tris,
      leeren() { n = 0; }, get zahl() { return n; },
      // dreh = Blickrichtung in der Ebene, u = Umläufe der Bewegung
      setz(x, y, z, gr, dreh, u, blitz, kalt, brand, a, glut, kipp) {
        if (n >= max) return; const i = n++ * 4; O[i] = x; O[i + 1] = y; O[i + 2] = z; O[i + 3] = gr; L[i] = dreh; L[i + 1] = (u - Math.floor(u)) * BILDER; L[i + 2] = glut == null ? 1 : glut; L[i + 3] = kipp || 0; X[i] = blitz || 0; X[i + 1] = kalt || 0; X[i + 2] = brand || 0; X[i + 3] = a == null ? 1 : a;
      },
      fertig() { g.instanceCount = n; root.visible = n > 0; if (n) for (const a of A) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } },
      dispose() { root.removeFromParent(); tex.dispose(); mat.dispose(); dunkel.material.dispose(); for (const k of ['position', 'normal', 'color', 'aSurf', 'skinIndex']) g.deleteAttribute(k); g.index = null; g.dispose(); }
    };
  };
  M.enemy = function (type, volk) {
    M.init(); const id = (volk || '') + type, l = feindVorrat.get(id); let m = l && l.pop();
    if (!m) m = feindBauen(feindDef(type, volk), type, id, M.hoch(type, volk));
    m.reset(); return m;
  };
  function feindBauen(def, type, id, hoch) {
    const s = instance(def, 'f'); s.mat.transparent = !!def.geist; const ud = s.root.userData, tint = s.u.uTint.value; s.ph = Math.random() * TAU;
    const self = {
      root: s.root, type, height: hoch, mesh: s.mesh, mat: s.mat,
      // Tod: Die Bauteile lösen sich von ihren Gelenken und treiben in geringer Schwerkraft davon. t = Sekunden seit dem Bruch, k = Restgröße
      bruch(dt, wucht, k) {
        if (!s.teile) s.teile = def.bones.map((q, i) => { const o = s.mesh.skeleton.bones[i], a = Math.random() * TAU, w = i ? wucht * (0.5 + Math.random()) : 0; return i ? { o, x: cos(a) * w, y: wucht * (0.35 + 0.9 * Math.random()), z: sin(a) * w, rx: (Math.random() - 0.5) * 9, rz: (Math.random() - 0.5) * 9 } : null; });
        for (const q of s.teile) if (q) { const o = q.o; o.position.x += q.x * dt; o.position.y += q.y * dt; o.position.z += q.z * dt; o.rotation.x += q.rx * dt; o.rotation.z += q.rz * dt; q.y -= 1.5 * dt; o.scale.setScalar(max(0.01, k)); }
        ud.flash = max(0, (ud.flash || 0) - dt * 4); s.u.uFlash.value = ud.flash * 0.7; tint.set(0.5, 0.42, 0.42, 0.65);
      },
      zucken(t, st) { s.mesh.rotation.set(st * 0.12 * sin(t * 47), 0, st * 0.12 * sin(t * 39)); s.u.uFlash.value = st * (0.25 + 0.25 * sin(t * 31)); s.u.uGlow.value = 1 + st; },
      reset() {
        if (s.teile) { s.teile = null; def.bones.forEach((q, i) => { const o = s.mesh.skeleton.bones[i]; o.position.fromArray(q.pos); o.rotation.set(q.rot[0], q.rot[1], q.rot[2]); o.scale.set(1, 1, 1); }); } s.mesh.rotation.set(0, 0, 0);
        s.p = 0; s.vorher = null; s.hub = 0; s.wut = 0; s.satt = 0; s.starr = 0; s.a = 1; ud.flash = 0; ud.stampf = 0;
        s.root.position.set(0, 0, 0); s.root.rotation.set(0, 0, 0); s.root.scale.set(1, 1, 1); s.root.visible = true;
        s.u.uFlash.value = 0; s.u.uGlow.value = 1; s.u.uAlpha.value = 1; tint.set(1, 1, 1, 0); self.update(null, 0, 0);
      },
      update(e, dt, time) {
        dt = dt > 0 ? min(dt, 0.1) : 0;
        if (e && isFinite(e.d)) { if (s.vorher != null) s.p += clamp(e.d - s.vorher, 0, 0.5); s.vorher = e.d; }
        s.wut = e && e.rage ? 1 : 0; ud.stampf = max(0, (ud.stampf || 0) - dt * 1.8); s.hub = sin(ud.stampf * PI);
        const still = e && e.stun > 0; if (!still && dt) s.t = (s.t || 0) + dt;
        def.anim(s, dt ? s.t || 0 : time || 0, dt);
        s.starr = lerp(s.starr, still ? 1 : 0, 1 - exp(-dt * 12));
        if (s.starr > 0.01) s.b.rumpf.rotation.x += s.starr * 0.12 * sin(time * 38);
        const f = clamp(ud.flash || 0, 0, 1); s.satt = lerp(s.satt, f, 1 - exp(-dt * 5));
        s.u.uFlash.value = f * f * 0.5 * (1 - 0.75 * s.satt); ud.flash = max(0, f - dt * 8);
        const st = 1 - f * 0.1; s.mesh.scale.set(2 - st, st, 2 - st);
        if (def.geist) { s.a = lerp(s.a, e && e.ghost ? (e.seen ? 0.55 : 0.2) : 1, 1 - exp(-dt * 8)); s.u.uAlpha.value = s.a; }
        s.u.uGlow.value = s.wut ? 1.2 + 0.4 * sin(time * 12) : 1;
        if (e && e.burn > 0) tint.set(1.6, 0.7, 0.2, 0.32 + 0.12 * sin(time * 25)); else if (e && e.slow > 0.02) tint.set(0.55, 0.85, 1.5, min(0.42, e.slow * 0.7)); else tint.w = 0;
      },
      dispose() { if (s.root.parent) s.root.parent.remove(s.root); ablegen(feindVorrat, id, self, s, 24); }
    };
    self.reset();
    return self;
  }

  /* ---------- Held ---------- */
  M.hero = function () {
    M.init();
    const def = definition('held:falke', B => {
      B.bone('rumpf', 'basis');
      B.add(plate([[0.36, 0], [0.12, 0.075], [-0.2, 0.085], [-0.27, 0.02], [-0.2, -0.05], [0.1, -0.05]], 0.13, 0.028), '#F2F6FC', null, { edge: 1, gloss: 1 });
      B.licht(plate([[0.2, 0.05], [0.06, 0.095], [-0.06, 0.09], [0.04, 0.05]], 0.07, 0.01), null, '#DFFBFF', 0.9);
      for (const s of [-1, 1]) {
        B.add(plate(s > 0 ? [[0.12, 0.04], [-0.16, 0.36], [-0.27, 0.38], [-0.2, 0.04]] : [[0.12, -0.04], [-0.2, -0.04], [-0.27, -0.38], [-0.16, -0.36]], 0.03, 0.011), '#2E78F0', T(0, 0, 0, H, 0, 0), { edge: 1 });
        B.add(plate([[-0.08, 0], [-0.26, 0], [-0.32, 0.15], [-0.24, 0.15]], 0.02, 0.006), '#F5A623', T(0, 0.07, s * 0.07, s * 0.35, 0, 0), { edge: 1 });
        B.add(cyl(0.035, 0.2, 0.008, 10, null, true), '#525E76', laengsX(-0.27, 0, s * 0.11)); B.licht(cyl(0.028, 0.012, 0, 10), laengsX(-0.282, 0, s * 0.11), '#FFFFFF');
      }
    });
    const s = instance(def); let roll = 0, vor = null;
    return {
      root: s.root, mat: s.mat, height: 0.3,
      update(h, dt, t) {
        const w = h && vor != null ? ((h.a - vor + 9 * PI) % TAU) - PI : 0; if (h) vor = h.a;
        roll = lerp(roll, clamp(dt ? w / dt * 0.16 : 0, -0.8, 0.8), 1 - exp(-(dt || 0) * 6));
        const v = h ? hypot(h.vx, h.vy) : 0; s.b.rumpf.rotation.set(roll, 0, -min(0.2, v * 0.04)); s.b.rumpf.position.y = 0.03 * sin(t * 2.6);
        s.u.uTint.value.set(0.6, 0.6, 0.8, h && h.stun > 0 ? 0.6 : 0);
      },
      dispose() { s.root.removeFromParent(); s.mesh.skeleton.dispose(); s.mat.dispose(); }
    };
  };

  /* ---------- Kern: das, was verteidigt wird ---------- */
  M.core = function () {
    M.init();
    const s = instance(definition('kern', B => { // Reaktor: runde Plattform, vier Streben, schwebender Kristall
      B.add(cyl(0.5, 0.1, 0.03, 32), '#5B6B86', null, ME); B.add(wulst(0.44, 0.035, 36), WEISS, T(0, 0.1, 0), LACK); B.add(cyl(0.33, 0.09, 0.02, 26), '#1C4E8C', T(0, 0.1, 0), LACK); B.licht(cyl(0.22, 0.015, 0, 24), T(0, 0.19, 0), '#7FE9FF', 0.9);
      for (let i = 0; i < 4; i++) { const a = i * H + PI / 4; B.push(T(0, 0, 0, 0, -a, 0)); B.add(sweep(kurve([[0.42, 0.05, 0], [0.52, 0.32, 0], [0.42, 0.62, 0], [0.3, 0.74, 0]], 9), eckig(0.09, 0.12, 0.02), { rad: t => 1.1 - 0.5 * t }), WEISS, null, LACK); B.licht(box(0.02, 0.22, 0.05, 0.006), T(0.565, 0.33, 0, 0, 0, 0.05), '#4FD8FF'); B.pop(); }
      B.bone('kristall', 'basis', [0, 0.52, 0]); B.add(lathe([[0, -0.27], [0.17, -0.04, 'w'], [0.175, 0.02], [0.11, 0.2, 'w'], [0, 0.3]], 6, { flat: true }), '#5FE3FF', null, { gloss: 1, edge: 1 }); B.licht(okta(0.09, 0.2, 6), null, '#E9FFFF', 0.95);
      B.bone('ring1', 'basis', [0, 0.52, 0]); B.licht(reif(0.29, 0.016, 34), null, '#7FE9FF'); B.bone('ring2', 'basis', [0, 0.52, 0]); B.add(wulst(0.24, 0.018, 30), GOLD, null, ME);
    }));
    let ruck = 0;
    return {
      root: s.root, height: 0.9, hit() { ruck = 1; }, dispose() { s.root.removeFromParent(); s.mesh.skeleton.dispose(); s.mat.dispose(); },
      update(dt, t, anteil) { ruck = max(0, ruck - dt * 1.7); s.b.kristall.rotation.y = t * 0.8; s.b.kristall.position.y = 0.5 + 0.03 * sin(t * 1.7); s.b.kristall.scale.setScalar(1 + ruck * 0.35 * sin(t * 40)); s.b.ring1.rotation.set(0.3 * sin(t), t, 0.3 * cos(t * 0.8)); s.b.ring2.rotation.set(1.2, -t * 1.4, 0.4); s.u.uFlash.value = ruck * 0.6; const w = anteil < 0.35 ? 0.35 * (0.5 + 0.5 * sin(t * 7)) : 0; s.u.uTint.value.set(1.8, 0.35, 0.3, max(w, ruck * 0.6)); }
    };
  };

  /* ---------- Kreuzer des Spielers: schwebt über dem Feld und feuert die Superkräfte ab. Bug zeigt nach +X. ---------- */
  M.kreuzer = function () {
    M.init();
    const s = instance(definition('kreuzer', B => {
      const HELL = '#E9EEF6', BLAU = '#2E6BC8', TIEF = '#25304A', GRAU = '#74819A';
      B.bone('rumpf', 'basis');
      // Rumpf in drei Schichten, vorn schmal, hinten breit
      B.add(plate([[1.75, 0], [1.45, 0.2], [0.35, 0.34], [-1.25, 0.4], [-1.55, 0.28], [-1.55, -0.28], [-1.25, -0.4], [0.35, -0.34], [1.45, -0.2]], 0.24, 0.06), HELL, T(0, 0, 0, H, 0, 0), LACK);
      B.add(plate([[1.3, 0], [1.05, 0.13], [-1.1, 0.27], [-1.4, 0.18], [-1.4, -0.18], [-1.1, -0.27], [1.05, -0.13]], 0.16, 0.04), BLAU, T(0, 0.16, 0, H, 0, 0), LACK);
      B.add(plate([[1.2, 0], [0.9, 0.16], [-1.2, 0.26], [-1.2, -0.26], [0.9, -0.16]], 0.18, 0.05), TIEF, T(0, -0.17, 0, H, 0, 0), ME);
      for (const z of [-1, 1]) {
        for (let i = 0; i < 9; i++) B.licht(box(0.075, 0.03, 0.012, 0.003), T(0.72 - i * 0.2, 0.015, z * (0.315 + 0.009 * i)), i % 3 ? '#FFE2A0' : '#9FE8FF', 0.9);
        for (let i = 0; i < 4; i++) B.add(box(0.22, 0.05, 0.05, 0.012), GRAU, T(0.35 - i * 0.42, -0.07, z * (0.35 + 0.012 * i)), ME);
        B.add(plate([[-0.45, 0.3], [-1.0, 0.86], [-1.5, 0.92], [-1.3, 0.3]].map(q => [q[0], q[1] * z])[z > 0 ? 'slice' : 'reverse'](), 0.07, 0.025), HELL, T(0, 0.02, 0, H, 0, 0), LACK); // Flügel
        B.add(box(0.42, 0.075, 0.07, 0.02), '#F08A2E', T(-1.24, 0.025, z * 0.88), LACK); B.licht(sphere(0.03, 8, 6), T(-1.0, 0.03, z * 0.9), z > 0 ? '#5FFF9A' : '#FF5A4D');
        B.add(cyl(0.17, 0.5, 0.03, 18, 0.13, true), GRAU, laengsX(-1.72, 0, z * 0.3), ME); B.add(wulst(0.165, 0.025, 18), GOLD, T(-1.7, 0, z * 0.3, 0, 0, H), ME); B.licht(cyl(0.125, 0.02, 0, 16), laengsX(-1.745, 0, z * 0.3), '#BFF3FF');
      }
      // Brücke
      B.add(plate([[0.28, 0], [0.12, 0.2], [-0.34, 0.24], [-0.42, 0]], 0.3, 0.035), HELL, T(-0.72, 0.24, 0), LACK); B.add(box(0.24, 0.1, 0.22, 0.03), BLAU, T(-0.84, 0.51, 0), LACK); B.licht(box(0.02, 0.045, 0.24, 0.006), T(-0.55, 0.36, 0, 0, 0, 0.66), '#9FE8FF', 0.9); B.add(cyl(0.012, 0.34, 0, 6), GRAU, T(-0.9, 0.55, 0.05), ME); B.licht(sphere(0.022, 8, 6), T(-0.9, 0.9, 0.05), '#FF5A4D');
      // Orbitalkanone am Bug
      B.bone('bug', 'rumpf', [0.95, -0.02, 0]); B.add(cyl(0.11, 0.62, 0.02, 16, 0.085, true), TIEF, laengsX(0.05, 0, 0), ME); for (let i = 0; i < 3; i++) B.licht(reif(0.115 - i * 0.008, 0.016, 18), T(0.2 + i * 0.16, 0, 0, 0, 0, H), '#7FE9FF'); B.licht(sphere(0.07, 12, 8), T(0.7, 0, 0), '#E9FFFF', 0.95);
      // Hangar mit offenem Tor zur Kameraseite
      B.bone('hangar', 'rumpf', [-0.25, -0.12, 0.34]); B.add(box(0.62, 0.2, 0.14, 0.03), GRAU, null, ME); B.licht(box(0.5, 0.11, 0.02, 0.004), T(0, 0, 0.068), '#FFC46B', 0.85); B.add(box(0.56, 0.02, 0.16, 0.006), GOLD, T(0, -0.09, 0.1), LACK);
      // Gravitationsring mittschiffs
      B.bone('ring', 'rumpf', [0.28, 0.42, 0]); B.add(wulst(0.19, 0.032, 26), '#6B4BC8', null, LACK); B.licht(sphere(0.085, 14, 10), null, '#C9A8FF', 0.9); B.on('rumpf'); B.add(cyl(0.05, 0.14, 0.01, 10), GRAU, T(0.28, 0.24, 0), ME);
      // Zeitspule achtern
      B.bone('uhr', 'rumpf', [-1.22, 0.33, 0]); B.add(wulst(0.13, 0.02, 22), GOLD, null, ME); B.licht(box(0.02, 0.012, 0.11, 0.003), T(0, 0.01, 0.05), '#BFE2FF'); B.licht(box(0.08, 0.012, 0.02, 0.003), T(0.035, 0.01, 0), '#BFE2FF');
      // Ionenmast vor der Brücke
      B.bone('mast', 'rumpf', [0.66, 0.2, 0]); B.add(cyl(0.075, 0.1, 0.02, 12, 0.05), GRAU, null, ME); B.add(cyl(0.022, 0.4, 0.004, 8), TIEF, T(0, 0.08, 0), ME); B.licht(sphere(0.055, 12, 8), T(0, 0.52, 0), '#8FD8FF', 0.95); for (const y of [0.24, 0.34]) B.add(wulst(0.07, 0.012, 16), GOLD, T(0, y, 0), ME);
      // Gravitationsteller auf beiden Flügeln
      B.bone('fluegel', 'rumpf', [-1.02, 0.07, 0]); for (const z of [-1, 1]) { B.add(lathe([[0.03, 0], [0.12, 0.05, 'w'], [0.17, 0.12], [0.15, 0.12], [0.08, 0.06], [0, 0.05]], 18), '#6B4BC8', T(0, 0, z * 0.6), LACK); B.licht(sphere(0.045, 10, 7), T(0, 0.12, z * 0.6), '#C9A8FF', 0.9); }
      // Schildkuppel mittschiffs
      B.bone('kuppel', 'rumpf', [-0.16, 0.26, 0]); B.add(cyl(0.19, 0.06, 0.02, 20), GRAU, null, ME); B.licht(M.dome(0.14, 0.15, 18, 6), T(0, 0.05, 0), '#6CFFC8', 0.8); B.add(wulst(0.155, 0.014, 24), '#E9EEF6', T(0, 0.06, 0), LACK);
      // Drohnenbuchten an der Seite zur Kamera
      B.bone('buchten', 'rumpf', [0.52, -0.13, 0.33]); for (let i = 0; i < 3; i++) { B.add(box(0.13, 0.13, 0.1, 0.02), TIEF, T(-0.16 * i, 0, 0.015 * i), ME); B.licht(box(0.085, 0.075, 0.02, 0.004), T(-0.16 * i, 0, 0.05 + 0.015 * i), '#8FFFB4', 0.85); }
      // Ausbau: Stufe II setzt Gerät an, Stufe III goldene Zier mit Licht. Je Teil ein eigener Knochen, der sonst auf null schrumpft.
      const zwei = '#4FA3FF';
      B.bone('bug2', 'bug'); for (const z of [-1, 1]) { B.add(cyl(0.045, 0.5, 0.01, 10, 0.035, true), GRAU, laengsX(0.05, 0.02, z * 0.15), ME); B.licht(sphere(0.032, 8, 6), T(0.57, 0.02, z * 0.15), zwei, 0.95); }
      B.bone('bug3', 'bug'); B.add(wulst(0.2, 0.024, 24), GOLD, T(0.5, 0, 0, 0, 0, H), ME); for (let i = 0; i < 3; i++) B.add(box(0.03, 0.12, 0.02, 0.005), GOLD, T(0.5, 0.15 * cos(i * TAU / 3), 0.15 * sin(i * TAU / 3), i * TAU / 3, 0, 0), ME);
      B.bone('hangar2', 'hangar'); B.add(box(0.44, 0.13, 0.12, 0.02), HELL, T(-0.1, 0.18, -0.02), LACK); B.licht(box(0.34, 0.06, 0.02, 0.004), T(-0.1, 0.18, 0.045), zwei, 0.85);
      B.bone('hangar3', 'hangar'); B.add(box(0.7, 0.03, 0.2, 0.008), GOLD, T(0, -0.12, 0.08), ME); for (let i = 0; i < 5; i++) B.licht(sphere(0.016, 6, 5), T(-0.28 + 0.14 * i, -0.1, 0.18), '#FFE2A0', 0.95);
      B.bone('ring2', 'ring'); B.add(wulst(0.27, 0.02, 30), zwei, T(0, 0, 0, 0.5, 0, 0), LACK); B.bone('ring3', 'ring'); B.add(wulst(0.34, 0.018, 34), GOLD, T(0, 0, 0, -0.7, 0, 0.4), ME); for (let i = 0; i < 2; i++) B.licht(sphere(0.03, 8, 6), T(i ? 0.34 : -0.34, i ? 0.13 : -0.13, 0), '#E9D6FF', 0.95);
      B.bone('uhr2', 'uhr'); B.add(wulst(0.19, 0.016, 24), zwei, T(0, 0.05, 0), LACK); B.bone('uhr3', 'uhr'); B.add(wulst(0.25, 0.016, 28), GOLD, T(0, 0.1, 0), ME); for (let i = 0; i < 4; i++) B.licht(box(0.03, 0.02, 0.03, 0.004), T(0.25 * cos(i * H), 0.1, 0.25 * sin(i * H)), '#FFF2C4', 0.95);
      B.bone('mast2', 'mast'); for (const z of [-1, 1]) { B.add(cyl(0.014, 0.28, 0.003, 7), GRAU, T(0, 0.1, z * 0.1, z * 0.25, 0, 0), ME); B.licht(sphere(0.034, 8, 6), T(0, 0.38, z * 0.17), zwei, 0.95); } B.bone('mast3', 'mast'); B.add(wulst(0.15, 0.016, 24), GOLD, T(0, 0.52, 0), ME); B.add(wulst(0.15, 0.012, 24), GOLD, T(0, 0.52, 0, H, 0, 0), ME);
      B.bone('fluegel2', 'fluegel'); for (const z of [-1, 1]) B.add(wulst(0.21, 0.016, 24), zwei, T(0, 0.15, z * 0.6), LACK); B.bone('fluegel3', 'fluegel'); for (const z of [-1, 1]) { B.add(wulst(0.25, 0.016, 26), GOLD, T(0, 0.22, z * 0.6), ME); B.licht(cyl(0.02, 0.2, 0.004, 7), T(0, 0.1, z * 0.6), '#E9D6FF', 0.95); }
      B.bone('kuppel2', 'kuppel'); for (let i = 0; i < 4; i++) B.licht(box(0.03, 0.07, 0.03, 0.006), T(0.2 * cos(i * H + PI / 4), 0.04, 0.2 * sin(i * H + PI / 4)), zwei, 0.9); B.bone('kuppel3', 'kuppel'); B.add(wulst(0.17, 0.014, 24), GOLD, T(0, 0.1, 0, H, 0, 0), ME); B.add(wulst(0.17, 0.014, 24), GOLD, T(0, 0.1, 0, H, H, 0), ME);
      B.bone('buchten2', 'buchten'); B.add(box(0.46, 0.025, 0.15, 0.006), zwei, T(-0.16, 0.085, 0.03), LACK); B.bone('buchten3', 'buchten'); B.add(box(0.48, 0.03, 0.17, 0.006), GOLD, T(-0.16, -0.085, 0.04), ME); for (let i = 0; i < 4; i++) B.licht(sphere(0.014, 6, 5), T(0.04 - 0.13 * i, -0.075, 0.13), '#D8FFE4', 0.95);
    }, false));
    const TEILE = TD.ABILITY_ORDER.map(k => [k, TD.ABILITIES[k].teil]), lade = {}, p = new T3.Vector3(); for (const [, t] of TEILE) lade[t] = 0;
    const zeigen = (n, an) => { s.b[n].scale.setScalar(an ? 1 : 0.0001); }, an = {};
    const self = {
      root: s.root, mat: s.mat, lade,
      // stufen: {Kraft: 0…3}; ohne Angabe die vier vom Anfang
      ausbau(stufen) { for (const [k, t] of TEILE) { const n = stufen ? stufen[k] || 0 : +TD.ABILITY_START.includes(k); an[t] = n > 0; zeigen(t, n > 0); zeigen(t + '2', n > 1); zeigen(t + '3', n > 2); } },
      punkt(n) { s.b[n].updateWorldMatrix(true, false); p.set(n === 'bug' ? 0.72 : 0, n === 'mast' ? 0.52 : 0, n === 'hangar' || n === 'buchten' ? 0.1 : 0); return p.applyMatrix4(s.b[n].matrixWorld); },
      update(dt, t) {
        for (const k in lade) lade[k] = max(0, lade[k] - dt * 0.9);
        s.b.rumpf.position.set(0, 0.07 * sin(t * 0.7), 0); s.b.rumpf.rotation.set(0.05 * sin(t * 0.53), 0, 0.03 * sin(t * 0.41));
        s.b.ring.rotation.set(1.1 + 0.3 * sin(t), t * (0.9 + 8 * lade.ring), 0); s.b.uhr.rotation.y = -t * (0.5 + 12 * lade.uhr); s.b.bug.position.x = 0.95 - 0.2 * lade.bug * lade.bug; if (an.bug) s.b.bug.scale.setScalar(1 + 0.15 * lade.bug); if (an.mast) s.b.mast.scale.setScalar(1 + 0.25 * lade.mast); if (an.kuppel) s.b.kuppel.scale.setScalar(1 + 0.3 * lade.kuppel); if (an.fluegel) s.b.fluegel.rotation.x = 0.06 * sin(t * 1.3);
      },
      dispose() { s.root.removeFromParent(); s.mesh.skeleton.dispose(); s.mat.dispose(); }
    };
    self.ausbau(null); return self;
  };

  /* ---------- Schauplatzregel: Riss, Geysir, Blüte, Schleuse (je Art ein Instanz-Netz) und Wachdrohne ---------- */
  M.stelle = function (art) {
    M.init(); const B = new Builder(), r = TD.rng(17);
    if (art === 'lava') { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r() * 0.3, g = 0.06 + 0.05 * r(); B.add(lathe([[0, -0.02], [g, 0, 'w'], [g * 0.8, g * 0.5], [0, g * 0.8]], 5, { flat: true }), i % 2 ? '#3A2420' : '#54302A', T(0.38 * cos(a), 0, 0.38 * sin(a), r(), r() * 6, r() * 0.5), MATT); } for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4; B.licht(box(0.3, 0.012, 0.04 + 0.03 * r(), 0.003), T(0.14 * cos(a), 0.012, 0.14 * sin(a), 0, -a + 0.3 * r(), 0), i % 2 ? '#FFB04A' : '#FF6A1E', 0.95); } B.licht(cyl(0.09, 0.014, 0.004, 8), null, '#FFE09A', 0.95); }
    else if (art === 'geysir') { B.add(lathe([[0.3, -0.03], [0.24, 0.05, 'w'], [0.13, 0.17], [0.1, 0.19, 'w'], [0.07, 0.17], [0.05, 0.06]], 9, { flat: true }), '#DDF3FF', null, { gloss: 0.7, edge: 0.5 }); B.licht(cyl(0.075, 0.01, 0.002, 9), T(0, 0.1, 0), '#7FE0FF', 0.95); for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; B.add(okta(0.04, 0.1 + 0.07 * r(), 5), '#A9DCF5', T(0.25 * cos(a), 0.05, 0.25 * sin(a), 0.4 * sin(a), 0, -0.4 * cos(a)), { gloss: 1, edge: 0.8 }); } }
    else if (art === 'bluete') { B.add(cyl(0.035, 0.12, 0.008, 7), '#2F8A5B', null, MATT); for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k * 0.52, q = k ? 0.75 : 1; B.push(T(0, 0.1 + 0.03 * k, 0, 0, a, 0)); B.add(plate([[0.03, -0.03], [0.17 * q, -0.075 * q], [0.27 * q, 0], [0.17 * q, 0.075 * q], [0.03, 0.03]], 0.018, 0.005), k ? '#FF9BE8' : '#C94BE0', T(0, 0, 0, H, 0, 0).multiply(T(0, 0, 0, 0, k ? -0.75 : -0.3, 0)), LACK); B.pop(); } B.licht(sphere(0.07, 10, 7), T(0, 0.16, 0), '#FFF29A', 0.95); }
    else { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; B.add(box(0.2, 0.035, 0.09, 0.01), i % 2 ? '#F2A93B' : '#2A3042', T(0.41 * cos(a), 0.012, 0.41 * sin(a), 0, H - a, 0), LACK); } B.add(cyl(0.37, 0.012, 0.003, 24), '#4A556E', null, ME); for (let i = 0; i < 4; i++) B.add(box(0.36, 0.006, 0.014, 0.002), '#1B2130', T(0.18 * cos(i * H), 0.014, 0.18 * sin(i * H), 0, -i * H, 0), MATT); }
    return B.geometry(false, false);
  };
  M.mine = function () { M.init(); const B = new Builder(); B.add(lathe([[0, 0], [0.1, 0], [0.135, 0.035, 'w'], [0.11, 0.07], [0.05, 0.085], [0, 0.09]], 14), '#343B49', null, LACK); B.add(wulst(0.124, 0.014, 18), '#FFC93A', T(0, 0.036, 0), LACK); for (let i = 0; i < 4; i++) { const a = i * H + 0.4; B.add(lathe([[0.017, 0], [0.01, 0.04, 'w'], [0, 0.045]], 6), '#C9D2DB', T(0.085 * cos(a), 0.066, 0.085 * sin(a)), ME); } B.licht(sphere(0.032, 10, 7), T(0, 0.092, 0), '#FF6A4A', 0.95); return B.geometry(false, false); };
  M.drohne = function () { M.init(); const B = new Builder(); B.add(sphere(0.085, 12, 8), '#E9EEF6', null, LACK); B.licht(sphere(0.04, 8, 6), T(0.065, 0, 0), '#8FFFB4', 0.95); B.add(wulst(0.13, 0.016, 18), '#F08A2E', null, LACK); for (const z of [-1, 1]) { B.add(box(0.1, 0.02, 0.09, 0.005), '#74819A', T(-0.02, 0, z * 0.16), ME); B.licht(box(0.03, 0.024, 0.02, 0.003), T(-0.07, 0, z * 0.17), '#8FE0FF', 0.9); } return B.geometry(false, false); };
  /* ---------- Hangar: Roboterarm, Techniker, Modulkern ---------- */
  // Arm mit Drehfuß, zwei Gliedern und Greifer. griff(x, y, z) fährt die Hand weich an einen Punkt im Raum des Arms
  M.arm = function () {
    M.init(); const L1 = 0.85, L2 = 0.8, s = instance(definition('arm', B => {
      const GELB = '#F2B32E', GRAU = '#3A4356', HELL = '#E9EEF6';
      B.add(cyl(0.24, 0.1, 0.03, 20), GRAU, null, ME); B.add(cyl(0.18, 0.08, 0.02, 18), HELL, T(0, 0.1, 0), LACK);
      B.bone('dreh', 'basis', [0, 0.18, 0]); B.add(box(0.2, 0.3, 0.24, 0.04), GELB, T(0, 0.12, 0), LACK); for (const z of [-1, 1]) B.licht(box(0.12, 0.02, 0.01, 0.003), T(0, 0.04, z * 0.123), '#8FE6FF');
      B.bone('ober', 'dreh', [0, 0.25, 0]); for (const z of [-1, 1]) B.add(cyl(0.11, 0.07, 0.015, 16), GRAU, T(0, 0, z * 0.12 - 0.035, H, 0, 0), ME); B.add(sweep([[0, 0, 0], [0, L1, 0]], eckig(0.13, 0.12, 0.03), { rad: t => 1.15 - 0.35 * t }), GELB, null, LACK); B.add(sweep(kurve([[-0.06, 0.1, 0.08], [-0.15, 0.45, 0.1], [-0.05, 0.8, 0.08]], 8), rund(0.018, 5)), GRAU, null, MATT); B.add(box(0.05, 0.3, 0.13, 0.01), HELL, T(0.055, 0.42, 0), LACK);
      B.bone('unter', 'ober', [0, L1, 0]); B.add(cyl(0.1, 0.2, 0.02, 16), GRAU, T(0, 0, -0.1, H, 0, 0), ME); B.add(sweep([[0, 0, 0], [0, L2 - 0.12, 0]], eckig(0.1, 0.09, 0.025), { rad: t => 1.1 - 0.4 * t }), GELB, null, LACK); B.licht(box(0.012, 0.22, 0.03, 0.003), T(0.05, 0.3, 0), '#8FE6FF');
      B.bone('hand', 'unter', [0, L2, 0]); B.add(cyl(0.055, 0.1, 0.012, 12), GRAU, T(0, -0.1, 0), ME); B.add(cyl(0.075, 0.03, 0.01, 14), HELL, T(0, -0.02, 0), LACK); B.licht(cyl(0.03, 0.012, 0, 10), T(0, 0.01, 0), '#8FE6FF');
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3; B.bone('finger' + i, 'hand', [0.05 * cos(a), 0, 0.05 * sin(a)], [0, -a, 0]); B.add(sweep([[0, 0, 0], [0.055, 0.07, 0], [0.015, 0.16, 0]], eckig(0.022, 0.03, 0.006), { rad: t => 1.1 - 0.5 * t }), GRAU, null, ME); }
    }));
    const z = new T3.Vector3(0.6, 0.8, 0), ist = z.clone();
    return { root: s.root, mat: s.mat, b: s.b, ziel: z, zu: 0,
      hand(aus) { s.b.hand.updateWorldMatrix(true, false); return aus.set(0, 0.12, 0).applyMatrix4(s.b.hand.matrixWorld); },
      update(dt) {
        ist.lerp(z, 1 - exp(-dt * 6)); const d = max(0.05, hypot(ist.x, ist.z)), y = ist.y - 0.43, l = clamp(hypot(d, y), 0.3, L1 + L2 - 0.02), w = Math.atan2(d, y), a = Math.acos(clamp((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1)), b = Math.acos(clamp((L1 * L1 + L2 * L2 - l * l) / (2 * L1 * L2), -1, 1));
        s.b.dreh.rotation.y = Math.atan2(-ist.z, ist.x); s.b.ober.rotation.z = -(w - a); s.b.unter.rotation.z = -(PI - b); s.b.hand.rotation.z = -(PI * 0.88) + (w - a) + (PI - b); for (let i = 0; i < 3; i++) s.b['finger' + i].rotation.z = -0.5 + 0.5 * this.zu; },
      dispose() { s.root.removeFromParent(); s.mesh.skeleton.dispose(); s.mat.dispose(); } };
  };
  // Techniker im Raumanzug, schaut entlang +X. tun: 'steht' | 'geht' | 'winkt' | 'werkt'
  M.techniker = function (farbe) {
    M.init(); const s = instance(definition('techniker' + farbe, B => {
      B.bone('rumpf', 'basis', [0, 0.17, 0]); B.add(box(0.1, 0.15, 0.15, 0.035), '#F4F7FB', T(0, 0.075, 0), LACK); B.add(box(0.104, 0.05, 0.154, 0.012), farbe, T(0, 0.06, 0), LACK); B.add(box(0.07, 0.14, 0.12, 0.025), farbe, T(-0.075, 0.09, 0), LACK); B.licht(box(0.01, 0.02, 0.05, 0.003), T(0.053, 0.105, 0), '#8FE6FF');
      B.bone('kopf', 'rumpf', [0, 0.2, 0]); B.add(sphere(0.078, 16, 11), '#F4F7FB', null, LACK); B.add(sphere(0.064, 14, 10), '#F2A93B', T(0.026, 0.003, 0), { gloss: 1, metal: 0.6 }); B.licht(sphere(0.012, 6, 5), T(-0.01, 0.045, 0.07), '#BFF3FF');
      for (const z of [-1, 1]) { const n = z > 0 ? 'R' : 'L'; B.bone('arm' + n, 'rumpf', [0, 0.13, z * 0.085]); B.add(sweep([[0, 0, 0], [0.01, -0.08, z * 0.025], [0.045, -0.14, z * 0.015]], rund(0.024, 7)), '#E9EDF3', null, LACK); B.add(sphere(0.028, 8, 6), farbe, T(0.05, -0.15, z * 0.015), LACK); B.bone('bein' + n, 'basis', [0, 0.18, z * 0.04]); B.add(box(0.06, 0.14, 0.055, 0.018), '#E9EDF3', T(0, -0.08, 0), LACK); B.add(box(0.095, 0.045, 0.062, 0.014), '#4A556E', T(0.014, -0.157, 0), MATT); }
    })), ph = Math.random() * TAU;
    return { root: s.root, mat: s.mat, tun: 'steht', update(dt, t) {
      const q = t + ph, b = s.b, geht = this.tun === 'geht', w = geht ? sin(q * 7) : 0; b.beinL.rotation.z = 0.55 * w; b.beinR.rotation.z = -0.55 * w; b.rumpf.position.y = 0.17 + (geht ? 0.012 * abs(cos(q * 7)) : 0.004 * sin(q * 1.8)); b.rumpf.rotation.z = geht ? -0.06 : 0;
      b.armL.rotation.set(0, 0, -0.5 * w); b.armR.rotation.set(0, 0, 0.5 * w); b.kopf.rotation.set(0, geht ? 0 : 0.5 * sin(q * 0.6) * sin(q * 0.23), 0);
      if (this.tun === 'winkt') { b.armR.rotation.set(-2.5 + 0.35 * sin(t * 9), 0, 0); b.kopf.rotation.set(0, 0, 0.12); b.rumpf.position.y += 0.02 * abs(sin(t * 5)); } else if (this.tun === 'werkt') { b.armL.rotation.z = 1.1 + 0.18 * sin(q * 5); b.armR.rotation.z = 1.0 + 0.2 * sin(q * 6.3); b.kopf.rotation.z = -0.18; }
    }, dispose() { s.root.removeFromParent(); s.mesh.skeleton.dispose(); s.mat.dispose(); } };
  };
  // Modulkern: Kristall im Käfig; die Instanzfarbe ist die Seltenheit
  M.modulkern = function () { M.init(); const B = new Builder(); B.licht(okta(0.085, 0.13, 6), null, null, 0.95); for (let i = 0; i < 3; i++) { B.push(T(0, 0, 0, 0, i * TAU / 6, 0)); B.licht(M.wulst(0.135, 0.009, 22), T(0, 0, 0, H, 0, 0), null, 0.6); B.pop(); } return B.geometry(false, false); };

  // Besondere Felder: alles liegt an den Ecken der Zelle, in der Mitte bleibt Platz für den Turm. Ein Netz je Karte.
  M.felder = function (liste, seed) {
    M.init(); const B = new Builder(), r = TD.rng(seed || 5);
    for (const [x, z, art] of liste) for (let i = 0; i < 4; i++) {
      const a = i * H + PI / 4, X = x + 0.58 * cos(a), Z = z + 0.58 * sin(a);
      if (art === 'kristall') for (let k = 0; k < 3; k++) { const h = (k ? 0.13 : 0.26) + 0.07 * r(), w = r() * TAU, q = k ? 0.075 : 0; B.licht(okta(0.045, h, 6), T(X + q * cos(w), h * 0.35, Z + q * sin(w), 0.35 * sin(w), 0, -0.35 * cos(w)), k ? '#4FD8F5' : '#A8F6FF', 0.55); }
      else if (art === 'quelle') { B.add(prism(6, 0.075, 0.12, 0.015), '#4A3A78', T(X, 0, Z), ME); B.licht(okta(0.05, 0.08, 6), T(X, 0.22, Z), '#D9B8FF', 0.9); B.licht(box(0.46, 0.012, 0.022, 0.003), T(x + 0.44 * cos(i * H), 0.008, z + 0.44 * sin(i * H), 0, H - i * H, 0), '#A97BFF', 0.8); }
      else for (let k = 0; k < 4; k++) { const g = 0.035 + 0.045 * r(), w = r() * TAU, q = k ? 0.09 : 0; B.add(lathe([[0, -g * 0.4], [g, 0, 'w'], [g * 0.8, g * 0.6], [0, g]], 5, { flat: true }), k % 2 ? '#7A5A38' : '#FFC65C', T(X + q * cos(w), g * 0.3, Z + q * sin(w), r(), r() * 6, r()), k % 2 ? MATT : ME); }
    }
    return B.geometry(false, false);
  };

  /* ---------- Landekapsel: vier Schalen um den neuen Turm, klappen beim Aufsetzen auf ---------- */
  const kapseln = [];
  M.kapsel = function () {
    M.init(); if (kapseln.length) return kapseln.pop();
    const s = instance(definition('kapsel', B => {
      for (let i = 0; i < 4; i++) { const a = i * H + PI / 4; B.bone('schale' + i, 'basis', [0.3 * cos(a), 0.04, 0.3 * sin(a)], [0, -a, 0]);
        const st = (pts, f, o) => B.add(lathe(pts, 7, { start: -PI / 4 + 0.03, len: H - 0.06 }), f, T(-0.3, 0, 0), o);
        st([[0.4, 0], [0.44, 0.1], [0.44, 0.42], [0.3, 0.74], [0.06, 0.9]], i % 2 ? '#E9EEF6' : '#F08A2E', LACK); st([[0.04, 0.88], [0.27, 0.72], [0.4, 0.41], [0.4, 0.02]], '#323C54', MATT);
        B.licht(box(0.012, 0.2, 0.06, 0.004), T(0.146, 0.26, 0), null); B.add(box(0.05, 0.16, 0.05, 0.012), '#74819A', T(0.15, 0.02, 0, 0, 0, 0.5), ME); }
    }));
    const self = { root: s.root, mat: s.mat, // auf: 0 geschlossen … 1 liegt offen
      stell(auf) { for (let i = 0; i < 4; i++) s.b['schale' + i].rotation.set(0, -(i * H + PI / 4), -1.75 * auf, 'YXZ'); },
      dispose() { s.root.removeFromParent(); if (kapseln.length < 4) kapseln.push(self); else { s.mesh.skeleton.dispose(); s.mat.dispose(); } } };
    return self;
  };

  // Asteroid für die Tiefenebene, etwa Größe 1; Farbe je Stück über die Instanzfarbe
  M.asteroid = function () {
    M.init(); const B = new Builder(), r = TD.rng(41);
    const q = sphere(0.5, 8, 5, { flat: true }), del = []; for (let i = 0; i < 9; i++) { const y = 2 * r() - 1, a = r() * TAU, w = Math.sqrt(1 - y * y); del.push([cos(a) * w, y, sin(a) * w, 0.3 + 0.13 * r()]); } // Kugel mit abgeschlagenen Flächen
    for (let k = 0; k < q.p.length; k += 3) { let x = q.p[k] * 1.25, y = q.p[k + 1] * 0.85, z = q.p[k + 2]; for (const d of del) { const u = x * d[0] + y * d[1] + z * d[2] - d[3]; if (u > 0) { x -= d[0] * u; y -= d[1] * u; z -= d[2] * u; } } q.p[k] = x; q.p[k + 1] = y; q.p[k + 2] = z; }
    for (let k = 0; k < q.i.length; k += 3) { const [a, b, c] = [q.i[k] * 3, q.i[k + 1] * 3, q.i[k + 2] * 3], p = q.p, u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = hypot(...n); if (l < 1e-6) continue; if (n[0] * p[a] + n[1] * p[a + 1] + n[2] * p[a + 2] < 0) n = n.map(w => -w); for (const w of [a, b, c]) for (let j = 0; j < 3; j++) q.n[w + j] = n[j] / l; }
    B.add(q, '#8B8F9C', null, { edge: 0, gloss: 0.15 });
    return B.geometry(false, false);
  };

  // Trümmerbrocken auf gesperrten Feldern: eine zusammengefasste Geometrie
  M.felsen = function (zellen, seed, farben) {
    M.init(); const B = new Builder(), r = TD.rng(seed || 1);
    for (const [x, z] of zellen) for (let i = 0, n = 2 + Math.floor(r() * 2); i < n; i++) {
      const g = (i ? 0.13 : 0.27) + 0.07 * r(), a = r() * TAU, q = i ? 0.3 : 0.05, kr = r() < 0.4;
      const f = lathe([[0, -g * 0.7], [g * (0.6 + 0.3 * r()), -g * 0.4], [g, 0, 'w'], [g * 0.94, g * 0.1], [g * (0.5 + 0.3 * r()), g * 0.6], [0, g * (0.7 + 0.5 * r())]], 5 + Math.floor(r() * 2), { flat: true });
      B.add(f, (farben || ['#8B8F9C', '#737786'])[i % 2], T(x + q * cos(a), g * 0.5, z + q * sin(a), r() * 0.7 - 0.35, r() * 6, r() * 0.7 - 0.35, [1, kr ? 1.5 : 0.9, 1]), { edge: 0.28, gloss: 0.3 });
    }
    return B.geometry(false);
  };
  const schuss = {};
  M.shot = function (kind) { // Torpedos, entlang +X; Sägeblatt liegt flach, Radius 1
    M.init(); if (schuss[kind]) return schuss[kind];
    if (kind === 'klinge') { const B = new Builder(); B.push(T(0, 0, 0, 0, 0, 0, [1, 2.6, 1])); saegeblatt(B, 1, 13, null, PAL.klinge.h, PAL.klinge.g); B.pop(); return schuss[kind] = { geometry: B.geometry(false), material: M.materials.netz }; }
    const B = new Builder(), g = kind === 'brecher'; B.push(T(g ? -0.3 : -0.14, 0, 0, 0, 0, -H)); torpedo(B, g ? 0.12 : 0.06, g ? 0.7 : 0.34, WEISS); B.pop();
    return schuss[kind] = { geometry: B.geometry(false), material: M.materials.netz };
  };
  M.splitter = function () { M.init(); const B = new Builder(); B.add(box(1, 1, 1, 0.16), D2, null, { edge: 1 }); return B.geometry(false); };
})(typeof globalThis !== 'undefined' ? globalThis : this);
