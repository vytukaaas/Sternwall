/* Sternwall – Darstellung: Sektor, Kampffeld, Kamera, Spielobjekte, Effekte, Leuchten, Vorschaubilder.
   Alle Farben sind Bildschirmwerte; Bilder entstehen in einem Zwischenbild, daraus rechnet Nachbearbeitung() das Leuchten.
   Aufbau: 1 Werkzeuge · 2 Effekt-Bausteine · 3 Sektorbilder · 4 Nachbearbeitung · 5 Ansicht (TD.createView) */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {};
  const T = root.THREE, Welten = TD.Welten;
  const wx = TD.wx, wz = TD.wz, clamp = TD.clamp, lerp = TD.lerp;
  const TAU = Math.PI * 2, RAND = 0.06, GT = 1.16, GG = 1.22, TG = 1.3, BB = TD.COLS + 2 * RAND, BT = TD.ROWS + 2 * RAND, PX = 104;
  const GRAD = Math.PI / 180;

  /* ================= 1 Werkzeuge ================= */
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  const rgba = (h, a) => { const c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };
  const misch = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + [0, 1, 2].map(i => Math.round(p[i] + (q[i] - p[i]) * t).toString(16).padStart(2, '0')).join(''); };
  const leinwand = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const leinwandWeg = c => { c.width = c.height = 0; };
  const stift = c => c.getContext('2d', { willReadFrequently: true });
  function rundRechteck(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  const farbCache = new Map();
  const F = h => { let f = farbCache.get(h); if (!f) { f = rgb(h).map(v => v / 255); farbCache.set(h, f); } return f; };
  const zuf = (a, b) => a + (b - a) * Math.random();

  /* ================= 2 Effekt-Bausteine ================= */
  // Kacheln im Effekt-Atlas: Name → [x, y, Größe] auf 1024 × 1024
  const KACHEL = {
    welle: [256, 0, 256], stoss: [512, 0, 256], schein: [768, 0, 256], feld: [0, 0, 256],
    schatten: [0, 256, 256], zelle: [256, 256, 256], wirbel: [512, 256, 256], platzer: [768, 256, 256],
    funke: [0, 512, 128], strich: [128, 512, 128], rauch: [256, 512, 128], hex: [384, 512, 128], blitz: [512, 512, 128], glanz: [640, 512, 128], flamme: [768, 512, 128], orb: [896, 512, 128],
    winkel: [0, 640, 128], plus: [128, 640, 128], ecke: [256, 640, 128], kristall: [384, 640, 128], reif: [640, 640, 128], halb: [512, 640, 128], rahmen: [768, 640, 128], splitter: [896, 640, 128]
  };
  for (let i = 0; i < 10; i++) KACHEL['z' + i] = [(i % 8) * 128, 768 + (i >> 3) * 128, 128];
  KACHEL.zk = [256, 896, 128];

  function atlasMalen(c) {
    const x = stift(c), r = TD.rng(77);
    x.clearRect(0, 0, 1024, 1024);
    const in_ = (n, fn) => { const [a, b, g] = KACHEL[n]; x.save(); x.beginPath(); x.rect(a, b, g, g); x.clip(); x.translate(a + g / 2, b + g / 2); x.scale(g / 2, g / 2); fn(); x.restore(); }; // −1…1
    const rad = (q, stufen) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, q); for (const [t, a] of stufen) g.addColorStop(t, 'rgba(255,255,255,' + a + ')'); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); };
    const vieleck = (n, q, dreh) => { x.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * TAU + (dreh || 0); i ? x.lineTo(Math.cos(a) * q, Math.sin(a) * q) : x.moveTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); };
    in_('schein', () => rad(0.98, [[0, 1], [0.12, 0.78], [0.3, 0.4], [0.55, 0.13], [0.8, 0.025], [1, 0]]));
    in_('schatten', () => rad(0.96, [[0, 1], [0.42, 0.86], [0.62, 0.5], [0.82, 0.14], [1, 0]]));
    in_('funke', () => rad(0.9, [[0, 1], [0.22, 0.95], [0.4, 0.45], [0.7, 0.1], [1, 0]]));
    in_('welle', () => { for (let i = 0; i < 14; i++) { x.strokeStyle = 'rgba(255,255,255,' + 0.16 * (i / 14) + ')'; x.lineWidth = 0.02 + (14 - i) * 0.018; x.beginPath(); x.arc(0, 0, 0.9 - (14 - i) * 0.009, 0, TAU); x.stroke(); } x.strokeStyle = '#fff'; x.lineWidth = 0.022; x.beginPath(); x.arc(0, 0, 0.92, 0, TAU); x.stroke(); });
    in_('stoss', () => { const g = x.createRadialGradient(0, 0, 0.3, 0, 0, 0.98); for (const [t, a] of [[0, 0], [0.55, 0.03], [0.76, 0.16], [0.88, 0.62], [0.93, 0.95], [0.965, 0.6], [1, 0]]) g.addColorStop(t, 'rgba(255,255,255,' + a + ')'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 0.99, 0, TAU); x.fill(); });
    in_('feld', () => { x.strokeStyle = '#fff'; for (let i = 0; i < 3; i++) { x.lineWidth = 0.03; x.setLineDash([0.16 + i * 0.05, 0.1]); x.beginPath(); x.arc(0, 0, 0.9 - i * 0.2, 0, TAU); x.stroke(); } x.setLineDash([]); });
    in_('zelle', () => { vieleck(6, 0.95, Math.PI / 6); x.fillStyle = 'rgba(255,255,255,0.3)'; x.fill(); x.lineWidth = 0.06; x.strokeStyle = '#fff'; vieleck(6, 0.9, Math.PI / 6); x.stroke(); });
    in_('rahmen', () => { x.strokeStyle = '#fff'; x.lineWidth = 0.075; x.lineCap = 'round'; for (let i = 0; i < 4; i++) { x.save(); x.rotate(i * Math.PI / 2); x.beginPath(); x.moveTo(-0.84, -0.5); x.lineTo(-0.84, -0.84); x.lineTo(-0.5, -0.84); x.stroke(); x.restore(); } x.fillStyle = 'rgba(255,255,255,0.13)'; x.fillRect(-0.84, -0.84, 1.68, 1.68); });
    in_('halb', () => { x.beginPath(); x.moveTo(-0.86, -0.86); x.lineTo(0.8, -0.86); x.lineTo(-0.86, 0.8); x.closePath(); x.fillStyle = 'rgba(255,255,255,0.42)'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 0.1; x.beginPath(); x.moveTo(0.74, -0.86); x.lineTo(-0.86, -0.86); x.lineTo(-0.86, 0.74); x.stroke(); });
    in_('hex', () => { x.lineWidth = 0.09; x.strokeStyle = '#fff'; vieleck(6, 0.86); x.stroke(); });
    in_('ecke', () => { x.strokeStyle = '#fff'; x.lineWidth = 0.2; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(-0.7, 0.1); x.lineTo(-0.7, -0.7); x.lineTo(0.1, -0.7); x.stroke(); });
    in_('kristall', () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -0.88); x.lineTo(0.5, 0); x.lineTo(0, 0.88); x.lineTo(-0.5, 0); x.fill(); x.fillStyle = 'rgba(120,110,190,0.55)'; x.beginPath(); x.moveTo(0, -0.88); x.lineTo(0.5, 0); x.lineTo(0, 0.88); x.fill(); });
    in_('orb', () => { rad(0.98, [[0, 0.5], [0.4, 0.3], [0.7, 0.08], [1, 0]]); vieleck(6, 0.52); x.fillStyle = '#fff'; x.fill(); });
    in_('blitz', () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0.2, -0.9); x.lineTo(-0.5, 0.12); x.lineTo(-0.05, 0.12); x.lineTo(-0.2, 0.9); x.lineTo(0.5, -0.18); x.lineTo(0.05, -0.18); x.fill(); });
    in_('wirbel', () => {
      const N = 90, bogen = (ra, breit, ab, lang, stark) => { for (let i = 0; i < N; i++) { const t = i / N, a = ab + t * lang, b = a + lang / N + 0.004, q = breit * (0.12 + 0.88 * t), g = x.createRadialGradient(0, 0, ra - q, 0, 0, ra + q), al = Math.pow(t, 1.8) * stark * (t > 0.96 ? (1 - t) / 0.04 : 1); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + al + ')'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, ra + q, a, b); x.arc(0, 0, Math.max(0.01, ra - q), b, a, true); x.fill(); } };
      for (let k = 0; k < 3; k++) { bogen(0.82, 0.13, k / 3 * TAU, 1.75, 0.95); bogen(0.55, 0.09, k / 3 * TAU - 0.7, 1.5, 0.55); }
    });
    in_('platzer', () => { for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + r() * 0.2, l = 0.55 + 0.4 * r(), b = 0.05 + 0.06 * r(); const g = x.createRadialGradient(0, 0, 0.1, 0, 0, l); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(Math.cos(a - b * 2) * 0.1, Math.sin(a - b * 2) * 0.1); x.lineTo(Math.cos(a) * l, Math.sin(a) * l); x.lineTo(Math.cos(a + b * 2) * 0.1, Math.sin(a + b * 2) * 0.1); x.fill(); } });
    in_('strich', () => { const g = x.createLinearGradient(-0.95, 0, 0.95, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(255,255,255,0.9)'); g.addColorStop(0.92, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(-0.95, 0); x.quadraticCurveTo(0.5, -0.36, 0.95, 0); x.quadraticCurveTo(0.5, 0.36, -0.95, 0); x.fill(); });
    in_('rauch', () => { for (let i = 0; i < 26; i++) { const a = r() * TAU, d = 0.44 * Math.sqrt(r()), q = 0.2 + 0.26 * r(), px = Math.cos(a) * d, py = Math.sin(a) * d; const g = x.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, 'rgba(255,255,255,0.30)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); } });
    in_('glanz', () => { rad(0.5, [[0, 1], [0.3, 0.5], [1, 0]]); for (const w of [0, Math.PI / 2]) { x.save(); x.rotate(w); const g = x.createLinearGradient(-0.96, 0, 0.96, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(-0.96, 0); x.quadraticCurveTo(-0.05, -0.05, 0, -0.1); x.quadraticCurveTo(0.05, -0.05, 0.96, 0); x.quadraticCurveTo(0.05, 0.05, 0, 0.1); x.quadraticCurveTo(-0.05, 0.05, -0.96, 0); x.fill(); x.restore(); } });
    in_('flamme', () => { for (let i = 0; i < 10; i++) { const s = 1 - i * 0.075; x.fillStyle = 'rgba(255,255,255,' + (0.09 + i * 0.012) + ')'; x.beginPath(); x.moveTo(0, 0.86 - 0.02 * i); x.bezierCurveTo(-0.62 * s, 0.86 - 0.02 * i, -0.5 * s, 0.05, 0, -0.9 * s); x.bezierCurveTo(0.5 * s, 0.05, 0.62 * s, 0.86 - 0.02 * i, 0, 0.86 - 0.02 * i); x.fill(); } });
    in_('winkel', () => { x.strokeStyle = '#fff'; x.lineWidth = 0.2; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(-0.3, -0.6); x.lineTo(0.35, 0); x.lineTo(-0.3, 0.6); x.stroke(); });
    in_('plus', () => { x.strokeStyle = '#fff'; x.lineWidth = 0.34; x.beginPath(); x.moveTo(-0.6, 0); x.lineTo(0.6, 0); x.moveTo(0, -0.6); x.lineTo(0, 0.6); x.stroke(); });
    in_('reif', () => { x.strokeStyle = '#fff'; x.lineWidth = 0.13; x.beginPath(); x.arc(0, 0, 0.78, 0, TAU); x.stroke(); });
    in_('splitter', () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-0.6, 0.4); x.lineTo(-0.1, -0.65); x.lineTo(0.62, 0.05); x.closePath(); x.fill(); });
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const zeichen = (n, s) => in_(n, () => { x.font = '700 1.45px "Chakra Petch", "Avenir Next Condensed", sans-serif'; x.strokeStyle = 'rgba(4,6,16,0.9)'; x.lineWidth = 0.3; x.strokeText(s, 0, 0.08); x.fillStyle = '#fff'; x.fillText(s, 0, 0.08); });
    for (let i = 0; i < 10; i++) zeichen('z' + i, i); zeichen('zk', 'k');
  }

  const PREMULT = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation };
  function teilweise(p, n) { if (!n) return; p.clearUpdateRanges(); p.addUpdateRange(0, n); p.needsUpdate = true; } // nur den benutzten Anfang hochladen

  /* Alle flachen Effekte in einem Aufruf: je Bild wird die Liste neu geschrieben.
     Vormultipliziertes Alpha mischt Decken (additiv 0) und Leuchten (additiv 1) im selben Durchgang. */
  function Bildchen(max) {
    const S = 16, daten = new Float32Array(max * S), g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const puffer = new T.InstancedInterleavedBuffer(daten, S, 1); puffer.setUsage(T.DynamicDrawUsage);
    const at = (n, k, o) => g.setAttribute(n, new T.InterleavedBufferAttribute(puffer, k, o));
    at('iPos', 3, 0); at('iMasse', 3, 3); at('iUv', 4, 6); at('iFarbe', 4, 10); at('iArt', 2, 14);
    const c = leinwand(1024, 1024); atlasMalen(c);
    const tex = new T.CanvasTexture(c); tex.flipY = false; tex.anisotropy = 4;
    const uv = {}; for (const n in KACHEL) { const [x, y, q] = KACHEL[n]; uv[n] = [(x + 1) / 1024, (y + 1) / 1024, (q - 2) / 1024]; }
    const mat = new T.ShaderMaterial(Object.assign({}, PREMULT, {
      uniforms: { bild: { value: tex } },
      vertexShader: `attribute vec3 iPos; attribute vec3 iMasse; attribute vec4 iUv; attribute vec4 iFarbe; attribute vec2 iArt;
        varying vec2 vUv; varying vec4 vF; varying float vAdd;
        void main() {
          float c = cos(iMasse.z), s = sin(iMasse.z);
          vec2 q = position.xy * iMasse.xy; q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
          vec4 mv;
          if (iArt.y > .5) mv = viewMatrix * vec4(iPos + vec3(q.x, 0., -q.y), 1.);
          else { mv = viewMatrix * vec4(iPos, 1.); mv.xy += q; mv.z += .12; }
          gl_Position = projectionMatrix * mv;
          vUv = iUv.xy + vec2(position.x + .5, .5 - position.y) * iUv.zw; vF = iFarbe; vAdd = iArt.x;
        }`,
      fragmentShader: `uniform sampler2D bild; varying vec2 vUv; varying vec4 vF; varying float vAdd;
        void main() { vec4 t = texture2D(bild, vUv); float a = t.a * vF.a; a *= mix(1., .82, vAdd); gl_FragColor = vec4(t.rgb * vF.rgb * a, a * (1. - vAdd * .55)); }` // helle Schauplätze: Leuchten deckt zur Hälfte, sonst brennt alles aus
    }));
    const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 10;
    let n = 0;
    return {
      mesh, tex, mat,
      neuMalen() { atlasMalen(c); tex.needsUpdate = true; },
      leeren() { n = 0; },
      // Farbe 0…1 in Bildschirm-Farbraum; boden: liegt flach auf dem Brett
      setz(name, x, y, z, b, h, dreh, r, gr, bl, a, add, boden) {
        if (n >= max || a <= 0.004) return;
        const i = n++ * S, u = uv[name];
        daten[i] = x; daten[i + 1] = y; daten[i + 2] = z; daten[i + 3] = b; daten[i + 4] = h; daten[i + 5] = dreh;
        daten[i + 6] = u[0]; daten[i + 7] = u[1]; daten[i + 8] = u[2]; daten[i + 9] = u[2];
        daten[i + 10] = r; daten[i + 11] = gr; daten[i + 12] = bl; daten[i + 13] = a; daten[i + 14] = +add; daten[i + 15] = boden ? 1 : 0;
      },
      fertig() { g.instanceCount = n; mesh.visible = n > 0; teilweise(puffer, n * S); },
      get zahl() { return n; }
    };
  }

  // Lebensbalken und Schildpunkte: zur Kamera gedreht, immer obenauf
  function Balken(max) {
    const S = 12, daten = new Float32Array(max * S), g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const p = new T.InstancedInterleavedBuffer(daten, S, 1); p.setUsage(T.DynamicDrawUsage);
    g.setAttribute('iPos', new T.InterleavedBufferAttribute(p, 3, 0)); g.setAttribute('iMasse', new T.InterleavedBufferAttribute(p, 3, 3)); // b, h, versatz
    g.setAttribute('iWert', new T.InterleavedBufferAttribute(p, 4, 6)); // Anteil, Nachlauf, Teilung, Deckung
    g.setAttribute('iArt', new T.InterleavedBufferAttribute(p, 2, 10));
    const mat = new T.ShaderMaterial(Object.assign({}, PREMULT, {
      depthTest: false, uniforms: { voll: { value: new T.Color('#FF2E88') } },
      vertexShader: `attribute vec3 iPos; attribute vec3 iMasse; attribute vec4 iWert; attribute vec2 iArt; varying vec2 vP; varying vec2 vM; varying vec4 vW; varying float vA;
        void main() { vec4 mv = viewMatrix * vec4(iPos, 1.); mv.y += iMasse.z; vP = position.xy * iMasse.xy; vM = iMasse.xy; vW = iWert; vA = iArt.x; mv.xy += vP; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 voll; varying vec2 vP; varying vec2 vM; varying vec4 vW; varying float vA;
        void main() {
          float w = fwidth(vP.x); vec2 innen = vM * .5 - max(w, vM.y * .18), q = abs(vP);
          float drin = step(q.x, innen.x) * step(q.y, innen.y), t = (vP.x + innen.x) / (2. * innen.x);
          vec3 c = vec3(.02, .03, .07), f = vA > .5 ? vec3(.55, .85, 1.) : mix(voll, vec3(1.), .18);
          c = mix(c, vec3(1., .95, .85), drin * step(t, vW.y) * .9); c = mix(c, f, drin * step(t, vW.x));
          if (vW.z > 1.5) c *= step(w * vW.z / innen.x * .7, abs(fract(t * vW.z + .5) - .5));
          float a = vW.w * mix(.8, 1., drin * step(t, max(vW.x, vW.y))); gl_FragColor = vec4(c * a, a);
        }`
    }));
    const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 30;
    let n = 0;
    return {
      mesh, mat, leeren() { n = 0; },
      setz(x, y, z, b, h, versatz, wert, nach, teile, a, schild) {
        if (n >= max) return; const i = n++ * S;
        daten[i] = x; daten[i + 1] = y; daten[i + 2] = z; daten[i + 3] = b; daten[i + 4] = h; daten[i + 5] = versatz; daten[i + 6] = wert; daten[i + 7] = nach; daten[i + 8] = teile; daten[i + 9] = a; daten[i + 10] = schild ? 1 : 0; daten[i + 11] = 0;
      },
      fertig() { g.instanceCount = n; mesh.visible = n > 0; teilweise(p, n * S); }
    };
  }

  // Lichtstrahlen der Lampen: Bänder vom Glas zum Ziel, vorne schmal, hinten weit
  function Strahlen(max) {
    const S = 14, daten = new Float32Array(max * S), g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const p = new T.InstancedInterleavedBuffer(daten, S, 1); p.setUsage(T.DynamicDrawUsage);
    const at = (n, k, o) => g.setAttribute(n, new T.InterleavedBufferAttribute(p, k, o));
    at('iA', 3, 0); at('iB', 3, 3); at('iBreit', 2, 6); at('iFarbe', 4, 8); at('iKern', 2, 12);
    const mat = new T.ShaderMaterial(Object.assign({}, PREMULT, {
      uniforms: { zeit: { value: 0 } }, side: T.DoubleSide,
      vertexShader: `attribute vec3 iA; attribute vec3 iB; attribute vec2 iBreit; attribute vec4 iFarbe; attribute vec2 iKern; varying vec2 vP; varying vec4 vF; varying vec2 vK; varying float vL;
        void main() { float t = position.y; vec3 q = mix(iA, iB, t), d = iB - iA; vL = length(d); vec3 s = normalize(cross(d, cameraPosition - q)); q += s * position.x * mix(iBreit.x, iBreit.y, t);
          vP = position.xy; vF = iFarbe; vK = iKern; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
      fragmentShader: `uniform float zeit; varying vec2 vP; varying vec4 vF; varying vec2 vK; varying float vL;
        void main() { float x = abs(vP.x), t = vP.y;
          float weich = pow(max(0., 1. - x), 1.7);
          float kern = exp(-x * x * vK.x) * vK.y;
          float fluss = .9 + .1 * sin((t * vL * 5. - zeit * 14.) + x * 3.);
          float a = (weich * .55 * mix(1.15, .6, t) + kern * fluss) * vF.a * smoothstep(0., .04, t) * (1. - smoothstep(.9, 1., t) * .55);
          vec3 c = mix(vF.rgb, vec3(1., .985, .93), clamp(kern * .7, 0., 1.));
          gl_FragColor = vec4(c * a, min(.85, a * .42)); }`
    }));
    const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 12;
    let n = 0;
    return {
      mesh, mat, leeren() { n = 0; },
      setz(ax, ay, az, bx, by, bz, wa, wb, r, gr, bl, a, schaerfe, kern) {
        if (n >= max) return; const i = n++ * S;
        daten[i] = ax; daten[i + 1] = ay; daten[i + 2] = az; daten[i + 3] = bx; daten[i + 4] = by; daten[i + 5] = bz; daten[i + 6] = wa; daten[i + 7] = wb; daten[i + 8] = r; daten[i + 9] = gr; daten[i + 10] = bl; daten[i + 11] = a; daten[i + 12] = schaerfe; daten[i + 13] = kern;
      },
      fertig() { g.instanceCount = n; mesh.visible = n > 0; teilweise(p, n * S); }
    };
  }

  // Reichweitenring, liegt auf dem Brett
  function Kreis() {
    const mat = new T.ShaderMaterial(Object.assign({}, PREMULT, {
      uniforms: { R: { value: 1 }, farbe: { value: new T.Color() }, deck: { value: 1 }, strich: { value: 0 }, zeit: { value: 0 }, fuell: { value: 1 } },
      vertexShader: `varying vec2 vP; varying vec2 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = position.xz * vec2(length(modelMatrix[0].xyz), length(modelMatrix[2].xyz)); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float R, deck, strich, zeit, fuell; uniform vec3 farbe; varying vec2 vP; varying vec2 vW;
        void main() {
          float d = length(vP), w = fwidth(d) * 1.2, ab = abs(d - R + .035);
          float linie = 1. - smoothstep(.026, .026 + w, ab);
          float hof = (1. - smoothstep(.03, .105, ab)) * .34;
          if (strich > .5) { float q = abs(fract(atan(vP.y, vP.x) / 6.28318 * floor(R * 14.) + zeit * .4) - .5); linie *= smoothstep(.2, .24, q); }
          float innen = step(d, R - .035) * fuell * (.10 + .16 * smoothstep(R * .55, R, d));
          vec2 k = abs(vW) - vec2(${(BB / 2).toFixed(2)}, ${(BT / 2).toFixed(2)}); float brett = 1. - .8 * smoothstep(0., .06, max(k.x, k.y));
          float a = max(linie, innen); vec3 c = farbe * a;
          float dunkel = hof * (1. - a); a += dunkel; c += vec3(.03, .06, .08) * dunkel;
          gl_FragColor = vec4(c, a) * deck * brett;
        }`
    }));
    const g = new T.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    const mesh = new T.Mesh(g, mat); mesh.visible = false; mesh.renderOrder = 8; mesh.frustumCulled = false;
    return {
      mesh,
      setz(x, y, z, R, farbe, a, strich, fuell) {
        mesh.visible = a > 0.01; if (!mesh.visible) return;
        const q = Math.min(R, 16) + 0.2; mesh.position.set(x, y, z); mesh.scale.set(q, 1, q);
        const u = mat.uniforms; u.R.value = R; u.farbe.value.set(farbe); u.deck.value = a; u.strich.value = strich ? 1 : 0; u.fuell.value = fuell == null ? 1 : fuell;
      }
    };
  }

  /* ================= 4 Nachbearbeitung =================
     Zwischenbild → helle Stellen viertelgroß → dreimal halbieren → weich zurück → zusammensetzen mit Stoßwellen, Rot, Kälte, Blitz. */
  function Nachbearbeitung(renderer) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const kam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sz = new T.Scene(), netz = new T.Mesh(g); netz.frustumCulled = false; sz.add(netz);
    const VS = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
    const mat = (u, fs) => new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, blending: T.NoBlending });
    const vier = `vec3 vier(sampler2D b, vec2 u, vec2 p) { return (texture2D(b, u + p).rgb + texture2D(b, u - p).rgb + texture2D(b, u + vec2(p.x, -p.y)).rgb + texture2D(b, u + vec2(-p.x, p.y)).rgb) * .25; }`;
    const hell = mat({ b: { value: null }, p: { value: new T.Vector2() } }, `uniform sampler2D b; uniform vec2 p; varying vec2 vUv; ${vier}
      void main() { vec3 c = vier(b, vUv, p); float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.86, 1., m), 1.); }`);
    const ab = mat({ b: { value: null }, p: { value: new T.Vector2() } }, `uniform sampler2D b; uniform vec2 p; varying vec2 vUv; ${vier} void main() { gl_FragColor = vec4(vier(b, vUv, p), 1.); }`);
    const auf = mat({ b: { value: null }, c: { value: null }, p: { value: new T.Vector2() }, k: { value: 1 } }, `uniform sampler2D b, c; uniform vec2 p; uniform float k; varying vec2 vUv; ${vier}
      void main() { gl_FragColor = vec4(texture2D(c, vUv).rgb + (vier(b, vUv, p) * .6 + vier(b, vUv, p * 1.9) * .4) * k, 1.); }`);
    const ende = mat({ b: { value: null }, l: { value: null }, k: { value: 1 }, rot: { value: 0 }, kalt: { value: 0 }, hell: { value: 0 }, w: { value: [0, 1, 2, 3].map(() => new T.Vector4()) }, asp: { value: 1 }, z: { value: 0 }, ton: { value: new T.Vector3(1, 1, 1) }, tor: { value: new T.Vector4(0, 0, 0, 0) } },
      `uniform sampler2D b, l; uniform float k, rot, kalt, hell, asp, z; uniform vec3 ton; uniform vec4 tor, w[4]; varying vec2 vUv;
      void main() {
        vec2 u = vUv;
        for (int i = 0; i < 4; i++) if (abs(w[i].w) > .0005) { vec2 d = (vUv - w[i].xy) * vec2(1., asp); float q = length(d); if (w[i].w > 0.) u -= d / max(q, .001) * vec2(1., 1. / asp) * exp(-(q - w[i].z) * (q - w[i].z) * 676.) * w[i].w; else u -= d * vec2(1., 1. / asp) * w[i].w * (1. - smoothstep(0., max(w[i].z, .001), q)) * 9.; }
        vec3 c = texture2D(b, u).rgb * ton, g = min(texture2D(l, u).rgb * k, vec3(1.));
        c = 1. - (1. - c) * (1. - g * .9);
        c = mix(c, dot(c, vec3(.3, .6, .1)) * vec3(.55, .85, 1.35), kalt * .55);
        vec2 e = vUv * 2. - 1.; float v = dot(e * vec2(.62, .72), e * vec2(.62, .72));
        c *= 1. - .5 * v * v; c = mix(c, vec3(.95, .1, .12), smoothstep(.35, 1.1, v) * rot * .75) + hell;
        if (tor.w > 0.) { vec2 m = (vUv - .5) * vec2(1., 1.5); float r = length(m), st = .5 + .5 * sin(atan(m.y, m.x) * 23. + sin(atan(m.y, m.x) * 7.) * 3.); vec3 l = mix(mix(tor.rgb, vec3(1.), .75), tor.rgb * vec3(.92, .72, .55), smoothstep(.05, .62, r)); l = mix(l, tor.rgb * tor.rgb * .34, smoothstep(.45, 1.05, r)) + tor.rgb * .1 * st * smoothstep(.1, .5, r); l = mix(tor.rgb, l, step(.1, tor.g)); /* dunkel = schlichte Blende */ c = mix(c, l, clamp(tor.w * 2.1 - r * 1.3 * (1. - tor.w), 0., 1.)); }
        c += (fract(sin(dot(gl_FragCoord.xy + z, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.;
        gl_FragColor = vec4(c, 1.);
      }`);
    let voll = null, D = [], U = [], stark = 1;
    const ziel = (w, h, o) => new T.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), Object.assign({ depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }, o));
    const zeichne = (m, rt) => { netz.material = m; renderer.setRenderTarget(rt); renderer.render(sz, kam); };
    const p = new T.Vector2();
    return {
      u: ende.uniforms, get ziel() { return voll; },
      groesse(w, h, proben, leucht) {
        stark = leucht; for (const t of [voll, ...D, ...U]) if (t) t.dispose();
        voll = ziel(w, h, { depthBuffer: true, samples: proben }); D = []; U = []; for (let i = 0; i < 4; i++) D.push(ziel(w / (4 << i), h / (4 << i))); for (let i = 0; i < 3; i++) U.push(ziel(w / (4 << i), h / (4 << i)));
        ende.uniforms.asp.value = h / w;
      },
      raus() {
        if (stark > 0) {
          hell.uniforms.b.value = voll.texture; hell.uniforms.p.value.set(1 / voll.width, 1 / voll.height); zeichne(hell, D[0]);
          for (let i = 1; i < 4; i++) { ab.uniforms.b.value = D[i - 1].texture; ab.uniforms.p.value.set(1 / D[i - 1].width, 1 / D[i - 1].height); zeichne(ab, D[i]); }
          for (let i = 2; i >= 0; i--) { const q = i === 2 ? D[3] : U[i + 1]; auf.uniforms.b.value = q.texture; auf.uniforms.c.value = D[i].texture; auf.uniforms.p.value.set(1 / q.width, 1 / q.height); auf.uniforms.k.value = 0.85; zeichne(auf, U[i]); }
        }
        ende.uniforms.b.value = voll.texture; ende.uniforms.l.value = U[0].texture; ende.uniforms.k.value = stark * 0.62; zeichne(ende, null);
      }
    };
  }

  /* ================= 5 Ansicht ================= */
  // Gütestufen: Die Schärfe (pr) wird als Letztes gesenkt und nie unter das Doppelte. Zuerst sparen Kantenglättung, Schatten, Funken und Leuchten.
  const STUFEN = [{ pr: 3, aa: 4, l: 1, p: 1, sch: 1536 }, { pr: 3, aa: 2, l: 1, p: 0.8, sch: 1024 }, { pr: 3, aa: 2, l: 1, p: 0.6, sch: 768 }, { pr: 2.5, aa: 2, l: 1, p: 0.5, sch: 768 }, { pr: 2, aa: 2, l: 1, p: 0.45, sch: 768 }, { pr: 2, aa: 0, l: 0, p: 0.35, sch: 0 }];

  TD.createView = function (canvas) {
    const ruhig = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    T.ColorManagement.enabled = false;
    const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.toneMapping = T.NoToneMapping; renderer.info.autoReset = false; renderer.autoClear = true;
    const Modelle = TD.Models; Modelle.init(T);
    const v = { stats: { fps: 60, calls: 0, stufe: 0 }, optik: {}, effekte: 'voll', tempo: 1 };
    const scene = new T.Scene(), kam = new T.PerspectiveCamera(30, 1, 1, 200), post = Nachbearbeitung(renderer);

    let game = null, szene = '', zeit = 0, uhr = 0, stufe = 0, verloren = false, frisch = false;
    let sektor = TD.SECTORS.aurora, FA = F('#25E6FF'), FB = F('#7C8CFF'), FF = F('#FF2E88'), HA = '#25E6FF', HB = '#7C8CFF', HF = '#FF2E88', geo = null;
    let beben = 0, rot = 0, blitz = 0, kalt = 0, lupe = 0, stopp = 0;
    const tmpM = new T.Matrix4(), tmpV = new T.Vector3(), tmpV2 = new T.Vector3(), tmpQ = new T.Quaternion(), tmpE = new T.Euler(), tmpC = new T.Color(), tmpS = new T.Vector3();
    const VORN = new T.Vector3(1, 0, 0);

    /* ---------- Gruppen und Dauer-Bausteine ---------- */
    const welt = new T.Group(), spiel = new T.Group(), buehne = new T.Group(), basisG = new T.Group(); scene.add(welt, spiel, buehne, basisG);
    const bild = Bildchen(2800), balken = Balken(150), strahlen = Strahlen(640), ringWahl = Kreis(), ringNeu = Kreis(), ringGeist = Kreis(), ringZiel = Kreis();
    scene.add(bild.mesh, balken.mesh, strahlen.mesh, ringWahl.mesh, ringNeu.mesh, ringGeist.mesh, ringZiel.mesh);
    if (document.fonts && document.fonts.load) document.fonts.load('700 64px "Chakra Petch"', '0123456789k').then(() => bild.neuMalen(), () => 0);
    // Hintergrund: Bild füllt immer die ganze Fläche und wandert beim Schieben leicht mit
    const raumMat = new T.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: T.NoBlending, uniforms: { b: { value: null }, b2: { value: null }, m: { value: 0 }, k: { value: new T.Vector4(1, 1, 0, 0) }, hell: { value: 1 } },
      vertexShader: 'uniform vec4 k; varying vec2 vUv; void main() { vUv = (uv - .5) * k.xy + .5 + k.zw; gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: 'uniform sampler2D b, b2; uniform float hell, m; varying vec2 vUv; void main() { vec3 c = texture2D(b, vUv).rgb; if (m > 0.) c = mix(c, texture2D(b2, vUv).rgb, m); gl_FragColor = vec4(c * hell, 1.); }'
    });
    const raum = new T.Mesh(new T.PlaneGeometry(2, 2), raumMat); raum.frustumCulled = false; raum.renderOrder = -10; scene.add(raum);

    /* ---------- Trümmer mit einfacher Physik ---------- */
    const STEIN = F('#8E8894');
    const TR = 260, trGeo = Modelle.splitter(), truemmer = new T.InstancedMesh(trGeo, Modelle.materials.netz, TR), L = [], frei = [];
    truemmer.instanceMatrix.setUsage(T.DynamicDrawUsage); truemmer.setColorAt(0, tmpC.set('#fff')); truemmer.instanceColor.setUsage(T.DynamicDrawUsage); truemmer.count = 0; truemmer.frustumCulled = false; truemmer.visible = false; truemmer.layers.enable(1); scene.add(truemmer);
    let trMax = TR; const achse = new T.Vector3();
    function brocken(x, y, z, gr, farbe, leben, waag, hoch) {
      if (L.length >= trMax) return; const p = frei.pop() || {}, a = Math.random() * TAU, b = Math.random() * 2 - 1, w = Math.sqrt(1 - b * b), q = Math.random() * TAU;
      p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * waag; p.vz = Math.sin(a) * waag; p.vy = hoch; p.sx = gr * zuf(0.5, 1.3); p.sy = gr * zuf(0.2, 0.5); p.sz = gr * zuf(0.4, 1); p.f = farbe; p.t = 0; p.max = leben;
      p.ax = Math.cos(q) * w; p.ay = b; p.az = Math.sin(q) * w; p.ang = q; p.va = zuf(-12, 12); L.push(p);
    }
    function truemmerSchritt(dt) {
      let w = 0;
      for (let i = 0; i < L.length; i++) {
        const p = L[i]; p.t += dt; if (p.t >= p.max) { frei.push(p); continue; }
        p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.ang += p.va * dt;
        if (p.y < 0.04 && p.vy < 0 && Math.abs(p.x) < BB / 2 && Math.abs(p.z) < BT / 2) { p.y = 0.04; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; p.va *= 0.6; }
        const k = clamp((p.max - p.t) / 0.3, 0, 1); tmpM.compose(tmpV.set(p.x, p.y, p.z), tmpQ.setFromAxisAngle(achse.set(p.ax, p.ay, p.az), p.ang), tmpS.set(p.sx * k, p.sy * k, p.sz * k)).toArray(truemmer.instanceMatrix.array, w * 16);
        const f = p.f; truemmer.instanceColor.array.set(f, w * 3); L[w++] = p;
      }
      L.length = w; truemmer.count = w; truemmer.visible = w > 0; if (w) { truemmer.instanceMatrix.needsUpdate = true; truemmer.instanceColor.needsUpdate = true; }
    }

    /* ---------- Tiefe: Asteroiden treiben weit hinten im All und ganz nah vor der Kamera vorbei, nie über dem Feld ---------- */
    const AN = 34, AM = 10, asteroiden = new T.InstancedMesh(Modelle.asteroid(), Modelle.materials.land, AN + AM), AST = []; asteroiden.frustumCulled = false; asteroiden.visible = false; asteroiden.renderOrder = -8; scene.add(asteroiden);
    { const r = TD.rng(1207); for (let i = 0; i < AN; i++) { const nah = i < 5; AST.push({ nah, x: r(), y: r(), z: r(), v: (nah ? 0.5 : 0.1 + 0.16 * r()) * (r() < 0.5 ? -1 : 1), g: nah ? 0.2 + 0.22 * r() : 0.35 + 1.1 * r() * r(), ax: r() - 0.5, ay: r() - 0.5, az: r() - 0.5, w: (r() - 0.5) * (nah ? 1.4 : 0.5), ph: r() * 6 }); asteroiden.setColorAt(i, tmpC.set(['#8C7A6E', '#7A7788', '#9A8878', '#6E7488'][i % 4])); } }
    function tiefe() {
      asteroiden.visible = szene === 'kampf'; if (!asteroiden.visible) return; const n = stufe > 3 ? 14 : AN;
      for (let i = 0; i < AN; i++) {
        const a = AST[i]; let x, y, z, g = a.g; if (i >= n || (a.nah && ruhig)) g = 0;
        if (a.nah) { const u = ((uhr * 0.045 * Math.abs(a.v) * 2 + a.x) % 1 + 1) % 1; x = (u * 2 - 1) * 9 * Math.sign(a.v); y = 2.4 + 1.6 * a.y; z = i % 2 ? 9 + a.z : -7.6 - a.z * 0.8; if (g) bild.setz('schatten', x + 0.7, 0.03, z - 0.4, g * 2, g * 1.6, 0, 0, 0, 0.02, 0.24, 0, 1); }
        else { const w = 26; x = (((a.x * w + uhr * a.v) % w) + w) % w - w / 2; z = -15 - 13 * a.z; y = -1.5 - (a.z * 4 + 4) * (0.35 + a.y); }
        tmpM.compose(tmpV.set(x, y, z), tmpQ.setFromAxisAngle(achse.set(a.ax, a.ay, a.az).normalize(), a.ph + uhr * a.w), tmpS.set(g, g, g)).toArray(asteroiden.instanceMatrix.array, i * 16);
      }
      const M = game ? game.meteore : []; asteroiden.count = AN + Math.min(AM, M.length);
      for (let i = 0; i < M.length && i < AM; i++) { // fallende Brocken: erst der Kreis am Boden, dann der Einschlag
        const m = M[i], X = wx(m.x), Z = wz(m.y), u = clamp(1 - m.t / 0.75, 0, 1), k = clamp(1 - m.t / 1.7, 0, 1), h = (1 - u) * 9, px = X + h * 0.45, pz = Z - h * 0.35, p = 0.6 + 0.4 * Math.sin(uhr * 14);
        bild.setz('welle', X, 0.05, Z, m.r * 2, m.r * 2, 0, 1, 0.45, 0.2, 0.9, 1, 1); bild.setz('stoss', X, 0.052, Z, m.r * 2 * k, m.r * 2 * k, 0, 1, 0.6, 0.25, 0.9 * p, 1, 1); bild.setz('schein', X, 0.045, Z, m.r * 2.4, m.r * 2.4, 0, 1, 0.3, 0.1, 0.2 + 0.45 * k, 1, 1); bild.setz('plus', X, 0.053, Z, 0.3, 0.3, 0.785, 1, 0.7, 0.4, p, 1, 1);
        const g = u > 0 ? 0.34 : 0; tmpM.compose(tmpV.set(px, h + 0.15, pz), tmpQ.setFromAxisAngle(achse.set(0.5, 0.6, 0.3).normalize(), uhr * 9 + m.id), tmpS.set(g, g, g)).toArray(asteroiden.instanceMatrix.array, (AN + i) * 16);
        if (u > 0) { strahlen.setz(px + 1.5, h + 3.4, pz - 1.2, px, h + 0.15, pz, 0.02, 0.26, 1, 0.55, 0.2, 1.4, 4, 1.4); bild.setz('schein', px, h + 0.15, pz, 1.5, 1.5, 0, 1, 0.55, 0.2, 1, 1, 0); }
      }
      asteroiden.instanceMatrix.needsUpdate = true;
    }
    /* ---------- Kreuzer: schwebt hinter dem Feld, feuert die Superkräfte ---------- */
    let schiff = null, schiffFuer = ''; v.kreuzer = null; const schiffPos = new T.Vector3(-2.6, 0.2, -10);
    function kreuzerZeigen(dt) {
      if (schiff) schiff.root.visible = true; else { schiff = Modelle.kreuzer(); schiff.root.traverse(o => o.layers.disable(1)); spiel.add(schiff.root); schiffFuer = ''; } if (schiffFuer !== v.kreuzer) { schiffFuer = v.kreuzer; schiff.ausbau(schiffFuer); } const R = schiff.root, an = K.intro; // fliegt beim Kampfbeginn ein
      R.position.set(schiffPos.x - 6 * an * an + 0.2 * Math.sin(uhr * 0.13), schiffPos.y + 1.5 * an, schiffPos.z); R.rotation.set(0.1, -0.16 + 0.05 * Math.sin(uhr * 0.19), 0); R.scale.setScalar(0.88); if (finale) kreuzerFinale(R); schiff.update(dt, uhr); if (!R.visible) return;
      const c = Math.cos(R.rotation.y), s = Math.sin(R.rotation.y); for (const k of [-0.26, 0.26]) { const x = R.position.x - c * 1.56 + s * k, z = R.position.z + s * 1.56 + c * k, g = 0.54 + 0.1 * Math.sin(uhr * 23 + k); bild.setz('schein', x, R.position.y, z, g, g, 0, 0.5, 0.88, 1, 0.9, 1, 0); strahlen.setz(x - c * (0.62 + an), R.position.y, z + s * (0.62 + an), x, R.position.y, z, 0.02, 0.1, 0.5, 0.88, 1, 1.1, 10, 1.3); }
      for (const n in schiff.lade) { const l = schiff.lade[n]; if (l < 0.02) continue; const p = schiff.punkt(n), f = n === 'ring' || n === 'fluegel' ? VIOLETT : n === 'uhr' ? EIS : n === 'hangar' ? PLASMA : n === 'kuppel' ? KUPPEL : n === 'buchten' ? DROHNE : FA; bild.setz('schein', p.x, p.y, p.z, 2.6 * l, 2.6 * l, 0, f[0], f[1], f[2], l, 1, 0); bild.setz('glanz', p.x, p.y, p.z, 2 * l, 2 * l, uhr * 2, 1, 1, 1, l, 1, 0); }
    }
    const VIOLETT = F('#B78CFF'), EIS = F('#BFE2FF'), KUPPEL = F('#6CFFC8'), DROHNE = F('#8FFFB4'), ION = F('#8FD8FF');

    /* ---------- Teilchen (flache Bildchen) ---------- */
    const TP = [], abfall = {}; for (let i = 0; i < 1800; i++) TP.push({});
    let tn = 0, tMax = 1800;
    // leben s; g0→g1 Größe. Danach setzbar: vx…, boden, dreh/vd, schwer, brems, zug (streckt entlang der Bewegung), ein (Einblendanteil), warte
    function neu(k, x, y, z, leben, g0, g1, farbe, a, add) {
      if (tn >= tMax) return abfall;
      const p = TP[tn++], f = typeof farbe === 'string' ? F(farbe) : farbe;
      p.k = k; p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.t = 0; p.max = leben; p.g0 = g0; p.g1 = g1; p.r = f[0]; p.g = f[1]; p.b = f[2]; p.a = a; p.add = add;
      p.boden = 0; p.dreh = 0; p.vd = 0; p.schwer = 0; p.brems = 0; p.zug = 0; p.ein = 0; p.warte = 0;
      return p;
    }
    function teilchenSchritt(dt) {
      const ku = K.r, kv = K.u;
      for (let i = 0; i < tn; i++) {
        const p = TP[i];
        if (p.warte > 0) { p.warte -= dt; continue; }
        p.t += dt;
        if (p.t >= p.max) { tn--; TP[i] = TP[tn]; TP[tn] = p; i--; continue; }
        if (p.brems) { const b = Math.exp(-p.brems * dt); p.vx *= b; p.vy *= b; p.vz *= b; }
        p.vy -= p.schwer * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.dreh += p.vd * dt;
        const u = p.t / p.max, g = lerp(p.g0, p.g1, 1 - (1 - u) * (1 - u)), a = p.a * (p.ein ? (u < p.ein ? u / p.ein : 1 - (u - p.ein) / (1 - p.ein)) : 1 - u * u);
        let b = g, d = p.dreh;
        if (p.zug) { const sx = p.vx * ku.x + p.vy * ku.y + p.vz * ku.z, sy = p.vx * kv.x + p.vy * kv.y + p.vz * kv.z; d = Math.atan2(sy, sx); b = g * (1 + Math.hypot(sx, sy) * p.zug); }
        bild.setz(p.k, p.x, p.y, p.z, b, g, d, p.r, p.g, p.b, a, p.add, p.boden);
      }
    }
    // Schwebende Zahlen
    const zahlen = [], ZW = [1, 1, 1], ZG = [1, 0.8, 0.25], ZV = [0.42, 1, 0.66]; // weiß, kritisch, Vorteil
    function zahl(x, y, z, wert, gross, farbe) {
      if (zahlen.length >= 34) { if (!gross) return; zahlen.shift(); }
      wert = Math.max(1, Math.round(wert)); zahlen.push({ x: x + zuf(-0.12, 0.12), y, z, t: 0, s: wert >= 10000 ? Math.round(wert / 1000) + 'k' : String(wert), g: gross || 0, f: farbe || (gross ? ZG : ZW) });
    }
    function zahlenSchritt(dt) {
      for (let i = zahlen.length - 1; i >= 0; i--) {
        const n = zahlen[i], L = n.g ? 0.95 : 0.6; n.t += dt; if (n.t > L) { zahlen.splice(i, 1); continue; }
        const u = n.t / L, p = Math.min(1, n.t / 0.1), g = (n.g ? 0.3 + 0.1 * Math.min(2, n.g) : 0.235) * (p < 1 ? 0.6 + 0.9 * p : 1.5 - 0.5 * Math.min(1, (n.t - 0.1) / 0.12)), a = (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1), l = n.s.length;
        for (let k = 0; k < l; k++) { const o = (k - (l - 1) / 2) * g * 0.6; bild.setz('z' + n.s[k], n.x + K.r.x * o, n.y + 0.3 + u * 0.45, n.z + K.r.z * o, g, g, 0, n.f[0], n.f[1], n.f[2], a, 0, 0); }
      }
    }

    /* ---------- Effekte ---------- */
    const voll = () => v.effekte !== 'ruhig' && !ruhig;
    const wackeln = s => { if (voll()) beben = Math.min(0.8, beben + s * 0.55); };
    const blitzen_ = s => { if (voll()) blitz = Math.max(blitz, s * 0.4); };
    // kurze Zeitlupe (Sekunden echter Zeit) bzw. Standbild bei Wuchttreffern
    const zeitlupe = s => { if (voll()) lupe = Math.max(lupe, s); };
    const halt = s => { if (voll() && stopp < 0.01 && uhr - letztHalt > 1.2) { stopp = s; letztHalt = uhr; } }; let letztHalt = -9;
    const wellen = [0, 1, 2, 3].map(() => ({ t: 9, d: 1, x: 0, y: 0, z: 0, r: 0, s: 0 })); let wn = 0;
    function druck(x, y, z, r, s, d) { if (!voll()) return; const w = wellen[wn = (wn + 1) % 4]; w.t = 0; w.d = d || 0.45; w.x = x; w.y = y; w.z = z; w.r = r; w.s = s; }
    function funken(x, y, z, n, tempo, farbe, g) {
      n = Math.ceil(n * STUFEN[stufe].p);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, e = zuf(-0.1, 1), c = Math.sqrt(Math.max(0, 1 - e * e)), s = tempo * zuf(0.5, 1.1), p = neu('strich', x, y, z, zuf(0.18, 0.42), g || 0.1, (g || 0.1) * 0.4, farbe, 1, 1);
        p.vx = Math.cos(a) * c * s; p.vy = e * s; p.vz = Math.sin(a) * c * s; p.schwer = 5; p.brems = 2.4; p.zug = 0.3;
      }
    }
    function ringWelle(x, y, z, r0, r1, dauer, farbe, a, art) { const p = neu(art || 'stoss', x, y, z, dauer, r0 * 2, r1 * 2, farbe, a, 1); p.boden = 1; return p; }
    function blitzen(x, y, z, leben, g, farbe, a) { return neu('schein', x, y, z, leben, g, g * 1.25, farbe, a, 1); }
    function qualm(x, y, z, leben, g0, g1, farbe, a) { const p = neu('rauch', x, y, z, leben, g0, g1, farbe, a, 0.5); p.dreh = Math.random() * TAU; p.vd = zuf(-1, 1); return p; }
    /* Licht auf der Umgebung: drei kurze Punktlichter, die Boden, Türme und Gegner wirklich anleuchten. Das schwächste macht Platz. */
    const lichter = [0, 1, 2].map(() => ({ t: 9, d: 1, x: 0, y: 0, z: 0, r: 1, k: 0, f: FA }));
    function leuchten(x, y, z, r, farbe, kraft, dauer) {
      let q = null, s0 = 1e9; for (const l of lichter) { const s = l.t >= l.d ? -1 : l.k * (1 - l.t / l.d); if (s < s0) { s0 = s; q = l; } } if (s0 > kraft) return;
      q.t = 0; q.d = dauer || 0.35; q.x = x; q.y = y; q.z = z; q.r = r; q.k = kraft; q.f = typeof farbe === 'string' ? F(farbe) : farbe;
    }
    function lichterLegen(dt) {
      const O = Modelle.sonne.lOrt.value, C = Modelle.sonne.lFarbe.value;
      for (let i = 0; i < 3; i++) { const q = lichter[i]; q.t += dt; const a = 1 - q.t / q.d; if (a <= 0 || !voll()) { O[i].w = 0; continue; } const k = q.k * a * a; O[i].set(q.x, q.y, q.z, 1 / (q.r * q.r)); C[i].set(q.f[0] * k, q.f[1] * k, q.f[2] * k); }
    }
    // Explosion in Farbe f, Größe r, Wucht w 0…1
    function explosion(x, y, z, r, f, w) {
      leuchten(x, y + 0.45 + r * 0.3, z, 1.6 + r * 2.4, f, 1.1 + 1.7 * w, 0.3 + 0.35 * w);
      if (w > 0.25) { for (let i = 0, n = Math.round((3 + 9 * w) * STUFEN[stufe].p); i < n; i++) brocken(x + zuf(-0.2, 0.2) * r, y + 0.1, z + zuf(-0.2, 0.2) * r, 0.1 + 0.12 * w, STEIN, zuf(0.6, 1.3), zuf(0.8, 2.6 + 1.4 * w), zuf(1.6, 3.4 + 2 * w)); const q = qualm(x, y + 0.2, z, 0.9 + 0.5 * w, r * 0.7, r * 1.7, '#3A3238', 0.5); q.vy = 0.8; q.brems = 1.2; q.warte = 0.05; }
      neu('platzer', x, y + 0.1, z, 0.17, r * 1.5, r * 2.7, '#FFFFFF', 1, 1).dreh = Math.random() * TAU; blitzen(x, y + 0.1, z, 0.28, r * 2.8, f, 1); const s = neu('schein', x, 0.03, z, 0.5, r * 4, r * 3.4, f, 0.55, 1); s.boden = 1;
      ringWelle(x, 0.05, z, r * 0.25, r * 1.15, 0.38, f, 1); if (w > 0.3) ringWelle(x, 0.06, z, r * 0.1, r * 1.5, 0.6, '#FFFFFF', 0.5, 'welle');
      funken(x, y + 0.1, z, 6 + 16 * w, 3 + 4 * w, f, 0.11 + 0.05 * w); const n = Math.round((3 + 6 * w) * STUFEN[stufe].p);
      for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random(), q = qualm(x + Math.cos(a) * r * 0.25, y + 0.1, z + Math.sin(a) * r * 0.25, zuf(0.4, 0.9), r * 0.5, r * 1.1, f, 0.3); q.vx = Math.cos(a) * r; q.vz = Math.sin(a) * r; q.vy = zuf(0.2, 0.7); q.brems = 3; }
    }
    // Kettenblitze: gezackte Linien, die kurz stehen
    const boegen = [];
    function bogenLegen(pts, farbe, dauer) { if (boegen.length < 40) boegen.push({ pts, f: farbe, t: 0, d: dauer || 0.17 }); }
    function bogenSchritt(dt) {
      for (let i = boegen.length - 1; i >= 0; i--) {
        const b = boegen[i]; b.t += dt; if (b.t > b.d) { boegen.splice(i, 1); continue; }
        const a = 1 - b.t / b.d;
        for (let k = 0; k + 5 < b.pts.length; k += 3) {
          const x0 = wx(b.pts[k]), z0 = wz(b.pts[k + 1]), y0 = b.pts[k + 2], x1 = wx(b.pts[k + 3]), z1 = wz(b.pts[k + 4]), y1 = b.pts[k + 5], l = Math.hypot(x1 - x0, z1 - z0), n = clamp(Math.ceil(l / 0.28), 2, 7); let px = x0, py = y0, pz = z0;
          for (let j = 1; j <= n; j++) { const u = j / n, w = j < n ? 0.13 : 0, qx = lerp(x0, x1, u) + zuf(-w, w), qy = lerp(y0, y1, u) + zuf(-w, w), qz = lerp(z0, z1, u) + zuf(-w, w); strahlen.setz(px, py, pz, qx, qy, qz, 0.07, 0.07, b.f[0], b.f[1], b.f[2], a * 1.2, 26, 1.8); px = qx; py = qy; pz = qz; }
          bild.setz('schein', x1, y1, z1, 0.6 * a, 0.6 * a, 0, b.f[0], b.f[1], b.f[2], a, 1, 0);
        }
      }
    }
    // Eingesammeltes fliegt zum Energiezähler
    const flieger = [];
    function fliegerSchritt(dt) {
      for (let i = flieger.length - 1; i >= 0; i--) {
        const q = flieger[i]; q.t += dt / 0.42; if (q.t >= 1) { flieger.splice(i, 1); continue; } if (q.t < 0) continue;
        const z = muenzZiel(), e = q.t * q.t * (3 - 2 * q.t), x = lerp(q.x, z.x, e), y = lerp(q.y, z.y, e) + Math.sin(e * Math.PI) * 0.7, w = lerp(q.z, z.z, e), g = lerp(0.36, 0.2, e);
        bild.setz(q.k ? 'kristall' : 'orb', x, y, w, q.k ? g * 0.8 : g, g, 0, q.k ? 0.85 : 1, q.k ? 0.75 : 0.85, q.k ? 1 : 0.4, 1, 1, 0);
      }
    }
    // Gegner zerspringt
    /* Der Körper zerlegt sich in seine Bauteile. Bosse bleiben erst stehen, brennen in mehreren Stufen aus und bersten dann. */
    const leichen = [];
    function bruchBeginn(q, e, x, y, z) {
      gegner.delete(e.id); if (!q.m) { if (!e.gross && (leichen.length > 9 || stufe > 3)) return; q.m = Modelle.enemy(e.type, volk); spiel.add(q.m.root); q.m.root.position.set(x, y, z); q.m.root.rotation.set(0, -q.dreh, 0); q.m.root.scale.setScalar(GG * (e.gross ? 1.35 : 1)); q.m.update(e, 0, zeit); }
      q.m.root.userData.flash = 1; leichen.push({ m: q.m, e, x, y, z, t: 0, stufen: e.boss ? 1.25 : 0, d: e.boss ? 3 : e.gross ? 1.5 : 1.05, naechst: 0, vx: zuf(-0.4, 0.4), vz: zuf(-0.4, 0.4), vy: zuf(0.5, 1.1), dreh: zuf(-2, 2), w: e.boss ? 2.2 : e.gross ? 1.6 : 1.15, finale: e.boss && voll() && game.wave >= game.waveCount && e.wave === game.waveCount });
    }
    function leichenSchritt(dt, rdt) {
      for (let i = leichen.length - 1; i >= 0; i--) {
        const q = leichen[i], R = q.m.root, h = q.e.boss && dt > 0 ? rdt * 0.85 : dt; q.t += h; const r0 = q.e.r;
        const wartet = q.finale && !q.geborsten && !(finale && finale.t >= finale.a); if (q.finale && !q.geborsten && !wartet) q.t = Math.max(q.t, q.stufen);
        if (wartet && q.t >= q.stufen && !finale) { // Begleiter leben noch: Das Wrack steht und brennt
          q.m.zucken(zeit + q.t, 0.22); q.m.mat.uniforms.uRiss.value = 1; if (dt > 0) wrackBrennt(q.x, q.y, q.z, r0, q.m.height * GG, 1); if (q.t >= q.naechst) { q.naechst = q.t + zuf(0.7, 1.3); explosion(q.x + zuf(-0.6, 0.6) * r0, q.y + zuf(0.3, 1.3) * r0, q.z + zuf(-0.6, 0.6) * r0, 0.3, '#FFC46B', 0.25); }
          const g = 1.9 + 0.3 * Math.sin(uhr * 5); bild.setz('schein', q.x, q.y + r0 * 0.7, q.z, g, g, 0, 1, 0.6, 0.25, 0.55, 1, 0); bild.setz('schatten', q.x, 0.012, q.z, r0 * 2.8, r0 * 2.6, 0, 0, 0, 0.02, 0.36, 0, 1); continue;
        }
        if (q.t < q.stufen || wartet) { // Bosstod, erste Stufen: Risse aus Licht, Folgeexplosionen, immer schneller
          const u = Math.min(1, q.t / q.stufen); q.m.zucken(zeit + q.t, 0.3 + 0.7 * u); q.m.mat.uniforms.uRiss.value = 1;
          if (q.t >= q.naechst) { q.naechst = q.t + 0.24 - 0.14 * u; const x = q.x + zuf(-0.8, 0.8) * r0, y = q.y + zuf(0.1, 1.5) * r0, z = q.z + zuf(-0.8, 0.8) * r0; explosion(x, y, z, 0.35 + 0.3 * u, Math.random() < 0.5 ? '#FFC46B' : FF, 0.35); wackeln(0.16); for (let k = 0; k < 4; k++) brocken(x, y, z, 0.16, FF, zuf(0.6, 1.2), zuf(1, 3), zuf(1, 3)); }
          for (let k = 0; k < 6; k++) { const a = k * 1.05 + q.t * (k % 2 ? 1.3 : -0.9), l = (0.6 + 2.2 * u) * (0.7 + 0.3 * Math.sin(uhr * 17 + k * 2)); strahlen.setz(q.x, q.y + r0 * 0.7, q.z, q.x + Math.cos(a) * l, q.y + r0 * 0.7 + l * (0.35 + 0.3 * Math.sin(k * 4)), q.z + Math.sin(a) * l, 0.02, 0.22 * u + 0.05, 1, 0.8, 0.45, 0.9 * u, 3, 0.7); }
          const g = 1.4 + 2.6 * u; bild.setz('schein', q.x, q.y + r0 * 0.7, q.z, g, g, 0, 1, 0.75, 0.4, 0.4 + 0.5 * u, 1, 0); continue;
        }
        if (q.stufen && !q.geborsten) { q.geborsten = true; q.m.mat.uniforms.uRiss.value = 0; q.m.root.userData.flash = 1; q.m.zucken(0, 0); zerspringen(q.e, q.x, q.y, q.z); spur(q.x, q.z, 1.1, FF, 14); for (let k = 0; k < 30; k++) { const a = k / 30 * TAU, p = neu('strich', q.x, 0.25, q.z, zuf(0.5, 0.9), 0.14, 0.05, k % 2 ? '#FFFFFF' : '#FFC46B', 1, 1); p.vx = Math.cos(a) * zuf(4, 7); p.vz = Math.sin(a) * zuf(4, 7); p.brems = 2; p.zug = 0.2; } }
        const u = (q.t - q.stufen) / (q.d - q.stufen); if (u >= 1) { q.m.dispose(); leichen.splice(i, 1); continue; }
        q.vy -= 1.7 * h; q.x += q.vx * h; q.z += q.vz * h; q.y = Math.max(q.e.fly ? 0.05 : 0, q.y + q.vy * h); const k = clamp((1 - u) / 0.45, 0, 1);
        R.position.set(q.x, q.y, q.z); R.rotation.y += q.dreh * h; R.rotation.z += q.dreh * 0.4 * h; R.scale.setScalar(GG * (q.e.gross ? 1.35 : 1) * (0.35 + 0.65 * k)); q.m.bruch(h, q.w, k);
        if (dt > 0 && Math.random() < 0.3 && stufe < 2) qualm(q.x + zuf(-0.2, 0.2) * r0, q.y + r0 * 0.6, q.z, zuf(0.4, 0.8), 0.12, 0.42, '#5A4A48', 0.35).vy = 0.5;
      }
    }
    // Rauch, Flammen und Funken an einem angeschlagenen Boss; k = Stärke 0…1
    function wrackBrennt(x, y, z, r, H, k) {
      if (Math.random() < 0.25 + 0.3 * k) { const p = qualm(x + zuf(-0.6, 0.6) * r, y + H * zuf(0.5, 1), z + zuf(-0.5, 0.5) * r, zuf(0.7, 1.3), 0.18, 0.6 + 0.3 * k, '#3C3438', 0.5); p.vy = zuf(0.6, 1.2); p.vx = 0.2; }
      if (Math.random() < 0.3 + 0.5 * k) { const p = neu('flamme', x + zuf(-0.6, 0.6) * r, y + H * zuf(0.35, 0.85), z + zuf(-0.2, 0.6) * r, zuf(0.25, 0.5), 0.3 + 0.22 * k, 0.08, Math.random() < 0.6 ? '#FF8A2E' : '#FFD27A', 0.95, 1); p.vy = zuf(0.5, 1.1); }
      if (Math.random() < 0.08 + 0.12 * k) funken(x + zuf(-0.6, 0.6) * r, y + H * zuf(0.4, 0.9), z + zuf(-0.4, 0.6) * r, 4, 2.6, '#FFD166', 0.09);
    }
    function zerspringen(e, x, y, z) {
      const g = e.r, gross = e.boss || e.gross, w = e.boss ? 1.7 : e.gross ? 1.3 : 1, m = gross ? 1 : clamp(1.3 - L.length / 160, 0.3, 1);
      for (let i = 0, n = Math.round((e.boss ? 46 : e.gross ? 22 : 4 + g * 14) * m * STUFEN[stufe].p); i < n; i++) brocken(x + zuf(-0.5, 0.5) * g, y + zuf(0.05, g * 1.4), z + zuf(-0.5, 0.5) * g, g * zuf(0.35, 0.75), FF, zuf(0.6, 1.3) * w, zuf(0.8, 3) * w, zuf(1.4, 4) * w);
      if (gross || g > 0.31) explosion(x, y + g * 0.5, z, Math.max(0.36, g * 1.5), FF, e.boss ? 1 : e.gross ? 0.8 : 0.3); else { blitzen(x, y + g * 0.6, z, 0.2, g * 4.2, FF, 0.75); ringWelle(x, 0.05, z, g * 0.4, g * 2, 0.28, FF, 0.7); funken(x, y + g, z, 3, 2.6, FF, 0.09); }
      if (e.boss) {
        zeitlupe(1.1); wackeln(1); blitzen_(0.35); druck(x, 0.5, z, 0.9, 0.05, 0.9);
        for (let i = 0; i < 5; i++) { const p = ringWelle(x, 0.06 + i * 0.02, z, 0.3, 2 + i * 0.9, 0.7 + i * 0.12, i % 2 ? '#FFFFFF' : FF, 0.9, i % 2 ? 'welle' : 'stoss'); p.warte = i * 0.09; }
        for (let i = 0; i < 26; i++) { const p = neu('glanz', x + zuf(-1.4, 1.4), y + zuf(0, 1.6), z + zuf(-1.4, 1.4), zuf(0.3, 0.7), 0.1, 0.7, i % 2 ? '#FFFFFF' : FF, 1, 1); p.warte = zuf(0.1, 0.9); }
      } else if (e.gross) { zeitlupe(0.35); wackeln(0.5); druck(x, 0.4, z, 0.4, 0.028, 0.5); } else if (g > 0.33) { wackeln(0.14); druck(x, 0.3, z, 0.16, 0.012, 0.3); }
    }

    /* ---------- Türme ---------- */
    const tuerme = new Map(), GLUT0 = [1, 0.6, 0.2]; let bildNr = 0;
    function turmSync(dt) {
      if (!game) return; bildNr++; if (finale) finale.nr = 0;
      for (const t of game.towers) {
        let q = tuerme.get(t.id);
        if (!q) { const T1 = titanNeu.delete(t.id); q = { t, m: null, lvl: 0, branch: null, an: T1 ? 'titan' : 'bau', at: frisch ? 9 : 0, wirbel: 0, phase: Math.random() * 6, dreh: 0, kraft: 0, gr: TD.TITANEN[t.kind] ? TG : GT, titan: !!TD.TITANEN[t.kind] }; tuerme.set(t.id, q); }
        q.t = t;
        const neuBau = !q.m || q.lvl !== t.lvl || q.branch !== (t.branch || null); if (neuBau && q.m && !frisch && q.um == null) q.um = 0.2;
        if (neuBau && !(q.m && q.um != null && (q.um -= dt) > 0)) {
          q.um = null; if (q.m) { q.m.dispose(); q.an = 'ausbau'; q.at = 0; }
          q.lvl = t.lvl; q.branch = t.branch || null; q.m = Modelle.tower(t.kind, t.lvl, q.branch, t.owner ? 0 : v.optik[t.kind] || 0, t.owner ? 'b' : 'a'); spiel.add(q.m.root); q.m.root.position.set(wx(t.x), 0, wz(t.y));
        }
        q.nr = bildNr; if (finale && finale.t >= finale.b) { anBord(q.m, wx(t.x), wz(t.y), finale.nr++, GT); continue; } if (!q.gelandet && q.an === 'bau' && q.at < 1 && wurf && !wurf.t && uhr - wurf.uhr < 0.4) { q.gelandet = true; q.an = null; q.neu = true; q.fl = { x0: wurf.x, y0: wurf.y, z0: wurf.z, t: 0, d: 0.2, h: 0.12 }; wurf = null; } if (!q.gelandet) { q.gelandet = true; if (q.an === 'bau' && q.at < 1) kapselnDa.push({ q, k: Modelle.kapsel(), x: wx(t.x), z: wz(t.y), t: 0, da: false, f: t.owner ? FB : FA, w: Math.random() * TAU }); } turmZeichnen(q, dt);
      }
      kapselSchritt(dt);
      for (const [id, q] of tuerme) if (q.nr !== bildNr) { if (q.zu && q.m && fliegtZu(q, dt)) continue; if (q.m) q.m.dispose(); tuerme.delete(id); }
    }
    // Verschmelzen: Der eine Turm fliegt in den anderen hinein und vergeht im Licht
    const titanNeu = new Set(); let wurf = null; // wurf = wo der Turm am Finger losgelassen wurde
    function fliegtZu(q, dt) {
      const z = q.zu; z.t += dt / z.d; if (z.t >= 1) return false; const e = z.t * z.t, X = lerp(z.x0, z.x, e), Z = lerp(z.z0, z.z, e), y = (z.y0 || 0) * (1 - e) + 0.9 * Math.sin(z.t * Math.PI), R = q.m.root, k = 1 - 0.75 * e; q.m.update(null, 0, zeit); klar(q);
      R.visible = true; R.position.set(X, y, Z); R.scale.setScalar(q.gr * k); q.m.mat.uniforms.uFlash.value = e; bild.setz('schein', X, y + 0.4, Z, 1.8, 1.8, 0, z.f[0], z.f[1], z.f[2], 0.4 + 0.6 * e, 1, 0); if (dt > 0) neu('glanz', X + zuf(-0.2, 0.2), y + zuf(0.1, 0.6), Z + zuf(-0.2, 0.2), 0.35, 0.3, 0.03, z.f, 1, 1); return true;
    }
    function klar(q) { if (q.blass) { q.blass = false; q.m.mat.transparent = false; q.m.mat.uniforms.uAlpha.value = 1; } }
    function ortVon(t, x0, y0) { return wurf && wurf.t === t && uhr - wurf.uhr < 0.4 ? wurf : { x: wx(x0), y: 0, z: wz(y0) }; }
    // Landung: Die Kapsel fällt aus dem All, bremst mit Triebwerk, setzt auf und klappt auf. Der Turm schießt da längst mit.
    const kapselnDa = [], FALL = 0.36;
    function kapselSchritt(dt) {
      for (let i = kapselnDa.length - 1; i >= 0; i--) {
        const c = kapselnDa[i], R = c.k.root; c.t += dt; if (!R.parent) spiel.add(R); if (c.t > 1.05 || c.q.nr !== bildNr) { c.k.dispose(); kapselnDa.splice(i, 1); continue; }
        const u = Math.min(1, c.t / FALL), y = 9 * (1 - u) * (1 - u), f = c.f, weg = clamp((1.05 - c.t) / 0.3, 0, 1); R.position.set(c.x, y - 0.25 * (1 - weg), c.z); R.rotation.y = c.w; R.scale.setScalar(1.12 * (0.4 + 0.6 * weg)); c.k.stell(u < 1 ? 0 : 1 - Math.pow(1 - clamp((c.t - FALL) / 0.3, 0, 1), 3));
        if (u < 1) { strahlen.setz(c.x, y - 1.1, c.z, c.x, y, c.z, 0.03, 0.26, 1, 0.75, 0.4, 1.5, 6, 1.6); strahlen.setz(c.x, y + 3.5, c.z, c.x, y + 0.6, c.z, 0.02, 0.2, f[0], f[1], f[2], 0.8, 4, 0.6); const g = 2.2 - 1.2 * u; bild.setz('welle', c.x, 0.05, c.z, g, g, 0, f[0], f[1], f[2], u, 1, 1); bild.setz('schatten', c.x, 0.02, c.z, 1.3 * u, 1.3 * u, 0, 0, 0, 0.02, 0.5 * u, 0, 1); }
        else if (!c.da) { c.da = true; ringWelle(c.x, 0.05, c.z, 0.25, 1.2, 0.42, f, 1); blitzen(c.x, 0.3, c.z, 0.3, 1.7, f, 0.9); wackeln(0.1); druck(c.x, 0.2, c.z, 0.16, 0.012, 0.3); for (let n = 0; n < 9; n++) { const w = n / 9 * TAU, p = qualm(c.x + Math.cos(w) * 0.35, 0.08, c.z + Math.sin(w) * 0.35, zuf(0.4, 0.8), 0.2, 0.55, '#C9C3BC', 0.42); p.vx = Math.cos(w) * 1.7; p.vz = Math.sin(w) * 1.7; p.brems = 3.5; } funken(c.x, 0.15, c.z, 8, 3, f, 0.1); }
      }
    }
    // Stufe als kleine Punkte vor dem Sockel: gleiche Stufe erkennt man so auf einen Blick
    function stufenZeichen(t, X, Z) { const n = t.lvl, f = t.branch === 'b' ? [1, 0.62, 0.95] : t.branch ? [1, 0.84, 0.42] : FA; for (let i = 0; i < n; i++) { const x = X + (i - (n - 1) / 2) * 0.17; bild.setz('schatten', x, 0.05, Z + 0.53, 0.24, 0.24, 0, 0, 0, 0.02, 0.8, 0, 1); bild.setz('funke', x, 0.06, Z + 0.53, 0.2, 0.2, 0, f[0], f[1], f[2], 1, 0.7, 1); } }
    const VORLADEN = { moerser: GLUT0, rakete: GLUT0, tesla: F('#8FD0FF'), puls: null };
    function turmZeichnen(q, dt) {
      const t = q.t, m = q.m, c = FA; let X = wx(t.x), Z = wz(t.y), Y = 0; m.update(t, dt, zeit);
      let sy = 1, sx = 1;
      if (q.fl) { // Versetzen: hebt ab, neigt sich in die Kurve, setzt auf
        const f = q.fl; f.t += dt / f.d; const u = Math.min(1, f.t), e = u * u * (3 - 2 * u); X = lerp(f.x0, X, e); Z = lerp(f.z0, Z, e); Y = lerp(f.y0, 0, e) + f.h * Math.sin(u * Math.PI); const n = Math.sin(u * Math.PI) * 0.22; m.root.rotation.set((Z - f.z0) * n * 0.3, 0, -(X - f.x0) * n * 0.3); m.root.position.set(X, Y, Z);
        bild.setz('schein', X, Y, Z, 1.1, 1.1, 0, c[0], c[1], c[2], 0.8, 1, 0); strahlen.setz(X, Math.max(0, Y - 0.9), Z, X, Y, Z, 0.02, 0.3, c[0], c[1], c[2], 1.1, 6, 1.2); bild.setz('welle', wx(t.x), 0.04, wz(t.y), 1.3 - 0.3 * u, 1.3 - 0.3 * u, 0, c[0], c[1], c[2], u, 1, 1); if (dt > 0) neu('funke', X + zuf(-0.2, 0.2), Y, Z + zuf(-0.2, 0.2), 0.45, 0.16, 0.02, c, 0.9, 1);
        if (u >= 1) { // Aufsetzen: Federung, Staub und Lichtring
          q.fl = null; m.root.rotation.set(0, 0, 0); q.auf = 0.42; const g = q.neu ? 1.3 : 1, w0 = Math.random() * TAU, n = Math.round(12 * g); q.neu = false; ringWelle(X, 0.05, Z, 0.25, 1.25 * g, 0.42, c, 1); ringWelle(X, 0.055, Z, 0.2, 0.9 * g, 0.26, '#FFFFFF', 0.8, 'welle'); blitzen(X, 0.2, Z, 0.22, 1.5 * g, c, 0.8); leuchten(X, 0.4, Z, 2.2, c, 0.9 * g, 0.35); wackeln(0.07 * g); funken(X, 0.12, Z, 7, 2.6, c, 0.09);
          for (let i = 0; i < n; i++) { const w = w0 + i / n * TAU, p = qualm(X + Math.cos(w) * 0.38, 0.08, Z + Math.sin(w) * 0.38, zuf(0.4, 0.8), 0.16, 0.5 * g, '#C9C3BC', 0.42); p.vx = Math.cos(w) * 1.7 * g; p.vz = Math.sin(w) * 1.7 * g; p.brems = 3.5; }
        }
      } else if (m.root.position.x !== X || m.root.position.z !== Z || m.root.position.y) m.root.position.set(X, 0, Z);
      if (q.auf > 0) { q.auf -= dt; const w = 0.42 - Math.max(0, q.auf), k = Math.exp(-9 * w) * Math.sin(w * 26); sy = 1 - 0.3 * k; sx = 1 + 0.16 * k; } // federt nach
      const heben = zug && zug.quelle === t; if (heben) { q.blass = true; m.mat.transparent = true; m.mat.uniforms.uAlpha.value = 0.32; } else klar(q);
      if (q.an === 'titan') { // Ein Titan entsteht: erst Licht, dann wächst er über alle hinaus
        q.at += dt; const w = Math.max(0, q.at - 0.42), u = clamp(w / 0.55, 0, 1), f = F(TD.TITANEN[t.kind].farbe), licht = clamp(q.at / 0.4, 0, 1) * clamp((1.5 - q.at) / 0.8, 0, 1); m.root.visible = w > 0; sy = sx = u < 1 ? 1.2 * (1 - Math.pow(1 - u, 3)) : 1 + 0.2 * Math.exp(-5 * (w - 0.55)) * Math.cos(14 * (w - 0.55)); m.mat.uniforms.uFlash.value = clamp(1 - w / 0.7, 0, 1);
        strahlen.setz(X, 0, Z, X, 9, Z, 0.5 * licht, 0.9 * licht, f[0], f[1], f[2], 1.1 * licht, 3, 0.8); bild.setz('schein', X, 0.6, Z, 4 * licht, 4 * licht, 0, f[0], f[1], f[2], licht, 1, 0); bild.setz('wirbel', X, 0.05, Z, 3.4 * licht, 3.4 * licht, uhr * 5, f[0], f[1], f[2], licht, 1, 1); if (q.at > 2.2) { q.an = null; m.mat.uniforms.uFlash.value = 0; }
      } else if (q.an) { // Bau: wächst aus einem Lichtblitz. Ausbau: Aufbau springt hoch
        q.at += dt; const ab = q.an === 'bau' ? q.at - FALL : q.at, u = clamp(ab / 0.34, 0, 1), f = Math.exp(-7 * Math.max(0, ab - 0.2)) * Math.cos(24 * (ab - 0.2)); m.root.visible = ab >= 0;
        if (q.an === 'ausbau' && q.at < 0.5) { const h = q.at / 0.5; for (const o of [0, 0.22]) { const w = h - o; if (w > 0) bild.setz('stoss', X, 0.05 + w * 1.15, Z, 1.35 - 0.4 * w, 1.35 - 0.4 * w, 0, c[0], c[1], c[2], 1 - w, 1, 1); } } // Prüfstrahl fährt am neuen Aufbau hoch
        if (q.an === 'bau') { sy = u < 1 ? 1.15 * (1 - Math.pow(1 - u, 3)) : 1 + 0.13 * f; sx = 1 + (1 - sy) * 0.4; } else { m.kopf.position.y += 0.35 * Math.max(0, Math.sin(Math.min(1, q.at / 0.3) * Math.PI)); sy = 1 + 0.1 * f * (q.at > 0.2 ? 1 : 0); }
        m.mat.uniforms.uFlash.value = clamp(1 - ab / 0.3, 0, 1); if (q.at > 1.25) { m.root.visible = true; q.an = null; m.mat.uniforms.uFlash.value = 0; }
      }
      if (q.um != null) { const k = 1 - clamp(q.um / 0.2, 0, 1); sy = 1 - 0.55 * k * k; sx = 1 + 0.12 * k; m.mat.uniforms.uFlash.value = k; if (dt > 0) funken(X + zuf(-0.3, 0.3), 0.3, Z + zuf(-0.3, 0.3), 1, 2.4, '#FFE0A0', 0.09); }
      m.root.scale.set(sx * q.gr, Math.max(0.02, sy) * q.gr, sx * q.gr);
      bild.setz('schatten', X, 0.012, Z, q.titan ? 2 : 1.3, q.titan ? 2 : 1.3, 0, 0, 0, 0.02, heben ? 0.15 : 0.42, 0, 1);
      if (heben || q.fl) return;
      if (q.titan) { const f = F(TD.TITANEN[t.kind].farbe), p = 0.75 + 0.25 * Math.sin(uhr * 2.4 + q.phase); bild.setz('feld', X, 0.035, Z, 2.2, 2.2, uhr * 0.5, f[0], f[1], f[2], 0.8 * p, 1, 1); bild.setz('schein', X, 0.03, Z, 2.8, 2.8, 0, f[0], f[1], f[2], 0.4 * p, 1, 1); }
      else if (t.lvl > 1) stufenZeichen(t, X, Z);
      if (t.schub > 0) { const g = 1.15 + 0.12 * Math.sin(uhr * 14); bild.setz('welle', X, 0.045, Z, g, g, 0, 1, 0.84, 0.42, 0.9 * Math.min(1, t.schub), 1, 1); } // frisch verschmolzen: feuert doppelt
      if (game.himmel && game.himmel.id === 'sonne' && !t.stun && (t.kind === 'tesla' || t.kind === 'laser')) { const g = 1.15 + 0.1 * Math.sin(uhr * 9 + t.id); bild.setz('welle', X, 0.04, Z, g, g, 0, 1, 0.82, 0.35, 0.8, 1, 1); if (dt > 0 && Math.random() < 0.12) funken(X, 0.7, Z, 1, 2, '#FFD166', 0.08); }
      if (t.stun > 0) { if (dt > 0 && Math.random() < 0.3) funken(X + zuf(-0.2, 0.2), 0.45, Z, 2, 1.6, '#FFE14D', 0.08); const a = 0.6 + 0.4 * Math.sin(uhr * 12); bild.setz('blitz', X, m.height + 0.25, Z, 0.26, 0.26, 0, 1, 0.88, 0.3, a, 0, 0); return; }
      const r = t.stats.range;
      if (t.target && !q.an && t.cd < 0.42 && t.cd > 0 && t.stats.rate < 1.05 && VORLADEN[t.kind] !== undefined) { // Aufladen vor schweren Schüssen
        const k = 1 - t.cd / 0.42, A = muendungVon(m.root), lk = lookVon(t), f = lk ? lk.f : VORLADEN[t.kind] || c, g = 0.15 + 0.65 * k * k; bild.setz('schein', A.x, A.y, A.z, g, g, 0, f[0], f[1], f[2], k, 1, 0); bild.setz('reif', A.x, A.y, A.z, 0.9 * (1 - k), 0.9 * (1 - k), 0, f[0], f[1], f[2], 0.8 * k, 1, 0);
        if (dt > 0 && Math.random() < 0.5) { const w = Math.random() * TAU, p = neu('funke', A.x + Math.cos(w) * 0.45, A.y + zuf(-0.2, 0.3), A.z + Math.sin(w) * 0.45, 0.2, 0.12, 0.03, f, 1, 1); p.vx = -Math.cos(w) * 2.1; p.vz = -Math.sin(w) * 2.1; }
      }
      if (t.kind === 'anker') {
        const an = q.kraft = lerp(q.kraft, t.target ? 1 : 0.35, Math.min(1, dt * 5));
        for (let i = 0; i < 3; i++) { const u = (zeit * 0.4 + i / 3 + q.phase) % 1, s = 2 * r * (1 - u * 0.86); bild.setz('welle', X, 0.03, Z, s, s, 0, 0.55, 0.88, 1, Math.sin(u * Math.PI) * 0.26 * an, 1, 1); }
        bild.setz('feld', X, 0.035, Z, r * 1.7, r * 1.7, -zeit * 0.5, 0.55, 0.88, 1, 0.1 * an, 1, 1);
      } else if (t.kind === 'nova') {
        q.wirbel = Math.max(0, q.wirbel - dt * 2.6); q.dreh -= dt * (9 + 12 * q.wirbel);
        if (q.wirbel > 0.02) { const a = Math.min(1, q.wirbel * 1.6), b = t.branch === 'b', lk = lookVon(t), f = lk ? lk.f : b ? NOVAB : NOVAA; bild.setz('wirbel', X, 0.14, Z, 2.1 * r, 2.1 * r, q.dreh, f[0], f[1], f[2], 0.62 * a, 1, 1); if (lk && lk.n > 1) bild.setz('stoss', X, 0.1, Z, 2.1 * r * (1 - q.wirbel), 2.1 * r * (1 - q.wirbel), 0, lk.f[0], lk.f[1], lk.f[2], a, 1, 1); bild.setz('wirbel', X, 0.3, Z, 1.5 * r, 1.5 * r, q.dreh * 1.3 + 1, 1, 0.9, 0.6, 0.4 * a, 1, 1); }
      } else if (t.kind === 'brenner') flamme(t, q, m.root, dt);
      else if (t.kind === 'hangar' || t.stats.werk === 'flotte') { const p = 0.6 + 0.4 * Math.sin(uhr * 3 + q.phase); bild.setz('welle', X, m.kopf.position.y * q.gr + 0.06, Z, 0.72, 0.72, 0, DROHNE[0], DROHNE[1], DROHNE[2], 0.55 * p, 1, 1); }
      else if (t.kind === 'gravi') { const A = muendungVon(m.root), k = clamp(1 - t.cd * t.stats.rate, 0, 1), g = 0.34 + 0.3 * k, f = GRAVI; bild.setz('schein', A.x, A.y, A.z, g * 2.4, g * 2.4, 0, f[0], f[1], f[2], 0.35 + 0.4 * k, 1, 0); bild.setz('wirbel', A.x, A.y, A.z, g * 1.9, g * 1.9, uhr * 5 + q.phase, f[0], f[1], f[2], 0.5 + 0.4 * k, 1, 1); }
      else if (t.kind === 'relais') { const u = (zeit * 0.5 + q.phase) % 1; bild.setz('welle', X, 0.03, Z, 2 * r * u, 2 * r * u, 0, 0.5, 1, 0.75, (1 - u) * 0.4, 1, 1); }
      else if (t.kind === 'laser' && t.beams && t.beams.length) laserStrahl(t, m.root, dt);
    }
    const GRAVI = F('#C27BFF'), GLUTB = [0.42, 0.72, 1];
    /* Flammenkegel: dicht gestaffelte Zungen vom Rohr bis zur Reichweite, hell am Rohr, dunkelrot am Ende. Weg b brennt blau und schmal. */
    function flamme(t, q, R, dt) {
      const k = t.glut || 0, A = muendungVon(R), b = t.branch === 'b', lk = lookVon(t); bild.setz('schein', A.x, A.y, A.z, 0.3 + 0.1 * Math.sin(uhr * 23), 0.3, 0, b ? 0.5 : 1, b ? 0.8 : 0.6, b ? 1 : 0.2, 0.7, 1, 0); if (k < 0.03) return;
      const L = (t.stats.range - 0.25) * (0.35 + 0.65 * k), n = b ? 15 : 20, tk = Math.tan(t.stats.kegel) * 0.8;
      for (let i = 0; i < n; i++) {
        const u = (uhr * (b ? 2.6 : 1.9) + i / n) % 1, s = Math.sin(i * 12.9 + Math.floor(uhr * 1.9 + i / n) * 3.7), w = t.aim + Math.atan(tk) * s * (0.4 + 0.6 * u), d = 0.05 + L * u, g = (b ? 0.16 : 0.22) + (b ? 0.34 : 0.72) * u * (1.15 - 0.35 * u), h = Math.min(1, u * 6) * Math.pow(1 - u, 0.7) * k, x = A.x + Math.cos(w) * d, z = A.z + Math.sin(w) * d, y = lerp(A.y, 0.3, u) + 0.1 * u * Math.sin(uhr * 9 + i);
        const c = lk ? lk.f : b ? [lerp(0.8, 0.12, u), lerp(0.95, 0.4, u), 1] : [1, lerp(0.86, 0.2, Math.sqrt(u)), lerp(0.5, 0.03, u)]; bild.setz('rauch', x, y, z, g * 1.25, g * 1.25, uhr * 3 + i, c[0], c[1], c[2], 0.75 * h, 1, 0); bild.setz('flamme', x, y + 0.06, z, g * 0.8, g * 1.05, s * 0.5, c[0], c[1], c[2], 0.9 * h, 1, 0);
      }
      { const x = A.x + Math.cos(t.aim) * L * 0.55, z = A.z + Math.sin(t.aim) * L * 0.55, c = b ? GLUTB : [1, 0.45, 0.1], e = A.x + Math.cos(t.aim) * L * (b ? 0.6 : 0.34), f = A.z + Math.sin(t.aim) * L * (b ? 0.6 : 0.34); strahlen.setz(A.x, A.y, A.z, e, lerp(A.y, 0.35, 0.4), f, 0.05, b ? 0.1 : 0.16, b ? 0.75 : 1, b ? 0.92 : 0.8, b ? 1 : 0.45, 1.3 * k, 5, 0.9); bild.setz('schein', x, 0.03, z, L * 1.5, L * 1.5, 0, c[0], c[1], c[2], 0.5 * k, 1, 1); if (Math.random() < 0.3) leuchten(x, 0.5, z, L * 1.1, c, 0.7 * k, 0.12); }
      if (dt > 0 && Math.random() < 0.6 * k) { const w = t.aim + zuf(-1, 1) * t.stats.kegel, p = neu('funke', A.x + Math.cos(w) * 0.2, A.y, A.z + Math.sin(w) * 0.2, zuf(0.3, 0.6), 0.1, 0.02, b ? '#BFE6FF' : '#FFC46B', 1, 1); p.vx = Math.cos(w) * L * 2; p.vz = Math.sin(w) * L * 2; p.vy = zuf(0, 1); p.schwer = 1; if (!b && Math.random() < 0.35) { const r = qualm(A.x + Math.cos(w) * L, 0.45, A.z + Math.sin(w) * L, zuf(0.5, 0.9), 0.2, 0.6, '#4A3A38', 0.3); r.vy = 0.7; } }
    }
    const muendungsPunkt = new T.Vector3(), NOVAA = [1, 0.82, 0.35], NOVAB = [1, 0.55, 0.3];
    function muendungVon(R) { const m = R.userData.muzzle; m.updateWorldMatrix(true, false); return muendungsPunkt.setFromMatrixPosition(m.matrixWorld); }
    const SPEKTRUM = ['#FF6B6B', '#FFD166', '#7DFF9B', '#6CC8FF', '#D08CFF'];
    function laserStrahl(t, R, dt) {
      const A = muendungVon(R), viele = t.branch === 'b', lk = lookVon(t);
      for (let i = 0; i < t.beams.length; i++) {
        const e = t.beams[i]; if (!e) continue; const h = t.beamHeat && t.beamHeat[i] != null ? t.beamHeat[i] : t.heat || 0, bx = wx(e.x), bz = wz(e.y), by = e.h + e.r * 0.8, f = lk ? lk.f : F(viele ? SPEKTRUM[i % 5] : '#FF6BD0'), fl = 1 + 0.1 * Math.sin(zeit * 41 + i * 2), b = (viele ? 0.06 : 0.08) + 0.09 * h;
        strahlen.setz(A.x, A.y, A.z, bx, by, bz, b * 0.8, b, f[0], f[1], f[2], (0.8 + 0.6 * h) * fl, 14, lk ? 0.55 + 0.3 * h : 0.8 + 1.2 * h); if (lk) { const w = b * (1.9 + 0.35 * lk.n); strahlen.setz(A.x, A.y, A.z, bx, by, bz, w * 0.7, w, f[0], f[1], f[2], 1.1 * fl, 2, 0); }
        const s = 0.45 + 0.6 * h; bild.setz('schein', bx, by, bz, s, s, 0, f[0], f[1], f[2], 0.9 * fl, 1, 0); bild.setz('glanz', bx, by, bz, s * 0.8, s * 0.8, zeit * 3, 1, 1, 1, 0.3 + 0.6 * h, 1, 0); bild.setz('schein', bx, 0.03, bz, s * 2, s * 2, 0, f[0], f[1], f[2], 0.3 + 0.2 * h, 1, 1);
        if (Math.random() < 0.15 + 0.35 * h) funken(bx, by, bz, 1, 2.6, f, 0.08);
        if (lk) { const n = 3 + lk.n; for (let j = 0; j < n; j++) { const u = (zeit * 1.9 + j / n) % 1, w = zeit * 9 + j * 2.4, d = 0.05 + 0.03 * lk.n; bild.setz(lk.n > 2 ? 'glanz' : 'funke', lerp(A.x, bx, u) + Math.cos(w) * d, lerp(A.y, by, u) + Math.sin(w) * d, lerp(A.z, bz, u), lk.n > 2 ? 0.26 : 0.13, lk.n > 2 ? 0.26 : 0.13, w, lk.kf[0], lk.kf[1], lk.kf[2], Math.sin(u * Math.PI), 1, 0); } }
        if (!e.fly && dt > 0 && Math.random() < dt * (3 + 5 * h)) spur(bx, bz, 0.14 + 0.08 * h, f, 4);
      }
      bild.setz('schein', A.x, A.y, A.z, 0.5, 0.5, 0, 1, 0.6, 0.9, 0.7, 1, 0);
    }

    /* ---------- Gegner ---------- */
    const gegner = new Map(), horden = {}; let volk = null;
    const zaehE = e => e.boss || e.gross || e.def.w >= 2; // nur Zähe zeigen Balken und Zahlen
    function hordeVon(type) { let h = horden[type]; if (!h) { h = horden[type] = Modelle.horde(type, volk, 220); spiel.add(h.root); } return h; }
    function hordenWeg() { for (const k in horden) { horden[k].dispose(); delete horden[k]; } }
    // Hinter dem Feldrand fällt das Gelände ab: So tief liegt die Bahn dort
    const am = (x, z) => ort ? ort.S.rund(Math.hypot(Math.max(0, Math.abs(x) - TD.COLS / 2 - 0.25), Math.max(0, Math.abs(z) - TD.ROWS / 2 - 0.35))) : 0;
    function gegnerSync(dt) {
      if (!game) return; const still = game.freeze > 0; for (const k in horden) horden[k].leeren();
      for (const L of [game.enemies, game.anmarsch]) for (const e of L) {
        if (e.dead) continue; let q = gegner.get(e.id);
        if (!q) { q = { e, m: null, hoch: 0, t: frisch || e.d < 0 ? 1 : 0, dreh: e.a, nach: 1, sum: 0, sumT: 0, u: (e.id * 0.377) % 1, d0: e.d, blitz: 0 }; if (e.boss) { q.m = Modelle.enemy(e.type, volk); spiel.add(q.m.root); q.hoch = q.m.height; } else q.hoch = hordeVon(e.type).height; gegner.set(e.id, q); }
        q.nr = bildNr; q.e = e; q.t += dt;
        const X = wx(e.x), Z = wz(e.y), Y = e.h + am(X, Z), ein = e.boss ? 0.75 : 0.3, s = (q.t < ein ? 1 - Math.pow(1 - q.t / ein, 3) : 1) * (e.gross ? 1.35 : 1); let d = e.a - q.dreh; d -= Math.round(d / TAU) * TAU; q.dreh += d * Math.min(1, dt * 14);
        if (q.m) { const R = q.m.root; R.position.set(X, Y, Z); R.rotation.y = -q.dreh; R.scale.setScalar(Math.max(0.02, s) * GG); q.m.update(e, still ? 0 : dt, zeit); }
        else {
          const h = hordeVon(e.type), steht = still || e.stun > 0; q.u += h.weg ? (e.d - q.d0) / (h.weg * GG) : steht ? 0 : dt / h.zeit; q.d0 = e.d; q.blitz = Math.max(0, q.blitz - dt * 7);
          h.setz(X, Y, Z, Math.max(0.02, s) * GG, -q.dreh, q.u, q.blitz, still ? 1 : Math.min(1, e.slow / 0.45), e.burn > 0 ? 1 : 0, e.ghost ? 0.28 : 1, e.gross || e.rage ? 1.7 : 1, e.stun > 0 ? 0.12 * Math.sin(zeit * 40 + e.id) : e.push > 0 ? -0.3 : 0);
        }
        gegnerZeichen(q, e, X, Y, Z, s, still, dt);
      }
      for (const k in horden) horden[k].fertig();
      for (const [id, q] of gegner) if (q.nr !== bildNr || q.e.dead) { if (q.m) q.m.dispose(); gegner.delete(id); }
      balkenLegen(dt);
    }
    function gegnerZeichen(q, e, X, y, Z, s, still, dt) {
      const r = e.r * 1.25, H = q.hoch * s * GG; bild.setz('schatten', X, y - e.h + 0.012, Z, r * 2.8, r * 2.6, 0, 0, 0, 0.02, e.ghost ? 0.1 : e.fly ? 0.14 : 0.36, 0, 1);
      if (e.shield > 0) { const g = r * 2.9 + 0.05 * Math.sin(zeit * 4 + e.id); bild.setz('welle', X, y + H * 0.5, Z, g, g, 0, 0.5, 0.85, 1, 0.5, 1, 0); if (e.boss || e.gross) bild.setz('hex', X, y + H * 0.5, Z, g * 0.9, g * 0.9, zeit * 0.6, 0.5, 0.85, 1, 0.3, 1, 0); }
      if (e.stun > 0 && e.id % 2 === bildNr % 2) { const a = zuf(0, TAU), b = a + zuf(1, 3); strahlen.setz(X + Math.cos(a) * r, y + zuf(0.1, H), Z + Math.sin(a) * r, X + Math.cos(b) * r, y + zuf(0.1, H), Z + Math.sin(b) * r, 0.03, 0.03, 0.7, 0.85, 1, 0.9, 20, 1.4); }
      if (e.burn > 0 && !still) for (let i = 0, n = e.boss || e.gross ? 3 : 1; i < n; i++) { const u = (zeit * 2.3 + i / 3 + e.id * 0.21) % 1, a = i * 2.1 + e.id; bild.setz('flamme', X + Math.cos(a) * r * 0.4, y + H * 0.7 + u * 0.35, Z + Math.sin(a) * r * 0.4, 0.3 * (1 - u * 0.6), 0.42 * (1 - u * 0.5), Math.sin(zeit * 9 + i) * 0.2, 1, 0.65 - 0.35 * u, 0.15, (1 - u) * 0.9, 1, 0); }
      if (e.boss) { const h = e.hp / e.maxHp, k = clamp((0.5 - h) * 2.2, 0, 1); q.riss = lerp(q.riss || 0, h < 0.5 ? 0.35 + 0.65 * k : 0, Math.min(1, dt * 4)); q.m.mat.uniforms.uRiss.value = q.riss;
        if (h < 0.5) { if (!q.schad) { q.schad = true; if (!frisch && q.t > 0.5) { explosion(X, y + H * 0.6, Z, 0.9, '#FFB04A', 0.7); wackeln(0.35); druck(X, 0.4, Z, 0.35, 0.025, 0.5); for (let i = 0; i < 12; i++) brocken(X + zuf(-0.4, 0.4) * r, y + H * zuf(0.4, 1), Z + zuf(-0.4, 0.4) * r, r * zuf(0.3, 0.6), FF, zuf(0.8, 1.6), zuf(0.8, 2.6), zuf(1.5, 4)); } } if (!still && dt > 0) wrackBrennt(X, y, Z, r, H, k); } }
      if (e.mark > 0) { const g = r * 3 + 0.08 * Math.sin(uhr * 9), y1 = y + H * 0.55; bild.setz('reif', X, y1, Z, g, g, 0, 1, 0.38, 0.52, 0.95, 1, 0); for (let i = 0; i < 4; i++) { const a = uhr * 1.6 + i * TAU / 4; bild.setz('winkel', X + (K.r.x * Math.cos(a) + K.u.x * Math.sin(a)) * g * 0.62, y1 + K.u.y * Math.sin(a) * g * 0.62, Z + (K.r.z * Math.cos(a) + K.u.z * Math.sin(a)) * g * 0.62, 0.2, 0.2, a + Math.PI, 1, 0.55, 0.65, 1, 1, 0); } }
      if (e.auf > 0 && (e.id + bildNr) % 2) { const a = zuf(0, TAU), b = a + zuf(1.5, 3); strahlen.setz(X + Math.cos(a) * r * 1.3, y + zuf(0.1, H), Z + Math.sin(a) * r * 1.3, X + Math.cos(b) * r * 1.3, y + zuf(0.1, H), Z + Math.sin(b) * r * 1.3, 0.03, 0.03, 1, 0.88, 0.4, 0.9, 20, 1.4); }
      if (e.gross) bild.setz('hex', X, 0.04, Z, r * 3, r * 3, zeit * 0.8, 1, 0.75, 0.2, 0.8, 1, 1);
      if (q.sum > 0 && (q.sumT -= dt) <= 0) { zahl(X, y + H, Z, q.sum, 0, q.gut && ZV); q.sum = 0; }
      q.anteil = clamp(e.hp / e.maxHp, 0, 1); q.nach = q.nach > q.anteil ? Math.max(q.anteil, q.nach - dt * 0.7) : q.anteil; q.bx = X; q.by = y + H + 0.06; q.bz = Z;
    }
        /* Lebensbalken nur für Verletzte. Im Pulk würden sie zu einem Teppich verschmelzen: Wo sich zwei überdecken, bleibt der vordere
       (die Liste ist nach Erscheinen geordnet), der hintere blendet weich aus. Bosse haben Vorrang. */
    const balkenDa = []; let balkenN = 0;
    function balkenLegen(dt) {
      balkenN = 0; for (const q of gegner.values()) if (q.e.boss) balkenSetzen(q, dt);
      for (const q of gegner.values()) if (!q.e.boss) balkenSetzen(q, dt);
    }
    function balkenSetzen(q, dt) {
      const e = q.e, leben = e.boss || e.gross || (q.anteil < 0.999 && zaehE(e)), schild = e.shield > 0 && e.shield < e.maxShield && zaehE(e); if (!leben && !schild) { q.sicht = 0; return; }
      const b = e.boss ? 1.25 : e.gross ? 0.8 : clamp(e.r * 1.9, 0.4, 0.66), h = e.boss ? 0.12 : 0.068, hoch = h * (leben && schild ? 2.2 : 1), u = q.bx * K.r.x + q.bz * K.r.z, w = q.by * K.u.y + q.bz * K.u.z + q.bx * K.u.x + hoch / 2;
      let frei = leben || schild;
      for (let i = 0; i < balkenN && frei; i++) { const o = balkenDa[i]; if (Math.abs(o.u - u) < (o.b + b) * 0.42 && Math.abs(o.w - w) < (o.h + hoch) * 0.62) frei = false; }
      if (frei) { const o = balkenDa[balkenN] || (balkenDa[balkenN] = {}); balkenN++; o.u = u; o.w = w; o.b = b; o.h = hoch; }
      q.sicht = q.sicht == null ? (frei ? 1 : 0) : clamp(q.sicht + (frei ? dt : -dt) * 7, 0, 1); if (q.sicht < 0.02) return;
      const deck = q.sicht * (e.ghost ? 0.5 : 1);
      if (leben) balken.setz(q.bx, q.by, q.bz, b, h, 0.1, q.anteil, q.nach, 1, deck, false);
      if (schild) balken.setz(q.bx, q.by, q.bz, b, h * 0.95, leben ? 0.1 + h * 1.15 : 0.1, e.shield / e.maxShield, 0, Math.min(8, e.maxShield), deck, true);
    }

    /* ---------- Geschosse, Beute, Held, Kern ---------- */
    /* Schuss-Look nach dem besten Modul des Turms: 0 wie gebaut · 1 selten, blau mit Schweif · 2 episch, lila mit Funken und Nachbild · 3 legendär, gold mit Druckwelle.
       Die Form des Schusses bleibt je Turm gleich, es wechseln Farbe und Beiwerk. */
    const LOOK = [null, { n: 1, h: '#3FA9FF', k: '#CFEAFF' }, { n: 2, h: '#B25CFF', k: '#F0D8FF' }, { n: 3, h: '#FFB02E', k: '#FFF2C4' }, { n: 4, h: '#FF3B4E', k: '#FFD9C9' }]; for (const l of LOOK) if (l) { l.f = F(l.h); l.kf = F(l.k); }
    v.look = {}; const lookVon = t => (t && !t.owner && LOOK[v.look[t.kind] || 0]) || null;
    // Brandspuren: fester Ringpuffer, die älteste Spur wird überschrieben
    const SP = 56, spuren = Array.from({ length: SP }, () => ({ t: 99, d: 1, x: 0, z: 0, r: 0, w: 0, f: FA })); let spn = 0;
    function spur(x, z, r, f, d) { if (Math.abs(x) > BB / 2 || Math.abs(z) > BT / 2 || stufe > 4) return; const q = spuren[spn = (spn + 1) % SP]; q.t = 0; q.d = d || 7; q.x = x; q.z = z; q.r = r; q.f = f; q.w = Math.random() * TAU; }
    function spurenLegen(dt) {
      if (finale && finale.t >= finale.c) return; for (const q of spuren) { if (q.t >= q.d) continue; q.t += dt; const a = Math.min(1, (q.d - q.t) / (q.d * 0.5)), g = q.r * 2.1; bild.setz('rauch', q.x, 0.018, q.z, g, g, q.w, 0.02, 0.015, 0.03, 0.62 * a, 0, 1); bild.setz('platzer', q.x, 0.019, q.z, g * 1.15, g * 1.15, q.w, 0.05, 0.04, 0.05, 0.28 * a, 0, 1);
        const h = 1 - q.t / 1.6; if (h > 0) bild.setz('rauch', q.x, 0.022, q.z, g * 0.62, g * 0.62, q.w + 1, q.f[0], q.f[1], q.f[2], h * h * 0.9, 1, 1); }
    }
    const schussArt = {};
    function schussMesh(k) { if (schussArt[k]) return schussArt[k]; const s = Modelle.shot(k), m = new T.InstancedMesh(s.geometry, s.material, 60); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false; m.layers.enable(1); spiel.add(m); return schussArt[k] = m; }
    const BOLZEN = F('#DFFBFF'), PLASMA = F('#FFA544');
    function schuesse(dt) {
      for (const k in schussArt) { schussArt[k].count = 0; if (finale && finale.t >= finale.b) schussArt[k].visible = false; } if (finale && finale.t >= finale.b) return;
      if (game) for (const s of game.shots) {
        const X = wx(s.x), Y = Math.max(0.05, s.h), Z = wz(s.y), tv = Math.hypot(s.vx, s.vy, s.vh) || 1, nx = s.vx / tv, ny = s.vh / tv, nz = s.vy / tv;
        if (s.kind === 'puls' || s.kind === 'bolzen') {
          const held = s.kind === 'bolzen', lk = held ? null : lookVon(s.tower), f = held ? BOLZEN : lk ? lk.f : s.tower && s.tower.owner ? FB : FA, l = (held ? 0.34 : 0.4 + s.r * 1.5) * (lk ? 1.35 + 0.2 * lk.n : 1), b = held ? 0.045 : s.r * 0.85;
          strahlen.setz(X - nx * l, Y - ny * l, Z - nz * l, X, Y, Z, b * 0.3, b, f[0], f[1], f[2], 1.5, 9, 1.7); bild.setz('schein', X, Y, Z, b * 5, b * 5, 0, f[0], f[1], f[2], 0.7, 1, 0);
          if (lk) schweif(lk, X, Y, Z, nx, ny, nz, b, dt);
        } else if (s.kind === 'plasma' || s.kind === 'splitter') {
          const eis = s.tower && s.tower.kind === 'gletscher', g = (s.kind === 'plasma' ? s.r * 2.6 : 0.2) * (eis ? 1.7 : 1), lk = eis ? null : lookVon(s.tower), f = eis ? EISF : lk ? lk.f : GLUT, w = zeit * 9 + s.x; bild.setz('schein', X, Y, Z, g * 2.6, g * 2.6, 0, f[0], f[1], f[2], 0.95, 1, 0); bild.setz('funke', X, Y, Z, g, g, 0, 1, 0.93, 0.8, 1, 1, 0); bild.setz('schein', X, 0.02, Z, g * 3, g * 3, 0, f[0], f[1], f[2], 0.35, 1, 1);
          if (s.kind === 'plasma') bild.setz('platzer', X, Y, Z, g * 1.9, g * 1.9, w, f[0], f[1], f[2], 0.8, 1, 0); // brodelnde Hülle
          if (dt > 0) neu('funke', X, Y, Z, lk ? 0.42 : 0.28, g * 0.8, 0.03, f, 0.7, 1); if (lk) schweif(lk, X, Y, Z, nx, ny, nz, g * 0.4, dt);
        } else if (s.kind === 'loch') { const g = 0.34 + 0.04 * Math.sin(uhr * 21); bild.setz('schein', X, Y, Z, g * 3.4, g * 3.4, 0, GRAVI[0], GRAVI[1], GRAVI[2], 0.9, 1, 0); bild.setz('schatten', X, Y, Z, g * 1.5, g * 1.5, 0, 0, 0, 0.02, 1, 0, 0); bild.setz('welle', X, Y, Z, g * 1.15, g * 1.15, 0, 0.95, 0.8, 1, 1, 1, 0); bild.setz('wirbel', X, Y, Z, g * 2.6, g * 2.6, uhr * 12, GRAVI[0], GRAVI[1], GRAVI[2], 0.9, 1, 1); strahlen.setz(X - nx * 0.8, Y - ny * 0.8, Z - nz * 0.8, X, Y, Z, 0.01, 0.14, GRAVI[0], GRAVI[1], GRAVI[2], 1.1, 6, 0.6); if (dt > 0) neu('funke', X, Y, Z, 0.4, 0.2, 0.02, '#D9B0FF', 0.9, 1);
        } else if (s.kind === 'klinge') { klingeSetzen(X, 0.27, Z, s.r * 1.12, s.id, s.stats && s.stats.steht && s.speed === 0 ? 1.5 : 1, s.tower && s.tower.k.glutklinge); if (s.speed > 0.5) strahlen.setz(X - nx * 0.75, 0.27, Z - nz * 0.75, X, 0.27, Z, 0.02, s.r * 0.95, KLINGF[0], KLINGF[1], KLINGF[2], 0.65, 5, 0.5); else if (dt > 0 && Math.random() < 0.5) funken(X, 0.27, Z, 1, 3, '#FFD9A0', 0.09);
        } else if (s.kind === 'saege') { const w = zeit * 22; bild.setz('platzer', X, 0.24, Z, 0.62, 0.62, w, 1, 0.9, 0.5, 1, 0.8, 1); bild.setz('reif', X, 0.25, Z, 0.4, 0.4, 0, 1, 1, 0.9, 1, 1, 1); strahlen.setz(X - nx * 0.7, 0.24, Z - nz * 0.7, X, 0.24, Z, 0.02, 0.16, 1, 0.8, 0.35, 0.9, 6, 0.8);
        } else {
          const m = schussMesh(s.kind); if (m.count >= 60) continue; const g = s.kind === 'brecher'; tmpQ.setFromUnitVectors(VORN, tmpV2.set(nx, ny, nz)); tmpM.compose(tmpV.set(X, Y, Z), tmpQ, tmpS.set(1, 1, 1)).toArray(m.instanceMatrix.array, m.count++ * 16);
          const x = X - nx * 0.2, y = Y - ny * 0.2, z = Z - nz * 0.2, a = g ? 0.9 : 0.55, lk = lookVon(s.tower), F1 = lk ? lk.f : ROHR; bild.setz('schein', x, y, z, a, a, 0, F1[0], F1[1], F1[2], 1, 1, 0); strahlen.setz(x - nx * a, y - ny * a, z - nz * a, x, y, z, 0.01, g ? 0.12 : 0.07, F1[0], F1[1], F1[2], 1.4, 8, 1.6); if (lk) schweif(lk, x, y, z, nx, ny, nz, 0.06, dt);
          if (dt > 0) { const q = qualm(x, y, z, zuf(0.3, 0.6), 0.12, g ? 0.5 : 0.34, lk ? lk.h : '#FF9A5C', 0.35); q.vy = 0.1; const f = neu('funke', x, y, z, 0.3, 0.16, 0.02, lk ? lk.k : '#FFE0A0', 1, 1); f.vx = -nx * 1.5 + zuf(-0.5, 0.5); f.vy = zuf(-0.4, 0.4); f.vz = -nz * 1.5 + zuf(-0.5, 0.5); }
        }
      }
      if (game) for (const t of game.towers) if (t.stats.werk === 'mahl' && !t.stun && t.rest) { // Mahlstrom: sechs Riesenklingen auf dem atmenden Kreis
        const R = TD.mahlRadius(t.rest, t.stats.range), X = wx(t.x), Z = wz(t.y), w = t.rest * 3.4; bild.setz('wirbel', X, 0.05, Z, R * 2.3, R * 2.3, -w, KLINGF[0], KLINGF[1], KLINGF[2], 0.55, 1, 1); bild.setz('welle', X, 0.06, Z, R * 2, R * 2, 0, 1, 0.7, 0.82, 0.5, 1, 1);
        for (let i = 0; i < 6; i++) { const a = w + i * TAU / 6, x = X + Math.cos(a) * R, z = Z + Math.sin(a) * R, y = 0.32 + 0.1 * Math.sin(w + i * 2); klingeSetzen(x, y, z, 0.4, i, 1.3); const b = a - 0.42, m = a - 0.2; strahlen.setz(X + Math.cos(b) * R, y, Z + Math.sin(b) * R, X + Math.cos(m) * R, y, Z + Math.sin(m) * R, 0.01, 0.16, KLINGF[0], KLINGF[1], KLINGF[2], 0.9, 5, 0.5); strahlen.setz(X + Math.cos(m) * R, y, Z + Math.sin(m) * R, x, y, z, 0.16, 0.3, KLINGF[0], KLINGF[1], KLINGF[2], 0.9, 5, 0.5); if (dt > 0 && Math.random() < 0.12) funken(x, y, z, 1, 3, '#FFD9A0', 0.09); }
      }
      schallBild(dt);
      for (const k in schussArt) { const m = schussArt[k]; m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; }
    }
    const KLINGF = F('#FF9CBC'), SCHALLF = F('#DCFF62'), klingeE = new T.Euler(), schallDa = [];
    function klingeSetzen(x, y, z, r, id, hell, glut) {
      const m = schussMesh('klinge'), f = glut ? GLUT : KLINGF; bild.setz('schein', x, y, z, r * 3 * hell, r * 3 * hell, 0, f[0], f[1], f[2], glut ? 0.9 : 0.5, 1, 0); bild.setz('schatten', x, 0.014, z, r * 2, r * 2, 0, 0, 0, 0.02, 0.35, 0, 1); if (m.count >= 60) return;
      tmpM.compose(tmpV.set(x, y, z), tmpQ.setFromEuler(klingeE.set(0.1 * Math.sin(uhr * 7 + id), -uhr * 26 - id, 0)), tmpS.set(r, r, r)).toArray(m.instanceMatrix.array, m.count++ * 16);
    }
    /* Schallwellen: drei Bögen laufen im Kegel nach vorn und verblassen; k = Stärke (das Echo ist schwächer) */
    function schallBild(dt) {
      for (let i = schallDa.length - 1; i >= 0; i--) {
        const q = schallDa[i]; if ((q.t += dt) > 0.7) { schallDa.splice(i, 1); continue; }
        for (let j = 0; j < (q.kegel > 3 ? 1 : 3); j++) { const u = q.t / 0.42 - j * 0.19; if (u <= 0 || u >= 1) continue; const R = 0.3 + (q.r - 0.3) * u, n = q.kegel > 3 ? 24 : 9, a = (1 - u * u * u) * q.k * (1 - 0.22 * j), y = lerp(q.y, 0.32, Math.min(1, u * 1.6)), b = 0.07 + 0.09 * u; if (!j) bild.setz('schein', q.x + Math.cos(q.a) * R * 0.8, 0.04, q.z + Math.sin(q.a) * R * 0.8, q.r * 1.3, q.r * 1.3, 0, SCHALLF[0], SCHALLF[1], SCHALLF[2], 0.75 * a, 1, 1); let x0 = 0, z0 = 0;
          for (let s = 0; s <= n; s++) { const w = q.a + (s / n * 2 - 1) * q.kegel, x = q.x + Math.cos(w) * R, z = q.z + Math.sin(w) * R; if (s) strahlen.setz(x0, y, z0, x, y, z, b, b, SCHALLF[0], SCHALLF[1], SCHALLF[2], 2.6 * a, 3, 0.6); x0 = x; z0 = z; } }
      }
    }
    const EISF = [0.55, 0.88, 1], GLUT = [1, 0.5, 0.12], ROHR = [1, 0.6, 0.25];
    function schweif(lk, x, y, z, nx, ny, nz, b, dt) { // Beiwerk der Seltenheit hinter dem Geschoss
      const f = lk.f, l = 0.5 + 0.22 * lk.n; strahlen.setz(x - nx * l, y - ny * l, z - nz * l, x, y, z, 0.01, b * 2 + 0.03 + 0.02 * lk.n, f[0], f[1], f[2], 1.35, 4, 0.15); { const g = 0.4 + b * 3 + 0.14 * lk.n; bild.setz('schein', x, y, z, g, g, 0, f[0], f[1], f[2], 0.9, 1, 0); } if (!(dt > 0)) return;
      if (lk.n > 1 && Math.random() < 0.75) { const p = neu(lk.n > 2 ? 'glanz' : 'funke', x + zuf(-0.05, 0.05), y + zuf(-0.05, 0.05), z + zuf(-0.05, 0.05), zuf(0.3, 0.6), lk.n > 2 ? 0.24 : 0.13, 0.02, Math.random() < 0.4 ? lk.kf : f, 1, 1); p.vx = zuf(-0.5, 0.5); p.vy = zuf(-0.2, 0.5); p.vz = zuf(-0.5, 0.5); p.vd = 4; }
      if (lk.n === 2) neu('schein', x, y, z, 0.24, 0.1 + b * 4, 0.05 + b * 2, f, 0.5, 1); // Nachbild
      if (lk.n > 3) { const w = zeit * 14; for (const s of [0, Math.PI]) bild.setz('glanz', x + Math.cos(w + s) * 0.16, y + Math.sin(w + s) * 0.16, z, 0.2, 0.2, w, lk.kf[0], lk.kf[1], lk.kf[2], 0.9, 1, 0); if (Math.random() < 0.5) { const p = neu('flamme', x, y, z, 0.34, 0.2, 0.05, f, 0.8, 1); p.vy = 0.4; } } // Mythisch: zwei kreisende Sterne und Glut
      if (lk.n > 2) bild.setz('reif', x, y, z, 0.18 + b * 2.6, 0.18 + b * 2.6, 0, f[0], f[1], f[2], 0.7, 1, 0);
    }
    // Einschlag im Look: episch sprüht, legendär schickt eine kleine Druckwelle über den Boden
    function lookTreffer(lk, x, y, z, gross) { blitzen(x, y, z, 0.16, 0.5 + 0.12 * lk.n, lk.f, 0.9); funken(x, y, z, 2 + 2 * lk.n, 2.6 + 0.5 * lk.n, lk.f, 0.1); if (lk.n > 1) neu('platzer', x, y, z, 0.16, 0.25, 0.75, lk.kf, 0.9, 1).dreh = Math.random() * TAU; if (lk.n > 2) ringWelle(x, 0.05, z, 0.1, gross ? 1.1 : 0.62, 0.34, lk.f, 1); }
    const jets = [], lanzen = [];
    function beute(dt) {
      for (let i = lanzen.length - 1; i >= 0; i--) { // Sonnenlanze: ein Balken aus Licht quer über das Feld
        const q = lanzen[i]; q.t += dt; const u = q.t / 0.5; if (u >= 1) { lanzen.splice(i, 1); continue; } const b = 0.55 * (u < 0.15 ? u / 0.15 : Math.pow(1 - (u - 0.15) / 0.85, 1.5)), x1 = q.x + q.ax * 13, z1 = q.z + q.az * 13, y = q.y * 0.55;
        strahlen.setz(q.x, q.y, q.z, x1, y, z1, b * 1.6, b * 1.6, 1, 0.72, 0.25, 0.9, 3, 0.3); strahlen.setz(q.x, q.y, q.z, x1, y, z1, b * 0.6, b * 0.6, 1, 0.95, 0.75, 1.5, 9, 1.4); for (let k = 1; k < 9; k++) bild.setz('schein', q.x + q.ax * k * 1.3, 0.04, q.z + q.az * k * 1.3, b * 5, b * 5, 0, 1, 0.7, 0.3, 0.4 * (1 - u), 1, 1);
      }
      for (const q of game.kugeln) { const X = wx(q.x), Z = wz(q.y), g = 0.7 + 0.08 * Math.sin(uhr * 19 + q.id); bild.setz('schein', X, 0.4, Z, g * 2.2, g * 2.2, 0, 0.55, 0.75, 1, 0.8, 1, 0); bild.setz('platzer', X, 0.4, Z, g, g, uhr * 9, 0.75, 0.9, 1, 1, 1, 0); bild.setz('schein', X, 0.03, Z, 1.5, 1.5, 0, 0.5, 0.7, 1, 0.5, 1, 1); }
      // Brennender Boden
      if (!finale || finale.t < finale.b) for (const q of game.feuer) {
        const X = wx(q.x), Z = wz(q.y), a = Math.min(1, q.t * 1.6); bild.setz('schein', X, 0.03, Z, q.r * 2.7, q.r * 2.7, 0, 1, 0.36, 0.08, 0.6 * a, 1, 1);
        for (let i = 0; i < 6; i++) { const u = (uhr * (1.3 + 0.1 * i) + i * 0.37 + q.id * 0.13) % 1, w = i * 2.4 + q.id, d = q.r * (0.25 + 0.12 * i); bild.setz('flamme', X + Math.cos(w) * d, 0.12 + u * 0.42, Z + Math.sin(w) * d, 0.34 * (1 - u * 0.5) * a, 0.52 * (1 - u * 0.4) * a, Math.sin(uhr * 8 + i) * 0.2, 1, 0.68 - 0.4 * u, 0.14, (1 - u) * 0.95 * a, 1, 0); }
      }
      // Überflug: der Jäger kommt tief herein, wirft und zieht wieder hoch
      for (const j of jets) j.root.visible = false;
      game.fluege.forEach((q, i) => {
        const j = jets[i] || (jets[i] = Modelle.hero('falke')); if (!j.root.parent) spiel.add(j.root);
        const x = wx(q.x + q.ux * (q.d + 0.7)), z = wz(q.y + q.uy * (q.d + 0.7)), fern = Math.max(0, -q.d, q.d - q.len), y = 1.15 + 0.045 * fern * fern, a = Math.atan2(q.uy, q.ux), c = q.ux, s = q.uy;
        if (q.d < -0.4 && schiff) { // Start aus dem Hangar des Kreuzers, dann Einschwenken auf die Linie
          const h = schiff.punkt('hangar'), u = clamp((q.d + 5) / 4.6, 0, 1), k = u * u * (3 - 2 * u), px = lerp(h.x, x, k), py = lerp(h.y, y, k) + 1.6 * Math.sin(k * Math.PI), pz = lerp(h.z, z, k), wa = j.vx == null || u < 0.03 ? a : Math.atan2(pz - j.vz, px - j.vx);
          j.root.visible = true; j.root.position.set(px, py, pz); j.root.rotation.set(0, -wa, 0); j.root.scale.setScalar(0.5 + k); j.update({ a: wa, vx: 9, vy: 0, stun: 0 }, dt, zeit); if (dt > 0) { j.vx = px; j.vz = pz; neu('funke', px, py, pz, 0.6, 0.3, 0.03, '#8FDCFF', 0.9, 1); } bild.setz('schein', px, py, pz, 1.1, 1.1, 0, 0.5, 0.85, 1, 1, 1, 0); return;
        }
        j.root.visible = true; j.root.position.set(x, y, z); j.root.rotation.set(0, -a, 0); j.root.scale.setScalar(1.5); j.update({ a, vx: c * 9, vy: s * 9, stun: 0 }, dt, zeit); bild.setz('schatten', x, 0.014, z, 1.3, 1.3, 0, 0, 0, 0.02, 0.4 / (1 + fern * 0.4), 0, 1);
        for (const k of [-0.17, 0.17]) { const X = x - c * 0.5 - s * k, Z = z - s * 0.5 + c * k; bild.setz('schein', X, y, Z, 0.75, 0.75, 0, 0.5, 0.85, 1, 1, 1, 0); strahlen.setz(X - c * 1.1, y, Z - s * 1.1, X, y, Z, 0.02, 0.1, 0.55, 0.88, 1, 1.4, 12, 1.6); if (dt > 0) neu('funke', X, y, Z, 0.5, 0.2, 0.02, '#8FDCFF', 0.8, 1); }
      });
      for (const q of game.strikes) { // Zielkreis zieht sich zusammen, dann der Strahl
        const X = wx(q.x), Z = wz(q.y); if (q.art === 'ionen') { ionenLaden(q, X, Z); continue; } const u = clamp(q.t / 0.7, 0, 1), g = q.r * 2 * (1 + u * 0.7); bild.setz('welle', X, 0.05, Z, g, g, 0, 1, 1, 1, 1 - u * 0.6, 1, 1); bild.setz('feld', X, 0.05, Z, q.r * 2, q.r * 2, uhr * 4, FA[0], FA[1], FA[2], 0.8, 1, 1); if (schiff) { const p = schiff.punkt('bug'), k = 1 - clamp(q.t / 0.7, 0, 1); strahlen.setz(p.x, p.y, p.z, X, 0, Z, 0.015 + 0.03 * k, 0.03 + 0.05 * k, FA[0], FA[1], FA[2], 0.7 + 0.6 * k, 10, 1); bild.setz('schein', p.x, p.y, p.z, 0.6 + 2.6 * k, 0.6 + 2.6 * k, 0, FA[0], FA[1], FA[2], 0.5 + 0.5 * k, 1, 0); schiff.lade.bug = Math.max(schiff.lade.bug, k); }
      }
      for (const q of game.holes) {
        if (q.klein) { kleinesLoch(q, dt); continue; }
        const X = wx(q.x), Z = wz(q.y), a = Math.min(1, q.t * 3, ((game.kraefte.loch || TD.ABILITIES.loch).time - q.t) * 4 + 0.1), g = q.r * 2 * a;
        for (let i = 0; i < 3; i++) bild.setz('wirbel', X, 0.08 + i * 0.1, Z, g * (1 - i * 0.24), g * (1 - i * 0.24), uhr * (4 + i * 3), 0.6, 0.35, 1, 0.8, 1, 1);
        for (let i = 0; i < 2; i++) bild.setz('schatten', X, 0.5, Z, 1.7 * a, 1.7 * a, 0, 0, 0, 0, 1, 0, 0); for (let i = 0; i < 2; i++) { const g = (1.36 + 0.3 * i) * a; bild.setz('welle', X, 0.5, Z, g, g, 0, 0.85, 0.7, 1, 1 - 0.5 * i, 1, 0); } bild.setz('schein', X, 0.5, Z, 3.4 * a, 1.1 * a, 0, 0.7, 0.45, 1, 0.55, 1, 0);
        for (const o of [1, -1]) strahlen.setz(X, 0.42, Z, X + 0.25 * Math.sin(uhr * 3), 0.42 + o * 2.6 * a, Z, 0.1 * a, 0.02, 0.6, 0.4, 1, 0.55, 6, 0.5); // Lichtfontäne
        for (let i = 0; i < 9; i++) { const u = (uhr * 0.9 + i / 9) % 1, w = i * 2.4 + uhr * 2 + u * 5, d = q.r * (1 - u) * a; bild.setz('splitter', X + Math.cos(w) * d, 0.1 + 0.35 * u, Z + Math.sin(w) * d, 0.16 * (1 - u * 0.6), 0.16 * (1 - u * 0.6), w * 3, 0.7, 0.62, 0.85, Math.min(1, u * 5), 0, 0); }
        if (Math.random() < 0.6) { const w = Math.random() * TAU, p = neu('strich', X + Math.cos(w) * q.r, 0.25, Z + Math.sin(w) * q.r, 0.4, 0.1, 0.05, '#C9A8FF', 1, 1); p.vx = -Math.cos(w) * q.r * 2.3; p.vz = -Math.sin(w) * q.r * 2.3; p.zug = 0.2; }
      }
    }
    // Kleines Schwarzes Loch des Gravitationswerfers: flache Akkretionsscheibe, dunkler Kern, einwärts stürzende Funken
    function kleinesLoch(q, dt) {
      const X = wx(q.x), Z = wz(q.y), D = q.von && q.von.stats ? q.von.stats.dauer : 1.6, a = Math.max(0, Math.min(1, (D - q.t) * 6 + 0.15, q.t * 5)), g = q.r * 2 * a, f = GRAVI, y = 0.42;
      for (let i = 0; i < 2; i++) bild.setz('wirbel', X, 0.06 + i * 0.12, Z, g * (1 - i * 0.35), g * (1 - i * 0.35), uhr * (5 + i * 4) + q.id, f[0], f[1], f[2], 0.7, 1, 1); bild.setz('welle', X, 0.05, Z, g, g, 0, f[0], f[1], f[2], 0.55, 1, 1);
      bild.setz('schatten', X, y, Z, 1.0 * a, 1.0 * a, 0, 0, 0, 0, 1, 0, 0); bild.setz('schatten', X, y, Z, 0.9 * a, 0.9 * a, 0, 0, 0, 0, 1, 0, 0); bild.setz('welle', X, y, Z, 0.8 * a, 0.8 * a, 0, 0.96, 0.82, 1, 1, 1, 0); bild.setz('schein', X, y, Z, 2.1 * a, 0.6 * a, 0, f[0], f[1], f[2], 0.7, 1, 0);
      for (let i = 0; i < 6; i++) { const u = (uhr * 1.2 + i / 6) % 1, w = i * 2.4 + uhr * 2 + u * 6, d = q.r * (1 - u) * a; bild.setz('funke', X + Math.cos(w) * d, 0.08 + 0.3 * u, Z + Math.sin(w) * d, 0.17 * (1 - u * 0.5), 0.17 * (1 - u * 0.5), 0, 0.9, 0.75, 1, Math.min(1, u * 5), 1, 0); }
    }
    /* Drohnen des Hangars und Minen: je ein Netz mit vielen Kopien */
    let schwarmNetz = null, minenNetz = null; const bordSchuss = []; const kippe = new T.Euler();
    function kopien(geo_, n) { const m = new T.InstancedMesh(geo_, Modelle.materials.land, n); m.frustumCulled = false; m.layers.enable(1); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.visible = false; spiel.add(m); return m; }
    function geraetBauen() { if (!schwarmNetz) { schwarmNetz = kopien(Modelle.drohne(), 96); minenNetz = kopien(Modelle.mine(), 160); } }
    function geraet(dt) {
      if (!schwarmNetz) { if (!game.minen.length && !game.towers.some(t => t.schwarm.length)) return; geraetBauen(); } const zu = finale && finale.t >= finale.b; let n = 0;
      if (!zu) for (const t of game.towers) { if (t.kind !== 'hangar' || zug && zug.quelle === t) continue; const b = t.branch === 'b', f = b ? [1, 0.8, 0.4] : DROHNE, g = b ? 1.15 : t.branch === 'a' ? 0.8 : 0.95;
        for (let i = 0; i < t.schwarm.length && n < 96; i++) { const q = t.schwarm[i]; q.vh = lerp(q.vh == null ? 0.5 : q.vh, 0.92 + 0.12 * (i % 3), 1 - Math.exp(-dt * 4)); q.va = q.va == null ? q.a : q.va + Math.atan2(Math.sin(q.a - q.va), Math.cos(q.a - q.va)) * (1 - Math.exp(-dt * 9)); const X = wx(q.x), Z = wz(q.y), Y = q.vh + 0.05 * Math.sin(uhr * 4 + i * 2);
          tmpM.compose(tmpV.set(X, Y, Z), tmpQ.setFromEuler(kippe.set(0.12 * Math.sin(uhr * 3 + i), -q.va - Math.PI / 2, 0)), tmpS.set(g, g, g)).toArray(schwarmNetz.instanceMatrix.array, n++ * 16); bild.setz('schein', X, Y, Z, 0.42, 0.42, 0, f[0], f[1], f[2], 0.6, 1, 0); bild.setz('schatten', X, 0.014, Z, 0.36, 0.36, 0, 0, 0, 0.02, 0.32, 0, 1); strahlen.setz(X - Math.cos(q.va) * 0.34, Y, Z - Math.sin(q.va) * 0.34, X, Y, Z, 0.01, 0.06, f[0], f[1], f[2], 0.9, 8, 1); } }
      schwarmNetz.count = n; schwarmNetz.visible = n > 0; if (n) schwarmNetz.instanceMatrix.needsUpdate = true; n = 0;
      if (!zu) for (const q of game.minen) { if (n >= 160) break; const u = clamp(1 - q.t / 0.55, 0, 1), X = wx(lerp(q.x0, q.x, u)), Z = wz(lerp(q.y0, q.y, u)), Y = 0.05 + (1 - u) * 0.35 + 0.9 * Math.sin(u * Math.PI), s = q.von && q.von.branch === 'b', f = s ? ION : [1, 0.32, 0.18], p = 0.5 + 0.5 * Math.sin(uhr * 5 + q.id * 1.7);
        tmpM.compose(tmpV.set(X, Y, Z), tmpQ.setFromEuler(kippe.set((1 - u) * 7, q.id, (1 - u) * 4)), tmpS.set(1, 1, 1)).toArray(minenNetz.instanceMatrix.array, n++ * 16); if (u >= 1) { bild.setz('schein', X, 0.15, Z, 0.26 + 0.2 * p, 0.26 + 0.2 * p, 0, f[0], f[1], f[2], 0.35 + 0.6 * p, 1, 0); bild.setz('schatten', X, 0.013, Z, 0.42, 0.42, 0, 0, 0, 0.02, 0.5, 0, 1); } else if (dt > 0) neu('funke', X, Y, Z, 0.25, 0.14, 0.02, f, 0.8, 1); }
      minenNetz.count = n; minenNetz.visible = n > 0; if (n) minenNetz.instanceMatrix.needsUpdate = true;
      for (let i = bordSchuss.length - 1; i >= 0; i--) { const s = bordSchuss[i]; s.t += dt; const u = s.t / s.d; if (u >= 1) { bordSchuss.splice(i, 1); continue; }
        if (s.schwer) { const x = lerp(s.x0, s.x, u), y = lerp(s.y0, s.y, u), z = lerp(s.z0, s.z, u); strahlen.setz(lerp(s.x0, s.x, Math.max(0, u - 0.35)), lerp(s.y0, s.y, Math.max(0, u - 0.35)), lerp(s.z0, s.z, Math.max(0, u - 0.35)), x, y, z, 0.02, 0.09, 1, 0.75, 0.35, 1.5, 6, 1.6); bild.setz('schein', x, y, z, 0.42, 0.42, 0, 1, 0.7, 0.3, 1, 1, 0); }
        else strahlen.setz(s.x0, s.y0, s.z0, s.x, s.y, s.z, 0.025, 0.05, DROHNE[0], DROHNE[1], DROHNE[2], 1.4 * (1 - u), 12, 1.6); }
    }
    /* ---------- Neue Kräfte: Ionensturm, Schildkuppel, Wachdrohnen ---------- */
    function ionenLaden(q, X, Z) {
      const k = 1 - clamp(q.t / 0.45, 0, 1), g = q.r * 2; bild.setz('welle', X, 0.05, Z, g, g, 0, ION[0], ION[1], ION[2], 1, 1, 1); bild.setz('schein', X, 0.05, Z, g * 1.2, g * 1.2, 0, ION[0], ION[1], ION[2], 0.3 + 0.5 * k, 1, 1);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + uhr * 3, h = 2.6 * (1 - k) + 0.2; bild.setz('schein', X + Math.cos(a) * q.r * 0.6, h, Z + Math.sin(a) * q.r * 0.6, 0.7, 0.7, 0, ION[0], ION[1], ION[2], k, 1, 0); }
      if (schiff) { const p = schiff.punkt('mast'); schiff.lade.mast = Math.max(schiff.lade.mast, k); strahlen.setz(p.x, p.y, p.z, X, 0.2, Z, 0.02, 0.1 + 0.25 * k, ION[0], ION[1], ION[2], 0.9, 6, 1.2); }
    }
    let kuppelNetz = null, drohnen = null; const wachSchuss = [];
    function kraefteBild(dt) {
      geraet(dt);
      const an = game.kuppel > 0; if (an && !kuppelNetz) {
        kuppelNetz = new T.Mesh(new T.SphereGeometry(1, 40, 18, 0, TAU, 0, Math.PI / 2), new T.ShaderMaterial(Object.assign({}, PREMULT, { side: T.DoubleSide, uniforms: { zeit: { value: 0 }, a: { value: 1 }, f: { value: new T.Vector3(...KUPPEL) } },
          vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * position); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `uniform float zeit, a; uniform vec3 f; varying vec3 vN, vV, vP;
            void main() { float r = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.2); vec2 q = vec2(atan(vP.z, vP.x) * 4.775, acos(clamp(vP.y, 0., 1.)) * 5.5); q.x += step(1., mod(q.y, 2.)) * .5; vec2 e = abs(fract(q) - .5); float w = smoothstep(.4, .49, max(e.x, e.y)), l = smoothstep(.12, 0., abs(fract(vP.y - zeit * .35) - .5)); float k = (r * .95 + w * .28 + l * .16 + .05) * a; gl_FragColor = vec4(f * k + vec3(.8) * r * r * a * .4, k * .35); }` })));
        kuppelNetz.renderOrder = 11; kuppelNetz.frustumCulled = false; spiel.add(kuppelNetz);
      }
      if (kuppelNetz) { kuppelNetz.visible = an; if (an) { const max = (game.kraefte.kuppel || TD.ABILITIES.kuppel).time, p = kern.root.position, auf = clamp((max - game.kuppel) * 3, 0.05, 1), u = kuppelNetz.material.uniforms, warn = game.kuppel < 2 ? 0.55 + 0.45 * Math.sin(uhr * 14) : 1; kuppelNetz.position.set(p.x, 0.02, p.z); kuppelNetz.scale.setScalar(1.25 * (1 - Math.pow(1 - auf, 3))); u.zeit.value = zeit; u.a.value = warn; bild.setz('welle', p.x, 0.06, p.z, 2.7 * auf, 2.7 * auf, 0, KUPPEL[0], KUPPEL[1], KUPPEL[2], warn, 1, 1); bild.setz('schein', p.x, 0.05, p.z, 3.4, 3.4, 0, KUPPEL[0], KUPPEL[1], KUPPEL[2], 0.4 * warn, 1, 1); } }
      if (game.wachen.length && !drohnen) { drohnen = new T.InstancedMesh(Modelle.drohne(), Modelle.materials.land, 6); drohnen.frustumCulled = false; drohnen.layers.enable(1); drohnen.instanceMatrix.setUsage(T.DynamicDrawUsage); spiel.add(drohnen); }
      if (drohnen) {
        let n = 0; for (const q of game.wachen) { const A = game.kraefte.drohnen || TD.ABILITIES.drohnen, da = clamp((A.time - q.t) * 1.4, 0, 1), weg = clamp(q.t * 1.6, 0, 1), k = da * weg, X = wx(q.x), Z = wz(q.y); bild.setz('feld', X, 0.05, Z, q.r * 2.1, q.r * 2.1, uhr * 0.6, DROHNE[0], DROHNE[1], DROHNE[2], 0.6 * k, 1, 1); bild.setz('welle', X, 0.05, Z, q.r * 2.1, q.r * 2.1, 0, DROHNE[0], DROHNE[1], DROHNE[2], 0.6 * k, 1, 1);
          for (let i = 0; i < 3 && n < 6; i++, n++) { const o = drohnePos(q, i, k); tmpM.compose(tmpV.set(o.x, o.y, o.z), tmpQ.setFromAxisAngle(achse.set(0, 1, 0), -o.a - Math.PI / 2), tmpS.set(1.25, 1.25, 1.25)).toArray(drohnen.instanceMatrix.array, n * 16); bild.setz('schein', o.x, o.y, o.z, 0.55, 0.55, 0, DROHNE[0], DROHNE[1], DROHNE[2], 0.6, 1, 0); bild.setz('schatten', o.x, 0.014, o.z, 0.45, 0.45, 0, 0, 0, 0.02, 0.35 * k, 0, 1); } }
        drohnen.count = n; drohnen.visible = n > 0; if (n) drohnen.instanceMatrix.needsUpdate = true;
      }
      for (let i = wachSchuss.length - 1; i >= 0; i--) { const s = wachSchuss[i]; s.t += dt; const a = 1 - s.t / 0.12; if (a <= 0) { wachSchuss.splice(i, 1); continue; } strahlen.setz(s.x0, s.y0, s.z0, s.x, s.y, s.z, 0.03, 0.055, DROHNE[0], DROHNE[1], DROHNE[2], 1.4 * a, 12, 1.6); }
    }
    const drohneO = { x: 0, y: 0, z: 0, a: 0 };
    function drohnePos(q, i, k) { const a = zeit * 1.9 + i * TAU / 3, d = q.r * 0.72, X = wx(q.x) + Math.cos(a) * d, Z = wz(q.y) + Math.sin(a) * d, p = schiff && k < 1 ? schiff.punkt('buchten') : null; drohneO.a = a; drohneO.x = p ? lerp(p.x, X, k) : X; drohneO.y = p ? lerp(p.y, 0.95, k) : 0.95 + 0.06 * Math.sin(uhr * 4 + i * 2); drohneO.z = p ? lerp(p.z, Z, k) : Z; return drohneO; }

    /* ---------- Himmel: Sonnensturm, Meteoriten, Finsternis ---------- */
    const TON = { meteor: [1.04, 0.95, 0.9], sonne: [1.12, 1.02, 0.8], finsternis: [0.6, 0.58, 0.82] }; let tonK = 0, himmelId = '';
    function himmelBild(dt, rdt) {
      const q = game && game.himmel; if (q) himmelId = q.id; tonK = lerp(tonK, q ? 1 : 0, Math.min(1, rdt * 2.2)); if (tonK < 0.004 || !himmelId) { tonK = 0; post.u.ton.value.set(1, 1, 1); return; }
      const t = TON[himmelId], k = tonK; post.u.ton.value.set(lerp(1, t[0], k), lerp(1, t[1], k), lerp(1, t[2], k)); const X = -3.4, Y = 1.2, Z = -14.5;
      if (himmelId === 'finsternis') { const g = 6.4; bild.setz('schein', X, Y, Z, g * 1.9, g * 1.9, 0, 0.62, 0.55, 1, 0.85 * k, 1, 0); bild.setz('platzer', X, Y, Z, g * 1.25, g * 1.25, uhr * 0.05, 1, 0.9, 1, 0.8 * k, 1, 0); for (let i = 0; i < 2; i++) bild.setz('schatten', X, Y, Z + 0.1, g * 0.98, g * 0.98, 0, 0.01, 0.01, 0.03, k, 0, 0); bild.setz('welle', X, Y, Z + 0.2, g * 0.6, g * 0.6, 0, 1, 0.92, 1, k, 1, 0); }
      else if (himmelId === 'sonne') {
        const g = 9 + 0.5 * Math.sin(uhr * 3); bild.setz('schein', X, Y, Z, g, g, 0, 1, 0.78, 0.3, k, 1, 0); bild.setz('platzer', X, Y, Z, g * 0.8, g * 0.8, uhr * 0.12, 1, 0.65, 0.2, 0.7 * k, 1, 0); bild.setz('platzer', X, Y, Z, g * 0.6, g * 0.6, -uhr * 0.17, 1, 0.9, 0.6, 0.7 * k, 1, 0);
        for (let i = 0; i < 5; i++) { const u = (uhr * 0.22 + i / 5) % 1, z = lerp(-8, 8, u); strahlen.setz(-6, 1.6 + 0.5 * Math.sin(uhr + i * 2), z - 1.6, 6, 0.7 + 0.5 * Math.sin(uhr * 1.3 + i), z + 0.6, 0.5, 0.9, 1, 0.72, 0.25, 0.2 * k * Math.sin(u * Math.PI), 1.5, 0.1); } // Lichtschleier
        if (q && dt > 0) for (let i = 0; i < 2; i++) { const p = neu('strich', zuf(-5, 3), zuf(0.3, 2.4), zuf(-7, 4), zuf(0.5, 0.8), 0.07, 0.04, i ? '#FFD166' : '#FFF2C4', 0.8, 1); p.vx = zuf(4, 6); p.vz = zuf(3, 5); p.vy = -0.4; p.zug = 0.35; p.ein = 0.3; }
      } else if (q && dt > 0 && Math.random() < 0.25) { const p = neu('strich', zuf(-2, 8), zuf(3, 6), zuf(-16, -10), 0.7, 0.16, 0.05, '#FFB06A', 0.9, 1); p.vx = -7; p.vy = -5; p.zug = 0.35; } // Sternschnuppen im Hintergrund
    }
    /* ---------- Besondere Felder: Kristall, Quelle, Erzader ---------- */
    const FELDF = {}; for (const k in TD.FELDER) FELDF[k] = F(TD.FELDER[k].farbe); let felderNetz = null;
    function felderBauen() {
      if (felderNetz) { spiel.remove(felderNetz); felderNetz.geometry.dispose(); felderNetz = null; } const L = game && game.map.felder; if (!L || !L.length) return;
      felderNetz = new T.Mesh(Modelle.felder(L.map(f => [wx(f.x), wz(f.y), f.art]), L.length * 7), Modelle.materials.land); felderNetz.frustumCulled = false; felderNetz.layers.enable(1); spiel.add(felderNetz);
    }
    function felderBild(dt) {
      const weg = !!finale && finale.t >= finale.c; if (felderNetz) felderNetz.visible = !weg; if (weg) return;
      for (const f of geo.felder) {
        const c = FELDF[f.art], X = wx(f.x), Z = wz(f.y), p = 0.75 + 0.25 * Math.sin(uhr * 2 + f.x), nah = zug && zug.x != null && game.feldAn(zug.x, zug.y) === f, s = nah ? 1.25 : lerp(0.55, 1, hilfeA), an = game.towers.some(t => game.feldAn(t.x, t.y) === f); f.g = lerp(f.g || 1.25, nah ? 1.6 : 1.25, 0.15);
        bild.setz('schein', X, 0.02, Z, 2.1, 2.1, 0, c[0], c[1], c[2], 0.5 * p * s, 1, 1); bild.setz('welle', X, 0.024, Z, f.g, f.g, 0, c[0], c[1], c[2], Math.min(1, 0.9 * p * s), 1, 1);
        if (f.art === 'quelle') bild.setz('wirbel', X, 0.03, Z, 1.25, 1.25, uhr * 1.4, c[0], c[1], c[2], 0.6 * s, 1, 1); if (dt > 0 && Math.random() < (an ? 0.12 : 0.05)) { const q = neu(f.art === 'ader' ? 'glanz' : 'funke', X + zuf(-0.45, 0.45), 0.08, Z + zuf(-0.45, 0.45), zuf(0.8, 1.4), f.art === 'ader' ? 0.24 : 0.1, 0.02, c, 1, 1); q.vy = zuf(0.3, 0.7); q.ein = 0.25; }
      }
    }
    /* ---------- Energieseile ----------
       span 0…1: 0 = hängt lose durch und ist kaum zu sehen, 1 = straff eingerastet. Pulse laufen darin, sobald die Verbindung wirkt. */
    function seil(x0, y0, z0, x1, y1, z1, f, span, kraft, ph) {
      const n = 8, dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, qx = -dz / l, qz = dx / l, lose = 1 - Math.min(1, span), a = kraft * clamp(span * 1.5, 0, 1), zit = 0.05 * lose + 0.012; let ax = x0, ay = y0, az = z0;
      for (let i = 1; i <= n; i++) { const u = i / n, b = Math.sin(u * Math.PI), w = i < n ? b * zit * Math.sin(uhr * 21 + u * 14 + ph) : 0, x = lerp(x0, x1, u) + qx * w, z = lerp(z0, z1, u) + qz * w, y = lerp(y0, y1, u) + b * (0.2 * Math.min(1, span) - 0.38 * lose); strahlen.setz(ax, ay, az, x, y, z, 0.2, 0.2, f[0] * f[0], f[1] * f[1], f[2] * f[2], 0.75 * a, 2, 0); strahlen.setz(ax, ay, az, x, y, z, 0.075, 0.075, f[0], f[1], f[2], 1.6 * a, 5, 0.9); strahlen.setz(ax, 0.03, az, x, 0.03, z, 0.13, 0.13, f[0], f[1], f[2], 0.4 * a, 1, 0); ax = x; ay = y; az = z; }
      for (let i = 0; i < 2; i++) { const u = (uhr * 0.55 + i / 2 + ph * 0.13) % 1; bild.setz('schein', lerp(x0, x1, u), lerp(y0, y1, u) + Math.sin(u * Math.PI) * (0.2 - 0.58 * lose), lerp(z0, z1, u), 0.42, 0.42, 0, f[0], f[1], f[2], a * Math.sin(u * Math.PI), 1, 0); }
    }
    const seile = new Map(), pulse = [];
    function seileZeichnen(dt, rdt) {
      const Q = zug && zug.quelle;
      for (const l of game.links) { const k = l.a.id < l.b.id ? l.a.id + '-' + l.b.id : l.b.id + '-' + l.a.id; let q = seile.get(k); if (!q) seile.set(k, q = { span: frisch ? 1 : 0.35, v: 0 }); q.a = l.a; q.b = l.b; q.id = l.id; q.nr = bildNr; }
      for (const [k, q] of seile) {
        const da = q.nr === bildNr, weg = !da || q.a === Q || q.b === Q, ziel = weg ? 0 : 1; q.v += ((ziel - q.span) * 260 - q.v * (weg ? 32 : 17)) * Math.min(rdt, 0.03); q.span = clamp(q.span + q.v * Math.min(rdt, 0.03), 0, 1.25); if (!da && q.span < 0.04) { seile.delete(k); continue; } if (q.span < 0.02) continue;
        const A = fussVon(q.a), x0 = A.x, z0 = A.z, ya = A.y + A.h, B = fussVon(q.b), n = Math.max(q.a.kette || 1, q.b.kette || 1), c = F(TD.bund(q.id).farbe); seil(x0, ya, z0, B.x, B.h + B.y, B.z, c, q.span, (q.id === 'strom' ? 0.62 : 0.85) + 0.05 * Math.min(6, n), q.a.id);
      }
      for (let i = pulse.length - 1; i >= 0; i--) { const p = pulse[i]; p.t += dt / 0.16; if (p.t >= 1) { pulse.splice(i, 1); continue; } const A = fussVon(p.von), x0 = A.x, z0 = A.z, h0 = A.h, B = fussVon(p.nach), h1 = B.h, u = p.t, w = Math.max(0, u - 0.35), h = q => lerp(h0, h1, q) + 0.2 * Math.sin(q * Math.PI), X = lerp(x0, B.x, u), Z = lerp(z0, B.z, u); strahlen.setz(lerp(x0, B.x, w), h(w), lerp(z0, B.z, w), X, h(u), Z, 0.03, 0.17, p.f[0], p.f[1], p.f[2], 1.7, 6, 1.6); bild.setz('schein', X, h(u), Z, 0.8, 0.8, 0, p.f[0], p.f[1], p.f[2], 1, 1, 0); }
    }
    const fuss = { x: 0, y: 0, z: 0, h: 0.6 }; // wo der Turm gerade gezeichnet wird, auch im Flug
    function fussVon(t) { const q = tuerme.get(t.id), R = q && q.m && q.fl ? q.m.root.position : null; fuss.x = R ? R.x : wx(t.x); fuss.y = R ? R.y : 0; fuss.z = R ? R.z : wz(t.y); const h = q && q.m ? clamp(q.m.height * q.gr * 0.86, 0.55, 1.5) : 0.7; fuss.h = q ? (q.sh = lerp(q.sh || h, h, 0.12)) : h; return fuss; }
    let kern = null;
    function kernZeichnen(dt) {
      const q = game.hull / game.maxHull; kern.update(dt, zeit, q); if (finale && finale.t >= finale.b) return anBord(kern, wx(game.map.goal[0]), wz(game.map.goal[1]), game.towers.length, 1.22); const p = kern.root.position, a = q < 0.35 ? 0.35 + 0.2 * Math.sin(uhr * 7) : 0.3;
      bild.setz('schein', p.x, 0.02, p.z, 2.6, 2.6, 0, FA[0], FA[1], FA[2], a * 0.6, 1, 1); bild.setz('schein', p.x, 0.62, p.z, 1.5, 1.5, 0, FA[0], FA[1], FA[2], 0.4, 1, 0);
      const kf = q < 0.35 ? FF : FA, at = 0.8 + 0.2 * Math.sin(uhr * 2.2); strahlen.setz(p.x, 0.6, p.z, p.x, 3.4, p.z, 0.2, 0.3, kf[0], kf[1], kf[2], 0.34 * at, 5, 0.5); bild.setz('feld', p.x, 0.045, p.z, 2.1, 2.1, uhr * 0.35, kf[0], kf[1], kf[2], 0.55, 1, 1); for (let i = 0; i < 2; i++) { const u = (uhr * 0.33 + i / 2) % 1; bild.setz('welle', p.x, 0.05, p.z, 0.9 + u * 1.5, 0.9 + u * 1.5, 0, kf[0], kf[1], kf[2], 0.55 * (1 - u) * Math.min(1, u * 5), 1, 1); }
    }

    /* ---------- Ereignisse ---------- */
    let treffer = 0;
    // Türme, die beim Verschmelzen aufgegangen sind, fliegen noch in den Rest hinein
    function zuFliegen(e, farbe, d) { const X = wx(e.tower.x), Z = wz(e.tower.y); for (const q of tuerme.values()) { if (q.zu || q.t === e.tower || !q.m || game.towers.includes(q.t)) continue; const o = ortVon(q.t, q.t.x, q.t.y); q.zu = { x0: o.x, y0: o.y, z0: o.z, x: X, z: Z, t: 0, d, f: F(farbe) }; } }
    v.onEvents = function (liste) { if (szene !== 'kampf' || !game) return; treffer = 0; for (const e of liste) { const f = EREIGNIS[e.t]; if (f) f(e); } };
    const letzter = { x: 0, z: 0, uhr: -9 };
    const TESLA = { kind: 'tesla' };
    const farbeVon = t => t && t.owner ? FB : FA;
    const EREIGNIS = {
      versetzt(e) { const q = tuerme.get(e.tower.id); if (!q || !q.m) return; const o = ortVon(e.tower, e.x0, e.y0), nah = o === wurf; q.fl = { x0: o.x, z0: o.z, y0: o.y, t: 0, d: nah ? 0.26 : TD.RULES.flug, h: nah ? 0.15 : 1.5 }; klar(q); if (!nah) ringWelle(o.x, 0.05, o.z, 0.2, 0.9, 0.3, FA, 0.8); },
      titan(e) {
        const X = wx(e.tower.x), Z = wz(e.tower.y), f = TD.TITANEN[e.id].farbe; titanNeu.add(e.tower.id); zuFliegen(e, f, 0.4); filmen(X, Z, 1.35, 1.9, 0.12, 0.1); zeitlupe(0.9); wackeln(0.9); druck(X, 0.5, Z, 1, 0.06, 0.9);
        for (let i = 0; i < 5; i++) ringWelle(X, 0.06 + 0.01 * i, Z, 0.3, 3.2 + 0.8 * i, 0.8 + 0.1 * i, i % 2 ? '#FFFFFF' : f, 1 - 0.16 * i, i % 2 ? 'welle' : 'stoss').warte = 0.4 + i * 0.09;
        for (let i = 0; i < 46; i++) { const w = i / 46 * TAU, p = neu(i % 3 ? 'strich' : 'glanz', X, 0.5, Z, zuf(0.6, 1.2), i % 3 ? 0.16 : 0.45, 0.05, i % 2 ? f : '#FFFFFF', 1, 1); p.vx = Math.cos(w) * zuf(2, 6); p.vz = Math.sin(w) * zuf(2, 6); p.vy = zuf(0.5, 4); p.schwer = 3; p.brems = 1.4; p.zug = 0.2; p.warte = 0.4; }
        for (let i = 0; i < 26; i++) { const w = Math.random() * TAU, d = zuf(1.6, 2.8), p = neu('strich', X + Math.cos(w) * d, zuf(0.2, 1.6), Z + Math.sin(w) * d, 0.36, 0.12, 0.05, f, 1, 1); p.vx = -Math.cos(w) * d * 2.5; p.vz = -Math.sin(w) * d * 2.5; p.zug = 0.2; } // Licht strömt zusammen
      },
      funde(e) { const f = TD.FUND_ARTEN[TD.FUNDE[e.id].art].farbe, p = kern && kern.root.position; if (!p) return; for (let i = 0; i < 4; i++) ringWelle(p.x, 0.06, p.z, 0.3, 4 + 3 * i, 0.9 + 0.1 * i, i % 2 ? '#FFFFFF' : f, 0.8, 'welle').warte = i * 0.1; for (const t of game.towers) { const X = wx(t.x), Z = wz(t.y); blitzen(X, 0.4, Z, 0.5, 1.7, f, 0.8); for (let i = 0; i < 4; i++) { const q = neu('glanz', X + zuf(-0.3, 0.3), 0.2, Z + zuf(-0.3, 0.3), zuf(0.5, 0.9), 0.28, 0.04, f, 1, 1); q.vy = zuf(0.8, 1.8); } } },
      himmel(e) { if (!e.an) return; const f = TD.HIMMEL[e.id].farbe; blitzen_(e.id === 'finsternis' ? 0 : 0.35); wackeln(0.2); filmen(-0.6, -2.6, 0.94, 1.9, 0.1, 0.05); for (let i = 0; i < 3; i++) ringWelle(0, 0.06, -5, 1, 13, 1.1 + 0.15 * i, i % 2 ? '#FFFFFF' : f, 0.7, 'welle').warte = i * 0.14; },
      notstrom() { const p = kern.root.position; for (let i = 0; i < 3; i++) ringWelle(p.x, 0.06, p.z, 0.4, 9, 0.7 + 0.1 * i, '#FFC65C', 0.9).warte = i * 0.09; for (const t of game.towers) blitzen(wx(t.x), 0.5, wz(t.y), 0.5, 1.8, '#FFC65C', 0.9); },
      // Eine Verbindung wirkt: Die Energie schießt durch das Seil in den Turm, der sie ausspielt
      verbund(e) {
        const f = F(TD.COMBOS[e.id].farbe); let n = 0; for (const l of game.links) if (l.id === e.id && (l.a === e.tower || l.b === e.tower) && pulse.length < 24) { pulse.push({ von: l.a === e.tower ? l.b : l.a, nach: e.tower, t: 0, f }); n++; }
        const t = tuerme.get(e.tower.id); if (n && t && t.m) { const A = muendungVon(t.m.root); blitzen(A.x, A.y, A.z, 0.2, 1.1, f, 0.9).warte = 0.1; }
        if (e.x == null) return; const x = wx(e.x), z = wz(e.y), y = e.h || 0.3; if (++treffer > 16) return;
        if (e.id === 'glutklinge') { funken(x, y + 0.2, z, 3, 2.6, '#FFA040', 0.1); neu('flamme', x, y + 0.25, z, 0.3, 0.35, 0.1, '#FF7A2E', 0.9, 1).vy = 0.7; }
        else if (e.id === 'eisklang') { ringWelle(x, y + 0.1, z, 0.1, 0.7, 0.28, f, 1); for (let i = 0; i < 3; i++) brocken(x, y + 0.2, z, 0.1, F('#DDF6FF'), zuf(0.3, 0.6), zuf(1, 2.2), zuf(1, 2.4)); }
        else if (e.id === 'splittereis') { for (let i = 0; i < 6; i++) brocken(x, y + 0.2, z, 0.14, F('#DDF6FF'), zuf(0.4, 0.8), zuf(1, 2.6), zuf(1.4, 3)); ringWelle(x, 0.05, z, 0.1, 0.9, 0.35, f, 1); }
        else if (e.id === 'funken' || e.id === 'plasmasturm') { neu('platzer', x, y + 0.2, z, 0.2, 0.3, 1.2, f, 1, 1).dreh = Math.random() * TAU; leuchten(x, y + 0.4, z, 1.8, f, 0.9, 0.2); funken(x, y + 0.2, z, 6, 3.6, f, 0.1); }
        else if (e.id === 'dampf') { for (let i = 0; i < 4; i++) { const p = qualm(x + zuf(-0.2, 0.2), y + 0.2, z, zuf(0.5, 0.9), 0.2, 0.7, '#F2FAFF', 0.55); p.vy = zuf(0.8, 1.5); } blitzen(x, y + 0.2, z, 0.16, 0.9, f, 0.9); }
        else if (e.id === 'kollaps') { neu('platzer', x, y + 0.2, z, 0.24, 1.5, 0.2, f, 1, 1); ringWelle(x, 0.06, z, 0.9, 0.1, 0.3, f, 1); funken(x, y + 0.2, z, 7, 3.4, f, 0.11); }
        else if (e.id === 'elektromine') { ringWelle(x, 0.06, z, 0.1, 1.1, 0.3, f, 1); funken(x, y + 0.2, z, 6, 3.4, f, 0.1); }
        else if (e.id === 'geschwader') neu('reif', x, y, z, 0.16, 0.2, 0.5, f, 0.9, 1);
        else if (e.id === 'markierung') { neu('reif', x, y + 0.2, z, 0.18, 1.3, 0.3, f, 1, 1); neu('glanz', x, y + 0.2, z, 0.22, 1.1, 0.1, '#FFFFFF', 1, 1); }
        else if (e.id === 'schockfrost') { neu('platzer', x, y + 0.2, z, 0.24, 0.4, 1.2, f, 1, 1); for (let i = 0; i < 6; i++) { const w = i / 6 * TAU; strahlen.setz(x, y + 0.2, z, x + Math.cos(w) * 0.5, y + 0.1, z + Math.sin(w) * 0.5, 0.05, 0.01, f[0], f[1], f[2], 1.4, 10, 1); } }
      },
      einschlag(e) { bogenLegen([e.x + zuf(-0.6, 0.6), e.y - 0.8, 6, e.x, e.y, e.h + 0.2], ION, 0.22); blitzen(wx(e.x), 0.3, wz(e.y), 0.2, 1.5, ION, 1); funken(wx(e.x), 0.3, wz(e.y), 6, 3, ION, 0.1); },
      lanze(e) { const q = tuerme.get(e.tower.id); if (!q || !q.m) return; q.m.root.userData.kick = 1; const A = muendungVon(q.m.root); lanzen.push({ x: A.x, y: A.y, z: A.z, ax: Math.cos(e.a), az: Math.sin(e.a), t: 0 }); blitzen(A.x, A.y, A.z, 0.35, 2.2, '#FFD27A', 1); wackeln(0.18); },
      kuppel(e) { const X = wx(e.x), Z = wz(e.y); blitzen(X, 0.4, Z, 0.3, e.bricht ? 3 : 1.4, KUPPEL, 1); ringWelle(X, 0.4, Z, 0.1, e.bricht ? 2 : 0.7, 0.4, KUPPEL, 1); funken(X, 0.4, Z, e.bricht ? 24 : 7, 4, KUPPEL, 0.11); if (e.bricht) { wackeln(0.6); druck(X, 0.4, Z, 0.5, 0.04, 0.6); const p = kern.root.position; for (let i = 0; i < 22; i++) { const a = Math.random() * TAU, h = Math.random() * 1.2; brocken(p.x + Math.cos(a) * 1.1, h, p.z + Math.sin(a) * 1.1, 0.16, KUPPEL, zuf(0.5, 1), zuf(1, 3), zuf(0.5, 2.5)); } } },
      kuppelEnde() { const p = kern.root.position; ringWelle(p.x, 0.06, p.z, 1.3, 0.3, 0.5, KUPPEL, 0.9); },
      wache(e) { const q = game.wachen.find(w => w.id === e.id); if (!q || wachSchuss.length > 8) return; const o = drohnePos(q, e.n, 1), x = wx(e.x), z = wz(e.y); wachSchuss.push({ x0: o.x, y0: o.y, z0: o.z, x, y: e.h, z, t: 0 }); blitzen(o.x, o.y, o.z, 0.08, 0.5, DROHNE, 1); if (++treffer < 14) funken(x, e.h, z, 2, 2.6, DROHNE, 0.08); },
            upgrade(e) {
        const X = wx(e.tower.x), Z = wz(e.tower.y), f = farbeVon(e.tower), g = !!e.tower.branch; ringWelle(X, 0.05, Z, 0.25, g ? 1.7 : 1.05, 0.5, g ? '#FFE08A' : f, 1); blitzen(X, 0.4, Z, 0.4, g ? 2.6 : 1.6, g ? '#FFE08A' : f, 1); if (g) { druck(X, 0.4, Z, 0.25, 0.02, 0.4); wackeln(0.15); }
        for (let i = 0; i < (g ? 22 : 12); i++) { const w = i / 6 * TAU, s = neu('glanz', X + Math.cos(w) * 0.38, zuf(0.05, 0.5), Z + Math.sin(w) * 0.38, zuf(0.4, 0.9), 0.28, 0.04, '#FFFFFF', 1, 1); s.vy = zuf(0.6, 1.8); s.vd = 2; }
      },
      sell(e) { const X = wx(e.tower.x), Z = wz(e.tower.y); for (let i = 0; i < 12; i++) brocken(X, 0.3, Z, 0.2, FA, zuf(0.5, 1), zuf(0.5, 1.8), zuf(1, 3)); ringWelle(X, 0.04, Z, 0.7, 0.1, 0.35, FA, 0.9); },
      drohne(e) { if (bordSchuss.length > 40) return; const q = e.tower, s = q.schwarm.find(o => o.x === e.x && o.y === e.y), x = wx(e.x), z = wz(e.y), y = s && s.vh || 0.95, X = wx(e.tx), Z = wz(e.ty); bordSchuss.push({ x0: x, y0: y, z0: z, x: X, y: e.th, z: Z, t: 0, d: e.schwer ? 0.16 : 0.1, schwer: e.schwer }); if (++treffer < 16) { blitzen(x, y, z, 0.07, 0.36, e.schwer ? '#FFD48A' : DROHNE, 1); funken(X, e.th, Z, 2, 2.4, e.schwer ? '#FFC46B' : DROHNE, 0.08); } },
      sonne(e) { const q = tuerme.get(e.tower.id); if (!q || !q.m) return; q.m.root.userData.kick = 1; const x = wx(e.x), z = wz(e.y); for (let i = 0; i < 3; i++) ringWelle(x, 0.08 + 0.12 * i, z, 0.4, e.r * (1 - 0.16 * i), 0.5 + 0.08 * i, ['#FFC23C', '#FF6A1F', '#FFF1C0'][i], 0.95 - 0.2 * i, i ? 'stoss' : 'welle'); blitzen(x, 1.3, z, 0.3, 3, '#FFD27A', 1); druck(x, 0.4, z, 0.4, 0.04, 0.45); if (voll()) for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, X = x + Math.cos(a) * e.r * 0.72, Z = z + Math.sin(a) * e.r * 0.72; funken(X, 0.2, Z, 2, 2.4, i % 2 ? '#FF7A1F' : '#FFD66B', 0.11); } wackeln(0.12); },
      sog(e) { const x = wx(e.x), z = wz(e.y); ringWelle(x, 0.06, z, e.r * 1.3, 0.2, 0.4, '#C27BFF', 1); blitzen(x, 0.4, z, 0.2, 1.8, '#E6C8FF', 1); druck(x, 0.3, z, 0.2, 0.014, 0.3); },
      fire(e) {
        const q = tuerme.get(e.tower.id); if (!q || !q.m) return; const R = q.m.root; R.userData.kick = 1; if (e.kind === 'flamme') return;
        if (e.kind === 'mine') { const A = muendungVon(R); for (let i = 0; i < 3; i++) { const p = qualm(A.x, A.y, A.z, zuf(0.3, 0.6), 0.1, 0.34, '#B9B4AC', 0.4); p.vx = zuf(-0.5, 0.5); p.vz = zuf(-0.5, 0.5); p.vy = 0.5; } blitzen(A.x, A.y, A.z, 0.1, 0.5, '#FFC46B', 0.8); return; }
        if (e.kind === 'loch') { const A = muendungVon(R); blitzen(A.x, A.y, A.z, 0.22, 1.5, '#C27BFF', 1); ringWelle(A.x, A.y, A.z, 0.1, 0.7, 0.26, '#E6C8FF', 0.9); funken(A.x, A.y, A.z, 6, 2.6, '#D9B0FF', 0.1); return; } if (e.kind === 'nova') { q.wirbel = 1; return; } if (e.kind === 'mahl' || e.kind === 'schall') return; if (e.kind === 'klinge') { const A = muendungVon(R); blitzen(A.x, A.y, A.z, 0.12, 0.7, '#FFC4D6', 0.9); funken(A.x, A.y, A.z, 6, 3.4, '#FFD9A0', 0.1); return; } if (e.kind === 'laser') return; if (e.kind === 'krone') { const A = muendungVon(R); blitzen(A.x, A.y, A.z, 0.14, 1.3, '#C79BFF', 1); return; }
        const A = muendungVon(R), x = A.x, y = A.y, z = A.z, lk = lookVon(e.tower), ax = Math.cos(e.a), az = Math.sin(e.a);
        if (e.kind !== 'puls') leuchten(x + ax * 0.2, y + 0.1, z + az * 0.2, 1.7, lk ? lk.f : e.kind === 'blitz' ? '#8FD0FF' : e.kind === 'komet' ? '#9BE4FF' : '#FFA544', 0.8, 0.14);
        if (e.kind !== 'blitz') { const g = e.kind === 'puls' ? 0.5 : 0.95, p = neu('strich', x + ax * g * 0.45, y, z + az * g * 0.45, 0.08, g, g * 1.3, lk ? lk.k : e.kind === 'puls' ? '#E6FBFF' : '#FFE3B0', 1, 1); p.vx = ax * 0.01; p.vz = az * 0.01; p.zug = 0.01; if (lk && lk.n > 2) { const o = neu('reif', x, y, z, 0.22, 0.12, 0.7, lk.f, 1, 1); o.vx = ax; o.vz = az; } } // Mündungsfeuer in Schussrichtung
        if (e.kind === 'puls') { const b = e.tower.branch === 'b', f = lk ? lk.f : farbeVon(e.tower); blitzen(x, y, z, 0.09, b ? 0.9 : 0.42, f, 1); if (b) { neu('glanz', x, y, z, 0.16, 0.8, 0.2, '#FFFFFF', 1, 1); funken(x, y, z, 5, 3, f, 0.1); } }
        else if (e.kind === 'komet') { blitzen(x, y, z, 0.25, 1.9, '#9BE4FF', 1); funken(x, y, z, 9, 3, '#DDF6FF', 0.12); wackeln(0.12); } else if (e.kind === 'plasma') { blitzen(x, y, z, 0.16, 0.95, lk ? lk.h : '#FFA544', 1); funken(x, y, z, 5, 2.4, lk ? lk.f : '#FFC46B', 0.1); ringWelle(x, y, z, 0.1, 0.4, 0.2, lk ? lk.f : '#FFC46B', 0.8); for (let i = 0; i < 3; i++) { const p = qualm(x, y, z, zuf(0.5, 0.9), 0.14, 0.42, '#6B5A55', 0.4); p.vx = ax * zuf(0.2, 0.9); p.vz = az * zuf(0.2, 0.9); p.vy = zuf(0.2, 0.6); p.brems = 2; } }
        else if (e.kind === 'blitz') { blitzen(x, y, z, 0.16, 0.9, lk ? lk.h : '#8FD0FF', 1); }
        else { blitzen(x, y, z, 0.25, 1.1, '#FF9A5C', 1); for (let i = 0; i < 7; i++) { const p = qualm(x, y - 0.1, z, zuf(0.4, 0.8), 0.16, 0.5, '#FF9A5C', 0.35); p.vx = zuf(-0.9, 0.9); p.vz = zuf(-0.9, 0.9); p.brems = 3; } if (e.kind === 'brecher') { wackeln(0.25); druck(x, y, z, 0.2, 0.015, 0.3); } }
      },
      schall(e) {
        const q = tuerme.get(e.tower.id); if (!q || !q.m) return; const A = muendungVon(q.m.root), x = wx(e.x), z = wz(e.y), rund = e.kegel > 3;
        if (rund) { for (let i = 0; i < 3; i++) schallDa.push({ x, z, y: 0.5, a: 0, r: e.r, kegel: Math.PI, k: e.k * (1 - 0.2 * i), t: -0.05 * i }); ringWelle(x, 0.06, z, 0.2, e.r, 0.45, SCHALLF, e.k); druck(x, 0.3, z, 0.3, 0.007 * e.k, 0.35); }
        else { if (schallDa.length < 24) schallDa.push({ x, z, y: A.y, a: e.a, r: e.r, kegel: e.kegel, k: e.k, t: 0 }); druck(A.x + Math.cos(e.a) * 0.5, A.y, A.z + Math.sin(e.a) * 0.5, 0.2, 0.012 * e.k, 0.26); }
        blitzen(A.x, A.y, A.z, 0.14, 0.9, SCHALLF, 0.9 * e.k);
      },
      hit(e) {
        const q = e.enemy && gegner.get(e.enemy.id); if (q) { const s = e.kind === 'laser' ? 0.25 : e.kind === 'nova' ? 0.35 : 0.6; if (q.m) { const u = q.m.root.userData; u.flash = Math.max(u.flash || 0, s); } else q.blitz = Math.max(q.blitz, s); if (e.crit) q.sum = 0; else if (voll() && (e.enemy.boss || e.enemy.gross)) { if (q.sum === 0) q.sumT = 0.3; q.sum += e.dmg; q.gut = e.enemy.gut; } }
        const x = wx(e.x), y = e.h, z = wz(e.y);
        if (e.crit) { if (++treffer > 10 && !(e.enemy && e.enemy.boss)) return; neu('platzer', x, y, z, 0.15, 0.35, 0.8, '#FFE08A', 0.8, 1).dreh = Math.random() * 6; funken(x, y, z, 5, 4, '#FFD36B', 0.1); if (e.enemy && zaehE(e.enemy)) zahl(x, y, z, e.dmg, e.enemy ? 1 + Math.min(1.5, e.dmg / e.enemy.maxHp) : 1); if (e.enemy && e.dmg > e.enemy.maxHp * 0.4 && e.enemy.maxHp > 200) halt(0.05); return; }
        if (++treffer > 14) return;
        const lk = LOOK[v.look[e.kind] || 0]; if (lk && e.kind !== 'laser') { lookTreffer(lk, x, y, z); return; }
        if (e.kind === 'puls' || e.kind === 'bolzen') { funken(x, y, z, 3, 2.8, e.kind === 'puls' ? FA : BOLZEN, 0.09); blitzen(x, y, z, 0.1, 0.4, '#FFFFFF', 0.8); } else if (e.kind === 'nova') funken(x, y, z, 2, 2.6, '#FFE066', 0.08); else if (e.kind === 'klinge') funken(x, y, z, 2, 3.6, '#FFD9A0', 0.09); else if (e.kind === 'schall') { neu('reif', x, y, z, 0.2, 0.2, 0.7, SCHALLF, 0.9, 1); funken(x, y, z, 2, 2.6, SCHALLF, 0.08); }
      },
      boom(e) {
        const x = wx(e.x), z = wz(e.y), r = e.r || 0.6;
        if (e.kind === 'orbital' || e.kind === 'loch') {
          const f = e.kind === 'loch' ? '#B78CFF' : HA; explosion(x, 0.1, z, r * 1.1, f, 1); if (e.kind === 'orbital') { saeulen.push({ x, z, t: 0, r }); spur(x, z, r, FA, 14); for (let i = 0; i < 18; i++) brocken(x + zuf(-0.4, 0.4), 0.15, z + zuf(-0.4, 0.4), 0.26, STEIN, zuf(0.8, 1.6), zuf(1, 3.6), zuf(2.5, 5.5)); } ringWelle(x, 0.07, z, 0.3, r * 2.3, 0.75, '#FFFFFF', 0.9); druck(x, 0.2, z, 0.55, 0.045, 0.6); wackeln(0.75); blitzen_(0.22); halt(0.06); return;
        }
        if (e.kind === 'implosion') { ringWelle(x, 0.07, z, 0.2, r * 1.5, 0.45, '#E6C8FF', 1); neu('platzer', x, 0.42, z, 0.26, r * 1.6, 0.2, '#C27BFF', 1, 1); explosion(x, 0.3, z, r * 0.75, '#B77BFF', 0.5); druck(x, 0.3, z, 0.34, 0.024, 0.4); wackeln(0.22); spur(x, z, r * 0.6, GRAVI, 7); return; }
        if (e.kind === 'schockmine') { explosion(x, 0.12, z, r * 0.6, '#8FD8FF', 0.25); ringWelle(x, 0.06, z, 0.1, r * 1.1, 0.35, '#8FD8FF', 1); for (let i = 0; i < 4; i++) { const a = i * 1.57 + Math.random(), d = r * zuf(0.6, 1); bogenLegen([e.x, e.y, 0.2, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, zuf(0.1, 0.5)], ION, 0.25); } spur(x, z, r * 0.45, ION, 5); wackeln(0.08); return; }
        if (e.kind === 'bordrakete') { if (++treffer > 14) return; explosion(x, 0.3, z, r * 0.7, '#FFB04A', 0.2); return; }
        if (e.kind === 'mine') { explosion(x, 0.12, z, r * 0.8, '#FF8A34', 0.35); spur(x, z, r * 0.6, GLUT, 7); wackeln(0.14); for (let i = 0; i < 5; i++) brocken(x, 0.15, z, 0.13, STEIN, zuf(0.5, 0.9), zuf(0.8, 2.2), zuf(2, 4)); return; }
        if (e.kind === 'ionen') { // Blitzgewitter im Kreis
          blitzen(x, 0.4, z, 0.4, r * 3, '#8FD8FF', 1); ringWelle(x, 0.07, z, 0.2, r * 1.1, 0.5, '#8FD8FF', 1); ringWelle(x, 0.06, z, 0.1, r * 1.3, 0.8, '#FFFFFF', 0.7, 'welle'); wackeln(0.4); druck(x, 0.2, z, 0.4, 0.03, 0.5); blitzen_(0.12);
          for (let i = 0; i < 7; i++) { const a = i * 0.9 + Math.random(), b = a + zuf(1.4, 2.6), d = r * zuf(0.5, 1), c = r * zuf(0.5, 1); bogenLegen([e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 0.2, e.x, e.y, zuf(0.6, 1.3), e.x + Math.cos(b) * c, e.y + Math.sin(b) * c, 0.2], ION, zuf(0.3, 0.75)); } funken(x, 0.4, z, 18, 5, ION, 0.12); return;
        }
        if (e.kind === 'meteor') { explosion(x, 0.12, z, r, '#FF8A3A', 0.9); spur(x, z, r * 0.75, GLUT, 12); wackeln(0.32); druck(x, 0.2, z, 0.3, 0.025, 0.45); for (let i = 0; i < 9; i++) brocken(x, 0.15, z, 0.22, STEIN, zuf(0.6, 1.3), zuf(1, 3), zuf(2, 4.5)); return; }
        if (e.kind === 'huelle') { explosion(x, 0.3, z, r, HA, 1); druck(x, 0.2, z, 0.6, 0.04, 0.6); wackeln(0.6); return; }
        if (e.kind === 'wucht' || e.kind === 'glut') { ringWelle(x, 0.05, z, 0.15, r, 0.3, e.kind === 'glut' ? '#FF8A34' : '#FFE08A', 0.9); blitzen(x, 0.3, z, 0.2, r * 1.6, e.kind === 'glut' ? '#FF8A34' : '#FFE08A', 0.7); return; }
        if (e.kind === 'eis') { explosion(x, 0.2, z, r * 0.7, '#BFEFFF', 0.3); for (let i = 0; i < 7; i++) brocken(x, 0.3, z, 0.17, F('#DDF6FF'), zuf(0.5, 1), zuf(1, 2.6), zuf(1.5, 3)); return; }
        if (e.kind === 'bombe') { spur(x, z, r * 0.7, GLUT, 9); explosion(x, 0.12, z, r * 0.72, '#FF8A34', 0.4); wackeln(0.18); druck(x, 0.2, z, 0.25, 0.018, 0.4); return; }
        if (e.kind === 'tod') { ringWelle(x, 0.05, z, 0.15, r, 0.3, '#FFE08A', 0.8); blitzen(x, 0.3, z, 0.2, r * 1.5, '#FFE08A', 0.6); return; }
        const s = e.kind === 'splitter', b = e.kind === 'brecher', k = e.kind === 'rakete', lk = LOOK[v.look[k || b ? 'rakete' : 'moerser'] || 0]; spur(x, z, r * (s ? 0.5 : 0.72), lk ? lk.f : GLUT, s ? 4 : 8); if (lk && !s) lookTreffer(lk, x, 0.2, z, true); explosion(x, 0.12, z, r * (s ? 0.85 : 1), lk ? lk.h : b ? '#FFFFFF' : k ? '#FF7B39' : '#FF9A3C', s ? 0.1 : b ? 1 : k ? 0.6 : r > 1.2 ? 0.7 : 0.3);
        if (!s) wackeln(b ? 0.7 : r > 1.2 ? 0.35 : k ? 0.2 : 0.09); if (b || r > 1.2) druck(x, 0.2, z, b ? 0.5 : 0.25, b ? 0.04 : 0.02, 0.45); if (b) blitzen_(0.15);
      },
      arc(e) {
        const lk = e.kind === 'tesla' ? lookVon(TESLA) : null, f = lk ? lk.f : F(e.kind === 'tesla' ? '#8FD0FF' : e.kind === 'sturmkrone' ? '#C79BFF' : '#D8F3FF'), P = e.pts; bogenLegen(P, f, lk ? 0.17 + 0.05 * lk.n : 0);
        if (e.kind === 'tesla') for (let k = 3; k + 2 < P.length && ++treffer < 14; k += 3) { const x = wx(P[k]), z = wz(P[k + 1]), y = P[k + 2]; if (lk) lookTreffer(lk, x, y, z); else funken(x, y, z, 3, 2.6, f, 0.08); if (y < 0.7) spur(x, z, 0.16, f, 3); }
      },
      execute(e) { const x = wx(e.x), z = wz(e.y); neu('glanz', x, e.h + 0.3, z, 0.35, 1.3, 0.2, '#FF4D6D', 1, 1).dreh = 0.78; },
      kill(e) {
        const x = wx(e.x), z = wz(e.y), q = gegner.get(e.enemy.id); if (q && q.sum > 0) zahl(q.bx, q.by, q.bz, q.sum, 0, q.gut && ZV); letzter.x = x; letzter.z = z; letzter.uhr = uhr;
        if (q) bruchBeginn(q, e.enemy, x, e.h, z); if (e.enemy.boss && q) { filmen(x, z, 1.55, 2.1, 0.14, -0.1); zeitlupe(0.8); blitzen_(0.2); wackeln(0.6); } else zerspringen(e.enemy, x, e.h, z);
      },
      pick(e) { for (let i = 0; i < 7; i++) if (flieger.length < 60) flieger.push({ x: wx(e.x), y: 0.35 + zuf(0, 0.5), z: wz(e.y) + zuf(-0.4, 0.4), t: -0.12 * i, k: e.k }); const x = wx(e.x), z = wz(e.y); neu('reif', x, 0.35, z, 0.22, 0.15, 0.6, e.k ? '#D8B8FF' : '#FFD66B', 1, 1); if (e.k) zahl(x, 0.6, z, e.k, 1.2, [0.88, 0.75, 1]); },
      leak(e) { if (kern) kern.hit(); rot = Math.min(1, rot + 0.45 + 0.1 * e.bites); wackeln(0.3 + 0.05 * e.bites); const p = kern.root.position; explosion(p.x, 0.4, p.z, 0.9, '#FF3B4E', 0.7); druck(p.x, 0.4, p.z, 0.3, 0.025, 0.4); },
      jump(e) { const X = wx(e.enemy.x), Z = wz(e.enemy.y); ringWelle(X, 0.05, Z, 0.1, 0.6, 0.35, FF, 1); neu('strich', X, 0.3, Z, 0.3, 0.8, 1.4, FF, 0.9, 1).dreh = -e.enemy.a; },
      link(e) { // neue Kombination: Funkenbrücke zwischen beiden
        if (frisch) return; const f = TD.bund(e.id).farbe, c = F(f), g = e.id === 'strom' ? 0.6 : 1; bogenLegen([e.a.x, e.a.y, 0.55, e.b.x, e.b.y, 0.55], c, 0.28); for (const t of [e.a, e.b]) { ringWelle(wx(t.x), 0.06, wz(t.y), 0.2, 0.7 + 0.4 * g, 0.45, f, g); blitzen(wx(t.x), 0.5, wz(t.y), 0.35, 1.1 + 0.7 * g, f, g); }
        const x = wx((e.a.x + e.b.x) / 2), z = wz((e.a.y + e.b.y) / 2); leuchten(x, 0.7, z, 2.4, f, 1.1 * g, 0.4); if (g === 1) druck(x, 0.4, z, 0.25, 0.018, 0.4); for (let i = 0; i < 16 * g; i++) { const w = Math.random() * TAU, p = neu('glanz', x, 0.7, z, zuf(0.4, 0.9), 0.3 * g, 0.04, i % 2 ? '#FFFFFF' : f, 1, 1); p.vx = Math.cos(w) * 1.5; p.vz = Math.sin(w) * 1.5; p.vy = zuf(0.5, 1.8); p.schwer = 2; }
      },
      split(e) { ringWelle(wx(e.x), 0.05, wz(e.y), 0.1, 0.7, 0.3, FF, 0.8); },
      shield(e) { const q = e.enemy, x = wx(q.x), y = q.h + q.r, z = wz(q.y); if (++treffer < 12 || !e.left) neu('hex', x, y, z, 0.22, q.r * 2, q.r * 3.4, '#8FE0FF', 0.9, 1); if (e.left) return; funken(x, y, z, 14, 4, '#8FE0FF', 0.12); neu('platzer', x, y, z, 0.25, 0.4, 1.5, '#8FE0FF', 1, 1); },
      heal(e) { const x = wx(e.x), z = wz(e.y), y = e.enemy.h || 0; for (let i = 0; i < 2; i++) { const p = neu('plus', x + zuf(-0.3, 0.3), y + zuf(0.35, 0.6), z, zuf(0.6, 0.9), 0.22, 0.14, '#5FFF8E', 1, 0.6); p.vy = 0.8; p.ein = 0.12; p.warte = i * 0.08; } },
      push(e) { const x = wx(e.x), z = wz(e.y), q = tuerme.get(e.tower.id); if (q && q.m) q.m.root.userData.kick = 1; ringWelle(x, 0.06, z, 0.2, e.r, 0.42, '#B79CFF', 1); ringWelle(x, 0.05, z, 0.1, e.r * 1.05, 0.62, '#FFFFFF', 0.7, 'welle').warte = 0.06; blitzen(x, 0.5, z, 0.3, 1.4, '#B79CFF', 0.9); druck(x, 0.2, z, 0.3, 0.018, 0.4); },
      stomp(e) { const x = wx(e.x), z = wz(e.y), q = gegner.get(e.enemy && e.enemy.id); if (q && q.m) q.m.root.userData.stampf = 1; ringWelle(x, 0.05, z, 0.3, e.r, 0.5, FF, 1); ringWelle(x, 0.04, z, 0.2, e.r * 0.8, 0.7, '#FFFFFF', 0.8, 'welle').warte = 0.08; wackeln(0.6); druck(x, 0.1, z, 0.4, 0.035, 0.5); },
      jam(e) { bogenLegen([e.enemy.x, e.enemy.y, 0.55, e.tower.x, e.tower.y, 0.5], F('#FFE14D'), 0.4); blitzen(wx(e.tower.x), 0.5, wz(e.tower.y), 0.4, 1.4, '#FFE14D', 0.9); },
      summon(e) { const x = wx(e.enemy.x), z = wz(e.enemy.y); ringWelle(x, 0.05, z, 0.3, 1.3, 0.5, FF, 0.9, 'welle'); blitzen(x, 0.5, z, 0.3, 1.8, FF, 0.8); },
      rage(e) { const x = wx(e.enemy.x), z = wz(e.enemy.y); explosion(x, 0.4, z, 1.6, '#FF3B2E', 0.8); wackeln(0.7); druck(x, 0.4, z, 0.6, 0.04, 0.7); zeitlupe(0.4); },
      boss(e) { if (e.enemy) auftritt(e.enemy); },
      lochEnde(e) { const x = wx(e.x), z = wz(e.y); if (e.klein) { if (!e.knall) { ringWelle(x, 0.06, z, 0.8, 0.1, 0.25, '#C27BFF', 0.8); blitzen(x, 0.4, z, 0.14, 0.9, '#E6C8FF', 0.9); } return; } neu('platzer', x, 0.45, z, 0.3, 2.6, 0.2, '#E6D4FF', 1, 1); ringWelle(x, 0.06, z, 0.2, 2.6, 0.6, '#B78CFF', 1); druck(x, 0.4, z, 0.5, 0.035, 0.5); funken(x, 0.45, z, 26, 5, '#C9A8FF', 0.13); wackeln(0.3); },
      ability(e) {
        const X = wx(e.x), Z = wz(e.y), teil = TD.ABILITIES[e.id].teil; if (schiff && teil) schiff.lade[teil] = 1;
        if (e.id === 'orbital') filmen(X * 0.5, Z * 0.4, 1.12, 1.9, 0.12, 0.08); else if (e.id === 'loch') { filmen(X * 0.6, Z * 0.5, 1.14, 1.5, 0.12, -0.08); salve('ring', X, 0.45, Z, VIOLETT); } else if (e.id === 'ueberflug') filmen(0, Z * 0.4, 1.06, 2, 0.12, 0.1); else if (e.id === 'zeitriss') filmen(0, 0, 0.93, 1.6, 0.06, 0); else if (e.id === 'ionen') filmen(X * 0.5, Z * 0.4, 1.12, 1.4, 0.1, -0.06);
        else if (e.id === 'schub') { filmen(X * 0.5, Z * 0.4, 1.1, 1.3, 0.1, 0.06); salve('fluegel', X, 0.3, Z, VIOLETT); const r = e.r; for (let i = 0; i < 3; i++) ringWelle(X, 0.06, Z, 0.2, r * (1 + 0.25 * i), 0.5 + 0.12 * i, i ? '#FFFFFF' : '#B78CFF', 1 - 0.25 * i).warte = i * 0.07; druck(X, 0.3, Z, 0.6, 0.05, 0.6); wackeln(0.45); blitzen(X, 0.4, Z, 0.4, r * 2.4, '#B78CFF', 1); for (const q of game.enemies) if (!q.dead && q.push > 0) { const x = wx(q.x), z = wz(q.y); for (let i = 0; i < 4; i++) { const p = neu('strich', x, q.h + 0.25, z, zuf(0.3, 0.55), 0.16, 0.05, i % 2 ? '#FFFFFF' : '#C9A8FF', 1, 1); p.vx = -Math.cos(q.a) * zuf(2, 5) + zuf(-0.6, 0.6); p.vz = -Math.sin(q.a) * zuf(2, 5) + zuf(-0.6, 0.6); p.zug = 0.3; } } }
        else if (e.id === 'kuppel' && kern) { const p = kern.root.position; filmen(p.x, p.z, 1.3, 1.5, 0.12, 0.08); salve('kuppel', p.x, 0.5, p.z, KUPPEL); for (let i = 0; i < 2; i++) ringWelle(p.x, 0.07, p.z, 0.2, 1.6 + i * 0.6, 0.6, i ? '#FFFFFF' : KUPPEL, 1).warte = 0.25 + i * 0.1; }
        else if (e.id === 'drohnen') filmen(X * 0.5, Z * 0.4, 1.1, 1.5, 0.1, 0.08);
        if (e.id !== 'zeitriss') return; if (schiff) { const p = schiff.punkt('uhr'); for (let i = 0; i < 3; i++) neu('stoss', p.x, p.y, p.z, 0.8, 0.4, 16, i ? '#FFFFFF' : '#BFE2FF', 0.8 - 0.2 * i, 1).warte = i * 0.12; } const h = { x: (TD.COLS - 1) / 2, y: (TD.ROWS - 1) / 2 }; ringWelle(wx(h.x), 0.1, wz(h.y), 0.5, 9, 0.9, '#BFE2FF', 1); druck(wx(h.x), 0.5, wz(h.y), 1.2, 0.03, 0.9); blitzen_(0.15); },
      won() { if (!kern) return; if (finaleBeginnt()) return; const p = kern.root.position; zeitlupe(0.35); if (voll()) feuerwerk(); for (let i = 0; i < 4; i++) ringWelle(p.x, 0.08, p.z, 0.3, 5 + i * 1.5, 1.1, i % 2 ? '#FFFFFF' : FA, 0.5, 'welle').warte = i * 0.16; for (let i = 0; i < 50; i++) { const q = neu('glanz', zuf(-4, 4), zuf(0.1, 1), zuf(-5.5, 5.5), zuf(0.5, 1.1), 0.1, 0.5, i % 3 ? FA : '#FFFFFF', 1, 1); q.vy = zuf(0.5, 1.8); q.warte = zuf(0, 1.2); } },
      lost() { if (!kern) return; const p = kern.root.position; rot = 1; wackeln(1); blitzen_(0.3); zeitlupe(1.2); druck(p.x, 0.4, p.z, 1, 0.06, 1); explosion(p.x, 0.5, p.z, 2.2, '#FF3B4E', 1); for (let i = 0; i < 40; i++) brocken(p.x, 0.5, p.z, 0.28, FA, zuf(1, 2), zuf(1, 4), zuf(2, 6)); kern.root.visible = false; }
    };
    /* ---------- Auftritt eines Bosses: Ein Sprungtor reißt auf, er tritt heraus ---------- */
    const tore = [];
    function auftritt(e) {
      const x = clamp(wx(e.x), -4.4, 4.4), z = clamp(wz(e.y), -5.9, 5.9); tore.push({ x, z, t: 0 }); wackeln(0.8); rot = Math.max(rot, 0.6); filmen(x, z, 1.35, 1.9, 0.12, 0.08); zeitlupe(0.8); druck(x, 0.5, z, 0.8, 0.045, 0.8);
      for (let i = 0; i < 4; i++) ringWelle(x, 0.06, z, 0.2, 1.6 + i * 0.8, 0.7, i % 2 ? '#FFFFFF' : FF, 1, i % 2 ? 'welle' : 'stoss').warte = i * 0.12;
      for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, p = neu('strich', x + Math.cos(a) * 2.2, zuf(0.1, 2), z + Math.sin(a) * 2.2, 0.35, 0.14, 0.05, i % 2 ? FF : '#FFFFFF', 1, 1); p.vx = -Math.cos(a) * 5.5; p.vz = -Math.sin(a) * 5.5; p.zug = 0.2; p.warte = zuf(0, 0.2); }
    }
    function torSchritt(rdt) {
      for (let i = tore.length - 1; i >= 0; i--) {
        const q = tore[i]; if (q.t < 1.5 || !game || !game.enemies.some(e => (e.type === 'segment' || e.def.wagons) && e.d < 1)) q.t += rdt; if (q.t > 2.1) { tore.splice(i, 1); continue; } const auf = clamp(q.t / 0.4, 0, 1), a = (1 - Math.pow(1 - auf, 3)) * clamp((2.1 - q.t) / 0.45, 0, 1), g = 2.9 * a, y = 0.85;
        bild.setz('schein', q.x, y, q.z, g * 1.7, g * 1.7, 0, FF[0], FF[1], FF[2], 0.75, 1, 0); bild.setz('schatten', q.x, y, q.z, g * 0.95, g * 0.95, 0, 0.03, 0, 0.05, 0.95, 0, 0); bild.setz('wirbel', q.x, y, q.z, g, g, uhr * 5, FF[0], FF[1], FF[2], 1, 1, 0); bild.setz('wirbel', q.x, y, q.z, g * 0.7, g * 0.7, -uhr * 8, 1, 0.85, 0.7, 0.8, 1, 0); bild.setz('stoss', q.x, y, q.z, g * 1.12, g * 1.12, 0, 1, 0.8, 0.7, 0.9, 1, 0); bild.setz('schein', q.x, 0.04, q.z, g * 1.9, g * 1.9, 0, FF[0], FF[1], FF[2], 0.8, 1, 1);
        for (let k = 0; k < 4; k++) { const w = Math.random() * TAU, r = g * 0.5, l = r * zuf(1.3, 1.9); strahlen.setz(q.x + Math.cos(w) * r, y + Math.sin(w) * r, q.z, q.x + Math.cos(w + zuf(-0.4, 0.4)) * l, Math.max(0.05, y + Math.sin(w) * l), q.z + zuf(-0.4, 0.4), 0.05, 0.02, 1, 0.75, 0.55, 1.2, 18, 1.8); }
      }
    }
    /* ---------- Das große Finale ----------
       a Boss birst · b Türme und Kern gehen an Bord · c der Schauplatz bricht · d der Kreuzer springt · ende Bericht. Alles in Sekunden echter Zeit. */
    let finale = null;
    Object.defineProperty(v, 'finaleDauer', { get: () => finale ? finale.ende : 0 }); Object.defineProperty(v, 'finaleZeit', { get: () => finale ? finale.t : 0 }); Object.defineProperty(v, 'befreit', { get: () => !!finale && finale.t > finale.d + 0.1 });
    function finaleBeginnt() {
      if (!voll() || !ort) return false; const q = leichen.find(q => q.finale && !q.geborsten); if (!q) return false; const a = Math.max(0.5, q.stufen + 0.1 - q.t);
      finale = { t: 0, a, b: a + 0.75, c: a + 2.4, d: a + 4.1, ende: a + 6.1, x: q.x, z: q.z, nr: 0, los: 0 }; film.t = 0; film.d = 99; film.x = q.x * 0.7; film.z = q.z * 0.7; film.zoom = K.z; film.kipp = film.dreh = 0; K.zz = 1; K.zox = K.zoz = 0; K.zu = false; v.setZug(null); v.setSelected(null); v.setAim(null); return true;
    }
    function finaleKamera(rdt) {
      const f = finale, k = 1 - Math.exp(-rdt * (f.t < f.a ? 5 : 1.9)), nah = f.t < f.a + 0.12, fern = f.t > f.c - 0.3, s = nah ? [clamp(f.x, -2.6, 2.6), clamp(f.z, -3.6, 3.6), 1.5, 0.14, -0.1] : fern ? [0, -0.3, 0.7, 0.13, 0.24] : [0, -0.6, 0.93, 0.08, 0.06];
      film.x += (s[0] - film.x) * k; film.z += (s[1] - film.z) * k; film.zoom += (s[2] - film.zoom) * k; film.kipp += (s[3] - film.kipp) * k; film.dreh += (s[4] - film.dreh) * k; return 1;
    }
    function kreuzerFinale(R) { // kommt über das Feld, nimmt alle auf, wendet und springt davon
      const f = finale, k = clamp((f.t - f.a + 0.2) / 1, 0, 1), e = k * k * (3 - 2 * k), s = f.t - f.d; R.position.lerp(tmpV.set(-0.5, 3.1, -1.9), e); R.rotation.z = 0.05 * Math.sin(uhr * 1.3) * e; R.rotation.y = lerp(R.rotation.y, 0.35, e);
      if (s > -0.5) { const u = clamp((s + 0.5) / 0.5, 0, 1); R.position.x -= 0.5 * u; R.position.y += 0.4 * u; } if (s > 0) { const u = s / 0.24, c = Math.cos(R.rotation.y), n = Math.sin(R.rotation.y); R.scale.set(0.88 * (1 + 5 * u), 0.88 * (1 - 0.7 * Math.min(1, u)), 0.88 * (1 - 0.7 * Math.min(1, u))); R.position.x += c * 16 * u * u; R.position.z -= n * 16 * u * u; R.visible = u < 1; }
    }
    // Lichtstrahl zieht einen Turm in den Hangar
    function anBord(m, X, Z, nr, gr) {
      const f = finale, n = game.towers.length + 1, k = clamp((f.t - f.b - 0.75 * nr / n) / 0.85, 0, 1), R = m.root, h = schiff.punkt('hangar'), hx = h.x, hy = h.y, hz = h.z; if (k >= 1) { if (R.visible) { R.visible = false; blitzen(hx, hy, hz, 0.25, 1.3, FA, 1); } return; }
      const e = k * k * (3 - 2 * k), y = lerp(0, hy, e), w = e * e; R.position.set(lerp(X, hx, w), y, lerp(Z, hz, w)); R.rotation.y = e * 2.4; R.scale.setScalar(gr * (1 - 0.72 * w)); if (k <= 0) { bild.setz('schatten', X, 0.012, Z, 1.3, 1.3, 0, 0, 0, 0.02, 0.42, 0, 1); return; }
      const a = Math.min(1, k * 6) * Math.min(1, (1 - k) * 5); strahlen.setz(hx, hy, hz, lerp(X, hx, w * 0.5), 0, lerp(Z, hz, w * 0.5), 0.08, 0.5, FA[0], FA[1], FA[2], 0.6 * a, 3, 0.4); bild.setz('welle', X, 0.05, Z, 1.5, 1.5, 0, FA[0], FA[1], FA[2], a, 1, 1); bild.setz('schein', R.position.x, y + 0.3, R.position.z, 1.2, 1.2, 0, FA[0], FA[1], FA[2], 0.5 * a, 1, 0); if (Math.random() < 0.3) { const p = neu('funke', X + zuf(-0.4, 0.4), 0.1, Z + zuf(-0.4, 0.4), 0.7, 0.1, 0.03, FA, 1, 1); p.vy = zuf(2, 4); }
    }
    function finaleSchritt(dt, rdt) {
      const f = finale; f.t += rdt; const x = f.x, z = f.z;
      if (f.los < 1 && f.t >= f.a) { // Der Boss zerreißt, die Schockwelle läuft über das Feld
        f.los = 1; wackeln(1); blitzen_(0.4); zeitlupe(0.7); druck(x, 0.5, z, 1.7, 0.07, 1.1); for (let i = 0; i < 6; i++) ringWelle(x, 0.07 + 0.01 * i, z, 0.4, 11 - i, 1.1 + 0.08 * i, i % 2 ? '#FFFFFF' : i % 4 ? '#FFC46B' : FF, 0.75 - 0.09 * i, i % 2 ? 'welle' : 'stoss').warte = i * 0.08;
        for (let i = 0; i < 60; i++) { const a = Math.random() * TAU, p = neu('strich', x, zuf(0.1, 0.6), z, zuf(0.7, 1.3), 0.2, 0.06, i % 3 ? '#FFC46B' : '#FFFFFF', 1, 1); p.vx = Math.cos(a) * zuf(5, 11); p.vz = Math.sin(a) * zuf(5, 11); p.vy = zuf(0, 3); p.brems = 1.2; p.zug = 0.16; }
      }
      const r = clamp((f.t - f.a - 0.15) / 1.4, 0, 1); if (r > 0) ort.riss(r, x, z); if (r > 0 && f.t < f.c && rdt > 0) { wackeln(0.03 + 0.05 * r); if (Math.random() < 0.3) { const p = neu('funke', zuf(-4, 4), 0.05, zuf(-5.4, 5.4), zuf(0.6, 1.2), 0.12, 0.03, '#FFE2B0', 1, 1); p.vy = zuf(0.8, 2); } }
      if (f.t >= f.c) { if (f.los < 2) { f.los = 2; wackeln(1); druck(0, 0.3, 0, 1.6, 0.05, 1); } ort.bruch(f.t - f.c, dt, fx); if (f.t < f.c + 1.6) wackeln(0.045); }
      if (f.t >= f.d && f.los < 3) { f.los = 3; const p = schiff.root.position; blitzen_(0.25); neu('platzer', p.x + 1, p.y, p.z, 0.4, 1, 6, '#CFF2FF', 1, 1); neu('stoss', p.x, p.y, p.z, 0.8, 0.5, 9, FA, 1, 1); druck(p.x, p.y, p.z, 1, 0.04, 0.8); const c = Math.cos(0.35), s = Math.sin(0.35); for (let i = 0; i < 30; i++) { const u = zuf(0, 7), q = neu('strich', p.x + c * u, p.y + zuf(-0.3, 0.3), p.z - s * u, zuf(0.4, 0.9), 0.3, 0.06, i % 2 ? '#FFFFFF' : FA, 1, 1); q.vx = c * 9; q.vz = -s * 9; q.zug = 0.2; } }
    }
    // Level ohne Boss: kurzes Feuerwerk über dem Feld
    function feuerwerk() {
      const F5 = [FA, F('#FFD166'), F('#FF7AB8'), F('#8FFFB4'), F('#C9A8FF')];
      for (let i = 0; i < 11; i++) { const x = zuf(-3.2, 3.2), z = zuf(-5, 3), y = zuf(1.6, 3.2), t0 = i * 0.15 + zuf(0, 0.08), f = F5[i % 5], n = Math.round(56 * STUFEN[stufe].p), s = neu('strich', x, 0, z, 0.42, 0.34, 0.14, f, 1, 1); s.vy = y / 0.42; s.zug = 0.12; s.warte = t0; const b = neu('schein', x, y, z, 0.55, 1, 4.6, f, 1, 1); b.warte = t0 + 0.4; const c = neu('platzer', x, y, z, 0.3, 0.6, 2.6, '#FFFFFF', 1, 1); c.warte = t0 + 0.4;
        for (let k = 0; k < n; k++) { const a = k / n * TAU, e = zuf(-0.9, 0.9), c = Math.sqrt(1 - e * e), v0 = k % 2 ? zuf(4.6, 5.4) : zuf(2.4, 3.4), p = neu(k % 3 ? 'funke' : 'glanz', x, y, z, zuf(0.9, 1.4), k % 3 ? 0.36 : 0.75, 0.12, k % 5 ? f : '#FFFFFF', 1, 1); p.vx = Math.cos(a) * c * v0; p.vz = Math.sin(a) * c * v0; p.vy = e * v0; p.brems = 1.7; p.schwer = 1.3; p.warte = t0 + 0.42; } }
    }

    // Geschoss vom Kreuzer zum Feld (nur Bild, gewirkt hat die Kraft schon)
    const salven = []; function salve(teil, x, y, z, f) { if (!schiff) return; const p = schiff.punkt(teil); salven.push({ x0: p.x, y0: p.y, z0: p.z, x, y, z, f, t: 0 }); }
    function salvenSchritt(dt) { for (let i = salven.length - 1; i >= 0; i--) { const q = salven[i]; q.t += dt / 0.28; if (q.t >= 1) { ringWelle(q.x, 0.06, q.z, 0.3, 1.9, 0.5, q.f, 1); blitzen(q.x, q.y, q.z, 0.35, 2.4, q.f, 1); salven.splice(i, 1); continue; } const a = Math.max(0, q.t - 0.28), x = lerp(q.x0, q.x, q.t), y = lerp(q.y0, q.y, q.t) + 2.2 * Math.sin(q.t * Math.PI), z = lerp(q.z0, q.z, q.t); strahlen.setz(lerp(q.x0, q.x, a), lerp(q.y0, q.y, a) + 2.2 * Math.sin(a * Math.PI), lerp(q.z0, q.z, a), x, y, z, 0.02, 0.24, q.f[0], q.f[1], q.f[2], 1.5, 5, 1.6); bild.setz('schein', x, y, z, 1.5, 1.5, 0, q.f[0], q.f[1], q.f[2], 1, 1, 0); bild.setz('wirbel', x, y, z, 0.8, 0.8, uhr * 20, 1, 1, 1, 0.9, 1, 0); } }
    const saeulen = [];
    function saeulenSchritt(dt) { for (let i = saeulen.length - 1; i >= 0; i--) { const q = saeulen[i]; q.t += dt; const u = q.t / 0.75; if (u > 1) { saeulen.splice(i, 1); continue; } const b = q.r * 0.75 * (1 - u) * (u < 0.12 ? u / 0.12 : 1), p = schiff && schiff.punkt('bug'), x0 = p ? p.x : q.x, y0 = p ? p.y : 12, z0 = p ? p.z : q.z; strahlen.setz(x0, y0, z0, q.x, 0, q.z, b * 0.45, b, FA[0], FA[1], FA[2], 1.6, 3, 1.8); strahlen.setz(x0, y0, z0, q.x, 0, q.z, b * 0.12, b * 0.3, 1, 1, 1, 1.5, 6, 1.5); for (let k = 0; k < 4; k++) { const w = (u * 1.6 + k / 4) % 1, g = b * 3.4; bild.setz('reif', lerp(x0, q.x, w), lerp(y0, 0, w), lerp(z0, q.z, w), g, g, 0, FA[0], FA[1], FA[2], (1 - u) * 0.8, 1, 0); } bild.setz('schein', q.x, 0.3, q.z, b * 7, b * 7, 0, FA[0], FA[1], FA[2], 1 - u, 1, 0); } }
    let geist = null, zug = null, wahl = null, wahlNeu = 0, wahlT = 0, ziel = null, hilfen = false, hilfeA = 0;
    // Lacke und Schmuck haben sich geändert: Vorschaumodelle neu bauen
    v.optikSetzen = o => { if (TD.TOWER_ORDER.every(k => (v.optik[k] || 0) === (o[k] || 0))) return; v.optik = Object.assign({}, o); for (const k in geister) { spiel.remove(geister[k].root); delete geister[k]; } };
    const geister = {}, ZUGF = { bauen: '#5FFFA8', versetzen: '#7FE9FF' };
    function geistModell(kind, lvl, branch) {
      const k = kind + (lvl || 1) + (branch || ''); if (geister[k]) return geister[k]; const m = Modelle.tower(kind, lvl || 1, branch || null, v.optik[kind] || 0); m.root.visible = false; spiel.add(m.root); m.mat.transparent = true; return geister[k] = m;
    }
    /* Was gerade am Finger hängt: { kind, lvl, branch, quelle: Turm | null, fx, fy: Punkt des Fingers, x, y: gültiger Platz dafür oder null,
       art, grund, titan, range, bund: [{ id, tower }], weg: über der Leiste }.
       Der Turm folgt dem Finger fast sofort (f). Je näher er der Feldmitte kommt, desto mehr zieht sie ihn an (o), stetig und ohne Sprung.
       Zielfeld und Reichweite gleiten von Feld zu Feld (tx, tz). */
    v.setZug = function (z) {
      const nr = z && z.kind + (z.lvl || 1) + (z.branch || ''); if (geist && (!z || z.quelle !== geist.quelle || geist.nr !== nr)) { geist.m.root.visible = false; if (!z && zug) wurf = { t: zug.quelle, x: geist.x, y: geist.y, z: geist.z, uhr }; geist = null; }
      zug = z || null; hilfen = z ? z.kind : false; if (!z) { ringGeist.mesh.visible = false; zugSeile.length = 0; return; }
      if (!geist) { const X = wx(z.fx), Z = wz(z.fy), q = z.quelle, x = q ? wx(q.x) : X, zz = q ? wz(q.y) : Z; geist = { m: geistModell(z.kind, z.lvl, z.branch), nr, quelle: q, fx: x, fz: zz, ox: 0, oz: 0, x, z: zz, y: q ? 0 : 0.6, g: q ? 1 : 0.3, vx: 0, vz: 0, r: (z.range || 1.5) * 0.5, da: 0, f: new T.Color(ZUGF[z.art] || '#7FE9FF') }; }
    };
    const zugSeile = [];
    v.geistOrt = () => geist && { x: geist.x + (TD.COLS - 1) / 2, y: geist.z + (TD.ROWS - 1) / 2 }; // für Tests
        v.deckel = 0; v.setSelected = function (t, neuR) { if (t !== wahl) wahlT = 0; wahl = t || null; wahlNeu = neuR || 0; if (!t) { ringWahl.mesh.visible = false; ringNeu.mesh.visible = false; } };
    v.setAim = function (a) { ziel = a ? { id: a.id, x: a.x, y: a.y, r: a.r || 1.3, x2: a.x2, y2: a.y2 } : null; if (!a) ringZiel.mesh.visible = false; };
    v.setWeg = function (an) { wegZeigen = !!an; }; let wegZeigen = false;
    let vorJet = null; function geisterjet() { if (!vorJet) { vorJet = Modelle.hero('falke'); vorJet.mat.transparent = true; spiel.add(vorJet.root); } return vorJet; }
    function vorschau(rdt) {
      if (vorJet) vorJet.root.visible = false;
      hilfeA = lerp(hilfeA, hilfen ? 1 : 0, Math.min(1, rdt * 9));
      Welten.felderSetzen(geo, game.towers); Welten.bau.value = lerp(Welten.bau.value, hilfen ? 0.95 : !game || finale ? 0 : game.state === 'bereit' ? 0.8 : 0.34, 1 - Math.exp(-rdt * 9));
      const zf = Welten.zielF.value; zf.z = lerp(zf.z, zug && geist && zug.x != null && !zug.weg ? 1 : 0, 1 - Math.exp(-rdt * 16));
      if (zug && geist) {
        const g = geist, m = g.m, da = zug.x != null && !zug.weg, FX = wx(zug.fx), FZ = wz(zug.fy), kf = 1 - Math.exp(-rdt * 38), kp = 1 - Math.exp(-rdt * 15), x0 = g.x, z0 = g.z, titan = zug.art === 'titan', gut = !!zug.art && !zug.grund;
        g.fx = lerp(g.fx, FX, kf); g.fz = lerp(g.fz, FZ, kf); if (da) { const X = wx(zug.x), Z = wz(zug.y), l = Math.hypot(X - g.fx, Z - g.fz), s = clamp(l / 0.5, 0, 1), k = 0.7 * (1 - s * s * (3 - 2 * s)), e = g.tx == null ? 1 : 1 - Math.exp(-rdt * 18); g.ox = (X - g.fx) * k; g.oz = (Z - g.fz) * k; g.tx = lerp(g.tx == null ? X : g.tx, X, e); g.tz = lerp(g.tz == null ? Z : g.tz, Z, e); } else { const e = Math.exp(-rdt * 20); g.ox *= e; g.oz *= e; } let px = 0, pz = 0; for (const q of zugSeile) if (q.da) { px += (wx(q.t.x) - g.x) * 0.045 * q.span; pz += (wz(q.t.y) - g.z) * 0.045 * q.span; } // Seile ziehen leicht
        g.px = lerp(g.px || 0, px, kp); g.pz = lerp(g.pz || 0, pz, kp); g.x = g.fx + g.ox + g.px; g.z = g.fz + g.oz + g.pz; g.y = lerp(g.y, (titan ? 1.15 : 0.62) + 0.04 * Math.sin(uhr * 5), 1 - Math.exp(-rdt * 13)); g.g = lerp(g.g, zug.weg ? 0.55 : 1, 1 - Math.exp(-rdt * 14)); g.vx = lerp(g.vx, (g.x - x0) / Math.max(rdt, 0.008), 1 - Math.exp(-rdt * 16)); g.vz = lerp(g.vz, (g.z - z0) / Math.max(rdt, 0.008), 1 - Math.exp(-rdt * 16));
        g.f.lerp(tmpC.set(zug.weg ? '#FFD66B' : titan ? TD.TITANEN[zug.titan].farbe : gut ? ZUGF[zug.art] || '#7FE9FF' : zug.grund === 'energie' ? '#FFB547' : '#FF4A5A'), 1 - Math.exp(-rdt * 14)); const c = [g.f.r, g.f.g, g.f.b], gt = TD.TITANEN[zug.kind] ? TG : GT;
        m.root.visible = true; m.root.position.set(g.x, g.y, g.z); m.root.rotation.set(clamp(g.vz * 0.045, -0.42, 0.42), 0, clamp(-g.vx * 0.045, -0.42, 0.42)); m.root.scale.setScalar(gt * g.g); m.update(null, 0, uhr); g.rot = lerp(g.rot || 0, da && !gut && zug.grund !== 'energie' ? 0.5 : 0, kp); m.mat.uniforms.uTint.value.set(c[0], c[1], c[2], g.rot); m.mat.uniforms.uAlpha.value = 1;
        g.da = lerp(g.da, da ? 1 : 0, 1 - Math.exp(-rdt * 12)); g.r = lerp(g.r, zug.range && zug.range < 50 ? zug.range : 0.8, 1 - Math.exp(-rdt * 12)); const a = g.da, u = (uhr * 1.1) % 1;
        const TX = g.tx == null ? g.x : g.tx, TZ = g.tz == null ? g.z : g.tz; zf.x = TX; zf.y = TZ; Welten.zielC.value.set(c[0], c[1], c[2]);
        bild.setz('schatten', g.x, 0.02, g.z, 1.25, 1.25, 0, 0, 0, 0.02, 0.45, 0, 1); strahlen.setz(TX, 0, TZ, g.x, g.y, g.z, 0.05, 0.3, c[0], c[1], c[2], 0.75 * Math.max(a, 0.25), 5, 0.6);
        bild.setz('schein', TX, 0.03, TZ, 1.9, 1.9, 0, c[0], c[1], c[2], 0.4 * a, 1, 1); bild.setz('stoss', TX, 0.046, TZ, 0.9 + 0.7 * u, 0.9 + 0.7 * u, 0, c[0], c[1], c[2], a * (1 - u) * 0.6, 1, 1);
        if (a > 0.02 && zug.range && zug.range < 50) ringGeist.setz(TX, 0.045, TZ, g.r, g.f, a); else ringGeist.mesh.visible = false;
        if (titan) { const X = wx(zug.x), Z = wz(zug.y), k = (uhr * 1.6) % 1; bild.setz('wirbel', X, 0.05, Z, 2.4, 2.4, uhr * 4, c[0], c[1], c[2], 0.9, 1, 1); bild.setz('stoss', X, 0.05, Z, 3 * (1 - k), 3 * (1 - k), 0, c[0], c[1], c[2], k, 1, 1); bild.setz('schein', X, 0.7, Z, 2.6, 2.6, 0, c[0], c[1], c[2], 0.55 + 0.25 * Math.sin(uhr * 9), 1, 0); }
        // Seile zu möglichen Partnern: spannen sich, rasten mit einem Funken ein, lösen sich weich
        for (const q of zugSeile) q.da = false; if (da && !titan) for (const b of zug.bund || []) { let q = zugSeile.find(o => o.t === b.tower); if (!q) zugSeile.push(q = { t: b.tower, span: 0, v: 0, zu: false }); q.da = true; q.id = b.id; }
        const h = Math.min(rdt, 0.03); for (let i = zugSeile.length - 1; i >= 0; i--) {
          const q = zugSeile[i], f = TD.bund(q.id).farbe, c = F(f), X = wx(q.t.x), Z = wz(q.t.y), SEILH = fussVon(q.t).h; q.v += (((q.da ? 1 : 0) - q.span) * 230 - q.v * (q.da ? 15 : 30)) * h; q.span = clamp(q.span + q.v * h, 0, 1.25); if (!q.da) { q.zu = false; if (q.span < 0.03) { zugSeile.splice(i, 1); continue; } }
          if (q.da && !q.zu && q.span > 0.96) { q.zu = true; blitzen(X, SEILH, Z, 0.25, 1.4, f, 1); funken(X, SEILH, Z, 9, 3, f, 0.1); funken(g.x, SEILH + 0.2, g.z, 5, 2.4, f, 0.09); ringWelle(X, 0.05, Z, 0.2, 0.85, 0.32, f, 1); if (v.beimRasten) v.beimRasten(); }
          seil(X, SEILH, Z, g.x, g.y + 0.55, g.z, c, q.span, 1, q.t.id); bild.setz('welle', X, 0.048, Z, 1.25, 1.25, 0, c[0], c[1], c[2], Math.min(1, q.span) * 0.9, 1, 1);
        }
        if (!titan && !zug.weg) for (const t of game.towers) { if (t === zug.quelle || TD.TITANEN[t.kind]) continue; const id = TD.comboVon(zug.kind, t.kind); if (!id || t.links.length >= 2 && !zugSeile.some(q => q.t === t)) continue; const c = F(TD.COMBOS[id].farbe), p = hilfeA * (0.55 + 0.25 * Math.sin(uhr * 4 + t.id)); bild.setz('reif', wx(t.x), 0.04, wz(t.y), 1.5, 1.5, 0, c[0], c[1], c[2], p, 1, 1); } // passende Partner glimmen in der Farbe der Verbindung
      }
      if (wahl) {
        wahlT += rdt; const e = 1 - Math.pow(1 - Math.min(1, wahlT / 0.22), 3), X = wx(wahl.x), Z = wz(wahl.y), r = (wahl.stats && wahl.stats.range) || 1.5, g = 1.1 + 0.03 * Math.sin(uhr * 4), h = wahl.owner ? HB : HA, c = wahl.owner ? FB : FA; ringWahl.setz(X, 0.04, Z, r * (0.6 + 0.4 * e), h, e);
        if (wahlNeu && Math.abs(wahlNeu - r) > 0.01) { ringNeu.setz(X, 0.043, Z, wahlNeu, '#FFD66B', e, true, 0.35); ringNeu.mesh.material.uniforms.zeit.value = uhr; } else ringNeu.mesh.visible = false; bild.setz('welle', X, 0.032, Z, g * 1.1, g * 1.1, 0, c[0], c[1], c[2], e, 1, 1);
      }
      if (ziel && ziel.x2 != null) { // Überflug: Bombenteppich entlang der Linie
        const A = game.kraefte.ueberflug || TD.ABILITIES.ueberflug; let dx = ziel.x2 - ziel.x, dy = ziel.y2 - ziel.y, l = Math.hypot(dx, dy), sx = ziel.x, sy = ziel.y; if (l < 0.6) { dx = 0; dy = -1; sy += A.len / 2; l = 1; } dx /= l; dy /= l;
        for (let d = 0, i = 0; d <= A.len; d += A.abstand, i++) { const p = 0.55 + 0.45 * Math.sin(uhr * 9 - i * 0.7); bild.setz('welle', wx(sx + dx * d), 0.05, wz(sy + dy * d), A.r * 1.7, A.r * 1.7, 0, 1, 0.75, 0.3, 0.55 * p, 1, 1); bild.setz('schein', wx(sx + dx * d), 0.045, wz(sy + dy * d), A.r * 2, A.r * 2, 0, 1, 0.6, 0.2, 0.3 * p, 1, 1); }
        { const h = geisterjet(), u = (uhr * 0.55) % 1, d = -1 + (A.len + 2) * u; h.root.visible = true; h.root.position.set(wx(sx + dx * d), 1.1, wz(sy + dy * d)); h.root.rotation.set(0, -Math.atan2(dy, dx), 0); h.root.scale.setScalar(1.2); h.mat.uniforms.uAlpha.value = 0.7 * Math.sin(u * Math.PI); }
        strahlen.setz(wx(sx - dx), 0.1, wz(sy - dy), wx(sx + dx * (A.len + 0.6)), 0.1, wz(sy + dy * (A.len + 0.6)), 0.03, 0.03, 1, 0.85, 0.5, 1, 8, 1); ringZiel.mesh.visible = false;
      } else if (ziel && ziel.id === 'zeitriss') { // wirkt überall: Zeitwellen über dem ganzen Feld
        ringZiel.mesh.visible = false; for (let i = 0; i < 3; i++) { const u = (uhr * 0.45 + i / 3) % 1, g = 1 + u * 13; bild.setz('stoss', 0, 0.06, 0, g, g, 0, EIS[0], EIS[1], EIS[2], (1 - u) * 0.9, 1, 1); } bild.setz('feld', 0, 0.06, 0, 5.4, 5.4, uhr * 0.8, EIS[0], EIS[1], EIS[2], 0.8, 1, 1);
        strahlen.setz(0, 0.08, 0, 2 * Math.sin(uhr * 2.2), 0.08, -2 * Math.cos(uhr * 2.2), 0.04, 0.04, EIS[0], EIS[1], EIS[2], 1.2, 8, 1);
        for (const e of game.enemies) if (!e.dead) bild.setz('reif', wx(e.x), 0.06, wz(e.y), e.r * 3.6, e.r * 3.6, 0, EIS[0], EIS[1], EIS[2], 0.9, 1, 1);
      } else if (ziel && ziel.id === 'kuppel') { // schützt den Kern
        ringZiel.mesh.visible = false; const p = kern.root.position; for (let i = 0; i < 4; i++) { const h = 0.12 + i * 0.36, g = 2.5 * Math.sqrt(Math.max(0.05, 1 - (h / 1.3) * (h / 1.3))); bild.setz('welle', p.x, h, p.z, g, g, 0, KUPPEL[0], KUPPEL[1], KUPPEL[2], 0.55 + 0.4 * Math.sin(uhr * 5 - i), 1, 1); } bild.setz('schein', p.x, 0.5, p.z, 3.2, 3.2, 0, KUPPEL[0], KUPPEL[1], KUPPEL[2], 0.5, 1, 0); if (schiff) { const s = schiff.punkt('kuppel'); strahlen.setz(s.x, s.y, s.z, p.x, 1.2, p.z, 0.02, 0.05, KUPPEL[0], KUPPEL[1], KUPPEL[2], 0.8, 10, 1); }
      } else if (ziel && (ziel.id === 'ionen' || ziel.id === 'schub' || ziel.id === 'drohnen')) {
        const X = wx(ziel.x), Z = wz(ziel.y), c = ziel.id === 'ionen' ? ION : ziel.id === 'schub' ? VIOLETT : DROHNE, r = ziel.r; ringZiel.setz(X, 0.05, Z, r, ziel.id === 'ionen' ? '#8FD8FF' : ziel.id === 'schub' ? '#B78CFF' : '#8FFFB4', 1, false, 1.2);
        if (ziel.id === 'ionen') { for (let i = 0; i < 5; i++) { const a = i * 1.257 + Math.floor(uhr * 7 + i) * 0.7, x = X + Math.cos(a) * r * 0.75, z = Z + Math.sin(a) * r * 0.75; bild.setz('blitz', x, 0.35, z, 0.34, 0.34, 0, c[0], c[1], c[2], 0.95, 0.6, 0); strahlen.setz(X, 0.9, Z, x, 0.1, z, 0.02, 0.05, c[0], c[1], c[2], 0.8, 14, 1.4); } }
        else if (ziel.id === 'schub') { for (let i = 0; i < 3; i++) { const u = (uhr * 0.9 + i / 3) % 1; bild.setz('stoss', X, 0.06, Z, r * 2 * u, r * 2 * u, 0, c[0], c[1], c[2], 1 - u, 1, 1); } for (const e of game.enemies) if (!e.dead && TD.dist2(e.x, e.y, ziel.x, ziel.y) < r * r) for (let i = 0; i < 3; i++) { const u = (uhr * 1.3 + i / 3) % 1, d = 0.3 + u * 1.1; bild.setz('winkel', wx(e.x) - Math.cos(e.a) * d, 0.09, wz(e.y) - Math.sin(e.a) * d, 0.32, 0.32, Math.PI - e.a, 1, 0.85, 1, Math.sin(u * Math.PI), 1, 1); } }
        else for (let i = 0; i < 3; i++) { const a = uhr * 1.9 + i * TAU / 3, x = X + Math.cos(a) * r * 0.72, z = Z + Math.sin(a) * r * 0.72; bild.setz('schein', x, 0.9, z, 0.6, 0.6, 0, c[0], c[1], c[2], 0.9, 1, 0); bild.setz('reif', x, 0.9, z, 0.26, 0.26, 0, 1, 1, 1, 1, 0.6, 0); strahlen.setz(x, 0.9, z, X, 0.1, Z, 0.02, 0.03, c[0], c[1], c[2], 0.5, 12, 1); }
        if (schiff) { const p = schiff.punkt(TD.ABILITIES[ziel.id].teil); strahlen.setz(p.x, p.y, p.z, X, 0, Z, 0.02, 0.045, c[0], c[1], c[2], 0.6, 10, 1); } bild.setz('feld', X, 0.055, Z, r * 1.7, r * 1.7, uhr * 2, c[0], c[1], c[2], 0.8, 1, 1);
      } else if (ziel) { const X = wx(ziel.x), Z = wz(ziel.y), loch = ziel.id === 'loch'; ringZiel.setz(X, 0.05, Z, ziel.r, loch ? '#C9A8FF' : '#FFFFFF', 1, false, 1.2);
        if (loch) { const g = ziel.r * 1.9; bild.setz('wirbel', X, 0.07, Z, g, g, uhr * 4, 0.7, 0.45, 1, 0.75, 1, 1); for (let i = 0; i < 8; i++) { const u = (uhr * 0.7 + i / 8) % 1, w = i * 0.785 + u, d = ziel.r * (1 - u); bild.setz('winkel', X + Math.cos(w) * d, 0.08, Z + Math.sin(w) * d, 0.24, 0.24, Math.PI - w, 0.85, 0.7, 1, Math.min(1, u * 4) * (1 - u * 0.5), 1, 1); } }
        else if (schiff) { const p = schiff.punkt('bug'), u = (uhr * 0.8) % 1; strahlen.setz(p.x, p.y, p.z, X, 0, Z, 0.02, 0.045, FA[0], FA[1], FA[2], 0.75, 10, 1); bild.setz('schein', lerp(p.x, X, u), lerp(p.y, 0, u), lerp(p.z, Z, u), 0.7, 0.7, 0, FA[0], FA[1], FA[2], 1, 1, 0); } bild.setz('feld', X, 0.055, Z, ziel.r * 1.7, ziel.r * 1.7, uhr * 2, 1, 1, 1, 0.8, 1, 1); bild.setz('plus', X, 0.056, Z, 0.4, 0.4, 0, 1, 1, 1, 0.9, 1, 1); }
    }

    /* ---------- Kamera ---------- */
    const K = { r: new T.Vector3(1, 0, 0), u: new T.Vector3(), f: new T.Vector3(), soll: [0, 0, 0, 0], ist: [0, 0, 0, 0], neu: true, z: 1, zz: 1, ox: 0, oz: 0, zox: 0, zoz: 0, D: 30, sinN: 0.85, W: 1, H: 1, L: 0, T: 0, intro: 0, px: 1, gx: 0, gy: 0, vx: 0, vy: 0, zu: false, lauf: 0, ph: 1.2, steil: 0 };
    let brettPunkte = [], muenze = null; const muenzPos = new T.Vector3();
    v.setInsets = function (t, r, b, l) { K.soll = [t || 0, r || 0, b || 0, l || 0]; if (K.neu) K.ist = K.soll.slice(); };
    v.setCoinTarget = function (x, y) { muenze = x == null ? null : { x, y }; };
    v.resize = function () {
      zwang = true; const b = canvas.getBoundingClientRect(); K.L = b.left; K.T = b.top; K.W = Math.max(1, Math.round(b.width || root.innerWidth)); K.H = Math.max(1, Math.round(b.height || root.innerHeight));
      renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, STUFEN[stufe].pr)); renderer.setSize(K.W, K.H, false); const s = STUFEN[stufe], p = renderer.getPixelRatio(); post.groesse(K.W * p, K.H * p, s.aa, s.l); if (bOrt && bOrt.quer) halleDrehen();
    };
    /* Größter Ausschnitt, in dem alle Punkte liegen: je Bildkante eine Grenze, Abstand und Versatz fallen direkt heraus.
       th, tv = halbe Bildbreite/-höhe je Einheit Entfernung. Schreibt die Kameraposition nach aus. */
    function einpassen(pts, r, u, f, th, tv, aus) {
      let A1 = 1e9, A2 = 1e9, B1 = 1e9, B2 = 1e9;
      for (const p of pts) { const a = p.dot(r), c = p.dot(u), z = p.dot(f); A1 = Math.min(A1, th * z - a); A2 = Math.min(A2, th * z + a); B1 = Math.min(B1, tv * z - c); B2 = Math.min(B2, tv * z + c); }
      return aus.set(0, 0, 0).addScaledVector(r, (A2 - A1) / 2).addScaledVector(u, (B2 - B1) / 2).addScaledVector(f, Math.min((A1 + A2) / (2 * th), (B1 + B2) / (2 * tv)));
    }
    // Das schwebende Feld darf an den äußersten Ecken etwas überstehen, sonst würden alle Felder kleiner
    const gedreht = [0, 1, 2, 3, 4, 5].map(() => new T.Vector3());
    function drehPunkte(a, f) { const c = Math.cos(a * f), s = Math.sin(a * f); for (let i = 0; i < 6; i++) { const p = brettPunkte[i]; gedreht[i].set(p.x * c + p.z * s, p.y, p.z * c - p.x * s); } return gedreht; }
    /* Filmmoment: Die Kamera fährt kurz an eine Stelle heran. Ein Tipp bricht ab, beim Bauen und Zielen gibt es keinen. */
    const film = { t: 9, d: 1, x: 0, z: 0, zoom: 1, kipp: 0, dreh: 0 };
    function filmen(x, z, zoom, dauer, kipp, dreh) { if (!voll() || K.zu || geist || ziel || K.zz > 1.3 || (film.t < film.d && film.zoom > zoom)) return; film.t = 0; film.d = dauer; film.x = clamp(x, -3, 3); film.z = clamp(z, -4.4, 4.4); film.zoom = zoom; film.kipp = kipp || 0; film.dreh = dreh || 0; }
    function filmSchritt(rdt) { if (film.t >= film.d) return 0; if (geist || ziel) v.filmAus(); film.t += rdt; const u = clamp(film.t / 0.3, 0, 1), w = clamp((film.d - film.t) / 0.38, 0, 1), k = Math.min(u, w); return k * k * (3 - 2 * k); }
    v.filmAus = function () { if (film.t < film.d) { const w = clamp(film.t / 0.3, 0, 1) * 0.38; film.t = Math.max(film.t, film.d - w); if (lupe > 0.12) lupe = 0.12; } };
    function kamera(rdt) {
      const menu = szene === 'menu', W = K.W, H = K.H;
      if (K.neu) { K.ist = K.soll.slice(); K.neu = false; } else { const k = 1 - Math.exp(-rdt * 9); for (let i = 0; i < 4; i++) { K.ist[i] += (K.soll[i] - K.ist[i]) * k; if (Math.abs(K.ist[i] - K.soll[i]) < 0.3) K.ist[i] = K.soll[i]; } }
      const b = K.ist[2];
      const x0 = Math.min(K.ist[3], W - 80), x1 = Math.max(W - K.ist[1], x0 + 80), oben = Math.min(K.ist[0], H - 80), y1 = Math.max(H - b, oben + 80), rw = x1 - x0;
      const y0 = oben + (menu ? 0 : clamp(((y1 - oben) / rw - 1.12) * 0.55 * rw, 0, 0.1 * H)), rh = y1 - y0; // übrige Höhe gehört dem Himmel mit dem Kreuzer
      const quer = clamp((rw / rh - 1) / 0.6, 0, 1), still = ruhig || v.effekte === 'ruhig', B = menu ? blickJetzt(still) : null, fov = menu ? B.fov : lerp(38, 34, quer);
      // Schweben: Die Kamera gleitet um das Feld und bleibt beim Bauen, Zielen und Wischen sofort stehen. Zum Bauen schaut sie steiler, damit jedes Feld gut zu treffen ist.
      const ruhe = still || geist || ziel || wahl || K.zu || !game;
      K.lauf = ruhe ? Math.max(0, K.lauf - rdt * 6) : Math.min(game.state === 'welle' ? 1 : 0.75, K.lauf + rdt * 0.5); K.ph += rdt * K.lauf; K.steil = 0.5;
      const weit = still ? 0 : lerp(1, 0.55, quer), sGier = weit * 0.15 * Math.sin(K.ph * 0.36), sNick = weit * 0.045 * Math.sin(K.ph * 0.23 + 0.6);
      K.a = null; const gier = menu ? B.gier : sGier;
      K.intro = ruhig ? 0 : Math.max(0, K.intro - rdt / 1.1); const ei = K.intro * K.intro * K.intro;
      const nick = (menu ? B.nick : lerp(lerp(43 + 2 * clamp((rh / rw - 1.12) / 0.3, 0, 1), 42, quer), lerp(53, 48, quer), K.steil)) * GRAD - ei * 0.2 + (menu ? 0 : sNick);
      const cn = Math.cos(nick), sn = Math.sin(nick), cg = Math.cos(gier), sg = Math.sin(gier), th0 = Math.tan(fov * GRAD / 2), c = kam.position;
      K.f.set(-sg * cn, -sn, -cg * cn); K.r.set(cg, 0, -sg); K.u.crossVectors(K.r, K.f); K.sinN = sn;
      einpassen(menu ? B.p : drehPunkte(sGier, lerp(0.62, 1, quer)), K.r, K.u, K.f, th0 * rw / H, th0 * rh / H, c);
      const D = K.D = c.y / sn; // Entfernung bis zur Brettebene
      if (menu) { // Menüwelt: Fahrt zwischen zwei Blicken
        const P = flugSchritt(rdt, { c, gier, nick, fov }), cn = Math.cos(P.nick), sn = Math.sin(P.nick); c.copy(P.c); K.f.set(-Math.sin(P.gier) * cn, -sn, -Math.cos(P.gier) * cn); K.r.set(Math.cos(P.gier), 0, -Math.sin(P.gier)); K.u.crossVectors(K.r, K.f); K.sinN = sn;
        kam.fov = P.fov; kam.aspect = W / H; kam.near = bOrt ? 0.25 : Math.max(0.3, D * 0.2); kam.far = bOrt ? 170 : D + 90; kam.setViewOffset(W, H, W / 2 - (x0 + x1) / 2, H / 2 - (y0 + y1) / 2, W, H); kam.quaternion.setFromEuler(tmpE.set(-P.nick, P.gier, 0, 'YXZ')); kam.updateMatrixWorld(true); K.blick = P; return;
      }
      {
        const k = 1 - Math.exp(-rdt * 20); K.z += (K.zz - K.z) * k; K.ox += (K.zox - K.ox) * k; K.oz += (K.zoz - K.oz) * k; if (Math.abs(K.z - K.zz) < 0.001) K.z = K.zz;
        c.addScaledVector(K.f, D - D / K.z - ei * D * 0.16); c.x += K.ox; c.z += K.oz;
      }
      K.px = H / (2 * th0 * D); // Bildpunkte je Welteinheit bei Zoom 1
      if (!menu) { // 3D-Schwenk: Das Feld kippt mit dem Finger um seine Mitte und federt danach weich zurück
        if (ruhig || v.effekte === 'ruhig') K.gx = K.gy = K.vx = K.vy = 0;
        else {
          for (let n = Math.max(1, Math.ceil(rdt / 0.012)), h = rdt / n; n-- > 0;) { const s = K.zu ? 0 : 46, b = K.zu ? 9 : 7.2; K.vx += (-s * K.gx - b * K.vx) * h; K.vy += (-s * K.gy - b * K.vy) * h; if (!K.zu) { K.gx += K.vx * h; K.gy += K.vy * h; } }
          const m = finale ? finaleKamera(rdt) : filmSchritt(rdt), alt = K.D / K.z, e = alt / (1 + (film.zoom - 1) * m), nah = m * (finale ? 0.8 : film.zoom > 1.35 ? 0.88 : 0.62), zx = lerp(c.x + K.f.x * alt, film.x, nah), zy = c.y + K.f.y * alt, zz = lerp(c.z + K.f.z * alt, film.z, nah), a = gier + 0.34 * Math.tanh(K.gx / 0.34) + film.dreh * m, q = clamp(nick + 0.2 * Math.tanh(K.gy / 0.2) - film.kipp * m, 0.5, 1.35);
          K.a = a; K.n = q; K.f.set(-Math.sin(a) * Math.cos(q), -Math.sin(q), -Math.cos(a) * Math.cos(q)); K.r.set(Math.cos(a), 0, -Math.sin(a)); K.u.crossVectors(K.r, K.f); K.sinN = Math.sin(q); c.set(zx, zy, zz).addScaledVector(K.f, -e);
        }
      }
      if (beben > 0) { beben = Math.max(0, beben - rdt * 1.9); const s = beben * beben * 0.16; c.addScaledVector(K.r, Math.sin(uhr * 61) * s).addScaledVector(K.u, Math.sin(uhr * 73 + 1) * s); }
      kam.fov = fov; kam.aspect = W / H; kam.near = Math.max(0.5, D * 0.35 / K.z); kam.far = D + 90;
      // Deckt die Turmkarte den gewählten Turm zu, rückt das ganze Bild weich nach oben
      { let z = 0; if (wahl && v.deckel > 0 && !geist && !ziel) { const e = tmpV.set(wx(wahl.x) - c.x, 0.1 - c.y, wz(wahl.y) - c.z), t = e.dot(K.f); z = Math.max(0, (y0 + y1) / 2 - e.dot(K.u) / t * H / (2 * Math.tan(fov * GRAD / 2)) + 46 - (H - v.deckel)); } K.hub = K.hub || 0; K.hub += (z - K.hub) * (1 - Math.exp(-rdt * 9)); if (Math.abs(z - K.hub) < 0.2) K.hub = z; }
      kam.setViewOffset(W, H, W / 2 - (x0 + x1) / 2, H / 2 - (y0 + y1) / 2 + K.hub, W, H); // Fluchtpunkt in die Mitte des freien Bereichs
      kam.quaternion.setFromEuler(tmpE.set(-(K.a == null ? nick : K.n), K.a == null ? gier : K.a, 0, 'YXZ')); kam.updateMatrixWorld(true);
    }
    /* ---------- Menüwelt: Orte des Kreuzers und die Kamerafahrten dazwischen ----------
       bOrt = Basis-Ort oder null (dann steht ein Kampffeld auf der Bühne). Ein Ortswechsel fliegt erst ins Licht, tauscht dort und fliegt wieder heraus. */
    const basis = {}, TORLICHT = { gold: [1, 0.86, 0.62], wolke: [0.86, 0.94, 1], nacht: [0.02, 0.03, 0.08] }; let bOrt = null, bName = '', bO = {}, flug = null, allFuer = '', allTex = null; const flugWeg = new T.Vector3(), flugAlt = new T.Vector3(), flugC = new T.Vector3();
    const sternRaum = TD.Basis.sterne(); basisG.add(sternRaum.gruppe); sternRaum.gruppe.visible = false;
    function basisOrt(n) { if (!basis[n]) { basis[n] = TD.Basis[n]({ renderer, bild, strahlen, neu, ringWelle, zuf, FA: () => FA }); basis[n].gruppe.visible = false; basisG.add(basis[n].gruppe); } return basis[n]; }
    function halleDrehen() { const O = basis.halle; O.quer(); if (O.neu) { O.neu = false; schattenFuer = ''; } }
    function basisAus() { for (const n in basis) basis[n].gruppe.visible = false; sternRaum.gruppe.visible = false; bOrt = null; bName = ''; }
    function lichtSetzen() { if (!bOrt) { Welten.licht(raumFuer || sektor.ort); return; } const l = bOrt.licht, s = Modelle.sonne; s.sRicht.value.set(...l.richt).normalize(); s.sFarbe.value.setRGB(...l.sonne); s.sHimmel.value.setRGB(...l.himmel); s.sBoden.value.setRGB(...l.boden); }
    // Weltraum hinter dem Kreuzer: ein Nebel in den Farben des Schauplatzes, die Sterne davor sind echte Punkte
    function allMalen() {
      if (allFuer === sektor.order) return allTex.texture; allFuer = sektor.order; if (allTex) allTex.dispose(); allTex = TD.Basis.nebel(renderer, sektor.farbe, sektor.order + 1); return allTex.texture;
    }
    function blickJetzt(still) { return bOrt ? bOrt.blick(bO.blick, uhr, still, bO) : { p: schauPunkte, gier: schub + (still ? 0.25 : 0.3 * Math.sin(uhr * 0.12) + 0.2), nick: 30 + (still ? 0 : 0.5 * Math.sin(uhr * 0.31)), fov: 27 }; }
    // Wo eine Fahrt den Ort verlässt oder betritt: am Hangartor, sonst weit draußen
    const randLage = { c: new T.Vector3(), gier: 0, nick: 0, fov: 30 };
    function rand(durchsTor, P) {
      const R = randLage; if (durchsTor && bOrt) { const q = bOrt.blick('tor', uhr, true, bO), g = q.gier, n = q.nick * GRAD, f = tmpV2.set(-Math.sin(g) * Math.cos(n), -Math.sin(n), -Math.cos(g) * Math.cos(n)), th = Math.tan(q.fov * GRAD / 2); einpassen(q.p, new T.Vector3(Math.cos(g), 0, -Math.sin(g)), new T.Vector3().crossVectors(new T.Vector3(Math.cos(g), 0, -Math.sin(g)), f), f, th * K.W / K.H, th, R.c); R.gier = g; R.nick = n; R.fov = q.fov; return R; }
      R.gier = P.gier + (bOrt ? 0.5 : 0); R.fov = P.fov + 6; if (bOrt) { R.nick = P.nick - 0.1; R.c.copy(P.c).addScaledVector(tmpV2.set(-Math.sin(R.gier), 0.12, -Math.cos(R.gier)), 9); } else { R.nick = Math.min(1.45, P.nick + 0.5); R.c.copy(P.c); R.c.y += 16; R.c.z -= 3; } return R;
    }
    const lage = { c: new T.Vector3(), gier: 0, nick: 0, fov: 30 }, merken = P => ({ c: P.c.clone(), gier: P.gier, nick: P.nick, fov: P.fov });
    function flugSchritt(rdt, Z) {
      const L = lage, tor = post.u.tor.value; if (flug && flug.warte > 0) { flug.warte--; rdt = 0; } if (flug) flug.t += rdt; if (flug && flug.teil === 1 && flug.t >= flug.d) { flugTausch(); flug.warte = 2; return Object.assign(L, { gier: Z.gier, nick: Z.nick, fov: Z.fov }); }
      if (flug && flug.t >= flug.d) flug = null; if (!flug) { tor.w = 0; L.c.copy(Z.c); L.gier = Z.gier; L.nick = Z.nick; L.fov = Z.fov; }
      else {
        const u = clamp(flug.t / flug.d, 0, 1), F1 = flug; let a, b, k; if (F1.teil === 1) { a = F1.von; b = F1.still ? a : rand(F1.tor, a); k = u * u * (1.6 - 0.6 * u); tor.w = F1.still ? u : clamp((u - 0.35) / 0.6, 0, 1) ** 2; } else if (F1.teil === 2) { a = F1.still ? Z : rand(F1.tor, Z); b = Z; k = 1 - (1 - u) ** 3; tor.w = F1.still ? 1 - u : clamp(1 - u * 1.9, 0, 1) ** 1.4; } else { a = F1.von; b = Z; k = u * u * u * (u * (6 * u - 15) + 10); tor.w = 0; }
        L.c.lerpVectors(a.c, b.c, k); if (F1.teil === 0) L.c.y += Math.sin(k * Math.PI) * F1.bogen; L.gier = lerp(a.gier, b.gier, k); L.nick = lerp(a.nick, b.nick, k); L.fov = lerp(a.fov, b.fov, k); if (tor.w > 0) tor.set(F1.licht[0], F1.licht[1], F1.licht[2], tor.w);
      }
      flugWeg.subVectors(flugAlt, L.c).multiplyScalar(rdt > 0 && flug && !flug.frisch ? 0.06 / rdt : 0); if (flug) flug.frisch = false; flugAlt.copy(L.c); return L;
    }
    function flugTausch() { const f = flug; f.tausch(); f.teil = 2; f.t = 0; f.d = f.d2; f.frisch = true; }
    // Fährt zum neuen Blick; tausch() stellt den neuen Ort auf, wenn das Bild im Licht verschwunden ist
    function fliegen(neuerOrt, tausch, dauer) {
      if (flug && flug.teil === 1) { flug.tausch = tausch; return; } const still = ruhig || v.effekte === 'ruhig'; if (!K.blick || v.sofort) { tausch(); flug = null; post.u.tor.value.w = 0; v.sofort = false; return; }
      if (!neuerOrt) { tausch(); if (still || dauer === 0) { flug = null; return; } flug = { teil: 0, t: 0, d: dauer || 0.62, von: merken(K.blick), bogen: bOrt ? 0.25 : 0, frisch: true }; return; }
      const tor = neuerOrt === 'tor'; flug = { teil: 1, t: 0, d: still ? 0.14 : tor ? 0.42 : 0.4, d2: still ? 0.18 : tor ? 0.52 : 0.5, still, tor, von: merken(K.blick), licht: still ? TORLICHT.nacht : tor ? TORLICHT.gold : TORLICHT.wolke, tausch, frisch: true };
    }
    v.flugEnde = function () { if (!flug) return; if (flug.teil === 1) flug.tausch(); flug = null; post.u.tor.value.w = 0; zwang = true; };
    Object.defineProperty(v, 'flugRest', { get: () => !flug ? 0 : flug.teil === 1 ? flug.d - flug.t + flug.d2 : flug.d - flug.t });
    v.hallenTreffer = function (cx, cy) { const h = basis.halle; return h && bOrt === h ? h.treffer((cx - K.L) / K.W * 2 - 1, 1 - (cy - K.T) / K.H * 2, kam) : null; };
    let ziehUhr = 0; v.ringZiehen = function (dx) { const h = basis.halle, t = performance.now() / 1000, d = Math.min(0.1, t - ziehUhr); ziehUhr = t; return h && bOrt === h ? h.ziehen(-dx / K.W * 1.15, d) : null; };
    v.ringLos = function () { const h = basis.halle; return h && bOrt === h ? h.loslassen() : null; };
    // Blättern: Die Welt neigt sich mit dem Finger und federt zurück
    let schub = 0, schubZiel = 0; v.schieben = dx => { schubZiel = dx == null ? 0 : 0.3 * Math.tanh(-dx / 260); };
    v.tippen = function () { if (bOrt === basis.halle && bO.blick === 'alle') bOrt.winken(); else if (bOrt && bOrt === basis.aussen) bOrt.gruss(); };
    v.halle = function (fn, ...a) { const h = basis.halle; if (h && bOrt === h) h[fn](...a); };

    // Sehstrahl durch einen Bildschirmpunkt (nicht normiert)
    const strahl = (cx, cy) => tmpV.set((cx - K.L) / K.W * 2 - 1, 1 - (cy - K.T) / K.H * 2, 0.5).unproject(kam).sub(kam.position);
    const zoomGrenze = () => { const m = 1 - 1 / K.zz, x = (BB / 2 + 0.3) * m, z = (BT / 2 + 0.3) * m; K.zox = clamp(K.zox, -x, x); K.zoz = clamp(K.zoz, -z, z); };
    v.zoomBy = function (f, x, y) {
      if (szene === 'menu') return; const alt = K.zz; K.zz = clamp(K.zz * f, 1, 2);
      if (x != null) { const s = strahl(x, y).normalize(), q = K.sinN / -s.y, k = K.D / alt - K.D / K.zz; K.zox += (s.x * q - K.f.x) * k; K.zoz += (s.z * q - K.f.z) * k; } // Punkt unter den Fingern festhalten
      zoomGrenze();
    };
    v.panBy = function (dx, dy) { if (szene === 'menu') return; const m = 1 / (K.px * K.zz); K.zox -= dx * m; K.zoz -= dy * m / K.sinN; zoomGrenze(); const s = 0.95 / K.W / (1 + (K.zz - 1) * 1.6); K.zu = true; K.gx -= dx * s; K.gy += dy * s * 0.55; K.vx = lerp(K.vx, -dx * s * 60, 0.35); K.vy = lerp(K.vy, dy * s * 33, 0.35); };
    v.panEnde = function () { K.zu = false; };
    v.resetZoom = function () { K.zz = 1; K.zox = K.zoz = 0; };
    v.hub = () => K.hub || 0; // so weit ist das Bild gerade nach oben gerückt
    v.pick = function (cx, cy) {
      const s = strahl(cx, cy), t = -kam.position.y / s.y, x = kam.position.x + s.x * t + (TD.COLS - 1) / 2, y = kam.position.z + s.z * t + (TD.ROWS - 1) / 2;
      return { x, y, inside: t > 0 && x >= -0.5 && y >= -0.5 && x <= TD.COLS - 0.5 && y <= TD.ROWS - 0.5 };
    };
    v.project = function (x, y, h) { tmpV.set(wx(x), h || 0, wz(y)).project(kam); return { x: (tmpV.x + 1) / 2 * K.W + K.L, y: (1 - tmpV.y) / 2 * K.H + K.T }; };
    function muenzZiel() { // Weltpunkt vor der Kamera, der auf dem Murmelzähler liegt
      const s = strahl(muenze ? muenze.x : K.L + K.W * 0.14, muenze ? muenze.y : K.T + Math.max(24, K.ist[0] * 0.5)).normalize(); return muenzPos.copy(s).multiplyScalar(K.D / K.z * 0.72).add(kam.position);
    }

    /* ---------- Szenen ---------- */
    let raumFuer = '', ort = null, raumTex = null, raumAlt = null;
    function spielLeeren() { for (const q of tuerme.values()) if (q.m) q.m.dispose(); for (const q of kapselnDa.splice(0)) q.k.dispose(); tuerme.clear(); schallDa.length = 0; for (const q of gegner.values()) if (q.m) q.m.dispose(); gegner.clear(); for (const k in horden) { horden[k].leeren(); horden[k].fertig(); } lanzen.length = 0; titanNeu.clear(); for (const q of leichen) q.m.dispose(); leichen.length = 0; finale = null; tore.length = 0; if (ort) ort.heil(); salven.length = wachSchuss.length = 0; for (const q of spuren) q.t = 99; tonK = 0; himmelId = ''; seile.clear(); pulse.length = zugSeile.length = 0; for (const q of lichter) q.t = 99; if (kuppelNetz) kuppelNetz.visible = false; if (drohnen) drohnen.visible = false; }
    function leeren() {
      ort = null; welt.clear(); spielLeeren(); buehneLeeren(); while (L.length) frei.push(L.pop());
      tn = 0; zahlen.length = boegen.length = flieger.length = saeulen.length = 0; beben = rot = blitz = kalt = lupe = stopp = 0; for (const w of wellen) w.t = 9;
      v.setZug(null); v.setSelected(null); v.setAim(null); hilfeA = 0; bordSchuss.length = 0; for (const m of [schwarmNetz, minenNetz]) if (m) { m.count = 0; m.visible = false; } for (const k in schussArt) { schussArt[k].count = 0; schussArt[k].visible = false; }
    }
    function sektorSetzen(id, ort) {
      sektor = TD.SECTORS[id] || TD.SECTORS.aurora; const f = sektor.farbe; HA = f.a; HB = f.b; HF = f.f; FA = F(HA); FB = F(HB); FF = F(HF); balken.mat.uniforms.voll.value.set(HF);
      if (!ort) return; himmelNeu(ort); raumMat.uniforms.m.value = 0; Welten.licht(ort); // im Menü wechseln Himmel und Licht erst mit der Welt
    }
    v.sektor = id => sektorSetzen(id);
    v.loadMap = function (map, sek) {
      flug = null; post.u.tor.value.w = 0; leeren(); szene = 'kampf'; sektorSetzen(sek, map.ort || TD.SECTORS[sek].ort); { const n = sektor.volk || null; if (n !== volk) { hordenWeg(); volk = n; } } geo = TD.mapGeo(map); spiel.visible = true; buehne.visible = false;
      ort = weltHolen(auftrag(Object.assign({ sektor: sek }, map))); welt.add(ort.gruppe); vorratKuerzen(); // steht meist schon aus der Auswahl bereit
      if (!kern) { kern = Modelle.core(); spiel.add(kern.root); } kern.root.scale.setScalar(1.22); kern.root.visible = true; kern.root.position.set(wx(map.goal[0]), 0, wz(map.goal[1]));
      brettPunkte = []; const a = BB / 2 + 0.05, z = BT / 2 + 0.03; for (const s of [-1, 1]) brettPunkte.push(new T.Vector3(s * a, 0, -z), new T.Vector3(s * a, 0, z), new T.Vector3(s * (a - 0.6), 0.8, -z + 0.75));
      K.gx = K.gy = K.vx = K.vy = 0; K.zu = false; K.z = K.zz = 1; K.ox = K.oz = K.zox = K.zoz = 0; K.intro = 1; K.lauf = K.steil = 0; K.ph = 1.2; film.t = 9; messFrist = 1.5; zwang = true;
    };
    /* Alles für diesen Kampf fertig auf die Grafikkarte legen, solange der Vorhang zu ist: Netze, Programme, Gegnerbilder. Danach hakt nichts mehr. */
    v.vorbereiten = function (g) {
      if (!gewaermt) { gewaermt = true; warm = vorwaermen(); } vorhangBis = performance.now() + 3000; // der Rest entsteht Bild für Bild hinter dem Vorhang
      const arten = new Set(g.enemies.map(e => e.type)); for (let n = Math.max(1, g.wave); n <= Math.min(g.waveCount, g.wave + 14); n++) for (const q of g.waveInfo(n)) arten.add(q.type); for (const k of arten) { const E = TD.ENEMIES[k]; for (const n of [E.inner, E.summon, E.wagons && 'segment']) if (n && TD.ENEMIES[n]) arten.add(n); } // wächst beim Durchlaufen mit
      const z = new T.WebGLRenderTarget(8, 8), alt = renderer.getRenderTarget(), k0 = kam.position.clone(); for (const k of arten) { if (TD.ENEMIES[k].boss) { const m = Modelle.enemy(k, volk); spiel.add(m.root); renderer.setRenderTarget(z); renderer.render(scene, kam); m.dispose(); m.root.removeFromParent(); } const h = hordeVon(k); h.leeren(); h.setz(0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0); h.fertig(); }
      geraetBauen(); for (const m of [schwarmNetz, minenNetz]) { m.count = 1; m.visible = true; } for (const k of ['rakete', 'brecher', 'klinge']) { const m = schussMesh(k); m.count = 1; m.visible = true; } truemmer.count = 1; truemmer.visible = asteroiden.visible = true;
      kam.position.set(0, 14, 12); kam.rotation.set(-0.85, 0, 0); kam.fov = 50; kam.near = 0.5; kam.far = 200; kam.clearViewOffset(); kam.updateProjectionMatrix(); kam.updateMatrixWorld(true); schattenFuer = ''; try { schattenBild(); } catch (e) { /* folgt im ersten Bild */ } renderer.setRenderTarget(z); renderer.render(scene, kam); renderer.setRenderTarget(alt);
      for (const k in horden) { horden[k].leeren(); horden[k].fertig(); } for (const k in schussArt) { schussArt[k].count = 0; schussArt[k].visible = false; } truemmer.count = 0; truemmer.visible = false; for (const m of [schwarmNetz, minenNetz]) { m.count = 0; m.visible = false; } kam.position.copy(k0); z.dispose(); schattenFuer = ''; messFrist = 1.5;
    };

    /* ---------- Bühne: Held oder ausgewähltes Modell vor dem Sektor ---------- */
    let schau = null, schauAn = false;
    const schauPunkte = []; for (const a of [-2.6, 2.6]) for (const b of [-3.4, 3.2]) schauPunkte.push(new T.Vector3(a, 0, b), new T.Vector3(a * 0.8, 1.1, b));
    // Der Schauplatz im Menü: eine Welt mit einem festen Trupp Türme, dazu ein Jäger auf Streife. Beim Wechsel zerlegt sich die alte Welt, die neue setzt sich zusammen, dann landet der Trupp.
    const SCHAU = [['laser', 4, 'b'], ['puls', 3, 'a'], ['tesla', 4, 'a'], ['moerser', 4, 'a'], ['brenner', 4, 'a'], ['hangar', 4, 'a'], ['gravi', 4, 'a'], ['anker', 3, 'a'], ['rakete', 4, 'b'], ['nova', 3, 'a'], ['miner', 3, 'a'], ['klinge', 4, 'b'], ['schall', 4, 'a'], ['puls', 4, 'b']];
    const weich = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, federt = u => { u = clamp(u, 0, 1) - 1; return 1 + 2.2 * u * u * u + 1.2 * u * u; };
    const WECHSEL = 1.25; // Sekunden von der ersten schwebenden Scholle bis zum letzten gelandeten Turm
    function plaetzeFuer(map) { // so weit wie möglich verteilt, aber nah genug an der Bahn
      const g = TD.mapGeo(map), r = TD.rng(8), L = []; for (let i = 0; i < 400 && L.length < SCHAU.length; i++) { const { x, y } = g.plaetze[Math.floor(r() * g.plaetze.length)]; if (g.naechst(x, y).d < 1.8 && Math.hypot(x - map.goal[0], y - map.goal[1]) > 1.75 && !L.some(q => q[0] === x && q[1] === y)) L.push([x, y]); } return L;
    }
    function schauHolen() {
      if (schau) return schau; const r = TD.rng(5), jet = Modelle.hero('falke'), k = Modelle.core(); buehne.add(jet.root, k.root);
      const teile = SCHAU.map(([k, l, b]) => { const m = Modelle.tower(k, l, b, 0); m.root.scale.setScalar(0); buehne.add(m.root); return { m, von: null, nach: null, da: false, t: { aim: 0, stats: { rate: 1 }, beams: [], heat: 0 }, a: r() * 6 }; });
      schau = { w: null, alt: null, ziel: null, seite: 1, t: 0, vor: 0, ab: 0, start: 0, laeuft: false, kern: [null, null], teile, jet, k, weg() { schauFertig(); if (schau.w) schau.w.gruppe.removeFromParent(); for (const q of teile) { q.m.dispose(); q.m.root.removeFromParent(); } jet.root.removeFromParent(); if (jet.dispose) jet.dispose(); k.root.removeFromParent(); if (k.dispose) k.dispose(); } };
      return schau;
    }
    // Auf map wechseln, sobald die Welt fertig gebaut ist. seite = Richtung der Welle (1 nach rechts blättern, -1 nach links)
    function schauWill(map, seite) {
      const s = schauHolen(), q = auftrag(map); s.start = 0; if (s.ziel && s.ziel.name === q.name) return; s.ziel = q; s.seite = seite || 1; wunsch = q;
    }
    function lichtZwischen(A, B, k) { const a = Welten.ort(A || B).licht, b = Welten.ort(B).licht, s = Modelle.sonne, m = n => a[n].map((v, i) => lerp(v, b[n][i], k)); s.sRicht.value.set(...m('richt')).normalize(); s.sFarbe.value.setRGB(...m('sonne')); s.sHimmel.value.setRGB(...m('himmel')); s.sBoden.value.setRGB(...m('boden')); }
    function schauLos() {
      const s = schau, w = weltHolen(s.ziel); s.alt = s.w; s.w = w; s.name = s.ziel.name; s.t = 0; s.laeuft = true; s.vonOrt = raumFuer; himmelNeu(s.ziel.id); welt.add(w.gruppe); const P = plaetzeFuer(s.ziel.map); s.kern = [s.kern[1], s.ziel.map.goal];
      s.teile.forEach((q, i) => { q.von = q.nach; q.nach = P[i] || P[0]; q.da = false; }); w.wandel(1, s.seite, true, FA); s.g = s.ziel;
    }
    function schauFertig() { const s = schau; if (!s || !s.laeuft) return; s.laeuft = false; s.vor = 0; if (s.alt && s.alt !== s.w) { s.alt.gruppe.removeFromParent(); s.alt.heil(); } s.alt = null; s.w.wandel(0, s.seite, true); s.w.gruppe.visible = schauAn; raumMat.uniforms.m.value = 0; for (const q of s.teile) q.da = true; if (!bOrt) lichtSetzen(); schattenFuer = ''; vorratKuerzen(); }
    function schauSchritt(rdt) {
      const s = schau; if (!s) return; const neu_ = s.ziel && s.ziel.name !== s.name;
      if (!s.laeuft) {
        if (neu_ && weltFertig(s.ziel)) { if (ruhig || v.effekte === 'ruhig') { if (s.w && !flug) fliegen('weit', () => { if (s.ziel.name === s.name || !weltFertig(s.ziel)) return; schauLos(); schauFertig(); }); else if (!s.w) { schauLos(); schauFertig(); } } else schauLos(); }
        else { const z = neu_ && s.w && !(ruhig || v.effekte === 'ruhig') ? 0.2 : 0; if (s.vor !== z) { s.vor = z > s.vor ? Math.min(z, s.vor + rdt * 0.55) : Math.max(z, s.vor - rdt * 1.4); if (s.w) s.w.wandel(s.vor, s.seite, false, FA); if (!s.vor) schattenFuer = ''; } }
      }
      if (s.laeuft) {
        s.t += rdt * (neu_ ? 2.2 : 1); if (s.t >= WECHSEL) schauFertig(); else {
          if (s.alt) s.alt.wandel(Math.max(s.vor, lerp(s.vor, 1, Math.pow(clamp(s.t / 0.68, 0, 1), 1.25))), s.seite, false, FA); s.w.wandel(1 - Math.pow(weich((s.t - 0.16) / 0.86), 0.8), s.seite, true, FA);
          const m = weich((s.t - 0.05) / 0.8); raumMat.uniforms.m.value = 1 - m; if (!bOrt) lichtZwischen(s.vonOrt, raumFuer, m);
        }
      }
      schattenKraft = s.laeuft || s.vor > 0 ? Math.max(0, schattenKraft - rdt * 7) : Math.min(1, schattenKraft + rdt * 4);
    }
    // Wo ein Teil des Trupps gerade ist: 0 weg, 1 gelandet. Rückgabe [Feld, Größe, Höhe]
    function truppLage(q, x0, dauerhaft) {
      const s = schau, versatz = f => (0.5 - s.seite * wx(f[0]) / BB) * 0.3; if (s.start > 0) { const u = clamp((uhr - s.start - versatz(q.nach) * 0.5) / 0.34, 0, 1); return [q.nach, 1 - u * u, 3.4 * u * u]; }
      if (!s.laeuft) return [q.nach, q.nach ? 1 : 0, 0]; const u = q.von ? clamp((s.t - versatz(q.von)) / 0.3, 0, 1) : 1; if (u < 1) return [q.von, 1 - u * u * u, 1.7 * u * u];
      const k = (s.t - 0.5 - versatz(q.nach)) / 0.42; if (k <= 0) return [q.nach, 0, 0]; if (k > 0.72 && !q.da) { q.da = true; if (!dauerhaft) { const x = wx(q.nach[0]), z = wz(q.nach[1]); ringWelle(x, 0.06, z, 0.25, 0.95, 0.4, HA, 0.8, 'welle'); for (let i = 0; i < 4; i++) { const a = i * 1.57 + q.a, p = neu('rauch', x + 0.3 * Math.cos(a), 0.08, z + 0.3 * Math.sin(a), 0.5, 0.12, 0.42, '#DDE6F2', 0.3, 0.2); p.vx = 0.9 * Math.cos(a); p.vz = 0.9 * Math.sin(a); } } }
      return [q.nach, federt(k), 1.6 * Math.pow(1 - clamp(k / 0.75, 0, 1), 2)];
    }
    function schauWeg() { if (schau) { schau.weg(); schau = null; schauAn = false; wunsch = null; } }
    function schauZeigen(an) { schauAn = an; if (!schau) return; if (!an) schauFertig(); if (schau.w) schau.w.gruppe.visible = an; schau.jet.root.visible = schau.k.root.visible = an; for (const q of schau.teile) q.m.root.visible = an; schattenFuer = ''; } // bleibt gebaut, damit der nächste Flug dorthin nicht stockt
    v.abheben = function () { if (schau && schau.w && !schau.laeuft && !(ruhig || v.effekte === 'ruhig')) schau.start = uhr; }; // der Trupp macht Platz für den Kampf
    v.schauFrei = () => !schau || (!schau.laeuft && (!schau.ziel || schau.ziel.name === schau.name)); // für Tests

    /* ---------- Welten auf Vorrat: entstehen scheibchenweise zwischen den Bildern, damit nie etwas hakt ---------- */
    const weltVorrat = new Map(), himmelVorrat = new Map(); let wunsch = null, nachbarn = [], bau = null, schattenKraft = 1;
    let eilig = false; // true = am Stück fertig bauen, nicht auf Nebenläufiges warten
    const auftrag = map => { const id = map.ort || TD.SECTORS[map.sektor || 'aurora'].ort; return { id, map, name: id + '/' + map.seed }; }, weltFertig = q => weltVorrat.has(q.name) && himmelVorrat.has(q.id);
    const vorn = (M, k) => { const w = M.get(k); M.delete(k); M.set(k, w); return w; }; // zuletzt Benutztes ans Ende
    function himmelAblegen(id, c) { if (himmelVorrat.has(id)) return vorn(himmelVorrat, id); const t = new T.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = T.LinearFilter; himmelVorrat.set(id, t); return t; }
    function himmelHolen(id) { if (himmelVorrat.has(id)) return vorn(himmelVorrat, id); const c = leinwand(640, 1280); Welten.himmel(id, c); return himmelAblegen(id, c); }
    function himmelNeu(id) { const t = himmelHolen(id); raumAlt = raumTex || allTex && allTex.texture; raumTex = t; raumFuer = id; }
    function weltHolen(q) {
      if (!weltVorrat.has(q.name)) { if (bau && bau.q.name === q.name) { eilig = true; try { while (!bau.g.next().done); } catch (e) { console.warn('Weltbau', e); } eilig = false; bau = null; } if (!weltVorrat.has(q.name)) weltVorrat.set(q.name, Welten.baue(q.id, q.map)); }
      const w = vorn(weltVorrat, q.name); w.heil(); return w;
    }
    function vorratKuerzen() {
      const halten = new Set([ort, schau && schau.w, schau && schau.alt]); for (const [k, w] of weltVorrat) { if (weltVorrat.size <= 4) break; if (halten.has(w) || (wunsch && wunsch.name === k)) continue; w.dispose(); weltVorrat.delete(k); }
      for (const [k, t] of himmelVorrat) { if (himmelVorrat.size <= 4) break; if (k === raumFuer || t === raumAlt || (wunsch && wunsch.id === k)) continue; t.dispose(); himmelVorrat.delete(k); }
    }
    function* weltBau(q) {
      if (!himmelVorrat.has(q.id)) { const c = leinwand(640, 1280); yield* Welten.himmelG(q.id, c); yield; const t = himmelAblegen(q.id, c); yield; renderer.initTexture(t); yield; }
      if (weltVorrat.has(q.name)) return; let w = yield* Welten.bauen(q.id, q.map), ok = false, fertig = null;
      try { // Programme übersetzen lassen, ohne darauf zu warten, dann Netz für Netz auf die Grafikkarte legen
        const sz = new T.Scene(), N = [...w.gruppe.children], sicht = N.map(m => m.visible); sz.add(w.gruppe); w.gruppe.visible = true; for (const m of N) m.visible = true; yield 1;
        if (renderer.compileAsync) { let da = false; const alt = renderer.getRenderTarget(); renderer.setRenderTarget(post.ziel); fertig = renderer.compileAsync(sz, kam).then(() => { da = true; }, () => { da = true; }); renderer.setRenderTarget(alt); const t0 = performance.now(); while (!da && !eilig && performance.now() - t0 < 1500) yield 1; }
        const z = new T.WebGLRenderTarget(4, 4); for (const m of N) { for (const n of N) n.visible = n === m; const alt = renderer.getRenderTarget(); renderer.setRenderTarget(z); renderer.render(sz, kam); renderer.setRenderTarget(alt); yield 1; } z.dispose(); N.forEach((m, i) => { m.visible = sicht[i]; }); w.gruppe.removeFromParent(); w.heil(); weltVorrat.set(q.name, w); ok = true; vorratKuerzen();
      } finally { if (!ok) { if (fertig) fertig.then(() => w.dispose()); else w.dispose(); } } // three fragt die Programme noch ab, vorher nicht wegwerfen
    }
    // Baut höchstens ms Millisekunden weiter. yield 1 = für dieses Bild genug. Liefert true, solange etwas entsteht
    function bauSchritt(ms) {
      const q = wunsch && !weltFertig(wunsch) ? wunsch : nachbarn.find(n => !weltFertig(n)); if (bau && (!q || bau.q.name !== q.name) && (bau.q !== q)) { if (q || !bau.q) { bau.g.return(); bau = null; } } if (!bau) { if (!q) return false; bau = { q, g: weltBau(q) }; }
      messAus = true; try { const t0 = performance.now(); do { const r = bau.g.next(); if (r.done) { bau = null; break; } if (r.value === 1) break; } while (performance.now() - t0 < ms); } catch (e) { console.warn('Weltbau', e); nachbarn = nachbarn.filter(n => n !== bau.q); if (wunsch === bau.q) { wunsch = null; if (schau) schau.ziel = null; } bau = null; } return true;
    }
    v.vorrat = function (maps) { nachbarn = maps.map(auftrag); }; // was als Nächstes gebraucht werden könnte
    function schauBild(dt) {
      const s = schau; if (!s) return; Welten.zeit.value = uhr; Welten.hinweis.value = 0.35; Welten.bau.value = 0; Welten.zielF.value.z = 0; if (s.w && !s.laeuft && !(s.vor > 0)) s.w.update(uhr, dt, fx);
      for (const q of s.teile) { const [f, g, y] = truppLage(q), R = q.m.root; R.visible = !!f && g > 0.01; if (!R.visible) continue; R.position.set(wx(f[0]), y, wz(f[1])); R.scale.setScalar(GT * g); q.t.aim = q.a + 0.9 * Math.sin(uhr * 0.35 + q.a); q.m.update(q.t, dt, uhr); }
      { const [f0, f1] = s.kern, u = s.laeuft ? s.t : 9, f = u < 0.4 && f0 ? f0 : f1, g = !f1 ? 0 : u < 0.4 ? f0 ? 1 - weich(u / 0.35) : 0 : federt((u - 0.55) / 0.5) * (u < 0.55 ? 0 : 1), R = s.k.root; R.visible = !!f && g > 0.01; if (R.visible) { R.position.set(wx(f[0]), 0, wz(f[1])); R.scale.setScalar(g); s.k.update(dt, uhr, 1); } }
      if (s.start > 0 && uhr - s.start > 0.5) { s.jet.root.visible = false; return; } const a = uhr * 0.55, x = 3.1 * Math.cos(a), z = 4 * Math.sin(a), vx = -3.1 * Math.sin(a), vz = 4 * Math.cos(a), w = Math.atan2(vz, vx), R = s.jet.root; R.visible = true; R.position.set(x, 1.7 + 0.15 * Math.sin(uhr), z); R.rotation.set(0, -w, 0); R.scale.setScalar(1.5); s.jet.update({ a: w, vx: vx * 1.6, vy: vz * 1.6, stun: 0 }, dt, uhr);
      const c = Math.cos(w), n = Math.sin(w); for (const k of [-0.17, 0.17]) { const X = x - c * 0.5 - n * k, Z = z - n * 0.5 + c * k; bild.setz('schein', X, R.position.y, Z, 0.55, 0.55, 0, 0.5, 0.85, 1, 1, 1, 0); if (dt > 0) neu('funke', X, R.position.y, Z, 0.7, 0.16, 0.02, '#8FDCFF', 0.6, 1); }
    }
    function buehneLeeren() { basisAus(); schauWeg(); }
    v.showMenu = function (sek) { if (szene !== 'menu') { leeren(); szene = 'menu'; game = null; geo = null; spiel.visible = false; buehne.visible = true; K.intro = 0; K.neu = true; K.blick = null; flug = null; messFrist = 1.5; } sektorSetzen(sek || 'aurora'); if (!warm && !gewaermt) { gewaermt = true; warm = vorwaermen(); } zwang = true; };
    /* Was die Bühne zeigt. o.ort: 'aussen' (Kreuzer im All), 'halle' (Hangar), 'feld' (Schauplatz; map = bestimmtes Kampffeld, sonst Beispiel des Sektors), 'leer'
       aussen: blick 'heim' | 'dock' | 'weit', stufen (Ausbau), kraft · halle: blick 'alle' | 'turm' | 'schmelze', tuerme, wahl, platz */
    let alteKraft = null;
    v.zeig = function (o) {
      o = o || { ort: 'feld' }; if (o.ort === 'leer') { fliegen(false, buehneLeeren, 0); return; }
      const n = o.ort, da = n === 'feld' ? !bOrt && schauAn : bName === n, unterwegs = flug && flug.teil === 1, blickNeu = !bO || bO.blick !== o.blick || bO.wahl !== o.wahl;
      const setzen = () => {
        if (n === 'feld') { const da_ = schauAn && !bOrt; basisAus(); bO = o; schauWill(o.map || TD.levelMap(1), o.seite); if (!da_) { schauZeigen(true); lichtSetzen(); } zwang = true; return; }
        const O = basisOrt(n); if (bOrt !== O) { basisAus(); schauZeigen(false); bOrt = O; bName = n; O.gruppe.visible = true; sternRaum.gruppe.visible = true; lichtSetzen(); schattenFuer = ''; } bO = o; if (O.quer) halleDrehen(); if (n === 'halle') O.setzen(o.tuerme, o.wahl); else { O.planetSetzen(sektor.ort); if (o.stufen) O.ausbau(o.stufen); if (o.kraft && (o.puls || o.kraft !== alteKraft)) O.impuls(o.kraft); alteKraft = o.kraft; } zwang = true;
      };
      if (unterwegs) { flug.tausch = setzen; return; } if (da) { if (n !== 'aussen' || !blickNeu) { setzen(); return; } fliegen(false, setzen); } else fliegen(n !== 'feld' && bOrt ? 'tor' : 'weit', setzen);
    };
    let schauUhr = 0; function buehneBild(dt) {
      if (bOrt) { if (bO.sprung) { bO.sprung = false; bOrt.springen(); } sternRaum.bild(uhr, renderer.getPixelRatio(), flugWeg); bOrt.bild(dt, uhr, bO); } else if (schauAn) { schub += (schubZiel - schub) * (1 - Math.exp(-dt * 11)); schauSchritt(uhr - schauUhr > 0.1 ? 0 : uhr - schauUhr); schauBild(dt); } schauUhr = uhr;
    }
    const fx = { neu, zuf, explosion, funken, qualm, ringWelle, druck, wackeln, brocken, blitzen, get bild() { return bild; }, get strahlen() { return strahlen; } };
    const staub = []; { const r = TD.rng(61); for (let i = 0; i < 44; i++) staub.push([r(), r(), r(), r()]); }
    function stimmung() { if (bName === 'aussen') return; const n = Math.round(44 * STUFEN[stufe].p); for (let i = 0; i < n; i++) { const f = staub[i], y = 0.2 + 4 * ((f[1] + uhr * 0.02 * (0.4 + f[3])) % 1), g = 0.03 + 0.04 * f[3]; bild.setz('funke', (f[0] - 0.5) * 11 + Math.sin(uhr * 0.4 + i) * 0.3, y, (f[2] - 0.5) * 14, g, g, 0, FA[0], FA[1], FA[2], 0.55 * Math.pow(0.5 + 0.5 * Math.sin(uhr * (0.6 + f[3]) + i * 3), 2), 1, 0); } }

    /* ---------- Vorschaubilder ---------- */
    const fotoCache = {}, fotoKam = new T.PerspectiveCamera(20, 1, 0.1, 60), fotoSz = new T.Scene();
    v.thumb = function (art, id, lvl, branch, px, opt, team) {
      px = clamp(Math.round(px || 128), 16, 384); const key = [art, id, lvl || 1, branch || '', px, opt || 0, team || 'a', sektor.order].join('|'); if (fotoCache[key]) return fotoCache[key];
      if (verloren || renderer.getContext().isContextLost()) return '';
      const m = art === 'tower' ? Modelle.tower(id, lvl || 1, branch || null, opt || 0, team) : art === 'hero' ? Modelle.hero(id) : art === 'core' ? Modelle.core() : Modelle.enemy(id, sektor.volk);
      if (art === 'tower') m.update({ aim: 0, stats: { rate: 1 } }, 0.016, 0.4); else if (art === 'enemy') m.update({ d: 0 }, 0, 0.5); else if (art === 'hero') m.update(null, 0, 0); else m.update(0, 0.5, 1);
      m.root.rotation.y = art === 'tower' ? -0.6 : -0.75; fotoSz.add(m.root); m.root.updateMatrixWorld(true); const eck = [];
      m.root.traverse(o => { if (!o.isSkinnedMesh) return; o.computeBoundingBox(); const q = o.boundingBox; for (let i = 0; i < 8; i++) eck.push(new T.Vector3(i & 1 ? q.max.x : q.min.x, i & 2 ? q.max.y : q.min.y, i & 4 ? q.max.z : q.min.z).applyMatrix4(o.matrixWorld)); });
      const n = 33 * GRAD, sn = Math.sin(n), cn = Math.cos(n), th = Math.tan(fotoKam.fov * GRAD / 2) * 0.96; einpassen(eck, new T.Vector3(1, 0, 0), new T.Vector3(0, cn, -sn), new T.Vector3(0, -sn, -cn), th, th, fotoKam.position); fotoKam.rotation.set(-n, 0, 0); fotoKam.updateMatrixWorld();
      const rt = new T.WebGLRenderTarget(px, px, { samples: 4 }), alt = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); const li = Modelle.sonne, art0 = li.sArt.value.x; li.sArt.value.x = 0; renderer.render(fotoSz, fotoKam); li.sArt.value.x = art0; const roh = new Uint8Array(px * px * 4); renderer.readRenderTargetPixels(rt, 0, 0, px, px, roh); renderer.setRenderTarget(alt);
      const c = leinwand(px, px), x = stift(c), d = x.createImageData(px, px);
      for (let y = 0; y < px; y++) for (let i = 0; i < px; i++) { const s = ((px - 1 - y) * px + i) * 4, z = (y * px + i) * 4, a = roh[s + 3] || 1; for (let k = 0; k < 3; k++) d.data[z + k] = Math.min(255, roh[s + k] * 255 / a); d.data[z + 3] = roh[s + 3]; }
      x.putImageData(d, 0, 0); const k2 = leinwand(px >> 3, px >> 3), y2 = stift(k2); y2.drawImage(c, 0, 0, px >> 3, px >> 3); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.12; x.imageSmoothingQuality = 'high'; x.drawImage(k2, 0, 0, px, px); // sanftes Leuchten
      fotoSz.remove(m.root); if (m.dispose) m.dispose(); rt.dispose(); fotoCache[key] = c.toDataURL('image/png'); leinwandWeg(c); leinwandWeg(k2); return fotoCache[key];
    };

    /* ---------- Vorwärmen: Netze und Programme in kleinen Schritten bauen, damit im Kampf nichts hakt ---------- */
    v.bereit = () => !warm || performance.now() > vorhangBis;
    let warm = null, gewaermt = false, vorhangBis = 0, warmTakt = 0; TD.Basis.vorab(renderer);
    function* vorwaermen() {
      const z = new T.WebGLRenderTarget(4, 4), zeig = m => { fotoSz.add(m.root || m); renderer.setRenderTarget(z); renderer.render(fotoSz, fotoKam); renderer.setRenderTarget(null); fotoSz.remove(m.root || m); if (m.dispose && m.root) m.dispose(); };
      fotoKam.position.set(0, 1, 9); fotoKam.rotation.set(0, 0, 0); fotoKam.updateMatrixWorld(); if (!kern) { kern = Modelle.core(); } zeig({ root: kern.root }); fotoSz.overrideMaterial = Modelle.schattenStoff; zeig({ root: kern.root }); fotoSz.overrideMaterial = null; spiel.add(kern.root); yield;
      { const g = sternRaum.gruppe, a = g.visible, s = g.children[1], b = s.visible; g.visible = s.visible = true; zeig({ root: g }); basisG.add(g); g.visible = a; s.visible = b; } yield;
      if (renderer.compileAsync) for (const id of TD.SECTOR_ORDER.map(k => TD.SECTORS[k].ort)) { // Boden und Weg jeder Welt übersetzen lassen, ohne zu warten
        const L = Welten.stoffe(id); if (!L.length) continue; const sz = new T.Scene(), g = new T.PlaneGeometry(1, 1), alt = renderer.getRenderTarget(); for (const m of L) sz.add(new T.Mesh(g, m)); let da = false; renderer.setRenderTarget(z); renderer.compileAsync(sz, fotoKam).then(() => { da = true; }, () => { da = true; }); renderer.setRenderTarget(alt); const t0 = performance.now(); while (!da && !eilig && performance.now() - t0 < 1500) yield 1; }
      for (const n of ['aussen', 'halle']) if (!basis[n]) { const O = basisOrt(n); yield; if (n === 'halle') { yield* TD.Basis.halleVor(); O.quer(); } else O.planetSetzen(sektor.ort); yield; if (bOrt !== O) { O.gruppe.visible = true; zeig({ root: O.gruppe }); basisG.add(O.gruppe); O.gruppe.visible = false; } yield; }
      for (const k in TD.ENEMIES) { zeig(Modelle.enemy(k, 'rost')); yield; }
      for (const k of TD.TITAN_ORDER) { zeig(Modelle.tower(k, 1, null, 0)); yield; }
      for (const k of TD.TOWER_ORDER) for (const [l, b] of [[1, null], [2, null], [3, 'a'], [3, 'b'], [4, 'a'], [4, 'b']]) { zeig(Modelle.tower(k, l, b, v.optik[k] || 0)); yield; }
      for (const k of ['rakete', 'brecher']) { Modelle.shot(k); yield; } z.dispose();
    }

    /* ---------- Güte: misst Bildzeiten und senkt stufenweise ---------- */
    let guete = 'auto', messN = 0, messFrist = 2, letzteUhr = 0, schlecht = 0, vorher = 0, fest = false, messAus = false, zwang = true, offen = 0, ruhend = 0;
    function stufeSetzen(n) { stufe = clamp(n, 0, STUFEN.length - 1); const s = STUFEN[stufe]; v.stats.stufe = stufe; tMax = Math.round(1800 * s.p); trMax = Math.round(TR * s.p); v.resize(); v.stats.breite = canvas.width; v.stats.hoehe = canvas.height; }
    v.setQuality = function (q) { guete = q || 'auto'; schlecht = vorher = 0; ruheZeit = 0; probe = 0; warten = 14; fest = false; messFrist = 1.5; stufeSetzen(guete === 'niedrig' ? 4 : 0); };
    /* Gemessen wird der Median: Ein einzelner Hänger ändert nichts. Reicht es nicht, sinkt die Güte um eine Stufe. Läuft es länger ruhig, steigt sie in der
       nächsten Planpause probehalber wieder; klappt das nicht, wartet der nächste Versuch doppelt so lang. */
    const proben = new Float32Array(75); let ruheZeit = 0, probe = 0, warten = 14;
    function messen(rdt) {
      if (messAus) { messAus = false; return; } if (rdt <= 0 || rdt > 0.12) return; v.stats.fps = lerp(v.stats.fps, 1 / rdt, 0.05);
      if (guete !== 'auto') return; if (messFrist > 0) { messFrist -= rdt; messN = 0; return; } if (probe > 0) probe -= rdt; ruheZeit += rdt;
      proben[messN++] = rdt; if (messN < proben.length) return; messN = 0; proben.sort(); const ms = proben[proben.length >> 1] * 1000; v.stats.ms = ms;
      if (ms < (szene === 'menu' ? 40 : 20.5)) { schlecht = 0; if (stufe > 0 && !fest && ruheZeit > warten && szene === 'kampf' && game && game.state === 'bereit' && !geist) { probe = 12; ruheZeit = 0; messFrist = 0.8; stufeSetzen(stufe - 1); } return; } // im Menü erst ab 40 ms: Safari taktet eingebettete Seiten vor der ersten Berührung auf 30 Bilder
      if (fest || stufe >= STUFEN.length - 1 || ++schlecht < 2) return; schlecht = 0; messFrist = 0.8; ruheZeit = 0; if (probe > 0) { probe = 0; warten = Math.min(240, warten * 2); }
      if (vorher && stufe >= 3 && ms > vorher * 0.93) { fest = true; stufeSetzen(1); return; } // bringt nichts (Stromsparmodus): lieber wieder schön
      if (!vorher) vorher = ms; stufeSetzen(stufe + 1);
    }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); verloren = true; }, false);
    Object.defineProperty(v, 'verloren', { get: () => verloren });
    canvas.addEventListener('webglcontextrestored', () => { // alles auf der Grafikkarte Gemalte ist weg: Planeten und Nebel neu malen, Orte neu bauen
      verloren = false; messFrist = 2; TD.Basis.vergessen(); allFuer = ''; allTex = null; schattenFuer = ''; const o = bOrt && bO; for (const n in basis) { basis[n].dispose(); delete basis[n]; } if (o) { basisAus(); flug = null; post.u.tor.value.w = 0; v.zeig(Object.assign({}, o, { sprung: false })); v.flugEnde(); } }, false);

    /* ---------- Schattenbild: eng um das Feld gelegtes Tiefenbild aus Sicht der Sonne ---------- */
    const sonnenKam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 40); sonnenKam.layers.set(1); let schattenFuer = '';
    function schattenBild() {
      const L = Modelle.sonne, s = STUFEN[stufe].sch, rt = Modelle.schattenRT; const hs = bOrt && bOrt.schatten; if ((szene !== 'kampf' && !schauAn && !hs) || !s) { L.sArt.value.x = 0; return; }
      if (szene === 'menu' && !hs && schattenKraft < 0.02) { L.sArt.value.x = 0; return; } // während sich die Welt umbaut
      const key = (hs ? 'halle' + hs.x : raumFuer) + s; if (schattenFuer !== key) {
        schattenFuer = key; const c = sonnenKam; c.position.copy(L.sRicht.value).multiplyScalar(20); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateMatrixWorld(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let i = 0; i < 8; i++) { if (hs) tmpV.set(i & 1 ? hs.x : -hs.x, i & 2 ? hs.y1 : hs.y0, i & 4 ? hs.z1 : hs.z0); else tmpV.set(i & 1 ? BB / 2 + 0.2 : -BB / 2 - 0.2, i & 2 ? 1.1 : -0.2, i & 4 ? BT / 2 + 0.6 : -BT / 2 - 1.8); tmpV.applyMatrix4(c.matrixWorldInverse); x0 = Math.min(x0, tmpV.x); x1 = Math.max(x1, tmpV.x); y0 = Math.min(y0, tmpV.y); y1 = Math.max(y1, tmpV.y); z0 = Math.min(z0, -tmpV.z); z1 = Math.max(z1, -tmpV.z); }
        Object.assign(c, { left: x0, right: x1, bottom: y0, top: y1, near: z0 - 4, far: z1 + 2 }); c.updateProjectionMatrix(); rt.setSize(s, s); L.sMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); L.sArt.value.set((ort || (schau && schau.w) || {}).stark || 0.8, 1.15 / s, 1.15 / s);
      }
      L.sArt.value.x = ((ort || (schau && schau.w) || {}).stark || 0.8) * (finale ? clamp(1 - (finale.t - finale.c) * 3, 0, 1) : szene === 'menu' && !hs ? schattenKraft : 1); scene.overrideMaterial = Modelle.schattenStoff; renderer.setRenderTarget(rt); renderer.render(scene, sonnenKam); scene.overrideMaterial = null;
      if (szene === 'kampf') { renderer.autoClear = false; sonnenKam.layers.set(2); renderer.render(scene, sonnenKam); sonnenKam.layers.set(1); renderer.autoClear = true; }
    }

    /* ---------- Bild ---------- */
    v.attach = function (g) { game = g || null; v.lesen = false; film.t = 9; frisch = true; spielLeeren(); if (kern) kern.root.visible = true; felderBauen(); v.tempo = 1; lupe = stopp = 0; };
    function wellenLegen(rdt) {
      const u = post.u.w.value; let i = 0;
      if (game) for (const q of game.holes) { if (i > 1) break; tmpV.set(wx(q.x), 0.3, wz(q.y)).project(kam); u[i++].set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5, 0.2 * K.z, voll() ? -0.045 * Math.min(1, q.t * 2) : 0); }
      const ab = i; for (; i < 4; i++) { const w = wellen[i]; w.t += rdt; const k = w.t / w.d; if (k >= 1) { u[i].w = 0; continue; } tmpV.set(w.x, w.y, w.z).project(kam); u[i].set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5, w.r * (1 - (1 - k) * (1 - k)), w.s * (1 - k)); } for (let j = 0; j < ab; j++) wellen[j].t += rdt;
    }
    v.frame = function (dt) {
      // Bildtakt: höchstens etwa 60 Bilder, in Pausen und im Menü 30 bzw. 60. Ausgelassene Zeit wird aufgehoben.
      const jetzt = performance.now() / 1000; dt = clamp(dt || 0, 0, 0.1); offen += dt; ruhend = dt > 0 ? 0 : ruhend + 1; const sparsam = ruhend > 30;
      if (!zwang && (offen > 0 ? offen / Math.max(0.05, v.tempo) : jetzt - letzteUhr) < (sparsam ? 0.0255 : 0.0105)) return false;
      zwang = false; dt = Math.min(offen, 0.1); offen = 0; if (sparsam) messFrist = Math.max(messFrist, 0.3);
      const rdt = clamp(jetzt - letzteUhr, 0, 0.1); messen(jetzt - letzteUhr); letzteUhr = jetzt; uhr += rdt; zeit += dt; if (verloren || !szene) return false;
      if (stopp > 0) stopp -= rdt; if (lupe > 0) lupe -= rdt; v.tempo = v.lesen ? 0.05 : stopp > 0 ? 0.03 : lupe > 0 ? lerp(1, 0.22, Math.min(1, lupe * 2.2)) : 1;
      bild.leeren(); balken.leeren(); strahlen.leeren(); kamera(rdt);
      { const a = szene === 'menu' ? (K.blick ? K.blick.gier * 0.5 : 0) : K.a || 0, n = szene === 'menu' ? (bOrt && K.blick ? K.blick.nick - 0.4 : 0) : K.a == null ? 0 : K.n - 0.78; raumMat.uniforms.k.value.set(Math.min(1, K.W / K.H * 2) * 0.88, Math.min(1, K.H / K.W / 2) * 0.93, clamp(K.ox * 0.008 - a * 0.17, -0.06, 0.06), clamp(-K.oz * 0.008 - n * 0.12, -0.034, 0.034)); } raumMat.uniforms.hell.value = 1; raumMat.uniforms.b.value = bOrt || !raumTex ? allMalen() : raumTex; raumMat.uniforms.b2.value = raumAlt || raumTex; if (bOrt) raumMat.uniforms.m.value = 0;
      if (szene === 'menu') buehneBild(dt || rdt); else if (game) { Welten.zeit.value = zeit + uhr * 0.4; Welten.hinweis.value = lerp(Welten.hinweis.value, game.state === 'welle' ? 0.12 : 0.75, 0.05); if (finale) finaleSchritt(dt, rdt); if (ort && !(finale && finale.t >= finale.c)) ort.update(uhr, dt, fx); kreuzerZeigen(dt); turmSync(dt); gegnerSync(dt); leichenSchritt(dt, rdt); salvenSchritt(dt); torSchritt(rdt); kernZeichnen(dt); felderBild(dt); if (!finale || finale.t < finale.b) seileZeichnen(dt, rdt); kraefteBild(dt); beute(dt); spurenLegen(dt); vorschau(rdt); frisch = false; schuesse(dt); bogenSchritt(dt); saeulenSchritt(dt); }
      himmelBild(dt, rdt); lichterLegen(rdt); tiefe(); stimmung(); teilchenSchritt(szene === 'menu' ? rdt : dt); zahlenSchritt(dt); fliegerSchritt(rdt); truemmerSchritt(dt); bild.fertig(); balken.fertig(); strahlen.fertig(); strahlen.mat.uniforms.zeit.value = zeit;
      kalt = lerp(kalt, game && game.freeze > 0 ? 1 : 0, Math.min(1, rdt * 7)); if (kalt < 0.005) kalt = 0; rot = Math.max(0, rot - rdt * 1.4); blitz = Math.max(0, blitz - rdt * 1.3);
      const u = post.u; u.rot.value = rot; u.kalt.value = kalt; u.hell.value = blitz; u.z.value = uhr % 7; wellenLegen(rdt);
      if (szene === 'menu' && bauSchritt(wunsch && !weltFertig(wunsch) ? 8 : flug || (schau && schau.laeuft) ? 2 : 5)) { /* Welten gehen vor */ } else if (warm && (szene === 'menu' || performance.now() < vorhangBis || ++warmTakt % 6 === 0)) { messAus = true; try { const t0 = performance.now(); do { const q = warm.next(); if (q.done) { warm = null; break; } if (q.value === 1) break; } while (performance.now() - t0 < (szene === 'menu' ? 5 : performance.now() < vorhangBis ? 14 : 1)); } catch (e) { warm = null; } }
      renderer.info.reset(); schattenBild(); renderer.setRenderTarget(post.ziel); renderer.setClearColor(0, 1); renderer.render(scene, kam); v.stats.calls = renderer.info.render.calls; v.stats.tri = renderer.info.render.triangles; post.raus(); return true;
    };
    v.intern = { renderer, scene, kam, K, tuerme, gegner, bild, stufeSetzen, explosion, get warm() { return !!warm; } }; // nur für Tests
    stufeSetzen(0); { const r = Modelle.schattenRT; r.setSize(4, 4); renderer.setRenderTarget(r); renderer.clear(); renderer.setRenderTarget(null); } // ohne angelegtes Schattenbild zeichnet die Grafikkarte die Modelle nicht
    return v;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
