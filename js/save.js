/* Sternwall – Spielstand: im Browser und, wo vorhanden, zusätzlich im Konto. Läuft auch ganz ohne Claude-Umgebung.
   Alles Gelesene wird geprüft und in eine feste Form gebracht, bevor es jemand benutzt.
   data = { v, ts, zeit: { spiel, settings }, spiel: { p: Profil (TD.Meta), kampf: laufender Kampf | null }, settings }
   Sternwall 6 beginnt bei null: Stände früherer Fassungen liegen an eigenen Plätzen und werden nicht angefasst. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {}, KEY = 'sternwall.v6', DOK = '/sternwall6', VERSION = 6, TEILE = ['spiel', 'settings'];
  const int = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? Math.floor(TD.clamp(v, a, b)) : d, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

  // Text mit sortierten Schlüsseln, damit gleiche Inhalte gleich aussehen
  function stable(v) {
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  // Bringt beliebige Daten in die gültige Form; Unbekanntes fällt weg
  function clean(raw) {
    raw = obj(raw); const ts = int(raw.ts, 0, 8e15, 0), z = obj(raw.zeit), s = obj(raw.settings), sp = obj(raw.spiel), d = { v: VERSION, ts, zeit: {}, spiel: { p: TD.Meta.pruefen(sp.p), kampf: null } };
    try { d.spiel.kampf = sp.kampf ? TD.Meta.kampfPruefen(sp.kampf) : null; } catch (e) { /* unbrauchbar: weg damit */ }
    for (const t of TEILE) d.zeit[t] = int(z[t], 0, 8e15, ts);
    d.settings = { speed: [1, 1.5, 2].includes(s.speed) ? s.speed : 1, effekte: s.effekte === 'ruhig' ? 'ruhig' : 'voll', quality: ['auto', 'hoch', 'niedrig'].includes(s.quality) ? s.quality : 'auto', links: s.links === true };
    return d;
  }
  // Zwei Stände zusammenführen: Erreichtes bleibt, laufender Kampf und Auswahl kommen vom jüngeren
  function merge(a, b) {
    a = clean(a); b = clean(b); const w = b.zeit.spiel > a.zeit.spiel ? b : a, v = w === a ? b : a, e = b.zeit.settings > a.zeit.settings ? b : a, out = clean(b.ts > a.ts ? b : a);
    out.spiel = { p: TD.Meta.vereinen(w.spiel.p, v.spiel.p), kampf: w.spiel.kampf }; out.zeit.spiel = w.zeit.spiel; out.settings = e.settings; out.zeit.settings = e.zeit.settings; return out;
  }

  /* Sicherungscode: der Fortschritt als Text zum Kopieren, ohne laufenden Kampf. Die Prüfsumme erkennt abgeschnittene oder vertippte Codes. */
  const pruef = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36).padStart(7, '0'); };
  const zuB = t => typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(t))) : Buffer.from(t, 'utf8').toString('base64'), vonB = t => typeof atob === 'function' ? decodeURIComponent(escape(atob(t))) : Buffer.from(t, 'base64').toString('utf8');
  function code() { const t = zuB(JSON.stringify(Save.data.spiel.p)).replace(/=+$/, ''); return 'SW6-' + pruef(t) + '-' + t; }
  function lesen(text) { const m = /^SW6-([0-9a-z]{7})-([A-Za-z0-9+/]+)$/.exec(String(text || '').replace(/\s+/g, '')); if (!m || pruef(m[2]) !== m[1]) return null; try { return TD.Meta.pruefen(JSON.parse(vonB(m[2]))); } catch (e) { return null; } }

  const Save = TD.Save = {
    data: clean(null), clean, merge, code, lesen,
    // Spielt einen Code ein; was hier schon erreicht ist, bleibt erhalten → false, wenn der Code nicht stimmt
    einspielen(text) { const q = lesen(text); if (!q) return false; Save.data.spiel.p = TD.Meta.vereinen(q, Save.p); Save.touch(); Save.flush(true); return true; },

    load() {
      let raw = null; try { lokal = localStorage.getItem(KEY); raw = JSON.parse(lokal); } catch (e) { /* kein Speicher oder kaputt */ }
      Save.data = clean(raw); merke(); return Save.data;
    },
    // Nach jeder Änderung aufrufen: Zeitstempel, Browser-Speicher (gebündelt), Konto
    touch() {
      const d = Save.data; d.ts = Math.max(Date.now(), d.ts + 1); for (const t of TEILE) if (geaendert(t)) d.zeit[t] = d.ts;
      offen = true; if (!localTimer) localTimer = setTimeout(() => Save.flush(), 250); schedule();
    },
    // Schreibt nur, wenn sich hier etwas geändert hat; was ein zweiter Tab inzwischen abgelegt hat, wird vorher eingemischt.
    // eilig: Die Seite verschwindet gleich, also auch das Konto sofort beliefern.
    flush(eilig) {
      clearTimeout(localTimer); localTimer = 0;
      if (offen) try {
        const da = localStorage.getItem(KEY);
        if (da && da !== lokal) { let fremd = null; try { fremd = JSON.parse(da); } catch (e) { /* kaputt: überschreiben */ } if (fremd) { const k = Save.data.spiel.kampf; Save.data = merge(Save.data, fremd); if (k) Save.data.spiel.kampf = k; merke(); } }
        const text = JSON.stringify(Save.data); localStorage.setItem(KEY, text); lokal = text; offen = false;
      } catch (e) { /* dann eben ohne */ }
      if (eilig === true && ready && !writing) { clearTimeout(cloudTimer); cloudTimer = 0; schreiben(1500); }
    },
    get p() { return Save.data.spiel.p; },
    get kampf() { return Save.data.spiel.kampf; },
    set kampf(k) { Save.data.spiel.kampf = k; },

    /* Konto-Speicher. Darf fehlen, ewig brauchen oder abbrechen: Das Spiel wartet nie darauf.
       onRemote(neuerStand) wird gerufen, wenn das Konto etwas Neues beisteuert. */
    async connect(onRemote) {
      try {
        const c = root.claude; if (!c || typeof c.use !== 'function') return;
        const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return;
        const id = await user.id(); if (!id) return;
        cloud = db.doc('data/users/' + id + DOK); remoteCb = onRemote; let tries = 0;
        const read = async () => {
          tries++;
          try { const s = await cloud.get(); if (!s || (s.metadata && s.metadata.fromCache)) throw new Error('nur Zwischenspeicher'); if (s.exists) einmischen(clean(s.data())); ready = true; schedule(); }
          catch (e) { if (tries < 60) setTimeout(read, Math.min(60000, 4000 * tries)); } // ohne Netz gestartet: später nochmal
        };
        read();
      } catch (e) { /* ohne Konto weiter */ }
    }
  };

  let localTimer = 0, offen = false, lokal = null; // lokal = Text, den dieser Tab zuletzt gelesen oder geschrieben hat
  let cloud = null, remoteCb = null, ready = false, known = '', writing = false, cloudTimer = 0, fails = 0;
  const bekannt = {}; // woran touch() erkennt, welcher Teil sich geändert hat
  function geaendert(t) { const neu = stable(Save.data[t]); if (neu === bekannt[t]) return false; bekannt[t] = neu; return true; }
  const merke = () => { for (const t of TEILE) geaendert(t); }; merke();

  function einmischen(remote) {
    known = stable(remote); const merged = merge(Save.data, remote); if (stable(merged) === stable(clean(Save.data))) return; // nur ein echter Unterschied zählt, nicht die Schreibweise
    if (remoteCb) remoteCb(merged); else Save.data = merged; merke(); offen = true; Save.flush();
  }
  // Höchstens ein Schreibvorgang zugleich, gebündelt, und nur wenn sich wirklich etwas geändert hat
  function schedule() { if (!ready || writing || cloudTimer) return; cloudTimer = setTimeout(() => { cloudTimer = 0; schreiben(8000); }, Math.min(120000, 4000 * (1 + fails * 3))); }
  const frist = (p, ms) => Promise.race([p, new Promise((_, weg) => setTimeout(() => weg(new Error('zu langsam')), ms))]);
  async function schreiben(geduld) {
    if (stable(Save.data) === known) return; writing = true;
    try { const snap = await frist(cloud.get(), geduld); if (snap && snap.exists && !(snap.metadata && snap.metadata.fromCache)) { const r = clean(snap.data()); if (stable(r) !== known) einmischen(r); } } catch (e) { /* dann ohne Nachsehen */ } // ein anderes Gerät kann geschrieben haben
    const text = stable(Save.data); try { if (text !== known) await frist(cloud.set(JSON.parse(text)), 20000); known = text; fails = 0; } catch (e) { fails++; }
    writing = false; if (fails <= 6 && stable(Save.data) !== known) schedule(); // danach versucht es erst die nächste Änderung wieder
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
