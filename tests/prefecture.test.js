// Règles RG-103 à RG-106 : le plan de comptes officiel, les lignes d'un document, les vérifications, le fichier XML.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs');
const P = require('../src/coeur/prefecture.js'), C = require('../src/coeur/coeur.js'), T = require('../src/coeur/tableur.js');
const brut = require('../src/reglages/plan-prefecture.json'), PLAN = require('../src/reglages/plan-m57.json'); P.charger(brut);
const L = (sens, compte, montant, o) => Object.assign({ sens, compte, montant, prec: 0, rar: 0, typ: 0, lib: '', fonction: '020', chapitre: C.chapitreDuCompte(compte, sens), sec: C.sectionDuCompte(compte) }, o || {});
const ordre = (a, b, m) => P.paire(a, b, m).map(x => Object.assign(x, { typ: /^04[13]$/.test(x.chapitre) ? 1 : 2, ordre: true, lib: '', fonction: '01' }));
const vir = m => [L('D', '023', m, { sec: 'fonctionnement', chapitre: '023', typ: 2, ordre: true }), L('R', '021', m, { sec: 'investissement', chapitre: '021', typ: 2, ordre: true })];
const bon = () => [L('D', '60612', 50000), L('D', '64111', 30000), L('R', '73111', 100000), L('D', '2188', 25000), L('D', '1641', 5000), L('R', '1641', 10000)].concat(vir(20000));
const etats = V => Object.fromEntries(V.points.map(p => [p.cle, p.etat])), v = (l, o) => P.verifier(l, Object.assign({ plan: 'D', an: 2027, doc: 'bp', fonctions: true, reconduites: [] }, o || {}));

