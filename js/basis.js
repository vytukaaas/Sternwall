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
    wrack: { f: ['#2A1D44', '#4E3576', '#7C5AA8', '#D8A8FF'], luft: '#B48CFF', dunst: 0.8, m: 0.4, g: '#7A4CFF', w: 0.3, s: 3.4 }
  };
  const RAUSCH = `float ha(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float no(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(ha(i), ha(i + vec3(1, 0, 0)), f.x), mix(ha(i + vec3(0, 1, 0)), ha(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ha(i + vec3(0, 0, 1)), ha(i + vec3(1, 0, 1)), f.x), mix(ha(i + vec3(0, 1, 1)), ha(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float fb(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * no(p); p = p * 2.03 + 11.7; a *= .5; } return s; }`;
  const gemalt = new Map(); let malNetz = null, malKam = null, malSz = null, kugelGeo = null;
  function malen(renderer, id) {
    if (gemalt.has(id)) return gemalt.get(id); const P = PLANET[id] || PLANET.mond, c = P.f.map(F);
    if (!malSz) { malSz = new T3.Scene(); malKam = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); malNetz = new T3.Mesh(g); malNetz.frustumCulled = false; malSz.add(malNetz); }
    const v = i => `vec3(${c[i].map(x => x.toFixed(4)).join()})`, mat = new T3.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: T3.NoBlending, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vUv; ${RAUSCH}
        void main() { float a = vUv.x * 6.2831853, b = (vUv.y - .5) * 3.1415927; vec3 n = vec3(cos(b) * cos(a), sin(b), cos(b) * sin(a)), p = n * ${P.s.toFixed(2)} + ${(id.length * 3.7).toFixed(2)};
          float w = fb(p * .9 + 5.), h = fb(p + w * 1.3), e = fb(p * 3.1 + 2.); h = clamp((h - .3) * 1.9, 0., 1.) * .82 + e * .2;
          ${P.krater ? 'for (int k = 0; k < 3; k++) { float s = 3.5 * pow(2.1, float(k)); vec3 q = n * s, i = floor(q); float m = 9.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 o = i + vec3(x, y, z); vec3 r = o + vec3(ha(o), ha(o + 7.3), ha(o + 3.1)); m = min(m, length(q - r) / (.25 + .5 * ha(o + 1.7))); } h += (smoothstep(.55, .85, m) * (1. - smoothstep(.85, 1.15, m)) * .3 - (1. - smoothstep(.3, .8, m)) * .28) / float(k + 1); }' : ''}
          vec3 c = mix(${v(0)}, ${v(1)}, smoothstep(.18, .46, h)); c = mix(c, ${v(2)}, smoothstep(.45, .66, h)); c = mix(c, ${v(3)}, smoothstep(.66, .88, h)); c *= .82 + .36 * e;
          ${P.m && !P.g ? `c = mix(${v(0)} * (.75 + .5 * h), c, smoothstep(${(P.m - 0.02).toFixed(2)}, ${(P.m + 0.02).toFixed(2)}, h));` : ''}
          ${id === 'station' || id === 'eis' ? 'c = mix(c, vec3(.96, .98, 1.), smoothstep(.72, .84, abs(n.y) + .18 * (e - .5)));' : ''}
          gl_FragColor = vec4(c, clamp(h, 0., 1.)); }` });
    const rt = new T3.WebGLRenderTarget(1024, 512, { depthBuffer: false, minFilter: T3.LinearMipmapLinearFilter, magFilter: T3.LinearFilter, generateMipmaps: true, wrapS: T3.RepeatWrapping }), alt = renderer.getRenderTarget(); rt.texture.anisotropy = 4;
    malNetz.material = mat; renderer.setRenderTarget(rt); renderer.render(malSz, malKam); renderer.setRenderTarget(alt); mat.dispose(); gemalt.set(id, rt.texture); return rt.texture;
  }
  Basis.vergessen = function () { gemalt.clear(); wolkenBild = null; }; // nach Grafikverlust
  let wolkenBild = null;
  function wolken(renderer) {
    if (wolkenBild) return wolkenBild; malen(renderer, 'mond'); const mat = new T3.ShaderMaterial({ depthTest: false, depthWrite: false, blending: T3.NoBlending, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 vUv; ${RAUSCH} void main() { float a = vUv.x * 6.2831853, b = (vUv.y - .5) * 3.1415927; vec3 n = vec3(cos(b) * cos(a), sin(b) * 1.8, cos(b) * sin(a)) * 2.4; float w = fb(n + 3.), v = fb(n * 1.3 + w * 2.2); gl_FragColor = vec4(vec3(smoothstep(.42, .7, v)), 1.); }` });
    const rt = new T3.WebGLRenderTarget(512, 256, { depthBuffer: false, minFilter: T3.LinearFilter, magFilter: T3.LinearFilter, wrapS: T3.RepeatWrapping }), alt = renderer.getRenderTarget(); malNetz.material = mat; renderer.setRenderTarget(rt); renderer.render(malSz, malKam); renderer.setRenderTarget(alt); mat.dispose(); return wolkenBild = rt.texture;
  }
  // Nebel im Hintergrund des Kreuzers, in den Farben des Schauplatzes
  Basis.nebel = function (renderer, farbe, saat) {
    malen(renderer, 'mond'); const f = h => 'vec3(' + F(h).map(x => x.toFixed(4)).join() + ')', mat = new T3.ShaderMaterial({ depthTest: false, depthWrite: false, blending: T3.NoBlending, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 vUv; ${RAUSCH}
      void main() { vec3 p = vec3(vUv * vec2(2.2, 4.4), ${(saat * 3.7).toFixed(1)}); float w = fb(p), v = fb(p * 1.4 + vec3(w * 2.6, w * 1.7, 0.)), e = fb(p * 3.2 + v * 2.), band = exp(-pow((vUv.y - .74 - (vUv.x - .5) * .34) * 3.2, 2.));
        float d = smoothstep(.36, .82, v) * (.35 + .9 * band); vec3 c = vec3(.012, .016, .042) + mix(${f(farbe.n1)}, ${f(farbe.n2)}, smoothstep(.35, .65, w)) * d * 1.25 + ${f(farbe.b)} * pow(smoothstep(.5, .9, e), 2.) * d * .55; c *= 1. - .55 * smoothstep(.5, .72, fb(p * 1.9 + 20.)) * band;
        gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - .5) / 200., 1.); }` });
    const rt = new T3.WebGLRenderTarget(512, 1024, { depthBuffer: false, minFilter: T3.LinearFilter, magFilter: T3.LinearFilter }), alt = renderer.getRenderTarget(); malNetz.material = mat; renderer.setRenderTarget(rt); renderer.render(malSz, malKam); renderer.setRenderTarget(alt); mat.dispose(); return rt;
  };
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
        gl_FragColor = vec4(min(k, vec3(1.)) * hell, 1.); }` })); kugel.frustumCulled = false; kugel.renderOrder = -8;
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

  /* ================= Halle: acht Türme auf leuchtenden Plattformen ================= */
  const TIEF = '#1B2338', STAHL = '#3A4660', HELL = '#AEB9CC', WEISS = '#E9EEF6', ORANGE = '#F08A2E', BLAU = '#2E6BC8', GELB = '#F2B32E';
  Basis.plaetze = quer => TD.TOWER_ORDER.map((k, i) => quer ? { k, x: (i % 4 - 1.5) * 3.0, z: i < 4 ? -1.7 : 1.7, y: i < 4 ? 0.8 : 0 } : { k, x: i % 2 ? 1.42 : -1.42, z: (floor(i / 2) - 1.5) * 2.3, y: (3 - floor(i / 2)) * 0.62 });
  function halleBauen(quer) {
    const B = M.bau(), r = TD.rng(19), T = M.T, P = Basis.plaetze(quer), bx = quer ? 6.4 : 3.05, n = quer ? 2 : 4, tief = quer ? 3.4 : 2.3, zv = quer ? 3.6 : 5.0, zh = quer ? -4.6 : -5.8, oben = (n - 1) * (quer ? 0.8 : 0.62); B.zelle = 0.09;
    const add = (f, c, m, o) => B.add(f, c, m, o || M.ME);
    // Terrassen mit Bodenplatten, Kante mit Lichtleiste und Warnstreifen
    for (let i = 0; i < n; i++) { const y = (n - 1 - i) * (quer ? 0.8 : 0.62), z0 = quer ? (i ? 0 : -3.4) : (i - 2) * tief, dy = quer ? 0.8 : 0.62; const nx = Math.ceil(bx * 2 / 0.95), g = bx * 2 / nx;
      for (let a = 0; a < nx; a++) for (let b = 0; b < (quer ? 4 : 2); b++) { const l = tief / (quer ? 4 : 2), mitte = abs(-bx + g * (a + 0.5)) < 0.5; add(M.box(g - 0.03, 0.12, l - 0.03, 0.02), mitte ? '#2C3750' : (a + b + i) % 3 ? '#38435C' : '#313B54', T(-bx + g * (a + 0.5), y - 0.06, z0 + l * (b + 0.5)), { metal: 0.55, gloss: 0.8, edge: 0.5 }); if (r() < 0.22 && !mitte) for (const q of [-1, 1]) add(M.box(0.05, 0.01, 0.05, 0.004), HELL, T(-bx + g * (a + 0.5) + q * 0.36, y + 0.003, z0 + l * (b + 0.5) + 0.36), M.ME); }
      if (i) { add(M.box(bx * 2, dy, 0.1, 0.02), TIEF, T(0, y + dy / 2 - 0.02, z0 - 0.02), M.MATT); for (let a = 0; a < nx; a++) { const x = -bx + g * (a + 0.5); if (abs(x) > 0.7) { add(M.box(g * 0.72, dy * 0.45, 0.04, 0.012), '#2B3550', T(x, y + dy * 0.46, z0 + 0.04), M.ME); if (a % 2) B.licht(M.box(0.16, 0.035, 0.02, 0.004), T(x, y + dy * 0.46, z0 + 0.065), '#FFB25C', 0.8); } } B.licht(M.box(bx * 2 - 0.1, 0.022, 0.03, 0.004), T(0, y + dy - 0.05, z0 + 0.045), '#5CC8FF', 0.95);
        for (let s = 0; s < 4; s++) add(M.box(1.0, dy / 4 * (4 - s), 0.17, 0.012), s % 2 ? '#48556F' : '#3E4A64', T(0, y + dy / 8 * (4 - s), z0 + 0.12 + s * 0.16), M.ME); for (const s of [-1, 1]) { add(M.sweep([[s * 0.56, y + dy + 0.3, z0 - 0.1], [s * 0.56, y + 0.32, z0 + 0.72]], M.rund(0.018, 6)), GELB, null, M.LACK); add(M.cyl(0.02, 0.32, 0.004, 7), GELB, T(s * 0.56, y, z0 + 0.7), M.LACK); add(M.cyl(0.02, 0.32, 0.004, 7), GELB, T(s * 0.56, y + dy, z0 - 0.08), M.LACK); }
      } }
    // Mittelgang: Pfeile aus Licht weisen zum Tor
    for (let i = 0; i < n; i++) for (const q of [0.35, 0.75]) { const y = (n - 1 - i) * (quer ? 0.8 : 0.62), z = (quer ? (i ? 0 : -3.4) : (i - 2) * tief) + tief * q; if (i && q < 0.5) continue; for (const s of [-1, 1]) B.licht(M.box(0.2, 0.008, 0.05, 0.002), T(s * 0.07, y + 0.004, z, 0, s * 0.7, 0), '#5CC8FF', 0.7); }
    // Sockel der Plattformen
    for (const p of P) { add(M.cyl(0.92, 0.07, 0.025, 36), '#4A5876', T(p.x, p.y, p.z), M.ME); add(M.wulst(0.86, 0.03, 40), WEISS, T(p.x, p.y + 0.07, p.z), M.LACK); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.26; add(M.box(0.16, 0.05, 0.12, 0.015), i % 3 ? STAHL : ORANGE, T(p.x + 0.98 * cos(a), p.y + 0.02, p.z + 0.98 * sin(a), 0, -a, 0), M.LACK); } add(M.box(0.34, 0.05, 0.1, 0.015), STAHL, T(p.x, p.y + 0.05, p.z + 0.98, 0.5, 0, 0), M.ME); }
    // Seitenwände: Spanten, Paneele, Rohre, Leuchten, Vorräte
    for (const s of [-1, 1]) for (let i = 0; i < (quer ? 5 : 6); i++) { const z = lerp(zh + 0.4, zv - 0.4, i / (quer ? 4 : 5)), x = s * (bx + 0.28), y = clamp(floor((zv - z) / tief), 0, n - 1) * (quer ? 0.8 : 0.62);
      add(M.sweep(M.kurve([[x, -0.2, z], [x + s * 0.05, 1.6 + oben * 0.5, z], [x - s * 0.25, 3.1 + oben, z], [x - s * 1.2, 4.0 + oben, z]], 12), M.eckig(0.26, 0.2, 0.05)), '#5A6883', null, M.LACK); add(M.box(0.12, 3.4 + oben, 1.5, 0.03), i % 2 ? '#29334C' : '#242D45', T(x + s * 0.22, 1.5 + oben / 2, z + 0.75), M.MATT); B.licht(M.box(0.03, 1.1, 0.06, 0.008), T(x - s * 0.13, y + 1.25, z), i % 2 ? '#5CC8FF' : '#FFC46B', 0.9);
      add(M.box(0.1, 0.5, 0.9, 0.03), '#3B4864', T(x + s * 0.14, y + 1.9, z + 0.72), M.LACK); for (let q = 0; q < 3; q++) B.licht(M.box(0.02, 0.06, 0.16, 0.004), T(x + s * 0.085, y + 1.9 + (q - 1) * 0.14, z + 0.55 + 0.1 * q), ['#6BFF9A', '#5CC8FF', '#FFC46B'][q], 0.75); }
    for (const s of [-1, 1]) for (const [h, f] of [[0.35, '#C9D2DF'], [0.5, ORANGE]]) { const p = []; for (let i = 0; i <= 10; i++) p.push([s * (bx + 0.12), h + 0.02 * sin(i * 2) + oben * (1 - i / 10), lerp(zh, zv, i / 10)]); add(M.sweep(p, M.rund(0.045, 7)), f, null, M.LACK); }
    const kiste = (x, y, z, g, f, a) => { B.push(T(x, y, z, 0, a || 0, 0)); add(M.box(g, g * 0.8, g, 0.03), f, T(0, g * 0.4, 0), M.LACK); add(M.box(g * 1.03, 0.04, g * 0.3, 0.01), TIEF, T(0, g * 0.8, 0), M.MATT); B.licht(M.box(0.07, 0.025, 0.012, 0.003), T(0, g * 0.45, g / 2 + 0.004), '#6BFF9A', 0.9); B.pop(); };
    if (!quer) { kiste(-2.72, 0, 4.3, 0.36, ORANGE, 0.2); kiste(-2.75, 0.29, 4.27, 0.26, BLAU, 0.6); kiste(2.74, 0.62, 2.0, 0.34, WEISS, -0.3); kiste(2.7, 1.86, -2.7, 0.36, ORANGE, 0.4); kiste(-2.74, 1.24, -0.35, 0.3, BLAU, 0.1); } else { kiste(-6.0, 0, 3.0, 0.45, ORANGE, 0.2); kiste(6.0, 0, 2.9, 0.4, BLAU, 0.5); kiste(6.0, 0.8, -0.5, 0.42, WEISS, 0.1); }
    // Stirnwand mit dem großen Tor
    const tw = quer ? 3.4 : 2.15, th = quer ? 2.3 : 2.5, y0 = oben; for (const s of [-1, 1]) { add(M.box((bx + 1.6 - tw), 4.4, 0.4, 0.05), '#2B3550', T(s * (tw + (bx + 1.6 - tw) / 2), y0 + 1.7, zh), M.ME); for (let i = 0; i < 3; i++) add(M.box(0.5, 0.7, 0.1, 0.03), i % 2 ? '#3B4864' : '#46546F', T(s * (tw + 0.55), y0 + 0.55 + i * 0.95, zh + 0.22), M.LACK); add(M.box(0.24, th + 0.3, 0.55, 0.05), GELB, T(s * (tw + 0.06), y0 + th / 2, zh + 0.06), M.LACK); for (let i = 0; i < 7; i++) add(M.box(0.25, 0.1, 0.56, 0.01), '#20283C', T(s * (tw + 0.06), y0 + 0.2 + i * th / 6.6, zh + 0.065, 0, 0, s * 0.5), M.LACK); B.licht(M.box(0.04, th, 0.06, 0.008), T(s * (tw - 0.09), y0 + th / 2, zh + 0.2), '#7FE9FF'); }
    add(M.box(tw * 2 + 0.6, 0.5, 0.6, 0.06), '#46546F', T(0, y0 + th + 0.25, zh + 0.05), M.LACK); add(M.box(bx * 2 + 3, 1.6, 0.4, 0.05), '#2B3550', T(0, y0 + th + 1.3, zh), M.ME); B.licht(M.box(tw * 2, 0.05, 0.05, 0.008), T(0, y0 + th - 0.03, zh + 0.2), '#7FE9FF'); add(M.box(tw * 2 + 0.4, 0.14, 0.7, 0.03), STAHL, T(0, y0 - 0.02, zh + 0.1), M.ME); for (let i = 0; i < 5; i++) B.licht(M.sphere(0.035, 8, 6), T((i - 2) * tw * 0.42, y0 + 0.07, zh + 0.38), '#FFC46B');
    B.licht(M.plate([[-0.3, 0], [0, -0.14], [0.3, 0], [0, 0.14]], 0.03, 0.008), T(0, y0 + th + 0.25, zh + 0.37), '#7FE9FF', 0.9);
    // Laufkran unter der Decke
    for (const s of [-1, 1]) add(M.box(0.12, 0.16, zv - zh, 0.02), GELB, T(s * bx * 0.86, 3.3 + oben, (zv + zh) / 2), M.LACK);
    const m = new T3.Mesh(B.geometry(false, false), M.materials.land); m.frustumCulled = false; m.layers.enable(1); return { netz: m, P, bx, zh, zv, tor: V3(0, y0 + th / 2, zh), tw, th, oben };
  }

  Basis.halle = function (E) {
    const gruppe = new T3.Group(), LICHT = { richt: [-0.34, 0.86, 0.4], sonne: [1.45, 1.38, 1.26], himmel: [0.4, 0.47, 0.66], boden: [0.22, 0.2, 0.26] };
    let H0 = null, quer = null, tuerme = {}, wahl = null, hub = 0, liste = [], letzteWahl = null;
    const kernGeo = M.modulkern(), kerne = new T3.InstancedMesh(kernGeo, M.materials.netz, 40), farbe = new T3.Color(), mat4 = new T3.Matrix4(), qu = new T3.Quaternion(), eu = new T3.Euler(), sk = V3(1, 1, 1), v = V3(0, 0, 0); kerne.setColorAt(0, farbe.set('#ffffff')); kerne.frustumCulled = false; kerne.count = 0; gruppe.add(kerne);
    const arme = [M.arm(), M.arm()], leute = ['#F0803A', '#3E7BC9', '#3FA66B'].map(f => M.techniker(f)), drohnen = new T3.InstancedMesh(M.drohne(), M.materials.land, 3); drohnen.frustumCulled = false; for (const a of arme) gruppe.add(a.root); for (const l of leute) gruppe.add(l.root); gruppe.add(drohnen);
    const fern = Basis.planet(E.renderer, 'station', [-0.7, 0.5, 0.5]); fern.gruppe.position.set(9, 1.5, -46); fern.gruppe.scale.setScalar(11); gruppe.add(fern.gruppe);
    const aim = {}; let hand = null, wink = 0;
    function richten(q) { if (q === quer) return; quer = q; if (H0) { H0.netz.removeFromParent(); H0.netz.geometry.dispose(); } H0 = halleBauen(q); gruppe.add(H0.netz); O.schatten = { x: H0.bx + 0.3, y0: -0.1, y1: H0.oben + 1.5, z0: H0.zh + 0.6, z1: H0.zv }; O.neu = true;
      for (const [i, a] of arme.entries()) { const s = i ? 1 : -1; a.root.position.set(quer ? s * 1.5 * 0 + s * 3.0 : s * 0.0 + s * (H0.bx - 0.32), quer ? 0.8 : i ? 0 : 1.24, quer ? -0.6 : i ? 2.3 : -2.3); a.root.scale.setScalar(quer ? 1 : 0.92); }
      for (const k in tuerme) stellen(k); }
    const platz = k => H0.P.find(p => p.k === k);
    function stellen(k) { const p = platz(k), t = tuerme[k]; t.p = p; t.m.root.position.set(p.x, p.y + 0.1, p.z); }
    const O = {
      gruppe, licht: LICHT, schatten: null, neu: false, all: true, quer: q => richten(q),
      // Türme so aufstellen, wie der Spielstand es sagt: [{ k, frei, lvl, branch, opt, kerne: [Farbe | null × 3], ruft }]
      setzen(L, w) {
        liste = L; if (H0 == null) richten(false); for (const q of L) { const id = [q.lvl, q.branch || '', q.opt, q.frei].join(); let t = tuerme[q.k]; if (!t || t.id !== id) { if (t) t.m.dispose(); t = tuerme[q.k] = { m: M.tower(q.k, q.lvl, q.branch || null, q.opt), id, w: t ? 0 : 1, z: { aim: H, stats: { rate: 1 }, beams: [], heat: 0 }, ph: Math.random() * 9, kerne: t ? t.kerne : [] }; gruppe.add(t.m.root); stellen(q.k); } t.q = q; }
        if (w !== wahl) { if (w) hub = 0; wahl = w; }
      },
      impuls(k, f) { const t = tuerme[k]; if (!t) return; const p = t.p, y = p.y + 0.12 + hub * 0.25; for (let i = 0; i < 3; i++) E.ringWelle(p.x, y + 0.24 * i, p.z, 0.4, 1.7 - 0.3 * i, 0.6, i === 1 ? '#FFFFFF' : f, 0.9, 'welle').warte = i * 0.07; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, q = E.neu('glanz', p.x + cos(a) * 0.55, y + Math.random() * 0.4, p.z + sin(a) * 0.55, 0.5 + 0.5 * Math.random(), 0.12, 0.01, i % 3 ? f : '#FFFFFF', 1, 1); q.vy = 0.7 + 1.2 * Math.random(); } E.neu('schein', p.x, y + 0.5, p.z, 0.5, 0.6, 2.6, f, 0.9, 1); t.schuss = 1; for (let i = 0; i < 7; i++) { const s = E.neu(i ? 'funke' : 'glanz', p.x, y + 0.62, p.z, 0.55 + 0.05 * i, i ? 0.2 : 0.34, 0.05, i ? f : '#FFFFFF', 1, 1); s.warte = 0.12 + i * 0.018; s.vx = 9 * cos(t.z.aim); s.vz = 9 * sin(t.z.aim); s.vy = 1.4; } },
      // Arm holt den Kern und setzt ihn an Platz i ein
      einsetzen(k, i, f) { hand = { k, i, f, t: 0 }; },
      winken() { wink = 2.2; },
      anker(k, aus) { const p = platz(k); return aus.set(p.x, p.y, p.z + 1.02); },
      blick(name, t, ruhig, o) {
        const w = ruhig ? 0 : 1, P = []; if (name === 'tor') { for (const s of [-1, 1]) for (const q of [-1, 1]) P.push(V3(s * 0.5, H0.tor.y + q * 0.4, H0.zh)); return { p: P, gier: 0, nick: 6, fov: 34 }; }
        if (name === 'turm' && wahl) { const p = platz(wahl), s = p.x < 0 ? 1 : -1; for (const a of [-1, 1]) for (const q of [-1, 1]) P.push(V3(p.x + a * 0.98, p.y + (q > 0 ? 1.62 : 0.02), p.z + (q > 0 ? 0 : 0.75))); return { p: P, gier: s * 0.3 + 0.05 * w * sin(t * 0.4), nick: 17 + 1.2 * w * sin(t * 0.3), fov: 30 }; }
        if (name === 'schmelze') { for (const a of [-1, 1]) for (const q of [-1, 1]) P.push(V3(a * 1.9, H0.oben + 1.15 + q * 0.75, H0.zh + 0.4)); return { p: P, gier: 0.05 * w * sin(t * 0.2), nick: 7, fov: 44 }; }
        const x = quer ? 5.6 : 2.5, u = quer ? -0.05 : -0.42; for (const a of [-1, 1]) P.push(V3(a * x, 0, H0.P[7].z + (quer ? 2.1 : 1.6) - u), V3(a * x * 0.92, H0.oben + (quer ? 1.4 : 1.55), H0.P[0].z)); return { p: P, gier: 0.035 * w * sin(t * 0.23), nick: (quer ? 33 : 40) + 0.6 * w * sin(t * 0.31), fov: 27 };
      },
      bild(dt, t, o) {
        fern.bild(t); const b = E.bild, FA = E.FA(), nah = o.blick === 'turm'; hub = min(1, hub + dt * 2.6); let nk = 0; const he = hub * hub * (3 - 2 * hub);
        for (const k in tuerme) { const q = tuerme[k], p = q.p, an = k === wahl && nah, y = p.y + (an ? 0.25 * he : 0), R = q.m.root, frei = q.q.frei, kl = F(TD.KLASSEN[TD.klasse(k)].farbe); q.w = min(1, q.w + dt * 3); const s = 1 - Math.pow(1 - q.w, 3); q.weg = clamp((q.weg || 0) + (nah && !an && p.z > platz(wahl).z + 0.1 ? dt : -dt) * 3.4, 0, 1); if (q.weg >= 1) { R.visible = false; continue; } R.visible = true; const da = 1 - q.weg * q.weg * (3 - 2 * q.weg); if (q.weg > 0 && dt > 0 && Math.random() < 0.6) { const z = E.neu('funke', p.x + Math.random() - 0.5, p.y + 0.2, p.z + Math.random() - 0.5, 0.5, 0.1, 0.02, '#8FDCFF', 0.9, 1); z.vy = 1.6; }
          R.position.y = y + 0.1; const gr0 = nah ? 1.12 : 1; R.scale.setScalar(gr0 * (0.7 + 0.3 * s)); if (da < 1) R.scale.set(1.12 * da, 1.12 * (1 + q.weg * 0.7) * da, 1.12 * da); q.z.aim = H + (frei ? 0.55 * sin(t * 0.35 + q.ph) + (an ? 0.2 * sin(t * 0.8) : 0) : 0.4); q.z.heat = 0.4 + 0.4 * sin(t + q.ph); if (q.schuss) { R.userData.kick = q.schuss; q.schuss = 0; } q.m.update(q.z, frei ? dt : 0, frei ? t + q.ph : 0);
          const u = q.m.mat.uniforms; if (!frei) { u.uTint.value.set(0.16, 0.22, 0.36, 0.94); u.uGlow.value = 0.05; b.setz('schatten', p.x, p.y + 0.09, p.z, 2, 2, 0, 0.02, 0.03, 0.08, 0.5, 0, 1); b.setz('feld', p.x, p.y + 0.1, p.z, 1.6, 1.6, t * 0.1, 0.4, 0.5, 0.7, 0.22, 1, 1); continue; } u.uGlow.value = 1;
          const ruft = q.q.ruft, pu = 0.5 + 0.5 * sin(t * 3.2 + q.ph), f = ruft ? [1, 0.82, 0.38] : kl; b.setz('schein', p.x, y + 0.1, p.z, 2.5, 2.5, 0, f[0], f[1], f[2], 0.42 + (ruft ? 0.25 * pu : 0), 1, 1); b.setz('welle', p.x, y + 0.115, p.z, 1.78, 1.78, 0, f[0], f[1], f[2], 0.85, 1, 1); b.setz('feld', p.x, y + 0.12, p.z, 1.5, 1.5, t * 0.3 + q.ph, f[0], f[1], f[2], 0.4, 1, 1);
          if (an) { for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + t * 0.2; E.strahlen.setz(p.x + 0.86 * cos(a), p.y + 0.06, p.z + 0.86 * sin(a), p.x + 0.84 * cos(a), y + 0.75, p.z + 0.84 * sin(a), 0.05, 0.02, f[0], f[1], f[2], 0.35, 3, 0.5); } if (dt > 0 && Math.random() < 0.25) { const a = Math.random() * TAU, z = E.neu('funke', p.x + 0.8 * cos(a), y + 0.1, p.z + 0.8 * sin(a), 1.4, 0.06, 0.02, FA, 0.8, 1); z.vy = 0.6; } }
          // Eingesetzte Module schweben als Kerne: nah um den Turm, sonst klein darüber
          for (let i = 0; i < (q.q.kerne || []).length; i++) { const c = q.q.kerne[i], gr = an ? 1 : 0.85, a = an ? -0.55 + i * TAU / 3 + 0.12 * sin(t * 0.7) : 0, X = an ? p.x + 0.86 * sin(a) : p.x + (i - 1) * 0.42, Z = an ? p.z + 0.62 * cos(a) : p.z + (i === 1 ? 0.8 : 0.68), Y = an ? y + 0.92 + 0.07 * sin(t * 1.6 + i * 2.1) : y + 0.26 + 0.02 * sin(t * 1.6 + i); if (hand && hand.k === k && hand.i === i && hand.t < 0.75) continue;
            if (da < 1 || (nah && !an)) continue; if (!c) { if (an) { const w = o.platz === i ? 1 : 0.45; b.setz('hex', X, Y, Z, 0.26, 0.26, t * 0.4, FA[0], FA[1], FA[2], w * (0.65 + 0.35 * sin(t * 4)), 1, 0); b.setz('plus', X, Y, Z, 0.1, 0.1, 0, FA[0], FA[1], FA[2], w, 1, 0); } else b.setz('reif', X, Y, Z, 0.1, 0.1, 0, 0.6, 0.75, 0.95, 0.4, 1, 0); continue; }
            const g = F(c); mat4.compose(v.set(X, Y, Z), qu.setFromEuler(eu.set(0.2 * sin(t + i), t * 1.1 + i, 0.15)), sk.setScalar(gr * (an ? 1.12 : 1))).toArray(kerne.instanceMatrix.array, nk * 16); kerne.setColorAt(nk++, farbe.setRGB(g[0], g[1], g[2])); b.setz('schein', X, Y, Z, 0.62 * gr, 0.62 * gr, 0, g[0], g[1], g[2], 0.62, 1, 0); if (an) { E.strahlen.setz(X, Y, Z, p.x, y + 0.6, p.z, 0.012, 0.03, g[0], g[1], g[2], 0.4 + 0.2 * sin(t * 5 + i), 8, 0.8); if (o.platz === i) b.setz('reif', X, Y, Z, 0.42, 0.42, 0, g[0], g[1], g[2], 0.6 + 0.4 * sin(t * 5), 1, 0); } }
        }
        kerne.count = nk; if (nk) { kerne.instanceMatrix.needsUpdate = true; kerne.instanceColor.needsUpdate = true; }
        // Arme: arbeiten an der Halle, der nähere bringt neue Kerne
        for (const [i, a] of arme.entries()) { const s = i ? -1 : 1, q = t * 0.5 + i * 2, u = floor(q) , w = q - u, e = w < 0.35 ? w / 0.35 : 1, z = n => { const r = TD.rng(u * 7 + n + i * 31 + 5); return [s * (0.35 + 0.75 * r()), 0.15 + 0.85 * r(), 0.9 * (r() - 0.5)]; }; const [x, y, zz] = z(0); a.ziel.set(x, y, zz); a.zu = e; a.root.visible = !nah || !hand || true; a.update(dt); if (dt > 0 && w > 0.45 && w < 0.8 && !nah) { a.hand(v); if (Math.random() < 0.5) { E.neu('schein', v.x, v.y, v.z, 0.06, 0.3, 0.12, '#BFEFFF', 0.9, 1); for (let j = 0; j < 2; j++) { const p = E.neu('strich', v.x, v.y, v.z, 0.45, 0.12, 0.05, '#FFD08A', 1, 1); p.vx = (Math.random() - 0.5) * 2; p.vy = Math.random() * 1.4; p.vz = (Math.random() - 0.5) * 2; p.schwer = 4; } } } }
        if (hand) { hand.t += dt / 0.75; const q = tuerme[hand.k], p = q && q.p, i = hand.i, u = clamp(hand.t, 0, 1), k = u * u * (3 - 2 * u); if (!p || hand.t > 1) hand = null; else { const y = p.y + 0.25 * he, a = -0.55 + i * TAU / 3, X1 = p.x + 0.86 * sin(a), Z1 = p.z + 0.62 * cos(a), Y1 = y + 0.92, s = p.x < 0 ? 1 : -1, X = lerp(p.x - s * 1.7, X1, k), Y = lerp(y + 2.1, Y1, k) + 0.25 * sin(k * PI), Z = lerp(p.z - 0.5, Z1, k), g = F(hand.f); mat4.compose(v.set(X, Y, Z), qu.setFromEuler(eu.set(t * 3, t * 5, 0)), sk.setScalar(1.3)).toArray(kerne.instanceMatrix.array, nk * 16); kerne.setColorAt(nk++, farbe.setRGB(...g)); kerne.count = nk; kerne.instanceMatrix.needsUpdate = kerne.instanceColor.needsUpdate = true; b.setz('schein', X, Y, Z, 1, 1, 0, g[0], g[1], g[2], 0.9, 1, 0); if (dt > 0) E.neu('funke', X, Y, Z, 0.5, 0.14, 0.02, hand.f, 0.9, 1); if (hand.t > 0.97 && !hand.da) { hand.da = true; O.impuls(hand.k, hand.f); } } }
        // Techniker gehen Runden, werken, winken
        wink = max(0, wink - dt); leute.forEach((l, i) => { const R = l.root, br = quer ? [4.6, 0, 4.5][i] : 0, z0 = quer ? 2.95 : [4.4, 2.1, -0.2][i], y = quer ? 0 : [0, 0.62, 1.24][i]; const u = (t * 0.045 + i * 0.37) % 1, d = quer ? [-1, 1, 1][i] : 1, geht = u < 0.3 || (u > 0.5 && u < 0.8), k = u < 0.3 ? u / 0.3 : u < 0.5 ? 1 : u < 0.8 ? 1 - (u - 0.5) / 0.3 : 0, x = quer ? d * (0.4 + br * k) : lerp(-0.42, 0.42, k) * (i % 2 ? -1 : 1), r = (u < 0.3) === ((quer ? d : i % 2 ? -1 : 1) > 0) ? 0 : PI; R.position.set(x, y, z0); R.visible = !(nah && platz(wahl).z < z0 - 0.4); R.scale.setScalar(1.25); l.tun = wink > 0 ? 'winkt' : geht ? 'geht' : i === 1 ? 'werkt' : 'steht'; R.rotation.y = wink > 0 ? -H : geht ? r : -H + 0.6 * sin(t * 0.3 + i); l.update(dt, t); b.setz('schatten', x, y + 0.012, z0, 0.36, 0.3, 0, 0, 0, 0, 0.4, 0, 1); });
        for (let i = 0; i < 3; i++) { const a = t * 0.33 + i * 2.1, x = (H0.bx - 0.9) * cos(a), z = lerp(H0.zh + 1, H0.zv - 2, 0.5 + 0.5 * sin(a * 0.7 + i)), y = H0.oben + 1.6 + 0.25 * sin(t + i * 2) + 0.2 * i; mat4.compose(v.set(x, y, z), qu.setFromEuler(eu.set(0, -a - H, 0.1 * sin(t * 2))), sk.setScalar(nah ? 0 : 1.25)).toArray(drohnen.instanceMatrix.array, i * 16); if (!nah) b.setz('schein', x, y - 0.1, z, 0.3, 0.3, 0, 0.56, 1, 0.7, 0.6, 1, 0); } drohnen.instanceMatrix.needsUpdate = true;
        // Licht fällt durch das Kraftfeld im Tor
        const g = H0.tor; b.setz('schein', 0, g.y, H0.zh + 0.3, H0.tw * 3.2, H0.th * 2, 0, 0.35, 0.7, 1, 0.22, 1, 0); for (let i = 0; i < 4; i++) { const u = (t * 0.12 + i / 4) % 1; E.strahlen.setz(-H0.tw, H0.oben + u * H0.th, H0.zh, H0.tw, H0.oben + u * H0.th, H0.zh, 0.02, 0.02, 0.45, 0.85, 1, 0.35 * sin(u * PI), 6, 0.6); }
        const sch = (t % 17) / 5; if (sch < 1) { const x = lerp(-9, 9, sch), y = g.y + 0.8 - sch * 0.6, z = H0.zh - 9; b.setz('schein', x, y, z, 0.7, 0.7, 0, 0.6, 0.9, 1, 1, 1, 0); E.strahlen.setz(x - 2.4, y + 0.15, z, x, y, z, 0.02, 0.12, 0.5, 0.85, 1, 0.9, 7, 1); }
        if (dt > 0 && Math.random() < 0.18) { const s = Math.random() < 0.5 ? -1 : 1, p = E.neu('rauch', s * (H0.bx + 0.05), H0.oben * Math.random() + 0.5, lerp(H0.zh, H0.zv, Math.random()), 1.6, 0.14, 0.7, '#CFE2F5', 0.22, 0.2); p.vx = -s * 0.5; p.vy = 0.15; }
      },
      dispose() { for (const k in tuerme) tuerme[k].m.dispose(); tuerme = {}; for (const a of arme) a.dispose(); for (const l of leute) l.dispose(); fern.dispose(); kernGeo.dispose(); kerne.dispose(); drohnen.geometry.dispose(); drohnen.dispose(); if (H0) H0.netz.geometry.dispose(); gruppe.removeFromParent(); }
    };
    return O;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
