/* RG-108 à RG-116, RG-130 — « Jusqu'en 2029 ». Comptes officiels publics ; budget d'essai inventé.
   Lancer : node --test tests/horizon.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const H = require('../src/coeur/horizon.js'), O = require('../src/coeur/officiel.js'), J = require('../src/reglages/conjoncture.json'), R = path.join(__dirname, '..');
const paquet = dep => { const w = {}; new Function('window', fs.readFileSync(path.join(R, 'donnees', dep + '.js'), 'utf8'))(w); return O.ouvrirPaquet(w.CB_PAQUETS[dep]); };   // nosec : fichier du dépôt
const pres = (a, b, m) => assert.ok(Math.abs(a - b) < .01, (m || '') + ' : ' + a + ' ≠ ' + b), der = P => P.annees[P.annees.length - 1];
const LG = (sens, chap, compte, m, sec) => ({ sens, sec: sec || 'fonctionnement', chap, compte, m });
const base = o => Object.assign({ an: 2026, postes: H.baseDe([LG('R', '731', '73111', 1000000), LG('R', '74', '74111', 200000), LG('R', '70', '70632', 100000), LG('D', '012', '64111', 200000), LG('D', '012', '6450', 200000), LG('D', '011', '60612', 300000), LG('D', '65', '65748', 100000), LG('D', '66', '66111', 20000)]).postes, traitement: 200000, groupe: 'c10000', serie: null, dette: 1000000, detteAvant: 1000000, remb: 50000, interets: 20000, reserve: 300000, dgf2026: null }, o);

test('RG-108 : chaque compte de fonctionnement tombe dans le bon poste', () => {
  const vu = [['D', '012', '64111', 'personnel'], ['D', '012', '6336', 'personnel'], ['D', '011', '6218', 'personnel'], ['D', '011', '60612', 'achats'], ['D', '011', '63512', 'achats'], ['D', '65', '6553', 'contributions'], ['D', '66', '66111', 'interets'], ['D', '014', '739211', 'reverse'], ['D', '67', '673', 'autresD'], ['R', '013', '6419', 'personnel'], ['R', '731', '73111', 'impots'], ['R', '731', '73133', 'impots'], ['R', '731', '73123', 'dmto'], ['R', '73', '73223', 'dmto'], ['R', '73', '73211', 'fiscrev'], ['R', '73', '732221', 'fiscrev'], ['R', '73', '7351', 'tva'], ['R', '731', '73141', 'taxes'], ['R', '74', '741121', 'dgf'], ['R', '74', '74833', 'aides'], ['R', '74', '74718', 'aides'], ['R', '74', '747888', 'partic'], ['R', '70', '7067', 'ventes'], ['R', '75', '752', 'loyers'], ['R', '77', '773', 'autresR'], ['R', '77', '775', null], ['D', '68', '6817', null], ['R', '78', '7817', null]];
  for (const [s, c, a, p] of vu) assert.equal(H.poste(s, c, a), p, s + ' ' + a);
  const plan = require('../src/reglages/plan-m57.json'); for (const c of Object.keys(plan)) if (/^[67]/.test(c)) for (const s of ['D', 'R']) { const p = H.poste(s, '', c); assert.ok(p === null || H.POSTES[p], c); }
});
test('RG-109 : les totaux sont ceux de l’Observatoire, à l’euro, pour toutes les collectivités du Loiret', async () => {
  const P = await paquet('45'); let n = 0, exact = 0;
  for (const c of P.c) { const o = O.deplier(P, c[0]), B = H.baseOfficielle(o); if (!B) continue; n++;
    pres(H.total(B.postes, 'R'), o.agregats['Recettes de fonctionnement'][2025], o.nom); pres(H.total(B.postes, 'D'), o.agregats['Dépenses de fonctionnement'][2025], o.nom);
    const b = H.baseDe(o.lignes.map(l => ({ sens: l.sens, sec: l.sec, chap: l.chap, compte: l.compte, m: l.re }))); if (Math.abs(H.total(b.postes, 'R') - o.agregats['Recettes de fonctionnement'][2025]) <= Math.max(20, .001 * o.agregats['Recettes de fonctionnement'][2025])) exact++; }
  assert.ok(n > 400, String(n)); assert.ok(exact / n > .98, 'recalcul depuis les balances : ' + exact + ' sur ' + n);
});
test('RG-110 : les groupes de collectivités comparables', () => {
  assert.deepEqual([[ 'C', 199], ['C', 200], ['C', 1999], ['C', 2000], ['C', 3500], ['C', 50000], ['G', 10], ['S', 0]].map(x => H.groupe(...x)), ['c200', 'c500', 'c2000', 'c3500', 'c10000', 'cplus', 'epci', 'synd']);
  for (const [g] of H.GROUPES) { assert.ok(J.mesures.ecarts[g], g); assert.equal(J.mesures.marges[g].length, 4); assert.ok(H.nomGroupe(g)); }
});
test('RG-111 : les taux suivent la règle écrite', () => {
  assert.equal(H.bases(J, 'prevu', 2026), .8); assert.equal(H.bases(J, 'prevu', 2027), 3.1); assert.equal(H.bases(J, 'prevu', 2028), 2.5); assert.equal(H.bases(J, 'prevu', 2029), 2); assert.equal(H.bases(J, 'choc', 2027), 3.1, 'la hausse de 2027 est déjà fixée'); assert.equal(H.bases(J, 'choc', 2028), 4.6);
  assert.equal(H.tva(J, 'prevu', 2028), .5); assert.equal(H.tva(J, 'choc', 2028), 0, 'jamais de baisse'); assert.equal(H.dmto(J, 'prevu', 2027), -5.5, 'prévision de l’État révisée le 17 décembre 2026'); assert.equal(H.dmto(J, 'choc', 2027), -5.5, 'jamais mieux que le scénario central');
  const e = J.mesures.ecarts.c10000; pres(H.tauxPoste(J, 'prevu', 'achats', 2027, 'c10000', 0), 2.9 + e.achats); pres(H.tauxPoste(J, 'prevu', 'personnel', 2028, 'c10000', .4), e.personnel + 1.2); pres(H.tauxPoste(J, 'prevu', 'personnel', 2029, 'c10000', .4), e.personnel, 'plus de hausse CNRACL en 2029'); assert.equal(H.tauxPoste(J, 'prevu', 'fiscrev', 2028, 'c10000', 0), 0);
});
test('RG-111 : les hypothèses sont complètes et datées', () => {
  for (const s of Object.values(J.scenarios)) for (let a = 2026; a <= J.jusquen; a++) { assert.equal(typeof s.prix[a], 'number'); assert.equal(typeof s.croissance[a], 'number'); }
  for (let a = 2026; a <= J.jusquen; a++) for (const k of ['oat', 'cnracl', 'point', 'fctvaReste']) assert.equal(typeof J.connu[k][a], 'number', k + a);
  assert.match(J.lu, /^\d{4}-\d\d-\d\d$/); assert.ok(J.sources.length >= 6); for (const s of J.sources) assert.ok(s.titre && s.dit && (s.url === '' || /^https:/.test(s.url)));
});
test('RG-113 : une année calculée à la main', () => {
  const B = base(), P = H.projeter(B, {}, J), a = P.annees[1], e = J.mesures.ecarts.c10000, part = 200000 / 400000;
  const rf = 1000000 * 1.031 + 200000 * (1 + e.dgf / 100) + 100000 * (1 + (2.9 + e.ventes) / 100), df = 400000 * (1 + (e.personnel + part * 3) / 100) + 300000 * (1 + (2.9 + e.achats) / 100) + 100000 * (1 + (2.9 + e.contributions) / 100) + 1000000 * .02;
  assert.equal(a.an, 2027); pres(a.rf, rf, 'recettes'); pres(a.df, df, 'dépenses'); pres(a.eb, rf - df); pres(a.remb, 50000); pres(a.dette, 950000); pres(a.reserve, 300000 + rf - df - 50000);
});
test('RG-113 : un projet — la réserve d’abord, l’emprunt ensuite, la TVA l’année d’après, les intérêts et le capital ensuite', () => {
  const B = base(), sans = H.projeter(B, {}, J), P = H.projeter(B, { projets: [{ an: 2027, cout: 1200000, aides: 300000, fctva: 10, fonct: 5000 }] }, J), [, a, b, c] = P.annees, [, x, y, z] = sans.annees;
  const besoin = 1200000 + 50000 - 300000 - x.eb, libre = Math.max(0, 300000 - 3 / 12 * x.df); pres(a.pris, libre); pres(a.emprunt, besoin - libre); pres(a.reserve, 300000 - libre); pres(a.dette, 950000 + a.emprunt);
  pres(b.aides, 120000, 'TVA'); pres(b.remb, 50000 + a.emprunt / 20); pres(b.df - y.df, 5000 + a.emprunt * (J.connu.oat[2027] + J.choix.margeBanque) / 100); pres(y.eb - b.eb, b.df - y.df); assert.ok(c.dette < b.dette); assert.ok(z.eb > c.eb);
  const E = H.projeter(Object.assign(base(), { groupe: 'epci' }), { projets: [{ an: 2027, cout: 100000, fctva: 10 }] }, J); pres(E.annees[2].aides, 10000, 'intercommunalité : TVA l’année suivante depuis la loi de finances 2026');
  const F = H.projeter(base(), { projets: [{ an: 2027, cout: 100000, fctva: 0, emprunt: 100000 }] }, J); pres(F.annees[1].emprunt, 100000, 'emprunt décidé');
});
test('RG-113 : à chaque année, ce qui entre égale ce qui sort (toutes les collectivités du Loiret, trois scénarios)', async () => {
  const P = await paquet('45'); let n = 0;
  for (const c of P.c) { const B = H.baseOfficielle(O.deplier(P, c[0])); if (!B) continue; for (const scenario of Object.keys(J.scenarios)) { const Y = H.projeter(B, { scenario, projets: [{ an: 2028, cout: 500000, aides: 100000, fctva: 11.404, fonct: 3000 }], impots: { pct: 2, an: 2027 }, frein: .5, connus: [{ sens: 'R', montant: -1000, de: 2027, a: 2027 }] }, J).annees; assert.equal(der({ annees: Y }).an, 2029);
    for (let i = 1; i < Y.length; i++) { const a = Y[i], p = Y[i - 1]; n++; for (const k of ['rf', 'df', 'eb', 'dette']) assert.ok(Number.isFinite(a[k]), c[2] + k); assert.ok(a.emprunt >= 0 && a.dette >= -0.01); pres(a.dette, p.dette + a.emprunt - a.remb, 'dette'); if (B.reserve != null) { pres((a.reserve - p.reserve) / 1e3, (a.eb + a.aides + a.emprunt - a.remb - a.equipement - a.autres) / 1e3, 'réserve'); } } } }
  assert.ok(n > 4000, String(n));
});
test('RG-113 : taux d’impôts, frein, taux saisi, montant connu', () => {
  const B = base(), r = der(H.projeter(B, {}, J)); const im = der(H.projeter(B, { impots: { pct: 5, an: 2028 } }, J)); pres(im.rf - r.rf, r.postes.impots * .05);
  const f = H.projeter(B, { frein: 1 }, J); assert.ok(der(f).eb > r.eb); pres(f.annees[1].taux.achats, H.projeter(B, {}, J).annees[1].taux.achats - 1);
  const t = H.projeter(B, { taux: { achats: { 2027: 0, 2028: 0, 2029: 0 } } }, J); pres(der(t).postes.achats, 300000);
  const k = H.projeter(B, { connus: [{ sens: 'D', montant: 7000, de: 2028, a: 2028 }] }, J).annees, q = H.projeter(B, {}, J).annees; pres(k[2].df - q[2].df, 7000); pres(k[1].df, q[1].df); pres(k[3].df - q[3].df, k[2].emprunt ? k[2].emprunt * (J.connu.oat[2028] + .5) / 100 : 0);
});
test('RG-113 : communautés de communes et d’agglomération, aucun FCTVA courant en 2026 (loi de finances 2026, art. 130)', () => {
  const h = { serie: [2023, 2024, 2025].map(an => ({ an, rf: 100000, df: 90000, eb: 10000, eq: 20000, ri: 5000, emp: 0, remb: 0, dette: 0, fdr: 1e6, fctva: 2000 })) }, a = H.projeter(Object.assign(base(), h, { an: 2025, groupe: 'epci', dette: 0, reserve: 1e6 }), {}, J).annees, b = H.projeter(Object.assign(base(), h, { an: 2025, groupe: 'epci', dette: 0, reserve: 1e6, tvaSautee: true }), {}, J).annees; pres(a[1].aides - b[1].aides, a[1].equipement * .1, 'une année de FCTVA en moins'); pres(a[2].aides, b[2].aides, '2027 inchangée');
});
test('RG-113 : la TVA d’un projet revient la même année, l’année suivante ou deux ans après', () => {
  const f = d => { const X = { projets: [{ an: 2027, cout: 100000, fctva: 11.404 }] }; if (d != null) X.tvaDelai = d; return H.projeter(base(), X, J).annees.slice(1).map(a => Math.round(a.aides)); };
  assert.deepEqual(f(0), [11404, 0, 0]); assert.deepEqual(f(1), [0, 11404, 0]); assert.deepEqual(f(2), [0, 0, 11404]); assert.deepEqual(f(), f(1), 'sans réponse : comme avant');
});
test('RG-130 : prélèvements de 2025 et 2026, rendus à 90 % jusqu’en 2031 (loi n° 2026-1330, art. 174)', () => {
  const L = J.connu.lissage, som = o => Object.values(o).reduce((a, b) => a + b, 0); pres(som(L[2025]), .9); pres(som(L[2026]), .9); pres(L[2025][2026], .9 / 3); pres(L[2025][2027], .9 * 2 / 3 / 5); pres(L[2026][2027], .9 / 5); assert.equal(Object.keys(L[2025]).pop(), '2031');
  const ecart = (an, leve) => { const B = Object.assign(base(), { an }), a = H.projeter(B, {}, J).annees, b = H.projeter(B, { connus: [{ leve, sens: 'R', montant: 10000, de: 0, a: 0 }] }, J).annees; return b.map((x, i) => Math.round(x.rf - a[i].rf)); };
  assert.deepEqual(ecart(2025, 2025), [0, 13000, 11200, 11200, 11200], 'départ 2025 : le prélèvement est dans les comptes et ne se répète pas');
  assert.deepEqual(ecart(2026, 2025), [0, -1800, -1800, -1800], 'départ 2026 : 3 000 € reçus en 2026, 1 200 € ensuite');
  assert.deepEqual(ecart(2025, 2026), [0, -10000, 1800, 1800, 1800]); assert.deepEqual(ecart(2026, 2026), [0, 11800, 11800, 11800]);
});
test('RG-114 : la marge vient de l’essai sur le passé et grandit avec la petite taille', () => {
  const m = g => { const x = H.marge(J, g, 3, 100); return x[1] - x[0]; }; assert.ok(m('c200') > m('c2000') && m('c2000') > m('c10000') && m('c10000') > m('cplus')); assert.equal(H.marge(J, 'c200', 0, 100), null);
  assert.match(fs.readFileSync(path.join(R, 'docs/essai-sur-le-passe.md'), 'utf8'), /Erreur médiane à trois ans/);
});
test('RG-115 : ce qui pèse', () => { const L = H.leviers(base(), {}, J); assert.deepEqual(L.map(l => l[0]), ['impots', 'prix', 'point', 'frein']); assert.ok(L[0][2] > 0 && L[2][2] < 0 && L[3][2] > 0); });
test('RG-116 : point de départ, arrondi à la dizaine du côté prudent', () => {
  const B = base(); assert.equal(H.pointDeDepart('R', '731', '73111', 1000, 2026, 2027, B, J), 1030); assert.equal(H.pointDeDepart('D', '67', '673', 1234, 2026, 2027, B, J), 1240); assert.equal(H.pointDeDepart('R', '74', '74833', 1239, 2026, 2027, B, J), 1230); assert.equal(H.pointDeDepart('D', '67', '673', 1230, 2026, 2027, B, J), 1230, 'un compte rond ne bouge pas'); assert.equal(H.pointDeDepart('R', '77', '775', 5000, 2026, 2027, B, J), null, 'une vente ne se répète pas');
  const x = 1000 * (1 + H.tauxPoste(J, 'prevu', 'achats', 2027, 'c10000', .5) / 100) * (1 + H.tauxPoste(J, 'prevu', 'achats', 2028, 'c10000', .5) / 100); assert.equal(H.pointDeDepart('D', '011', '60612', 1000, 2026, 2028, B, J), Math.ceil(x / 10) * 10);
});
test('RG-109 : base tirée d’un fichier — dette et réserve prolongées d’un an, ou saisies', async () => {
  const Z = () => ({ r1: 0, re: 0 }), l = (ac, pol, s, re, sec) => { const m = { D: Z(), R: Z() }; m[s].re = re * 100; return { ac, pol, sec: sec || 'fonctionnement', m }; };
  const L = [l('73111', '731', 'R', 1000), l('60612', '011', 'D', 600), l('775', '77', 'R', 50), l('2131', '21', 'D', 300, 'investissement'), l('1641', '16', 'D', 40, 'investissement'), l('1641', '16', 'R', 100, 'investissement'), l('1321', '13', 'R', 80, 'investissement'), l('021', '021', 'R', 400, 'investissement'), l('1068', '10', 'R', 90, 'investissement')];
  const s = H.baseFichier(L, 2026, 're', null, null, 'C', 800); assert.equal(s.dette, null); assert.equal(s.groupe, 'c2000'); assert.equal(H.projeter(s, {}, J).annees[1].dette, undefined);
  const t = H.baseFichier(L, 2026, 're', null, { dette: 500, reserve: 200 }, 'C', 800); assert.equal(t.dette, 500); assert.ok(H.projeter(t, {}, J).annees[1].dette > 0);
  const P = await paquet('45'), o = O.deplier(P, P.c.find(c => c[2] === 'Tigy')[0]), B = H.baseFichier(L, 2026, 're', o, null, 'C'), d = o.agregats['Encours de dette'][2025], f = o.agregats['Fonds de roulement'][2025]; pres(B.dette, d + 100 - 40); pres(B.reserve, f + 400 + 80 + 50 + 100 - 300 - 40); assert.equal(B.serie.length, 9);
});
