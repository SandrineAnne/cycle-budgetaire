/* Les dossiers du conseil : affectation du résultat, documents complets, aucun chiffre perdu. Règles RG-93 à RG-98. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), C = require('../src/coeur/coeur.js'), K = require('../src/coeur/clair.js');
const e = v => Math.round(v * 100);
test('RG-97 : le résultat couvre d’abord le besoin d’investissement (R1612-53)', () => {
  assert.deepEqual(C.affecterResultat({ resF: e(60000), repF: e(32000), soldeI: e(-38000), rarD: e(20000), rarR: e(5000) }), { cumul: e(92000), besoin: e(53000), r1068: e(53000), r002: e(39000), manque: 0 });
  assert.deepEqual(C.affecterResultat({ resF: e(10000), soldeI: e(-38000) }), { cumul: e(10000), besoin: e(38000), r1068: e(10000), r002: 0, manque: e(28000) });
  assert.deepEqual(C.affecterResultat({ resF: e(10000), soldeI: e(5000), rarD: e(2000) }), { cumul: e(10000), besoin: 0, r1068: 0, r002: e(10000), manque: 0 });
  assert.equal(C.affecterResultat({ resF: e(-10000), repF: e(4000), soldeI: 0 }).cumul, e(-6000)); assert.equal(C.affecterResultat({ resF: e(-10000) }).r1068, 0);
});
const demo = () => { const rows = C.lireCSV(fs.readFileSync(__dirname + '/../demo/commune/budget_commune_inventee.csv', 'utf8').replace(/\{N([+-]\d)?\}/g, (m, k) => 2027 + (+k || 0))), ex = C.importerTableau([{ nom: '', lignes: rows, entete: 0 }], C.proposerCorrespondance(rows[0]), { plan: {}, annee: 2027, date: '2027-11-30', nom: 'Valmorin' }); const reg = C.reglagesGeneriques(ex, 'aucun', 'Valmorin'); return { ex, L: C.construire(ex, C.migrerReglages(reg, reg)).lignes }; };
const TOUS = ['rapbp', 'presentation', 'rob', 'dob', 'bp', 'taux', 'virements', 'rapdm', 'dm', 'quart', 'rapcfu', 'cfu', 'affectation', 'rar'];
test('RG-93 à RG-97 : chaque document s’écrit, pour chaque type de collectivité, avec ou sans résultats', () => {
  const { ex, L } = demo(); assert.ok(L && L.length > 30);
  for (const type of ['commune', 'cc', 'ca', 'syndicat']) for (const resultats of [null, { resF: e(61250.4), repF: e(32000), soldeI: e(-38000), rarD: e(87100), rarR: 0 }, { resF: e(-9000), repF: 0, soldeI: 0, rarD: 0, rarR: 0 }]) for (const modif of ['dm', 'bs']) for (const [id, saisie] of [['rien', {}], ['ajustement', { [L[0].id]: { dmd: 1200, dmn: 'Fuite & <réparation>' } }]]) {
    const D = C.donneesDocsCollectivite(L, saisie, ex), z = Buffer.from(C.ecrireDocsCollectivite(D, { type, nom: 'Valmorin & Cie', docs: TOUS, modif, resultats, quart: K.avantVote(L, {}), rar: K.restesARealiser(L), officiel: { serie: [{ an: 2025, rf: 5e5, df: 4e5, eb: 1e5, eq: 9e4, de: 3e5 }], taux: { TFPB: [2212121, 39.75, 1] }, anTaux: 2025 } })), t = z.toString('utf8'), x = t.slice(t.indexOf('<w:document'), t.indexOf('</w:document>'));
    assert.ok(!/undefined|NaN|\[object/.test(x), type + ' ' + id); assert.ok(!/ & | <r/.test(x), 'texte échappé'); const txt = x.replace(/<[^>]+>/g, '');
    for (const m of ['Taux des impôts directs locaux', 'Mouvements de crédits entre chapitres', 'Affectation du résultat 2027', 'Compte financier unique 2027', 'Budget primitif 2028']) assert.ok(txt.includes(m), m);
    assert.equal((x.match(/<w:tbl>/g) || []).length, (x.match(/<\/w:tbl>/g) || []).length); assert.equal((x.match(/<w:p>/g) || []).length, (x.match(/<\/w:p>/g) || []).length);
  }
});
test('un compte qui sert en dépense et en recette garde ses deux libellés', () => {
  const { L } = demo(), l = L.find(x => x.nlR); assert.ok(l); assert.match(K.nom(l, 'R'), /Emprunt pour le toit/); assert.match(K.nom(l), /Remboursement du capital/);
});
test('fichier sans colonne « Engagé » : le disponible tient compte de ce qui est payé', () => {
  const rows = C.lireCSV('Compte;Libellé;BP 2027;Réalisé 2027\n60612;Électricité;12000;13500\n6064;Fournitures;500;100'), ex = C.importerTableau([{ nom: '', lignes: rows, entete: 0 }], C.proposerCorrespondance(rows[0]), { plan: {}, annee: 2027 }), reg = C.reglagesGeneriques(ex, 'aucun', 'x'), L = C.construire(ex, C.migrerReglages(reg, reg)).lignes;
  assert.equal(C.disponible(L.find(l => l.ac === '60612').m.D), -150000); assert.equal(C.disponible(C.agreger(L, {}).D), -110000);
});
test('RG-107 : une délibération s’écrit au centime, un rapport s’arrondit à l’euro', async () => {
  const { ex, L } = demo(), id = L.find(l => l.ac === '60612').id, D = C.donneesDocsCollectivite(L, { [id]: { dmd: 1234.56 } }, ex), R = { resF: e(75000.5), repF: e(12000), soldeI: e(-60000.25), rarD: e(20000), rarR: e(5000) };
  const lire = async docs => { const u = C.ecrireDocsCollectivite(D, { type: 'commune', docs, resultats: R, modif: 'dm', numDM: 1 }); const z = await C.lireZip(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); return (await z.lire('word/document.xml')).replace(/<[^>]+>/g, '').replace(/[\u00a0\u202f]/g, ' '); };
  const a = await lire(['affectation']); for (const m of ['87 000,50 €', '75 000,25 €', '12 000,25 €', '-60 000,25 €']) assert.ok(a.includes(m), m + ' dans l’affectation');
  assert.ok((await lire(['cfu'])).includes('75 000,50 €')); assert.ok((await lire(['dm'])).includes('1 234,56 €')); const r = await lire(['rapdm']); assert.ok(!/1 234,56/.test(r) && /1 235 €/.test(r));
});
