/* ==========================================================================
   L'argent sur le compte, mois par mois ; et les communes d'une intercommunalité côte à côte
   Sans interface, sans réseau, sans stockage. Montants en euros. Règles RG-124 à RG-128 de SPEC.md.
   ========================================================================== */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Caisse = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const c2 = x => Math.round(x * 100) / 100, deux = n => String(n).padStart(2, '0');
  const plus = (m, n) => { const t = (+m.slice(0, 4)) * 12 + (+m.slice(5, 7)) - 1 + n; return Math.floor(t / 12) + '-' + deux(t % 12 + 1); };
  const moisApres = (m, n) => Array.from({ length: n }, (_, i) => plus(m, i + 1));

  /* RG-124 : solde de départ (fin d'un mois), un douzième des recettes et des dépenses courantes de l'année chaque mois,
     et les gros montants au mois où ils tombent. « annuel(an) » rend { rf, df, remb, inv } (inv : investissement courant, aides déduites) ; une année inconnue reprend la dernière connue. */
  function projeter(o) {
    const n = o.n || 12, M = moisApres(o.depuis, n), L = []; let s = Number(o.solde) || 0, der = null;
    for (const m of M) {
      const a = o.annuel(+m.slice(0, 4)) || der || { rf: 0, df: 0, remb: 0 }; der = a;
      const E = (o.evenements || []).filter(e => e.mois === m), som = z => E.filter(e => e.sens === z).reduce((t, e) => t + (Number(e.montant) || 0), 0), rec = a.rf / 12, dep = (a.df + (a.remb || 0) + (a.inv || 0)) / 12, debut = s;
      s = s + rec - dep + som('R') - som('D'); L.push({ mois: m, debut: c2(debut), rec: c2(rec), dep: c2(dep), plus: c2(som('R')), moins: c2(som('D')), fin: c2(s), ev: E });
    }
    const bas = L.reduce((x, y) => y.fin < x.fin ? y : x, L[0]), seuil = c2(der ? (der.df + (der.remb || 0)) / 12 : 0), perdu = (o.evenements || []).filter(e => !M.includes(e.mois));
    return { mois: L, bas, seuil, etat: bas.fin < 0 ? 'manque' : bas.fin < seuil ? 'juste' : 'oui', premier: L.find(x => x.fin < 0) || null, hors: perdu };
  }
  /* RG-125 : ce que le budget ouvert laisse à payer ou à recevoir en investissement. Une proposition : le mois reste à choisir. */
  function propositions(LIG) {
    const s = (f, v) => c2(LIG.filter(f).reduce((t, l) => t + Math.max(0, v(l) || 0), 0)), n = l => String(l.nat || l.cpt || ''), I = (l, z) => l.sens === z && String(l.sec)[0] === 'i';
    return [['travaux', 'D', 'Travaux et achats commandés, pas encore payés', s(l => I(l, 'D') && /^(?:20|21|23)/.test(n(l)), l => l.en - l.re)], ['aides', 'R', 'Subventions prévues, pas encore reçues', s(l => I(l, 'R') && /^13/.test(n(l)), l => l.vo - l.re)],
      ['tva', 'R', 'TVA à récupérer (FCTVA), pas encore reçue', s(l => I(l, 'R') && /^10222/.test(n(l)), l => l.vo - l.re)], ['emprunt', 'R', 'Emprunt voté, pas encore versé', s(l => I(l, 'R') && /^16(?!4[5-9]|9)/.test(n(l)), l => l.vo - l.re)]].filter(x => x[3] >= 500).map(([id, sens, nom, montant]) => ({ id, sens, nom, montant }));
  }

  /* RG-127 : les communes d'une intercommunalité. « L » : collectivités dépliées ; « voir » rend la base et la projection de chacune. */
  const ag = (o, k) => o.agregats[k] && o.agregats[k][o.an] != null ? o.agregats[k][o.an] : null;
  function commune(o, fin) {
    const rf = ag(o, 'Recettes de fonctionnement'), df = ag(o, 'Dépenses de fonctionnement'), eb = ag(o, 'Epargne brute'), remb = ag(o, 'Remboursements d\'emprunts hors GAD'), dette = ag(o, 'Encours de dette'), eq = ag(o, 'Dépenses d\'équipement');
    const e = eb != null ? eb : rf != null && df != null ? rf - df : null, faits = [];
    if (e != null && e < 0) faits.push('epargne-negative'); else if (e != null && remb != null && remb > e) faits.push('capital-non-couvert'); if (dette > 0 && e > 0 && dette / e > 12) faits.push('dette-longue');
    return { siren: o.siren, insee: o.insee, nom: o.nom, type: o.type, pop: o.pop || 0, rf, df, eb: e, taux: rf ? e / rf : null, remb, dette, ans: dette === 0 ? 0 : dette > 0 && e > 0 ? dette / e : null, eq, eqHab: eq != null && o.pop ? eq / o.pop : null, fin: fin ? fin.eb : null, serie: o.ans.map(a => ({ an: a, eb: o.agregats['Epargne brute'] ? o.agregats['Epargne brute'][a] : null })).filter(x => x.eb != null), faits };
  }
  /* le total des communes, seulement avec celles qui ont publié */
  function ensemble(L) { const s = k => L.reduce((t, c) => t + (c[k] || 0), 0), rf = s('rf'), eb = s('eb'), d = s('dette'); return { n: L.length, sans: L.filter(c => c.rf == null).length, pop: s('pop'), rf, df: s('df'), eb, taux: rf ? eb / rf : null, dette: d, ans: d > 0 && eb > 0 ? d / eb : null, eq: s('eq'), fin: L.some(c => c.fin != null) ? s('fin') : null }; }
  return { projeter, propositions, moisApres, plus, commune, ensemble };
});
