/* ==========================================================================
   « Jusqu'en 2029 » : ce que deviennent les comptes à décisions inchangées, projets et choix ajoutés un par un
   Sans interface, sans réseau. Montants en euros. Règles RG-108 à RG-116 et RG-130 de SPEC.md.
   Hypothèses : src/reglages/conjoncture.json (sources et dates dedans). Écarts et marges : outils/mesurer_ecarts.js.
   ========================================================================== */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Horizon = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- RG-108 : chaque compte de fonctionnement va dans un poste, et chaque poste a une règle ---------- */
  const POSTES = {
    impots: ['R', 'Impôts locaux', 'La hausse des bases décidée chaque année par la loi. Taux inchangés, aucune construction nouvelle.'],
    fiscrev: ['R', 'Attribution de compensation et autres reversements reçus', 'Montants fixes.'],
    tva: ['R', 'Part de TVA', 'La TVA de l’année d’avant, moins la hausse des prix. La loi ne l’a voté que pour 2027. À partir de 2028, rien n’est décidé : l’outil garde la même règle, par prudence. Sans elle, cette recette suivrait aussi les prix.'],
    dmto: ['R', 'Droits de mutation (ventes de logements)', 'La prévision de l’État : une baisse en 2027, d’après sa révision de décembre. Puis la croissance.'],
    taxes: ['R', 'Autres taxes', 'La hausse des prix.'],
    dgf: ['R', 'Dotation de l’État (DGF)', 'Le montant notifié en 2026, puis le rythme constaté pour les collectivités de même taille.'],
    aides: ['R', 'Compensations, aides de l’État, de la région et du département', 'Montants fixes.'],
    partic: ['R', 'Participations (caisse d’allocations familiales, autres organismes)', 'La hausse des prix.'],
    ventes: ['R', 'Services vendus aux habitants', 'La hausse des prix et l’écart constaté.'],
    loyers: ['R', 'Loyers et autres recettes', 'La hausse des prix.'],
    autresR: ['R', 'Recettes diverses', 'Montants fixes.'],
    reverse: ['R', 'Reversements versés', 'Montants fixes. En moins des recettes.'],
    personnel: ['D', 'Personnel', 'Le rythme constaté, la cotisation de retraite des titulaires et le point d’indice.'],
    achats: ['D', 'Achats et services', 'La hausse des prix et l’écart constaté.'],
    contributions: ['D', 'Subventions et contributions', 'La hausse des prix et l’écart constaté.'],
    interets: ['D', 'Intérêts de la dette', 'La dette actuelle, puis les emprunts à venir au taux prévu.'],
    autresD: ['D', 'Dépenses diverses', 'Montants fixes.']
  };
  function poste(sens, chap, compte) {
    const c = String(compte || ''), h = String(chap || '');
    if (/^[67]8[16]/.test(c)) return null;                                       // provisions : l'Observatoire ne les compte pas dans l'épargne
    if (sens === 'D') {
      if (h === '014' || /^739/.test(c)) return 'reverse';
      if (h === '012' || /^(64|621|631|633)/.test(c)) return 'personnel';
      if (/^66/.test(c) || h === '66') return 'interets';
      if (/^65/.test(c) || h === '65' || h === '016' || h === '017') return 'contributions';
      if (h === '011' || /^6[0-3]/.test(c)) return 'achats';
      return 'autresD';
    }
    if (/^77[56]/.test(c)) return null;                                       // produit des ventes de biens : exceptionnel, compté en investissement
    if (h === '013' || /^6/.test(c)) return 'personnel';                      // remboursements sur salaires : en moins du personnel
    if (/^735/.test(c)) return 'tva';
    if (/^(7312|73223|73225|7332)/.test(c)) return 'dmto';
    if (/^732/.test(c)) return 'fiscrev';
    if (/^(73111|73133|73135|73136)/.test(c) || /^7311$/.test(c) || /^731$/.test(c) || (c === '' && h === '731')) return 'impots';
    if (/^73/.test(c)) return 'taxes';
    if (/^741/.test(c)) return 'dgf';
    if (/^(744|7461|747[123]|748)/.test(c)) return 'aides';
    if (/^74/.test(c)) return 'partic';
    if (/^70/.test(c)) return 'ventes';
    if (/^75/.test(c)) return 'loyers';
    return 'autresR';
  }
  /* RG-109 : la base est un réalisé, jamais un budget voté. lignes : [{sens, sec, chap, compte, m}] en euros, écritures d'ordre exclues.
     Même définition des totaux que l'Observatoire : reversements (chapitre 014) et remboursements (013) déduits, ventes de biens et provisions exclues. */
  function baseDe(lignes) {
    const P = {}; for (const k of Object.keys(POSTES)) P[k] = 0; let traitement = 0;
    for (const l of lignes) {
      if (l.sec === 'investissement' || !l.m) continue; const k = poste(l.sens, l.chap, l.compte); if (!k) continue;
      const cote = POSTES[k][0]; P[k] += (l.sens === cote ? 1 : -1) * l.m;
      if (l.sens === 'D' && k === 'personnel') { const c = String(l.compte); if (/^64111/.test(c)) traitement += l.m; else if (c === '6411' || c === '6410') traitement += l.m * .78; }   // 0,78 : part du traitement dans les rémunérations des titulaires (balances 2025)
    }
    return { postes: P, traitement };
  }
  const total = (P, cote) => Object.keys(P).reduce((a, k) => a + (POSTES[k] && POSTES[k][0] === cote ? P[k] : 0), 0);

  /* ---------- RG-110 : groupes de collectivités comparables ---------- */
  const GROUPES = [['c200', 200, 'communes de moins de 200 habitants'], ['c500', 500, 'communes de 200 à 499 habitants'], ['c2000', 2000, 'communes de 500 à 1 999 habitants'], ['c3500', 3500, 'communes de 2 000 à 3 499 habitants'], ['c10000', 10000, 'communes de 3 500 à 9 999 habitants'], ['c50000', 50000, 'communes de 10 000 à 49 999 habitants'], ['cplus', Infinity, 'communes de 50 000 habitants et plus'], ['epci', 0, 'intercommunalités'], ['synd', 0, 'syndicats']];
  const groupe = (type, pop) => type === 'G' ? 'epci' : type === 'S' ? 'synd' : (GROUPES.find(g => pop < g[1]) || GROUPES[2])[0];
  const nomGroupe = g => (GROUPES.find(x => x[0] === g) || [])[2] || '';

  /* ---------- RG-111 : les taux d'évolution d'une année ---------- */
  const v = (o, a) => o && o[a] != null ? o[a] : null;
  function bases(J, sc, a) { const k = v(J.connu.bases, a); if (k != null) return k; const p = J.scenarios[sc].prix; return Math.round((p[a - 1] + p[a]) / 2 * 10) / 10; }   // la loi retient la hausse des prix de novembre à novembre
  function tva(J, sc, a) { const k = v(J.connu.tva, a); return k != null ? k : Math.max(0, J.scenarios[sc].croissance[a - 1]); }
  function dmto(J, sc, a) { const k = v(J.connu.dmto, a), c = J.scenarios[sc].croissance[a]; return k == null ? c : sc === 'prevu' || a <= 2026 ? k : Math.min(k, c); }   // un scénario moins favorable n'est jamais meilleur que le central
  /* part : poids du traitement des titulaires dans le personnel (la cotisation CNRACL ne porte que sur lui) */
  function tauxPoste(J, sc, k, a, g, part) {
    const S = J.scenarios[sc], E = (J.mesures && J.mesures.ecarts[g]) || {}, prix = S.prix[a], e = n => E[n] || 0;
    switch (k) {
      case 'impots': return bases(J, sc, a);
      case 'tva': return tva(J, sc, a);
      case 'dmto': return dmto(J, sc, a);
      case 'taxes': case 'partic': case 'loyers': return prix;
      case 'dgf': return e('dgf');
      case 'ventes': return prix + e('ventes');
      case 'personnel': { const h = v(J.connu.personnelHorsMesures, a); return (h != null ? h : e('personnel')) + J.choix.partPoint * J.connu.point[a] + (part || 0) * (J.connu.cnracl[a] - J.connu.cnracl[a - 1]); }
      case 'achats': { const p = v(J.connu.prixAchats, a); return (p != null ? p : prix) + e('achats'); }
      case 'contributions': { const p = v(J.connu.prixAchats, a); return (p != null ? p : prix) + e('contributions'); }
      default: return 0;
    }
  }

  /* ---------- RG-112 : l'investissement courant, d'après les six dernières années ---------- */
  function habitudes(serie, J) {
    const L = serie.filter(x => x.eq != null).slice(-6); if (!L.length) return null;
    const fin = L[L.length - 1].an, ip = (de, a) => { let x = 1; for (let y = de + 1; y <= a; y++) x *= 1 + (J.passe.ipch[y] != null ? J.passe.ipch[y] : J.scenarios.prevu.prix[y] || 0) / 100; return x; };
    const n = L.length, som = f => L.reduce((t, x) => t + (f(x) || 0), 0), eq = L.reduce((t, x) => t + x.eq * ip(x.an, fin), 0) / n, seq = som(x => x.eq);
    const fc = seq > 0 ? som(x => x.fctva) / seq : 0, ri = seq > 0 ? Math.max(0, som(x => x.ri) - som(x => x.fctva)) / seq : 0;
    // autres opérations (subventions versées, avances…) : ce qui manque pour retrouver la variation de la réserve
    let au = 0, k = 0; for (let i = 1; i < L.length; i++) { const x = L[i], p = L[i - 1]; if ([x.eb, x.ri, x.emp, x.remb, x.eq, x.fdr, p.fdr].some(z => z == null)) continue; au += x.eb + x.ri + x.emp - x.remb - x.eq - (x.fdr - p.fdr); k++; }
    return { annees: [L[0].an, fin], equipement: Math.max(0, eq), partFctva: Math.min(.25, Math.max(0, fc)), partAides: Math.min(1, ri), autres: k ? au / k : 0 };
  }

  /* RG-130 : prélèvements de 2025 et 2026 (Dilico). 90 % reviennent à la collectivité, étalés par la loi de finances 2027 (art. 174).
     Les postes concernés gardent un montant fixe : le net de l'année de départ y est donc déjà, chaque année compte l'écart avec lui. */
  function fluxLissage(J, leve, m, a) { const r = J.connu.lissage && J.connu.lissage[leve]; return !r ? 0 : a === leve ? -m : m * (r[a] || 0); }

  /* ---------- RG-113 : la projection ----------
     B : { an, postes, traitement, groupe, serie, dette, remb, interets, reserve, dgf2026 }
     X : { scenario, projets:[{an, cout, aides, fctva, fonct, emprunt}], tvaDelai:0|1|2, connus:[{sens, montant, de, a} ou {leve:2025|2026, montant}], impots:{pct, an}, frein:%, coussin:mois, taux:{poste:{an:%}}, invest:{an:€} } */
  function projeter(B, X, J) {
    X = X || {}; const sc = X.scenario || 'prevu', fin = J.jusquen, H = B.serie ? habitudes(B.serie, J) : null, S = J.scenarios[sc];
    const part = B.postes.personnel > 0 ? Math.min(.6, B.traitement / B.postes.personnel) : 0, projets = X.projets || [], tvaDelai = X.tvaDelai != null ? X.tvaDelai : 1, connus = X.connus || [], dureeE = X.duree || J.choix.dureeEmprunt, coussin = X.coussin != null ? X.coussin : J.choix.coussin;
    const R = [{ an: B.an, base: true, postes: Object.assign({}, B.postes), taux: {}, rf: total(B.postes, 'R'), df: total(B.postes, 'D'), dette: B.dette, reserve: B.reserve }];
    R[0].eb = R[0].rf - R[0].df;
    let P = Object.assign({}, B.postes), dette0 = B.dette == null ? null : Math.max(0, B.dette), reserve = B.reserve, impotsFaits = false; const prets = [], cumul = { prix: 1 };
    const tauxPaye = dette0 > 0 && B.interets > 0 ? Math.min(.08, B.interets / (B.detteAvant > 0 ? B.detteAvant : dette0)) : 0;
    for (let a = B.an + 1; a <= fin; a++) {
      const T = {}, N = {}, prix = S.prix[a] != null ? S.prix[a] : 0; cumul.prix *= 1 + prix / 100;
      for (const k of Object.keys(POSTES)) {
        if (k === 'interets') continue; const saisi = X.taux && X.taux[k] && X.taux[k][a];
        let t = saisi != null ? saisi : tauxPoste(J, sc, k, a, B.groupe, part);
        if (saisi == null && k === 'dgf' && a === 2026 && B.dgf2026 != null) t = B.dgf2026;
        if (saisi == null && X.frein && a > 2026 && (k === 'achats' || k === 'contributions' || k === 'personnel')) t -= X.frein;
        T[k] = t; N[k] = P[k] * (1 + (P[k] < 0 && k === 'reverse' ? 0 : t) / 100);
      }
      if (X.impots && X.impots.pct && !impotsFaits && a >= (X.impots.an || 2027)) { N.impots *= 1 + X.impots.pct / 100; impotsFaits = true; }
      // intérêts : dette actuelle au taux payé aujourd'hui, emprunts à venir au taux de leur année
      if (dette0 == null) { N.interets = P.interets; } else { N.interets = dette0 * tauxPaye + prets.reduce((t, p) => t + p.reste * p.taux, 0); if (!(B.interets > 0) && !prets.length) N.interets = P.interets; }
      T.interets = P.interets > 0 ? (N.interets / P.interets - 1) * 100 : 0;
      P = N; const vu = Object.assign({}, N), ligne = { an: a, postes: vu, taux: T, connusR: 0, connusD: 0 };
      for (const c of connus) if (c.leve) ligne.connusR += fluxLissage(J, c.leve, c.montant, a) - fluxLissage(J, c.leve, c.montant, B.an); else if (a >= c.de && a <= (c.a || fin)) ligne[c.sens === 'R' ? 'connusR' : 'connusD'] += c.montant;
      for (const p of projets) if (a > p.an && p.fonct) ligne.connusD += p.fonct;
      ligne.rf = total(vu, 'R') + ligne.connusR; ligne.df = total(vu, 'D') + ligne.connusD; ligne.eb = ligne.rf - ligne.df;
      if (dette0 != null) {
        // remboursements : au rythme actuel pour la dette d'aujourd'hui, par parts égales pour les emprunts à venir
        const r0 = Math.min(dette0, B.remb || 0), r1 = prets.reduce((t, p) => t + Math.min(p.reste, p.part), 0);
        const actif = projets.filter(p => p.an === a), eqP = actif.reduce((t, p) => t + p.cout, 0), eqC = X.invest && X.invest[a] != null ? X.invest[a] : H ? H.equipement * cumul.prix : 0;
        const fr = B.tvaSautee && a === J.connu.fctvaSautee ? 0 : J.connu.fctvaReste[a] != null ? J.connu.fctvaReste[a] : 1;   // une dépense ne donne droit qu'une fois au FCTVA : les dépenses 2025 des CC et CA l'ont eu en 2025
        // FCTVA d'un projet : versé la même année, l'année suivante (sans précision) ou deux ans après, selon la collectivité (CGCT, art. L1615-6, II)
        ligne.equipement = eqC + eqP; ligne.projets = eqP; ligne.autres = H ? H.autres : 0;
        ligne.aides = eqC * (H ? H.partAides + H.partFctva * fr : 0) + actif.reduce((t, p) => t + (p.aides || 0), 0) + projets.filter(p => p.an + tvaDelai === a).reduce((t, p) => t + p.cout * (p.fctva || 0) / 100, 0);
        ligne.remb = r0 + r1; ligne.en = ligne.eb - ligne.remb;
        // la réserve sert d'abord, sans descendre sous le coussin de sécurité ; l'emprunt couvre le reste
        const besoin = ligne.equipement + ligne.autres + ligne.remb - ligne.aides - ligne.eb, libre = reserve == null ? 0 : Math.max(0, reserve - coussin / 12 * ligne.df), force = actif.reduce((t, p) => t + (p.emprunt || 0), 0), pris = Math.min(Math.max(0, besoin - force), libre);
        ligne.emprunt = force + Math.max(0, besoin - force - pris); ligne.pris = pris; if (reserve != null) reserve += ligne.emprunt - besoin;
        dette0 -= r0; for (const p of prets) p.reste -= Math.min(p.reste, p.part);
        if (ligne.emprunt > 0) prets.push({ an: a, reste: ligne.emprunt, part: ligne.emprunt / dureeE, taux: (X.tauxEmprunt != null ? X.tauxEmprunt : (J.connu.oat[a] || 5) + J.choix.margeBanque) / 100 });
        ligne.dette = dette0 + prets.reduce((t, p) => t + p.reste, 0); ligne.reserve = reserve;
        ligne.annees = ligne.dette <= 0 ? 0 : ligne.eb <= 0 ? Infinity : ligne.dette / ligne.eb;
      }
      R.push(ligne);
    }
    R[0].annees = R[0].dette == null ? null : R[0].dette <= 0 ? 0 : R[0].eb <= 0 ? Infinity : R[0].dette / R[0].eb;
    return { annees: R, habitudes: H, scenario: sc, part, groupe: B.groupe };
  }

  /* RG-114 : la marge d'erreur, mesurée sur le passé : une collectivité sur deux reste dedans */
  function marge(J, g, h, rf) { const M = J.mesures && J.mesures.marges[g]; if (!M || h < 1) return null; const m = M[Math.min(h, M.length) - 1]; return [m[0] / 100 * rf, m[1] / 100 * rf]; }

  /* RG-115 : ce qui pèse, en euros par an la dernière année projetée */
  function leviers(B, X, J) {
    const der = o => { const a = projeter(B, Object.assign({}, X, o.x), o.J || J).annees; return a[a.length - 1].eb; }, ref = der({}), G = (f) => { const K = JSON.parse(JSON.stringify(J)); f(K); return K; }, sc = (X && X.scenario) || 'prevu', an = Math.max(2027, B.an + 1);
    if (an > J.jusquen) return [];
    return [
      ['impots', 'Les taux d’impôts locaux augmentés de 1 %', der({ x: { impots: { pct: ((X && X.impots && X.impots.pct) || 0) + 1, an: (X && X.impots && X.impots.an) || an } } }) - ref],
      ['prix', 'Un point de hausse des prix en plus en ' + an, der({ J: G(K => { K.scenarios[sc].prix[an] += 1; }) }) - ref],
      ['point', 'Le point d’indice augmenté de 1 % en ' + an, der({ J: G(K => { K.connu.point[an] += 1; }) }) - ref],
      ['frein', 'Un point de hausse en moins chaque année sur le personnel, les achats et les subventions', der({ x: { frein: ((X && X.frein) || 0) + 1 } }) - ref]
    ].filter(l => Math.abs(l[2]) >= 1);
  }

  /* RG-116 : un point de départ pour les lignes de fonctionnement du budget suivant, arrondi à la dizaine du côté prudent */
  function pointDeDepart(sens, chap, compte, montant, de, vers, B, J, sc) {
    const k = poste(sens, chap, compte); if (!k || !montant) return null; let x = montant; const part = B && B.postes.personnel > 0 ? Math.min(.6, B.traitement / B.postes.personnel) : 0;
    for (let a = de + 1; a <= vers; a++) { let t = tauxPoste(J, sc || 'prevu', k, a, B ? B.groupe : 'c2000', part); if (k === 'dgf' && a === 2026 && B && B.dgf2026 != null) t = B.dgf2026; x *= 1 + (a in J.connu.cnracl ? t : 0) / 100; }
    return sens === 'D' ? Math.ceil(Math.round(x * 100) / 1000) * 10 : Math.floor(Math.round(x * 100) / 1000) * 10;
  }

  /* la base d'une collectivité à partir de ses comptes officiels (officiel.js, deplier) */
  function baseOfficielle(o) {
    const b = baseDe(o.lignes.map(l => ({ sens: l.sens, sec: l.sec, chap: l.chap, compte: l.compte, m: l.re }))), ag = (n, a) => { const x = o.agregats[n]; return x && x[a] != null ? x[a] : null; };
    const serie = o.ans.map(a => ({ an: a, rf: ag('Recettes de fonctionnement', a), df: ag('Dépenses de fonctionnement', a), eb: ag('Epargne brute', a), eq: ag('Dépenses d\'équipement', a), ri: ag('Recettes d\'investissement hors emprunts', a), emp: ag('Emprunts hors GAD', a), remb: ag('Remboursements d\'emprunts hors GAD', a), dette: ag('Encours de dette', a), fdr: ag('Fonds de roulement', a), fctva: ag('FCTVA', a) })).filter(x => x.rf != null);
    const d = serie[serie.length - 1], an = o.an; if (!d || d.an !== an || !(total(b.postes, 'R') > 0)) return null;
    // l'écart éventuel avec les totaux publiés reste à part, à montant fixe : la courbe part bien du dernier point connu
    b.postes.autresR += d.rf - total(b.postes, 'R'); b.postes.autresD += d.df - total(b.postes, 'D');
    const av = serie[serie.length - 2], rb = serie.slice(-3).map(x => x.remb).filter(x => x != null).sort((x, y) => x - y), g = groupe(o.type, o.pop);
    const cles = o.type === 'G' ? ['Montant Dotation intercommunalité', 'Montant de la CPS après écrêtement des EPCI'] : ['Montant Dotation forfaitaire', 'Montant Dotation DSR', 'Montant Dotation DSU', 'Montant Dotation DNP'];
    const dot = a => cles.reduce((t, c) => t + ((o.dotations[c] || {})[a] || 0), 0), d25 = dot(2025), d26 = dot(2026);
    return { an, postes: b.postes, traitement: b.traitement, groupe: g, serie, dette: d.dette == null ? 0 : d.dette, detteAvant: av && av.dette, remb: rb.length ? rb[Math.floor((rb.length - 1) / 2)] : 0, interets: b.postes.interets, reserve: d.fdr, dgf2026: an === 2025 && d25 > 0 && d26 > 0 ? (d26 / d25 - 1) * 100 : null, tvaSautee: o.type === 'G' && /^(?:CC|CA)\b/i.test(o.nom || '') };
  }

  /* la base tirée du fichier ouvert : le réalisé de l'année « an » (champ r1 ou re, en centimes). La dette et la réserve viennent des comptes officiels
     quand ils sont connus, prolongés d'une année si le fichier est plus récent, ou de ce qui est saisi. */
  const CH_ORDRE = new Set(['001', '002', '021', '023', '024', '040', '041', '042', '043']);
  function baseFichier(L, an, champ, o, saisi, type, pop) {
    const X = []; let eq = 0, ri = 0, emp = 0, remb = 0, fc = 0, di = 0, vente = 0;
    for (const l of L) for (const s of ['D', 'R']) { const m = (l.m[s][champ] || 0) / 100; if (!m || CH_ORDRE.has(String(l.pol))) continue; const c = String(l.ac);
      if (l.sec !== 'investissement') { X.push({ sens: s, sec: l.sec, chap: l.pol, compte: c, m }); if (s === 'R' && /^775/.test(c)) vente += m; continue; }
      if (s === 'D') { if (/^16/.test(c) || l.pol === '16') remb += m; else { di += m; if (/^2[0123]/.test(c) && !/^204/.test(c)) eq += m; } }
      else if (/^16/.test(c) || l.pol === '16') emp += m; else if (!/^1068/.test(c)) { ri += m; if (/^10222/.test(c)) fc += m; } }
    const b = baseDe(X); if (!(total(b.postes, 'R') > 0) || !(total(b.postes, 'D') > 0)) return null;
    const off = o ? baseOfficielle(o) : null, rf = total(b.postes, 'R'), df = total(b.postes, 'D'), s = saisi || {}, serie = off ? off.serie.filter(x => x.an < an) : [], p = serie[serie.length - 1], suit = p && p.an === an - 1;
    const point = { an, rf, df, eb: rf - df, eq, ri: ri + vente, emp, remb, fctva: fc, dette: s.dette != null ? s.dette : suit && p.dette != null ? Math.max(0, p.dette + emp - remb) : null, fdr: s.reserve != null ? s.reserve : suit && p.fdr != null ? p.fdr + (rf - df) + ri + vente + emp - di - remb : null };
    return { an, postes: b.postes, traitement: b.traitement, groupe: groupe(o ? o.type : type || 'C', o ? o.pop : pop || 1500), serie: serie.concat([point]), dette: point.dette, detteAvant: suit ? p.dette : point.dette, remb, interets: b.postes.interets, reserve: point.fdr, dgf2026: null, fichier: true, tvaSautee: !!(off && off.tvaSautee) };
  }

  return { baseOfficielle, baseFichier, POSTES, poste, baseDe, total, GROUPES, groupe, nomGroupe, bases, tva, dmto, tauxPoste, habitudes, fluxLissage, projeter, marge, leviers, pointDeDepart };
});
