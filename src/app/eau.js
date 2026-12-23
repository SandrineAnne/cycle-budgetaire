/* ==========================================================================
   L'eau — dessins animés de l'outil : la carte des communes sous la surface, les vases du budget
   Affichage seulement. Aucune information n'existe que dans le dessin : chaque écran la redit en texte.
   Mouvement réduit (réglage du poste) : tout est dessiné une fois, immobile.
   ========================================================================== */
(function (global) {
  'use strict';
  const calme = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const ENCRE = '#0b2f3d', BRIQUE = '#c23b22', OR = '#ffc933';
  function toile(cv) {
    const r = Math.min(2, global.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
    const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); return { g, W, H };
  }
  function boucle(cv, dessin) {                                            // s'arrête dès que la toile quitte la page, l'écran ou l'onglet
    let id = 0, t0 = performance.now(), vu = true, fini = false;
    const io = 'IntersectionObserver' in global ? new IntersectionObserver(e => { vu = e[e.length - 1].isIntersecting; }) : null; if (io) io.observe(cv);
    const tour = t => { if (fini) return; if (!cv.isConnected) { stop(); return; } if (vu && !document.hidden) dessin((t - t0) / 1000); id = requestAnimationFrame(tour); };
    function stop() { fini = true; cancelAnimationFrame(id); if (io) io.disconnect(); }
    dessin(0); if (!calme()) id = requestAnimationFrame(tour);
    return { stop, redessiner: () => dessin((performance.now() - t0) / 1000) };
  }

  /* ---------- la carte : chaque commune est un point de lumière sous l'eau ---------- */
  const OUTREMER = { 971: [-61.45, 16.2, 0, 1.2], 972: [-61.0, 14.65, 1, 1.2], 973: [-53.1, 4.0, 2, .26], 974: [55.53, -21.13, 3, 1.2], 976: [45.15, -12.83, 4, 2.4] };
  function projeter(lon, lat, dep) {                                       // plan simple, unités ≈ 1 = largeur de la métropole
    const o = OUTREMER[dep];
    if (o) return [-0.56 + (lon - o[0]) * .066 * o[3], -0.19 + o[2] * .115 - (lat - o[1]) * .096 * o[3]];
    return [(lon - 2.4) * .066, -(lat - 46.6) * .096];
  }
  function carte(cv, pts, o) {
    // pts : [{x, y, pop, c}] ; o : { surface: part de la hauteur au-dessus de l'eau, survol(c), choix(c) }
    const n = pts.length, X = new Float32Array(n), Y = new Float32Array(n), S = new Uint8Array(n), PH = new Float32Array(n);
    for (let i = 0; i < n; i++) { X[i] = pts[i].x; Y[i] = pts[i].y; const p = pts[i].pop || 0; S[i] = p > 50000 ? 4 : p > 10000 ? 3 : p > 2000 ? 2 : p > 500 ? 1 : 0; PH[i] = (i * 2.399) % 6.283; }
    const ordre = [[], [], [], [], []]; for (let i = 0; i < n; i++) ordre[S[i]].push(i);
    let cam = { x: 0, y: 0, z: 1 }, souris = null, proche = -1, plongee = null, cible = -1;
    const TEINTES = ['rgba(126,205,222,.42)', 'rgba(146,218,232,.62)', 'rgba(178,232,242,.8)', 'rgba(222,247,251,.95)', '#fff'], TAILLE = [1.1, 1.35, 1.8, 2.5, 3.4];
    let CAD = null; const recadrer = () => { CAD = o.cadre ? o.cadre() : { surface: .3, bas: 0, centreX: .5 }; }; recadrer();
    function cadre(W, H) { const s = H * CAD.surface, h = H - s - CAD.bas - 26, e = Math.min(W * .9, h * 1.04); return { s, e, ox: W * CAD.centreX, oy: s + 20 + h * .5 - .036 * e }; }
    function ecran(i, C, t) { const k = C.e * cam.z, d = cam.z < 6 ? Math.sin(t * .7 + PH[i]) * .9 : 0; return [C.ox + (X[i] - cam.x) * k, C.oy + (Y[i] - cam.y) * k + d]; }
    function dessin(t) {
      const { g, W, H } = toile(cv); if (!W || !H) return;
      const C = cadre(W, H);
      if (plongee) {
        const p = Math.min(1, (performance.now() - plongee.t0) / plongee.duree), q = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        cam.z = Math.exp(Math.log(plongee.z0) + (Math.log(plongee.z1) - Math.log(plongee.z0)) * q);
        const v = Math.min(1, q * 1.6), w = 1 - Math.pow(1 - v, 3); cam.x = plongee.x0 + (plongee.x1 - plongee.x0) * w; cam.y = plongee.y0 + (plongee.y1 - plongee.y0) * w;
        if (p >= 1) { const f = plongee.fin; plongee = null; if (f) setTimeout(f, 0); }
      }
      const enfonce = Math.min(1, Math.log(cam.z) / 3), s = C.s * (1 - enfonce) - 40 * enfonce;   // la surface s'éloigne vers le haut
      g.clearRect(0, 0, W, H);
      const onde = (x, k) => s + Math.sin(x * .008 + t * .9 + k) * 6 + Math.sin(x * .021 - t * 1.3 + k * 2) * 3 + (souris ? Math.exp(-Math.pow((x - souris.x) / 90, 2)) * Math.max(0, 14 - Math.abs(souris.y - s) * .08) * Math.sin(t * 5) : 0);
      const nappe = (k, dy, f) => { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) g.lineTo(x, onde(x, k) + dy); g.lineTo(W, H); g.closePath(); g.fillStyle = f; g.fill(); };
      nappe(1.7, -13, 'rgba(31,125,154,.28)'); nappe(.8, -6, 'rgba(20,98,124,.45)');
      const fond = g.createLinearGradient(0, Math.max(0, s), 0, H); fond.addColorStop(0, '#0f6079'); fond.addColorStop(.28, '#0a4257'); fond.addColorStop(1, '#041c27'); nappe(0, 0, fond);
      const gros = Math.min(9, Math.pow(cam.z, .42));
      for (let k = 0; k < 5; k++) { g.fillStyle = TEINTES[k]; const r = TAILLE[k] * gros;
        for (const i of ordre[k]) { const [x, y] = ecran(i, C, t); if (x < -20 || x > W + 20 || y < s + 4 || y > H + 20) continue; if (gros < 2.2) g.fillRect(x - r / 2, y - r / 2, r, r); else { g.beginPath(); g.arc(x, y, r * .62, 0, 6.283); g.fill(); } } }
      const marque = cible >= 0 ? cible : proche;
      if (marque >= 0) { const [x, y] = ecran(marque, C, t), r = 6 * Math.min(5, Math.max(1, gros * .7)); g.fillStyle = OR; g.beginPath(); g.arc(x, y, r * .62, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(255,201,51,' + (.75 - .5 * ((t * .8) % 1)) + ')'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r * (1 + 2.2 * ((t * .8) % 1)), 0, 6.283); g.stroke(); }
      if (cam.z > 14) { g.font = '600 13px Figtree, system-ui, sans-serif'; g.fillStyle = 'rgba(214,241,247,.75)'; let nb = 0; for (let k = 4; k >= 0 && nb < 26; k--) for (const i of ordre[k]) { const [x, y] = ecran(i, C, t); if (x < 0 || x > W || y < 0 || y > H || i === cible) continue; g.fillText(pts[i].c.nom, x + 10, y + 4); if (++nb >= 26) break; } }
    }
    const B = boucle(cv, dessin);
    const trouver = e => { const b = cv.getBoundingClientRect(), W = cv.clientWidth, C = cadre(W, cv.clientHeight), mx = e.clientX - b.left, my = e.clientY - b.top; souris = { x: mx, y: my }; let m = 14 * 14, j = -1; const k = C.e * cam.z; for (let i = 0; i < n; i++) { const dx = C.ox + (X[i] - cam.x) * k - mx; if (dx > 14 || dx < -14) continue; const dy = C.oy + (Y[i] - cam.y) * k - my, d = dx * dx + dy * dy; if (d < m) { m = d; j = i; } } return my > C.s ? j : -1; };
    cv.addEventListener('pointermove', e => { if (plongee || cible >= 0) return; const j = trouver(e); if (j !== proche) { proche = j; cv.style.cursor = j >= 0 ? 'pointer' : ''; if (o.survol) o.survol(j >= 0 ? pts[j].c : null, e); } else if (j >= 0 && o.survol) o.survol(pts[j].c, e); if (calme()) B.redessiner(); });
    cv.addEventListener('pointerleave', () => { souris = null; if (proche >= 0) { proche = -1; if (o.survol) o.survol(null); } });
    cv.addEventListener('click', e => { if (plongee) return; const j = trouver(e); if (j >= 0 && o.choix) o.choix(pts[j].c); });
    const surTaille = () => { recadrer(); B.redessiner(); }; global.addEventListener('resize', surTaille);
    return {
      plonger(c, fin) { const i = pts.findIndex(p => p.c === c); if (o.survol) o.survol(null); if (i < 0) { if (fin) fin(); return; } cible = i; proche = -1; const z1 = 90;
        if (calme()) { cam = { x: X[i], y: Y[i], z: z1 }; B.redessiner(); if (fin) fin(); return; }
        plongee = { t0: performance.now(), duree: 2100, z0: cam.z, z1, x0: cam.x, y0: cam.y, x1: X[i], y1: Y[i], fin }; },
      eclairer(c) { proche = c ? pts.findIndex(p => p.c === c) : -1; if (calme()) B.redessiner(); },
      stop() { B.stop(); global.removeEventListener('resize', surTaille); }
    };
  }

  /* ---------- les vases : ce qui reste dans chaque chapitre ----------
     D : [{ part (reste ÷ voté, 0 à 1, négatif si dépassé), largeur (0 à 1), etat, vanne: 'ouverte' | 'fermee' | null (vers le vase suivant) }]
     o : { repere: part de l'année qui reste, goutte: { vers, taille } , depart: niveaux de départ } */
  function vases(cv, D, o) {
    o = o || {}; const niveaux = D.map((d, i) => o.depart ? o.depart[i] : (calme() ? Math.max(0, d.part) : 1)), vit = D.map(() => 0); let tPrec = 0, goutte = o.goutte ? { t: 0, tombee: false } : null, choc = D.map(() => 0);
    const buts = () => D.map(d => Math.max(0, Math.min(1, d.part)));
    let figes = goutte && !calme();
    const B = boucle(cv, t => {
      const { g, W, H } = toile(cv); if (!W || !H) return;
      const dt = Math.min(.05, Math.max(0, t - tPrec)); tPrec = t; g.clearRect(0, 0, W, H);
      const haut = o.haut == null ? 30 : o.haut, bas = H - 34, h = bas - haut, L = D.map(d => d.x), but = buts();
      if (goutte && !goutte.tombee) { goutte.t += dt; if (goutte.t > .62 || calme()) { goutte.tombee = true; figes = false; choc[o.goutte.vers] = 1; } }
      D.forEach((d, i) => { if (figes) return; if (calme()) { niveaux[i] = but[i]; return; } const a = (but[i] - niveaux[i]) * 26 - vit[i] * 7; vit[i] += a * dt; niveaux[i] += vit[i] * dt; choc[i] *= Math.exp(-dt * 1.7); });
      // tuyau du bas et vannes
      D.forEach((d, i) => { if (i === D.length - 1) return; const x1 = d.x + d.w, x2 = D[i + 1].x, y = bas - 16; g.fillStyle = d.vanne === 'ouverte' ? 'rgba(42,143,176,.85)' : '#cfdde2'; g.fillRect(x1 - 1, y, x2 - x1 + 2, 9); g.strokeStyle = ENCRE; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.moveTo(x1, y + 9); g.lineTo(x2, y + 9); g.stroke();
        if (d.vanne) { const m = (x1 + x2) / 2, f = d.vanne === 'fermee'; g.fillStyle = f ? ENCRE : '#2a8fb0'; g.beginPath(); g.arc(m, y - 9, 4.5, 0, 6.283); g.fill(); g.strokeStyle = f ? ENCRE : '#2a8fb0'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(m, y - 6); g.lineTo(m, y + (f ? 9 : 0)); g.stroke(); } });
      D.forEach((d, i) => {
        const x = d.x, w = d.w, niv = Math.max(0, niveaux[i]), y = bas - niv * h, rouge = d.etat === 'depasse', r = Math.min(16, w / 3);
        const forme = () => { g.beginPath(); g.moveTo(x, haut - 10); g.lineTo(x, bas - r); g.quadraticCurveTo(x, bas, x + r, bas); g.lineTo(x + w - r, bas); g.quadraticCurveTo(x + w, bas, x + w, bas - r); g.lineTo(x + w, haut - 10); };
        g.save(); forme(); g.closePath(); g.fillStyle = rouge ? 'rgba(194,59,34,.1)' : 'rgba(226,239,243,.65)'; g.fill(); g.clip();
        if (niv > .002) {
          const amp = calme() ? 0 : 1.6 + choc[i] * 9 + Math.min(6, Math.abs(vit[i]) * 5);
          const eau = (k, dy, f) => { g.beginPath(); g.moveTo(x, bas); for (let q = 0; q <= w + 4; q += 4) g.lineTo(x + q, y + dy + Math.sin(q * .055 + t * 2.1 + k + i) * amp + Math.sin(q * .13 - t * 3 + i * 2) * amp * .35); g.lineTo(x + w, bas); g.closePath(); g.fillStyle = f; g.fill(); };
          eau(1.6, -4, 'rgba(112,190,210,.55)'); const G = g.createLinearGradient(0, y, 0, bas); G.addColorStop(0, d.etat === 'tension' ? '#d98a2b' : '#2f9cbe'); G.addColorStop(1, d.etat === 'tension' ? '#8f4a12' : '#0b4a61'); eau(0, 0, G);
        }
        g.restore(); forme(); g.strokeStyle = rouge ? BRIQUE : ENCRE; g.lineWidth = d.fort ? 3 : 2; g.lineJoin = 'round'; g.stroke();
        if (rouge) { g.strokeStyle = BRIQUE; g.lineWidth = 2; g.beginPath(); g.moveTo(x + w * .5, bas); g.lineTo(x + w * .42, bas - h * .16); g.lineTo(x + w * .57, bas - h * .27); g.lineTo(x + w * .47, bas - h * .42); g.stroke(); }
      });
      if (o.repere != null) { const y = bas - Math.min(1, o.repere) * h; g.strokeStyle = ENCRE; g.setLineDash([5, 5]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.setLineDash([]); }
      if (goutte && !goutte.tombee) { const d = D[o.goutte.vers], p = goutte.t / .62, y = -20 + p * p * (bas - niveaux[o.goutte.vers] * h), T = 7 + Math.min(16, (o.goutte.taille || 0) * 26); g.fillStyle = OR; g.strokeStyle = ENCRE; g.lineWidth = 1.5; g.beginPath(); const cx = d.x + d.w / 2; g.moveTo(cx, y - T * 1.7); g.bezierCurveTo(cx + T * .5, y - T * .7, cx + T, y - T * .2, cx + T, y + T * .3); g.arc(cx, y + T * .3, T, 0, Math.PI); g.bezierCurveTo(cx - T, y - T * .2, cx - T * .5, y - T * .7, cx, y - T * 1.7); g.fill(); g.stroke(); }
    });
    cv.addEventListener('pointermove', e => { const x = e.clientX - cv.getBoundingClientRect().left; D.forEach((d, i) => { if (x > d.x && x < d.x + d.w) choc[i] = Math.max(choc[i], .35); }); });
    return B;
  }
  /* largeurs en pixels : proportionnelles au poids de chaque chapitre, avec un minimum lisible */
  function disposer(poids, W, min, ecart) { const n = poids.length, util = W - ecart * (n - 1) - 4, s = poids.reduce((a, b) => a + Math.sqrt(b), 0) || 1; let w = poids.map(p => Math.sqrt(p) / s * util); const petits = w.map(v => v < min), rest = util - petits.filter(Boolean).length * min, sg = w.reduce((a, v, i) => a + (petits[i] ? 0 : v), 0) || 1; w = w.map((v, i) => petits[i] ? min : v / sg * rest); let x = 2; return w.map(v => { const r = { x, w: v }; x += v + ecart; return r; }); }
  global.Eau = { carte, vases, disposer, projeter, calme };
})(window);
