#!/usr/bin/env node
/* Fabrique les comptes officiels embarqués : donnees/<département>.js et src/officiel/index.b64
   Usage : node outils/donnees_officielles.js <dossier des téléchargements> <AAAA-MM-JJ de lecture>
   Sources (licence ouverte Etalab 2.0) :
     - DGFiP, data.economie.gouv.fr : balances comptables 2025 des communes, des groupements à fiscalité propre, des syndicats (budget principal) ;
     - OFGL, data.ofgl.fr : comptes 2018-2025, dotations notifiées 2024-2026, fiscalité directe 2025 ;
     - geo.api.gouv.fr : noms, codes postaux, positions des communes et des intercommunalités.
   La balance de chaque collectivité passe par Coeur.importerBalance, le même code que l'import d'un fichier DGFiP : les
   montants embarqués sont donc ceux que l'outil aurait lus, arrondis à l'euro. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), rl = require('node:readline');
const C = require('../src/coeur/coeur.js'), O = require('../src/coeur/officiel.js'), plan = require('../src/reglages/plan-m57.json');
const [, , SRC, LU] = process.argv; if (!SRC || !/^\d{4}-\d\d-\d\d$/.test(LU || '')) { console.error('usage : node outils/donnees_officielles.js <dossier> <AAAA-MM-JJ>'); process.exit(1); }
const R = path.join(__dirname, '..'), AN = 2025, ANS = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025], ANSD = [2024, 2025, 2026];
const AG = ['Recettes de fonctionnement', 'Dépenses de fonctionnement', 'Epargne brute', 'Epargne nette', 'Frais de personnel', 'Achats et charges externes', 'Dépenses d\'intervention', 'Charges financières', 'Impôts et taxes', 'Impôts locaux', 'Concours de l\'Etat', 'Dotation globale de fonctionnement', 'Ventes de biens et services', 'Dépenses d\'équipement', 'Recettes d\'investissement hors emprunts', 'Emprunts hors GAD', 'Remboursements d\'emprunts hors GAD', 'Encours de dette', 'Fonds de roulement', 'FCTVA'];
const iAG = new Map(AG.map((a, i) => [a, i]));
const champs = l => { const r = []; let c = '', g = false; for (let i = 0; i < l.length; i++) { const x = l[i]; if (g) { if (x === '"') { if (l[i + 1] === '"') { c += '"'; i++; } else g = false; } else c += x; } else if (x === '"') g = true; else if (x === ';') { r.push(c); c = ''; } else c += x; } r.push(c); return r; };
async function lire(f, fn) { const L = rl.createInterface({ input: fs.createReadStream(path.join(SRC, f)), crlfDelay: Infinity }); let h = null; for await (const l of L) { if (!h) { h = champs(l.replace(/^\ufeff/, '')); continue; } if (l) fn(champs(l), h); } }
const T = new Map();                                                       // siren → collectivité
const coll = (siren, o) => { let c = T.get(siren); if (!c) { c = { siren, ag: AG.map(() => []), dot: {}, idx: null }; T.set(siren, c); } return Object.assign(c, o); };
const eur = v => Math.round(Number(v) || 0);
(async () => {
  const geo = JSON.parse(fs.readFileSync(path.join(SRC, '../communes.json'))), epci = JSON.parse(fs.readFileSync(path.join(SRC, '../epcis.json'))), deps = JSON.parse(fs.readFileSync(path.join(SRC, '../deps.json')));
  const parInsee = new Map();
  for (const g of geo) if (g.siren && g.centre) { coll(g.siren, { t: 'C', nom: g.nom, insee: g.code, dep: g.codeDepartement, pop: g.population || 0, epci: g.codeEpci || '', cp: g.codesPostaux || [], lon: g.centre.coordinates[0], lat: g.centre.coordinates[1] }); parInsee.set(g.code, g.siren); }
  for (const e of epci) if (e.centre) coll(e.code, { t: 'G', nom: e.nom, insee: '', dep: (e.codesDepartements || [])[0], pop: e.population || 0, epci: '', cp: [], lon: e.centre.coordinates[0], lat: e.centre.coordinates[1] });
  const agreger = (c, an, nom, m) => { const i = iAG.get(nom), j = ANS.indexOf(an); if (i != null && j >= 0) c.ag[i][j] = (c.ag[i][j] || 0) + eur(m); };
  for (const y of ANS) await lire('com_ag_' + y + '.csv', (r, h) => { const c = T.get(parInsee.get(r[1]) || r[2]); if (!c) return; agreger(c, y, r[h.indexOf('agregat')], r[h.indexOf('montant')]); if (y === AN) { c.popo = +r[h.indexOf('ptot')] || c.popo; c.rural = r[h.indexOf('rural')] === 'Oui'; } });
  await lire('gfp_ag.csv', r => { const c = T.get(r[1]) || (r[0] === String(AN) ? coll(r[1], { t: 'G', nom: r[2], insee: '', dep: r[4].split(',')[0], pop: +r[5] || 0, epci: '', cp: [], lon: 0, lat: 0 }) : null); if (!c) return; if (r[0] === String(AN)) { c.popo = +r[5] || c.popo; c.nat = r[3]; } agreger(c, +r[0], r[6], r[7]); });
  const vus = new Set();
  await lire('syn_ag.csv', r => { if (r[0] === String(AN) && !T.has(r[1])) { coll(r[1], { t: 'S', nom: r[2], insee: '', dep: r[3], pop: 0, epci: '', cp: [], lon: 0, lat: 0 }); vus.add(r[1]); } });
  await lire('syn_ag.csv', r => { if (vus.has(r[1])) agreger(T.get(r[1]), +r[0], r[4], r[5]); });
  const dot = (c, an, v, x) => { const j = ANSD.indexOf(an); if (j < 0) return; const L = c.dot[v] || (c.dot[v] = []); L[j] = v === 'Effort fiscal' ? Math.round(x * 1e4) / 1e4 : eur(x); };
  for (const y of ANSD) await lire('dot_com_' + y + '.csv', r => { const c = T.get(parInsee.get(r[1])); if (c) dot(c, y, r[2], +r[3]); });
  await lire('dot_gfp.csv', r => { const c = T.get(r[1]); if (c) dot(c, +r[0], r[3], +r[4]); });
  await lire('fisc.csv', r => { const c = T.get(parInsee.get(r[1])); if (!c) return; (c.fisc = c.fisc || {})[r[2]] = [eur(r[4]), +r[6] || +r[5] || 0, eur(r[7])]; });
  // balances 2025, une collectivité à la fois
  const H = ['exer', 'siren', 'nomen', 'lbudg', 'compte', 'obnetdeb', 'obnetcre', 'oobdeb', 'oobcre'];
  const verser = G => { for (const [s, L] of G) { const c = T.get(s); if (!c) { ignorees++; continue; } const ex = C.importerBalance([H].concat(L), { plan }); c.nomen = L[0][2]; c.bal = ex.lignes.map(l => [l.cle, eur(l.re)]).filter(x => x[1]); } };
  let ignorees = 0;
  for (const f of fs.readdirSync(SRC).filter(f => /^bal_com_\d+\.csv$/.test(f))) { const G = new Map(); await lire(f, r => { const s = r[2]; if (!G.has(s)) G.set(s, []); G.get(s).push([String(AN), s, r[3], r[4], r[5], r[6], r[7], r[8], r[9]]); }); verser(G); }
  for (const f of ['bal_gfp.csv', 'bal_syn.csv']) { const G = new Map(); await lire(f, r => { if (!G.has(r[1])) G.set(r[1], []); G.get(r[1]).push(r); }); verser(G); }

  // paquets par département
  fs.mkdirSync(path.join(R, 'donnees'), { recursive: true }); fs.mkdirSync(path.join(R, 'src/officiel'), { recursive: true });
  const nomsDep = new Map(deps.map(d => [d.code, d.nom])), parDep = new Map();
  for (const c of T.values()) { if (!c.bal && !c.ag[0].length) continue; if (!c.dep) continue; if (!parDep.has(c.dep)) parDep.set(c.dep, []); parDep.get(c.dep).push(c); }
  const index = { an: AN, lu: LU, deps: {}, med: {} }; let total = 0, n = { C: 0, G: 0, S: 0 }, sansBal = 0;
  for (const [dep, L] of [...parDep].sort()) {
    L.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    const cles = [...new Set(L.flatMap(c => (c.bal || []).map(x => x[0])))].sort(), pos = new Map(cles.map((k, i) => [k, i])), DOT = [...new Set(L.flatMap(c => Object.keys(c.dot)))].sort();
    const P = { v: 1, an: AN, lu: LU, dep, cles, ag: AG, ans: ANS, dot: DOT, ansDot: ANSD, c: L.map(c => {
      const b = (c.bal || []).map(([k, m]) => [pos.get(k), m]).sort((x, y) => x[0] - y[0]); let p = 0; n[c.t]++; if (!b.length) sansBal++;
      const d = {}; for (const [v, x] of Object.entries(c.dot)) d[DOT.indexOf(v)] = ANSD.map((_, j) => x[j] == null ? null : x[j]);
      return [c.siren, c.insee, c.nom, c.t, c.popo || c.pop, c.epci, c.nomen || '', b.map(([i]) => { const q = i - p; p = i; return q; }), b.map(x => x[1]), c.ag.map(x => ANS.map((_, j) => x[j] == null ? null : x[j])), d, c.fisc || 0]; }) };
    const z = zlib.gzipSync(JSON.stringify(P), { level: 9 }).toString('base64');
    fs.writeFileSync(path.join(R, 'donnees', dep + '.js'), '/* Comptes officiels du département ' + dep + ' — DGFiP et OFGL, licence ouverte 2.0, lus le ' + LU + ' */\n(window.CB_PAQUETS=window.CB_PAQUETS||{})["' + dep + '"]="' + z + '";\n'); total += z.length;
    index.deps[dep] = [nomsDep.get(dep) || dep, L.map(c => [c.nom, c.t, c.insee ? c.insee.slice(dep.length) : '', c.siren, c.popo || c.pop, Math.round(c.lon * 500), Math.round(c.lat * 500), c.cp.join(',')].join(';')).join('|'), Math.round(z.length / 1024)];
  }
  // médianes par habitant, par tranche de population : communes ; intercommunalités par nature
  const groupes = {}; for (const c of T.values()) { const p = c.popo || c.pop; if (!c.ag[0][7] || !p || c.t === 'S') continue; const k = c.t === 'C' ? 'C' + O.strate(p) : 'G' + (c.nat === 'CC' ? 'CC' : 'CA'); (groupes[k] = groupes[k] || []).push(c); }
  for (const [k, L] of Object.entries(groupes)) { index.med[k] = { n: L.length }; for (const a of AG) index.med[k][a] = Math.round(O.mediane(L.map(c => c.ag[iAG.get(a)][7] == null ? null : c.ag[iAG.get(a)][7] / (c.popo || c.pop)))); }
  fs.writeFileSync(path.join(R, 'src/officiel/index.b64'), zlib.gzipSync(JSON.stringify(index), { level: 9 }).toString('base64'));
  // recoupement avec l'OFGL, formules « M57 » publiées par l'OFGL (DN = débit net, CN = crédit net). L'OFGL y laisse les
  // opérations d'ordre du compte 72 (travaux en régie) ; les paquets les écartent : c'est l'écart attendu sur les recettes.
  const F_OFGL = { 'Frais de personnel': [1, ['621', '631', '633', '64'], []], 'Charges financières': [1, ['66'], []], 'Dépenses de fonctionnement': [1, ['6'], ['675', '676', '68', '65882']], 'Recettes de fonctionnement': [-1, ['7'], ['775', '776', '777', '78', '75882']] };
  const recoup = {}; const pires = [];
  for (const [a, [signe, plus, moins]] of Object.entries(F_OFGL)) { const r = recoup[a] = { compares: 0, a20euros: 0, a1pourcent: 0 }, i = iAG.get(a), j = ANS.indexOf(AN);
    for (const c of T.values()) { if (!c.bal || c.ag[i][j] == null || !/^M57/.test(c.nomen)) continue; let v = 0;
      for (const [k, m] of c.bal) { const [S, , , cpt] = k.split('|'); if (plus.some(p => cpt.startsWith(p)) && !moins.some(p => cpt.startsWith(p))) v += (S === 'D' ? 1 : -1) * signe * m; }
      const o = c.ag[i][j], d = Math.abs(v - o); r.compares++; if (d <= 20) r.a20euros++; if (d <= Math.max(20, Math.abs(o) * .01)) r.a1pourcent++; else if (pires.length < 40) pires.push([c.nom, c.dep, a, v, o]); } }
  const bilan = { lu: LU, collectivites: n, sansBalance: sansBal, balancesIgnorees: ignorees, octets: total, indexOctets: fs.statSync(path.join(R, 'src/officiel/index.b64')).size, recoupement: recoup };
  fs.writeFileSync(path.join(R, 'src/officiel/bilan.json'), JSON.stringify(bilan, null, 1)); console.log(JSON.stringify(bilan, null, 1), '\nexemples d’écarts', pires.slice(0, 14));
})().catch(e => { console.error(e); process.exit(1); });
