/* Le fleuve du budget : rien ne se perd, tout se voit, le dessin est à l'échelle. Règles RG-87 à RG-90. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), FL = require('../src/coeur/fleuve.js'), C = require('../src/coeur/coeur.js');
const G = ['FR', 'FD', 'IR', 'ID'], lire = l => l.m, l = (sec, pol, D, R, id) => ({ id: id || sec + pol, sec: sec === 'F' ? 'fonctionnement' : 'investissement', pol, polL: 'Chapitre ' + pol, m: { D, R } });
const hasard = g => () => { g = (g * 1103515245 + 12345) % 2147483648; return g / 2147483648; };

test('RG-87 : les courants additionnés redonnent les lignes, « Autres » compris', () => {
  const r = hasard(5);
  for (let k = 0; k < 400; k++) {
    const L = [], t = { FR: 0, FD: 0, IR: 0, ID: 0 }, n = 1 + Math.floor(r() * 40);
    for (let i = 0; i < n; i++) { const s = r() < .6 ? 'F' : 'I', S = r() < .5 ? 'D' : 'R', v = Math.round(Math.pow(r(), 4) * 1e9), c = String(10 + Math.floor(r() * 18)); L.push(l(s, c, S === 'D' ? v : 0, S === 'R' ? v : 0, 'x' + i)); t[s + S] += v; }
    const B = FL.calculer(L, lire); for (const g of G) { assert.equal(B['t' + g], t[g]); assert.equal(B[g].reduce((a, c) => a + c.v, 0), t[g]); assert.ok(B[g].length <= { FR: 6, FD: 6, IR: 4, ID: 5 }[g]); }
    assert.equal(B.epargne, t.FR - t.FD); assert.equal(B.solde, t.FR + t.IR - t.FD - t.ID);
    for (const W of [340, 390, 700, 960, 1300]) {
      const P = FL.tracer(B, { W }), txt = JSON.stringify(P); assert.ok(!/NaN|undefined|null,"y|Infinity/.test(txt)); assert.ok(P.H > 0 && P.H < 3000);
      for (const c of P.courants) { assert.ok(Math.abs(c.w - Math.max(1, c.v * P.u)) < 1e-6, 'RG-90 : largeur proportionnelle'); assert.ok(c.cote === 'g' ? c.x1 - c.x0 > 0 : c.x1 - c.x0 > 0, 'le courant a la place de tourner'); }
      const entre = P.courants.filter(c => c.cote === 'g'), y = entre.map(c => c.cy); assert.deepEqual(y, [...y].sort((a, b) => a - b));
    }
  }
});
test('RG-88 : le résultat reporté entre dans le fleuve, et l’exemple est équilibré', () => {
  const fs = require('fs'), txt = fs.readFileSync(__dirname + '/../demo/commune/budget_commune_inventee.csv', 'utf8').replace(/\{N([+-]\d)?\}/g, (m, k) => 2027 + (+k || 0)), rows = C.lireCSV(txt);
  const ex = C.importerTableau([{ nom: '', lignes: rows, entete: 0 }], C.proposerCorrespondance(rows[0]), { plan: {}, annee: 2027 }); assert.deepEqual(ex.reports, { FR: 32000, IR: 18000 });
  const c = v => Math.round((v || 0) * 100), B = FL.calculer(ex.lignes.map(x => ({ id: x.cle, sec: x.sec, pol: x.pol, polL: x.polL, x })), o => ({ D: o.x.sens === 'D' ? c(o.x.vo) : 0, R: o.x.sens === 'R' ? c(o.x.vo) : 0 }), { reports: { FR: 3200000, IR: 1800000 } });
  assert.equal(B.epargne, 8350000); assert.equal(B.solde, 0);
});
test('reports et virements écrits dans la colonne Compte, ou sans leurs zéros : jamais comptés comme des recettes', () => {
  const rows = C.lireCSV('Section;Sens;Chapitre;Compte;Libellé;BP 2027\nFonctionnement;Recette;;002;Excédent;32000\nFonctionnement;Recette;2;;Résultat reporté;1000\nInvestissement;Dépense;;001;Déficit;5000\nFonctionnement;Dépense;23;;Virement à la section d’investissement;900\nInvestissement;Recette;;21;Virement de la section de fonctionnement;900\nInvestissement;Dépense;23;;Travaux en cours;70\nFonctionnement;Recette;;74111;Dotation;100');
  const ex = C.importerTableau([{ nom: '', lignes: rows, entete: 0 }], C.proposerCorrespondance(rows[0]), { plan: {}, annee: 2027 });
  assert.deepEqual(ex.lignes.map(x => [x.pol, x.bp]), [['23', 70], ['74', 100]]); assert.deepEqual(ex.reports, { FR: 33000, ID: 5000 });
});
test('RG-89 : ce qui manque et ce qui reste sans emploi sont dessinés', () => {
  const noms = B => FL.tracer(B, { W: 900 }).courants.map(c => c.code);
  assert.ok(noms(FL.calculer([l('F', '012', 500, 0), l('F', '74', 0, 400)], lire)).includes('manque'));
  assert.ok(noms(FL.calculer([l('F', '012', 300, 0), l('F', '74', 0, 400), l('I', '21', 200, 0)], lire)).includes('manque'));
  assert.ok(noms(FL.calculer([l('F', '012', 300, 0), l('F', '74', 0, 400), l('I', '21', 40, 0)], lire)).includes('reste'));
  assert.ok(!noms(FL.calculer([l('F', '012', 300, 0), l('F', '74', 0, 400), l('I', '21', 100, 0)], lire)).some(x => x === 'manque' || x === 'reste'));
});
test('montant négatif : il change de rive, le solde ne bouge pas', () => {
  const B = FL.calculer([l('F', '012', 300, 0), l('F', '011', -50, 0), l('F', '74', 0, 400)], lire); assert.equal(B.epargne, 150); assert.equal(B.tFR, 450);
});
test('« Et si » : la variation porte sur un courant et se lit sur ce qui reste', () => {
  const L = [l('F', '012', 30000, 0), l('F', '74', 0, 40000)], B = FL.calculer(L, lire, { ajust: { 'FD|012': 10 } }); assert.equal(B.epargne, 7000); assert.equal(FL.calculer(L, lire).epargne, 10000);
});
test('budget vide ou sans recettes : pas d’erreur', () => {
  for (const L of [[], [l('F', '012', 100, 0)], [l('I', '21', 100, 0)], [l('F', '74', 0, 5)]]) for (const W of [360, 1000]) assert.ok(FL.tracer(FL.calculer(L, lire), { W }).H > 0);
});
test('libellé : deux lignes au plus, aucun mot coupé', () => { assert.deepEqual(FL.couper('Subventions et contributions', 16), ['Subventions et', 'contributions']); assert.equal(FL.couper('un deux trois quatre cinq six', 6).length, 2); });
