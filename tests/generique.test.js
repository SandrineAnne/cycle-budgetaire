/* RG-32 — import générique (version « collectivité ») : tableaux de dispositions variées, balance DGFiP, XML TotEM.
   Fichiers d'essai : tableaux, XML et balance de démonstration (montants et identifiants fictifs). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const C = require('../src/coeur/coeur.js'), plan = require('../src/reglages/plan-m57.json');
const D = __dirname + '/donnees/collectivite/';
const somme = (L, f, sens) => Math.round(L.filter(l => !sens || l.sens === sens).reduce((a, l) => a + (l[f] || 0), 0));

const T = require('../src/coeur/tableur.js');
const lireXML = (f, o) => { const A = T.preparer(T.lireBudgetXML(fs.readFileSync(D + f, 'utf8')), C, { fichier: f }), x = T.importer(A, C, Object.assign({ fichier: f }, o)); x.nomLu = T.nommer(A); return x; };
test('RG-32 : déductions M57 — chapitre, sens, section, imputation combinée', () => {
  assert.equal(C.chapitreDuCompte('60611', 'D'), '011'); assert.equal(C.chapitreDuCompte('6411', 'D'), '012'); assert.equal(C.chapitreDuCompte('739223', 'D'), '014');
  assert.equal(C.chapitreDuCompte('6419', 'R'), '013'); assert.equal(C.chapitreDuCompte('73111', 'R'), '731'); assert.equal(C.chapitreDuCompte('2041582', 'D'), '204');
  assert.equal(C.sensDuCompte('7022', null), 'R'); assert.equal(C.sensDuCompte('1641', null), 'D'); assert.equal(C.sensDuCompte('10222', null), 'R');
  assert.equal(C.sectionDuCompte('2135'), 'investissement'); assert.equal(C.sectionDuCompte('611'), 'fonctionnement');
  assert.deepEqual(C.decouperImputation('R-74-741121-01'), { sens: 'R', compte: '741121', chapitre: '74', fonction: '01' });
});

test('RG-32 : correspondance des colonnes proposée, années comprises', () => {
  const m = C.proposerCorrespondance(['Service', 'Sens', 'Section', 'Compte', 'Fonction', 'Libellé', 'BP 2026', 'Réalisé 2026', 'Proposition 2027', 'Réalisé 2025']);
  assert.deepEqual([m.service, m.sens, m.section, m.compte, m.fonction, m.libelle, m.bp, m.re, m.pr, m.r1, m.$annee], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 2026]);
  const m2 = C.proposerCorrespondance(['Chapitre', 'Article', 'Libellé', 'BP 2026', 'DM', 'Total voté', 'Engagé', 'Mandaté', 'Disponible']);
  assert.deepEqual([m2.chapitre, m2.compte, m2.libelle, m2.bp, m2.dm, m2.vo, m2.en, m2.re], [0, 1, 2, 3, 4, 5, 6, 7]);
  const m3 = C.proposerCorrespondance(['Imputation', 'Libellé', 'Crédits ouverts', 'Engagements', 'Réalisé', 'Reste à réaliser']);
  assert.deepEqual([m3.compte, m3.libelle, m3.vo, m3.en, m3.re], [0, 1, 2, 3, 4]);
});

test('RG-32 : les trois dispositions donnent les mêmes montants (titres, totaux, feuilles Dépenses/Recettes, imputation combinée)', async () => {
  const lire = async f => C.lireXlsx(fs.readFileSync(D + f).buffer.slice(0), true);
  // A : deux feuilles, lignes de titre de section, totaux de chapitre à écarter
  const A = await lire('suivi_commune_A.xlsx');
  const mA = C.proposerCorrespondance(A[0].lignes[C.detecterEntete(A[0].lignes)]);
  const exA = C.importerTableau(A, mA, { plan, annee: 2026 });
  // B : CSV d'un logiciel, imputation « D-011-60611-020 »
  const rowsB = C.lireCSV(fs.readFileSync(D + 'export_logiciel_B.csv', 'utf8'));
  const hB = C.detecterEntete(rowsB), exB = C.importerTableau([{ nom: '', lignes: rowsB, entete: hB }], C.proposerCorrespondance(rowsB[hB]), { plan, annee: 2026, regroupement: 'fonction' });
  // C : une feuille, années dans les titres
  const Cc = await lire('budget_comcom_C.xlsx');
  const exC = C.importerTableau(Cc, C.proposerCorrespondance(Cc[0].lignes[0]), { plan, regroupement: 'service' });
  for (const ex of [exA, exB, exC]) { assert.equal(ex.lignes.length, 105, ex.format); assert.equal(ex.N, 2026); }
  assert.equal(somme(exA.lignes, 'vo', 'D'), somme(exB.lignes, 'vo', 'D'));
  assert.equal(somme(exA.lignes, 'vo', 'R'), somme(exB.lignes, 'vo', 'R'));
  assert.equal(somme(exA.lignes, 're', 'D'), somme(exC.lignes, 're', 'D'));
  assert.ok(exA.ecartees.some(e => e.motif === 'total'));
  assert.ok(exB.lignes.every(l => /^\d$/.test(l.comF)));                       // regroupement par fonction (premier chiffre)
  assert.ok(exC.projet && exC.lignes.some(l => l.pr != null) && exC.lignes.some(l => l.rea[2025] > 0));   // proposition N+1 et réalisé N−1
  // tout se construit avec le cœur habituel
  const reg = C.reglagesGeneriques(exC, 'service', 'Essai');
  const r = C.construire(exC, reg);
  assert.equal(new Set(r.lignes.map(l => l.com)).size, 4);
  const ctrl = C.controler(exC, r.lignes, reg); assert.equal(ctrl.ecarts.length, 0);
});

test('RG-32 : balance DGFiP reconnue, réalisé par compte, ordre écarté, versée en réalisé N−1', () => {
  const rows = C.lireCSV(fs.readFileSync(D + 'balance_demonstration_2024.csv', 'utf8'));
  assert.ok(C.estBalanceDGFiP(rows[0]));
  const b = C.importerBalance(rows, { plan });
  assert.equal(b.N, 2024); assert.ok(b.lignes.length > 40); assert.ok(b.ecartees.length > 0);
  assert.ok(b.lignes.every(l => /^[1267]/.test(l.nat)));
  assert.ok(somme(b.lignes, 're', 'D') > 1e6);
  const x = lireXML('budget_primitif_2026.xml', { plan });
  const n = C.verserRealiseN1(Object.assign({}, x, { N: 2025, annees: [] }), b);
  assert.ok(n > 50);
});

test('RG-32 : document budgétaire XML (TotEM) — lignes réelles, ordre écarté, exercice et collectivité lus', () => {
  const x = lireXML('budget_primitif_2026.xml', { plan, regroupement: 'fonction' });
  assert.equal(x.N, 2026); assert.match(x.nomLu, /^COMMUNE DE DÉMONSTRATION \(ESSAI\)/); assert.ok(x.lignes.length >= 95);   // lignes de même compte et fonction réunies
  assert.equal(x.ecartees.length, 2);
  assert.throws(() => T.lireBudgetXML('<!DOCTYPE x><LigneBudget/>'), /refusé/);
});

test('RG-32 : modèle de saisie réimportable tel quel', () => {
  const rows = C.lireCSV(C.modeleSaisieCSV(2026).replace(/^﻿/, ''));
  const h = C.detecterEntete(rows), m = C.proposerCorrespondance(rows[h]);
  const ex = C.importerTableau([{ nom: '', lignes: rows, entete: h }], m, { plan });
  assert.equal(ex.lignes.length, 4); assert.equal(ex.N, 2026);
  assert.equal(ex.lignes[3].vo, 50000); assert.equal(ex.lignes[2].sens, 'R'); assert.equal(ex.lignes[0].rea[2025], 3900);
});

/* RG-34 et RG-35 — démo publique (communauté de communes fictive) et documents budgétaires pré-rédigés */
const demoCC = () => {
  const rows = C.lireCSV(fs.readFileSync(__dirname + '/../demo/collectivite/budget_cc_demonstration_2027-11-30.csv', 'utf8'));
  const ex = C.importerTableau([{ nom: '', lignes: rows, entete: 0 }], C.proposerCorrespondance(rows[0]), { plan, regroupement: 'fonction', nom: 'Communauté de communes de démonstration', date: '2027-11-30', annee: 2027 });
  const reg = C.reglagesGeneriques(ex, 'fonction', ex.collectivite);
  return { ex, L: C.construire(ex, C.migrerReglages(reg, reg)).lignes };
};
test('RG-34 : démo publique — exercice 2027, propositions 2028, épargne positive, libellés sans redoublement', () => {
  const { ex, L } = demoCC();
  assert.equal(ex.N, 2027); assert.equal(ex.dateArrete, '2027-11-30'); assert.ok(ex.projet);
  assert.ok(L.length >= 45 && L.every(l => !/^(.+) — \1$/.test(l.nl)));
  const D = C.donneesDocsCollectivite(L, {}, ex);
  assert.ok(D.epargneN1 > 0 && D.epargneNp > 0, 'épargne brute positive');
  assert.ok(D.inv.length === 6 && D.personnel.es > 0 && D.capital.es > 0);
});
test('RG-35 : documents — vocabulaire et visas selon le type de collectivité, DM reprise de l\'outil', () => {
  const { ex, L } = demoCC();
  const l = L.find(x => x.ac === '60612'), e = { [l.id]: { dmd: 15000, dmn: 'Hausse du prix' } };
  const D = C.donneesDocsCollectivite(L, e, ex);
  assert.equal(D.dm.length, 1); assert.equal(D.dm[0].montant, 1500000);
  const lire = M => { const z = Buffer.from(C.ecrireDocsCollectivite(D, M)); const i = z.indexOf('<w:document'); return z.toString('utf8', i, z.indexOf('</w:document>', i)); };   // archive non compressée
  const cc = lire({ type: 'cc', docs: ['dob', 'bp', 'dm'], seance: '10 février 2028' });
  assert.ok(cc.includes('Le Conseil communautaire') && cc.includes('L5211-36') && cc.includes('L1612-26') && cc.includes('PREND ACTE') && cc.includes('Hausse du prix'));
  assert.ok(!cc.includes('conseil municipal') && !/[Ss]ession/.test(cc));
  const co = lire({ type: 'commune', docs: ['presentation', 'rob', 'bp'] });
  assert.ok(co.includes('Le Conseil municipal') && co.includes('L2121-29') && co.includes('L1612-35 IV') && co.includes('L2312-1') && !co.includes('communes membres'));
  const bs = lire({ type: 'commune', docs: ['dm'], modif: 'bs' });
  assert.ok(bs.includes('Budget supplémentaire 2027') && bs.includes('compte financier unique 2026') && bs.includes('(002)') && !bs.includes('Décision modificative n°'));
  const dm2 = lire({ type: 'commune', docs: ['dm'], numDM: 2 });
  assert.ok(dm2.includes('Décision modificative n° 2') && dm2.includes('L1612-35'));
  const sy = lire({ type: 'syndicat', docs: ['bp'] });
  assert.ok(sy.includes('Le Comité syndical'));
});

