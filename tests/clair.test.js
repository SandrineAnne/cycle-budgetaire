/* RG-60 à RG-76 — « Le budget en clair » et comptes officiels embarqués. Budgets d'essai inventés ; comptes officiels publics.
   Lancer : node --test tests/clair.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const K = require('../src/coeur/clair.js'), O = require('../src/coeur/officiel.js'), C = require('../src/coeur/coeur.js'), DOS = require('../src/coeur/dossiers.js');
const plan = require('../src/reglages/plan-m57.json'), textes = require('../src/clair/textes.json'), situations = require('../src/clair/situations.js');
const R = path.join(__dirname, '..');
const Z = () => ({ bp: 0, vo: 0, en: 0, re: 0 });
let n = 0;
const L = (ac, vo, en, re, o) => { o = o || {}; const sec = /^[12]/.test(ac) ? 'investissement' : 'fonctionnement', S = o.S || 'D', m = { D: Z(), R: Z() };
  Object.assign(m[S], { vo: vo * 100, bp: vo * 100, en: en * 100, re: re * 100 });
  return { id: 'l' + (++n), ac, nl: o.nl || ac, acL: o.nl || ac, sec, pol: o.pol || C.chapitreDuCompte(ac, S), polL: '', svc: '', nat: '', cles: ['||||' + (o.f || '')], m }; };
const paquet = dep => { const w = {}; new Function('window', fs.readFileSync(path.join(R, 'donnees', dep + '.js'), 'utf8'))(w); return O.ouvrirPaquet(w.CB_PAQUETS[dep]); };   // nosec : fichier du dépôt

test('RG-60 : utilisé = le plus grand de l’engagé et du payé', () => {
  assert.equal(K.reste({ vo: 1000, en: 0, re: 400 }), 600); assert.equal(K.reste({ vo: 1000, en: 700, re: 400 }), 300); assert.equal(K.reste({ vo: 1000, en: 300, re: 1200 }), -200);
});
test('RG-61 : fin d’année — les comptes au fil de l’année sont prolongés, les autres comptés en entier', () => {
  assert.equal(K.probable(L('60612', 1000, 0, 600), .5), 120000);
  assert.equal(K.probable(L('60612', 1000, 0, 400), .5), 80000);
  assert.equal(K.probable(L('6574', 1000, 0, 400), .5), 100000);
  assert.equal(K.probable(L('60612', 1000, 0, 100), .2), 100000, 'avant fin mars : aucun rythme');
  assert.equal(K.probable(L('60612', 1000, 900, 200), .5), 90000, 'l’engagé compte toujours');
  assert.equal(K.probable(L('2131', 1000, 300, 200), .5), 30000, 'un chantier ne se prolonge pas');
  assert.equal(K.probable(L('60612', 1000, 0, 100), null), null);
});
test('RG-62 et RG-63 : le budget tient ou non au chapitre ; les cinq réponses possibles', () => {
  const a = [L('60612', 1000, 0, 1100), L('6064', 1000, 0, 200)];
  const c = K.chapitres(a, 'fonctionnement', 'D', 1); assert.equal(c.length, 1); assert.equal(c[0].reste, 70000); assert.equal(K.etatChapitre(c[0]), 'ok');
  assert.equal(K.point(a, 1).reponse, 'oui');
  assert.equal(K.point([L('60612', 1000, 0, 1100)], 1).reponse, 'depasse');
  assert.equal(K.point([L('60612', 100000, 0, 80000)], .5).reponse, 'non');
  assert.equal(K.point([L('60612', 10000, 0, 6000), L('6574', 900000, 0, 0), L('6411', 100000, 0, 40000)], .5).reponse, 'tension');
  assert.equal(K.point([L('60612', 1000, 0, 0)], .5).reponse, 'sans-execution'); assert.equal(K.point([], .5).reponse, 'vide');
});
test('RG-64 : ce qui demande attention, le plus grave d’abord', () => {
  const A = K.attention([L('60612', 1000, 0, 1500), L('6411', 5000, 0, 5200), L('6413', 5000, 0, 1000), L('7022', 9000, 0, 100, { S: 'R' }), L('2188', 5000, 0, 0)], .9);
  assert.deepEqual(A.map(x => x.type), ['chapitre-depasse', 'recettes-retard', 'projets-dormants', 'lignes-depassees']);
  assert.equal(A[0].montant, 50000); assert.deepEqual(K.attention([L('60612', 1000, 0, 0)], .9), []);
});
test('RG-65 : lire un montant écrit avec des mots ordinaires', () => {
  for (const [t, v] of [['réparer la chaudière de l’école, 4 500 €', 4500], ['toit à 1,2 million d’euros', 1200000], ['25 k€ de voirie', 25000], ['3 ordinateurs à 800 €', 2400], ['fioul 1.250,50 euros', 1250.5], ['camion 38000', 38000], ['voirie 2026 pour 12 000 €', 12000], ['200 m² de peinture', null], ['repas pour 80 enfants', null]])
    assert.equal(K.lireMontant(t).montant, v == null ? null : Math.round(v * 100), t);
});
test('RG-65 : la bonne ligne est proposée d’abord ; les comptes du lexique existent dans le plan M57', () => {
  const a = [L('615221', 1000, 0, 0, { f: '020', nl: 'Entretien mairie' }), L('615221', 1000, 0, 0, { f: '212', nl: 'Entretien école' }), L('60612', 1000, 0, 0, { nl: 'Électricité' })];
  assert.equal(K.comprendre('réparer la chaudière de l’école, 4 500 €', a).lignes[0].id, a[1].id);
  assert.equal(K.comprendre('zzz', a).lignes.length, 0);
  const comptes = Object.keys(plan); for (const [m, f, i] of K.LEXIQUE) for (const c of f.concat(i)) assert.ok(comptes.some(x => x.startsWith(c)), m[0] + ' : ' + c);
});
test('RG-66 : peut-on dépenser — la ligne, le chapitre, le virement, la décision modificative', () => {
  const a = L('60612', 1000, 0, 900), b = L('6064', 1000, 0, 0), p = L('6411', 50000, 0, 0), s = L('6574', 20000, 0, 0), T = [a, b, p, s], q = (m, l, o) => K.peutOnDepenser(m * 100, l.id, T, o).reponse;
  assert.equal(q(100, a), 'ligne'); assert.equal(q(101, a), 'chapitre'); assert.equal(q(1100, a), 'chapitre'); assert.equal(q(1101, a), 'virement');
  assert.equal(q(1101, a, { virements: 'non' }), 'ajustement');
  assert.equal(q(1100 + 5400, a), 'virement', '7,5 % de 72 000 € = 5 400 €'); assert.equal(q(1100 + 5401, a), 'ajustement');
  assert.equal(q(50001, p), 'ajustement', 'jamais de virement vers le personnel');
  assert.equal(q(100, a, { notees: [{ id: a.id, montant: 100 }] }), 'chapitre', 'une dépense notée réduit ce qui reste');
  assert.equal(K.peutOnDepenser(0, a.id, T), null); assert.equal(K.peutOnDepenser(100, 'absent', T), null);
});
test('RG-67 : avant le vote — le quart, sans la dette ni les restes repris, arrondi à l’euro inférieur', () => {
  const T = [L('2188', 1003, 0, 0), L('2313', 10000, 0, 0), L('1641', 9000, 0, 0), L('60612', 500, 0, 0)], V = K.avantVote(T, { 23: 200000 });
  assert.deepEqual(V.chapitres.map(c => [c.code, c.quart]), [['23', 200000], ['21', 25000]]);
  assert.equal(V.total.quart, 225000); assert.equal(V.dette, 900000); assert.equal(V.fonctionnement, 50000);
});
test('RG-68 : restes à réaliser — l’engagé non payé, en investissement seulement', () => {
  const r = K.restesARealiser([L('2188', 1000, 800, 300), L('60612', 1000, 800, 300), L('1321', 500, 0, 100, { S: 'R' })]);
  assert.deepEqual(r.depenses.map(x => x.montant), [50000]); assert.deepEqual(r.recettes.map(x => x.montant), [40000]);
});
test('RG-69 : dates du budget — 15 avril, 30 avril l’année d’un renouvellement, bornes d’année et agenda', () => {
  const lim = N => K.dates(N).find(d => d.limite).date;
  assert.equal(lim(2026), '2026-04-30'); assert.equal(lim(2027), '2027-04-15'); assert.equal(lim(2031), '2031-04-15'); assert.equal(lim(2032), '2032-04-30');
  const D = K.dates(2028, { vote: '2028-03-10', dob: true }).map(d => d.date);
  assert.ok(D.includes('2027-12-31') && D.includes('2028-01-21') && D.includes('2028-02-27') && D.includes('2027-12-31')); assert.deepEqual(D, [...D].sort());
  assert.equal(K.dates(2028, { vote: '2028-03-10', dob: true }).find(d => /orientation/.test(d.quoi)).date, '2027-12-31');   // 70 jours, 29 février compris
  const A = K.agenda(K.dates(2027), 'Essai, commune'); assert.ok(A.startsWith('BEGIN:VCALENDAR\r\n') && A.includes('DTSTART;VALUE=DATE:20270415') && A.includes('Essai\\, commune'));
});
test('Textes officiels : chaque passage cité existe mot à mot dans l’article, chaque article a sa date et son lien', () => {
  const norm = t => t.replace(/[’]/g, "'").replace(/\s+/g, ' ');
  let nb = 0;
  for (const s of situations) { assert.ok(s.q && s.resume && s.faire.length, s.id);
    for (const e of s.faire) if (e.ref) { const T = textes[e.ref]; assert.ok(T, s.id + ' : ' + e.ref); assert.ok(e.p && norm(T.texte).includes(norm(e.p)), s.id + ' : « ' + e.p + ' »'); nb++; } }
  assert.ok(nb >= 15, nb + ' passages');
  for (const [k, T] of Object.entries(textes)) assert.ok(/^\d{4}-\d\d-\d\d$/.test(T.lu) && /^https:\/\/www\.legifrance\.gouv\.fr\//.test(T.lien) && T.texte.length > 80, k);
  const ecran = fs.readFileSync(path.join(R, 'src/app/clair.js'), 'utf8') + fs.readFileSync(path.join(R, 'src/coeur/clair.js'), 'utf8');
  for (const m of ecran.matchAll(/'([LR]\d{4}-\d+(?:-\d+)?)'/g)) assert.ok(textes[m[1]], 'article cité sans texte : ' + m[1]);
});
test('RG-70 : chercher une collectivité — accents, « St », code postal, code Insee ; jamais classées par taille', async () => {
  const ix = [['Saint-Denis-en-Val', '45274', ['45560']], ['Orléans', '45234', ['45000', '45100']], ['Tigy', '45324', ['45510']], ['Saint-Denis', '93066', ['93200']]].map(([nom, insee, cp]) => ({ nom, insee, cp, t: 'C', dep: insee.slice(0, 2) }));
  assert.equal(O.chercher(ix, 'st denis en val')[0].nom, 'Saint-Denis-en-Val'); assert.equal(O.chercher(ix, 'orleans')[0].insee, '45234');
  assert.equal(O.chercher(ix, '45510')[0].nom, 'Tigy'); assert.equal(O.chercher(ix, '45324')[0].nom, 'Tigy'); assert.deepEqual(O.chercher(ix, 'x'), []);
  assert.equal(O.chercher(ix, 'commune de Tigy')[0].nom, 'Tigy');
  const cc = ix.concat({ nom: 'CC des Loges', insee: '', cp: [], t: 'G', dep: '45' }, ...'abcdefghij'.split('').map(l => ({ nom: 'Loges-' + l, insee: '', cp: [], t: 'C', dep: '14' })));
  assert.equal(O.chercher(cc, 'communauté de communes des Loges')[0].nom, 'CC des Loges'); assert.ok(O.chercher(cc, 'loges').some(c => c.t === 'G'), 'l’intercommunalité reste visible');
});
test('RG-71 à RG-73 : paquet officiel du Loiret — total de la balance égal aux comptes de l’Observatoire', async () => {
  const P = await paquet('45'); assert.ok(P.c.length > 300);
  let ecart = 0, vus = 0;
  for (const c of P.c.filter(x => x[3] === 'C')) { const o = O.deplier(P, c[0]), r = O.reperes(o); if (r.eb == null || !/^M57/.test(o.nomen || '')) continue; vus++; if (Math.abs(r.rf - r.df - r.eb) > 5) ecart++; }
  assert.ok(vus > 300, vus + ' communes'); assert.equal(ecart, 0, 'recettes − dépenses = épargne brute');
  const o = O.deplier(P, P.c.find(x => x[2] === 'Tigy')[0]), ex = O.enExtraction(o, C, plan), reg = C.reglagesGeneriques(ex, 'chapitre', ex.collectivite), Lg = C.construire(ex, C.migrerReglages(reg, reg)).lignes;
  assert.equal(ex.N, 2025); assert.equal(Lg.reduce((a, l) => a + l.m.D.re + l.m.R.re, 0), o.lignes.reduce((a, l) => a + l.re * 100, 0), 'aucun montant perdu');
  const pr = O.pourPreparer(o, C, plan, 2027); assert.ok(pr.sansBudget && pr.lignes.every(l => l.re === 0));
});
test('RG-73 : désendettement et strates aux bornes', () => {
  const o = (de, eb) => ({ an: 2025, ans: [2025], agregats: { 'Encours de dette': { 2025: de }, 'Epargne brute': { 2025: eb }, 'Recettes de fonctionnement': { 2025: 100 }, 'Dépenses de fonctionnement': { 2025: 100 - eb } } });
  assert.equal(O.reperes(o(60, 20)).desendettement, 3); assert.equal(O.reperes(o(60, 0)).desendettement, Infinity); assert.equal(O.reperes(o(0, 0)).desendettement, 0);
  assert.equal(O.strate(99), 0); assert.equal(O.strate(100), 1); assert.equal(O.strate(3499), 5); assert.equal(O.strate(3500), 6); assert.equal(O.mediane([3, 1, null, 2]), 2);
});
test('RG-74 : vraisemblance — dotation notifiée, compte oublié, montant éloigné ; rien si tout concorde', () => {
  const o = { type: 'C', an: 2025, dotations: { 'Montant Dotation forfaitaire': { 2026: 50000 } }, lignes: [{ sens: 'D', sec: 'fonctionnement', compte: '60612', re: 20000 }, { sens: 'D', sec: 'fonctionnement', compte: '6161', re: 5000 }] };
  const K2 = O.controles(o, [L('60612', 60000, 0, 0), L('74111', 40000, 0, 0, { S: 'R' })], 2026);
  assert.equal(K2.notifie[0].ecart, -1000000); assert.deepEqual(K2.oubliees.map(x => x.compte), ['6161']); assert.deepEqual(K2.ecarts.map(x => x.compte), ['60612']);
  const ok = O.controles(o, [L('60612', 20000, 0, 0), L('6161', 5000, 0, 0), L('74111', 50000, 0, 0, { S: 'R' })], 2026);
  assert.equal(ok.notifie[0].ecart, 0); assert.equal(ok.ecarts.length + ok.oubliees.length, 0);
});
test('RG-75 : données embarquées — un paquet par département, bilan et recoupement', () => {
  const b = require('../src/officiel/bilan.json'), F = fs.readdirSync(path.join(R, 'donnees')).filter(f => f.endsWith('.js'));
  assert.ok(F.length >= 100, F.length + ' paquets'); assert.ok(b.collectivites.C > 34800 && b.collectivites.G > 1200);
  assert.equal(b.recoupement['Frais de personnel'].a20euros, b.recoupement['Frais de personnel'].compares);
  for (const f of F) { const t = fs.readFileSync(path.join(R, 'donnees', f), 'utf8'); assert.ok(/^\/\*[^*]*\*\/\s*\(window\.CB_PAQUETS=window\.CB_PAQUETS\|\|\{\}\)\["\w+"\]="[A-Za-z0-9+/=]+";?\s*$/.test(t), f + ' ne contient que des données'); }
});
test('RG-76 : la page n’envoie rien — politique du navigateur, aucune adresse appelée', () => {
  const h = fs.readFileSync(path.join(R, 'index.html'), 'utf8'), app = ['src/app/app.js', 'src/app/clair.js', 'src/app/eau.js', 'src/app/dossiers.js', 'src/coeur/clair.js', 'src/coeur/dossiers.js', 'src/coeur/officiel.js'].map(f => fs.readFileSync(path.join(R, f), 'utf8')).join('\n');
  assert.ok(/connect-src 'none'/.test(h)); assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(app)); assert.ok(!/<(?:script|link|img)[^>]+(?:src|href)="https?:/.test(h));
});
test('RG-02 : la date des chiffres vient du fichier ; sinon elle est supposée, et l’écran le dit', () => {
  const rows = [['Compte', 'BP 2026', 'Réalisé 2026'], ['60612', '1000', '500']], f = (fichier, date) => C.importerTableau([{ nom: '', lignes: rows, entete: 0 }], C.proposerCorrespondance(rows[0]), { plan, regroupement: 'aucun', annee: 2026, fichier, date });
  assert.equal(f('export.csv').dateDevinee, true); assert.equal(f('export.csv', '2026-10-31').dateDevinee, false);
});
test('RG-77 : même budget, année suivante ou autre budget', () => {
  const r = (a, n, b, m) => DOS.relation({ collectivite: a, N: n }, { collectivite: b, N: m });
  assert.equal(r('Commune de Tigy', 2026, 'TIGY - budget principal 2026', 2026), 'meme'); assert.equal(r('Communauté de communes des Loges', 2026, 'CC des Loges', 2026), 'meme');
  assert.equal(r('Tigy', 2026, 'Tigy', 2027), 'annee'); assert.equal(r('Tigy', 2026, 'Tigy, eau', 2026), 'autre', 'un budget annexe est un autre budget'); assert.equal(r('Tigy', 2026, 'Fay-aux-Loges', 2026), 'autre');
});
test('RG-78 : le classeur garde le travail complet, accents et longueur compris ; une feuille abîmée est refusée', async () => {
  const t = JSON.stringify({ a: 'Énergie — l’école « œuvre » 😀\n', b: 'x'.repeat(95000) }), L = DOS.ecrireReprise(t);
  assert.ok(L.every(l => l.every(v => v.length < 32767)) && L.length > 5);
  const u = C.ecrireXlsx([{ nom: 'Lignes', lignes: [['a'], ['b']] }, { nom: DOS.FEUILLE, lignes: L, cachee: true }], { titre: 't', auteur: 'a' }), F = await C.lireXlsx(u.buffer.slice(u.byteOffset, u.byteOffset + u.length), true);
  assert.equal(DOS.lireReprise(F), t); assert.equal(DOS.lireReprise([{ nom: 'Autre', lignes: [] }]), null);
  F[1].lignes[2][0] = 'A' + F[1].lignes[2][0].slice(1); assert.throws(() => DOS.lireReprise(F), /modifiée/);
});
test('RG-78 : seules les colonnes jaunes changées dans Excel sont proposées', () => {
  const A = [['Ligne', 'Clés', 'Voté 2026', 'BP 2027', 'Commentaire'], ['Eau', 'k1', 100, 50, ''], ['Eau (recette)', 'k1', 10, null, ''], ['Gaz', 'k2', 5, 7.5, 'vu']], J = [{ col: 3, champ: 'p' }, { col: 4, champ: 'n', texte: true }];
  const lu = f => { const L = A.map(l => l.map(v => v == null ? '' : String(v))); f(L); return DOS.comparer(A, L, J, C.nombre); };
  assert.deepEqual(lu(() => { }), { changes: [], ignores: 0, inconnues: 0 });
  const R = lu(L => { L[1][3] = '60'; L[2][3] = '12'; L[3][4] = 'revu'; L[3][3] = ''; L[1][2] = '999'; L.push(['Neuf', 'k9', '1', '1', '']); L.reverse(); L.unshift(L.pop()); });
  assert.deepEqual(R.changes.map(c => [c.cles, c.sens, c.champ, c.apres]).sort(), [['k1', 'D', 'p', 60], ['k1', 'R', 'p', 12], ['k2', 'D', 'n', 'revu'], ['k2', 'D', 'p', null]]);
  assert.equal(R.ignores, 1); assert.equal(R.inconnues, 1);
});
test('RG-79 : rappel après huit gestes ou dix minutes, puis vingt minutes de repos', () => {
  const t = 1e9; assert.equal(DOS.doitRappeler({ n: 0, depuis: 0 }, t), false); assert.equal(DOS.doitRappeler({ n: 7, depuis: t }, t + 6e4), false);
  assert.equal(DOS.doitRappeler({ n: 8, depuis: t }, t), true); assert.equal(DOS.doitRappeler({ n: 1, depuis: t }, t + 6e5), true); assert.equal(DOS.doitRappeler({ n: 30, depuis: t, tu: t + 12e5 }, t + 11e5), false);
});
test('RG-80 : le budget à préparer change au lendemain de la date limite de vote', () => {
  const a = d => DOS.anneeAPreparer(d, K.limiteVote);
  assert.equal(a('2026-04-30'), 2026); assert.equal(a('2026-05-01'), 2027); assert.equal(a('2026-12-31'), 2027); assert.equal(a('2027-01-01'), 2027); assert.equal(a('2027-04-15'), 2027); assert.equal(a('2027-04-16'), 2028); assert.equal(a('2032-04-30'), 2032);
});
test('RG-66 : dans les fiches, le virement passe toujours avant l’autorisation « dépenses imprévues » et avant la décision modificative', () => {
  const rang = (s, f) => s.faire.findIndex(f), virement = x => x.ref === 'L1612-28' && /virement/.test(x.t), dm = x => /décision modificative/.test(x.t) && x.ref === 'L1612-11';
  for (const id of ['imprevu', 'facture-due']) { const s = situations.find(x => x.id === id); assert.ok(rang(s, virement) >= 0 && rang(s, virement) < rang(s, dm), id); }
  const i = situations.find(x => x.id === 'imprevu'); assert.ok(rang(i, virement) < rang(i, x => x.ref === 'L1612-37')); assert.ok(i.faire.some(x => x.ref === 'R1612-61'), 'l’autorisation ne contient pas de crédits');
});
