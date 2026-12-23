/* RG-81 à RG-86 — import de tableurs. Fichiers et montants inventés. Lancer : node --test tests/tableur.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const C = require('../src/coeur/coeur.js'), T = require('../src/coeur/tableur.js'), plan = require('../src/reglages/plan-m57.json'), { essayer } = require('./tableurs_au_hasard.js');
const D = path.join(__dirname, 'donnees', 'tableurs'), A = JSON.parse(fs.readFileSync(path.join(D, 'attendus.json'), 'utf8')), buf = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const lire = async f => T.lireClasseur(buf(fs.readFileSync(path.join(D, f))), f, C);
for (const [f, a] of Object.entries(A)) test('RG-81 à RG-85 : ' + a.desc + ' (' + f + ')', async () => {
  if (a.att.erreur) { await assert.rejects(lire(f), new RegExp(a.att.erreur)); return; }
  const P = T.preparer(await lire(f), C); if (/sans-titres/.test(f)) { assert.throws(() => T.importer(P, C, { plan, fichier: f }), /colonne de montant/); assert.equal(P.find(x => x.prendre).blocs[0].map.compte, 3, 'le compte est tout de même proposé'); return; }
  const ex = T.importer(P, C, { plan, fichier: f }), s = (x, k) => Math.round(ex.lignes.filter(l => l.sens === x).reduce((t, l) => t + l[k], 0) * 100) / 100;
  const o = { Dvo: s('D', 'vo'), Rvo: s('R', 'vo'), Dre: s('D', 're'), Rre: s('R', 're'), n: ex.lignes.length, annee: ex.N, Den: Math.round(ex.lignes.filter(l => l.sens === 'D').reduce((t, l) => t + Math.max(l.en, l.re), 0) * 100) / 100 };
  if (/total-faux/.test(f)) { assert.match(ex.avertissements.join(), /total du fichier n’est pas retrouvé/); return; }
  for (const k in a.att) assert.ok(Math.abs(o[k] - a.att[k]) <= .05, k + ' : ' + o[k] + ' au lieu de ' + a.att[k]);
});
test('RG-82 : montants tels qu’on les écrit', () => {
  const fr = [['12 000,00 €', 12000], ['12.000,50', 12000.5], ['1.234', 1234], ['1,5', 1.5], ['(500)', -500], ['500-', -500], ['−12,3', -12.3], ['- €', 0], ['-', 0], ['12 k€', 12000], ['1,2 M€', 1200000], ['3\u202f500', 3500], ['', null], [0, 0], [12.5, 12.5], ['1e3', 1000], ['1.234.567', 1234567]];
  for (const [t, v] of fr) assert.equal(T.montant(t, 'fr'), v, String(t)); for (const t of ['n.c.', '#REF!', 'voir DM', '12/03/2026', '12 rue', T.ILLISIBLE]) assert.ok(Number.isNaN(T.montant(t, 'fr')), t);
  assert.equal(T.montant('1,234', 'en'), 1234); assert.equal(T.montant('1,234.56', 'en'), 1234.56); assert.equal(T.montant('1.234', 'en'), 1.234); assert.equal(T.styleNombres(['1,234.50', '12.75']), 'en'); assert.equal(T.styleNombres(['1.234,50', '12,75']), 'fr');
});
test('RG-83 : l’exercice se lit dans les titres, au-dessus, puis dans le nom', () => {
  const y = (h, d) => T.correspondance(h, C, null, d).$annee; assert.equal(y(['Compte', 'CA 2025', 'BP 2026', 'BP 2027']), 2026); assert.equal(y(['Compte', 'CA 2024', 'Budget', 'Réalisé'], 2026), 2026); assert.equal(y(['Compte', 'BP 2026', 'Réalisé 2026', 'Proposition 2027']), 2026);
  const m = T.correspondance(['Compte', 'CA 2025', 'BP 2026', 'BP 2027'], C); assert.equal(m.r1, 1); assert.equal(m.bp, 2); assert.equal(m.pr, 3);
});
test('RG-85 : une ligne voisine d’un sous-total n’est jamais prise pour lui', () => {
  const x = L => T.importer(T.preparer([{ nom: 'B', lignes: [['Compte', 'Libellé', 'Voté 2026', 'Réalisé 2026']].concat(L) }], C), C, { plan, fichier: 'x' }).lignes.reduce((s, l) => s + l.vo, 0);
  assert.equal(x([['6061', 'Fournitures', 100, 10], ['60612', 'Énergie', 40, 4], ['6156', 'Maintenance', 10, 1]]), 150, 'le compte court garde un montant propre');
  assert.equal(x([['6061', 'Fournitures', 40, 4], ['60612', 'Énergie', 40, 4], ['6156', 'Maintenance', 10, 1]]), 50, 'le compte court répète son détail');
});
test('RG-86 : 3 000 tableurs tirés au hasard, aucun total faux sans alerte', async () => { const { S, rates } = await essayer(3000, 2027, false); assert.equal(S.faux, 0, rates.join('\n')); assert.equal(S.refus, 0, rates.join('\n')); assert.ok(S.ok >= 2970, JSON.stringify(S)); });
test('RG-81 : un fichier abîmé est refusé proprement, sans blocage', async () => {
  let g = 1; const h = () => (g = g * 16807 % 2147483647) / 2147483647;
  for (const f of ['A-03-xls.xls', 'A-01-simple.xlsx', 'A-04-ods.ods', 'B-25-xls-long.xls', 'A-10-xml2003.xls']) for (let k = 0; k < 60; k++) {
    const b = Buffer.from(fs.readFileSync(path.join(D, f))); for (let q = 0; q < 1 + k % 12; q++) b[Math.floor(h() * b.length)] = Math.floor(h() * 256); const c = k % 5 ? b : b.subarray(0, Math.floor(h() * b.length)), t = Date.now();
    try { T.importer(T.preparer(await T.lireClasseur(buf(c), f, C), C), C, { plan, fichier: f }); } catch (e) { assert.ok(e instanceof Error); }
    assert.ok(Date.now() - t < 4000, f + ' : ' + (Date.now() - t) + ' ms');
  }
});
test('RG-85 : une colonne d’ajustements dont tous les montants sont égaux reste une colonne de montants', () => {
  const T = require('../src/coeur/tableur.js'), C = require('../src/coeur/coeur.js'), L = [['BP', 'Imputation', 'Mandats émis', 'Virements et DM']].concat(['60611', '60612', '6064', '615221', '6156', '6161', '6232', '6262', '6288'].map((c, i) => [1000 + i, c + ' - Dépense ' + i, 10.5 * i, 500]));
  const ex = T.importer(T.preparer([{ nom: 'Dépenses de fonctionnement', lignes: L }], C), C, { plan: {}, fichier: 'x' }); assert.equal(ex.lignes.reduce((a, l) => a + l.vo, 0), 9036 + 9 * 500);
});
