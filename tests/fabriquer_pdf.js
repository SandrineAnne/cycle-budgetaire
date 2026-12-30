/* Fabrique de petits PDF pour les essais : la maquette officielle d'une commune inventée, et des états imprimés. Aucun vrai document. */
'use strict';
const zlib = require('node:zlib');
/* un PDF minimal : police à chasse fixe (600), texte placé au point près ; « serre » compresse les pages comme le font les logiciels */
function pdf(pages, o) {
  o = o || {}; const obj = [], win = s => Buffer.from([...s].map(c => ({ '’': 0x92, '–': 0x96, '€': 0x80, 'œ': 0x9c })[c] || c.charCodeAt(0))), aj = b => { obj.push(Buffer.isBuffer(b) ? b : Buffer.from(b, 'latin1')); return obj.length; };
  aj('<< /Type /Catalog /Pages 2 0 R >>'); aj('x'); aj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding /FirstChar 32 /LastChar 255 /Widths [' + Array(224).fill(600).join(' ') + '] >>');
  const im = o.image ? aj(Buffer.concat([Buffer.from('<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /BitsPerComponent 8 /ColorSpace /DeviceGray /Length 1 >>\nstream\n'), Buffer.from([0]), Buffer.from('\nendstream')])) : 0, K = [];
  for (const p of pages) {
    const ech = s => Buffer.from([...win(s)].flatMap(b => [40, 41, 92].includes(b) ? [92, b] : [b])); let s = Buffer.concat(p.flatMap(([x, y, t, droite]) => [Buffer.from('BT /F1 8 Tf 1 0 0 1 ' + (droite ? x - t.length * 4.8 : x).toFixed(2) + ' ' + y + ' Tm ('), ech(t), Buffer.from(') Tj ET\n')])); if (im) s = Buffer.concat([s, Buffer.from('q 595 0 0 842 0 0 cm /Im1 Do Q\n')]);
    const z = o.serre ? zlib.deflateSync(s) : s, c = aj(Buffer.concat([Buffer.from('<< /Length ' + z.length + (o.serre ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n'), z, Buffer.from('\nendstream')]));
    K.push(aj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >>' + (im ? ' /XObject << /Im1 ' + im + ' 0 R >>' : '') + ' >> /Contents ' + c + ' 0 R >>'));
  }
  obj[1] = Buffer.from('<< /Type /Pages /Count ' + K.length + ' /Kids [' + K.map(k => k + ' 0 R').join(' ') + '] >>'); const enc = o.verrou ? aj('<< /Filter /Standard /V 1 /R 2 /P -4 /O (' + 'x'.repeat(32) + ') /U (' + 'y'.repeat(32) + ') >>') : 0;
  let b = Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1'); const pos = []; obj.forEach((x, i) => { pos.push(b.length); b = Buffer.concat([b, Buffer.from((i + 1) + ' 0 obj\n'), x, Buffer.from('\nendobj\n')]); });
  const x0 = b.length; return Buffer.concat([b, Buffer.from('xref\n0 ' + (obj.length + 1) + '\n0000000000 65535 f \n' + pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (obj.length + 1) + ' /Root 1 0 R' + (enc ? ' /Encrypt ' + enc + ' 0 R' : '') + ' >>\nstartxref\n' + x0 + '\n%%EOF\n')]);
}
const ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), eu = v => v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
/* la maquette officielle, réduite : quatre pages « III – Vote du budget », détail par article */
const VOTE = {
  A2: ['SECTION DE FONCTIONNEMENT – DETAIL DES DEPENSES', [['011', 'Charges à caractère général', 42000], ['60612', 'Energie, électricité', 18000], ['6156', 'Maintenance', 9000], ['6232', 'Fêtes et cérémonies', 15000], ['012', 'Charges de personnel', 96000], ['6411', 'Personnel titulaire', 96000], ['023', 'Virement à la section d’investissement', 12000]], 150000, ['D', '002', 0]],
  A3: ['SECTION DE FONCTIONNEMENT – DETAIL DES RECETTES', [['70', 'Produits des services', 21000], ['70671', 'Cantine et garderie', 21000], ['731', 'Fiscalité locale', 104000], ['73111', 'Impôts directs locaux', 104000]], 125000, ['R', '002', 25000]],
  B1: ['SECTION D’INVESTISSEMENT – DETAIL DES DEPENSES', [['16', 'Emprunts et dettes assimilées', 11000], ['1641', 'Emprunts en euros', 11000], ['21', 'Immobilisations corporelles', 19000], ['2188', 'Autres immobilisations', 19000]], 30000, ['D', '001', 0]],
  B2: ['SECTION D’INVESTISSEMENT – DETAIL DES RECETTES', [['13', 'Subventions d’investissement', 18000], ['1321', 'Etat et établissements nationaux', 18000], ['021', 'Virement de la section de fonctionnement', 12000]], 30000, ['R', '001', 0]]
};
const maquette = V => Object.entries(V).map(([code, [titre, L, total, rep]]) => { let y = 820; const H = [[60, y, 'COMMUNE DE VALMORIN-SUR-TEST - BUDGET PRINCIPAL - BP - 2027'], [40, y -= 30, 'III – VOTE DU BUDGET'], [540, y, 'III'], [40, y -= 13, titre], [540, y, code], [40, y -= 25, 'Chap / art'], [110, y, 'Libellé'], [350, y, 'Pour mémoire', 1], [455, y, 'Propositions', 1], [555, y, 'VOTE', 1], [350, y -= 10, 'budget précédent', 1], [455, y, 'nouvelles', 1]];
  for (const [c, l, v] of L) H.push([40, y -= 13, c], [110, y, l], [350, y, eu(v * .9), 1], [455, y, eu(v), 1], [555, y, eu(v), 1]);
  H.push([40, y -= 18, 'TOTAL'], [350, y, eu(total * .9), 1], [455, y, eu(total), 1], [555, y, eu(total), 1]); if (rep[2]) H.push([200, y -= 20, rep[0] + ' ' + rep[1] + ' RESULTAT REPORTE OU ANTICIPE'], [555, y, eu(rep[2]), 1]); return H; });
module.exports = { pdf, maquette, VOTE, eu, ab };
