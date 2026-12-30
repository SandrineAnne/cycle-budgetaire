/* Lecture des PDF (RG-117 à RG-119) et des autres gestes d'ouverture (RG-120 à RG-123).
   Tous les documents sont fabriqués ici, avec des montants et des noms inventés. */
'use strict';
const test = require('node:test'), assert = require('node:assert'), path = require('node:path');
const R = path.join(__dirname, '..'), P = require(R + '/src/coeur/pdf.js'), T = require(R + '/src/coeur/tableur.js'), C = require(R + '/src/coeur/coeur.js'), plan = require(R + '/src/reglages/plan-m57.json');

const { pdf, maquette, VOTE, eu, ab } = require('./fabriquer_pdf.js');
const importer = (F, nom) => { const A = T.preparer(F, C, { fichier: nom }); return T.importer(A, C, { plan, regroupement: 'aucun', nom: 'Essai', fichier: nom }); }, vo = (ex, s, sec) => ex.lignes.filter(l => l.sens === s && l.sec[0] === sec).reduce((a, l) => a + (l.vo || 0), 0);

test('RG-118, RG-119 : la maquette officielle se lit en entier, avec sa preuve', async () => {
  for (const serre of [false, true]) {
    const x = await P.lire(ab(pdf(maquette(VOTE), { serre }))); assert.ok(x.preuve, 'preuve présente'); assert.equal(x.preuve.justes, x.preuve.chapitres); assert.equal(x.preuve.ecarts.length, 0); assert.equal(x.preuve.totauxJustes, 4); assert.equal(x.annee, 2027);
    assert.equal(T.nomPropre(x.nom), 'Commune de Valmorin-sur-Test'); const ex = importer(x.feuilles, 'bp.pdf'); assert.equal(ex.N, 2027);
    assert.equal(vo(ex, 'D', 'f'), 138000); assert.equal(vo(ex, 'R', 'f'), 125000); assert.equal(vo(ex, 'D', 'i'), 30000); assert.equal(vo(ex, 'R', 'i'), 18000); assert.deepEqual(ex.equilibre, [150000, 30000]);
    const l = ex.lignes.find(z => z.nat === '6232'); assert.equal(l.vo, 15000); assert.equal(l.pol, '011');
  }
});
test('RG-119 : un article mal imprimé fait échouer la preuve, et dit où', async () => {
  const V = JSON.parse(JSON.stringify(VOTE)); V.A2[1][2][2] = 8000; const x = await P.lire(ab(pdf(maquette(V)))); assert.ok(x.preuve.justes < x.preuve.chapitres); const e = x.preuve.ecarts[0]; assert.equal(e.ch, '011'); assert.equal(e.articles, 41000); assert.equal(e.chapitre, 42000);
});
test('RG-117 : un autre état imprimé se lit par ses colonnes, sans preuve', async () => {
  const L = [['60612', 'Electricité', 12000, 8000.5], ['6156', 'Maintenance', 4200, 3100], ['6411', 'Personnel', 98000, 90000], ['65748', 'Subventions', 6000, 5500], ['7067', 'Cantine', 15000, 12000], ['73111', 'Impôts', 97000, 97000]]; let y = 780;
  const x = await P.lire(ab(pdf([[[40, 800, 'Compte'], [110, 800, 'Libellé'], [400, 800, 'Voté 2027', 1], [520, 800, 'Mandaté 2027', 1]].concat(...L.map(([c, l, v, r]) => { y -= 14; return [[40, y, c], [110, y, l], [400, y, eu(v), 1], [520, y, eu(r), 1]]; }))]))); assert.equal(x.preuve, null);
  const ex = importer(x.feuilles, 'etat.pdf'); assert.equal(vo(ex, 'D', 'f'), 120200); assert.equal(vo(ex, 'R', 'f'), 112000); assert.equal(ex.lignes.find(l => l.nat === '60612').re, 8000.5);
});
test('RG-117 : une colonne mal alignée rejoint son titre ; une fin de tableau d’une ligne n’est pas perdue', async () => {
  const L = [['60612', 'Electricité', 412000], ['6156', 'Maintenance', 4200], ['6411', 'Personnel', 98000], ['6413', 'Vacations', 122000], ['65748', 'Subventions', 6000], ['66111', 'Intérêts', 2100]], tete = [[40, 800, 'Compte'], [110, 800, 'Libellé'], [345, 800, 'Voté 2027'], [470, 800, 'Mandaté 2027']]; let y = 780;
  const x = await P.lire(ab(pdf([tete.concat(...L.map(([c, l, v]) => { y -= 14; return [[40, y, c], [110, y, l], [350, y, eu(v)], [480, y, eu(v / 2), 0]]; })), [[40, 800, '7067'], [110, 800, 'Cantine'], [350, 800, eu(12000)], [480, 800, eu(6000)]]]))); const t = x.feuilles.flatMap(f => f.lignes); assert.ok(t.some(l => l.includes('Cantine') && l.includes('12 000,00')), 'dernière page présente'); const ex = importer(x.feuilles, 'etat.pdf'); assert.equal(vo(ex, 'D', 'f'), 644300);
});
test('RG-123 : PDF photographié, verrouillé ou abîmé : un message, et quoi faire', async () => {
  await assert.rejects(P.lire(ab(pdf([[], []], { image: true }))), e => /photo/.test(e.message) && e.aide === 'pdf-image'); await assert.rejects(P.lire(ab(pdf(maquette(VOTE), { verrou: true }))), e => /verrouillé/.test(e.message) && e.aide === 'pdf-verrou'); await assert.rejects(P.lire(ab(Buffer.from('%PDF-1.4\nrien'))), e => !!e.aide);
});
test('RG-117 : le lecteur commun ouvre un PDF et garde sa preuve', async () => {
  const F = await T.lireClasseur(ab(pdf(maquette(VOTE))), 'bp.pdf', C); assert.equal(F[0].source.preuve.ecarts.length, 0); assert.match(F[0].source.nom, /VALMORIN/);
});