test('RG-29 : assistant — numéro de compte, « tout le budget », mot de ligne, recherche hors de la carte affichée', () => {
  const { ex, L } = demoCC();
  const l0 = L.find(l => /^6\d{3,}/.test(l.ac) && l.com), autre = L.find(l => l.com && l.com !== l0.com).com;
  const o = { N: ex.N, com: autre, elargir: true };
  const rc = C.interrogerChiffres(l0.ac, L, {}, o);                               // un numéro de compte seul suffit
  assert.ok(rc && !rc.vide && rc.elargi && rc.com === 'all' && rc.lignes.some(v => v.id === l0.id));
  assert.deepEqual(rc.comptes, [l0.ac]);
  assert.ok(C.interrogerChiffres('compte ' + l0.ac, L, {}, o).lignes.some(v => v.id === l0.id));
  assert.equal(C.interrogerChiffres(l0.ac, L, {}, Object.assign({}, o, { elargir: false })).vide, true);   // sans élargissement : la carte affichée reste la portée
  const abs = C.interrogerChiffres('compte 9999', L, {}, o); assert.ok(abs.vide && abs.comptes.includes('9999'));   // compte absent : « aucune ligne », pas une fiche au hasard
  assert.equal(C.interrogerChiffres('tout le budget', L, {}, o).com, 'all');
  assert.equal(C.interrogerChiffres('combien pour tout le budget ?', L, {}, o).n, L.length);
  const mot = l0.acL.split(/\s+/).find(m => m.length >= 6);                         // un mot de libellé, sans mot « chiffré »
  assert.equal(C.interrogerChiffres(mot, L, {}, o), null);
  const rf = C.interrogerChiffres(mot, L, {}, Object.assign({}, o, { force: true }));
  assert.ok(rf && rf.lignes.length && rf.elargi !== undefined);
  assert.equal(C.interrogerChiffres('recette pizza', L, {}, Object.assign({}, o, { force: true })), null);   // « je ne sais pas » reste possible
  assert.equal(C.interrogerChiffres('comment sauvegarder', L, {}, Object.assign({}, o, { force: true })), null);
});

