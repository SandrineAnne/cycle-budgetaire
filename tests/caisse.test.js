/* Trésorerie, communes d'une intercommunalité, cahier de relais (RG-124 à RG-129) */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const R = path.join(__dirname, '..'), K = require(R + '/src/coeur/caisse.js'), O = require(R + '/src/coeur/officiel.js'), C = require(R + '/src/coeur/coeur.js');
const A = () => ({ rf: 1200000, df: 960000, remb: 60000, inv: 60000 });

test('RG-124 : un douzième par mois, et les gros montants à leur mois', () => {
  const P = K.projeter({ solde: 100000, depuis: '2026-11', annuel: A, evenements: [{ sens: 'D', montant: 250000, mois: '2027-02' }, { sens: 'R', montant: 90000, mois: '2027-06' }, { sens: 'D', montant: 1, mois: '2030-01' }] });
  assert.equal(P.mois.length, 12); assert.equal(P.mois[0].mois, '2026-12'); assert.equal(P.mois[11].mois, '2027-11'); assert.equal(P.mois[0].fin, 110000); assert.equal(P.mois[2].fin, -120000); assert.equal(P.bas.mois, '2027-02'); assert.equal(P.etat, 'manque'); assert.equal(P.premier.mois, '2027-02'); assert.equal(P.mois[11].fin, 100000 + 12 * 10000 - 160000); assert.equal(P.hors.length, 1); assert.equal(P.seuil, 85000);
});
test('RG-124 : les trois réponses, et l’année qui change', () => {
  assert.equal(K.projeter({ solde: 40000, depuis: '2026-12', annuel: () => ({ rf: 120000, df: 120000 }) }).etat, 'oui'); assert.equal(K.projeter({ solde: 9000, depuis: '2026-12', annuel: () => ({ rf: 120000, df: 120000 }) }).etat, 'juste');
  const P = K.projeter({ solde: 0, depuis: '2027-10', annuel: an => an === 2027 ? { rf: 12000, df: 0 } : an === 2028 ? { rf: 24000, df: 0 } : null }); assert.equal(P.mois[1].fin, 2000); assert.equal(P.mois[2].fin, 4000); assert.equal(K.plus('2026-12', 1), '2027-01'); assert.equal(K.plus('2027-01', -1), '2026-12'); assert.equal(K.plus('2027-01', -13), '2025-12');
});
test('RG-125 : ce que le budget ouvert laisse à payer ou à recevoir', () => {
  const l = (sens, sec, nat, vo, en, re) => ({ sens, sec, nat, vo, en, re }), P = K.propositions([l('D', 'investissement', '2313', 90000, 80000, 30000), l('D', 'investissement', '1641', 9000, 9000, 0), l('D', 'fonctionnement', '60612', 9000, 9000, 0), l('R', 'investissement', '1321', 40000, 0, 10000), l('R', 'investissement', '10222', 8000, 0, 0), l('R', 'investissement', '1641', 0, 0, 0), l('D', 'investissement', '2188', 100, 0, 5000)]);
  assert.deepEqual(P.map(p => [p.id, p.sens, p.montant]), [['travaux', 'D', 50000], ['aides', 'R', 30000], ['tva', 'R', 8000]]);
});
test('RG-127 : les communes des Loges, telles que publiées', async () => {
  global.window = {}; new Function('window', fs.readFileSync(R + '/donnees/45.js', 'utf8'))(global.window); const P = await O.ouvrirPaquet(global.window.CB_PAQUETS['45']), cc = P.c.find(x => x[2] === 'CC des Loges'), M = P.c.filter(x => x[3] === 'C' && x[5] === cc[0]).map(x => K.commune(O.deplier(P, x[0])));   // nosec : paquet du dépôt
  assert.equal(M.length, 20); assert.equal(M.reduce((a, c) => a + c.pop, 0), cc[4], 'la population des communes fait celle de l’intercommunalité'); const E = K.ensemble(M); assert.ok(Math.abs(E.rf - E.df - E.eb) <= M.length, 'à un euro d’arrondi par commune'); const x = M.find(c => c.nom === 'Tigy'); assert.equal(x.eb, 307599); assert.deepEqual(M.find(c => c.nom === 'Combreux').faits, ['epargne-negative']); assert.equal(M.find(c => c.nom === 'Combreux').ans, null);
});
test('RG-127 : partout en France, aucune commune n’est cherchée dans le mauvais département', async () => {
  const D = JSON.parse(fs.readFileSync(R + '/src/officiel/epci-departements.json')); global.window = {}; let n = 0, ko = [];
  const S = new Map(), G = new Map(); for (const f of fs.readdirSync(R + '/donnees').filter(f => /\.js$/.test(f))) { new Function('window', fs.readFileSync(R + '/donnees/' + f, 'utf8'))(global.window); }   // nosec : paquets du dépôt
  for (const [dep, b] of Object.entries(global.window.CB_PAQUETS)) { const P = await O.ouvrirPaquet(b); for (const x of P.c) { if (x[3] === 'G') G.set(x[0], [x[2], x[4], dep]); else if (x[3] === 'C' && x[5]) { const s = S.get(x[5]) || { p: 0, d: new Set() }; s.p += x[4] || 0; s.d.add(dep); S.set(x[5], s); } } }
  for (const [sir, [nom, pop, dep]] of G) { const s = S.get(sir); if (!s || !pop) continue; n++; const connus = D[sir] || [dep]; for (const d of s.d) if (!connus.includes(d)) ko.push(nom + ' : ' + d); }
  assert.ok(n > 1200, n + ' intercommunalités'); assert.deepEqual(ko, [], 'aucune commune dans un département non prévu');
});
test('RG-129 : le cahier de relais, sans rien inventer', () => {
  const D = C.donneesDocsCollectivite([], {}, { N: 2027, annees: [2026], collectivite: 'Valmorin', lignes: [] }), u = C.ecrireDocsCollectivite(D, { type: 'commune', nom: 'Valmorin', docs: ['relais'], relais: { le: '3 décembre 2027', titre: 'Oui.', suite: 'Il reste 10 €.', arret: '30/11/2027', chap: [['Personnel (012)', 100000, 90000, 10000]], alertes: ['Une <alerte> & une autre.'], dates: [['31 décembre 2027', 'Dernier jour']], caisse: '', gros: [], notees: 0, qui: [['Le comptable public', 'Paiements', '[à compléter]']], textes: [['Où sont les dossiers', ''], ['Ce qui est en cours', 'Marché\nSubvention']], fichier: '' } });
  const t = Buffer.from(u).toString('latin1'); assert.ok(u.length > 2000); assert.ok(t.startsWith('PK'));
});
