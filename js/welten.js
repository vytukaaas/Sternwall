/* Sternwall – Schauplätze: Gelände, Bahn, feste und bewegte Ausstattung, Himmel und Licht.
   Jeder Schauplatz ist ein kleiner Himmelskörper: Das Spielfeld liegt flach oben, ringsum krümmt sich der Boden weg und gibt den Weltraum frei.
   Aufbau: 1 Rauschen · 2 Gelände · 3 Bahn · 4 Himmelsbilder · 5 Schauplätze · 6 Zusammenbau
   Zeichenaufrufe je Schauplatz: Boden, Bahn, feste Ausstattung, dazu wenige bewegte Teile. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, T3 = root.THREE, M = TD.Models;
  const W = TD.Welten = {};
  const TAU = Math.PI * 2, H = Math.PI / 2, wx = TD.wx, wz = TD.wz, { sin, cos, abs, max, min, floor, hypot, sqrt } = Math;
  const clamp = TD.clamp, lerp = TD.lerp, glatt = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const farbe = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const mische = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  /* ================= 1 Rauschen ================= */
  const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y) => { const a = floor(x), b = floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return lerp(lerp(hash(a, b), hash(a + 1, b), s), lerp(hash(a, b + 1), hash(a + 1, b + 1), s), t); };
  const fbm = (x, y, n) => { let s = 0, a = 0.5, g = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y); g += a; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; a *= 0.5; } return s / g; };
  // Kachelbares Rauschbild: R Körnung, G Abstand zur nächsten Rissfuge, B/A Neigung der Körnung in x und z
  let rausch = null;
  function rauschBild() {
    if (rausch) return rausch;
    const N = 256, d = new Uint8Array(N * N * 4), h = new Float32Array(N * N), mod = (a, n) => (a % n + n) % n;
    const kn = (x, y, p) => { const a = floor(x), b = floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), q = (i, j) => hash(mod(i, p) + p * 7, mod(j, p) + p * 13); return lerp(lerp(q(a, b), q(a + 1, b), s), lerp(q(a, b + 1), q(a + 1, b + 1), s), t); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, a = 0.5, p = 8; for (let k = 0; k < 5; k++) { s += a * kn(x / N * p, y / N * p, p); p *= 2; a *= 0.55; } h[y * N + x] = s / 1.06; }
    const Z = 9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, u = x / N * Z, v = y / N * Z, a = floor(u), b = floor(v); let f1 = 9, f2 = 9;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const p = mod(a + k, Z), q = mod(b + j, Z), dx = a + k + 0.15 + 0.7 * hash(p + 91, q + 17) - u, dy = b + j + 0.15 + 0.7 * hash(p + 31, q + 57) - v, e = dx * dx + dy * dy; if (e < f1) { f2 = f1; f1 = e; } else if (e < f2) f2 = e; }
      const nx = h[y * N + mod(x + 1, N)] - h[y * N + mod(x - 1, N)], ny = h[mod(y + 1, N) * N + x] - h[mod(y - 1, N) * N + x];
      d[i * 4] = clamp((h[i] - 0.5) * 1.7 + 0.5, 0, 1) * 255; d[i * 4 + 1] = clamp((sqrt(f2) - sqrt(f1)) * 2, 0, 1) * 255; d[i * 4 + 2] = clamp(0.5 - nx * 3.2, 0, 1) * 255; d[i * 4 + 3] = clamp(0.5 - ny * 3.2, 0, 1) * 255;
    }
    rausch = new T3.DataTexture(d, N, N); rausch.wrapS = rausch.wrapT = T3.RepeatWrapping; rausch.magFilter = T3.LinearFilter; rausch.minFilter = T3.LinearMipmapLinearFilter; rausch.generateMipmaps = true; rausch.anisotropy = 4; rausch.needsUpdate = true;
    return rausch;
  }

  /* ================= 2 Gelände =================
     lage(x, z) → { d Entfernung vom Feldrand, w Abstand zur Bahnmitte, s Abstand zum nächsten gesperrten Feld }.
     Der Schauplatz liefert daraus Höhe, Farbe und Sondermaske. */
  const RX = TD.COLS / 2 + 0.25, RZ = TD.ROWS / 2 + 0.35;
  function lageVon(map) {
    const geo = TD.mapGeo(map), seg = [], frei = [];
    for (const p of geo.paths) for (let i = 1; i < p.pts.length; i++) { const a = p.pts[i - 1], b = p.pts[i]; seg.push([wx(a.x), wz(a.y), wx(b.x) - wx(a.x), wz(b.y) - wz(a.y)]); }
    for (const p of geo.paths) { // Bahn läuft über den Rand hinaus weiter
      const a = p.pts[0], b = p.pts[1], l = hypot(a.x - b.x, a.y - b.y) || 1; seg.push([wx(a.x), wz(a.y), (a.x - b.x) / l * 6, (a.y - b.y) / l * 6]);
    }
    const sperr = geo.steine.map(q => [wx(q.x), wz(q.y), q.r / 0.42]); // dritte Zahl = Größe des Hindernisses gegenüber dem üblichen
    const lage = (x, z) => {
      let w = 9; for (const q of seg) { const l = q[2] * q[2] + q[3] * q[3], t = l ? clamp(((x - q[0]) * q[2] + (z - q[1]) * q[3]) / l, 0, 1) : 0, e = (x - q[0] - q[2] * t) ** 2 + (z - q[1] - q[3] * t) ** 2; if (e < w) w = e; }
      let s = 9; for (const q of sperr) s = min(s, hypot(x - q[0], z - q[1]));
      return { d: hypot(max(0, abs(x) - RX), max(0, abs(z) - RZ)), w: sqrt(w), s };
    };
    return { lage, geo, sperr };
  }
  const rund = d => -0.3 * d * d; // Krümmung hinter dem Feldrand
  function achse(r, fein, ende) { const a = []; for (let v = 0; v <= r; v += fein) a.push(v); let s = fein, v = a[a.length - 1]; while (v < ende) { s *= 1.17; v += s; a.push(v); } return a.slice(1).reverse().map(q => -q).concat(a); }
  function* gelaende(S, L) {
    const X = achse(RX + 0.3, 0.095, 9), Z = achse(RZ + 0.5, 0.095, 10), n = X.length, m = Z.length, pos = new Float32Array(n * m * 3), nor = new Float32Array(n * m * 3), col = new Float32Array(n * m * 3), ex = new Float32Array(n * m * 3), idx = new Uint32Array((n - 1) * (m - 1) * 6); let ni = 0;
    const hoch = (x, z) => { const l = L.lage(x, z); return S.hoehe(x, z, l) + S.rund(l.d); }; S.hoch = hoch;
    for (let j = 0; j < m; j++) { yield; for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3, x = X[i], z = Z[j], l = L.lage(x, z), y = S.hoehe(x, z, l) + S.rund(l.d), c = S.farbe(x, z, l, y);
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2]; ex[k] = l.w; ex[k + 1] = S.maske ? S.maske(x, z, l) : 0; ex[k + 2] = S.glanz ? S.glanz(x, z, l) : 0.1;
      if (i && j) { const a = j * n + i; idx[ni++] = a - n - 1; idx[ni++] = a - 1; idx[ni++] = a; idx[ni++] = a - n - 1; idx[ni++] = a; idx[ni++] = a - n; }
    } }
    // Neigung aus den Nachbarhöhen des Rasters: spart vier weitere Höhenrechnungen je Punkt
    yield; for (let j = 0; j < m; j++) { if (j % 24 === 23) yield; for (let i = 0; i < n; i++) { const a = max(0, i - 1), b = min(n - 1, i + 1), c = max(0, j - 1), d = min(m - 1, j + 1), h = (p, q) => pos[(q * n + p) * 3 + 1], dx = (h(b, j) - h(a, j)) / (X[b] - X[a]), dz = (h(i, d) - h(i, c)) / (Z[d] - Z[c]), q = 1 / hypot(dx, 1, dz), k = (j * n + i) * 3; nor[k] = -dx * q; nor[k + 1] = q; nor[k + 2] = -dz * q; } }
    const g = new T3.BufferGeometry(); for (const [name, a] of [['position', pos], ['normal', nor], ['color', col], ['aEx', ex]]) g.setAttribute(name, new T3.BufferAttribute(a, 3)); g.setIndex(new T3.BufferAttribute(idx, 1)); yield;
    return g;
  }
  /* ---------- Schollen: Beim großen Finale zerbricht der Schauplatz ----------
     aSch = Mitte x, z, Zufall, Verzug · aKan = Versatz auf die gerade Bruchkante x, z, Kante ja/nein.
     Alles fliegt im Grafikprozessor, gesteuert über wenige gemeinsame Werte. abB.y < 0 = sanftes Zerlegen und Zusammensetzen im Menü. */
  const bruchWerte = () => ({ ab: { value: 0 }, riss: { value: 0 }, abA: { value: new T3.Vector4() }, abB: { value: new T3.Vector2() }, abZ: { value: new T3.Vector2() }, rissF: { value: new T3.Vector3(1, 1, 1) } }); // je Welt eigene, damit zwei zugleich im Bild sein können
  const SCHOLLE = `attribute vec4 aSch; attribute vec3 aKan; uniform float ab, riss; uniform vec4 abA; uniform vec2 abB, abZ; varying float vK;
    void scholle(inout vec3 p, inout vec3 n) {
      vK = aKan.z; if (riss <= 0.) return; p.xz += aKan.xy; float h = aSch.z; vec2 e = aSch.xy - abZ; float t = max(0., ab - length(e) / 11. * abB.x - aSch.w); p.y += riss * (h - .5) * .1;
      if (t <= 0.) return; float sanft = abB.y < 0. ? clamp(t / .62, 0., 1.) : 0.; vec3 c = vec3(aSch.x, -.3, aSch.y), q = p - c, a = normalize(vec3(sin(h * 43.), .4 * sin(h * 91.), cos(h * 43.))); float w = (abB.y < 0. ? sanft * sanft : t) * abA.w * (.45 + h), s = sin(w), k = cos(w);
      q = q * k + cross(a, q) * s + a * dot(a, q) * (1. - k); n = n * k + cross(a, n) * s + a * dot(a, n) * (1. - k); vec2 d = aSch.xy / 5.5 + e / (length(e) + 2.) * .5; float r = 1. - exp(-t * 1.8) + t * .55;
      if (abB.y < 0.) { float u = sanft * sanft * (3. - 2. * sanft); p = c + q * (1. - u) + vec3(d.x * abA.y * u, abA.x * (.35 + h) * sanft * sanft, d.y * abA.y * u); return; }
      vec3 o = vec3(d.x * abA.y * r, abA.x * (.35 + h) * t - .5 * abA.z * t * t, d.y * abA.y * r);
      if (abB.y > 0.) { float u = clamp((t - .15 - length(aSch.xy) * .09) / 1.25, 0., 1.); u = u * u; float b = u * 3.2; vec2 z = (c + o).xz * (1. - u); z = vec2(z.x * cos(b) - z.y * sin(b), z.x * sin(b) + z.y * cos(b)); c = vec3(z.x, mix(c.y + o.y, .7, u), z.y); p = c + q * (1. - u); return; }
      p = c + q + o;
    }`;
  // Unregelmäßiges Netz aus Schollenmitten; nah(x, z) liefert die beiden nächsten
  function schollenNetz(A, r) {
    const c = A.c, nx = Math.ceil(10.5 / c), nz = Math.ceil(11.5 / c), B = 2 * nx + 1, s = []; for (let j = -nz; j <= nz; j++) for (let i = -nx; i <= nx; i++) s.push({ x: (i + (A.unruhe ? 0 : (j & 1) * 0.5) + (r() - 0.5) * 2 * A.unruhe) * c, z: (j + (r() - 0.5) * 2 * A.unruhe) * c, h: r(), w: r() * 0.22, t: A.tief * (0.6 + 0.8 * r()) });
    return { s, nah(x, z) { let a = 0, b = 0, da = 1e9, db = 1e9; const i0 = Math.round(x / c), j0 = Math.round(z / c); for (let j = max(-nz, j0 - 2); j <= min(nz, j0 + 2); j++) for (let i = max(-nx, i0 - 2); i <= min(nx, i0 + 2); i++) { const k = (j + nz) * B + i + nx, q = s[k], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < da) { b = a; db = da; a = k; da = d; } else if (d < db) { b = k; db = d; } } return [a, b]; } };
  }
  // Teilt ein Netz an den Schollengrenzen: gemeinsame Ecken werden verdoppelt. rand sammelt die Bruchkanten.
  function* zerlegen(g, N, weit, teile, rand) {
    const I = g.index.array, P = g.attributes.position.array, PN = P.length / 3, idx = new Uint32Array(I.length), kopf = new Int32Array(PN).fill(-1), kante = new Uint8Array(PN); let stueck = null, von = new Int32Array(PN * 2 + 64), sch = new Int32Array(PN * 2 + 64), weiter = new Int32Array(PN * 2 + 64), n = 0; yield;
    if (teile) { stueck = new Int32Array(P.length / 3).fill(-1); teile.forEach((a, k) => { const e = k + 1 < teile.length ? teile[k + 1] : P.length / 3; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = a; i < e; i++) { x0 = min(x0, P[i * 3]); x1 = max(x1, P[i * 3]); z0 = min(z0, P[i * 3 + 2]); z1 = max(z1, P[i * 3 + 2]); } if (e > a && x1 - x0 < 1.4 && z1 - z0 < 1.4) stueck.fill(N.nah((x0 + x1) / 2, (z0 + z1) / 2)[0], a, e); }); }
    for (let i = 0, y = 0; i < I.length; i += 3) { if ((++y & 127) === 0) yield;
      const a = I[i], b = I[i + 1], c = I[i + 2], s = stueck && stueck[a] >= 0 ? stueck[a] : N.nah((P[a * 3] + P[b * 3] + P[c * 3]) / 3, (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3)[0];
      for (let e = 0; e < 3; e++) { const v = I[i + e]; let q = kopf[v]; while (q >= 0 && sch[q] !== s) q = weiter[q]; if (q < 0) { if (n === von.length) [von, sch, weiter] = [von, sch, weiter].map(a => { const b = new Int32Array(a.length * 2); b.set(a); return b; }); q = n++; von[q] = v; sch[q] = s; weiter[q] = kopf[v]; if (kopf[v] >= 0) kante[v] = 1; kopf[v] = q; } idx[i + e] = q; }
    }
    const G = new T3.BufferGeometry(), S4 = new Float32Array(n * 4), K3 = new Float32Array(n * 3); yield;
    for (const name in g.attributes) { const q = g.attributes[name], z = q.itemSize, a = new q.array.constructor(n * z); for (let i = 0; i < n; i++) { if ((i & 8191) === 8191) yield; for (let j = 0; j < z; j++) a[i * z + j] = q.array[von[i] * z + j]; } G.setAttribute(name, new T3.BufferAttribute(a, z, q.normalized)); yield; }
    for (let i = 0; i < n; i++) { if ((i & 1023) === 1023) yield;
      const v = von[i], q = N.s[sch[i]]; S4[i * 4] = q.x; S4[i * 4 + 1] = q.z; S4[i * 4 + 2] = q.h; S4[i * 4 + 3] = q.w; if (!kante[v] || !weit) continue; // Ecke auf die Mittellinie der beiden nächsten Schollen schieben
      const x = P[v * 3], z = P[v * 3 + 2], aus = max(0, abs(x) - RX, abs(z) - RZ), [a, b] = N.nah(x, z), A = N.s[a], B = N.s[b], l = hypot(B.x - A.x, B.z - A.z) || 1, ux = (B.x - A.x) / l, uz = (B.z - A.z) / l, d = clamp(((A.x + B.x) / 2 - x) * ux + ((A.z + B.z) / 2 - z) * uz, -weit * (1 + 2.4 * aus), weit * (1 + 2.4 * aus)); K3[i * 3] = ux * d; K3[i * 3 + 1] = uz * d; K3[i * 3 + 2] = clamp(1.1 - 0.4 * aus, 0.3, 1); // draußen ist das Netz grob, dort glühte die Kante zu breit
    }
    G.setAttribute('aSch', new T3.BufferAttribute(S4, 4)); G.setAttribute('aKan', new T3.BufferAttribute(K3, 3)); G.setIndex(new T3.BufferAttribute(idx, 1));
    if (rand) { // Kanten, die nur zu einem Dreieck gehören; je Ecke eine kleine Kette statt einer großen Tabelle
      const an = new Int32Array(n).fill(-1), A = new Int32Array(idx.length), B = new Int32Array(idx.length), W2 = new Int32Array(idx.length), D = new Uint8Array(idx.length); yield;
      for (let i = 0; i < idx.length; i++) { if ((i & 4095) === 4095) yield; const a = idx[i], b = idx[i % 3 === 2 ? i - 2 : i + 1], k = min(a, b), m = max(a, b); let q = an[k]; while (q >= 0 && max(A[q], B[q]) !== m) q = W2[q]; if (q >= 0) D[q] = 1; else { A[i] = a; B[i] = b; W2[i] = an[k]; an[k] = i; } if (q >= 0) A[i] = -1; }
      yield; for (let i = 0; i < idx.length; i++) { if ((i & 16383) === 16383) yield; if (A[i] >= 0 && !D[i]) rand.push([A[i], B[i], sch[A[i]]]); }
    }
    g.dispose(); return G;
  }
  // Bruchflächen: Jede Scholle läuft nach unten spitz zu, die Kante glüht. Erst beim Bruch sichtbar.
  function* flanken(g, rand, N, A, S, wb) {
    const P = g.attributes.position.array, V = g.attributes.aKan.array, pos = [], sch = [], nor = [], tie = [];
    let nr = 0; for (const [a, b, s] of rand) { if ((++nr & 255) === 0) yield;
      const q = N.s[s], o = [a, b].map(i => [P[i * 3] + V[i * 3], P[i * 3 + 1], P[i * 3 + 2] + V[i * 3 + 1]]); if (A.fest && !A.fest(o[0][0], o[0][1], o[0][2], S)) continue; if (abs(o[0][0]) > 8.6 || abs(o[0][2]) > 9.6) continue;
      const y = (o[0][1] + o[1][1]) / 2, u = [q.x, y - q.t, q.z], ex = o[1][0] - o[0][0], ez = o[1][2] - o[0][2], l = hypot(ex, ez) || 1; let nx = -ez / l, nz = ex / l; if (nx * (o[0][0] - q.x) + nz * (o[0][2] - q.z) < 0) { nx = -nx; nz = -nz; }
      for (const [w, t] of [[o[0], 0], [o[1], 0], [u, 1]]) { pos.push(...w); sch.push(q.x, q.z, q.h, q.w); nor.push(nx * 0.8, -0.6, nz * 0.8); tie.push(t); }
    }
    const G = new T3.BufferGeometry(); G.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3)); G.setAttribute('aSch', new T3.Float32BufferAttribute(sch, 4)); G.setAttribute('tief', new T3.Float32BufferAttribute(tie, 1));
    const m = new T3.Mesh(G, new T3.ShaderMaterial({ side: T3.DoubleSide, uniforms: Object.assign({ innen: { value: new T3.Vector3(...farbe(A.innen)) }, stein: { value: new T3.Vector3(...farbe(A.stein)) } }, wb, M.sonne),
      vertexShader: SCHOLLE.replace('attribute vec3 aKan;', '').replace('vK = aKan.z;', 'vK = 0.;').replace('p.xz += aKan.xy;', '') + ` attribute float tief; varying vec3 vP, vN; varying float vT; void main() { vec3 p = position, n = normal; scholle(p, n); vP = p; vN = n; vT = tief; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform vec3 innen, stein, sRicht, sFarbe, sHimmel; varying vec3 vP, vN; varying float vT, vK; void main() { vec3 N = normalize(vN); float h = fract(sin(dot(floor(vP * 9.), vec3(12.9, 78.2, 37.7))) * 43758.5); vec3 c = stein * (sHimmel * .8 + sFarbe * .55 * max(0., dot(N, sRicht)) + .18) * (.85 + .3 * h); c = mix(c, innen, exp(-vT * 5.) * .95); gl_FragColor = vec4(c + innen * exp(-vT * 14.) * .35, 1.); }` }));
    m.frustumCulled = false; return m;
  }
  const BODEN_VS = `attribute vec3 color; attribute vec3 aEx; varying vec3 vP, vN, vC, vE; ${SCHOLLE} void main() { vec3 p = position, n = normal; scholle(p, n); vP = position; vN = n; vC = color; vE = aEx; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
  function bodenStoff(S, wb) {
    if (!W.felder.value) W.felderSetzen(null);
    const u = Object.assign({ rausch: { value: rauschBild() }, zeit: W.zeit, bau: W.bau, felder: W.felder, zielF: W.zielF, zielC: W.zielC, linie: { value: new T3.Vector3(...farbe(S.linie || '#FFFFFF')) }, rau: { value: S.rau || 0.8 } }, M.sonne, wb);
    return new T3.ShaderMaterial({
      uniforms: u, vertexShader: BODEN_VS, fragmentShader: `uniform sampler2D rausch, felder; uniform vec4 zielF; uniform float zeit, bau, rau, riss; uniform vec3 linie, rissF, zielC; varying float vK; varying vec3 vP, vN, vC, vE; ${M.GLSL}
      void main() {
        vec2 q = vP.xz; vec4 a = texture2D(rausch, q * .19), b = texture2D(rausch, q * .83 + .37), f = texture2D(rausch, mat2(.8, .6, -.6, .8) * q * 2.6 + .11); vec3 V = normalize(cameraPosition - vP);
        /* Spielfläche ruhiger als der Rand, aber mit feinem Korn, Rissen und Steinchen */ float ruhe = max(abs(q.x) - ${(TD.COLS / 2).toFixed(1)}, abs(q.y) - ${(TD.ROWS / 2).toFixed(1)}); ruhe = mix(.42, .66, smoothstep(-.3, 1.2, ruhe)); vec3 N = normalize(normalize(vN) + (vec3(a.b - .5, 0., a.a - .5) + vec3(b.b - .5, 0., b.a - .5) * ${(0.9 * (S.fleck == null ? 1 : S.fleck)).toFixed(3)} + vec3(f.b - .5, 0., f.a - .5) * .95) * rau * ruhe);
        float fuge = (1. - smoothstep(.015, .09, b.g)) * smoothstep(.5, .62, a.r), stein = smoothstep(.66, .74, f.r);
        vec3 alb = vC * (1. + ((a.r - .5) * .55 + (b.r - .5) * ${(0.45 * (S.fleck == null ? 1 : S.fleck)).toFixed(3)} + (f.r - .5) * .34) * ruhe) * (1. - .28 * fuge) * (1. + .12 * stein), licht = vec3(0.); float gl = vE.z, ao = 1. - .4 * (1. - smoothstep(.36, .6, vE.x)) * smoothstep(.3, .44, vE.x);
        ${S.glsl || ''}
        /* Die Felder: Auf jedes helle Quadrat passt ein Turm. Kräftige Ecken, feiner Rand, beim Ziehen deutlich heller. zielF = gleitendes Zielfeld (x, z, Stärke) */
        vec2 fp = q + vec2(${(TD.COLS / 2).toFixed(1)}, ${(TD.ROWS / 2).toFixed(1)}), fc = floor(fp), fl = abs(fp - fc - .5); vec4 ft = texture2D(felder, (fc + .5) / vec2(${TD.COLS}., ${TD.ROWS}.)) * step(max(abs(q.x) - ${(TD.COLS / 2).toFixed(1)}, abs(q.y) - ${(TD.ROWS / 2).toFixed(1)}), 0.);
        float fw = (fwidth(q.x) + fwidth(q.y)) * .6, fe = length(max(fl - .33, 0.)) - .11, ecke = smoothstep(.2, .3, min(fl.x, fl.y)), rahmen = 1. - smoothstep(.013, .013 + fw, abs(fe)), innen = 1. - smoothstep(-fw, fw, fe), frei = ft.r * (1. - ft.g) * (1. - riss);
        float ln = (rahmen * (.62 + .38 * ecke) + innen * .15) * bau * frei; vec2 zl = abs(q - zielF.xy); float ze = length(max(zl - .33, 0.)) - .11, zr = (1. - smoothstep(.022, .022 + fw, abs(ze))), zi = 1. - smoothstep(-fw, fw, ze), zg = exp(-max(ze, 0.) * 9.) * .35;
        licht += rissF * rissF * smoothstep(.3, .95, vK) * riss * 2.4; vec3 c = abbilden(beleuchten(vP, N, V, alb * alb, gl, 0., ao) + licht);
        c = mix(c, linie, ln); c = mix(c, zielC, min(1., zr + zi * .42 + zg * (1. - zi)) * zielF.z);
        gl_FragColor = vec4(c, 1.);
      }`
    });
  }

  /* ================= 3 Bahn =================
     Band entlang jeder Bahn: uv = (Weg bis zum Kern, -1…1 quer). Jeder Schauplatz malt seinen Belag selbst. */
  const bahnStoff = (S, wb) => new T3.ShaderMaterial({
      uniforms: Object.assign({ rausch: { value: rauschBild() }, zeit: W.zeit, hinweis: W.hinweis }, M.sonne, wb), side: T3.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: SCHOLLE + ' varying vec2 vUv; varying vec3 vP; void main() { vec3 p = position, n = vec3(0., 1., 0.); scholle(p, n); vUv = uv; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: `uniform sampler2D rausch; uniform float zeit, hinweis, riss; varying vec2 vUv; varying vec3 vP; ${M.GLSL}
      void main() {
        float s = vUv.x, x = vUv.y, ax = abs(x); vec4 a = texture2D(rausch, vP.xz * .23), b = texture2D(rausch, vP.xz * .9 + .2), f = texture2D(rausch, vP.xz * 2.7 + .4); vec3 V = normalize(cameraPosition - vP), N = normalize(vec3((b.b - .5) * .4 + (f.b - .5) * .4, 1., (b.a - .5) * .4 + (f.a - .5) * .4)), alb = vec3(.5), licht = vec3(0.); float al = 1., gl = .1;
        ${S.belag}
        alb *= 1. + (f.r - .5) * .16;
        // Laufrichtung: wandernde Winkel
        float w = fract(s * .55 + zeit * .5 - ax * .3), p = smoothstep(.0, .04, w) * (1. - smoothstep(.13, .17, w)) * (1. - smoothstep(.42, .46, ax));
        vec3 c = abbilden(beleuchten(vP, N, V, alb * alb, gl, 0., 1.) + licht); c = mix(c, vec3(1., .42, .22), p * hinweis * (1. - riss));
        gl_FragColor = vec4(c, al);
      }`
    });
  function* bahn(S, L, y, wb) {
    const pos = [], uv = [], idx = [], hb = S.breite || 0.5;
    for (const q of L.geo.paths) {
      const P = q.pts.map(o => [wx(o.x), wz(o.y)]), a = P[0], b = P[1], l = hypot(a[0] - b[0], a[1] - b[1]) || 1, vor = []; for (let i = 52; i > 0; i--) vor.push([a[0] + (a[0] - b[0]) / l * i * 0.08, a[1] + (a[1] - b[1]) / l * i * 0.08]);
      const R = vor.concat([P[0]]); // lange Geraden unterteilen, sonst taucht das Band am gewölbten Rand unter den Boden
      for (let i = 1; i < P.length; i++) { const u = P[i - 1], v = P[i], n = Math.ceil(hypot(v[0] - u[0], v[1] - u[1]) / 0.1); for (let k = 1; k <= n; k++) R.push([u[0] + (v[0] - u[0]) * k / n, u[1] + (v[1] - u[1]) * k / n]); }
      let d = 0; const len = q.len + 52 * 0.08, base = pos.length / 3;
      for (let i = 0; i < R.length; i++) { if (i % 16 === 15) yield; const o = R[i], p = R[max(0, i - 1)], n = R[min(R.length - 1, i + 1)], k = hypot(n[0] - p[0], n[1] - p[1]) || 1, nx = -(n[1] - p[1]) / k, nz = (n[0] - p[0]) / k; if (i) d += hypot(o[0] - p[0], o[1] - p[1]);
        for (const s of [-1, 0, 1]) { const x = o[0] + nx * hb * s, z = o[1] + nz * hb * s, e = L.lage(x, z).d; pos.push(x, y + S.rund(e), z); uv.push(len - d, s); }
        if (i) { const c = base + i * 3; idx.push(c - 3, c - 2, c + 1, c - 3, c + 1, c, c - 2, c - 1, c + 2, c - 2, c + 2, c + 1); } }
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new T3.Mesh(g, bahnStoff(S, wb)); m.renderOrder = -5; return m;
  }

  /* ================= 4 Himmelsbilder ================= */
  const css = (c, a) => `rgba(${c.map(v => Math.round(clamp(v, 0, 1) * 255)).join()},${a == null ? 1 : a})`;
  function* sterne(x, w, h, r, n, band) {
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70 && band; i++) { if (i % 6 === 5) yield; const t = r(), px = t * w * 1.3 - w * 0.15, py = h * (0.36 - 0.34 * t) + (r() - 0.5) * h * 0.09, q = w * (0.05 + 0.13 * r()), g = x.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, css(band[i % band.length], 0.1)); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - q, py - q, q * 2, q * 2); }
    for (let i = 0; i < n; i++) { let px = r() * w, py = r() * h; if (band && r() < 0.5) { const t = r(); px = t * w; py = h * (0.36 - 0.34 * t) + (r() + r() - 1) * h * 0.06; } const g = r(), q = g > 0.985 ? 2.1 : g > 0.9 ? 1.25 : 0.7; x.fillStyle = css(r() < 0.15 ? [0.6, 0.8, 1] : r() < 0.15 ? [1, 0.82, 0.6] : [1, 1, 1], 0.25 + 0.75 * r() * r()); x.beginPath(); x.arc(px, py, q, 0, TAU); x.fill(); if (q > 2) { const s = x.createRadialGradient(px, py, 0, px, py, 11); s.addColorStop(0, 'rgba(190,220,255,.5)'); s.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = s; x.fillRect(px - 11, py - 11, 22, 22); } }
    x.globalCompositeOperation = 'source-over';
  }
  // Kugel mit Oberfläche: f(u, v, nx, ny, nz) → Farbe; Licht aus Richtung l, Dunst am Rand
  // Vergrößert ein kleines Bild in acht Streifen, damit kein Schritt lange dauert
  function* streifen(x, k, w, h) { for (let i = 0; i < 8; i++) { x.save(); x.beginPath(); x.rect(0, Math.round(h * i / 8), w, Math.round(h * (i + 1) / 8) - Math.round(h * i / 8)); x.clip(); x.drawImage(k, 0, 0, w, h); x.restore(); yield; } }
  function* kugel(x, X, Y, R, l, f, dunst) {
    const n = Math.ceil(R * 2), c = document.createElement('canvas'); c.width = c.height = n; const y = c.getContext('2d', { willReadFrequently: true }), d = y.createImageData(n, n), q = hypot(...l);
    for (let j = 0; j < n; j++) { if (j % 6 === 5) yield; for (let i = 0; i < n; i++) { const nx = (i + 0.5) / R - 1, ny = 1 - (j + 0.5) / R, r = nx * nx + ny * ny; if (r > 1) continue; const nz = sqrt(1 - r), s = max(0, (nx * l[0] + ny * l[1] + nz * l[2]) / q), o = f(nx, ny, nz), h = 0.03 + 1.05 * Math.pow(s, 0.8), e = Math.pow(1 - nz, 3) * s * 1.3, k = (j * n + i) * 4; for (let a = 0; a < 3; a++) d.data[k + a] = clamp(o[a] * h + dunst[a] * e, 0, 1) * 255; d.data[k + 3] = clamp((1 - sqrt(r)) * R, 0, 1) * 255; } }
    y.putImageData(d, 0, 0); const g = x.createRadialGradient(X, Y, R * 0.97, X, Y, R * 1.16); g.addColorStop(0, css(dunst, 0.55)); g.addColorStop(0.35, css(dunst, 0.14)); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, R * 1.16, 0, TAU); x.fill(); x.drawImage(c, X - R, Y - R);
  }

  /* ================= 5 Schauplätze ================= */
  const O = W.orte = {};
  const fels = (B, x, y, z, g, c, r) => { const f = M.lathe([[0, -g * 0.7], [g * (0.7 + 0.25 * r()), -g * 0.35], [g, g * 0.05, 'w'], [g * 0.93, g * 0.15], [g * (0.45 + 0.35 * r()), g * 0.62], [0, g * (0.7 + 0.35 * r())]], 6 + floor(r() * 3), { flat: true }); B.add(f, c, M.T(x, y + g * 0.25, z, r() * 0.6 - 0.3, r() * 6, r() * 0.6 - 0.3, [1, 0.75 + 0.4 * r(), 0.8 + 0.3 * r()]), M.MATT); };
  const lampen = (B, L, farbe, pfosten) => { // kleine Leuchten entlang der Bahn
    for (const p of L.geo.paths) for (let d = 0.9; d < p.len - 0.6; d += 1.5) for (const s of [-1, 1]) { const q = p.at(d), x = wx(q.x) - sin(q.a) * 0.52 * s, z = wz(q.y) + cos(q.a) * 0.52 * s; if (L.lage(x, z).w < 0.47) continue; B.add(M.cyl(0.035, 0.11, 0.01, 7), pfosten, M.T(x, -0.02, z), M.MATT); B.licht(M.sphere(0.034, 8, 6), M.T(x, 0.105, z), farbe); }
  };

  const rundum3 = (B, f) => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.4; B.add(M.sweep([[0.13 * cos(a), 0, 0.13 * sin(a)], [0.02 * cos(a), 0.2, 0.02 * sin(a)]], M.rund(0.012, 4)), f, null, M.ME); } };

  /* ---- Mondbasis: grauer Staub, Krater, Landefähre, Kuppeln, Erde am Himmel ---- */
  O.mond = {
    name: 'Mondbasis', breite: 0.43, linie: '#FFFFFF', rau: 0.8, fleck: 0.3,
    // Kleine Krater mit hellem Rand in drei Größen, dazu weiche dunkle Meere und die Spuren des Rovers
    glsl: `float mk = smoothstep(.56, .66, vE.x); alb *= 1. - .16 * smoothstep(.5, .72, texture2D(rausch, q * .045 + .13).r);
        for (int i = 0; i < 3; i++) { float m = i == 0 ? .85 : i == 1 ? 1.9 : 4.3; vec2 p = mat2(.88, .47, -.47, .88) * q * m + float(i) * 3.7, c = floor(p); vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5); float r = (.08 + .2 * h.z * h.z) * step(.34, h.x); if (r < .01) continue;
          vec2 o = (p - c - .32 - .36 * h.xy) * mat2(.88, -.47, .47, .88); float e = length(o) / r + (b.r - .5) * .22; if (e > 1.7) continue; float in1 = 1. - smoothstep(.82, 1., e), wall = smoothstep(.8, 1.02, e) * (1. - smoothstep(1.05, 1.65, e)); vec2 d = o / max(length(o), .001);
          N = normalize(N + vec3(d.x, 0., d.y) * (wall * .5 - in1 * e * .85) * mk); alb *= 1. + mk * (wall * .13 - in1 * .13); }
        { float w = abs(vE.x - 1.02 - .1 * sin(q.x * 1.3 + q.y * .7)), sp = (1. - smoothstep(.018, .03, abs(w - .085))) * smoothstep(.4, .55, a.g + a.r * .4); alb *= 1. - .16 * sp * (.6 + .4 * step(.5, fract((q.x + q.y) * 9.))); }`,
    licht: { richt: [-0.62, 0.62, 0.36], sonne: [1.95, 1.86, 1.68], himmel: [0.3, 0.36, 0.5], boden: [0.2, 0.2, 0.23], stark: 0.86 },
    vorbereiten(L, r) {
      const K = this.krater = []; for (let i = 0; i < 26; i++) { const a = r() * TAU, d = 0.6 + r() * 3.5; K.push([cos(a) * (RX + d) * (abs(cos(a)) > 0.5 ? 1 : 1.2), sin(a) * (RZ + d), 0.3 + 0.75 * r() * r()]); }
      for (let i = 0; i < 90; i++) { const x = (r() - 0.5) * 8, z = (r() - 0.5) * 11, g = 0.06 + 0.13 * r() * r(), l = L.lage(x, z); if (l.w > 0.6 + g && l.s > 0.4) K.push([x, z, g]); }
      this.kraterFeld = []; for (const [x, z, m] of L.sperr) if (m > 1 && r() < 0.5) { K.push([x, z, 0.44 * m]); this.kraterFeld.push(x + ',' + z); }
    },
    mulde(x, z) { let y = 0; for (const [a, b, g] of this.krater) { const e = hypot(x - a, z - b) / g; if (e < 1.5) y += g * (e < 1 ? -0.27 * (1 - e * e) + 0.13 * Math.pow(e, 6) : 0.13 * (1 - glatt(1, 1.5, e))); } return y; },
    hoehe(x, z, l) {
      let y = this.mulde(x, z) + (fbm(x * 0.7 + 5, z * 0.7, 4) - 0.5) * (0.035 + 0.55 * glatt(0.1, 1.6, l.d)); const w = l.w + (noise(x * 5, z * 5) - 0.5) * 0.05;
      y = y * glatt(0.46, 0.68, w) + 0.05 * glatt(0.46, 0.56, w) * (1 - glatt(0.56, 0.74, w)) - 0.055 * (1 - glatt(0.42, 0.52, w)); return y;
    },
    farbe(x, z, l) { const a = fbm(x * 0.5 + 3, z * 0.5 + 8, 4), h = 0.455 + (a - 0.5) * lerp(0.16, 0.4, glatt(0, 1.2, l.d)) + min(0.1, max(-0.14, this.mulde(x, z) * 1.6)); return [h * 0.94, h * 0.985, h * 1.12]; },
    belag: `float spur = smoothstep(.36, .39, ax) * (1. - smoothstep(.62, .65, ax)), st = smoothstep(.22, .34, abs(fract(s * 4.6 + ax * 1.6) - .5)), rand = smoothstep(.84, .87, ax) * (1. - smoothstep(.94, .97, ax)), platte = step(.5, fract(s * 1.6)), pl = fract(s * 1.6), fu = min(pl, 1. - pl) / 1.6, pn = fract(sin(floor(s * 1.6) * 12.9) * 437.5);
        alb = vec3(.70, .69, .685) * (.93 + .12 * pn) * (1. + (a.r - .5) * .08 + (b.r - .5) * .07 + (f.r - .5) * .08); alb *= 1. - .5 * (1. - smoothstep(.006, .016, fu)) * step(ax, .84); alb *= 1. - .34 * (1. - smoothstep(.012, .03, length(vec2(fu - .05, (ax - .27) * .43)))); alb *= 1. + .1 * (smoothstep(.014, .02, fu) - smoothstep(.022, .034, fu)); alb *= 1. - spur * (.16 + .24 * st); alb = mix(alb, mix(vec3(.93, .94, .97), vec3(.96, .60, .20), platte), rand); al = 1. - smoothstep(.95, 1., ax);`,
    *ausstatten(B, L, r, S) {
      const G = ['#8D919C', '#797D8A', '#A2A5AF'], y = (x, z) => S.hoch(x, z), T = M.T;
      yield; for (const [x, z, m] of L.sperr) if (!S.kraterFeld.includes(x + ',' + z)) { fels(B, x - 0.06 * m, 0, z + 0.04 * m, (0.32 + 0.06 * r()) * m, G[0], r); fels(B, x + 0.27 * m, 0, z - 0.17 * m, 0.16 * m, G[1], r); fels(B, x + 0.15 * m, 0, z + 0.3 * m, 0.11 * m, G[2], r); fels(B, x - 0.3 * m, 0, z - 0.2 * m, 0.09 * m, G[1], r); } else { fels(B, x + 0.36 * m, 0, z + 0.3 * m, 0.09, G[1], r); fels(B, x - 0.4 * m, 0, z - 0.12 * m, 0.07, G[0], r); }
      yield; for (let i = 0; i < 60; i++) { if (i % 8 === 7) yield; const a = r() * TAU, d = 0.15 + r() * 2.6, x = cos(a) * (RX + d), z = sin(a) * (RZ + d), g = 0.06 + 0.22 * r() * r(); if (L.lage(x, z).w > 0.6 + g) fels(B, x, y(x, z), z, g, G[i % 3], r); }
      yield; for (let i = 0; i < 150; i++) { if (i % 8 === 7) yield; const x = (r() - 0.5) * 8, z = (r() - 0.5) * 11; if (L.lage(x, z).w > 0.6) fels(B, x, -0.005, z, 0.02 + 0.03 * r(), G[i % 3], r); }
      yield; const frei = (x, z, g) => L.lage(x, z).w > 0.62 + g;
      // Landefähre mit Goldfolie
      yield; const belegt = [], gut = (x, z, g) => frei(x, z, g) && belegt.every(q => hypot(q[0] - x, q[1] - z) > (g + q[2]) * 0.8), aussen = (x, z, g) => { const X = TD.COLS / 2 + g * 0.9, Z = TD.ROWS / 2 + g * 0.9, a = X - abs(x), b = Z - abs(z); return a <= 0 || b <= 0 ? [x, z] : a < b ? [Math.sign(x) * X, z] : [x, Math.sign(z) * Z]; }, steht = (x, z, g, f) => { [x, z] = aussen(x, z, g); if (!gut(x, z, g)) x = -x; if (!gut(x, z, g)) return; belegt.push([x, z, g]); B.push(T(x, y(x, z), z)); f(); B.pop(); };
      yield; steht(-2.35, -6.2, 0.6, () => {
        B.push(T(0, 0, 0, 0, 0.5, 0, 1.15)); B.add(M.prism(8, 0.36, 0.26, 0.05), '#E3A53A', T(0, 0.24, 0), M.ME); B.add(M.prism(8, 0.27, 0.3, 0.07), '#DDE3EC', T(0, 0.5, 0), M.LACK); B.licht(M.box(0.03, 0.09, 0.1, 0.01), T(0.25, 0.68, 0.06), '#FFE6A0'); B.licht(M.box(0.1, 0.09, 0.03, 0.01), T(0.05, 0.68, 0.25), '#FFE6A0'); B.add(M.cyl(0.1, 0.09, 0.015, 12, 0.07), '#8B95A6', T(0, 0.79, 0), M.ME); B.add(M.cyl(0.17, 0.14, 0.01, 14, 0.09), '#4A5164', T(0, 0.1, 0), M.ME);
        for (let i = 0; i < 4; i++) { const a = i * H + H / 2; B.push(T(0, 0, 0, 0, -a, 0)); B.add(M.sweep([[0.3, 0.42, 0], [0.58, 0.03, 0]], M.rund(0.03, 5)), '#C6CEDA', null, M.ME); B.add(M.sweep([[0.3, 0.26, 0], [0.55, 0.06, 0]], M.rund(0.018, 4)), '#C6CEDA', null, M.ME); B.add(M.cyl(0.11, 0.035, 0.01, 12), '#E3A53A', T(0.59, 0, 0), M.ME); B.pop(); } B.pop(); });
      // Wohnkuppeln mit Verbindungsröhre
      yield; steht(1.35, -6.35, 0.75, () => {
        for (const [x, z, g] of [[0, 0, 0.5], [0.82, 0.16, 0.34]]) { B.add(M.cyl(g * 1.04, 0.12, 0.03, 26), '#6C778C', T(x, 0, z), M.ME); B.add(M.dome(g, g * 0.82, 26, 9), '#EEF2F7', T(x, 0.1, z), M.LACK); for (let i = 0; i < 9; i++) { const a = i * TAU / 9; B.licht(M.box(0.02, g * 0.17, g * 0.24, 0.005), T(x + g * 0.955 * cos(a), 0.1 + g * 0.26, z + g * 0.955 * sin(a), 0, -a, 0.3), i % 3 ? '#FFD98A' : '#8FE6FF'); } B.add(M.wulst(g * 0.62, 0.02, 24), '#F0803A', T(x, 0.1 + g * 0.64, z), M.LACK); }
        B.add(M.cyl(0.11, 0.6, 0.01, 12), '#AEB8C8', M.laengsX(0.2, 0.14, 0.05), M.ME); });
      // Solarfeld
      yield; for (let i = 0; i < 3; i++) steht(-0.75 + i * 0.5, -5.95 - 0.1 * i, 0.2, () => { B.add(M.cyl(0.02, 0.24, 0, 6), '#AEB8C8', null, M.ME); B.push(T(0, 0.27, 0, 0.75, 0.3, 0)); B.add(M.box(0.42, 0.025, 0.3, 0.008), '#1D3F8F', null, { gloss: 1, edge: 1 }); for (const q of [-0.1, 0.0, 0.1]) B.add(M.box(0.006, 0.028, 0.29, 0), '#9DB9F0', T(q, 0.001, 0), M.MATT); B.pop(); });
      // Funkmast
      yield; steht(3.05, -5.85, 0.2, () => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3; B.add(M.sweep([[0.17 * cos(a), 0, 0.17 * sin(a)], [0.02 * cos(a), 1.25, 0.02 * sin(a)]], M.rund(0.016, 4)), i ? '#E8EDF4' : '#E24A33', null, M.LACK); } for (const h of [0.3, 0.6, 0.9]) B.add(M.reif(0.14 * (1 - h / 1.35), 0.01, 10), '#E8EDF4', T(0, h, 0), M.LACK); B.licht(M.sphere(0.045, 8, 6), T(0, 1.29, 0), '#FF4A3A'); });
      // Unterer Rand: Kisten, Fässer, Flagge
      yield; steht(-2.6, 5.85, 0.3, () => { for (const [x, h, z, g, c] of [[0, 0, 0, 0.3, '#E98A2C'], [0.34, 0, 0.05, 0.26, '#4C84C9'], [0.1, 0.3, 0.02, 0.24, '#DDE3EC']]) B.add(M.box(g, g, g, 0.03), c, T(x, h + g / 2, z, 0, x * 2 + 0.2, 0), M.LACK); });
      yield; steht(2.5, 5.8, 0.3, () => { for (let i = 0; i < 3; i++) { B.add(M.cyl(0.12, 0.3, 0.02, 14), ['#3FA66B', '#E9EDF3', '#3FA66B'][i], T(i * 0.27, 0, (i % 2) * 0.16), M.LACK); B.add(M.wulst(0.121, 0.012, 14), '#FFC23D', T(i * 0.27, 0.16, (i % 2) * 0.16), M.LACK); } });
      // Landeplatz mit Startrakete, Container, Bohrturm, Pipeline, Fußspuren der Mannschaft
      yield; steht(0.15, 6.35, 0.95, () => { B.push(T(0, 0.1, 0, 0.5, 0, 0));
        B.add(M.cyl(0.92, 0.35, 0.025, 8), '#59637A', T(0, -0.28, 0), M.ME); B.add(M.cyl(0.8, 0.02, 0.005, 32), '#3C4458', T(0, 0.07, 0), M.MATT); B.add(M.reif(0.66, 0.026, 36), '#FFC23D', T(0, 0.095, 0), M.LACK);
        for (const [x, z, a, b] of [[-0.17, 0, 0.07, 0.46], [0.17, 0, 0.07, 0.46], [0, 0, 0.3, 0.07]]) B.add(M.box(a, 0.012, b, 0.003), '#F4F7FB', T(x, 0.092, z), M.MATT);
        for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; B.add(M.cyl(0.03, 0.06, 0.006, 8), '#2A3042', T(0.83 * cos(a), 0.07, 0.83 * sin(a)), M.MATT); B.licht(M.sphere(0.026, 8, 6), T(0.83 * cos(a), 0.145, 0.83 * sin(a)), i % 2 ? '#8FE6FF' : '#FF8A3C'); } B.pop(); });
      yield; const container = (x, z, a, f, h) => steht(x, z, 0.34, () => { for (let i = 0; i < h; i++) { B.push(T(0, 0.14 + i * 0.28, 0, 0, a + i * 0.12, 0)); B.add(M.box(0.62, 0.27, 0.27, 0.018), f[i % f.length], null, M.LACK); for (let k = 0; k < 7; k++) for (const s of [-1, 1]) B.add(M.box(0.03, 0.2, 0.012, 0.002), f[i % f.length], T(-0.25 + k * 0.083, 0, s * 0.138), M.MATT); for (const s of [-1, 1]) B.add(M.box(0.012, 0.21, 0.02, 0.002), '#DDE3EC', T(0.312, 0, s * 0.05), M.ME); B.pop(); } });
      yield; container(-3.35, 5.55, 0.35, ['#D9532E', '#3E7BC9'], 2); container(3.35, 6.35, -0.5, ['#E9EDF3', '#E9A02C'], 1);
      yield; steht(-3.75, -4.4, 0.3, () => { for (let i = 0; i < 4; i++) { const a = i * H + H / 2; B.add(M.sweep([[0.26 * cos(a), 0, 0.26 * sin(a)], [0.07 * cos(a), 0.95, 0.07 * sin(a)]], M.rund(0.02, 4)), '#F0A22E', null, M.LACK); } for (const h of [0.25, 0.5, 0.75]) B.add(M.reif(0.25 - h * 0.2, 0.012, 4), '#F0A22E', T(0, h, 0, 0, H / 2, 0), M.LACK); B.add(M.cyl(0.05, 0.9, 0.01, 10), '#8B95A6', T(0, 0.02, 0), M.ME); B.add(M.cyl(0.1, 0.12, 0.02, 12), '#DDE3EC', T(0, 0.93, 0), M.LACK); B.licht(M.sphere(0.03, 8, 6), T(0, 1.09, 0), '#FF5A4D'); for (let i = 0; i < 5; i++) fels(B, 0.33 * cos(i * 1.3), 0, 0.33 * sin(i * 1.3), 0.07, G[i % 3], r); });
      // Pipeline am rechten Rand entlang
      yield; { const p = []; for (let i = 0; i <= 14; i++) { const z = lerp(-4.6, 4.4, i / 14), x = RX + 0.42 + 0.1 * sin(z * 0.9); p.push([x, y(x, z) + 0.13 + 0.62 * (1 - glatt(0.45, 1.25, L.lage(x, z).w)), z]); } B.add(M.sweep(p, M.rund(0.052, 7)), '#C9D2DF', null, M.ME); for (let i = 0; i <= 14; i += 2) { const [x, h, z] = p[i]; B.add(M.box(0.16, 0.16, 0.05, 0.012), '#5C667A', T(x, h - 0.09, z), M.MATT); B.add(M.wulst(0.062, 0.014, 12), i % 4 ? '#F0803A' : '#3E7BC9', T(x, h, z, H, 0, 0), M.LACK); } const [x, h, z] = p[7]; B.add(M.sphere(0.13, 14, 9), '#E9EDF3', T(x, h, z), M.LACK); B.licht(M.box(0.02, 0.05, 0.08, 0.004), T(x - 0.125, h + 0.02, z), '#6BFF9A'); }
      // Astronauten bei der Arbeit
      yield; const mann = (x, z, a, f, arm) => steht(x, z, 0.1, () => { B.push(T(0, 0, 0, 0, a, 0, 1.15)); for (const s of [-1, 1]) { B.add(M.box(0.05, 0.1, 0.045, 0.015), '#E9EDF3', T(0, 0.05, s * 0.032), M.LACK); B.add(M.box(0.075, 0.03, 0.05, 0.01), '#5C667A', T(0.012, 0.015, s * 0.032), M.MATT); } B.add(M.box(0.085, 0.12, 0.13, 0.03), '#F4F7FB', T(0, 0.155, 0), M.LACK); B.add(M.box(0.06, 0.13, 0.1, 0.02), f, T(-0.065, 0.165, 0), M.LACK); B.add(M.sphere(0.062, 12, 8), '#F4F7FB', T(0, 0.265, 0), M.LACK); B.add(M.sphere(0.05, 12, 8), '#F2A93B', T(0.022, 0.268, 0), { gloss: 1, metal: 0.6 }); B.add(M.sweep([[0, 0.2, 0.07], [0.05, arm ? 0.28 : 0.13, 0.11], [0.08, arm ? 0.36 : 0.14, 0.1]], M.rund(0.02, 5)), '#E9EDF3', null, M.LACK); B.add(M.sweep([[0, 0.2, -0.07], [0.05, 0.13, -0.1], [0.1, 0.15, -0.07]], M.rund(0.02, 5)), '#E9EDF3', null, M.LACK); B.pop(); });
      yield; mann(-1.45, 5.75, -0.6, '#F0803A', 1); mann(1.55, 5.65, 2.4, '#3E7BC9', 0); mann(-3.95, 1.2, 0.4, '#F0803A', 1); mann(3.98, -2.4, 3.0, '#3FA66B', 0); mann(0.35, -5.6, 1.2, '#3E7BC9', 1);
      // Flagge und Messgeräte
      yield; steht(-0.95, 5.5, 0.1, () => { B.add(M.cyl(0.012, 0.62, 0, 6), '#E9EDF3', null, M.ME); B.add(M.warp(M.box(0.36, 0.22, 0.014, 0.003), (a, b, c) => [a, b + 0.018 * sin(a * 16), c + 0.03 * sin(a * 13)]), '#2FA8FF', T(0.19, 0.5, 0), M.LACK); B.licht(M.okta(0.05, 0.05, 4), T(0.19, 0.5, 0.03), '#FFFFFF'); });
      yield; for (const [x, z] of [[-3.98, -1.6], [3.95, 3.1], [-3.9, 3.7]]) { yield; steht(x, z, 0.12, () => { rundum3(B, '#AEB8C8'); B.add(M.box(0.15, 0.08, 0.12, 0.016), '#E3A53A', T(0, 0.22, 0), M.ME); B.add(M.lathe([[0, 0], [0.05, 0.008], [0.09, 0.04, 'w'], [0.095, 0.048], [0.05, 0.02], [0, 0.014]], 14), '#F4F7FB', T(0.02, 0.27, 0, 0.4, 0, -0.5), M.LACK); B.licht(M.sphere(0.018, 7, 5), T(-0.06, 0.28, 0.04), '#6BFF9A'); }); }
      // Eisadern in den Randkratern
      yield; for (const [x, z, g] of this.krater.slice(0, 26)) if (g > 0.55 && frei(x, z, g)) for (let i = 0; i < 6; i++) { const a = r() * TAU, d = g * 0.35 * r(), X = x + d * cos(a), Z = z + d * sin(a); B.add(M.lathe([[0.05, 0], [0.04, 0.07, 'w'], [0, 0.13 + 0.1 * r()]], 5, { flat: true }), '#A9E4FF', T(X, y(X, Z) - 0.02, Z, (r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8), { gloss: 1, edge: 1 }); }
      yield; lampen(B, L, '#8FE6FF', '#5C667A');
    },
    *himmel(c) {
      const x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height, r = TD.rng(11); x.fillStyle = '#04060F'; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, 0, 0, h * 0.5); g.addColorStop(0, '#0B1330'); g.addColorStop(1, '#04060F'); x.fillStyle = g; x.fillRect(0, 0, w, h * 0.5);
      yield; yield* sterne(x, w, h, r, 900, [[0.35, 0.45, 0.9], [0.55, 0.35, 0.8], [0.8, 0.6, 0.7]]);
      yield; const meer = farbe('#1560C4'), tief = farbe('#0A3A8A'), gruen = farbe('#3C8F4A'), sand = farbe('#C2A66B'), eis = [1, 1, 1];
      yield; yield* kugel(x, w * 0.67, h * 0.135, w * 0.2, [-0.8, 0.45, 0.55], (a, b, z) => { const u = a * 2.2 + z * 0.8, v = b * 2.2 - z * 0.3, k = fbm(u + 4.2, v + 1.7, 6); let o = k > 0.53 ? mische(gruen, sand, glatt(0.55, 0.68, k + 0.1 * noise(u * 6, v * 6))) : mische(tief, meer, glatt(0.35, 0.53, k)); if (abs(b) > 0.82 + 0.1 * (k - 0.5)) o = eis; const wo = glatt(0.5, 0.72, fbm(u * 1.8 + 9 + 0.8 * fbm(u * 2, v * 2, 3), v * 3.2, 5)); return mische(o, eis, wo * 0.95); }, [0.35, 0.65, 1]);
    },
    *bewegt(L, S) { // Rover fährt am Horizont, Frachter zieht über das Feld
      const rover = teil(B => { for (const s of [-1, 1]) for (const q of [-0.17, 0, 0.17]) B.add(M.cyl(0.075, 0.06, 0.015, 12, null, true), '#2A2F3B', M.T(q, 0.075, s * 0.13 - 0.03, H, 0, 0), M.MATT); B.add(M.box(0.44, 0.09, 0.2, 0.025), '#E9EDF3', M.T(0, 0.17, 0), M.LACK); B.add(M.box(0.16, 0.13, 0.18, 0.03), '#F08A2E', M.T(0.08, 0.27, 0), M.LACK); B.licht(M.box(0.02, 0.06, 0.13, 0.005), M.T(0.165, 0.285, 0), '#9FE8FF'); B.add(M.cyl(0.01, 0.26, 0, 5), '#AEB8C8', M.T(-0.14, 0.2, 0.05), M.ME); B.licht(M.sphere(0.022, 7, 5), M.T(-0.14, 0.47, 0.05), '#FF5A4D'); });
      yield; const schiff = frachter(); return { teile: [rover, schiff], update(t, dt, fx) {
        const u = (t * 0.045) % 1, x = lerp(-5.5, 5.5, u), z = -7.0 + 0.25 * sin(x * 1.3), e = 0.05; rover.position.set(x, S.hoch(x, z), z); rover.rotation.set(0, -Math.atan2(0.325 * cos(x * 1.3), 1), Math.atan2(S.hoch(x + e, z) - S.hoch(x - e, z), 2 * e)); if (dt > 0 && Math.random() < 0.3) { const p = fx.neu('rauch', x - 0.2, rover.position.y + 0.05, z, 0.9, 0.12, 0.4, '#B9BDC9', 0.28, 0); p.vy = 0.12; }
        flug(schiff, t, fx);
      } };
    }
  };

  /* ---- Glutwelt: schwarzer Basalt, Lavaseen, Steindamm, Vulkan am Horizont ---- */
  O.glut = {
    name: 'Glutwelt', linie: '#FFD9A8', rau: 1.25,
    licht: { richt: [0.5, 0.66, 0.42], sonne: [1.9, 1.45, 1.05], himmel: [0.42, 0.34, 0.44], boden: [0.42, 0.15, 0.08], stark: 0.8 },
    maske(x, z, l) { const n = fbm(x * 0.55 + 21, z * 0.55 + 4, 4), a = glatt(0.25, 1.1, l.d) * glatt(0.4, 0.62, n) * glatt(0.55, 1.0, l.w), s = l.s < 0.6 ? 1 - glatt(0.3, 0.46, l.s + (noise(x * 4, z * 4) - 0.5) * 0.16) : 0; return max(a, s); },
    hoehe(x, z, l) {
      const m = this.maske(x, z, l), sch = (fbm(x * 1.1, z * 1.1 + 7, 4) - 0.5); let y = sch * (0.05 + 0.75 * glatt(0.1, 1.5, l.d)); y = lerp(y, -0.11, glatt(0.3, 0.6, m)); y += 0.05 * glatt(0.12, 0.35, m) * (1 - glatt(0.35, 0.6, m));
      return y * glatt(0.5, 0.64, l.w) + 0.035 * (1 - glatt(0.47, 0.53, l.w)); // Damm liegt etwas höher
    },
    farbe(x, z, l) { const a = fbm(x * 0.7 + 13, z * 0.7, 4), h = 0.3 + (a - 0.5) * 0.28; return mische([h * 1.02, h * 0.93, h * 1.0], [h * 1.5, h * 0.9, h * 0.72], glatt(0.52, 0.72, fbm(x * 0.4, z * 0.4 + 31, 3)) * 0.6); },
    glanz() { return 0.32; },
    glsl: `float ri = texture2D(rausch, q * .31 + a.r * .04).g, glut = (1. - smoothstep(.015, .1, ri)) * smoothstep(.5, .68, texture2D(rausch, q * .07 + .3).r + .06 * sin(zeit * .7 + q.x)) * smoothstep(.56, .7, vE.x);
        alb *= 1. - .35 * (1. - smoothstep(.03, .16, ri)); licht += vec3(1.5, .34, .05) * glut * mix(.3, 1.1, smoothstep(.5, 1., ruhe));
        float la = smoothstep(.42, .56, vE.y + (b.r - .5) * .12);
        if (la > .0) { float f1 = texture2D(rausch, q * .16 + vec2(zeit * .008, zeit * .004)).r, f2 = texture2D(rausch, q * .37 - vec2(zeit * .011, -zeit * .007) + f1 * .22).g, kr = smoothstep(.1, .42, f2 * (.55 + f1)); vec3 lv = mix(vec3(2.6, 1.15, .18), vec3(1.25, .2, .02), smoothstep(.0, .55, kr)); lv = mix(lv, vec3(.16, .03, .025), smoothstep(.45, .95, kr) * .9); licht = mix(licht, lv, la); alb *= 1. - la; gl *= 1. - la; }
        else licht += vec3(.9, .2, .03) * smoothstep(.02, .42, vE.y) * .28;`,
    belag: `float r1 = floor(s * 1.5), v = mod(r1, 2.) * .5, q1 = fract(s * 1.5), q2 = fract(x * 1.15 + .5 + v * .87), fk = min(min(q1, 1. - q1) / 1.5, min(q2, 1. - q2) / 2.3), st = fract(sin(dot(vec2(r1, floor(x * 1.15 + .5 + v * .87)), vec2(12.7, 78.2))) * 437.5);
        alb = mix(vec3(.5, .455, .43), vec3(.62, .57, .53), st) * (1. + (a.r - .5) * .35 + (b.r - .5) * .45); float fu = 1. - smoothstep(.012, .04, fk + (b.r - .5) * .02); alb *= 1. - .62 * fu; gl = .2;
        float ka = smoothstep(.79, .84, ax + (b.r - .5) * .06), fl = texture2D(rausch, vec2(s * .35 + zeit * .06, x * .5)).r; licht = mix(vec3(0.), mix(vec3(1.4, .22, .02), vec3(2.6, 1.2, .2), smoothstep(.35, .7, fl)), ka); alb *= 1. - ka; al = 1. - smoothstep(.95, 1., ax);`,
    vorbereiten() {},
    *ausstatten(B, L, r, S) {
      const G = ['#4A3F48', '#5C4A4C', '#3A323C'], y = (x, z) => S.hoch(x, z), T = M.T;
      yield; for (const [x, z] of L.sperr) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + r(), d = 0.42 + 0.05 * r(); if (L.lage(x + d * cos(a), z + d * sin(a)).w > 0.6) fels(B, x + d * cos(a), -0.02, z + d * sin(a), 0.07 + 0.07 * r(), G[i % 3], r); }
      yield; const saeule = (x, z, n, g) => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = g * sqrt(r()) * 1.3, h = 0.15 + 0.75 * r() * (1.2 - d / g * 0.6), X = x + d * cos(a), Z = z + d * sin(a); if (L.lage(X, Z).w < 0.68) continue; B.add(M.prism(6, 0.1 + 0.03 * r(), h, 0.02), G[i % 3], T(X, y(X, Z) - 0.05, Z, 0, r(), 0), { gloss: 0.3, edge: 0.6 }); } };
      yield; saeule(-2.9, -5.95, 16, 0.55); saeule(3.0, -5.8, 12, 0.42); saeule(-3.1, 5.8, 9, 0.35); saeule(2.7, 5.9, 12, 0.45);
      yield; for (let i = 0; i < 46; i++) { if (i % 8 === 7) yield; const a = r() * TAU, d = 0.2 + r() * 2.4, x = cos(a) * (RX + d), z = sin(a) * (RZ + d), g = 0.07 + 0.2 * r() * r(), l = L.lage(x, z); if (l.w > 0.66 + g && S.maske(x, z, l) < 0.3) fels(B, x, y(x, z), z, g, G[i % 3], r); }
      yield; for (let i = 0; i < 60; i++) { if (i % 8 === 7) yield; const x = (r() - 0.5) * 7.2, z = (r() - 0.5) * 10.2, l = L.lage(x, z); if (l.w > 0.62 && l.s > 0.5) fels(B, x, -0.005, z, 0.02 + 0.03 * r(), G[i % 3], r); }
      // Glimmende Obsidiannadeln und Feuerkristalle
      yield; const nadel = (x, z, n, g) => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = g * sqrt(r()), X = x + d * cos(a), Z = z + d * sin(a), l = L.lage(X, Z); if (l.w < 0.7 || S.maske(X, Z, l) > 0.4) continue; const h = 0.16 + 0.34 * r(), q = 0.035 + 0.035 * r(), heiss = r() < 0.4, f = M.lathe([[q, 0], [q * 1.15, h * 0.3, 'w'], [q * 0.8, h * 0.75, 'w'], [0, h]], 5, { flat: true }), t = T(X, y(X, Z) - 0.02, Z, (r() - 0.5) * 0.9, r() * 6, (r() - 0.5) * 0.9); if (heiss) B.licht(f, t, i % 2 ? '#FF7A2E' : '#FFB347', 0.9); else B.add(f, '#2B1F33', t, { gloss: 1, edge: 1 }); } };
      yield; nadel(-3.95, -2.6, 12, 0.35); nadel(3.95, 0.6, 12, 0.35); nadel(-3.95, 3.2, 10, 0.32); nadel(0.9, 5.7, 14, 0.45); nadel(3.9, -4.4, 10, 0.3); nadel(-1.0, -5.7, 10, 0.4);
      yield; const frei = (x, z, g) => { const l = L.lage(x, z); return l.w > 0.62 + g && S.maske(x, z, l) < 0.35; };
      yield; const belegt = [], steht = (x, z, g, f) => { for (const [a, b] of [[x, z], [-x, z], [x * 0.7, z * 1.04], [-x * 0.7, z * 1.04]]) if (frei(a, b, g) && belegt.every(q => hypot(q[0] - a, q[1] - b) > (g + q[2]) * 1.5 + 0.2)) { belegt.push([a, b, g]); B.push(T(a, y(a, b), b)); f(); B.pop(); return true; } };
      // Gerippe eines Lavawurms
      yield; steht(-2.0, 5.95, 0.4, () => { B.push(T(0, 0, 0, 0, 0.35, 0)); for (let i = 0; i < 7; i++) { const x = -0.75 + i * 0.23, g = 0.36 * sin((i + 1.4) / 8.4 * Math.PI) + 0.06; for (const s of [-1, 1]) B.add(M.sweep(M.kurve([[x, 0.02, s * g * 0.75], [x + 0.03, g * 0.85, s * g * 0.95], [x + 0.06, g * 1.45, s * g * 0.25]], 7), M.rund(0.034, 5), { rad: t => 1.15 - 0.75 * t }), '#E8D3B4', null, M.MATT); B.add(M.sphere(0.055, 8, 6), '#D9BF99', T(x + 0.05, g * 1.42, 0), M.MATT); } B.add(M.sphere(0.19, 12, 8), '#E8D3B4', T(0.98, 0.17, 0, 0, 0, -0.2, [1.35, 0.8, 0.9]), M.MATT); for (const s of [-1, 1]) { B.licht(M.sphere(0.04, 8, 6), T(1.12, 0.23, s * 0.1), '#FF6A22'); B.add(M.lathe([[0.03, 0], [0, 0.15]], 5, { flat: true }), '#F4E6CC', T(1.2, 0.1, s * 0.07, 0, 0, -2.4), M.MATT); } B.pop(); });
      // Bergbaustation: Turm, Rohre, Tank
      yield; steht(2.3, 5.95, 0.35, () => { B.add(M.box(0.62, 0.1, 0.5, 0.02), '#4A5164', T(0, 0.05, 0), M.ME); for (const s of [-1, 1]) for (const q of [-1, 1]) B.add(M.sweep([[s * 0.24, 0.08, q * 0.18], [s * 0.1, 0.82, q * 0.08]], M.rund(0.022, 4)), '#E8A02C', null, M.LACK); B.add(M.box(0.3, 0.15, 0.24, 0.03), '#DDE3EC', T(0, 0.88, 0), M.LACK); B.licht(M.box(0.24, 0.05, 0.012, 0.003), T(0, 0.89, 0.122), '#9FE8FF'); B.add(M.cyl(0.055, 0.8, 0.01, 10), '#8B95A6', T(0, 0.05, 0), M.ME); B.add(M.cyl(0.15, 0.3, 0.05, 16), '#C4502C', T(0.44, 0, 0.06), M.LACK); B.add(M.wulst(0.152, 0.014, 16), '#FFC23D', T(0.44, 0.17, 0.06), M.LACK); B.add(M.sweep(M.kurve([[0.44, 0.3, 0.06], [0.42, 0.45, 0.04], [0.15, 0.42, 0.02]], 7), M.rund(0.028, 6)), '#AEB8C8', null, M.ME); B.licht(M.sphere(0.03, 8, 6), T(0, 1.0, 0), '#FF5A4D'); });
      yield; for (const [x, z, a] of [[-3.95, 0.6, 0.3], [3.98, 3.0, -0.4], [2.4, -5.6, 0.8]]) { yield; steht(x, z, 0.14, () => { B.push(T(0, 0, 0, 0, a, 0)); rundum3(B, '#8B95A6'); B.add(M.box(0.17, 0.09, 0.13, 0.016), '#E8A02C', T(0, 0.23, 0), M.LACK); B.add(M.cyl(0.035, 0.12, 0.01, 10), '#DDE3EC', T(0.03, 0.27, 0), M.LACK); B.licht(M.sphere(0.024, 8, 6), T(0.03, 0.41, 0), '#8FE6FF'); B.pop(); }); }
      // Felsnasen mit glühenden Adern
      yield; for (let i = 0; i < 16; i++) { if (i % 8 === 7) yield; const a = i / 16 * TAU + 0.2, x = cos(a) * (RX + 0.75 + r() * 0.7), z = sin(a) * (RZ + 0.75 + r() * 0.7); if (!frei(x, z, 0.12)) continue; const g = 0.2 + 0.16 * r(), Y = y(x, z); fels(B, x, Y, z, g, G[i % 3], r); B.licht(M.sweep([[x - g * 0.5, Y + 0.03, z + g * 0.85], [x - g * 0.1, Y + g * 0.35, z + g * 0.86], [x + g * 0.2, Y + g * 0.3, z + g * 0.9], [x + g * 0.5, Y + 0.02, z + g * 0.95]], M.rund(0.016, 4)), null, '#FF6A22'); }
      // Vulkan am Horizont
      yield; const X = 0.9, Z = -7.35, Y = y(X, Z) - 0.25, berg = M.warp(M.lathe([[1.5, 0], [1.05, 0.32], [0.68, 0.75], [0.44, 1.12], [0.36, 1.26, 'w'], [0.29, 1.27], [0.24, 1.12], [0, 1.08]], 26), (a, b, c) => { const k = 1 + 0.16 * (noise(a * 3 + 9, c * 3) - 0.5) * 2 + 0.1 * sin(Math.atan2(c, a) * 7); return [a * k, b, c * k]; });
      yield; B.add(berg, '#4B3A42', T(X, Y, Z), M.MATT); B.licht(M.cyl(0.27, 0.02, 0, 18), T(X, Y + 1.12, Z), '#FFB43A'); for (const [a, l] of [[1.2, 1], [1.95, 0.7], [0.55, 0.55]]) { const p = []; for (let i = 0; i <= 8; i++) { const u = i / 8 * l, R = lerp(0.36, 1.22, Math.pow(u, 1.25)), w = a + 0.18 * sin(u * 7); p.push([X + R * cos(w), Y + 1.27 - 1.1 * Math.pow(u, 0.72) + 0.03, Z + R * sin(w)]); } B.licht(M.sweep(p, M.rund(0.055, 5), { rad: t => 1.1 - 0.5 * t }), null, '#FF7A22'); }
      yield; lampen(B, L, '#FFC46B', '#2E2830'); S.krater = [X, Y + 1.3, Z];
    },
    *himmel(c) {
      const x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height, r = TD.rng(23), g = x.createLinearGradient(0, 0, 0, h * 0.4); g.addColorStop(0, '#12061A'); g.addColorStop(0.45, '#4A1424'); g.addColorStop(1, '#8A2C1A'); x.fillStyle = g; x.fillRect(0, 0, w, h * 0.4); const g2 = x.createLinearGradient(0, h * 0.4, 0, h); g2.addColorStop(0, '#8A2C1A'); g2.addColorStop(0.3, '#2A0C14'); g2.addColorStop(1, '#0A0409'); x.fillStyle = g2; x.fillRect(0, h * 0.4, w, h * 0.6);
      yield; yield* sterne(x, w, h * 0.3, r, 260, null); const a = farbe('#C96A3A'), b = farbe('#F0B277'), d = farbe('#7A3222');
      yield; const X = w * 0.24, Y = h * 0.115, R = w * 0.15, ring = vor => { x.save(); x.translate(X, Y); x.rotate(-0.36); x.scale(1, 0.24); for (const [q, b2, al] of [[1.45, 0.16, 0.75], [1.72, 0.2, 0.5], [2.02, 0.1, 0.65]]) { x.strokeStyle = css([0.98, 0.76, 0.55], al); x.lineWidth = R * b2; x.beginPath(); x.arc(0, 0, R * q, vor ? 0 : Math.PI, vor ? Math.PI : TAU); x.stroke(); } x.restore(); };
      yield; ring(false); yield* kugel(x, X, Y, R, [0.7, 0.4, 0.6], (n, m, z) => { const s = 0.5 + 0.5 * sin(m * 13 + 2.4 * fbm(n * 2 + 3, m * 5, 4)); return mische(mische(d, a, s), b, glatt(0.55, 0.9, fbm(n * 1.5, m * 9 + 4, 4))); }, [1, 0.55, 0.3]); ring(true);
    },
    *bewegt(L, S) {
      const schiff = frachter(); let bl = 0; return { teile: [schiff], update(t, dt, fx) {
        if (dt > 0) { if (Math.random() < 0.5) { const p = fx.neu('funke', (Math.random() - 0.5) * 9, -0.1, (Math.random() - 0.5) * 13, 2.4, 0.075, 0.02, Math.random() < 0.5 ? '#FFB43A' : '#FF6A22', 0.95, 1); p.vy = 0.35 + Math.random() * 0.5; p.vx = 0.25; p.ein = 0.15; }
          const [x, y, z] = S.krater; if (Math.random() < 0.35) { const p = fx.neu('rauch', x, y, z, 3.4, 0.35, 1.5, Math.random() < 0.5 ? '#5A3A40' : '#7A4238', 0.5, 0); p.vy = 0.42; p.vx = 0.22; p.ein = 0.1; p.dreh = Math.random() * 6; p.vd = 0.3; } if (Math.random() < 0.3) { const p = fx.neu('strich', x, y, z, 1.1, 0.09, 0.04, '#FFC04D', 1, 1); p.vx = (Math.random() - 0.5) * 1.1; p.vz = (Math.random() - 0.5) * 0.6; p.vy = 1.3 + Math.random() * 1.1; p.schwer = 2.6; p.zug = 0.2; }
          if (L.sperr.length && (bl -= dt) < 0) { bl = 0.5 + Math.random(); const q = L.sperr[floor(Math.random() * L.sperr.length)], X = q[0] + (Math.random() - 0.5) * 0.4, Z = q[1] + (Math.random() - 0.5) * 0.4; const p = fx.neu('orb', X, -0.06, Z, 0.5, 0.03, 0.17, '#FFB040', 1, 0.6); p.ein = 0.8; for (let i = 0; i < 4; i++) { const f = fx.neu('funke', X, 0, Z, 0.6, 0.07, 0.02, '#FF9A3A', 1, 1); f.warte = 0.45; f.vx = (Math.random() - 0.5); f.vz = (Math.random() - 0.5); f.vy = 1 + Math.random(); f.schwer = 4; } } }
        flug(schiff, t + 9, fx);
      } };
    }
  };

  function teil(f) { const B = M.bau(); f(B); const m = new T3.Mesh(B.geometry(false, false), M.materials.land); m.layers.enable(1); m.frustumCulled = false; return m; }
  let frachterNetz = null; // in jeder Welt derselbe, deshalb nur einmal gebaut
  function frachter() {
    if (frachterNetz) { const m = frachterNetz.clone(); m.layers.enable(1); return m; }
    return frachterNetz = teil(B => { B.add(M.plate([[0.75, 0], [0.55, 0.14], [-0.5, 0.17], [-0.62, 0.05], [-0.5, -0.12], [0.5, -0.12]], 0.36, 0.05), '#DDE3EC', null, M.LACK); B.add(M.box(0.6, 0.2, 0.62, 0.03), '#3E7BC9', M.T(-0.08, 0, 0), M.LACK); B.add(M.box(0.5, 0.21, 0.14, 0.02), '#F08A2E', M.T(-0.08, 0.005, 0), M.LACK); B.licht(M.box(0.16, 0.05, 0.22, 0.01), M.T(0.55, 0.11, 0, 0, 0, -0.55), '#9FE8FF'); for (const s of [-1, 1]) { B.add(M.cyl(0.11, 0.42, 0.02, 14, null, true), '#5C667A', M.laengsX(-0.72, 0, s * 0.33), M.ME); B.licht(M.cyl(0.08, 0.02, 0, 12), M.laengsX(-0.74, 0, s * 0.33), '#8FE6FF'); } });
  }
  // Frachter zieht alle 34 s hoch über das Feld, sein Schatten wandert mit
  function flug(m, t, fx) { const u = (t % 34) / 7; m.visible = u < 1; if (!m.visible) return; m.position.set(lerp(-7, 7, u), 2.3, lerp(4.5, -6, u)); m.rotation.set(0.06 * sin(t), Math.atan2(10.5, 14), 0); m.scale.setScalar(1.05); const c = cos(m.rotation.y), s = sin(m.rotation.y); for (const k of [-0.35, 0.35]) { const p = fx.neu('schein', m.position.x - c * 0.85 + s * k, 2.3, m.position.z + s * 0.85 + c * k, 0.4, 0.34, 0.05, '#8FE6FF', 0.7, 1); p.vx = -c; p.vz = s; } }

  // Werkzeug für die übrigen Schauplätze (orte.js)
  W.hilfe = { TAU, H, RX, RZ, clamp, lerp, glatt, farbe, mische, hash, noise, fbm, css, sterne, streifen, kugel, fels, lampen, rundum3, teil, frachter, flug, rund };

  /* ================= 6 Zusammenbau ================= */
  W.zeit = { value: 0 }; W.bau = { value: 0 }; W.felder = { value: null }; W.zielF = { value: null }; W.zielC = { value: null };
  // Felderkarte: rot = hier passt ein Turm hin, grün = da steht schon einer. sperre aus TD.mapGeo, belegt = Türme
  W.felderSetzen = function (geo, belegt) {
    const n = TD.COLS * TD.ROWS; if (!W.felder.value) { const t = new T3.DataTexture(new Uint8Array(n * 4), TD.COLS, TD.ROWS); t.minFilter = t.magFilter = T3.NearestFilter; W.felder.value = t; W.zielF.value = new T3.Vector4(); W.zielC.value = new T3.Vector3(1, 1, 1); }
    const t = W.felder.value, d = t.image.data; let neu = false; const setz = (i, v) => { if (d[i] !== v) { d[i] = v; neu = true; } }; for (let i = 0; i < n; i++) { setz(i * 4, geo && !geo.sperre[i] ? 255 : 0); let da = 0; if (belegt) for (const q of belegt) if (q.y * TD.COLS + q.x === i) da = 255; setz(i * 4 + 1, da); } if (neu) t.needsUpdate = true;
  };
  W.hinweis = { value: 0.6 };
  W.ort = id => O[id] || O.mond;
  const sofort = g => { for (let q; ;) if ((q = g.next()).done) return q.value; };
  // Der Browser sammelt Malbefehle und führt sie erst beim Ablesen aus. Ein Bildpunkt je Schritt hält die Portionen klein
  W.himmelG = function* (id, c) { const g = W.ort(id).himmel(c), x = c.getContext('2d', { willReadFrequently: true }); while (!g.next().done) { x.getImageData(0, 0, 1, 1); yield; } x.getImageData(0, 0, 1, 1); }; W.himmel = (id, c) => sofort(W.himmelG(id, c));
  W.licht = function (id) { const l = W.ort(id).licht, s = M.sonne; s.sRicht.value.set(...l.richt).normalize(); s.sFarbe.value.setRGB(...l.sonne); s.sHimmel.value.setRGB(...l.himmel); s.sBoden.value.setRGB(...l.boden); return l; };
  W.baue = (id, map) => sofort(W.bauen(id, map));
  // Baut einen Schauplatz in kleinen Schritten; der letzte Schritt gibt ihn zurück
  const halter = new Set();
  // Boden- und Wegstoff einer Welt, damit ihre Programme schon im Leerlauf übersetzt werden können
  W.stoffe = id => { if (halter.has(id)) return []; halter.add(id); const S = W.ort(id), w = bruchWerte(); return [bodenStoff(S, w), bahnStoff(S, w)]; };
  W.bauen = function* (id, map) {
    const S = Object.assign({ rund }, W.ort(id)), L = lageVon(map), r = TD.rng((map.seed || 1) * 7 + 3), g = new T3.Group(), weg = [], w = bruchWerte(); S.vorbereiten(L, r); yield;
    const A = S.abriss, N = schollenNetz(A, TD.rng((map.seed || 1) * 11 + 5)), rand = [];
    const bg = yield* zerlegen(yield* gelaende(S, L), N, 0.14, null, rand); yield; const bo = new T3.Mesh(bg, bodenStoff(S, w)); yield; bo.renderOrder = -6; bo.frustumCulled = false; const ba = yield* bahn(S, L, S.hoehe(0, 0, { d: 0, w: 0, s: 9 }) + 0.004, w); ba.frustumCulled = false;
    yield; ba.geometry = yield* zerlegen(ba.geometry, N, 0.2); yield;
    const B = M.bau(); B.zelle = 0.07; yield* S.ausstatten(B, L, r, S); yield; const fest = M.stoff('n'); Object.assign(fest.uniforms, w); fest.vertexShader = SCHOLLE + fest.vertexShader.replace('vP = p.xyz;', 'vec3 P = p.xyz; scholle(P, n); p.xyz = P; vP = P;'); const fe = new T3.Mesh(yield* zerlegen(yield* B.geometryG(false, false), N, 0, B.teile), fest), fl = yield* flanken(bo.geometry, rand, N, A, S, w); yield; fe.layers.enable(1); fe.frustumCulled = false; g.add(bo, ba, fe, fl); for (const m of [bo, ba, fe, fl]) weg.push(m.geometry, m.material);
    const bw = yield* S.bewegt(L, S); yield; for (const m of bw.teile) { g.add(m); weg.push(m.geometry); }
    // Abriss: riss(k) lässt die Bruchkanten glühen, bruch(t) wirft die Schollen auseinander. (x, z) = wo es beginnt
    const punkte = N.s.filter(q => abs(q.x) < RX + 0.6 && abs(q.z) < RZ + 0.8).map(q => ({ x: q.x, z: q.z, r: q.w, w: 0, an: false })), neuQ = () => Object.assign(Object.create(A), { los: false, z: 0, aus: false }); let Q = neuQ(), vor = 3; // Die Bruchflächen liegen die ersten Bilder unsichtbar unter dem Boden, damit der Grafikchip sie schon kennt
    const riss = (k, x, z) => { w.riss.value = k; w.abZ.value.set(x, z); w.abA.value.set(...A.flug); w.abB.value.set(A.verzug, A.sog); w.rissF.value.set(...farbe(A.innen)); for (const p of punkte) p.w = hypot(p.x - x, p.z - z) / 11 * A.verzug + p.r; };
    const bruch = (t, dt, fx) => { w.ab.value = t; fl.visible = t > 0; for (const m of bw.teile) m.visible = false; ba.renderOrder = 1; Q.bild(t, dt, fx, punkte, S); };
    /* Übergang im Menü: k = 0 steht, k = 1 ganz zerlegt. seite = von wo die Welle kommt (-1 links, 1 rechts), kommt = setzt sich gerade zusammen */
    const wandel = (k, seite, kommt, f) => {
      w.riss.value = min(1, k * 7); w.ab.value = k * 1.5; w.abZ.value.set((kommt ? -5 : 5) * seite, kommt ? 2 : -2); if (kommt) w.abA.value.set(-2.8, 0.9, 0, -1.7); else w.abA.value.set(2.6, 1.3, 0, 2.1); w.abB.value.set(0.42, -1); if (f) w.rissF.value.set(...f);
      const an = k > 0; vor = 0; g.visible = k < 1; fl.visible = an; ba.renderOrder = an ? 1 : -5; for (const m of bw.teile) if (an) m.visible = false; else m.visible = true;
    };
    const heil = () => { w.ab.value = w.riss.value = 0; fl.visible = false; ba.renderOrder = -5; g.visible = true; for (const m of bw.teile) m.visible = true; Q = neuQ(); for (const p of punkte) p.an = false; };
    return { gruppe: g, S, id, netze: [bo, ba, fe, fl], riss, bruch, wandel, heil, stark: S.licht.stark, update(t, dt, fx) { if (vor > 0 && --vor === 0) fl.visible = false; bw.update(t, dt, fx); }, dispose() { const h = halter.has(id); halter.add(id); for (const o of weg) if (h || (o !== bo.material && o !== ba.material)) o.dispose(); } }; // je Welt bleibt ein Satz Programme übersetzt
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
