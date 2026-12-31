/* ==========================================================================
   Le fichier de la préfecture. Règles RG-103 à RG-106 de SPEC.md : réunir les lignes d'un document budgétaire (opérations
   réelles, d'ordre et reports), le vérifier comme le fera TotEM, puis l'écrire au format « document budgétaire » de la DGCL
   (schéma 118, M57). Montants en centimes. Sans interface, sans réseau, sans stockage.
   ========================================================================== */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Prefecture = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SCHEMA = '118', NS = 'http://www.minefi.gouv.fr/cp/demat/docbudgetaire';
  const cts = v => Math.round((v || 0) * 100);
  const CHAP_SEULS = /^(?:001|002|020|021|022|023|024)$/, INTERNE = /^04[13]$/, ENTRE = /^(?:021|023|040|042)$/;

  /* ---------- RG-103 : le plan de comptes officiel, avec l'usage permis de chaque compte ---------- */
  let PLAN = null;
  function charger(P) {   // src/reglages/plan-prefecture.json
    const T = new Map(); for (const k in P.groupes) { const v = k.split(','); P.groupes[k].split(' ').forEach(c => T.set(c, v)); }
    const ordonnes = [...T.keys()].sort(), F = {}; for (const k in P.fonctions) F[k] = new Set(P.fonctions[k].split(' '));
    PLAN = { ans: P.exercices, plans: P.plans, T, ordonnes, F };
    return PLAN;
  }
  const dernierPlan = () => PLAN.ans[PLAN.ans.length - 1];
  const col = (plan, an) => { const i = PLAN.ans.indexOf(+an); return (i < 0 ? (an < PLAN.ans[0] ? 0 : PLAN.ans.length - 1) : i) * PLAN.plans.length + Math.max(0, PLAN.plans.indexOf(plan)); };
  // usage : dépense ou recette, opération réelle (0), d'ordre entre sections (2), d'ordre dans la section (1)
  const bit = (sens, typ) => 1 << ((typ === 2 ? 2 : typ === 1 ? 4 : 0) + (sens === 'R' ? 1 : 0));
  const usage = (c, plan, an) => { const v = PLAN.T.get(c); return v ? v[col(plan, an)] : ''; };
  const permis = (c, sens, typ, plan, an) => { const u = usage(c, plan, an); return u !== '' && u !== 'x' && (+u & bit(sens, typ)) !== 0; };
  /* « ok », « supprime », « detail » (compte à préciser), « usage » (existe, mais pas de ce côté), « inconnu » ; et les comptes possibles */
  function etatCompte(c, sens, typ, plan, an) {
    if (/^00[12]$/.test(c)) return { etat: 'ok', choix: [] };
    if (permis(c, sens, typ, plan, an)) return { etat: 'ok', choix: [] };
    const u = usage(c, plan, an), dessous = PLAN.ordonnes.filter(x => x.length > c.length && x.startsWith(c) && permis(x, sens, typ, plan, an));
    if (u === 'x') return { etat: 'supprime', choix: (dessous.length ? dessous : PLAN.ordonnes.filter(x => x.length >= c.length && c.length > 3 && x.startsWith(c.slice(0, -1)) && permis(x, sens, typ, plan, an))).slice(0, 6) };
    if (u !== '' && u !== '0') return { etat: 'usage', choix: [] };
    if (dessous.length) return { etat: 'detail', choix: dessous.slice(0, 8) };
    for (let i = c.length - 1; i >= 3; i--) { if (permis(c.slice(0, i), sens, typ, plan, an)) return { etat: 'inconnu', choix: [c.slice(0, i)] }; if (permis(c.slice(0, i) + '0', sens, typ, plan, an)) return { etat: 'inconnu', choix: [c.slice(0, i) + '0'] }; }   // le plan abrégé regroupe : 6451 et 6453 dans 6450
    return { etat: 'inconnu', choix: c.length > 3 ? PLAN.ordonnes.filter(x => x.startsWith(c.slice(0, -1)) && permis(x, sens, typ, plan, an)).slice(0, 6) : [] };
  }
  /* un compte de tiers est subdivisé par opération (458111) : TotEM veut le compte du plan et le numéro à part */
  function tiers(c, plan, an) {
    if (!/^45[48]/.test(c)) return null;
    for (let i = c.length; i >= 4; i--) if (['', '0', 'x'].indexOf(usage(c.slice(0, i), plan, an)) < 0) return { nature: c.slice(0, i), numero: c.slice(i).replace(/\D/g, '').slice(0, 10) || '0' };
    return null;
  }

  /* ---------- RG-104 : les lignes d'un document ----------
     doc : « bp » (propositions N+1), « dm » (ajustements de N), « courant » (budget primitif de N, tel qu'il est dans le fichier).
     ordre : [{ sens, sec, chapitre, compte, fonction, montant, prec }] en centimes. */
  function repartir(total, poids) {   // au centime : les plus grands restes d'abord
    const s = poids.reduce((a, b) => a + Math.abs(b), 0); if (!poids.length) return [];
    if (!s) return poids.map((x, i) => i ? 0 : total);
    const R = poids.map(p => Math.trunc(total * Math.abs(p) / s)); let reste = total - R.reduce((a, b) => a + b, 0);
    const o = poids.map((p, i) => [Math.abs(total * Math.abs(p) / s - R[i]), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; reste; k = (k + 1) % o.length) { const pas = reste > 0 ? 1 : -1; R[o[k][1]] += pas; reste -= pas; }
    return R;
  }
  function lignes(LIG, entries, ex, doc, ordre, saisie, restes) {
    const src = new Map(ex.lignes.map(l => [l.cle, l])), S = [], reconduites = [];
    const pousser = x => { x.rar = x.rar || 0; if (x.montant || x.prec || x.rar) S.push(x); };   // restes : { « id|sens » : centimes } repris de l'année d'avant
    if (doc === 'courant') ex.lignes.forEach(l => pousser({ sens: l.sens, sec: l.sec, chapitre: l.pol, compte: l.nat || '', lib: l.acL, fonction: l.div || '', montant: cts(l.bp), rar: cts(l.rp), prec: 0 }));
    else for (const l of LIG) {
      const s = saisie(l, entries);
      for (const c of ['D', 'R']) {
        const m = l.m[c], es = c === 'D' ? s.ed : s.er, dm = (c === 'D' ? s.dmd : s.dmr) || 0;
        const total = doc === 'dm' ? dm : es != null ? es : m.vo, L = (l.cles || []).map(k => src.get(k)).filter(x => x && x.sens === c);
        const rar = (restes || {})[l.id + '|' + c] || 0; if (!total && !rar && (doc === 'dm' || !m.bp)) continue;
        if (doc === 'bp' && es == null && m.vo) reconduites.push(l.acL || l.nl);
        if (!L.length) { pousser({ sens: c, sec: l.sec, chapitre: l.pol, compte: /^[1-7]\d{2}/.test(l.ac) ? l.ac : '', lib: l.acL || l.nl, fonction: '', montant: total, rar, prec: 0 }); continue; }
        const poids = L.map(x => cts(x.vo || x.bp)), P = repartir(total, poids), Q = repartir(rar, poids);
        L.forEach((x, i) => pousser({ sens: c, sec: x.sec, chapitre: x.pol, compte: x.nat || '', lib: x.acL, fonction: x.div || '', montant: P[i], rar: Q[i], prec: cts(doc === 'dm' ? x.vo : x.bp) }));
      }
    }
    S.forEach(x => { x.typ = 0; if (!x.compte && (CHAP_SEULS.test(x.chapitre) || /^45[48]\d/.test(x.chapitre))) x.compte = x.chapitre; });
    for (const o of ordre || []) if (o.montant || o.prec) {
      const c = o.chapitre || '', compte = o.compte || (CHAP_SEULS.test(c) ? c : '');
      S.push({ sens: o.sens, sec: o.sec, chapitre: c, compte, lib: o.lib || '', fonction: o.fonction || '', montant: o.montant || 0, rar: 0, prec: o.prec || 0, typ: /^00[12]$/.test(compte) ? 0 : INTERNE.test(c) ? 1 : ENTRE.test(c) || ENTRE.test(compte) ? 2 : 2, ordre: !/^00[12]$/.test(compte), report: /^00[12]$/.test(compte) });
    }
    return { lignes: S, reconduites };
  }
  /* un compte à préciser ou supprimé se remplace dans la fenêtre : { « D|0|1316 » : « 13162 » } ; le fichier d'origine n'est pas touché */
  const cleCompte = x => x.sens + '|' + x.typ + '|' + (x.compte || x.chapitre + ' ' + x.lib);
  const remplacer = (L, T) => L.map(x => { const n = (T || {})[cleCompte(x)]; return n ? Object.assign({}, x, { compte: n, ancien: x.compte }) : x; });
  /* une écriture d'ordre ajoutée : deux comptes, un montant ; les chapitres se déduisent des sections */
  function paire(dep, rec, montant) {
    const F = c => /^[67]/.test(c), a = F(dep), b = F(rec), chap = (ici, autre) => ici === autre ? (ici ? '043' : '041') : ici ? '042' : '040', sec = f => f ? 'fonctionnement' : 'investissement';
    return [{ sens: 'D', sec: sec(a), chapitre: chap(a, b), compte: dep, montant, rar: 0, prec: 0 }, { sens: 'R', sec: sec(b), chapitre: chap(b, a), compte: rec, montant, rar: 0, prec: 0 }];
  }
  const total = x => x.montant + (x.rar || 0), somme = (L, f) => L.reduce((a, x) => a + (f(x) ? total(x) : 0), 0);   // les restes à réaliser repris comptent dans l'équilibre
  const parSection = L => { const T = {}; for (const [k, sec, s] of [['FD', 'fonctionnement', 'D'], ['FR', 'fonctionnement', 'R'], ['ID', 'investissement', 'D'], ['IR', 'investissement', 'R']]) T[k] = somme(L, x => x.sec === sec && x.sens === s); return T; };
  /* le virement qui équilibre le fonctionnement : ce qui reste des recettes, une fois tout le reste payé (jamais négatif) */
  const virementEquilibre = L => { const T = parSection(L.filter(x => !/^02[13]$/.test(x.compte))); return Math.max(0, T.FR - T.FD); };

  /* ---------- RG-141 : le remboursement de la dette, comme l'annexe C1 du budget M57 (C1.1 à C1.3, maquette 2026) ----------
     D = capital des emprunts (hors lignes de trésorerie et refinancements) + reprises et reversements (10, 139, 198, stocks) ;
     E = ressources propres de l'année ; les crédits de l'année seulement, sans les restes à réaliser.
     Années d'avant : 1068 + résultat 001 + solde des restes à réaliser. Négatif, il ne se retire pas des ressources propres (instruction M57, tome II). */
  const CAPITAL = /^(?:1631|1641|1643|16441|1671|1672|1678|1681|1682|1687)/, REPRISES = /^(?:10|139|198|3)/, EXTERNES = /^(?:021$|024$|10222|10226|10227|10228|13146|13156|13246|13256|138|26|27)/, INTERNES = /^(?:15|169|28|29|3|481|49|59)/;
  function couverture(L) {
    const I = L.filter(x => x.sec === 'investissement'), s = (f, k) => I.reduce((a, x) => a + (f(x) ? x[k || 'montant'] || 0 : 0), 0), cpt = x => x.compte || (CHAP_SEULS.test(x.chapitre || '') ? x.chapitre : '');
    const capital = s(x => x.sens === 'D' && !x.typ && CAPITAL.test(cpt(x))), deduire = s(x => x.sens === 'D' && x.typ !== 1 && REPRISES.test(cpt(x)));
    const propres = s(x => x.sens === 'R' && x.typ !== 1 && (EXTERNES.test(cpt(x)) || x.typ === 2 && INTERNES.test(cpt(x))));
    const reprise = s(x => x.sens === 'R' && /^(?:1068|001)$/.test(cpt(x))) - s(x => x.sens === 'D' && cpt(x) === '001'), restes = s(x => x.sens === 'R', 'rar') - s(x => x.sens === 'D', 'rar'), anterieur = reprise + restes;
    return { capital, deduire, aCouvrir: capital + deduire, propres, anterieur, disponible: Math.max(0, anterieur), solde: propres - capital - deduire };
  }

  /* ---------- RG-105 : ce que TotEM et la préfecture regardent ----------
     Chaque point : { cle, etat : 'ok' | 'ko' | 'avis', titre, dit, lignes : [texte] }. « ko » empêche l'envoi. */
  const euros = c => { const n = Math.abs(c), e = Math.floor(n / 100), d = n % 100; return (c < 0 ? '−' : '') + String(e).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') + (d ? ',' + String(d).padStart(2, '0') : '') + '\u00a0€'; };
  /* sans population connue : le plan où le plus de comptes du fichier sont utilisables ; à égalité, le développé quand il y a des fonctions */
  function devinerPlan(L, an) {
    const faux = p => new Set(L.filter(x => x.compte && (total(x) || x.prec)).filter(x => { const t = tiers(x.compte, p, an); return etatCompte(t ? t.nature : x.compte, x.sens, x.typ, p, an).etat !== 'ok'; }).map(x => x.compte)).size, a = faux('A'), d = faux('D');
    return a < d ? 'A' : d < a ? 'D' : L.some(x => x.fonction && !x.ordre) ? 'D' : 'A';
  }
  function verifier(L, o) {
    const plan = o.plan, an = o.an, P = [], dit = (cle, etat, titre, texte, l) => { l = l || []; const c = l.length && typeof l[0] === 'object'; P.push({ cle, etat, titre, dit: texte, lignes: c ? [] : l, comptes: c ? l : [] }); }, M = L.filter(total);
    const T = parSection(M), nomme = x => (x.compte || 'chapitre ' + (x.chapitre || '?')) + (x.lib ? ' ' + x.lib : '') + ', ' + (x.sens === 'D' ? 'dépense' : 'recette') + (x.typ ? ' d’ordre' : '') + ', ' + euros(total(x));
    if (!M.length) { dit('vide', 'ko', 'Le document est vide', o.doc === 'dm' ? 'Aucun ajustement saisi dans « Ajuster ».' : 'Aucun montant.'); return { points: P, totaux: T, bon: false }; }
    // équilibre : réel, ordre et reports compris (CGCT, art. L1612-4) ; un excédent n'est pas un déséquilibre (art. L1612-6 et L1612-7)
    for (const [k, nom] of [['F', 'Le fonctionnement'], ['I', 'L’investissement']]) { const d = T[k + 'D'], r = T[k + 'R'];
      if (d === r) dit('eq' + k, 'ok', nom + ' est en équilibre', euros(d) + ' en dépenses et en recettes.');
      else if (r > d) dit('eq' + k, 'avis', nom + ' a un excédent de ' + euros(r - d), 'Dépenses ' + euros(d) + ', recettes ' + euros(r) + '. C’est permis si l’excédent est voulu (art. L1612-6 et L1612-7).' + (k === 'F' ? ' Sinon, l’ajouter au virement à l’investissement.' : ''));
      else dit('eq' + k, 'ko', nom + ' n’est pas en équilibre', 'Dépenses ' + euros(d) + ', recettes ' + euros(r) + '. Il manque ' + euros(d - r) + ' de recettes.'); }
    // opérations d'ordre : chaque écriture a son pendant
    const V = (c, s) => somme(M, x => (x.compte === c || x.chapitre === c) && x.sens === s), couples = [['023', 'D', '021', 'R', 'le virement à l’investissement'], ['042', 'D', '040', 'R', 'les amortissements et cessions'], ['042', 'R', '040', 'D', 'les reprises et travaux en régie'], ['041', 'D', '041', 'R', 'les opérations patrimoniales'], ['043', 'D', '043', 'R', 'les opérations internes au fonctionnement']];
    const E = couples.map(([a, s, b, t, n]) => [a, s, b, t, n, V(a, s), V(b, t)]), faux = E.filter(e => e[5] !== e[6]);
    if (faux.length) dit('ordre', 'ko', 'Une opération d’ordre n’a pas son pendant', 'Une écriture d’ordre s’inscrit pour le même montant en dépense et en recette.', faux.map(e => 'Pour ' + e[4] + ' : chapitre ' + e[0] + ' en ' + (e[1] === 'D' ? 'dépense' : 'recette') + ' ' + euros(e[5]) + ', chapitre ' + e[2] + ' en ' + (e[3] === 'D' ? 'dépense' : 'recette') + ' ' + euros(e[6])));
    else if (E.some(e => e[5])) dit('ordre', 'ok', 'Les opérations d’ordre se répondent', E.filter(e => e[5]).map(e => (e[0] === e[2] ? e[0] : e[0] + ' et ' + e[2]) + ' : ' + euros(e[5])).join(', ') + '.');
    else if (o.doc !== 'dm') dit('ordre', 'avis', 'Aucune opération d’ordre', 'Ni virement, ni amortissement. C’est rare : vérifier avec le budget voté.');
    // comptes : ceux du plan de l'exercice, au niveau de détail voulu, du bon côté
    const mauvais = { detail: [], supprime: [], usage: [], inconnu: [], sans: [] }, vus = new Set();
    for (const x of M) {
      if (!x.compte) { mauvais.sans.push({ cle: cleCompte(x), texte: nomme(x), choix: [] }); continue; }
      const t = tiers(x.compte, plan, an), c = t ? t.nature : x.compte, k = c + x.sens + x.typ; if (vus.has(k)) continue; vus.add(k); const tout = somme(M, y => y.compte === x.compte && y.sens === x.sens && y.typ === x.typ);
      const e = etatCompte(c, x.sens, x.typ, plan, an); if (e.etat !== 'ok') mauvais[e.etat].push({ cle: cleCompte(x), texte: nomme(Object.assign({}, x, { montant: tout, rar: 0 })), choix: e.choix });
    }
    const nb = Object.values(mauvais).reduce((a, b) => a + b.length, 0), pl = (n, s, p) => n + ' ' + (n > 1 ? p : s);
    if (!nb) dit('comptes', 'ok', 'Tous les comptes existent dans le plan M57 ' + (plan === 'A' ? 'abrégé' : 'développé') + ' ' + Math.min(an, dernierPlan()), pl(new Set(M.map(x => x.compte)).size, 'compte vérifié.', 'comptes vérifiés.'));
    if (mauvais.sans.length) dit('sans', 'ko', pl(mauvais.sans.length, 'ligne sans numéro de compte', 'lignes sans numéro de compte'), 'Le fichier de la préfecture est détaillé par compte.', mauvais.sans);
    if (mauvais.detail.length) dit('detail', 'ko', pl(mauvais.detail.length, 'compte à préciser', 'comptes à préciser'), 'Ce sont des regroupements : choisir un compte plus détaillé.' + (plan === 'D' ? ' Au-dessous de 3 500 habitants, le plan abrégé suffit le plus souvent.' : ''), mauvais.detail);
    if (mauvais.supprime.length) dit('supprime', 'ko', pl(mauvais.supprime.length, 'compte supprimé', 'comptes supprimés') + ' en ' + Math.min(an, dernierPlan()), 'Ils ne servent plus : reprendre le montant sur un autre compte.', mauvais.supprime);
    if (mauvais.usage.length) dit('usage', 'ko', pl(mauvais.usage.length, 'compte utilisé', 'comptes utilisés') + ' du mauvais côté', 'Dépense au lieu de recette, ou opération réelle au lieu d’une opération d’ordre.', mauvais.usage);
    if (mauvais.inconnu.length) dit('inconnu', 'ko', pl(mauvais.inconnu.length, 'compte absent', 'comptes absents') + ' du plan ' + (plan === 'A' ? 'abrégé' : 'développé'), plan === 'A' ? 'Au-dessous de 3 500 habitants, le plan abrégé s’applique, sauf si la collectivité a choisi le plan développé.' : 'Numéro inventé ou mal recopié.', mauvais.inconnu);
    if (an > dernierPlan()) dit('an', 'avis', 'Plan de comptes ' + an + ' non connu de l’outil', 'La vérification s’est faite avec celui de ' + dernierPlan() + '. Des comptes ont pu changer.');
    // fonctions : toutes ou aucune
    const F = PLAN.F[plan] || new Set(), sansF = M.filter(x => !x.fonction && !x.ordre && !x.report && !CHAP_SEULS.test(x.compte)), fausses = [...new Set(M.filter(x => x.fonction && !F.has(x.fonction)).map(x => x.fonction))];
    if (o.fonctions) { if (sansF.length) dit('fct', 'ko', pl(sansF.length, 'ligne sans fonction', 'lignes sans fonction'), 'La présentation par fonction est obligatoire à partir de 3 500 habitants.', sansF.map(nomme)); if (fausses.length) dit('fctx', 'ko', pl(fausses.length, 'code de fonction inconnu', 'codes de fonction inconnus'), 'Codes absents de la nomenclature M57 : ' + fausses.slice(0, 20).join(', ') + '.'); if (!sansF.length && !fausses.length) dit('fct', 'ok', 'Chaque ligne a sa fonction', pl(new Set(M.map(x => x.fonction).filter(Boolean)).size, 'fonction.', 'fonctions.')); }
    else if (plan === 'D') dit('fct', 'avis', 'Présentation sans les fonctions', 'Elle est obligatoire à partir de 3 500 habitants.');
    // dette : le capital remboursé par des ressources propres (art. L1612-4), calculé comme l'annexe C1 du budget M57 (RG-141)
    if (o.doc !== 'dm') { const c = couverture(M), bon = c.solde >= 0 || c.solde + c.disponible >= 0;
      if (c.capital) dit('dette', bon ? 'ok' : 'avis', bon ? 'Le capital de la dette est couvert par des ressources propres' : 'Le capital de la dette semble dépasser les ressources propres', euros(c.aCouvrir) + ' à couvrir, ' + euros(c.propres) + ' de ressources propres de l’année' + (c.solde < 0 && c.disponible ? ', plus ' + euros(c.disponible) + ' disponibles des années d’avant' : '') + '.' + (bon ? '' : ' Un emprunt ne peut pas rembourser un emprunt : à vérifier, puis comparer à l’annexe C1 du budget.'),
        bon ? [] : ['À couvrir : capital de la dette ' + euros(c.capital) + (c.deduire ? ', reversements et reprises ' + euros(c.deduire) : ''), 'Ressources propres : virement, amortissements, FCTVA, taxe d’aménagement, cessions, remboursements de prêts', 'Années d’avant : ' + (c.anterieur > 0 ? euros(c.anterieur) + ' une fois payés le déficit et les restes à réaliser' : 'rien de disponible, une fois payés le déficit et les restes à réaliser')]); }
    if (o.parFonction) dit('vote', 'ko', 'Budget voté par fonction', 'Départements, régions et quelques grandes collectivités votent par fonction. Ce fichier est fait pour un vote par nature : garder le logiciel financier.');
    if (o.operations) dit('ope', 'avis', 'Budget voté avec des opérations d’équipement', 'Le fichier ne les porte pas : les ajouter dans TotEM, ou garder le fichier du logiciel financier.');
    const tp = M.filter(x => { const t = tiers(x.compte, plan, an); return t && t.numero === '0'; }); if (tp.length) dit('tiers', 'avis', pl(tp.length, 'opération pour un tiers', 'opérations pour un tiers') + ' sans numéro', 'Travaux pour le compte d’un propriétaire ou d’une autre collectivité : ajouter le numéro et le nom de l’opération dans TotEM.', tp.map(nomme));
    const neg = M.filter(x => x.montant < 0); if (neg.length && o.doc !== 'dm') dit('negatif', 'ko', pl(neg.length, 'montant négatif', 'montants négatifs'), 'Un budget primitif n’a que des montants positifs.', neg.map(nomme));
    if ((o.reconduites || []).length) dit('reconduit', 'avis', pl(o.reconduites.length, 'ligne sans proposition', 'lignes sans proposition'), 'Le montant voté cette année est repris tel quel.', o.reconduites);
    const perdus = L.filter(x => !total(x) && x.prec && x.compte && !usage((tiers(x.compte, plan, an) || { nature: x.compte }).nature, plan, an) && !/^00[12]$/.test(x.compte)); if (perdus.length) dit('prec', 'avis', pl(perdus.length, 'compte de l’an dernier absent', 'comptes de l’an dernier absents') + ' du plan', 'Il' + (perdus.length > 1 ? 's' : '') + ' n’apparaî' + (perdus.length > 1 ? 'tront' : 'tra') + ' pas dans la colonne « budget précédent ».', perdus.map(x => x.compte + ' ' + x.lib));
    return { points: P, totaux: T, bon: P.every(p => p.etat !== 'ko') };
  }

  /* ---------- RG-106 : le fichier, au schéma 118 de la DGCL ---------- */
  const xe = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/[<]/g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const mt = c => { const n = Math.abs(c); return (c < 0 ? '-' : '') + Math.floor(n / 100) + '.' + String(n % 100).padStart(2, '0'); };
  const siretBon = s => { const t = String(s || '').replace(/\s/g, ''); if (!/^\d{14}$/.test(t)) return false; if (/^356000000/.test(t)) return true; let a = 0; for (let i = 0; i < 14; i++) { let d = +t[i]; if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; } a += d; } return a % 10 === 0; };
  /* ce qui manque dans l'en-tête, en clair ; vide si tout y est */
  function manque(H) {
    const R = []; if (!String(H.collectivite || '').trim()) R.push('le nom de la collectivité'); if (!siretBon(H.siret)) R.push(H.siret ? 'un numéro SIRET valide (14 chiffres)' : 'le numéro SIRET');
    if (!/^\d{6,7}$/.test(H.poste || '')) R.push('le code du comptable (6 ou 7 chiffres)'); if (!String(H.nomPoste || '').trim()) R.push('le nom du comptable'); if (!/^[0-9A-Za-z]{1,3}$/.test(H.codColl || '')) R.push('le code collectivité (3 caractères)'); if (!/^[0-9A-Za-z]{1,2}$/.test(H.codBud || '')) R.push('le code budget (2 caractères)');
    return R;
  }
  function ecrire(L, H) {
    // une ligne par nature, fonction, sens et type d'opération ; les comptes de tiers gardent leur numéro d'opération
    const G = new Map(), avecF = !!H.fonctions;
    for (const x of L) {
      const t = tiers(x.compte, H.plan, H.exercice), nature = t ? t.nature : x.compte; if (!nature) continue;
      if (!total(x) && !/^00[12]$/.test(nature) && !usage(nature, H.plan, H.exercice)) continue;
      const f = avecF ? x.fonction || '01' : '', k = [x.sens, nature, f, x.typ, t ? t.numero : ''].join('|'), g = G.get(k) || { nature, f, sens: x.sens, typ: x.typ, tiers: t, lib: x.lib, m: 0, p: 0, r: 0 }; g.m += x.montant; g.p += x.prec; g.r += x.rar || 0; G.set(k, g);
    }
    const b = (n, v) => '<' + n + ' V="' + xe(v) + '"/>', opt = (n, v) => v == null || v === '' ? '' : b(n, v), R = [...G.values()].filter(g => g.m || g.p || g.r).sort((a, z) => (a.sens < z.sens ? -1 : a.sens > z.sens ? 1 : 0) || (a.nature < z.nature ? -1 : a.nature > z.nature ? 1 : 0) || (a.f < z.f ? -1 : 1)), dm = H.doc === 'dm', court = (s, n) => String(s || '').trim().slice(0, n);
    const reports = L.some(x => x.report && x.montant || x.rar), I = Object.entries(H.infos || {}).filter(([, v]) => v !== '' && v != null).map(([k, v]) => '<Information Code="' + xe(k) + '" V="' + xe(v) + '"/>').join('');
    return '<?xml version="1.0" encoding="UTF-8"?>\n<DocumentBudgetaire xmlns="' + NS + '" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n' + b('VersionSchema', SCHEMA) + '\n<BlocEditeur>' + b('CodeEditeur', 'Cycle budgetaire ' + (H.version || '')) + '</BlocEditeur>\n' +
      '<EnTeteDocBudgetaire>' + b('DteStr', H.aujourdhui) + b('LibellePoste', court(H.nomPoste, 100)) + b('IdPost', H.poste) + b('LibelleColl', court(H.collectivite, 100)) + b('IdColl', String(H.siret).replace(/\s/g, '')) + b('NatCEPL', court(H.natCEPL, 100)) + opt('Departement', H.departement) + '</EnTeteDocBudgetaire>\n' +
      '<Budget><EnTeteBudget>' + b('LibelleEtab', court(H.budget || H.collectivite, 100)) + b('IdEtab', String(H.siretBudget || H.siret).replace(/\s/g, '')) + b('CodColl', H.codColl) + opt('CodInseeColl', H.insee) + b('CodBud', H.codBud) + b('Nomenclature', 'M57-M57_' + H.plan) + '</EnTeteBudget>\n' +
      '<BlocBudget>' + b('NatDec', dm ? (H.bs ? '03' : '02') : '01') + (dm && !H.bs ? b('NumDec', H.numDM || 1) : '') + b('Exer', H.exercice) + b('ProjetBudget', H.vote ? 'false' : 'true') + opt('DteDec', H.vote) + b('NatVote', 'FcIc') + b('OpeEquip', 'false') + b('VoteFormelChap', 'false') + b('TypProv', '1') + b('BudgPrec', dm ? '2' : '1') + b('ReprRes', !reports && !(dm && H.reprise) ? '1' : dm || H.reprise === '3' ? '3' : '2') + b('NatFonc', avecF ? '3' : '1') + b('CodTypBud', H.annexe ? 'A' : 'P') + (H.annexe && H.siretPrincipal ? b('IdEtabPal', H.siretPrincipal) : '') + '</BlocBudget>\n' +
      '<InformationsGenerales>' + I + '</InformationsGenerales>\n' +
      R.map(g => '<LigneBudget>' + b('Nature', g.nature) + (g.tiers ? opt('LibCpte', court(g.lib, 100)) : '') + (avecF ? b('Fonction', g.f) : '') + b('ArtSpe', 'false') + b('CodRD', g.sens) + b('MtBudgPrec', mt(g.p)) + b('MtRARPrec', mt(g.r)) + b('MtPropNouv', mt(g.m)) + b('MtPrev', mt(H.vote ? g.m : 0)) + b('OpBudg', g.typ ? '1' : '0') + (g.typ ? b('TypOpBudg', g.typ) : '') + (g.tiers ? b('OpeCpteTiers', g.tiers.numero) : '') + '</LigneBudget>').join('\n') + '\n</Budget>\n</DocumentBudgetaire>\n';
  }
  /* l'en-tête d'un ancien fichier : le SIRET et les codes ne se retapent pas */
  function lireEntete(t) {
    if (/<!DOCTYPE|<!ENTITY/i.test(t)) throw new Error('Fichier XML refusé (déclarations interdites).');
    const x = String(t).slice(0, 60000).replace(/<(\/?)\w+:(?=[A-Z])/g, '<$1'); if (!/<EnTeteDocBudgetaire\b/.test(x)) throw new Error('Ce n’est pas un document budgétaire XML.');
    const de = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&apos;/g, '\'').replace(/&amp;/g, '&');
    const v = n => { const m = new RegExp('<' + n + '\\b[^>]*?\\bV\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(x); return m ? de(m[1] != null ? m[1] : m[2]).trim() : ''; }, no = v('Nomenclature');
    return { collectivite: v('LibelleColl'), siret: v('IdColl') || v('IdEtab'), poste: v('IdPost'), nomPoste: v('LibellePoste'), natCEPL: v('NatCEPL'), departement: v('Departement'), budget: v('LibelleEtab'), siretBudget: v('IdEtab'), insee: v('CodInseeColl'), codColl: v('CodColl'), codBud: v('CodBud'), plan: /M57_A/.test(no) ? 'A' : /M57/.test(no) ? 'D' : '', annexe: v('CodTypBud') === 'A', siretPrincipal: v('IdEtabPal'), fonctions: v('NatFonc') ? v('NatFonc') !== '1' : null, parFonction: v('NatFonc') === '2', operations: v('OpeEquip') === 'true' };
  }
  return { SCHEMA, charger, remplacer, paire, etatCompte, tiers, repartir, lignes, parSection, virementEquilibre, couverture, devinerPlan, verifier, manque, siretBon, ecrire, lireEntete, euros, dernierPlan };
});
