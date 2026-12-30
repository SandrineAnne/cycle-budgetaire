#!/usr/bin/env node
/* ==========================================================================
   Mesure, dans les comptes officiels embarqués (donnees/), ce que « Jusqu'en 2029 » a besoin de savoir :
   1. l'écart moyen entre chaque poste et la hausse des prix, de 2018 à 2025, par groupe de collectivités comparables ;
   2. la marge d'erreur : la méthode est rejouée depuis 2021, 2022, 2023 et 2024, puis comparée aux comptes réels.
   Écrit « mesures » dans src/reglages/conjoncture.json et docs/essai-sur-le-passe.md.
   Usage : node --max-old-space-size=6000 outils/mesurer_ecarts.js
   ========================================================================== */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const R = path.join(__dirname, '..'), H = require(path.join(R, 'src/coeur/horizon.js')), O = require(path.join(R, 'src/coeur/officiel.js'));
const FJ = path.join(R, 'src/reglages/conjoncture.json'), J = JSON.parse(fs.readFileSync(FJ, 'utf8'));
const paquets = fs.readdirSync(path.join(R, 'donnees')).filter(f => f.endsWith('.js')).sort().map(f => JSON.parse(zlib.gunzipSync(Buffer.from(/"\]="([^"]+)"/.exec(fs.readFileSync(path.join(R, 'donnees', f), 'utf8'))[1], 'base64'))));
const ans = paquets[0].ans, D = ans[0], F = ans[ans.length - 1], n = ans.length - 1;
const prix = (a, b) => { let x = 1; for (let y = a + 1; y <= b; y++) x *= 1 + J.passe.ipch[y] / 100; return x; }, basesF = (a, b) => { let x = 1; for (let y = a + 1; y <= b; y++) x *= 1 + J.passe.bases[y] / 100; return x; };
const pct = x => Math.round(x * 100) / 100, q = (L, p) => { const x = L.filter(isFinite).sort((a, b) => a - b); return x.length ? x[Math.min(x.length - 1, Math.floor(x.length * p))] : NaN; };
const A = { rf: 'Recettes de fonctionnement', df: 'Dépenses de fonctionnement', eb: 'Epargne brute', pe: 'Frais de personnel', ac: 'Achats et charges externes', co: 'Dépenses d\'intervention', cf: 'Charges financières', it: 'Impôts et taxes', il: 'Impôts locaux', ce: 'Concours de l\'Etat', dg: 'Dotation globale de fonctionnement', ve: 'Ventes de biens et services' };

const T = [];
for (const P of paquets) for (const c of P.c) {
  const [siren, , nom, type, pop] = c, ag = {}; for (const [k, l] of Object.entries(A)) ag[k] = c[9][P.ag.indexOf(l)] || [];
  if (!ans.every((_, i) => ag.rf[i] > 0 && ag.df[i] > 0)) continue;
  if (P.dep === '75' && type === 'C') continue;                              // Paris exerce aussi les compétences d'un département
  const o = O.deplier(P, siren), b = H.baseDe(o.lignes.map(l => ({ sens: l.sens, sec: l.sec, chap: l.chap, compte: l.compte, m: l.re })));
  T.push({ nom, type, pop, g: H.groupe(type, pop), ag, b });
}

/* 1. écarts */
const mesures = { du: D, au: F, prix: pct((prix(D, F) ** (1 / n) - 1) * 100), ecarts: {}, marges: {}, biais: {}, effectifs: {} };
for (const [g, , ] of H.GROUPES) {
  let L = T.filter(c => c.g === g); mesures.effectifs[g] = L.length;
  // intercommunalités : seulement celles dont le périmètre n'a pas bougé (ni personnel ni dépenses à plus de 15 % d'écart d'une année sur l'autre)
  if (g === 'epci') { L = L.filter(c => ans.every((_, i) => !i || (Math.abs(c.ag.pe[i] / c.ag.pe[i - 1] - 1) < .15 && Math.abs(c.ag.df[i] / c.ag.df[i - 1] - 1) < .15))); mesures.epciStables = L.length; }
  const som = (k, i) => L.reduce((t, c) => t + (c.ag[k][i] || 0), 0), an = k => (som(k, n) / som(k, 0)) ** (1 / n) - 1, ecart = k => pct(((1 + an(k)) * 100 - 100) - mesures.prix);
  const part = L.reduce((t, c) => t + c.b.traitement, 0) / L.reduce((t, c) => t + c.b.postes.personnel, 0);
  const point = Object.values(J.passe.point).reduce((x, p) => x * (1 + p / 100), 1) - 1, cn = J.passe.cnracl[F] - J.passe.cnracl[D];
  mesures.ecarts[g] = { personnel: pct(an('pe') * 100 - (J.choix.partPoint * point * 100 + part * cn) / n), achats: ecart('ac'), contributions: ecart('co'), ventes: g === 'synd' ? 0 : ecart('ve'), dgf: g === 'synd' ? 0 : pct(an('dg') * 100), part: pct(part) };
}

/* 2. essai sur le passé, avec les prix et les bases connus : l'erreur vient de la méthode et des décisions locales, pas de la prévision nationale */
const ligne = [];
for (const [g] of H.GROUPES) {
  const E = mesures.ecarts[g], err = [[], [], [], []], errR = [[], [], [], []], errD = [[], [], [], []], propre = [[], [], [], []], gele = [[], [], [], []];
  for (const c of T.filter(c => c.g === g)) for (let i = ans.indexOf(2021); i < n; i++) for (let h = 1; h <= 4 && i + h <= n; h++) {
    const a = ans[i], b = a + h, p = prix(a, b), x = k => c.ag[k][i] || 0, ev = (k, e) => x(k) * p * Math.pow(1 + e / 100, h);
    const dep = x('pe') * Math.pow(1 + (E.personnel + (J.choix.partPoint * 5 + E.part * 4 * 100 / 100) / n) / 100, h) + ev('ac', E.achats) + ev('co', E.contributions) + x('cf') + (x('df') - x('pe') - x('ac') - x('co') - x('cf'));
    const il = c.type === 'C' ? x('il') : 0, rec = il * basesF(a, b) + (c.type === 'C' ? x('it') - il : (x('it')) * p) + x('dg') * Math.pow(1 + E.dgf / 100, h) + (x('ce') - x('dg')) + ev('ve', E.ventes) + (x('rf') - x('it') - x('ce') - x('ve')) * p;
    const rf = c.ag.rf[i + h], df = c.ag.df[i + h], eb = rf - df;
    err[h - 1].push((eb - (rec - dep)) / rf * 100); errR[h - 1].push(Math.abs(rec / rf - 1) * 100); errD[h - 1].push(Math.abs(dep / df - 1) * 100);
    gele[h - 1].push(Math.abs(eb - (x('rf') - x('df'))) / rf * 100);
    if (i >= 3) { const t = k => Math.pow(Math.min(1.25, Math.max(.8, Math.pow(c.ag[k][i] / c.ag[k][i - 3], 1 / 3))), h); propre[h - 1].push(Math.abs(eb - (x('rf') * t('rf') - x('df') * t('df'))) / rf * 100); }
  }
  mesures.marges[g] = err.map(L => { const m = q(L, .5); return [Math.round((q(L, .25) - m) * 10) / 10, Math.round((q(L, .75) - m) * 10) / 10]; });
  mesures.biais[g] = err.map(L => Math.round(q(L, .5) * 10) / 10);
  const abs = L => q(L.map(Math.abs), .5);
  ligne.push([H.nomGroupe(g), mesures.effectifs[g], q(errR[2], .5), q(errD[2], .5), abs(err[2]), mesures.biais[g][2], q(propre[2], .5), q(gele[2], .5)]);
}

/* 3. toutes les collectivités projetées ensemble, face aux prévisions nationales */
J.mesures = mesures; const nat = {};
for (const [t, f] of [['communes', c => c.type === 'C'], ['intercommunalités', c => c.type === 'G']]) {
  const S = {}; for (const P of paquets) for (const c of P.c) { if (c[3] !== (t === 'communes' ? 'C' : 'G') || P.dep === '75' && c[3] === 'C') continue; const o = O.deplier(P, c[0]), B = H.baseOfficielle(o); if (!B) continue; for (const a of H.projeter(B, {}, J).annees) { const s = S[a.an] = S[a.an] || { rf: 0, df: 0, eb: 0, pers: 0, n: 0, neg: 0, equipement: 0, emprunt: 0, dette: 0 }; s.rf += a.rf; s.df += a.df; s.eb += a.eb; s.pers += a.postes.personnel; s.n++; if (a.eb <= 0) s.neg++; for (const k of ['equipement', 'emprunt', 'dette']) s[k] += a[k] || 0; } }
  nat[t] = S;
}
const f1 = x => (Math.round(x * 10) / 10).toFixed(1).replace('.', ','), md = x => (x / 1e9).toFixed(1).replace('.', ',');
let doc = '# L’essai sur le passé\n\nFabriqué par `outils/mesurer_ecarts.js` à partir des comptes 2018 à 2025 embarqués dans l’outil (OFGL, DGFiP). Ne pas modifier à la main.\n\n## Ce que l’essai mesure\n\nL’écran « Jusqu’en 2029 » prolonge les comptes à décisions inchangées. Pour savoir ce que vaut la méthode, l’outil la rejoue depuis 2021, 2022, 2023 et 2024, puis compare avec les comptes réels. Les prix et la hausse des bases sont ceux qui ont eu lieu : l’erreur mesurée vient de la méthode et de ce que chaque collectivité a décidé ensuite.\n\nErreur médiane à trois ans : une collectivité sur deux fait mieux, une sur deux fait moins bien. L’épargne se lit en points de recettes : 7 veut dire 7 € pour 100 € de recettes.\n\n| Groupe | Collectivités | Recettes | Dépenses | Épargne, méthode de l’outil | Sens de l’erreur | Épargne, en prolongeant la tendance des trois dernières années | Épargne, en gardant le montant de départ |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n' +
  ligne.map(l => '| ' + l[0][0].toUpperCase() + l[0].slice(1) + ' | ' + l[1].toLocaleString('fr-FR').replace(/\s/g, ' ') + ' | ' + f1(l[2]) + ' % | ' + f1(l[3]) + ' % | ' + f1(l[4]) + ' | ' + (l[5] > 0 ? '+' : '') + f1(l[5]) + ' | ' + f1(l[6]) + ' | ' + f1(l[7]) + ' |').join('\n') + '\n';
doc += '\nLe sens de l’erreur est l’écart médian entre l’épargne réelle et l’épargne calculée. Positif : la réalité a été meilleure que le calcul.\n\n## Ce qu’il faut en retenir\n\n- L’épargne d’une petite commune bouge beaucoup d’une année à l’autre. Aucune méthode ne la prévoit à moins de quelques points près. L’outil affiche donc toujours une fourchette, jamais un chiffre seul.\n- Prolonger sa propre tendance est la moins bonne méthode : une bonne ou une mauvaise année s’en trouve multipliée. L’outil ne le fait pas.\n- Garder tout simplement l’épargne de départ ne se trompe pas plus. La projection n’est donc pas une prédiction : elle montre où mènent les prix, les règles nationales et les habitudes si rien n’est décidé.\n- Elle sert à comparer des choix (un projet, un emprunt, un taux), plus qu’à annoncer une épargne à l’euro.\n- Les écarts entre chaque dépense et les prix sont mesurés sur la même période que l’essai (2018 à 2025). Sur des années vraiment nouvelles, l’erreur peut être un peu plus forte.\n- Pour les intercommunalités, la réalité a dépassé le calcul : des compétences et leurs recettes leur ont été transférées, et leur part de TVA montait encore avec les prix.\n';
doc += '\n## Les écarts retenus\n\nÉvolution moyenne par an de ' + D + ' à ' + F + ', en points au-dessus ou au-dessous des prix (' + f1(mesures.prix) + ' % par an, indice harmonisé). Le personnel et la DGF sont en rythme annuel, sans déduire les prix. Le personnel est compté hors hausse du point d’indice (3,5 % en juillet 2022, 1,5 % en juillet 2023) et hors cotisation de retraite (4 points de plus entre 2018 et 2025).\n\n| Groupe | Personnel, par an | Achats | Subventions et contributions | Services vendus | DGF, par an | Traitement des titulaires dans le personnel |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: |\n' + H.GROUPES.map(([g, , nm]) => { const e = mesures.ecarts[g], s = x => (x > 0 ? '+' : '') + f1(x); return '| ' + nm[0].toUpperCase() + nm.slice(1) + ' | ' + s(e.personnel) + ' % | ' + s(e.achats) + ' | ' + s(e.contributions) + ' | ' + s(e.ventes) + ' | ' + s(e.dgf) + ' % | ' + Math.round(e.part * 100) + ' % |'; }).join('\n') + '\n\nPour les intercommunalités, seules les ' + mesures.epciStables + ' dont le périmètre n’a pas bougé comptent : un transfert de compétence n’est pas une tendance.\n';
doc += '\n## Toutes les collectivités projetées ensemble\n\nScénario « Prévu », à décisions inchangées.\n\n' + Object.entries(nat).map(([t, S]) => { const Y = Object.keys(S); return '| ' + t[0].toUpperCase() + t.slice(1) + ' | ' + Y.join(' | ') + ' |\n| --- |' + Y.map(() => ' ---: |').join('') + '\n' + [['Recettes de fonctionnement, Md€', a => md(S[a].rf)], ['évolution', (a, i) => i ? f1((S[a].rf / S[Y[i - 1]].rf - 1) * 100) + ' %' : ''], ['Dépenses de fonctionnement, Md€', a => md(S[a].df)], ['évolution', (a, i) => i ? f1((S[a].df / S[Y[i - 1]].df - 1) * 100) + ' %' : ''], ['Épargne brute, Md€', a => md(S[a].eb)], ['Nombre dont l’épargne brute est nulle ou négative', a => String(S[a].neg)]].map(([nm, f]) => '| ' + nm + ' | ' + Y.map(f).join(' | ') + ' |').join('\n'); }).join('\n\n') + '\n\nPour comparer, dépenses de fonctionnement de toutes les administrations publiques locales : + 2,6 % en 2027, + 2,9 % en 2028, + 2,4 % en 2029 (mission sur la transparence des finances publiques, juillet 2026, avant la hausse des prix de l’automne). Pour 2026, La Banque Postale attend + 1,8 % de recettes et + 2,2 % de dépenses pour les communes et les intercommunalités : l’outil est plus prudent sur les recettes, car il ne compte ni construction nouvelle ni hausse des taux.\n';
fs.writeFileSync(path.join(R, 'docs/essai-sur-le-passe.md'), doc);
fs.writeFileSync(FJ, JSON.stringify(J, null, 1) + '\n'); console.log(doc); console.log(JSON.stringify(mesures.marges)); console.log(JSON.stringify(mesures.biais));
