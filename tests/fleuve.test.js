/* Le fleuve du budget : rien ne se perd, tout se voit, le dessin est à l'échelle. Règles RG-87 à RG-90 et RG-140. */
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
      const P = FL.tracer(B, { W }), txt = JSON.stringify(P); assert.ok(!/NaN|undefined|Infinity/.test(txt)); assert.ok(P.H > 0 && P.H < 4000, 'hauteur ' + P.H);
      for (const c of P.courants) { assert.ok(Math.abs(c.w - Math.max(1, c.v * P.u)) < 1e-6, 'RG-90 : largeur proportionnelle'); assert.ok(c.x1 - c.x0 > 0, 'le courant a la place de tourner ' + [W, c.k, c.x0, c.x1]); }
      const entre = P.courants.filter(c => c.cote === 'g'), y = entre.map(c => c.cy); assert.deepEqual(y, [...y].sort((a, b) => a - b));
    }
  }
});
test('RG-88 et RG-140 : le résultat reporté n’est pas une recette, et l’exemple est équilibré', () => {
  const fs = require('fs'), txt = fs.readFileSync(__dirname + '/../demo/commune/budget_commune_inventee.csv', 'utf8').replace(/\{N([+-]\d)?\}/g, (m, k) => 2027 + (+k || 0)), rows = C.lireCSV(txt);
  const ex = C.importerTableau([{ nom: '', lignes: rows, entete: 0 }], C.proposerCorrespondance(rows[0]), { plan: {}, annee: 2027 }); assert.deepEqual(ex.reports, { FR: 32000, IR: 18000 });
  const c = v => Math.round((v || 0) * 100), B = FL.calculer(ex.lignes.map(x => ({ id: x.cle, sec: x.sec, pol: x.pol, polL: x.polL, x })), o => ({ D: o.x.sens === 'D' ? c(o.x.vo) : 0, R: o.x.sens === 'R' ? c(o.x.vo) : 0 }), { reports: { FR: 3200000, IR: 1800000 } });
  assert.equal(B.epargne, 5150000); assert.equal(B.solde, -5000000, 'variation du fonds de roulement'); assert.equal(B.reserves, 5000000); assert.equal(B.manque, 0); assert.equal(B.sansEmploi, 0);
  const c2 = FL.tracer(B, { W: 900 }).courants; assert.equal(c2.filter(x => x.code === 'reserve').reduce((a, x) => a + x.v, 0), 5000000); assert.ok(!c2.some(x => x.code === 'manque' || x.code === 'reste'));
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
test('RG-140 : les réserves (1068, 001, 002) sont un stock, le solde est la variation du fonds de roulement', () => {
  const x = (sec, pol, cpt, D, R) => Object.assign(l(sec, pol, D, R, cpt), { cpt }), codes = (B, k) => FL.tracer(B, { W: 900 }).courants.filter(c => c.code === k).reduce((a, c) => a + c.v, 0);
  const L = [x('F', '012', '64111', 300, 0), x('F', '74', '74111', 0, 400), x('I', '10', '10222', 0, 20), x('I', '10', '1068', 0, 80), x('I', '21', '2188', 230, 0)];
  let B = FL.calculer(L, lire, { reports: { IR: 30 } }); assert.equal(B.tIR, 20, 'le 1068 n’est pas une recette'); assert.equal(B.solde, -110); assert.equal(B.reserves, 110); assert.equal(B.manque, 0); assert.equal(codes(B, 'reserve'), 110); assert.equal(codes(B, 'manque'), 0); assert.ok(!B.IR.some(c => /réserve/i.test(c.nom)));
  B = FL.calculer(L, lire); assert.equal(B.manque, 30); assert.equal(codes(B, 'reserve'), 80); assert.equal(codes(B, 'manque'), 30);
  B = FL.calculer(L, lire, { clos: true }); assert.equal(B.solde, -110); assert.equal(codes(B, 'reserve'), 110, 'des comptes ne manquent pas'); assert.equal(codes(B, 'manque'), 0);
  B = FL.calculer([x('F', '012', '64111', 300, 0), x('F', '74', '74111', 0, 400), x('I', '21', '2188', 60, 0)], lire, { reports: { ID: 25 } }); assert.equal(B.solde, 40); assert.equal(codes(B, 'deficit'), 25); assert.equal(codes(B, 'reste'), 15); assert.equal(B.sansEmploi, 15);
  B = FL.calculer([x('F', '012', '64111', 420, 0), x('F', '74', '74111', 0, 400), x('I', '21', '2188', 10, 0)], lire, { reports: { FR: 25 } }); assert.equal(codes(B, 'reserve'), 25); assert.equal(codes(B, 'manque'), 5); assert.equal(B.manque, 5);
  assert.equal(FL.calculer([x('I', '10', '10', 0, 50)], lire).flou, 50, 'chapitre 10 sans détail : signalé');
});
test('RG-140, au hasard : rien ne se perd entre l’année, les réserves et ce qui manque', () => {
  const r = hasard(11), S = (P, k) => P.courants.filter(c => c.code === k).reduce((a, c) => a + c.v, 0);
  for (let k = 0; k < 400; k++) {
    const L = []; for (let i = 0; i < 12; i++) { const s = r() < .6 ? 'F' : 'I', d = r() < .5, v = Math.round(r() * 1e7), c = s === 'I' && !d && r() < .3 ? '1068' : s + i; L.push(Object.assign(l(s, c === '1068' ? '10' : String(11 + i), d ? v : 0, d ? 0 : v, 'y' + i), { cpt: c })); }
    const rep = {}; for (const g of G) if (r() < .4) rep[g] = Math.round(r() * 5e6);
    const B = FL.calculer(L, lire, { reports: rep }), P = FL.tracer(B, { W: 900 }); assert.equal(S(P, 'manque') > 0 && S(P, 'reste') > 0 && B.epargne >= 0, false);
    assert.equal(B.tFR + B.tIR + S(P, 'reserve') + S(P, 'manque'), B.tFD + B.tID + S(P, 'deficit') + S(P, 'reste')); assert.ok(S(P, 'reserve') <= Math.max(0, B.reserves));
    const C = FL.calculer(L, lire, { clos: true }), Q = FL.tracer(C, { W: 900 }); assert.equal(S(Q, 'manque'), 0); assert.equal(S(Q, 'reserve') - S(Q, 'reste'), -C.solde);
  }
});
test('RG-140, vrais comptes du Loiret : le solde, hors provisions, est la variation du fonds de roulement publiée', async () => {
  const fs = require('fs'), path = require('path'), O = require('../src/coeur/officiel.js'), plan = require('../src/reglages/plan-m57.json'), w = {};
  new Function('window', fs.readFileSync(path.join(__dirname, '..', 'donnees', '45.js'), 'utf8'))(w);   // nosec : fichier du dépôt
  const P = await O.ouvrirPaquet(w.CB_PAQUETS['45']); let n = 0, juste = 0, avant = 0;
  for (const c of P.c) {
    const o = O.deplier(P, c[0]), f = o.agregats && o.agregats['Fonds de roulement']; if (!f || f[2025] == null || f[2024] == null || !/^M57/.test(o.nomen || '')) continue;
    const ex = O.enExtraction(o, C, plan); if (ex.N !== 2025) continue; const reg = C.reglagesGeneriques(ex, 'chapitre', ex.collectivite), L = C.construire(ex, C.migrerReglages(reg, reg)).lignes;
    const B = FL.calculer(L, x => ({ D: x.m.D.re, R: x.m.R.re }), { clos: true }), publie = f[2025] - f[2024], pres = v => Math.abs(v / 100 - publie) <= Math.max(5, B.tFR / 1e5);
    const r1068 = L.reduce((a, x) => a + (/^1068/.test(String(x.nat || x.cpt || '')) ? (x.m.R.re || 0) - (x.m.D.re || 0) : 0), 0);
    n++; if (pres(B.solde - B.provisions)) juste++; if (pres(B.solde - B.provisions + r1068)) avant++;
  }
  assert.ok(n > 400, n + ' collectivités'); assert.ok(juste / n > .9, juste + ' sur ' + n); assert.ok(avant / n < .5, 'avec les réserves en recettes, le solde ne veut plus rien dire : ' + avant);
});