test('RG-40 : budgets réels de référence (balances DGFiP) et balances d’essai couvrant tout le plan M57 — identiques au centime aux résultats attendus', () => {
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'reference', 'verifier.js'), path.join(__dirname, '..', 'src', 'coeur', 'coeur.js')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /CONFORME : \d+ vérifications, aucun écart/);
  assert.match(r.stdout, /Budgets de référence intacts : 6 fichiers, empreintes SHA-256 conformes/);
  assert.match(r.stdout, /Les 17 règles sont respectées/);
});

test('RG-40 : un budget de référence modifié (un centime) est refusé par son empreinte', () => {
  const os = require('os'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ref-'));
  fs.cpSync(path.join(__dirname, 'reference'), tmp, { recursive: true });
  const f = path.join(tmp, 'balances', 'commune_paimpont_2024.csv');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/;6419;0\.0;0\.0;0\.0;829\.0;/, ';6419;0.0;0.0;0.0;829.01;'));
  assert.notEqual(fs.readFileSync(f, 'utf8'), fs.readFileSync(path.join(__dirname, 'reference', 'balances', 'commune_paimpont_2024.csv'), 'utf8'));
  const r = require('child_process').spawnSync(process.execPath, [path.join(tmp, 'verifier.js'), path.join(__dirname, '..', 'src', 'coeur', 'coeur.js')], { encoding: 'utf8' });
  assert.equal(r.status, 1); assert.match(r.stdout, /Budgets de référence modifiés : balances\/commune_paimpont_2024\.csv/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('RG-40 : chapitres de la nomenclature officielle, des deux côtés ; exercice en date ; en-têtes en majuscules', () => {
  const H = ['exer', 'compte', 'lbudg', 'nomen', 'obnetdeb', 'obnetcre', 'oobdeb', 'oobcre'];
  const imp = (lignes, h = H) => C.importerBalance([h].concat(lignes), {});
  const une = (compte, deb, cre, ordreD = 0, ordreC = 0) => imp([['2024', compte, 'X', 'M57', deb, cre, ordreD, ordreC]]).lignes.map(l => [l.sens, l.pol, l.sec, Math.round(l.re * 100) / 100]);
  assert.deepEqual(une('6419', 0, 120), [['R', '013', 'fonctionnement', 120]]);               // remboursement sur rémunérations : recette 013
  assert.deepEqual(une('60611', 500, 20), [['D', '011', 'fonctionnement', 480]]);           // annulation de mandat : en moins sur la dépense
  assert.deepEqual(une('2135', 1000, 300), [['D', '21', 'investissement', 1000], ['R', '21', 'investissement', 300]]);  // crédit d'immobilisation : recette 21
  assert.deepEqual(une('1323', 50, 800), [['D', '13', 'investissement', 50], ['R', '13', 'investissement', 800]]);      // remboursement de subvention : dépense 13
  assert.deepEqual(une('4581', 900, 0), [['D', '4581', 'investissement', 900]]);              // opérations sous mandat : lues, en investissement
  assert.deepEqual(une('6817', 600, 0), [['D', '68', 'fonctionnement', 600]]);                // provision semi-budgétaire : réelle en M57
  assert.deepEqual(une('6811', 400, 0, 400, 0), []);                                          // amortissement : ordre seulement
  assert.deepEqual(une('6574', 300, 0, 0, 0)[0].slice(0, 2), ['D', '65']);
  assert.equal(C.CHAPITRES_M57['6586'], 'Frais de fonctionnement des groupes d’élus');
  assert.equal(C.CHAPITRES_M57['656'], undefined);                                            // ce chapitre n'existe pas en M57
  assert.equal(imp([['2024-01-01', '60611', 'X', 'M57', 10, 0, 0, 0]]).N, 2024);               // jeu « syndicats » : exer en date
  const maj = imp([['2024', '60611', 'X', 'M57', 10, 0, 0, 0]], H.map(h => h.toUpperCase()));   // export avec les libellés des colonnes
  assert.equal(maj.lignes.length, 1); assert.ok(C.estBalanceDGFiP(H.map(h => h.toUpperCase())));
  assert.equal(C.chapitreDuCompte('739211', 'D'), '014'); assert.equal(C.sectionDuCompte('204111'), 'investissement');
});

test('RG-40 : nomenclature lue et signalée — une balance hors M57 (M14…) avertit, une balance M57 ou M57A non', () => {
  const H = ['exer', 'compte', 'lbudg', 'nomen', 'obnetdeb', 'obnetcre', 'oobdeb', 'oobcre'];
  const b = nomen => C.importerBalance([H, ['2023', '60611', 'X', nomen, 10, 0, 0, 0]], {});
  for (const n of ['M57', 'M57A']) { const x = b(n); assert.equal(x.balance.nomenclature, n); assert.equal(x.balance.horsM57, false); assert.equal(x.avertissements, undefined); }
  for (const n of ['M14', 'M14A', 'M49']) { const x = b(n); assert.equal(x.balance.horsM57, true); assert.match(x.avertissements[0], new RegExp('Balance en ' + n + ' \\(exercice 2023\\).*approximation')); }
});

test('RG-42 : plan de comptes daté — muet pendant son exercice, avertit ensuite ; la constante suit le plan embarqué', () => {
  assert.equal(C.PLAN_M57_EXERCICE, 2027); assert.equal(C.avisPlan(2026), ''); assert.equal(C.avisPlan(2027), '');
  assert.match(C.avisPlan(2028), /celui de 2027.*version plus récente/);
  assert.match(fs.readFileSync(__dirname + '/../README.md', 'utf8'), new RegExp('Plan de comptes M57 ' + C.PLAN_M57_EXERCICE + ' intégré'));
});

const PLAN = require('../src/reglages/plan-m57.json');
test('RG-02ter : la colonne « Proposition » d’un tableur compte à toute date, même au printemps', () => {
  const T = require('../src/coeur/tableur.js'), csv = 'Compte;Libellé;BP 2027;Proposition 2028\n60612;Électricité;100;150\n6064;Fournitures;50;\n';
  for (const date of ['2027-02-15', '2027-11-30']) { const ex = T.importer(T.preparer([{ nom: '', lignes: C.lireCSV(csv) }], C, { fichier: 'b.csv' }), C, { plan: PLAN, fichier: 'b.csv', date }), { lignes } = C.construire(ex, C.reglagesGeneriques(ex, 'aucun', ''), null), l = lignes.find(x => x.ac === '60612');
    assert.equal(ex.dateArrete, date); assert.equal(C.saisieLigne(l, {}).ed, 15000, date); assert.equal(C.saisieLigne(lignes.find(x => x.ac === '6064'), {}).ed, null); }
});
