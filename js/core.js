/* Sternwall – gemeinsamer Kern: Namensraum, Raster, Zufall, Pfade.
   Läuft im Browser und in Node (für den Testspieler). Kein DOM, kein THREE. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {};

  // Feld: 8 × 11 Einheiten, x von −0,5 bis 7,5, y von −0,5 bis 10,5. Ein Raster gibt es nicht, alle Orte sind Kommazahlen.
  TD.COLS = 8;
  TD.ROWS = 11;
  TD.DT = 1 / 60; // fester Zeitschritt der Simulation

  // Brettkoordinaten → Welt (THREE): X = x − 3,5 · Z = y − 5 · Y = Höhe h
  TD.wx = x => x - (TD.COLS - 1) / 2;
  TD.wz = y => y - (TD.ROWS - 1) / 2;

  TD.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  TD.lerp = (a, b, t) => a + (b - a) * t;
  TD.dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

  // Kleiner, reproduzierbarer Zufallsgenerator (mulberry32) mit auslesbarem Zustand
  TD.rng = function (seed) {
    let s = seed >>> 0;
    const f = function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.state = () => s;
    f.restore = v => { s = v >>> 0; };
    return f;
  };

  /* Baut aus Eckpunkten [[x,y],…] einen Pfad mit gerundeten Ecken.
     Ergebnis: { len, pts:[{x,y,d}], at(d,out) } – at liefert {x,y,a}; a = Laufrichtung (atan2(dy,dx)). */
  TD.buildPath = function (corners, radius) {
    const R = radius == null ? 1.15 : radius;
    const raw = [];
    const push = (x, y) => {
      const l = raw[raw.length - 1];
      if (!l || Math.hypot(l.x - x, l.y - y) > 1e-4) raw.push({ x, y, d: 0 });
    };
    push(corners[0][0], corners[0][1]);
    for (let i = 1; i < corners.length - 1; i++) {
      const p = corners[i - 1], c = corners[i], n = corners[i + 1];
      const l1 = Math.hypot(c[0] - p[0], c[1] - p[1]), l2 = Math.hypot(n[0] - c[0], n[1] - c[1]);
      const r = Math.min(R, l1 / 2, l2 / 2);
      const ax = c[0] - (c[0] - p[0]) / l1 * r, ay = c[1] - (c[1] - p[1]) / l1 * r;
      const bx = c[0] + (n[0] - c[0]) / l2 * r, by = c[1] + (n[1] - c[1]) / l2 * r;
      for (let k = 0; k <= 14; k++) { // quadratische Bézierkurve durch die Ecke
        const t = k / 14, u = 1 - t;
        push(u * u * ax + 2 * u * t * c[0] + t * t * bx, u * u * ay + 2 * u * t * c[1] + t * t * by);
      }
    }
    const e = corners[corners.length - 1];
    push(e[0], e[1]);
    let d = 0;
    for (let i = 1; i < raw.length; i++) {
      d += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
      raw[i].d = d;
    }
    const pts = raw, len = d;
    return {
      len, pts,
      at(dist, out) {
        out = out || {};
        const q = TD.clamp(dist, 0, len);
        let lo = 0, hi = pts.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].d <= q) lo = m; else hi = m; }
        const a = pts[lo], b = pts[hi], t = (q - a.d) / ((b.d - a.d) || 1);
        out.x = a.x + (b.x - a.x) * t;
        out.y = a.y + (b.y - a.y) * t;
        out.a = Math.atan2(b.y - a.y, b.x - a.x);
        return out;
      }
    };
  };

  // Nächster Punkt aller Bahnen zu (x, y): out = { d: Abstand, x, y, a: Richtung dort, p: Bahn, s: Weg bis dahin }
  TD.anBahn = function (paths, x, y, out) {
    out = out || {}; let best = Infinity;
    for (let k = 0; k < paths.length; k++) {
      const p = paths[k].pts;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], ux = b.x - a.x, uy = b.y - a.y, q = ux * ux + uy * uy, t = q ? TD.clamp(((x - a.x) * ux + (y - a.y) * uy) / q, 0, 1) : 0;
        const px = a.x + ux * t, py = a.y + uy * t, d = (x - px) * (x - px) + (y - py) * (y - py);
        if (d < best) { best = d; out.x = px; out.y = py; out.a = Math.atan2(uy, ux); out.p = k; out.s = a.d + (b.d - a.d) * t; }
      }
    }
    out.d = Math.sqrt(best); return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
