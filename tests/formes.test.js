/* RG-99 à RG-102 — Les présentations rencontrées dans 444 budgets publiés en données ouvertes, refaites avec un budget inventé. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const C = require('../src/coeur/coeur.js'), T = require('../src/coeur/tableur.js'), plan = require('../src/reglages/plan-m57.json');
const D = path.join(__dirname, 'donnees', 'formes'), A = JSON.parse(fs.readFileSync(path.join(D, 'attendus.json'), 'utf8')), buf = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const lire = async f => T.lireClasseur(buf(fs.readFileSync(path.join(D, f))), f, C), REEL = { DF: 168000, RF: 190000, DI: 94000, RI: 58000 };
for (const [f, a] of Object.entries(A)) test('RG-99 à RG-101 : ' + a.desc + ' (' + f + ')', async () => {
  if (a.erreur) { await assert.rejects(lire(f), new RegExp(a.erreur)); return; }
  const P = T.preparer(await lire(f), C, { fichier: f }), ex = T.importer(P, C, { plan, fichier: f }), choix = T.choixDe(P);
  for (const k in a.sommes) assert.ok(Math.abs(ex.sommes[k] - a.sommes[k]) <= .05, k + ' : ' + ex.sommes[k] + ' au lieu de ' + a.sommes[k]);
  const k = a.sommes.DF / 210000; for (const q in REEL) { const s = ex.lignes.filter(l => l.sens === q[0] && l.sec[0].toUpperCase() === q[1]).reduce((t, l) => t + l[a.mesure], 0); assert.ok(Math.abs(s - REEL[q] * k) <= .05, 'opérations réelles ' + q + ' : ' + s + ' au lieu de ' + REEL[q] * k); }
  if (a.mesure === 'vo') assert.ok(ex.equilibre, 'le budget voté est en équilibre'); assert.deepEqual(ex.avertissements, []);
  if (a.annee) assert.equal(ex.N, a.annee); if (a.nom) assert.equal(T.nommer(P), a.nom);
  if (a.choix) assert.deepEqual(Object.fromEntries((choix || []).map(x => [x.id, x.options.length])), a.choix); else assert.equal(choix, null);
  if (a.dm) for (const s in a.dm) assert.ok(Math.abs(ex.lignes.filter(l => l.sens === s).reduce((t, l) => t + l.vo - l.bp, 0) - a.dm[s]) < .05, 'décision modificative');
});
test('RG-99 : changer de budget ou d’année relit le fichier', async () => {
  const P = T.preparer(await lire('04-annees-et-budgets.csv'), C, {}); T.choisir(P, 'budget', 'Valmorin-sur-Ourse budget annexe eau'); T.choisir(P, 'an', '2025');
  const ex = T.importer(P, C, { plan }); assert.equal(ex.N, 2025); assert.deepEqual(ex.sommes, { DF: 21000, DI: 10000, RF: 21000, RI: 10000 });
});
test('RG-102 : ce qui ne tient pas debout est dit', () => {
  const H = ['Exercice', 'Budget', 'Sens', 'Section', 'Chapitre', 'Compte', 'Libellé', 'Montant voté'], L = JSON.parse(fs.readFileSync(path.join(D, 'attendus.json'))) && [['D', 'F', '023', '023', 'Virement', 500], ['R', 'I', '021', '021', 'Virement', 500], ['D', 'F', '011', '60612', 'Énergie', 700], ['R', 'F', '73', '73111', 'Impôts', 1200], ['D', 'I', '21', '2188', 'Matériel', 500]];
  const lire2 = (X, nom) => T.importer(T.preparer([{ nom: '', lignes: [H].concat(X.map(l => [2026, '', ...l])) }], C, { fichier: nom || 'x.csv' }), C, { plan, fichier: nom || 'x.csv' });
  assert.ok(lire2(L).equilibre); assert.deepEqual(lire2(L).avertissements, []);
  assert.match(lire2(L.slice(0, 4)).avertissements.join(), /ne s’équilibre pas/); assert.match(lire2(L.concat(L)).avertissements.join(), /virement entre les sections .* 2 fois/);
  assert.match(lire2(Array.from({ length: 12 }, (x, i) => ['D', 'F', '011', '6061' + (i % 9), 'Achat ' + i, 10])).avertissements.join(), /Aucune recette/); assert.match(lire2(L, 'budget_2024.csv').avertissements.join(), /dit 2024, son contenu dit 2026/);
});
test('RG-81 : le codage du DOS est reconnu', () => { assert.equal(T.decoder(new Uint8Array([68, 0x82, 112, 101, 110, 115, 101, 32, 103, 0x82, 110, 0x82, 114, 97, 108, 101])), 'Dépense générale'); });
