/* ==========================================================================
   Le fleuve du budget — d'où vient l'argent, où il va, ce qui reste pour investir.
   Deux fonctions pures : calculer (les montants) et tracer (le dessin). Sans interface, sans réseau, sans stockage.
   Montants en centimes entiers. Règles RG-87 à RG-90 et RG-140 de SPEC.md.
   ========================================================================== */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Fleuve = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const F = 'fonctionnement';
  const NOMS = {
    FR: { '002': 'Excédent reporté', '013': 'Remboursements sur salaires', '70': 'Ventes et services', '73': 'Impôts et taxes', '731': 'Impôts locaux', '74': 'Dotations et aides', '75': 'Loyers et autres recettes', '76': 'Produits financiers', '77': 'Recettes spécifiques', '78': 'Reprises sur provisions' },
    FD: { '002': 'Déficit reporté', '011': 'Achats et services', '012': 'Personnel', '014': 'Reversements', '65': 'Subventions et contributions', '66': 'Intérêts des emprunts', '67': 'Dépenses spécifiques', '68': 'Provisions' },
    IR: { '001': 'Excédent reporté', '024': 'Ventes de biens', '10': 'TVA remboursée et taxe d’aménagement', '13': 'Subventions reçues', '16': 'Emprunts', '27': 'Prêts remboursés' },
    ID: { '001': 'Déficit reporté', '10': 'Dotations à rendre', '13': 'Subventions à rendre', '16': 'Dette remboursée', '20': 'Études et logiciels', '204': 'Aides à l’équipement', '21': 'Achats durables', '23': 'Travaux' }
  };
  const MAXI = { FR: 6, FD: 6, IR: 4, ID: 5 };

  /* RG-87 : un courant par chapitre, le reste réuni dans « Autres ». Rien n'est perdu : la somme des courants est la somme des lignes.
     RG-88 : ce qui reste pour investir = recettes de fonctionnement − dépenses de fonctionnement de l'année (opérations réelles).
     RG-140 : les réserves sont un stock, pas une recette de l'année : résultats reportés (001, 002) et excédent capitalisé (compte 1068) n'entrent dans aucun
     total. Le solde du schéma est donc la variation du fonds de roulement. S'il est négatif, le prélèvement sur les réserves est dessiné à part.
     RG-89 : ce qui manque ou ce qui n'est pas affecté est un courant à part, jamais caché.
     lire(l) → { D, R } en centimes ; o.reports → { FR, FD, IR, ID } ; o.clos : des comptes, pas un budget ; o.ajust → { 'FD|012': 3 } en pour cent. */
  const compte = l => String(l.nat || l.cpt || '');
  function calculer(lignes, lire, o) {
    o = o || {}; const G = { FR: new Map(), FD: new Map(), IR: new Map(), ID: new Map() };
    const verser = (g, k, nom, v, id) => { if (!v) return; if (!G[g].has(k)) G[g].set(k, { k: g + '|' + k, code: k, nom: NOMS[g][k] || nom, v0: 0, ids: [], chapitres: [] }); const c = G[g].get(k); c.v0 += v; if (id) c.ids.push(id); };
    let stock = 0, flou = 0, prov = 0;                                                       // réserves reprises au budget ; chapitre 10 sans détail de comptes
    for (const l of lignes) { const m = lire(l), s = l.sec === F ? 'F' : 'I', c = compte(l); if (s === 'I' && /^1068/.test(c)) { stock += (m.R || 0) - (m.D || 0); continue; } if (s === 'I' && l.pol === '10' && c.length < 4) flou += m.R || 0; if (s === 'F' && /^[67]8/.test(c || l.pol || '')) prov += (m.R || 0) - (m.D || 0); for (const S of ['D', 'R']) verser(s + S, l.pol || '?', l.polL || 'Chapitre ' + l.pol, m[S] || 0, l.id); }
    for (const g in o.reports || {}) stock += (g[1] === 'R' ? 1 : -1) * o.reports[g];
    const R = { neg: [] };
    for (const g in G) for (const [k, c] of G[g]) if (c.v0 < 0) {                    // une annulation (montant négatif) change de rive : le total net ne bouge pas
      G[g].delete(k); const h = g[0] + (g[1] === 'D' ? 'R' : 'D'); verser(h, 'net', 'Annulations', -c.v0); G[h].get('net').ids.push(...c.ids); R.neg.push(c.k);
    }
    const aj = o.ajust || {};
    for (const g in G) {
      let L = [...G[g].values()].sort((a, b) => b.v0 - a.v0); const t = L.reduce((a, c) => a + c.v0, 0), max = (o.max || MAXI)[g];
      const garde = L.filter((c, i) => i < max - 1 && c.v0 >= t * .012), reste = L.filter(c => !garde.includes(c));
      if (reste.length === 1) garde.push(reste[0]);
      else if (reste.length) garde.push({ k: g + '|autres', code: 'autres', nom: g[1] === 'R' ? 'Autres recettes' : 'Autres dépenses', v0: reste.reduce((a, c) => a + c.v0, 0), ids: [].concat(...reste.map(c => c.ids)), chapitres: reste.map(c => ({ nom: c.nom, v: c.v0 })) });
      R[g] = garde.map(c => Object.assign(c, { v: Math.max(0, Math.round(c.v0 * (1 + (aj[c.k] || 0) / 100))) }));
      R['t' + g] = R[g].reduce((a, c) => a + c.v, 0);
    }
    R.epargne = R.tFR - R.tFD;
    R.disponible = Math.max(0, R.epargne) + R.tIR;                                 // de quoi investir
    R.solde = R.tFR + R.tIR - R.tFD - R.tID;                                       // variation du fonds de roulement
    R.provisions = prov;                                                            // dotations (68) et reprises (78) : les comptes publiés les laissent hors du fonds de roulement
    R.clos = !!o.clos; R.reserves = o.clos ? 0 : stock; R.flou = flou;              // des comptes clos : le prélèvement est un fait, il n'y a rien à couvrir
    R.manque = o.clos ? 0 : Math.max(0, -(R.solde + stock)); R.sansEmploi = o.clos ? 0 : Math.max(0, R.solde + stock); // 0 et 0 quand le budget est équilibré
    R.recettes = R.FR.length > 0; R.investissement = R.ID.length + R.IR.length > 0;
    return R;
  }

  /* RG-90 : la largeur d'un courant est proportionnelle à son montant, à la même échelle du haut en bas (1 point au minimum pour rester visible). */
  function tracer(B, o) {
    const W = o.W, etroit = W < 560, r = etroit ? 8 : 16, ligne = etroit ? 60 : 62, marge = etroit ? Math.round(W * .31) : Math.min(250, Math.round(W * .27)), dev = etroit ? 0 : W * .035;
    const T = Math.min(300, W * .29, 2 * (W / 2 - dev - marge - 10 - r) - 4);       // la place de tourner avant la rive
    const epF = Math.max(0, B.epargne), manqueF = Math.max(0, -B.epargne), passe = Math.max(0, -(B.reserves || 0)), eI = B.disponible - B.tID - passe, manqueI = Math.max(0, -eI), resteI = Math.max(0, eI);
    const max = Math.max(B.tFR + manqueF, B.disponible + manqueI, 1), u = T / max, L = v => v > 0 ? Math.max(1, v * u) : 0, somme = A => A.reduce((a, c) => a + L(c.v), 0), cx = W / 2;
    const P = { W, courants: [], tronc: [], titres: [], phases: {}, u, manqueF, manqueI, resteI };
    const f1 = x => Math.round(x * 10) / 10;
    const filets = w => { const n = Math.max(1, Math.min(6, Math.round(w / 20))); return Array.from({ length: n }, (_, i) => w * (i + 1) / (n + 1)); };
    let y = o.haut || 16;
    const gauche = (A, xd, depart) => {                                             // les affluents : de la rive gauche vers le lit
      let a = xd; const S = [];
      for (const c of A) { const w = L(c.v); if (!w) continue; const h = Math.max(ligne, w + (etroit ? 12 : 18)); a -= w; S.push({ c, w, a, yh: y + (h - w) / 2, cy: y + h / 2 }); y += h; }
      const fin = y + r + (etroit ? 14 : 22);
      for (const s of S) { const { w, a, yh } = s, R = r + w;
        P.courants.push(Object.assign({}, s.c, { cote: 'g', w, cy: s.cy, xl: marge, x0: marge + 10, x1: a, h: ligne,
          d: 'M' + (marge + 10) + ' ' + f1(yh) + 'H' + f1(a - r) + 'A' + f1(R) + ' ' + f1(R) + ' 0 0 1 ' + f1(a + w) + ' ' + f1(yh + R) + 'V' + f1(fin) + 'H' + f1(a) + 'V' + f1(yh + R) + 'A' + r + ' ' + r + ' 0 0 0 ' + f1(a - r) + ' ' + f1(yh + w) + 'H' + (marge + 10) + 'Z',
          fils: filets(w).map(t => 'M' + (marge + 10) + ' ' + f1(yh + t) + 'H' + f1(a - r) + 'A' + f1(R - t) + ' ' + f1(R - t) + ' 0 0 1 ' + f1(a + w - t) + ' ' + f1(yh + R) + 'V' + f1(fin)) })); }
      if (depart) lit(xd, xd + depart, S.length ? S[0].yh - 40 : y, fin);
      y = fin; return [a, xd + (depart || 0)];
    };
    const droite = (A, xd, xg0, debut) => {                                         // les canaux : du lit vers la rive droite
      let b = xd; const fin = W - marge - 10;
      for (const c of A) { const w = L(c.v); if (!w) continue; const h = Math.max(ligne, w + (etroit ? 12 : 18)), yh = y + (h - w) / 2 + r, R = r + w;
        P.courants.push(Object.assign({}, c, { cote: 'd', w, cy: yh + w / 2, xl: W - marge, x0: b, x1: fin, h: ligne,
          d: 'M' + f1(b - w) + ' ' + f1(debut) + 'V' + f1(yh - r) + 'A' + f1(R) + ' ' + f1(R) + ' 0 0 0 ' + f1(b + r) + ' ' + f1(yh + w) + 'H' + f1(fin) + 'V' + f1(yh) + 'H' + f1(b + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f1(b) + ' ' + f1(yh - r) + 'V' + f1(debut) + 'Z',
          fils: filets(w).map(t => 'M' + f1(b - t) + ' ' + f1(debut) + 'V' + f1(yh - r) + 'A' + f1(r + t) + ' ' + f1(r + t) + ' 0 0 0 ' + f1(b + r) + ' ' + f1(yh + t) + 'H' + f1(fin)) }));
        b -= w; y += h; }
      y += r; return b;
    };
    const lit = (a, b, y0, y1, a2, b2, cle) => { a2 = a2 == null ? a : a2; b2 = b2 == null ? b : b2; const m = (y0 + y1) / 2, w = b - a, w2 = b2 - a2;
      if (Math.max(w, w2) < .5) return;                                             // pas d'eau, pas de lit
      const mince = Math.abs(w - w2) < 2 && w < 60;                                  // un filet garde sa largeur même en oblique
      P.tronc.push({ cle: cle || '', w, mince: mince && 'M' + f1((a + b) / 2) + ' ' + f1(y0) + 'C' + f1((a + b) / 2) + ' ' + f1(m) + ' ' + f1((a2 + b2) / 2) + ' ' + f1(m) + ' ' + f1((a2 + b2) / 2) + ' ' + f1(y1), d: 'M' + f1(a) + ' ' + f1(y0) + 'C' + f1(a) + ' ' + f1(m) + ' ' + f1(a2) + ' ' + f1(m) + ' ' + f1(a2) + ' ' + f1(y1) + 'H' + f1(b2) + 'C' + f1(b2) + ' ' + f1(m) + ' ' + f1(b) + ' ' + f1(m) + ' ' + f1(b) + ' ' + f1(y0) + 'Z',
        fils: filets(Math.max(w, w2)).map(t => { const k = t / Math.max(w, w2), p = a + w * k, q = a2 + w2 * k; return 'M' + f1(p) + ' ' + f1(y0) + 'C' + f1(p) + ' ' + f1(m) + ' ' + f1(q) + ' ' + f1(m) + ' ' + f1(q) + ' ' + f1(y1); }) }); };
    const coude = etroit ? 46 : 74, a_part = (g, code, nom, v) => v > 0 ? [{ k: g + '|' + code, code, nom, v, v0: v, ids: [], chapitres: [], [code]: true }] : [];
    let libre = B.clos ? Infinity : Math.max(0, B.reserves || 0);                   // RG-140 : le besoin se prend d'abord sur les réserves ; au-delà, il manque
    const manque = (g, v) => { const pris = Math.min(v, libre); libre -= pris; return a_part(g, 'reserve', 'Pris sur les réserves', pris).concat(a_part(g, 'manque', 'Il manque', v - pris)); };

    let y0 = y; const srcF = B.FR.concat(manque('FR', manqueF)), usF = B.FD, wF = somme(srcF), wE = L(epF);
    let [a, b] = gauche(srcF, cx + dev + wF / 2); P.phases.sources = [y0, y]; P.titres.push({ cle: 'sources', x: b, cote: 'd', y: y0 });
    // au passage d'une étape à l'autre le lit se recentre : même débit, largeur ajustée des arrondis
    const wB = somme(usF) + wE, a1 = cx - dev - wB / 2; lit(a, b, y - 1, y + coude, a1, a1 + wB); y += coude; y0 = y;
    b = droite(usF, a1 + wB, a1, y - 1); P.phases.usages = [y0 - coude * .4, y]; P.titres.push({ cle: 'usages', x: a1, cote: 'g', y: y0 + 10 });
    let fondE = y0 - 1;
    if (B.investissement || epF) {
      const srcI = B.IR.concat(manque('IR', manqueI)), usI = B.ID.concat(a_part('ID', 'deficit', 'Déficit passé à combler', passe), a_part('ID', 'reste', B.clos ? 'Mis en réserve' : 'Reste sans emploi', resteI)), wI = somme(srcI) + wE;
      const yE = y + (etroit ? 120 : 130); P.phases.reste = [y - 30, yE + 20];
      if (wE) lit(a1, a1 + wE, fondE, y, a1, a1 + wE, 'epargne');
      P.epargne = { x: a1 + wE, y: y + 26, w: wE };
      const xd = cx + dev + wI / 2; if (wE) lit(a1, a1 + wE, y - 1, yE, xd - wE, xd, 'epargne');
      P.titres.push({ cle: 'reste', x: Math.max(a1 + wE, xd) + 6, cote: 'd', y: y + 18 });
      y = yE; y0 = y; const yS = y;
      if (srcI.length) {
        [a, b] = gauche(srcI, xd - wE); if (wE) lit(xd - wE, xd, yS - 1, y, null, null, 'epargne'); b = xd;
        P.phases.ajouts = [y0, y]; P.titres.push({ cle: 'ajouts', x: xd, cote: 'd', y: y0 + 26 });
      } else { a = xd - wE; b = xd; }
      const wU = somme(usI), a2 = cx - dev - wU / 2;
      if (wU && b > a) { lit(a, b, y - 1, y + coude, a2, a2 + wU); y += coude; y0 = y; droite(usI, a2 + wU, a2, y - 1); P.phases.investir = [y0 - coude * .4, y]; P.titres.push({ cle: 'investir', x: a2, cote: 'g', y: y0 + 10 }); }
    }
    P.H = Math.ceil(y + (o.bas == null ? 16 : o.bas)); return P;
  }

  /* un libellé sur deux lignes au plus, sans couper un mot */
  function couper(t, n, max) {
    max = max || 2;
    const m = String(t).split(' '), L = ['']; for (const x of m) { const c = L[L.length - 1]; if (c && (c + ' ' + x).length > n) L.push(x); else L[L.length - 1] = c ? c + ' ' + x : x; }
    if (L.length > max) { L.length = max; L[max - 1] = L[max - 1].replace(/[ ,]*$/, '') + '…'; } return L.filter(Boolean);
  }
  return { calculer, tracer, couper, NOMS };
});