/* une archive ZIP sans compression, assez pour un document Word */
function zip(F) { const parts = [], cd = []; let o = 0; const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; }; for (const [n, t] of F) { const d = Buffer.from(t), N = Buffer.from(n), h = Buffer.alloc(30), k = crc(d); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(k, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(N.length, 26); const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(20, 4); e.writeUInt16LE(20, 6); e.writeUInt32LE(k, 16); e.writeUInt32LE(d.length, 20); e.writeUInt32LE(d.length, 24); e.writeUInt16LE(N.length, 28); e.writeUInt32LE(o, 42); parts.push(h, N, d); cd.push(e, N); o += 30 + N.length + d.length; } const c = Buffer.concat(cd), f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(F.length, 8); f.writeUInt16LE(F.length, 10); f.writeUInt32LE(c.length, 12); f.writeUInt32LE(o, 16); return Buffer.concat(parts.concat(c, f)); }
test('RG-120 : le tableau d’un document Word se lit, cellules fusionnées comprises', async () => {
  const c = (t, n) => '<w:tc><w:tcPr>' + (n ? '<w:gridSpan w:val="' + n + '"/>' : '') + '</w:tcPr><w:p><w:r><w:t>' + t + '</w:t></w:r></w:p></w:tc>', l = (...x) => '<w:tr>' + x.join('') + '</w:tr>';
  const F = await T.lireClasseur(ab(zip([['word/document.xml', '<w:document><w:body><w:p><w:r><w:t>Budget 2027</w:t></w:r></w:p><w:tbl>' + l(c('Compte'), c('Libellé'), c('Voté 2027'), c('Réalisé 2027')) + l(c('Fonctionnement', 4)) + l(c('60612'), c('Eau &amp; gaz'), c('12 000,00'), c('9 000,00')) + l(c('6411'), c('Personnel'), c('98 000,00'), c('80 000,00')) + l(c('7067'), c('Cantine'), c('15 000,00'), c('12 000,00')) + '</w:tbl></w:body></w:document>']])), 'b.docx', C);
  assert.deepEqual(F[0].lignes[1], ['Fonctionnement', '', '', '']); assert.equal(F[0].lignes[2][1], 'Eau & gaz'); const ex = importer(F, 'b.docx'); assert.equal(vo(ex, 'D', 'f'), 110000); assert.equal(vo(ex, 'R', 'f'), 15000);
  await assert.rejects(T.lireClasseur(ab(zip([['word/document.xml', '<w:document/>']])), 'b.docx', C), /pas de tableau/);
});
test('RG-123 : ce qui n’est pas un tableau est nommé, avec le geste suivant', async () => {
  const cas = [[Buffer.from('ffd8ffe000104a46494600010100', 'hex'), /image/], [Buffer.from('89504e470d0a1a0a0000', 'hex'), /image/], [Buffer.from('526172211a0700cf90', 'hex'), /archive/], [Buffer.from('From: a@exemple.fr\nSubject: budget\nContent-Type: text/plain\n\nBonjour'), /courriel/], [Buffer.from('{"url": "https://exemple.fr", "doc_id": "x"}'), /Google Sheets/], [Buffer.from('[InternetShortcut]\nURL=https://exemple.fr'), /raccourci/], [zip([['Index/Document.iwa', 'x']]), /Numbers/], [Buffer.from([1, 2, 3, 4, 5, 6, 7, 1, 2, 3, 4, 5, 6, 7, 1, 2, 3]), /format n’est pas connu/]];
  for (const [b, r] of cas) await assert.rejects(T.lireClasseur(ab(b), 'x', C), e => r.test(e.message), String(r));
});
test('RG-122 : le nom de la collectivité, au-dessus du tableau et bien écrit', () => {
  const d = l => T.nommerDessus([{ lignes: [[l]] }]); assert.equal(d('COMMUNE DE VALMORIN-SUR-TEST - BUDGET 2027'), 'Commune de Valmorin-sur-Test'); assert.equal(d('VILLE DE VALMORIN - BUDGET ANNEXE ASSAINISSEMENT 2027'), 'Ville de Valmorin, budget assainissement'); assert.equal(d('Dépenses de la commune'), ''); assert.equal(d('Mairie de Valmorin   Budget primitif 2027'), 'Mairie de Valmorin');
  assert.equal(T.nomPropre('Ville de VALMORIN - Budget EAU'), 'Ville de Valmorin, budget eau'); assert.equal(T.nomPropre('CC DES TROIS RIVIERES'), 'CC des Trois Rivieres'); assert.equal(T.nomPropre('VALMORIN - SPANC'), 'Valmorin, SPANC'); assert.equal(T.nomPropre('Valmorin'), 'Valmorin'); assert.equal(T.nomPropre('Budget principal'), '', 'ce n’est pas le nom d’une collectivité'); assert.equal(T.nomPropre('BUDGET PRINCIPAL - VILLE DE VALMORIN'), 'Ville de Valmorin'); assert.equal(T.nomPropre('Budget annexe eau'), 'Budget annexe eau');
});
test('RG-121 : l’engagé et le payé s’ajoutent au budget voté, sans rien répartir à l’aveugle', () => {
  const L = (nat, sens, o) => Object.assign({ nat, sens, sec: 'fonctionnement', div: '', svc: '', vo: 0, en: 0, re: 0 }, o);
  const st = { lignes: [L('60612', 'D', { vo: 1000 }), L('6232', 'D', { vo: 300, div: '30' }), L('6232', 'D', { vo: 200, div: '40' }), L('7067', 'R', { vo: 900 })] }, ex = { lignes: [L('60612', 'D', { en: 700, re: 600 }), L('6232', 'D', { re: 250 }), L('6262', 'D', { re: 50 }), L('7067', 'R', { re: 800 })] };
  const m = C.verserExecution(st, ex); assert.equal(m.servies, 2); assert.equal(m.seules, 2); assert.equal(m.lignes.length, 6); assert.equal(m.lignes.reduce((a, l) => a + l.re, 0), 1700); assert.equal(m.lignes.reduce((a, l) => a + l.vo, 0), 2400); assert.equal(st.lignes[0].re, 0, 'le budget ouvert n’est pas modifié'); assert.equal(C.verserExecution(st, { lignes: [L('6232', 'D', { re: 250, div: '40' })] }).lignes[2].re, 250);
});