test('RG-103 : le plan officiel 2026 et 2027, avec l’usage permis de chaque compte', () => {
  assert.deepEqual(brut.exercices, [2026, 2027]); assert.ok(Object.values(brut.groupes).join(' ').split(' ').length > 1600);
  const e = (c, s, t, p, a) => P.etatCompte(c, s, t, p, a || 2027).etat;
  assert.equal(e('60612', 'D', 0, 'D'), 'ok'); assert.equal(e('60612', 'R', 0, 'D'), 'usage'); assert.equal(e('6811', 'D', 0, 'D'), 'usage'); assert.equal(e('6811', 'D', 2, 'D'), 'ok');
  assert.equal(e('1316', 'R', 0, 'D', 2026), 'ok'); assert.equal(e('1316', 'R', 0, 'D', 2027), 'supprime'); assert.deepEqual(P.etatCompte('1316', 'R', 0, 'D', 2027).choix, ['13162', '13168']);
  assert.equal(e('13162', 'R', 0, 'D', 2026), 'inconnu'); assert.equal(e('13162', 'R', 0, 'D', 2027), 'ok');
  assert.equal(e('6411', 'D', 0, 'D'), 'detail'); assert.equal(e('6411', 'D', 0, 'A'), 'ok'); assert.equal(e('64111', 'D', 0, 'A'), 'inconnu'); assert.deepEqual(P.etatCompte('6451', 'D', 0, 'A', 2027).choix, ['6450']);
  assert.equal(e('99999', 'D', 0, 'D'), 'inconnu'); assert.equal(e('1316', 'R', 0, 'D', 2030), 'supprime', 'après le dernier plan connu : le dernier plan');
  assert.deepEqual(P.tiers('458111', 'D', 2027), { nature: '4581', numero: '11' }); assert.deepEqual(P.tiers('45412', 'D', 2027), { nature: '45412', numero: '0' }); assert.equal(P.tiers('60612', 'D', 2027), null);
  for (const c of ['62262', '65744', '74742', '13162']) assert.ok(PLAN[c], 'libellé du compte nouveau ' + c);
});
test('RG-104 : un montant réparti entre plusieurs lignes retombe juste au centime', () => {
  let g = 7; const h = n => { g = (g * 1103515245 + 12345) % 2147483648; return g % n; };
  for (let k = 0; k < 3000; k++) { const t = h(1e7) - 5e6, p = Array.from({ length: 1 + h(7) }, () => h(5) ? h(1e6) : 0), r = P.repartir(t, p); assert.equal(r.reduce((a, b) => a + b, 0), t); assert.equal(r.length, p.length); }
});
test('RG-104 : propositions, ajustements, budget ouvert ; les comptes remplacés gardent leur montant', () => {
  const csv = 'Section;Sens;Compte;Libellé;Fonction;BP 2027;DM 2027;Proposition 2028\nFonctionnement;Dépense;60612;Énergie;020;100;10;120\nFonctionnement;Dépense;60612;Énergie;212;300;0;310,55\nFonctionnement;Recette;73111;Impôts;01;400;10;430,55\nInvestissement;Dépense;1316;Reversement;01;0;0;5\n';
  const ex = T.importer(T.preparer([{ nom: '', lignes: C.lireCSV(csv) }], C, { fichier: 'b.csv' }), C, { plan: PLAN, fichier: 'b.csv' }), R = C.reglagesGeneriques(ex, 'aucun', ''), { lignes } = C.construire(ex, R, null);
  const e = {}, dire = (ac, q, i) => { const l = lignes.filter(y => y.ac === ac)[i || 0]; e[l.id] = Object.assign(e[l.id] || {}, q); }; const n6 = lignes.filter(y => y.ac === '60612').length; dire('60612', { d: n6 > 1 ? 120 : 430.55 }); if (n6 > 1) dire('60612', { d: 310.55 }, 1); dire('73111', { r: 430.55 }); dire('1316', { d: 5 });
  const x = P.lignes(lignes, e, ex, 'bp', [], C.saisieLigne), s = (d, q) => x.lignes.filter(l => l.sens === d).reduce((a, l) => a + l[q], 0);
  assert.equal(s('D', 'montant'), 43555); assert.equal(s('R', 'montant'), 43055); assert.equal(s('D', 'prec'), 40000);
  const c = P.lignes([], {}, ex, 'courant', [], C.saisieLigne).lignes; assert.equal(c.filter(l => l.sens === 'D').reduce((a, l) => a + l.montant, 0), 40000);
  const id = lignes.find(l => l.ac === '60612').id, dm = P.lignes(lignes, { [id]: { dmd: 12.34 } }, ex, 'dm', [], C.saisieLigne).lignes; assert.equal(dm.reduce((a, l) => a + l.montant, 0), 1234);
  const m = P.remplacer(x.lignes, { 'D|0|1316': '13162' }).find(l => l.compte === '13162'); assert.equal(m.montant, 500); assert.equal(m.ancien, '1316');
});
test('RG-105 : un budget juste passe ; chaque défaut est nommé', () => {
  assert.equal(v(bon()).bon, true, JSON.stringify(v(bon()).points.filter(p => p.etat === 'ko')));
  let e = etats(v(bon().concat(L('D', '6064', 1)))); assert.equal(e.eqF, 'ko');
  e = etats(v(bon().concat(L('R', '7788', 1)))); assert.equal(e.eqF, 'avis', 'un excédent n’est pas un déséquilibre (art. L1612-6)');
  e = etats(v(bon().filter(x => x.compte !== '021').concat(L('R', '10222', 20000)))); assert.equal(e.ordre, 'ko'); assert.equal(e.eqI, 'ok');
  e = etats(v(bon().concat(ordre('6811', '281831', 700), L('R', '7788', 700), L('D', '2188', 700)))); assert.equal(e.ordre, 'ok'); assert.equal(e.eqF, 'ok'); assert.equal(e.eqI, 'ok');
  const V = v(bon().concat(L('D', '1316', 100), L('R', '1321', 100))); assert.equal(etats(V).supprime, 'ko'); assert.deepEqual(V.points.find(p => p.cle === 'supprime').comptes[0].choix, ['13162', '13168']);
  assert.equal(etats(v(bon().map(x => x.compte === '64111' ? Object.assign({}, x, { compte: '6411' }) : x))).detail, 'ko'); assert.equal(etats(v(bon().map(x => x.compte === '64111' ? Object.assign({}, x, { compte: '' }) : x))).sans, 'ko');
  assert.equal(etats(v(bon().map(x => Object.assign({}, x, { fonction: '' })))).fct, 'ko'); assert.equal(etats(v(bon().map(x => Object.assign({}, x, { fonction: '999' })))).fctx, 'ko');
  assert.equal(etats(v(bon().map(x => Object.assign({}, x, { fonction: '' })), { fonctions: false })).fct, 'avis'); assert.equal(etats(v([])).vide, 'ko');
  assert.equal(etats(v(bon().concat(L('D', '6064', -5), L('R', '7788', -5)))).negatif, 'ko'); assert.equal(etats(v(bon(), { parFonction: true })).vote, 'ko'); assert.equal(etats(v(bon(), { an: 2028 })).an, 'avis');
  assert.equal(etats(v(bon())).dette, 'ok'); assert.equal(etats(v([L('D', '1641', 5000), L('R', '1641', 5000)])).dette, 'avis', 'un emprunt ne rembourse pas un emprunt (art. L1612-4)');
  e = v(bon().concat(L('D', '2188', 0, { rar: 300 }), L('R', '1321', 0, { rar: 300 }))); assert.equal(e.bon, true); assert.equal(e.totaux.ID, 30300, 'les restes repris comptent dans l’équilibre');
});
test('RG-105 : le virement qui équilibre le fonctionnement', () => {
  const l = bon().filter(x => !/^02[13]$/.test(x.compte)); assert.equal(P.virementEquilibre(l), 20000); assert.equal(P.virementEquilibre(l.concat(ordre('6811', '281831', 5000))), 15000); assert.equal(P.virementEquilibre([L('D', '60612', 5)]), 0);
  assert.equal(P.devinerPlan([L('D', '6411', 5), L('D', '6450', 5)], 2027), 'A'); assert.equal(P.devinerPlan([L('D', '64111', 5)], 2027), 'D');
});
const H = { collectivite: 'Valmorin-sur-Test & Cie', siret: '21450012300010', poste: '045012', nomPoste: 'SGC de Test', natCEPL: 'Commune', codColl: '201', codBud: '00', budget: 'Budget <principal>', plan: 'D', fonctions: true, exercice: 2027, doc: 'bp', aujourdhui: '2026-12-23', version: 'essai' };
test('RG-106 : le fichier relu par l’outil redonne les mêmes montants', async () => {
  const l = bon().concat(ordre('6811', '281831', 712), L('R', '7788', 712), L('D', '2188', 712.4 | 0), L('D', '458111', 900, { lib: 'Voirie « Nord »', sec: 'investissement' }), L('R', '458211', 900, { sec: 'investissement' })), x = P.ecrire(l, Object.assign({}, H, { vote: '2027-03-30' }));
  const u = new TextEncoder().encode(x), F = await T.lireClasseur(u.buffer.slice(u.byteOffset, u.byteOffset + u.length), 'bp.xml', C), ex = T.importer(T.preparer(F, C, { fichier: 'bp.xml' }), C, { plan: PLAN, fichier: 'bp.xml' });
  const t = s => ex.lignes.concat(ex.ordre).filter(y => y.sens === s).reduce((a, y) => a + Math.round(y.bp * 100), 0), w = s => l.filter(y => y.sens === s).reduce((a, y) => a + y.montant, 0);
  assert.equal(t('D'), w('D')); assert.equal(t('R'), w('R')); assert.equal(ex.N, 2027); assert.ok(ex.equilibre, 'équilibre retrouvé');
  const e = P.lireEntete(ex.tete); assert.equal(e.collectivite, H.collectivite); assert.equal(e.budget, H.budget); assert.equal(e.siret, H.siret); assert.equal(e.codColl, '201'); assert.equal(e.plan, 'D'); assert.equal(e.fonctions, true);
});
test('RG-106 : projet ou budget voté, décision modificative, plan abrégé sans fonction', () => {
  const x = P.ecrire(bon(), H); assert.match(x, /<ProjetBudget V="true"\/>/); assert.doesNotMatch(x, /<DteDec /); assert.match(x, /<MtPropNouv V="500.00"\/><MtPrev V="0.00"\/>/);
  assert.match(P.ecrire(bon(), Object.assign({}, H, { vote: '2027-03-30' })), /<ProjetBudget V="false"\/><DteDec V="2027-03-30"\/>[\s\S]*<MtPropNouv V="50.00"\/><MtPrev V="50.00"\/>/);
  const d = P.ecrire([L('D', '60612', -1205), L('D', '6064', 1205)], Object.assign({}, H, { doc: 'dm', numDM: 2, vote: '2027-06-01' })); assert.match(d, /<NatDec V="02"\/><NumDec V="2"\/>/); assert.match(d, /V="-12.05"/); assert.match(P.ecrire(bon(), Object.assign({}, H, { doc: 'dm', bs: true })), /<NatDec V="03"\/><Exer/);
  const a = P.ecrire(bon(), Object.assign({}, H, { plan: 'A', fonctions: false })); assert.match(a, /M57-M57_A/); assert.match(a, /<NatFonc V="1"\/>/); assert.doesNotMatch(a, /<Fonction /);
  assert.match(x, /<Nature V="023"\/><Fonction V="020"\/><ArtSpe V="false"\/><CodRD V="D"\/>.*<OpBudg V="1"\/><TypOpBudg V="2"\/>/); assert.doesNotMatch(x, /Scellement/, 'seul TotEM scelle');
});
test('RG-106 : ce qui manque dans l’en-tête est dit en clair ; un SIRET faux est refusé', () => {
  assert.deepEqual(P.manque(H), []); assert.equal(P.siretBon('21450012300011'), false); assert.equal(P.siretBon('217 100 148 00014'), true);
  assert.equal(P.manque({}).length, 6); assert.throws(() => P.lireEntete('<!DOCTYPE x><EnTeteDocBudgetaire>'), /interdites/); assert.throws(() => P.lireEntete('<a/>'), /document budgétaire/);
  assert.doesNotMatch(fs.readFileSync(__dirname + '/../src/coeur/prefecture.js', 'utf8'), /fetch\(|XMLHttp|localStorage/);
});

/* RG-141 : de vrais budgets votés, publiés par les collectivités (commune, intercommunalité, département, région), puis les chiffres d'une chambre régionale des comptes */
const VOTES = require('./donnees/budgets-votes/budgets.json').budgets, lignesVotees = b => b.lignes.map(g => ({ sens: g[0], compte: g[1], typ: g[2], sec: g[3] === 'F' ? 'fonctionnement' : 'investissement', chapitre: '', montant: g[4], rar: g[5], prec: 0, lib: '', fonction: '' }));
test('RG-141 : vrais budgets votés — en équilibre, dette couverte, ratios égaux à ceux publiés', () => {
  assert.deepEqual([...new Set(VOTES.map(b => b.type))].sort(), ['commune', 'département', 'intercommunalité', 'région']);
  for (const b of VOTES) {
    const X = lignesVotees(b), T = P.parSection(X), K = P.couverture(X);
    assert.equal(T.FD, T.FR, b.nom + ' : fonctionnement'); assert.equal(T.ID, T.IR, b.nom + ' : investissement');
    assert.ok(K.capital > 0 && K.solde + K.disponible >= 0, b.nom + ' : dette couverte'); assert.notEqual(P.verifier(X, { plan: 'D', an: 2026, doc: 'bp', fonctions: false, reconduites: [] }).points.find(p => p.cle === 'dette').etat, 'avis', b.nom);
    if (b.ratios) { const s = c => X.reduce((a, x) => a + (x.sens === c && x.sec === 'fonctionnement' && !x.typ && /^[67]/.test(x.compte) ? x.montant : 0), 0) / 100, r = s('R'), d = s('D'); assert.equal(+((r - d) / r * 100).toFixed(2), b.ratios.epargne, b.nom + ' : épargne'); assert.equal(Math.round(r / b.ratios.population), b.ratios.recettesParHab); assert.equal(Math.round(d / b.ratios.population), b.ratios.depensesParHab); }
  }
  const A = P.couverture(lignesVotees(VOTES.find(b => /Autun, budget principal 2025/.test(b.nom)))); assert.equal(A.anterieur, 0, 'Autun 2025 : le 1068 couvre au centime le déficit et les restes à réaliser');
});
test('RG-141 : les règles de l’annexe C1, une par une', () => {
  const x = (sens, compte, montant, typ, rar) => ({ sens, compte, montant, typ: typ || 0, rar: rar || 0, sec: 'investissement', chapitre: '' }), K = l => P.couverture(l);
  // Fréjus, avis n° 2025-0056 de la chambre Provence-Alpes-Côte d'Azur : 3 820 000 externes + 28 052 621 internes − 100 000 = 31 772 621
  const F = K([x('R', '10222', 280000000), x('R', '10226', 102000000), x('R', '021', 2805262100, 2), x('D', '10226', 10000000)]); assert.equal(F.propres - F.deduire, 3177262100);
  assert.equal(K([x('D', '1641', 100), x('D', '16449', 900), x('D', '166', 900), x('D', '165', 50), x('D', '1645', 70)]).capital, 100, 'ni trésorerie, ni refinancement, ni caution');
  assert.equal(K([x('R', '13146', 1), x('R', '13246', 2), x('R', '138', 4), x('R', '2763', 8), x('R', '261', 16), x('R', '1321', 1000), x('R', '1641', 1000), x('R', '1068', 1000), x('R', '2762', 1000, 1)]).propres, 31, 'subventions affectées, emprunt, réserve et opérations patrimoniales n’en sont pas');
  assert.equal(K([x('D', '13911', 5, 2), x('D', '198', 7, 2), x('D', '10226', 11)]).deduire, 23);
  let k = K([x('D', '1641', 100), x('R', '021', 100, 2), x('D', '001', 500), x('D', '2313', 0, 0, 300)]); assert.equal(k.anterieur, -800); assert.equal(k.disponible, 0); assert.equal(k.solde, 0, 'le déficit d’avant ne se retire pas des ressources propres (Notre-Dame-des-Landes, avis n° 2025-07)');
  k = K([x('D', '1641', 100), x('R', '10222', 60), x('R', '1068', 200), x('D', '001', 90), x('D', '2313', 0, 0, 80), x('R', '1321', 0, 0, 10)]); assert.equal(k.disponible, 40); assert.equal(k.solde + k.disponible, 0, 'le 1068 sert d’abord au déficit et aux restes à réaliser');
  assert.equal(K([x('R', '10222', 10, 0, 90)]).propres, 10, 'les restes à réaliser ne comptent pas deux fois');
});
