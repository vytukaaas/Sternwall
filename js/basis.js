/* Sternwall – der Kreuzer als Zuhause: die Orte der Menüwelt in echtem 3D.
   aussen = Kreuzer im All über dem Planeten, halle = Hangar im Schiffsinneren.
   Jeder Ort kennt Kamerapunkte (blick) und zeichnet sich selbst (bild). Die Fahrten dazwischen steuert view.js. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, T3 = root.THREE, M = TD.Models;
  const Basis = TD.Basis = {};
  const { sin, cos, abs, max, min, floor, hypot, sqrt } = Math, TAU = Math.PI * 2, H = Math.PI / 2, PI = Math.PI;
  const clamp = TD.clamp, lerp = TD.lerp, V3 = (x, y, z) => new T3.Vector3(x, y, z);
  const F = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  /* ================= Sterne: echte Punkte im Raum, bei schneller Fahrt werden sie zu Strichen ================= */
  Basis.sterne = function () {
    const N = 5200, r = TD.rng(5), p = [], q = [], e = [], ende = []; for (let i = 0; i < N; i++) { const a = [r(), r(), r()], g = r(); p.push(...a); q.push(g); if (i < 1800) for (let k = 0; k < 2; k++) { e.push(...a); ende.push(k, g); } }
    const u = { R: { value: 60 }, zug: { value: V3(0, 0, 0) }, px: { value: 2 }, zeit: { value: 0 }, an: { value: 1 } }, lage = `uniform float R; vec3 lage(vec3 p) { vec3 c = cameraPosition * .35; return (fract(p - c / (2. * R)) - .5) * 2. * R + cameraPosition; }`;
    const mat = (vs, fs) => new T3.ShaderMaterial({ uniforms: u, vertexShader: lage + vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: T3.AdditiveBlending });
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g.setAttribute('gr', new T3.Float32BufferAttribute(q, 1));
    const punkte = new T3.Points(g, mat('attribute float gr; uniform float px, zeit; varying vec3 vF; void main() { vec4 m = viewMatrix * vec4(lage(position), 1.); gl_Position = projectionMatrix * m; float g = pow(gr, 9.); gl_PointSize = px * (.9 + 2.6 * g); vF = mix(vec3(.62, .78, 1.), vec3(1., .86, .7), step(.8, fract(gr * 17.))) * (.5 + .8 * gr) * (.8 + .2 * sin(zeit * (1. + 3. * gr) + gr * 60.)); }', 'uniform float an; varying vec3 vF; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vF * an * smoothstep(1., .25, d), 1.); }'));
    const l = new T3.BufferGeometry(); l.setAttribute('position', new T3.Float32BufferAttribute(e, 3)); l.setAttribute('en', new T3.Float32BufferAttribute(ende, 2));
    const striche = new T3.LineSegments(l, mat('attribute vec2 en; uniform vec3 zug; varying float vA; void main() { vec3 q = lage(position) + zug * en.x * (.5 + en.y); vA = 1. - en.x; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }', 'uniform float an; varying float vA; void main() { gl_FragColor = vec4(vec3(.6, .85, 1.) * vA * an, 1.); }'));
    const gruppe = new T3.Group(); for (const m of [punkte, striche]) { m.frustumCulled = false; m.renderOrder = -9; gruppe.add(m); }
    return { gruppe, bild(t, px, zug) { u.zeit.value = t; u.px.value = px; if (zug) u.zug.value.copy(zug); striche.visible = !!zug && zug.lengthSq() > 0.02; } };
  };

  /* ================= Planeten: Oberfläche einmal auf der Grafikkarte gemalt, danach nur noch abgelesen ================= */
  // Farben tief → hoch, m = Meereshöhe, w = Wolken, g = Glut in den Senken, r = Ringe, s = Streckung der Muster
  const PLANET = {
    mond: { f: ['#4A4D58', '#7E818C', '#B4B4BC', '#E6E4E2'], luft: '#8FB4FF', dunst: 0.25, m: 0, w: 0, s: 3.2, krater: 1 },
    glut: { f: ['#2A0F0C', '#4A1C14', '#7A3420', '#A8583A'], luft: '#FF7A3C', dunst: 0.9, m: 0.44, g: '#FF6A1E', w: 0.25, s: 2.6 },
    eis: { f: ['#2E6FB4', '#7FB8E6', '#CFE8F8', '#FFFFFF'], luft: '#8FD8FF', dunst: 0.9, m: 0.42, w: 0.4, s: 2.4, r: 1 },
    dschungel: { f: ['#0E4A5E', '#1C7A5A', '#46B06A', '#B78CE8'], luft: '#6CFFD0', dunst: 1, m: 0.46, w: 0.5, s: 2.8 },
    station: { f: ['#0E3E86', '#3F8A56', '#B08A54', '#EDE6DA'], luft: '#6FB8FF', dunst: 1, m: 0.52, w: 0.75, s: 2.2, lichter: 1 },
    wrack: { f: ['#2A1D44', '#4E3576', '#7C5AA8', '#D8A8FF'], luft: '#B48CFF', dunst: 0.8, m: 0.4, g: '#7A4CFF', w: 0.3, s: 3.4 },
    meer: { f: ['#0C5E8E', '#2FC0BE', '#F2D9A8', '#FF9E8A'], luft: '#7DF6FF', dunst: 1, m: 0.62, w: 0.6, s: 2.6, r: 1 },
    nest: { f: ['#1C0A24', '#43204E', '#7E3E58', '#C8B08A'], luft: '#C8FF5A', dunst: 0.9, m: 0.46, g: '#A8FF3A', w: 0.2, s: 3.8 }
  };
  const RAUSCH = `float ha(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float no(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(ha(i), ha(i + vec3(1, 0, 0)), f.x), mix(ha(i + vec3(0, 1, 0)), ha(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ha(i + vec3(0, 0, 1)), ha(i + vec3(1, 0, 1)), f.x), mix(ha(i + vec3(0, 1, 1)), ha(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float fb(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * no(p); p = p * 2.03 + 11.7; a *= .5; } return s; }`;
  // Malprogramme leben die ganze Zeit: Das Übersetzen dauert auf manchen Geräten eine halbe Sekunde, deshalb stehen Farben und Muster in Uniforms
  const MAL_VS = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', gemalt = new Map(), stoffe = {}; let malNetz = null, malKam = null, malSz = null, kugelGeo = null;
  const PLANET_FS = krater => `varying vec2 vUv; uniform vec3 c0, c1, c2, c3; uniform float mass, ort, meer, kappe; ${RAUSCH}
        void main() { float a = vUv.x * 6.2831853, b = (vUv.y - .5) * 3.1415927; vec3 n = vec3(cos(b) * cos(a), sin(b), cos(b) * sin(a)), p = n * mass + ort;
          float w = fb(p * .9 + 5.), h = fb(p + w * 1.3), e = fb(p * 3.1 + 2.); h = clamp((h - .3) * 1.9, 0., 1.) * .82 + e * .2;
          ${krater ? 'for (int k = 0; k < 3; k++) { float s = 3.5 * pow(2.1, float(k)); vec3 q = n * s, i = floor(q); float m = 9.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 o = i + vec3(x, y, z); vec3 r = o + vec3(ha(o), ha(o + 7.3), ha(o + 3.1)); m = min(m, length(q - r) / (.25 + .5 * ha(o + 1.7))); } h += (smoothstep(.55, .85, m) * (1. - smoothstep(.85, 1.15, m)) * .3 - (1. - smoothstep(.3, .8, m)) * .28) / float(k + 1); }' : ''}
          vec3 c = mix(c0, c1, smoothstep(.18, .46, h)); c = mix(c, c2, smoothstep(.45, .66, h)); c = mix(c, c3, smoothstep(.66, .88, h)); c *= .82 + .36 * e;
          if (meer > 0.) c = mix(c0 * (.75 + .5 * h), c, smoothstep(meer - .02, meer + .02, h));
          if (kappe > 0.) c = mix(c, vec3(.74, .84, .95) * (.55 + .85 * e), smoothstep(.86, .95, abs(n.y) + .3 * (e - .5)));
          gl_FragColor = vec4(c, clamp(h, 0., 1.)); }`;
  const WOLKEN_FS = `varying vec2 vUv; ${RAUSCH} void main() { float a = vUv.x * 6.2831853, b = (vUv.y - .5) * 3.1415927; vec3 n = vec3(cos(b) * cos(a), sin(b) * 1.8, cos(b) * sin(a)) * 2.4; float w = fb(n + 3.), v = fb(n * 1.3 + w * 2.2); gl_FragColor = vec4(vec3(smoothstep(.42, .7, v)), 1.); }`;
  const NEBEL_FS = `varying vec2 vUv; uniform vec3 c0, c1, c2; uniform float ort; ${RAUSCH}
      void main() { vec3 p = vec3(vUv * vec2(2.2, 4.4), ort); float w = fb(p), v = fb(p * 1.4 + vec3(w * 2.6, w * 1.7, 0.)), e = fb(p * 3.2 + v * 2.), band = exp(-pow((vUv.y - .74 - (vUv.x - .5) * .34) * 3.2, 2.));
        float d = smoothstep(.36, .82, v) * (.35 + .9 * band); vec3 c = vec3(.012, .016, .042) + mix(c0, c1, smoothstep(.35, .65, w)) * d * 1.25 + c2 * pow(smoothstep(.5, .9, e), 2.) * d * .55; c *= 1. - .55 * smoothstep(.5, .72, fb(p * 1.9 + 20.)) * band;
        gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - .5) / 200., 1.); }`;
  function malStoff(n) {
    if (!stoffe[n]) { const u = {}; for (const k of ['c0', 'c1', 'c2', 'c3']) u[k] = { value: new T3.Vector3() }; for (const k of ['mass', 'ort', 'meer', 'kappe']) u[k] = { value: 0 }; stoffe[n] = new T3.ShaderMaterial({ depthTest: false, depthWrite: false, blending: T3.NoBlending, uniforms: u, vertexShader: MAL_VS, fragmentShader: n === 'nebel' ? NEBEL_FS : n === 'wolken' ? WOLKEN_FS : PLANET_FS(n === 'krater') }); }
    if (!malSz) { malSz = new T3.Scene(); malKam = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); malNetz = new T3.Mesh(g); malNetz.frustumCulled = false; malSz.add(malNetz); }
    return stoffe[n];
  }
  function male(renderer, n, werte, b, h, art) {
    const mat = malStoff(n); for (const k in werte) { const w = werte[k], z = mat.uniforms[k]; if (Array.isArray(w)) z.value.set(...w); else z.value = w; }
    const rt = new T3.WebGLRenderTarget(b, h, Object.assign({ depthBuffer: false, minFilter: T3.LinearFilter, magFilter: T3.LinearFilter }, art)), alt = renderer.getRenderTarget(); malNetz.material = mat; renderer.setRenderTarget(rt); renderer.render(malSz, malKam); renderer.setRenderTarget(alt); return rt;
  }
  // Übersetzt alle Malprogramme nebenher, damit später nichts darauf wartet
  Basis.vorab = function (renderer) {
    if (!renderer.compileAsync) return; const alt = renderer.getRenderTarget(), z = new T3.WebGLRenderTarget(4, 4, { depthBuffer: false }), L = []; renderer.setRenderTarget(z);
    for (const n of ['nebel', 'planet', 'krater', 'wolken']) { const mat = malStoff(n); malNetz.material = mat; L.push(renderer.compileAsync(malSz, malKam)); } renderer.setRenderTarget(alt); return Promise.all(L).then(() => z.dispose(), () => z.dispose());
  };
  function malen(renderer, id) {
    if (gemalt.has(id)) return gemalt.get(id); const P = PLANET[id] || PLANET.mond, c = P.f.map(F), rt = male(renderer, P.krater ? 'krater' : 'planet', { c0: c[0], c1: c[1], c2: c[2], c3: c[3], mass: P.s, ort: id.length * 3.7, meer: P.g ? 0 : P.m, kappe: id === 'station' || id === 'eis' ? 1 : 0 }, 1024, 512, { minFilter: T3.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: T3.RepeatWrapping });
    rt.texture.anisotropy = 4; gemalt.set(id, rt.texture); return rt.texture;
  }
  Basis.vergessen = function () { gemalt.clear(); wolkenBild = null; }; // nach Grafikverlust
  let wolkenBild = null;
  const wolken = renderer => wolkenBild || (wolkenBild = male(renderer, 'wolken', {}, 512, 256, { wrapS: T3.RepeatWrapping }).texture);
  // Nebel im Hintergrund des Kreuzers, in den Farben des Schauplatzes
  Basis.nebel = (renderer, farbe, saat) => male(renderer, 'nebel', { c0: F(farbe.n1), c1: F(farbe.n2), c2: F(farbe.b), ort: saat * 3.7 }, 512, 1024);
  const VORM = { transparent: true, depthWrite: false, blending: T3 && T3.CustomBlending, blendSrc: T3 && T3.OneFactor, blendDst: T3 && T3.OneMinusSrcAlphaFactor, blendEquation: T3 && T3.AddEquation };
  // Ein Planet mit Radius 1; licht = Richtung zur Sonne (Welt)
  Basis.planet = function (renderer, id, licht) {
    const P = PLANET[id] || PLANET.mond, L = V3(...licht).normalize(), u = { b: { value: malen(renderer, id) }, w: { value: wolken(renderer) }, l: { value: L }, t: { value: 0 }, luft: { value: new T3.Color(...F(P.luft)) }, glut: { value: new T3.Color(...F(P.g || '#000000')) }, hell: { value: 1 } };
    kugelGeo = kugelGeo || new T3.SphereGeometry(1, 72, 48);
    const VS = 'varying vec3 vN, vW, vO; void main() { vO = position; vN = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
    const kugel = new T3.Mesh(kugelGeo, new T3.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: `uniform sampler2D b, w; uniform vec3 l, luft, glut; uniform float t, hell; varying vec3 vN, vW, vO;
      vec4 ab(vec2 q) { return texture2D(b, q); }
      void main() { vec3 o = normalize(vO), N = normalize(vN), V = normalize(cameraPosition - vW); float lng = atan(o.z, o.x) / 6.2831853; vec2 q = vec2(lng, asin(clamp(o.y, -1., 1.)) / 3.1415927 + .5), d = vec2(1. / 1024., 1. / 512.) * 1.5;
        vec2 gx = vec2(dFdx(fract(lng)), dFdy(fract(lng))), gy = vec2(dFdx(fract(lng + .5)), dFdy(fract(lng + .5))), gl = dot(abs(gx), vec2(1.)) < dot(abs(gy), vec2(1.)) ? gx : gy, gb = vec2(dFdx(q.y), dFdy(q.y));
        vec4 c = textureGrad(b, q, vec2(gl.x, gb.x), vec2(gl.y, gb.y)); float hx = textureGrad(b, q + vec2(d.x, 0.), vec2(gl.x, gb.x), vec2(gl.y, gb.y)).a - c.a, hy = textureGrad(b, q + vec2(0., d.y), vec2(gl.x, gb.x), vec2(gl.y, gb.y)).a - c.a;
        vec3 ost = normalize(cross(vec3(0., 1., 0.), N) + vec3(1e-4)), nord = cross(N, ost), n = normalize(N + (ost * hx - nord * hy) * ${P.krater ? '7.' : '4.5'}); float s = dot(N, l), li = max(dot(n, l), 0.) * smoothstep(-.12, .2, s);
        float wo = textureGrad(w, q + vec2(t * .0016, 0.), vec2(gl.x, gb.x), vec2(gl.y, gb.y)).r * ${P.w.toFixed(2)}, ws = textureGrad(w, q + vec2(t * .0016 + .006, .004), vec2(gl.x, gb.x), vec2(gl.y, gb.y)).r * ${P.w.toFixed(2)};
        vec3 k = c.rgb * (li * 1.35 * (1. - ws * .55) + .025); ${P.m && !P.g ? `float na = 1. - smoothstep(${(P.m - 0.03).toFixed(2)}, ${P.m.toFixed(2)}, c.a); k += na * pow(max(dot(N, normalize(l + V)), 0.), 60.) * .7 * vec3(1., .93, .8);` : ''}
        ${P.g ? `float gl2 = 1. - smoothstep(.16, ${P.m.toFixed(2)}, c.a); k += glut * gl2 * gl2 * (1.1 + .25 * sin(t * .8 + c.a * 40.));` : ''}
        ${P.lichter ? 'float st = step(.52, c.a) * smoothstep(.55, .75, c.r + c.g) * smoothstep(.12, -.18, s); k += vec3(1., .72, .35) * st * step(.72, fract(sin(dot(floor(q * vec2(900., 450.)), vec2(12.98, 78.2))) * 43758.5)) * .9;' : ''}
        k = mix(k, vec3(1.) * (.04 + max(s, 0.) * 1.1), wo); float ra = pow(1. - max(dot(N, V), 0.), 2.6); k += luft * ra * smoothstep(-.3, .55, s) * ${(P.dunst * 0.95).toFixed(2)};
        k = mix(k, .6 + .3 * (1. - exp(-(k - .6) * 1.2)), step(.6, k)); /* helle Flächen nicht ausbrennen lassen */ gl_FragColor = vec4(k * hell, 1.); }` })); kugel.frustumCulled = false; kugel.renderOrder = -8;
    const hof = new T3.Mesh(kugelGeo, new T3.ShaderMaterial(Object.assign({}, VORM, { side: T3.BackSide, uniforms: u, vertexShader: VS, fragmentShader: `uniform vec3 l, luft; uniform float hell; varying vec3 vN, vW, vO; void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float r = max(-dot(N, V), 0.), a = pow(smoothstep(0., .42, r), 2.2) * smoothstep(-.45, .5, dot(N, l)) * ${(P.dunst * 0.85).toFixed(2)}; gl_FragColor = vec4(luft * a * hell, a * .25); }` }))); hof.scale.setScalar(1.07); hof.frustumCulled = false; hof.renderOrder = -8.5;
    const gruppe = new T3.Group(), dreh = new T3.Group(); dreh.add(kugel); gruppe.add(hof, dreh); gruppe.rotation.z = 0.25; let ring = null;
    if (P.r) { const g = new T3.RingGeometry(1.35, 2.15, 96, 1); g.rotateX(-H); ring = new T3.Mesh(g, new T3.ShaderMaterial(Object.assign({}, VORM, { side: T3.DoubleSide, uniforms: u, vertexShader: 'varying float vR; varying vec3 vW; void main() { vR = length(position.xz); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'uniform vec3 luft; uniform float hell; varying float vR; void main() { float x = (vR - 1.35) / .8, a = smoothstep(0., .06, x) * smoothstep(1., .9, x) * (.35 + .4 * sin(x * 46.) * sin(x * 17.) + .3 * step(.5, fract(x * 5.3))); a = clamp(a, 0., 1.) * .62; gl_FragColor = vec4(mix(luft, vec3(1.), .55) * a * hell, a * .8); }' }))); ring.renderOrder = -7; ring.frustumCulled = false; gruppe.add(ring); }
    return { gruppe, dreh, u, id, bild(t) { u.t.value = t; dreh.rotation.y = t * 0.012; }, dispose() { gruppe.removeFromParent(); kugel.material.dispose(); hof.material.dispose(); if (ring) { ring.geometry.dispose(); ring.material.dispose(); } } };
  };

  /* ================= Außen: der Kreuzer über dem Planeten ================= */
  Basis.aussen = function (E) {
    const gruppe = new T3.Group(), LICHT = [-0.62, 0.55, 0.5], schiff = M.kreuzer(), jets = [0, 1].map(() => M.hero('falke')); schiff.root.traverse(q => q.layers.disable(1)); gruppe.add(schiff.root); for (const j of jets) gruppe.add(j.root);
    let planet = null, sprung = 9, rolle = 1; const punkte = { heim: [], dock: [], tor: [], weit: [] };
    for (const s of [-1, 1]) for (const q of [-1, 1]) { punkte.heim.push(V3(s * 1.72 - 0.12, q * 0.62 + 0.1, s * -0.75)); punkte.dock.push(V3(s * 1.85 - 0.1, q * 0.95 + 0.02, 0)); punkte.tor.push(V3(-0.05 + s * 0.16, -0.12 + q * 0.07, 0.42)); punkte.weit.push(V3(s * 2.6, q * 1.6 - 0.4, 0)); }
    const O = {
      gruppe, schiff, licht: { richt: LICHT, sonne: [1.75, 1.62, 1.45], himmel: [0.24, 0.3, 0.5], boden: [0.16, 0.24, 0.42] }, schatten: null, all: true,
      planetSetzen(id) { if (planet && planet.id === id) return; if (planet) planet.dispose(); planet = Basis.planet(E.renderer, id, [-0.75, 0.62, 0.35]); planet.gruppe.position.set(3.2, -11.6, -9.5); planet.gruppe.scale.setScalar(8.6); gruppe.add(planet.gruppe); },
      ausbau(st) { schiff.ausbau(st); },
      springen() { sprung = 0; },
      impuls(teil) { const p = schiff.punkt(teil), f = E.FA(), c = '#' + f.map(q => Math.round(clamp(q, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); schiff.lade[teil] = 1; E.neu('schein', p.x, p.y, p.z, 0.55, 0.3, 2.4, c, 1, 1); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, q = E.neu('glanz', p.x, p.y, p.z, 0.45 + 0.3 * Math.random(), 0.1, 0.01, i % 3 ? c : '#FFFFFF', 1, 1); q.vx = 1.6 * cos(a); q.vy = 1.6 * sin(a); q.vz = 0.8 * (Math.random() - 0.3); } },
      gruss() { if (rolle >= 1) rolle = 0; }, // Jäger rollen, wenn man das Bild antippt
      blick(name, t, ruhig) {
        const w = ruhig ? 0 : 1; if (name === 'tor') return { p: punkte.tor, gier: 0.12, nick: 5, fov: 30 };
        if (name === 'dock') return { p: punkte.dock, gier: 0.42 * w * sin(t * 0.2) - 0.1, nick: 20 + 3 * w * sin(t * 0.17), fov: 27 };
        if (name === 'weit') return { p: punkte.weit, gier: 0.35 + 0.08 * w * sin(t * 0.1), nick: 9, fov: 30 };
        return { p: punkte.heim, gier: 0.1 + 0.07 * w * sin(t * 0.19), nick: 13 + 1.5 * w * sin(t * 0.23), fov: 30 };
      },
      bild(dt, t, o) {
        if (planet) planet.bild(t); sprung += dt; const k = clamp(1 - sprung / 0.9, 0, 1), an = k * k * k, R = schiff.root, c1 = E.bild; R.position.set(-26 * an, 0.05 * sin(t * 0.6), 4 * an); R.rotation.set(0.1, 0.34, 0.02 * sin(t * 0.4)); R.scale.set(1 + 5 * an, 1, 1);
        if (o.kraft) schiff.lade[o.kraft] = max(schiff.lade[o.kraft], 0.45 + 0.25 * sin(t * 4)); schiff.update(dt, t); R.updateMatrixWorld(true);
        const v = V3(0, 0, 0), l = (x, y, z) => v.set(x, y, z).applyMatrix4(R.matrixWorld);
        for (const z of [-0.3, 0.3]) { l(-1.8, 0, z); const g = 0.62 + 0.08 * sin(t * 21 + z * 9), X = v.x, Y = v.y, Z = v.z; c1.setz('schein', X, Y, Z, g, g, 0, 0.5, 0.88, 1, 1, 1, 0); l(-2.75 - 0.15 * sin(t * 17), 0, z); E.strahlen.setz(v.x, v.y, v.z, X, Y, Z, 0.02, 0.13, 0.5, 0.88, 1, 1.1, 9, 1.4); if (dt > 0 && Math.random() < 0.5) { l(-1.8, 0, z); const p = E.neu('funke', v.x, v.y, v.z, 0.9, 0.12, 0.02, '#8FDCFF', 0.7, 1); l(-4.4, 0, z); p.vx = v.x - X; p.vy = (v.y - Y); p.vz = v.z - Z; } }
        l(-0.25, -0.12, 0.45); c1.setz('schein', v.x, v.y, v.z, 0.75, 0.4, 0, 1, 0.72, 0.36, 0.5 + 0.08 * sin(t * 3), 1, 0); // warmes Licht aus dem Hangartor
        if (sin(t * 2.4) > 0.86) for (const z of [-1, 1]) { l(-1.0, 0.05, z * 0.92); c1.setz('schein', v.x, v.y, v.z, 0.45, 0.45, 0, z > 0 ? 0.4 : 1, z > 0 ? 1 : 0.35, z > 0 ? 0.6 : 0.3, 1, 1, 0); }
        if (o.kraft) { const p = schiff.punkt(o.kraft), g = 0.95 + 0.15 * sin(t * 4), f = E.FA(); c1.setz('schein', p.x, p.y, p.z, g, g, 0, f[0], f[1], f[2], 0.6, 1, 0); c1.setz('reif', p.x, p.y, p.z, g * 0.7, g * 0.7, 0, f[0], f[1], f[2], 0.5, 1, 0); }
        rolle = min(1, rolle + dt * 1.1); // zwei Jäger auf Streife
        jets.forEach((j, i) => { const a = t * 0.42 + i * 0.32, rx = 2.7, rz = 2.1, x = rx * cos(a), z = rz * sin(a) - 0.3, y = 0.5 + 0.55 * sin(a * 1.0 + 0.8) - i * 0.12, vx = -rx * sin(a), vz = rz * cos(a), w = Math.atan2(vz, vx); j.root.position.set(x, y, z); j.root.rotation.set(0.35 + TAU * rolle * rolle * (3 - 2 * rolle), -w, 0, 'YXZ'); j.root.scale.setScalar(0.62); j.update({ a: w, vx: vx * 1.4, vy: vz * 1.4, stun: 0 }, dt, t); const c = cos(w), s = sin(w); c1.setz('schein', x - c * 0.2, y, z - s * 0.2, 0.26, 0.26, 0, 0.5, 0.88, 1, 1, 1, 0); if (dt > 0) E.neu('funke', x - c * 0.2, y, z - s * 0.2, 0.9, 0.07, 0.01, '#8FDCFF', 0.55, 1); });
        // ab und zu ein Komet
        const ko = (t % 23) / 3.2; if (ko < 1) { const x = lerp(7, -8, ko), y = lerp(4.6, 2.2, ko), z = -14; c1.setz('schein', x, y, z, 0.7, 0.7, 0, 0.8, 0.95, 1, sin(ko * PI), 1, 0); E.strahlen.setz(x + 3.4, y + 0.55, z, x, y, z, 0.02, 0.16, 0.6, 0.85, 1, sin(ko * PI), 6, 1.2); }
      },
      dispose() { schiff.dispose(); for (const j of jets) j.dispose(); if (planet) planet.dispose(); gruppe.removeFromParent(); }
    };
    return O;
  };

  /* ================= Halle: alle Türme auf einer Drehbühne, der gewählte steht vorn ================= */
  const TIEF = '#1B2338', STAHL = '#3A4660', HELL = '#AEB9CC', WEISS = '#E9EEF6', ORANGE = '#F08A2E', BLAU = '#2E6BC8', GELB = '#F2B32E';
  const RING = 4.3, NT = TD.TOWER_ORDER.length, TEIL = TAU / NT, BX = 6.6, ZH = -12, ZV = 3.4, TW = 3.4, TH = 2.6; // Ringmitte bei z = -RING, vorn ist der Ursprung
  let hallenNetz = null; // einmal gebaut, für immer gemerkt
  let hallenBau = null; // ein gemeinsamer Bau: Wer die Halle sofort braucht, führt ihn zu Ende
  Basis.halleVor = function* () { hallenBau = hallenBau || halleBauen(); while (!hallenNetz && !hallenBau.next().done) yield; };
  function* halleBauen() { // baut die Halle in Häppchen
    const B = M.bau(), r = TD.rng(19), T = M.T; B.zelle = 0.1; const add = (f, c, m, o) => B.add(f, c, m, o || M.ME);
    { const nx = 14, nz = 16, g = BX * 2 / nx, l = (ZV - ZH) / nz; for (let i = 0; i < nx; i++) { yield; for (let j = 0; j < nz; j++) { const x = -BX + g * (i + 0.5), z = ZH + l * (j + 0.5); add(M.box(g - 0.03, 0.12, l - 0.03, 0.02), (i * 3 + j * 5) % 7 ? (i + j) % 3 ? '#38435C' : '#313B54' : '#2C3750', T(x, -0.12, z), { metal: 0.55, gloss: 0.8, edge: 0.5 }); if (r() < 0.12) for (const q of [-1, 1]) add(M.box(0.05, 0.01, 0.05, 0.004), HELL, T(x + q * 0.36, -0.055, z + 0.36), M.ME); } } }
    // Laufschienen des Rings mit Licht, dazwischen Pfeile
    yield; for (const [R, f, o] of [[RING + 1.16, GELB, 0], [RING - 1.16, GELB, 0], [RING + 1.3, '#5CC8FF', 1], [RING - 1.3, '#5CC8FF', 1]]) { const w = M.wulst(R, o ? 0.016 : 0.035, 96); if (o) B.licht(w, T(0, -0.04, -RING), f, 0.95); else add(w, f, T(0, -0.05, -RING), M.LACK); }
    for (let i = 0; i < 40; i++) { const a = i * TAU / 40; add(M.box(0.34, 0.03, 0.07, 0.008), i % 2 ? '#20283C' : GELB, T((RING + 1.52) * sin(a), -0.05, -RING + (RING + 1.52) * cos(a), 0, a + 0.5, 0), M.LACK); }
    // Mitte: Sockel, über dem ein großer Kern schwebt
    yield; add(M.lathe([[0, 0], [1.1, 0], [1.04, 0.1, 'w'], [0.8, 0.13], [0.72, 0.3, 'w'], [0.5, 0.34], [0.44, 0.5, 'w'], [0.36, 0.53], [0, 0.53]], 40), '#4A5876', T(0, -0.06, -RING), M.ME); for (const [R, y] of [[0.93, 0.07], [0.61, 0.28], [0.38, 0.48]]) B.licht(M.wulst(R, 0.018, 48), T(0, y, -RING), '#7FE9FF', 0.95); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; add(M.box(0.15, 0.24, 0.11, 0.02), i % 2 ? ORANGE : STAHL, T(0.74 * sin(a), 0.13, -RING + 0.74 * cos(a), 0, a, 0), M.LACK); }
    // Seitenwände: Spanten, Paneele, Rohre, Leuchten
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { yield; const z = lerp(ZH + 0.4, ZV - 0.4, i / 8), x = s * (BX + 0.28); add(M.sweep(M.kurve([[x, -0.2, z], [x + s * 0.05, 2, z], [x - s * 0.3, 3.8, z], [x - s * 1.6, 5, z]], 12), M.eckig(0.28, 0.22, 0.05)), '#5A6883', null, M.LACK); add(M.box(0.12, 4.4, 1.85, 0.03), i % 2 ? '#29334C' : '#242D45', T(x + s * 0.22, 2, z + 0.9), M.MATT); B.licht(M.box(0.03, 1.5, 0.06, 0.008), T(x - s * 0.14, 1.5, z), i % 2 ? '#5CC8FF' : '#FFC46B', 0.9);
      add(M.box(0.1, 0.6, 1.1, 0.03), '#3B4864', T(x + s * 0.14, 2.3, z + 0.85), M.LACK); for (let q = 0; q < 3; q++) B.licht(M.box(0.02, 0.07, 0.2, 0.004), T(x + s * 0.085, 2.3 + (q - 1) * 0.16, z + 0.65 + 0.12 * q), ['#6BFF9A', '#5CC8FF', '#FFC46B'][q], 0.75); }
    yield; for (const s of [-1, 1]) for (const [h, f] of [[0.35, '#C9D2DF'], [0.52, ORANGE]]) { const p = []; for (let i = 0; i <= 10; i++) p.push([s * (BX + 0.12), h + 0.02 * sin(i * 2), lerp(ZH, ZV, i / 10)]); add(M.sweep(p, M.rund(0.05, 7)), f, null, M.LACK); }
    const kiste = (x, y, z, g, f, a) => { B.push(T(x, y - 0.06, z, 0, a || 0, 0)); add(M.box(g, g * 0.8, g, 0.03), f, T(0, g * 0.4, 0), M.LACK); add(M.box(g * 1.03, 0.04, g * 0.3, 0.01), TIEF, T(0, g * 0.8, 0), M.MATT); B.licht(M.box(0.07, 0.025, 0.012, 0.003), T(0, g * 0.45, g / 2 + 0.004), '#6BFF9A', 0.9); B.pop(); };
    for (const s of [-1, 1]) for (const [x, y, z, g, f, a] of [[6.0, 0, -9.6, 0.6, ORANGE, 0.2], [5.95, 0.48, -9.62, 0.42, BLAU, 0.6], [5.3, 0, -10.2, 0.5, WEISS, -0.3], [6.0, 0, 1.2, 0.55, BLAU, 0.4]]) kiste(s * x, y, z, g, s > 0 ? f : [WEISS, ORANGE, BLAU][floor(r() * 3)], a * s);
    // Stirnwand mit dem großen Tor
    yield; for (const s of [-1, 1]) { add(M.box(BX + 1.6 - TW, 5.6, 0.4, 0.05), '#2B3550', T(s * (TW + (BX + 1.6 - TW) / 2), 2.4, ZH), M.ME); for (let i = 0; i < 4; i++) add(M.box(0.6, 0.8, 0.1, 0.03), i % 2 ? '#3B4864' : '#46546F', T(s * (TW + 0.65), 0.6 + i * 1.05, ZH + 0.22), M.LACK); add(M.box(0.24, TH + 0.3, 0.55, 0.05), GELB, T(s * (TW + 0.06), TH / 2, ZH + 0.06), M.LACK); for (let i = 0; i < 7; i++) add(M.box(0.25, 0.1, 0.56, 0.01), '#20283C', T(s * (TW + 0.06), 0.2 + i * TH / 6.6, ZH + 0.065, 0, 0, s * 0.5), M.LACK); B.licht(M.box(0.04, TH, 0.06, 0.008), T(s * (TW - 0.09), TH / 2, ZH + 0.2), '#7FE9FF'); }
    add(M.box(TW * 2 + 0.6, 0.5, 0.6, 0.06), '#46546F', T(0, TH + 0.25, ZH + 0.05), M.LACK); add(M.box(BX * 2 + 3, 2.4, 0.4, 0.05), '#2B3550', T(0, TH + 1.7, ZH), M.ME); B.licht(M.box(TW * 2, 0.05, 0.05, 0.008), T(0, TH - 0.03, ZH + 0.2), '#7FE9FF'); add(M.box(TW * 2 + 0.4, 0.14, 0.7, 0.03), STAHL, T(0, -0.08, ZH + 0.1), M.ME); B.licht(M.plate([[-0.3, 0], [0, -0.14], [0.3, 0], [0, 0.14]], 0.03, 0.008), T(0, TH + 0.25, ZH + 0.37), '#7FE9FF', 0.9);
    for (const s of [-1, 1]) add(M.box(0.12, 0.16, ZV - ZH, 0.02), GELB, T(s * BX * 0.8, 4.2, (ZV + ZH) / 2), M.LACK);
    // Der Ring selbst: ein breites Band mit einer Plattform je Turm
    yield; const D = M.bau(); D.zelle = 0.09; D.add(M.lathe([[RING - 1.08, -0.05], [RING + 1.08, -0.05], [RING + 1.1, 0.0, 'w'], [RING + 1.04, 0.03], [RING - 1.04, 0.03], [RING - 1.1, 0.0, 'w'], [RING - 1.08, -0.05]], 112), '#2F3A54', null, { metal: 0.5, gloss: 0.75, edge: 0.6 });
    for (let k = 0; k < NT; k++) { yield; const a = k * TEIL; D.push(T(RING * sin(a), 0.03, RING * cos(a), 0, a, 0)); D.add(M.cyl(0.92, 0.07, 0.025, 36), '#4A5876', null, M.ME); D.add(M.wulst(0.86, 0.03, 40), WEISS, T(0, 0.07, 0), M.LACK); for (let i = 0; i < 6; i++) { const q = i * TAU / 6 + 0.26; D.add(M.box(0.16, 0.05, 0.12, 0.015), i % 3 ? STAHL : ORANGE, T(0.98 * cos(q), 0.02, 0.98 * sin(q), 0, -q, 0), M.LACK); } D.pop(); D.licht(M.box(0.05, 0.012, 1.5, 0.003), T(RING * sin(a + TEIL / 2), 0.034, RING * cos(a + TEIL / 2), 0, a + TEIL / 2, 0), '#5CC8FF', 0.8); }
    const gH = yield* B.geometryG(false, false), gR = yield* D.geometryG(false, false); hallenNetz = [gH, gR].map(g => { const m = new T3.Mesh(g, M.materials.land); m.frustumCulled = false; m.layers.enable(1); return m; }); hallenNetz[1].position.set(0, 0, -RING);
  };

  Basis.halle = function (E) {
    const gruppe = new T3.Group(), LICHT = { richt: [-0.34, 0.86, 0.4], sonne: [1.45, 1.38, 1.26], himmel: [0.4, 0.47, 0.66], boden: [0.22, 0.2, 0.26] }, NR = Object.fromEntries(TD.TOWER_ORDER.map((k, i) => [k, i]));
    const tuerme = {}; let wahl = null, hand = null, wink = 0, rot = 0, ziel = 0, tempo = 0, zieht = false, erst = true;
    const kernGeo = M.modulkern(), kerne = new T3.InstancedMesh(kernGeo, M.materials.netz, 48), farbe = new T3.Color(), mat4 = new T3.Matrix4(), qu = new T3.Quaternion(), eu = new T3.Euler(), sk = V3(1, 1, 1), v = V3(0, 0, 0); kerne.setColorAt(0, farbe.set('#ffffff')); kerne.frustumCulled = false; kerne.count = 0; gruppe.add(kerne);
    const arme = [M.arm(), M.arm()], leute = ['#F0803A', '#3E7BC9', '#3FA66B'].map(f => M.techniker(f)), drohnen = new T3.InstancedMesh(M.drohne(), M.materials.land, 3); drohnen.frustumCulled = false; for (const a of arme) gruppe.add(a.root); for (const l of leute) gruppe.add(l.root); gruppe.add(drohnen); arme.forEach((a, i) => { const s = i ? 1 : -1; a.root.position.set(s * 1.65, -0.06, -RING + 0.7); a.root.scale.setScalar(0.72); });
    const fern = Basis.planet(E.renderer, 'station', [-0.7, 0.5, 0.5]); fern.gruppe.position.set(9, 1.5, -50); fern.gruppe.scale.setScalar(11); gruppe.add(fern.gruppe);
    const ordnen = w => { w = (w + PI) % TAU; return (w < 0 ? w + TAU : w) - PI; }; // -π … π
    // Lage eines Turms auf dem Ring: x, z, Winkel und wie nah er der vorderen Mitte ist (0 … 1)
    const lage = k => { const w = ordnen(NR[k] * TEIL - rot), n = clamp(1 - abs(w) / TEIL, 0, 1); return { x: RING * sin(w), y: 0.03, z: -RING + RING * cos(w), w, vorn: n * n * (3 - 2 * n) }; };
    // Neue Modelle kosten Zeit: der vordere Turm sofort, die übrigen je Bild einer, von vorn nach hinten
    let offen = []; const kennung = q => [q.lvl, q.branch || '', q.opt, q.frei].join();
    const bauen = q => { const t = tuerme[q.k]; if (t) t.m.dispose(); tuerme[q.k] = { m: M.tower(q.k, q.lvl, q.branch || null, q.opt), id: kennung(q), w: 0, matt: 0, z: { aim: H, stats: { rate: 1 }, beams: [], heat: 0 }, ph: Math.random() * 9, q }; gruppe.add(tuerme[q.k].m.root); };
    const O = {
      gruppe, licht: LICHT, schatten: { x: 3.4, y0: -0.1, y1: 2.6, z0: -3.4, z1: 1.8 }, neu: true, all: true,
      quer() { if (!hallenNetz) for (const _ of Basis.halleVor()); if (hallenNetz[0].parent !== gruppe) gruppe.add(...hallenNetz); },
      // Türme so aufstellen, wie der Spielstand es sagt: [{ k, frei, lvl, branch, opt, kerne: [Farbe | null × 3], ruft, matt }]
      setzen(L, w) {
        const vor = w || wahl; offen = []; for (const q of L) { const t = tuerme[q.k]; if (t) t.q = q; if (t && t.id === kennung(q)) continue; if (q.k === vor) bauen(q); else offen.push(q); }
        if (vor) offen.sort((a, b) => abs(ordnen((NR[a.k] - NR[vor]) * TEIL)) - abs(ordnen((NR[b.k] - NR[vor]) * TEIL)));
        if (w && w !== wahl) { wahl = w; if (!zieht) { ziel = rot + ordnen(NR[w] * TEIL - rot); if (erst) { rot = ziel - 0.9; tempo = 0; } } } erst = false;
      },
      vorne() { return TD.TOWER_ORDER[((Math.round(rot / TEIL) % NT) + NT) % NT]; },
      // Finger dreht den Ring: d in Bogenmaß seit dem letzten Aufruf. Liefert den Turm, der gerade vorn steht
      ziehen(d, dt) { zieht = true; rot += d; tempo = lerp(tempo, d / max(0.008, dt), 0.4); return O.vorne(); },
      loslassen() { zieht = false; const n = Math.round((rot + clamp(tempo * 0.16, -2.2 * TEIL, 2.2 * TEIL)) / TEIL); ziel = n * TEIL; tempo = clamp(tempo, -5, 5); wahl = TD.TOWER_ORDER[((n % NT) + NT) % NT]; return wahl; },
      treffer(x, y, kam) { let best = null, bd = 1e9; for (const k in tuerme) { const p = lage(k); if (p.z < -RING * 0.9) continue; v.set(p.x, 0.8, p.z).project(kam); const d = hypot(v.x - x, (v.y - y) / kam.aspect); if (d < (p.z > -RING * 0.3 ? 0.42 : 0.24) && d - p.z * 0.05 < bd) { bd = d - p.z * 0.05; best = k; } } return best; },
      impuls(k, f) { const t = tuerme[k]; if (!t) return; const p = lage(k), y = p.y + 0.12 + p.vorn * 0.25; for (let i = 0; i < 3; i++) E.ringWelle(p.x, y + 0.24 * i, p.z, 0.4, 1.7 - 0.3 * i, 0.6, i === 1 ? '#FFFFFF' : f, 0.9, 'welle').warte = i * 0.07; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, q = E.neu('glanz', p.x + cos(a) * 0.55, y + Math.random() * 0.4, p.z + sin(a) * 0.55, 0.5 + 0.5 * Math.random(), 0.12, 0.01, i % 3 ? f : '#FFFFFF', 1, 1); q.vy = 0.7 + 1.2 * Math.random(); } E.neu('schein', p.x, y + 0.5, p.z, 0.5, 0.6, 2.6, f, 0.9, 1); t.schuss = 1; },
      // Ein Kern fliegt ein und setzt sich auf Platz i
      einsetzen(k, i, f) { hand = { k, i, f, t: 0 }; },
      winken() { wink = 2.2; },
      blick(name, t, ruhig) {
        const w = ruhig ? 0 : 1, P = []; if (name === 'tor') { for (const s of [-1, 1]) for (const q of [-1, 1]) P.push(V3(s * 0.5, TH / 2 + q * 0.4, ZH)); return { p: P, gier: 0, nick: 6, fov: 34 }; }
        for (const a of [-1, 1]) P.push(V3(a * 1.3, 0.02, 0.6), V3(a * 1.12, 1.78, 0), V3(a * 1.5, 1.3, -RING * 2)); return { p: P, gier: 0.035 * w * sin(t * 0.23) - clamp(tempo * 0.02, -0.08, 0.08), nick: 23 + 0.6 * w * sin(t * 0.31), fov: 33 };
      },
      bild(dt, t, o) {
        if (offen.length) bauen(offen.shift()); fern.bild(t); if (!zieht) for (let n = max(1, Math.ceil(dt / 0.012)), h = dt / n; n-- > 0;) { tempo += (62 * (ziel - rot) - 12.5 * tempo) * h; rot += tempo * h; } if (hallenNetz) hallenNetz[1].rotation.y = -rot;
        const b = E.bild, FA = E.FA(); let nk = 0; const kernSetz = (X, Y, Z, rx, ry, rz, g, f) => { mat4.compose(v.set(X, Y, Z), qu.setFromEuler(eu.set(rx, ry, rz)), sk.setScalar(g)).toArray(kerne.instanceMatrix.array, nk * 16); kerne.setColorAt(nk++, farbe.setRGB(f[0], f[1], f[2])); };
        for (const k in tuerme) {
          const q = tuerme[k], p = lage(k), an = p.vorn, y = p.y + 0.07 + 0.22 * an, R = q.m.root, frei = q.q.frei, kl = F(TD.KLASSEN[TD.klasseVon(k)].farbe); q.w = min(1, q.w + dt * 3); const s = 1 - Math.pow(1 - q.w, 3);
          R.position.set(p.x, y, p.z); R.rotation.y = p.w; R.scale.setScalar((1 + 0.2 * an) * (0.7 + 0.3 * s)); q.z.aim = H + (frei ? 0.4 * sin(t * 0.35 + q.ph) : 0.4); q.z.heat = 0.4 + 0.4 * sin(t + q.ph); if (q.schuss) { R.userData.kick = q.schuss; q.schuss = 0; } q.m.update(q.z, frei ? dt : 0, frei ? t + q.ph : 0);
          const u = q.m.mat.uniforms, fernab = clamp((-p.z - 0.3) / 5, 0, 1); q.matt = lerp(q.matt, q.q.matt ? 1 : 0, 1 - Math.exp(-dt * 9)); const dunkel = max(0.42 * Math.pow(fernab, 0.7) * (1 - an), 0.72 * q.matt); if (!frei) { u.uTint.value.set(0.16, 0.22, 0.36, 0.94); u.uGlow.value = 0.05; if (an > 0.1) b.setz('feld', p.x, p.y + 0.09, p.z, 1.6, 1.6, t * 0.1, 0.4, 0.5, 0.7, 0.3 * an, 1, 1); continue; } u.uTint.value.set(0.05, 0.08, 0.17, dunkel); const hell = 1 - dunkel * 0.7; u.uGlow.value = hell;
          const ruft = q.q.ruft, pu = 0.5 + 0.5 * sin(t * 3.2 + q.ph), f = ruft ? [1, 0.82, 0.38] : kl; b.setz('schein', p.x, p.y + 0.09, p.z, 2.4 + 0.5 * an, 2.4 + 0.5 * an, 0, f[0], f[1], f[2], (0.3 + 0.25 * an + (ruft ? 0.25 * pu : 0)) * hell, 1, 1); b.setz('welle', p.x, p.y + 0.105, p.z, 1.78, 1.78, 0, f[0], f[1], f[2], 0.85 * hell, 1, 1);
          if (an > 0.02) { b.setz('feld', p.x, y + 0.02, p.z, 1.75, 1.75, t * 0.3 + q.ph, f[0], f[1], f[2], 0.5 * an, 1, 1); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + t * 0.2; E.strahlen.setz(p.x + 0.9 * cos(a), p.y + 0.06, p.z + 0.9 * sin(a), p.x + 0.88 * cos(a), y + 0.8 * an, p.z + 0.88 * sin(a), 0.05, 0.02, f[0], f[1], f[2], 0.35 * an, 3, 0.5); } if (dt > 0 && Math.random() < 0.25 * an) { const a = Math.random() * TAU, z = E.neu('funke', p.x + 0.8 * cos(a), y + 0.1, p.z + 0.8 * sin(a), 1.4, 0.06, 0.02, FA, 0.8, 1); z.vy = 0.6; } }
          // Eingesetzte Module schweben als Kerne um den vorderen Turm
          if (an > 0.05) for (let i = 0; i < (q.q.kerne || []).length; i++) {
            const c = q.q.kerne[i], a = -0.55 + i * TAU / 3 + 0.12 * sin(t * 0.7), X = p.x + 1.0 * sin(a), Z = p.z + 0.7 * cos(a), Y = y + 1.0 + 0.07 * sin(t * 1.6 + i * 2.1); if (hand && hand.k === k && hand.i === i && hand.t < 1) continue;
            if (!c) { b.setz('hex', X, Y, Z, 0.26 * an, 0.26 * an, t * 0.4, FA[0], FA[1], FA[2], an * 0.6 * (0.65 + 0.35 * sin(t * 4)), 1, 0); b.setz('plus', X, Y, Z, 0.1 * an, 0.1 * an, 0, FA[0], FA[1], FA[2], an * 0.6, 1, 0); continue; }
            const g = F(c); kernSetz(X, Y, Z, 0.2 * sin(t + i), t * 1.1 + i, 0.15, 1.12 * an, g); b.setz('schein', X, Y, Z, 0.62 * an, 0.62 * an, 0, g[0], g[1], g[2], 0.62 * an, 1, 0); E.strahlen.setz(X, Y, Z, p.x, y + 0.65, p.z, 0.012, 0.03, g[0], g[1], g[2], (0.4 + 0.2 * sin(t * 5 + i)) * an, 8, 0.8); }
        }
        // Großer Kern über dem Sockel in der Ringmitte
        { const f = wahl ? F(TD.KLASSEN[TD.klasseVon(wahl)].farbe) : FA, Y = 0.98 + 0.06 * sin(t * 0.9); kernSetz(0, Y, -RING, 0.2 * sin(t * 0.4), t * 0.5 - rot * 2, 0, 2.6, f); b.setz('schein', 0, Y, -RING, 1.9, 1.9, 0, f[0], f[1], f[2], 0.45, 1, 0); }
        for (const [i, a] of arme.entries()) { const s = i ? -1 : 1, q = t * 0.5 + i * 2, u = floor(q), w = q - u, e = w < 0.35 ? w / 0.35 : 1, z = n => { const r = TD.rng(u * 7 + n + i * 31 + 5); return [s * (0.35 + 0.75 * r()), 0.4 + 0.85 * r(), 0.9 * (r() - 0.5)]; }; const [x, y, zz] = z(0); a.ziel.set(x, y, zz); a.zu = e; a.update(dt); if (dt > 0 && w > 0.45 && w < 0.8) { a.hand(v); if (Math.random() < 0.4) { E.neu('schein', v.x, v.y, v.z, 0.06, 0.3, 0.12, '#BFEFFF', 0.9, 1); const p = E.neu('strich', v.x, v.y, v.z, 0.45, 0.12, 0.05, '#FFD08A', 1, 1); p.vx = (Math.random() - 0.5) * 2; p.vy = Math.random() * 1.4; p.vz = (Math.random() - 0.5) * 2; p.schwer = 4; } } }
        if (hand) { hand.t += dt / 0.75; const p = NR[hand.k] != null && lage(hand.k), i = hand.i, u = clamp(hand.t, 0, 1), k = u * u * (3 - 2 * u); if (!p || hand.t > 1.02) hand = null; else { const y = p.y + 0.3, a = -0.55 + i * TAU / 3, s = i === 1 ? 1 : -1, X = lerp(p.x - s * 2.1, p.x + 1.0 * sin(a), k), Y = lerp(y + 2.2, y + 1.0, k) + 0.25 * sin(k * PI), Z = lerp(p.z + 0.6, p.z + 0.7 * cos(a), k), g = F(hand.f); kernSetz(X, Y, Z, t * 3, t * 5, 0, 1.3, g); b.setz('schein', X, Y, Z, 1, 1, 0, g[0], g[1], g[2], 0.9, 1, 0); if (dt > 0) E.neu('funke', X, Y, Z, 0.5, 0.14, 0.02, hand.f, 0.9, 1); if (hand.t > 0.97 && !hand.da) { hand.da = true; O.impuls(hand.k, hand.f); } } }
        kerne.count = nk; if (nk) { kerne.instanceMatrix.needsUpdate = true; kerne.instanceColor.needsUpdate = true; }
        // Techniker gehen im Ring ihre Runden, werken, winken
        wink = max(0, wink - dt); leute.forEach((l, i) => { const R = l.root, u = (t * 0.05 + i * 0.37) % 1, geht = u < 0.7, a = (floor(t * 0.05 + i * 0.37) + min(1, u / 0.7)) * 1.9 + i * TAU / 3, x = 2.35 * sin(a), z = -RING + 2.35 * cos(a); R.position.set(x, -0.06, z); R.scale.setScalar(1.25); l.tun = wink > 0 ? 'winkt' : geht ? 'geht' : i === 1 ? 'werkt' : 'steht'; R.rotation.y = wink > 0 ? -H : geht ? a : a - H; l.update(dt, t); b.setz('schatten', x, -0.045, z, 0.36, 0.3, 0, 0, 0, 0, 0.4, 0, 1); });
        for (let i = 0; i < 3; i++) { const a = t * 0.33 + i * 2.1, x = (BX - 1.4) * cos(a), z = -RING + 4.6 * sin(a * 0.7 + i), y = 2.7 + 0.25 * sin(t + i * 2) + 0.25 * i; mat4.compose(v.set(x, y, z), qu.setFromEuler(eu.set(0, -a - H, 0.1 * sin(t * 2))), sk.setScalar(z > -1 ? 0 : 1.25)).toArray(drohnen.instanceMatrix.array, i * 16); if (z <= -1) b.setz('schein', x, y - 0.1, z, 0.3, 0.3, 0, 0.56, 1, 0.7, 0.6, 1, 0); } drohnen.instanceMatrix.needsUpdate = true;
        // Licht fällt durch das Kraftfeld im Tor
        b.setz('schein', 0, TH / 2, ZH + 0.3, TW * 3.2, TH * 2, 0, 0.35, 0.7, 1, 0.22, 1, 0); for (let i = 0; i < 4; i++) { const u = (t * 0.12 + i / 4) % 1; E.strahlen.setz(-TW, u * TH, ZH, TW, u * TH, ZH, 0.02, 0.02, 0.45, 0.85, 1, 0.35 * sin(u * PI), 6, 0.6); }
        const sch = (t % 17) / 5; if (sch < 1) { const x = lerp(-9, 9, sch), y = TH / 2 + 0.8 - sch * 0.6, z = ZH - 9; b.setz('schein', x, y, z, 0.7, 0.7, 0, 0.6, 0.9, 1, 1, 1, 0); E.strahlen.setz(x - 2.4, y + 0.15, z, x, y, z, 0.02, 0.12, 0.5, 0.85, 1, 0.9, 7, 1); }
        if (dt > 0 && Math.random() < 0.18) { const s = Math.random() < 0.5 ? -1 : 1, p = E.neu('rauch', s * (BX + 0.05), 0.5 + 2 * Math.random(), lerp(ZH, 0, Math.random()), 1.6, 0.14, 0.7, '#CFE2F5', 0.22, 0.2); p.vx = -s * 0.5; p.vy = 0.15; }
      },
      dispose() { for (const k in tuerme) tuerme[k].m.dispose(); for (const a of arme) a.dispose(); for (const l of leute) l.dispose(); fern.dispose(); kernGeo.dispose(); kerne.dispose(); drohnen.geometry.dispose(); drohnen.dispose(); if (hallenNetz) for (const n of hallenNetz) n.removeFromParent(); gruppe.removeFromParent(); }
    };
    return O;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
