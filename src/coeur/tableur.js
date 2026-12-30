/* ==========================================================================
   Lire n'importe quel tableur de budget. Règles RG-81 à RG-86 de SPEC.md.
   1. Le format est reconnu à son contenu, jamais à son extension.
   2. Les colonnes sont reconnues feuille par feuille ; ce qui est ambigu est dit.
   3. Aucun montant illisible ne passe en silence, aucun sous-total n'est compté deux fois.
   4. Les totaux du fichier servent de preuve : on les compare à la somme des lignes gardées.
   Sans interface, sans réseau.
   ========================================================================== */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Tableur = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MAX = 220 * 1024 * 1024, LIGNES_MAX = 60000, COL_MAX = 400;
  const sa = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');
  const cle = t => sa(t).replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();
  const vide = v => v == null || v === '' || (typeof v === 'string' && !v.trim());
  const ILLISIBLE = '#CALC!';                                              // formule dont le résultat n'a pas été enregistré

  /* ---------- outils XML et HTML ---------- */
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', euro: '€', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', ugrave: 'ù', icirc: 'î', iuml: 'ï', oelig: 'œ', Eacute: 'É', Egrave: 'È', Ecirc: 'Ê', Agrave: 'À', Ccedil: 'Ç', Ocirc: 'Ô', deg: '°', rsquo: '’', lsquo: '‘', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…' };
  const point = n => { try { return String.fromCodePoint(n); } catch (e) { return ''; } };   // code invalide : caractère retiré
  const texteXml = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? point(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] != null ? ENT[e] : m));
  const attr = (a, n) => { const m = new RegExp('(?:^|\\s)(?:[\\w-]+:)?' + n + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i').exec(a || ''); return m ? texteXml(m[2] != null ? m[2] : m[3]) : null; };
  const sansPrefixe = x => /<[A-Za-z_][\w.-]*:(?:worksheet|sst|workbook|Workbook)\b/.test(x) ? x.replace(/<(\/?)[A-Za-z_][\w.-]*:/g, '<$1') : x;
  const rogner = L => { for (const l of L) { let k = l.length; while (k && vide(l[k - 1])) k--; l.length = k; } let n = L.length; while (n && !L[n - 1].length) n--; L.length = n; return L; };
  const tasser = L => { for (let i = 0; i < L.length; i++) { const l = L[i] || (L[i] = []); for (let j = 0; j < l.length; j++) if (l[j] == null) l[j] = ''; } return rogner(L); };

  /* ---------- Excel .xlsx et .xlsm ---------- */
  const texteSi = x => { let t = ''; x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').replace(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g, (m, v) => { t += v == null ? '' : texteXml(v); return m; }); return t.replace(/_x([0-9A-F]{4})_/g, (m, h) => { const c = parseInt(h, 16); return c === 13 ? '' : point(c); }); };
  const numCol = r => { let n = 0; for (const c of r) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  function feuilleXlsx(xml, partages) {
    const L = [];
    xml.replace(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g, (m, a, corps) => {
      const r = Number(attr(a, 'r')); const i = r ? r - 1 : L.length; if (corps == null || i >= 1048576) return m;
      const l = [];
      corps.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (m2, b, v) => {
        const ref = /^[A-Z]+/.exec(attr(b, 'r') || ''), t = attr(b, 't'), j = ref ? numCol(ref[0]) : l.length; if (j >= COL_MAX) return m2;
        let x = '';
        if (v != null) {
          const vv = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(v), brut = vv ? texteXml(vv[1]) : null;
          if (t === 's') x = brut != null ? (partages[Number(brut)] || '') : '';
          else if (t === 'inlineStr') x = texteSi(v);
          else if (t === 'str') x = brut || '';
          else if (t === 'e') x = brut || '#ERREUR';
          else if (t === 'b') x = brut === '1' ? 'VRAI' : 'FAUX';
          else if (t === 'd') x = brut || '';
          else if (brut != null && brut !== '') { x = Number(brut); if (!Number.isFinite(x)) x = brut; }
          else if (/<f\b/.test(v)) x = ILLISIBLE;
        }
        l[j] = x; return m2;
      });
      if (l.some(x => !vide(x)) && i < LIGNES_MAX * 4) L[i] = l; return m;
    });
    return tasser(L);
  }
  async function lireXlsx(z) {
    const partages = [], ss = sansPrefixe((await z.lire('xl/sharedStrings.xml')) || '');
    ss.replace(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g, (m, x) => { partages.push(x == null ? '' : texteSi(x)); return m; });
    const wb = sansPrefixe(await z.lire('xl/workbook.xml')), rels = (await z.lire('xl/_rels/workbook.xml.rels')) || '', cible = {};
    rels.replace(/<(?:\w+:)?Relationship\b([^>]*?)\/?>/g, (m, a) => { const id = attr(a, 'Id'), t = attr(a, 'Target'); if (id && t) cible[id] = t[0] === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); return m; });
    const F = []; wb.replace(/<sheet\b([^>]*?)\/?>/g, (m, a) => { const id = /(?:^|\s)\w+:id="([^"]+)"/.exec(a); if (id && cible[id[1]] && z.noms.includes(cible[id[1]])) F.push({ nom: attr(a, 'name') || '', cachee: /hidden/i.test(attr(a, 'state') || ''), c: cible[id[1]] }); return m; });
    if (!F.length) z.noms.filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort().forEach((c, i) => F.push({ nom: 'Feuille ' + (i + 1), c }));
    const R = []; for (const f of F) { const x = await z.lire(f.c); if (x && /<(?:\w+:)?worksheet\b/.test(x)) R.push({ nom: f.nom, cachee: f.cachee, lignes: feuilleXlsx(sansPrefixe(x), partages) }); }
    return R;
  }
  /* ---------- LibreOffice et OpenOffice .ods ---------- */
  function lireOds(xml) {
    const R = [];
    xml.replace(/<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g, (m, a, corps) => {
      const L = [];
      corps.replace(/<office:annotation\b[\s\S]*?<\/office:annotation>/g, '').replace(/<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g, (m2, b, c) => {
        const rep = Number(attr(b, 'number-rows-repeated')) || 1, l = [];
        (c || '').replace(/<table:(?:covered-)?table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g, (m3, d, v) => {
          const n = Math.min(Number(attr(d, 'number-columns-repeated')) || 1, COL_MAX), t = attr(d, 'value-type'); let x = '';
          if (/^(float|currency|percentage)$/.test(t || '')) { x = Number(attr(d, 'value')); if (!Number.isFinite(x)) x = ''; }
          else if (v) { const p = []; v.replace(/<text:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:p>)/g, (q, y) => { p.push(texteXml((y || '').replace(/<text:s\b[^>]*\/>/g, ' ').replace(/<[^>]+>/g, ''))); return q; }); x = p.join('\n'); }
          for (let k = 0; k < n && l.length < COL_MAX; k++) l.push(x); return m3;
        });
        const plein = l.some(x => !vide(x)); for (let k = 0; k < (plein ? Math.min(rep, 2000) : Math.min(rep, 50)) && L.length < LIGNES_MAX * 4; k++) L.push(l.slice()); return m2;
      });
      R.push({ nom: attr(a, 'name') || '', lignes: rogner(L) }); return m;
    });
    return R;
  }
  /* ---------- page HTML ou XML 2003 enregistrés en « .xls » par un logiciel ---------- */
  function lireHtml(t) {
    const R = [];
    const tables = t.match(/<table\b[\s\S]*?<\/table>/gi) || [t];
    tables.forEach((tb, k) => {
      const L = []; tb.replace(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/table>|$)/gi, (m, c) => {
        const l = []; c.replace(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<t[dh]\b|<\/tr>|$)/gi, (m2, a, v) => {
          const n = attr(a, 'num'), x = n && Number.isFinite(Number(n)) ? Number(n) : texteXml(v.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
          l.push(x); for (let q = 1; q < Math.min(Number(attr(a, 'colspan')) || 1, 50); q++) l.push(''); return m2;
        }); L.push(l); return m;
      }); R.push({ nom: tables.length > 1 ? 'Tableau ' + (k + 1) : '', lignes: rogner(L) });
    });
    return R;
  }
  function lireXml2003(t) {
    const R = []; t = sansPrefixe(t);
    t.replace(/<Worksheet\b([^>]*)>([\s\S]*?)<\/Worksheet>/g, (m, a, corps) => {
      const L = []; corps.replace(/<Row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Row>)/g, (m2, b, c) => {
        const ix = Number(attr(b, 'Index')); if (ix && ix <= LIGNES_MAX * 4) while (L.length < ix - 1) L.push([]);
        const l = []; (c || '').replace(/<Cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Cell>)/g, (m3, d, v) => {
          const jx = Number(attr(d, 'Index')); if (jx && jx < COL_MAX) while (l.length < jx - 1) l.push('');
          const dt = /<Data\b([^>]*)>([\s\S]*?)<\/Data>/.exec(v || ''), x = dt ? texteXml(dt[2].replace(/<[^>]+>/g, '')) : '';
          l.push(dt && attr(dt[1], 'Type') === 'Number' && x !== '' ? Number(x) : x); for (let q = Math.min(Number(attr(d, 'MergeAcross')) || 0, 50); q > 0; q--) l.push(''); return m3;
        }); L.push(l); return m2;
      }); R.push({ nom: attr(a, 'Name') || '', lignes: rogner(L) }); return m;
    });
    return R;
  }
  /* ---------- ancien Excel .xls (97-2003, et Excel 95) ---------- */
  function lireOle(buf) {
    const d = new DataView(buf), u = new Uint8Array(buf), S = 1 << d.getUint16(30, true), mS = 1 << d.getUint16(32, true), FIN = 0xFFFFFFFC, max = Math.ceil(u.length / S);
    if (S !== 512 && S !== 4096) throw new Error('Ce fichier Excel est endommagé.');
    const off = s => (s + 1) * S, difat = [];
    for (let i = 0; i < 109; i++) { const s = d.getUint32(76 + 4 * i, true); if (s < FIN) difat.push(s); }
    for (let s = d.getUint32(68, true), g = 0; s < FIN && g < max; g++) { if (off(s) + S > u.length) break; for (let i = 0; i < S / 4 - 1; i++) { const x = d.getUint32(off(s) + 4 * i, true); if (x < FIN) difat.push(x); } s = d.getUint32(off(s) + S - 4, true); }
    const fat = s => { const b = difat[Math.floor(s / (S / 4))]; const p = b == null ? -1 : off(b) + 4 * (s % (S / 4)); return p < 0 || p + 4 > u.length ? 0xFFFFFFFE : d.getUint32(p, true); };
    const chaine = s => { const P = []; let g = 0; while (s < FIN && g++ < max) { P.push(u.subarray(off(s), off(s) + S)); s = fat(s); } const T = new Uint8Array(P.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of P) { T.set(x, o); o += x.length; } return T; };
    const rep = chaine(d.getUint32(48, true)), rv = new DataView(rep.buffer), E = [];
    for (let p = 0; p + 128 <= rep.length; p += 128) { const n = rv.getUint16(p + 64, true); if (!n) continue; let nom = ''; for (let i = 0; i < n / 2 - 1 && i < 31; i++) nom += String.fromCharCode(rv.getUint16(p + 2 * i, true)); E.push({ nom, type: rep[p + 66], s: rv.getUint32(p + 116, true), t: rv.getUint32(p + 120, true) }); }
    const racine = E.find(e => e.type === 5);
    return { noms: E.map(e => e.nom), lire(nom) {
      const e = E.find(x => x.nom === nom); if (!e) return null;
      if (e.t >= 4096 || !racine) return chaine(e.s).slice(0, e.t);
      const mini = chaine(racine.s), mf = chaine(d.getUint32(60, true)), mv = new DataView(mf.buffer), T = new Uint8Array(e.t); let s = e.s, o = 0;
      while (s < FIN && o < e.t) { T.set(mini.subarray(s * mS, s * mS + Math.min(mS, e.t - o)), o); o += mS; if (4 * s + 4 > mf.length) break; s = mv.getUint32(4 * s, true); }
      return T;
    } };
  }
  function lireBiff(u) {
    const d = new DataView(u.buffer, u.byteOffset, u.byteLength), cp = new TextDecoder('windows-1252'), feuilles = [], partages = []; let v8 = true;
    const enr = function* (p) { while (p + 4 <= u.length) { const t = d.getUint16(p, true), n = d.getUint16(p + 2, true); yield { t, p: p + 4, n }; p += 4 + n; } };
    const chaine = (p, n, large) => { let s = ''; if (large) for (let i = 0; i < n && p + 2 * i + 1 < u.length; i++) s += String.fromCharCode(d.getUint16(p + 2 * i, true)); else for (let i = 0; i < n && p + i < u.length; i++) s += String.fromCharCode(u[p + i]); return s; };
    const rk = x => { let v; if (x & 2) v = x >> 2; else { const b = new DataView(new ArrayBuffer(8)); b.setInt32(4, x & ~3, true); v = b.getFloat64(0, true); } return x & 1 ? v / 100 : v; };
    let sst = null;
    for (const e of enr(0)) {
      if (e.t === 0x0809 && e.p === 4) v8 = d.getUint16(e.p, true) >= 0x0600;
      else if (e.t === 0x002F) throw new Error('Ce classeur est protégé par un mot de passe. L’ouvrir dans Excel, retirer le mot de passe, l’enregistrer, puis recommencer.');
      else if (e.t === 0x0085) { const c = u[e.p + 6]; feuilles.push({ pos: d.getUint32(e.p, true), cachee: (u[e.p + 4] & 3) > 0, type: u[e.p + 5], nom: v8 ? chaine(e.p + 8, c, u[e.p + 7] & 1) : cp.decode(u.subarray(e.p + 7, e.p + 7 + c)) }); }
      else if (e.t === 0x00FC) sst = [e]; else if (e.t === 0x003C && sst && sst.ouvert !== false) sst.push(e); else if (e.t === 0x000A) break; else if (sst) sst.ouvert = false;
    }
    if (sst) {                                                             // les textes partagés débordent d'un enregistrement à l'autre, avec un nouvel octet de codage
      let k = 0, p = sst[0].p + 8, fin = sst[0].p + sst[0].n; const total = d.getUint32(sst[0].p + 4, true);
      const suite = () => { k++; if (k >= sst.length) return false; p = sst[k].p; fin = sst[k].p + sst[k].n; return true; };
      const sauter = n => { while (n > 0) { const r = Math.min(n, fin - p); p += r; n -= r; if (n > 0 && !suite()) return; } };
      for (let i = 0; i < total; i++) {
        if (p >= fin && !suite()) break;
        let n = d.getUint16(p, true), f = u[p + 2], rich = 0, ext = 0, s = ''; p += 3;
        if (f & 8) { rich = d.getUint16(p, true); p += 2; } if (f & 4) { ext = d.getUint32(p, true); p += 4; }
        while (n > 0) { const w = f & 1 ? 2 : 1, q = Math.min(n, Math.floor((fin - p) / w)); s += chaine(p, q, f & 1); p += q * w; n -= q; if (n > 0) { if (!suite()) break; f = u[p]; p++; } }
        sauter(4 * rich + ext); partages.push(s);
      }
    }
    return feuilles.filter(f => f.type === 0).map(f => {
      const L = []; let attente = null, prof = 0; const poser = (i, j, x) => { if (j < COL_MAX) (L[i] = L[i] || [])[j] = x; };
      for (const e of enr(f.pos)) {
        if (e.t === 0x0809) { prof++; continue; } if (e.t === 0x000A) { if (--prof <= 0) break; continue; } if (prof > 1) continue;   // graphiques incorporés
        const i = e.n >= 4 ? d.getUint16(e.p, true) : 0, j = e.n >= 4 ? d.getUint16(e.p + 2, true) : 0;
        if (e.t === 0x00FD) poser(i, j, partages[d.getUint32(e.p + 6, true)] || '');
        else if (e.t === 0x0203) poser(i, j, d.getFloat64(e.p + 6, true));
        else if (e.t === 0x027E) poser(i, j, rk(d.getInt32(e.p + 6, true)));
        else if (e.t === 0x00BD) { for (let q = 0; 4 + 6 * q + 6 <= e.n - 2; q++) poser(i, j + q, rk(d.getInt32(e.p + 6 + 6 * q, true))); }
        else if (e.t === 0x0204 || e.t === 0x00D6) { const c = d.getUint16(e.p + 6, true); poser(i, j, v8 ? chaine(e.p + 9, c, u[e.p + 8] & 1) : cp.decode(u.subarray(e.p + 8, e.p + 8 + c))); }
        else if (e.t === 0x0205) poser(i, j, u[e.p + 7] ? '#ERREUR' : u[e.p + 6] ? 'VRAI' : 'FAUX');
        else if (e.t === 0x0006) { if (d.getUint16(e.p + 12, true) !== 0xFFFF) poser(i, j, d.getFloat64(e.p + 6, true)); else { const c = u[e.p + 6]; attente = c === 0 ? [i, j] : null; if (c === 1) poser(i, j, u[e.p + 8] ? 'VRAI' : 'FAUX'); if (c === 2) poser(i, j, '#ERREUR'); } }
        else if (e.t === 0x0207 && attente) { const c = d.getUint16(e.p, true); poser(attente[0], attente[1], v8 ? chaine(e.p + 3, c, u[e.p + 2] & 1) : cp.decode(u.subarray(e.p + 2, e.p + 2 + c))); attente = null; }
      }
      return { nom: f.nom, cachee: f.cachee, lignes: tasser(L) };
    });
  }

  /* ---------- RG-81 : le format se lit dans le contenu ---------- */
  const CP850 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';
  function decoder(u) {
    if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(u);
    if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder('utf-16be').decode(u);
    let z = 0; const n = Math.min(u.length, 400); for (let i = 1; i < n; i += 2) if (!u[i]) z++; if (n > 20 && z > n * .35) return new TextDecoder('utf-16le').decode(u);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) {
      let dos = 0, win = 0; for (let i = 1; i < Math.min(u.length, 200000); i++) { const c = u[i], a = u[i - 1] | 32; if (a < 97 || a > 122) continue; if (c === 0x82 || c === 0x8A || c === 0x85 || c === 0x88 || c === 0x87) dos++; else if (c === 0xE9 || c === 0xE8 || c === 0xE0 || c === 0xEA || c === 0xE7) win++; }
      if (dos > 2 && dos > win) { let s = ''; for (let i = 0; i < u.length; i++) s += u[i] < 128 ? String.fromCharCode(u[i]) : CP850[u[i] - 128] || ' '; return s; }   // vieux logiciels : codage du DOS
      return new TextDecoder('windows-1252').decode(u); }   // les logiciels Windows écrivent encore en ANSI
  }
  /* le budget transmis à la préfecture (TotEM) : mis dans les colonnes du schéma national, puis lu comme un tableau (RG-101) */
  const NATDEC = { '01': 'budget primitif', '02': 'décision modificative', '03': 'budget supplémentaire', '09': 'compte administratif', '10': 'compte financier unique' };
  function lireBudgetXML(x) {
    if (/<!DOCTYPE|<!ENTITY/i.test(x)) throw new Error('Fichier XML refusé (déclarations interdites).');
    if (/<\w+:(?:LigneBudget|BlocBudget)\b/.test(x)) x = x.replace(/<(\/?)\w+:(?=[A-Z])/g, '<$1');
    const v = (b, n) => { const m = new RegExp('<' + n + '\\b[^>]*?\\bV\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(b); return m ? texteXml(m[1] != null ? m[1] : m[2]).trim() : ''; }, nb = s => s === '' ? '' : Number(s.replace(',', '.'));
    const T = ['BGT_NATDEC', 'BGT_ANNEE', 'BGT_NOM', 'BGT_CONTNAT', 'BGT_NATURE', 'BGT_FONCTION', 'BGT_OPERATION', 'BGT_SECTION', 'BGT_OPBUDG', 'BGT_CODRD', 'BGT_MTREAL', 'BGT_MTBUDGPREC', 'BGT_MTRARPREC', 'BGT_MTPROPNOUV', 'BGT_MTPREV', 'BGT_CREDOUV', 'BGT_MTRAR3112'], L = [T];
    const coll = v(x, 'LibelleColl'), blocs = x.match(/<Budget\b(?![\w-])[^>]*>[\s\S]*?<\/Budget>/g) || [x]; let nomen = '';
    blocs.forEach(B => { const tete = B.slice(0, Math.max(0, B.search(/<LigneBudget\b/))) || B, an = v(tete, 'Exer') || v(x.slice(0, 20000), 'Exer'), doc = v(tete, 'NatDec'), num = v(tete, 'NumDec'), nom = v(tete, 'LibelleEtab') || coll; nomen = nomen || v(tete, 'Nomenclature');
      B.replace(/<LigneBudget\b([^>]*)>([\s\S]*?)<\/LigneBudget>/g, (m, at, b) => { const nat = v(b, 'Nature'); if (!nat || /\bcalculated\s*=\s*["']true/.test(at)) return m;   // TotEM ajoute ses propres totaux dans un CFU : des lignes « calculées », à ne pas compter deux fois
        const ch = v(b, 'ContNat'), sup = c => { const q = new RegExp('<MtSup\\b[^>]*Code="' + c + '"[^>]*\\bV="([^"]*)"').exec(b); return q ? q[1] : ''; };
        L.push([(NATDEC[doc.padStart(2, '0')] || doc) + (num && +num ? ' n° ' + num : ''), an, nom, ch, nat, v(b, 'Fonction'), v(b, 'Operation'), /^[1-7]\d{2}/.test(nat) ? '' : nat || ch ? { 1: 'investissement' }[+/^(?:001|02[014]|04[01]|1\d|2\d|45\w*|481)$/.test(nat || ch)] || 'fonctionnement' : '', v(b, 'OpBudg') === '1' || v(b, 'OpBudg') === 'true' ? 'ordre' : 'réel', v(b, 'CodRD') === 'R' ? 'recette' : 'dépense', nb(v(b, 'MtReal')), nb(v(b, 'MtBudgPrec')), nb(v(b, 'MtRARPrec') || sup('RARPrec')), nb(v(b, 'MtPropNouv')), nb(v(b, 'MtPrev')), nb(v(b, 'CredOuv')), nb(v(b, 'MtRAR3112'))]); return m; }); });
    return [{ nom: '', lignes: L, xml: { nomenclature: nomen, collectivite: coll, tete: x.slice(0, Math.min(60000, Math.max(0, x.search(/<LigneBudget\b/)))) } }];
  }
  const lecteurPDF = () => { const P = typeof module === 'object' && module.exports ? require('./pdf.js') : (typeof self !== 'undefined' ? self : this).LirePDF; if (!P) throw new Error('Lecteur de PDF absent.'); return P; };
  /* tableaux d'un document Word : une cellule par case, les cellules fusionnées gardent leur place */
  function lireDocx(x) {
    const T = [...x.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)].map(m => [...m[0].matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map(r => { const L = []; for (const c of r[0].matchAll(/<w:tc[ >][\s\S]*?<\/w:tc>/g)) { const n = /<w:gridSpan w:val="(\d+)"/.exec(c[0]), s = [...c[0].matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map(p => [...p[0].matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:(tab|br)\/>/g)].map(z => z[1] != null ? z[1] : ' ').join('')).join(' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim(); L.push(s); for (let k = 1; k < (n ? +n[1] : 1); k++) L.push(''); } return L; })).filter(L => L.length > 1);
    return T.map((L, i) => ({ nom: T.length > 1 ? 'Tableau ' + (i + 1) : '', lignes: L }));
  }
  /* RG-123 : ce que le fichier est, quand ce n'est pas un tableau ; et quoi faire */
  function reconnaitre(u, nom) {
    const h = [...u.subarray(0, 12)].map(x => x.toString(16).padStart(2, '0')).join(''), a = new TextDecoder('latin1').decode(u.subarray(0, 4000)), dit = (m, aide) => Object.assign(new Error(m), { aide });
    if (/^(?:ffd8ff|89504e47|47494638|49492a00|4d4d002a|424d)/.test(h) || /^.{4}ftyp(?:heic|heix|mif1|avif)/s.test(a) || /^RIFF.{4}WEBP/s.test(a)) return dit('C’est une image : ses chiffres ne peuvent pas être lus.', 'image');
    if (/^(?:526172211a07|377abcaf271c|1f8b)/.test(h)) return dit('C’est une archive compressée. L’ouvrir, puis déposer ici le fichier qu’elle contient.');
    if (/^(?:Received|Return-Path|From|Delivered-To|X-[\w-]+|MIME-Version|Date|Subject|Message-ID):\s/im.test(a.slice(0, 600)) && /content-type:/i.test(a)) return dit('C’est un courriel. Enregistrer sa pièce jointe, puis la déposer ici.');
    if (/^\s*\{[\s\S]*"(?:url|doc_id|resource_id)"/.test(a) || /\.(?:gsheet|gdoc)$/i.test(nom || '')) return dit('C’est un raccourci vers Google Sheets, pas le tableau. Dans Google Sheets : Fichier, Télécharger, Microsoft Excel.');
    if (/^\[InternetShortcut\]/i.test(a) || /^4c0000000114/.test(h)) return dit('C’est un raccourci, pas le fichier. Ouvrir le dossier où il se trouve, puis déposer l’original.');
    if (/^\{\\rtf/.test(a)) return dit('C’est un document RTF. L’ouvrir dans Word, copier le tableau, puis le coller ici.');
    let n = 0, m = Math.min(u.length, 4000); const utf16 = (u[0] === 0xFF && u[1] === 0xFE) || (u[0] === 0xFE && u[1] === 0xFF); if (!utf16) { let nul = 0; for (let i = 0; i < m; i++) { if (u[i] === 0) nul++; else if (u[i] < 9 || u[i] > 13 && u[i] < 32 && u[i] !== 27 && u[i] !== 26) n++; } if (n > m * .02) return dit('Ce format n’est pas connu de l’outil.'); }
    return null;
  }
  async function lireClasseur(buf, nom, C, dedans, suivi) {
    const u = new Uint8Array(buf); if (!u.length) throw new Error('Le fichier est vide.');
    let R; const faux = reconnaitre(u, nom); if (faux && !(u[0] === 0xD0 || u[0] === 0x50 && u[1] === 0x4B || u[0] === 0x25 && u[1] === 0x50)) throw faux;
    if (u[0] === 0x50 && u[1] === 0x4B) {
      const z = await C.lireZip(buf);
      if (z.noms.some(n => /^Index\/(?:Document|Tables)/.test(n))) throw new Error('C’est un fichier Numbers. Dans Numbers : Fichier, Exporter vers, Excel. Puis déposer ici le fichier obtenu.');
      if (z.noms.includes('xl/workbook.xml')) R = await lireXlsx(z);
      else if (z.noms.includes('xl/workbook.bin')) throw new Error('Classeur binaire (.xlsb) : l’ouvrir dans Excel, puis « Enregistrer sous », « Classeur Excel (.xlsx) ».');
      else if (z.noms.includes('content.xml')) { const x = await z.lire('content.xml'); if (!/<office:spreadsheet\b/.test(x)) throw new Error('Ce fichier LibreOffice n’est pas un tableur.'); R = lireOds(x); }
      else if (z.noms.includes('word/document.xml')) { R = lireDocx(await z.lire('word/document.xml')); if (!R.length) throw new Error('Ce document Word ne contient pas de tableau.'); }
      else {                                                               // une archive de l'open data : le tableau est dedans, souvent avec une notice
        R = []; const F = z.noms.filter(n => /\.(?:csv|txt|tsv|xls|xlsx|xlsm|ods|xml|pdf|docx)$/i.test(n) && !/(?:^|\/)(?:__MACOSX|\.)/.test(n)).slice(0, 30); let raison = null;
        if (!dedans) for (const n of F) { try { const x = await z.lire(n, true), f = await lireClasseur(x.buffer.slice(x.byteOffset, x.byteOffset + x.length), n, C, true); f.forEach(g => R.push(Object.assign(g, { nom: [n.replace(/^.*\//, '').replace(/\.\w+$/, ''), g.nom].filter(Boolean).join(', ') }))); } catch (e) { if (!/\.xml$/i.test(n)) raison = raison || e; } }
        if (!R.length) throw raison || new Error('Cette archive ne contient pas de tableur.');
      }
    } else if (u[0] === 0xD0 && u[1] === 0xCF && u[2] === 0x11 && u[3] === 0xE0) {
      const debut = new TextDecoder('latin1').decode(u.subarray(0, Math.min(u.length, 4e6))).replace(/\0/g, '');
      if (/EncryptedPackage/.test(debut)) throw new Error('Ce classeur est protégé par un mot de passe. L’ouvrir dans Excel, retirer le mot de passe, l’enregistrer, puis recommencer.');
      const o = lireOle(buf), f = o.lire('Workbook') || o.lire('Book'); if (!f) throw new Error(/W\s*o\s*r\s*d\s*D\s*o\s*c\s*u\s*m\s*e\s*n\s*t/.test(debut) ? 'C’est un ancien document Word (.doc). L’enregistrer au format .docx, ou copier son tableau et le coller ici.' : /__substg1/.test(debut) ? 'C’est un courriel Outlook. Enregistrer sa pièce jointe, puis la déposer ici.' : 'Ce fichier n’est pas un classeur Excel.'); R = lireBiff(f);
    } else if (u[0] === 0x25 && u[1] === 0x50 && u[2] === 0x44) {              // RG-117 : un PDF, avec sa preuve
      const P = lecteurPDF(), x = await P.lire(buf, suivi); R = x.feuilles; R.forEach(f => { f.source = { preuve: x.preuve, nom: x.nom, siren: x.siren, vote: x.vote }; }); return R; }
    else {
      const t = decoder(u).replace(/^\ufeff/, ''), tete = t.slice(0, 5000);
      if (/urn:schemas-microsoft-com:office:spreadsheet/.test(tete)) R = lireXml2003(t);
      else if (/<(?:html|table|!doctype html)\b/i.test(tete)) { R = lireHtml(t); if (!R.some(f => f.lignes.length)) throw new Error('C’est une page web, pas un tableau : le lien de téléchargement a sans doute changé. Télécharger le fichier depuis son site, puis recommencer.'); }
      else if (/<(?:\w+:)?LigneBudget\b/.test(t)) R = lireBudgetXML(t);
      else if (/^\s*<\?xml/.test(tete)) throw new Error('Ce fichier XML n’est ni un budget ni un tableur.');
      else R = [{ nom: '', lignes: C.lireCSV(t) }];
    }
    R = R.filter(f => f.lignes.length); if (!R.length) throw new Error('Le fichier est vide.');
    if (R.some(f => f.lignes.length > LIGNES_MAX)) throw new Error('Une feuille dépasse ' + LIGNES_MAX + ' lignes. Exporter une seule année, pour un seul budget.');
    return R;
  }

  /* ---------- RG-82 : un montant, tel qu'on l'écrit ----------
     style : 'fr' (le point sépare les milliers) ou 'en' (la virgule sépare les milliers), décidé feuille par feuille. */
  function styleNombres(textes) {
    let fr = 0, en = 0;
    for (const v of textes) { const t = String(v).replace(/[\s\u00a0\u202f€]/g, ''); if (/^-?\(?\d{1,3}(\.\d{3})*,\d{1,2}\)?-?$/.test(t) || /\.\d{3},\d/.test(t) || /^\d{1,3}(\.\d{3}){2,}$/.test(t)) fr++; if (/,\d{3}\.\d/.test(t) || /^\d{1,3}(,\d{3}){2,}$/.test(t) || /^-?\d+\.\d{1,2}$/.test(t)) en++; }
    return en > fr ? 'en' : 'fr';
  }
  /* rend un nombre, null (case vide) ou NaN (illisible) */
  function montant(v, style) {
    if (v == null || v === '') return null; if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    let t = String(v).replace(/[\s\u00a0\u202f\u2007]/g, '').replace(/[−–—]/g, '-').replace(/^[‘’']/, ''), k = 1; if (t === '') return null; if (/^-?\d{1,3}(?:[?\ufffd]\d{3})+(?:[.,]\d+)?$/.test(t)) t = t.replace(/[?\ufffd]/g, '');   // espace fine perdue à l’enregistrement : « 12?537,75 »
    if (/^k€$|k€$|keur$/i.test(t)) { k = 1e3; t = t.replace(/k(?:€|eur)$/i, ''); } else if (/m€$/i.test(t)) { k = 1e6; t = t.replace(/m€$/i, ''); }
    t = t.replace(/€|eur(?:os?)?$/ig, ''); if (/^-*$/.test(t) || t === '//' || t === '/') return 0;
    let neg = false; if (/^\(.+\)$/.test(t)) { neg = true; t = t.slice(1, -1); } if (/^\d.*-$/.test(t)) { neg = !neg; t = t.slice(0, -1); } if (/^[+-]/.test(t)) { if (t[0] === '-') neg = !neg; t = t.slice(1); }
    if (!/^[\d.,]+$/.test(t) || !/\d/.test(t)) return /^\d+(\.\d+)?e[+-]?\d+$/i.test(t) ? (neg ? -1 : 1) * Number(t) * k : NaN;
    const p = t.lastIndexOf('.'), c = t.lastIndexOf(',');
    if (p >= 0 && c >= 0) t = p > c ? t.replace(/,/g, '') : t.replace(/\./g, '').replace(',', '.');
    else if (c >= 0) t = (style === 'en' && /^\d{1,3}(,\d{3})+$/.test(t)) || /,.*,/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
    else if (p >= 0) { if (/^\d{1,3}(\.\d{3})+$/.test(t) && style !== 'en' || /\..*\./.test(t)) t = t.replace(/\./g, ''); }
    const x = Number(t); return Number.isFinite(x) ? (neg ? -x : x) * k : NaN;
  }

  /* ---------- RG-83 : titres de colonnes ---------- */
  const PIEGE = /%|\b(?:taux|pourcentage|pct|reste|restes|rar|solde|disponibles?|dispo|ecarts?|evolution|variation|ratio|part|par habitant|cumul precedent|tva|date|annule|annulation|ap|ae|autorisations?|niveau|siret|insee|objectid|code postal|rattachee?s?)\b/;
  const AMOUNTS = ['bp', 'dm', 'vo', 'en', 're', 'pr', 'r1', 'rp'];
  /* un titre débarrassé de son habillage : « MONTANT_BUDGET », « Chapitre (Code) », « Mt voté BP (en €) », « BGT_CODRD » */
  const SCDL = { 'bgt codrd': 'sens', 'bgt section': 'section', 'bgt opbudg': 'reel ou ordre', 'bgt ordrepbudg': 'reel ou ordre', 'bgt nature': 'compte', 'bgt contnat': 'chapitre', 'bgt nature label': 'libelle du compte', 'bgt contnat label': 'libelle du chapitre', 'bgt fonction': 'fonction', 'bgt fonction label': 'libelle de la fonction', 'bgt operation': 'operation', 'bgt nom': 'nom du budget', 'bgt annee': 'exercice', 'bgt natdec': 'nature du document', 'bgt siret': 'siret', 'bgt artspe': 'article specialise' };
  const MT_SCDL = { 'bgt mtreal': 'real', 'bgt mtbudgprec': 'prec', 'bgt mtrarprec': 'rarp', 'bgt mtpropnouv': 'prop', 'bgt mtprev': 'prev', 'bgt credouv': 'cred', 'bgt mtrar3112': 'rar' };
  const propre = h => { const s = String(h == null ? '' : h), k = cle(s); if (/^bgt /.test(k)) return SCDL[k] || (MT_SCDL[k] ? '' : k.slice(4)); return s.replace(/_/g, ' ').replace(/^(total[^()]*)\([^)]*\)/i, '$1').replace(/^\s*mnt(?=[a-z])/i, 'montant ').replace(/^\s*cchap/i, 'code chap').replace(/^\s*cd(?=art|nat|chap|fonc)/i, 'code ').replace(/^\s*(libelle|intitule|indicateur|indic|montant|code|lib)(?=(?:budg|fonct|chap|nature|art|type|operation|depense|recette|compte|exerc|prev|vot|real|credit))/i, '$1 ').replace(/^\s*estime\w*/i, 'budget ').replace(/\bbudg(?![\w.À-ÿ])/gi, 'budget').replace(/\b(ca|cfu|bp|bs|dm)\s?([12]\d)(?!\d)/gi, '$1 20$2').replace(/\((?:avec|hors|y compris|sans)[^)]*\)/gi, ' ').replace(/\(\s*(?:statistiques?|codes?|somme|moyenne|cle|(?:en\s+)?(?:€|eur|euros?))\s*\)/gi, ' ').replace(/^\s*mt\.?\s/i, 'montant ').replace(/\b(b|d|c)\.\s?(p|m|s|a)\.(?=\s|$|\+)/gi, '$1$2').replace(/\bbudg\.\s*/gi, 'budget ').replace(/\bimp\.?\s*bud\.?/gi, ' ').replace(/\s+/g, ' ').trim(); };
  const LONGS = [[/^montant signe/, 'MTREAL'], [/^montant du budget precedent/, 'MTBUDGPREC'], [/^montant restant a realiser/, 'MTRARPREC'], [/^montant propositions? nouvelles/, 'MTPROPNOUV'], [/^montant budget vote/, 'MTPREV'], [/^credits? ouverts?/, 'CREDOUV'], [/^montant reste a realiser/, 'MTRAR3112'], [/^numero du compte/, 'CONTNAT'], [/^libelle du compte/, 'CONTNAT_LABEL'], [/^nature/, 'NATURE'], [/^libelle de la nature/, 'NATURE_LABEL'], [/^fonction/, 'FONCTION'], [/^libelle de la fonction/, 'FONCTION_LABEL'], [/operation budgetaire votee/, 'OPERATION'], [/^section/, 'SECTION'], [/^type operation/, 'OPBUDG'], [/^code(?: recette.*)?$/, 'CODRD'], [/^etape/, 'NATDEC'], [/^annee/, 'ANNEE'], [/^code siret/, 'SIRET'], [/^nom de la collectivite/, 'NOM']];
  /* le même schéma national, titres écrits en toutes lettres ; et les titres d'un logiciel qui commencent tous pareil (« bud_section ») */
  function titresNets(L) {
    const K = L.map(cle), T = K.filter(Boolean); if (T.some(k => /^montant signe/.test(k)) && T.some(k => /^etape budgetaire/.test(k))) return L.map((h, j) => { const x = LONGS.find(l => l[0].test(K[j])); return x ? 'BGT_' + x[1] : h; });
    if (T.some(k => /^montant signe/.test(k)) && T.some(k => /^montant budget vote/.test(k))) { L = L.map((h, j) => { const x = LONGS.slice(0, 7).find(l => l[0].test(K[j])); return x ? 'BGT_' + x[1] : h; }); return L; }
    const pre = L.map(h => (/^([a-z]{2,6})_[a-z]/i.exec(String(h == null ? '' : h).trim()) || [])[1]).filter(Boolean), q = pre[0]; if (T.length >= 5 && q && q.toLowerCase() !== 'bgt' && pre.filter(x => x === q).length >= .8 * T.length) return L.map(h => String(h == null ? '' : h).trim().startsWith(q + '_') ? String(h).trim().slice(q.length + 1) : h);
    return L;
  }
  const relatif = h => String(h == null ? '' : h).replace(/\bN\s*\+\s*1\b/gi, 'n plus 1').replace(/\bN\s*[-–]\s*([1-4])\b/gi, 'n moins $1');
  /* la correspondance du cœur, appliquée à des titres débarrassés de leurs pièges */
  const DE_CA = /\b(?:ca|cfu|compte administratif|compte financier|realise|mandate|execute|paye)\b/, an1 = h => { const m = /\b(20\d\d)\b/.exec(h); return m ? +m[1] : null; };
  /* l'exercice : l'année la plus citée dans les titres hors « CA » ; à égalité, celle du titre du tableau, puis celle qui a du réalisé, puis la plus ancienne */
  function exercice(titres, dessus) {
    const f = {}, re = {}, ca = []; titres.forEach(h => { const s = sa(h), y = an1(s); if (!y || PIEGE.test(s)) return; if (/\b(?:ca|cfu|compte administratif|compte financier)\b/.test(s)) { ca.push(y); return; } if (/\bpropos|\bprojet|\bdemand/.test(s)) return; f[y] = (f[y] || 0) + 1; if (DE_CA.test(s)) re[y] = 1; });
    const k = Object.keys(f).map(Number).sort((a, b) => f[b] - f[a] || (dessus === b) - (dessus === a) || (re[b] || 0) - (re[a] || 0) || a - b); return k[0] || dessus || (ca.length ? Math.max(...ca) + 1 : null);
  }
  function correspondance(titres, C, texte, dessus) {
    const N = exercice(titres, dessus);
    // une liste de factures ou de mandats : son montant est du payé, pas du voté
    titres = titres.map(propre); const pieces = titres.some(h => /^(?:date|fournisseurs?|tiers|facture|n facture|no facture|mandat|n mandat|no mandat|numero de mandat|beneficiaire)\b/.test(cle(h))) && !titres.some(h => /\b(?:bp|budget|vote|prevu|credits?|realise|mandate)\b/.test(cle(h)));
    const brut = titres.map(propre);
    const net = brut.map(h => { const s = sa(relatif(h)); if (PIEGE.test(s)) return ''; return s; });
    const vus = {}, noms = net.map(h => h.replace(/\bn moins 1\b/, 'n 1').replace(/\b(?:au|le)\s+\d{1,2}[/.\- ]\d{1,2}[/.\- ](20)?\d\d\b/, ' ').replace(/\b(?:somme|total|montant|cumul)\s+(?:des?|du|d)\s+/, '').replace(/\b(?:votes|votees|votee)\b/, 'vote').replace(/\b(?:realisees|realisee|realises)\b/, 'realise').replace(/\b(?:engagees|engagee|engages)\b/, 'engage').replace(/\b(?:payees?|payes|depense a ce jour|deja depense)\b/, 'paye').replace(/\bmandatees?\b|\bmandates\b/, 'mandate').replace(/\btitrees?\b|\btitres?\b|\bencaissees?\b|\bencaisses?\b|\brecouvre\b/, 'titre'));
    const m = C.proposerCorrespondance(noms.map((h, j) => {
      const s = net[j]; if (/\bn moins [2-4]\b/.test(s)) return ''; const y = an1(s); if (y && N && y !== N) { if (y === N + 1) return DE_CA.test(s) ? '' : 'proposition'; return y === N - 1 && DE_CA.test(s) ? 'realise n 1' : ''; } h = h.replace(/\b20\d\d\b/g, ' ').replace(/\s+/g, ' ').trim(); if (/^(?:ca|cfu|compte administratif|compte financier(?: unique)?)$/.test(cle(h)) && !y) return 'realise n 1'; if (pieces && /\b(?:montant|ttc|total)\b/.test(s)) return 'realise'; if (pieces && /\bmandats?\b|\bfactures?\b/.test(s)) return '';
      if (/\bn plus 1\b/.test(s)) return 'proposition'; if (/\bn moins 1\b/.test(s)) return /\b(ca|realise|mandate|paye|cfu|compte)\b/.test(h) || !/\b(bp|vote|prevu|dm|budget)\b/.test(h) ? 'realise n 1' : '';
      if (/^(cpt|cptes?|n|no|num|numero|art|imput|code|etiquettes de lignes)$/.test(cle(h))) return cle(h) === 'code' || cle(h) === 'n' ? (Object.keys(vus).length ? '' : (vus.c = 1, 'compte')) : 'compte';
      if (/^(quoi|poste|postes|depenses?|recettes?|type de depense|nom|lignes?|ligne budgetaire|rubriques?)$/.test(cle(h)) && j < 3) return 'libelle';
      if (/\bcredits? (?:consommes?|utilises?|depenses?|mandates?)\b/.test(cle(h))) return 'realise'; if (/^total(?: 20\d\d)?$/.test(cle(h))) return h.replace(/total/i, 'total vote');
      if (/\bannee suivante\b/.test(s)) return 'proposition'; if (/^(?:montant |total )?reports?(?: de credits?| sur| budgetaires?| rar)?$/.test(cle(h))) return ''; if (/\bbudget(?:e|es)?$/.test(cle(h)) && /^(?:total|montant|budget)?\s*budgetee?s?$/.test(cle(h))) return 'total vote'; if (/^budget (?:modifie|total|actuel|en cours)$/.test(cle(h))) return 'total vote'; if (/^(?:montant )?realisations?$/.test(cle(h))) return 'realise'; if (/^credits? emis$/.test(cle(h))) return 'realise'; if (/^prevus?$/.test(cle(h)) && titres.some(x => /^(?:bp|budget primitif)\b/.test(cle(x))) && titres.some(x => /^(?:dm|bs|decisions? modif|reports?)\b/.test(cle(x)))) return 'total vote'; if (/^montant (?:de )?(?:la )?(?:depense|recette)s?$/.test(cle(h)) && titres.some(x => /\bbudget (?:primitif|modifie)\b/.test(cle(x)))) return 'realise';
      if (/\bannee precedente\b/.test(s) && !/\b(?:ca|realise|mandate|cfu|compte)\b/.test(h)) return ''; if (/^credouv\b/.test(cle(h))) return 'credits ouverts'; if (/^montants? reels?$/.test(cle(h)) || /\bordonnances?\b/.test(cle(h))) return 'realise';
      if (/^(?:montant )?(?:du |des |de l[ae ] ?)?(?:bp|budget primitif)$/.test(cle(h))) return 'bp';
      if (/^(cumul|a ce jour|depense|consommation|facture|factures)$/.test(cle(h))) return 'realise'; if (/^(credits?|montant|enveloppe|alloue|autorise|ouvert|inscrit|inscriptions?)\b/.test(cle(h)) && !/\d|engage|realise|mandate|titre|paye|emis|consomme|liquide|depense|propos|demand/.test(cle(h))) return 'budget';
      return h;
    }));
    AMOUNTS.forEach(k => { if (m[k] != null && !net[m[k]]) delete m[k]; }); if (N) m.$annee = N; else delete m.$annee;
    // une colonne de montants doit contenir des nombres : « Budget » est parfois le nom du budget
    const faux = texte ? AMOUNTS.filter(k => m[k] != null && texte.has(m[k])).map(k => m[k]) : []; if (faux.length) return correspondance(titres.map((h, j) => faux.includes(j) ? '' : h), C, texte, dessus);
    if (m.en != null && /\bengage\w*\s+(?:et\s+)?non\s+(?:mandat|pay|liquid|sold)/.test(net[m.en])) m.$enPlus = true;   // « engagé non mandaté » s'ajoute au mandaté
    return m;
  }
  const nbChamps = m => Object.keys(m).filter(k => k[0] !== '$').length, aMontant = m => AMOUNTS.some(k => m[k] != null);
  const estNombre = v => typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && /\d/.test(v) && !Number.isNaN(montant(v, 'fr')));
  const ressembleTitre = l => { const p = (l || []).filter(v => !vide(v)); return p.length >= 2 && p.filter(v => estNombre(v) && !/^(19|20)\d\d$/.test(String(v).trim())).length <= p.length * .25; };
  /* deux lignes de titres : celle du dessus s'étend sur les cases vides à sa droite (cellules fusionnées) */
  function reunir(haut, bas) { const R = []; let x = ''; for (let j = 0; j < Math.max(haut.length, bas.length); j++) { if (!vide(haut[j])) x = String(haut[j]); else if (vide(bas[j])) x = ''; const b = vide(bas[j]) ? '' : String(bas[j]); R[j] = vide(haut[j]) && !b ? '' : (x && x !== b ? x + ' ' : '') + b; } return R; }
  const colonnesTexte = (rows, d) => { const R = new Set(), n = [], t = []; for (const r of rows.slice(d, d + 300)) if (r.filter(v => !vide(v)).length > 2) r.forEach((v, j) => { if (vide(v)) return; n[j] = (n[j] || 0) + 1; if (!estNombre(v) && !/^[\s\-–—€]*$/.test(String(v))) t[j] = (t[j] || 0) + 1; }); n.forEach((x, j) => { if (x >= 3 && (t[j] || 0) > x * .5) R.add(j); }); return R; };
  const anneeDessus = t => { const f = {}, q = /(?:(budget|exercice|bp|annee|suivi|budgetaire)\s+(?:primitif\s+|principal\s+)?)?\b(20\d\d)\b/g; let m; while ((m = q.exec(t))) f[m[2]] = (f[m[2]] || 0) + (m[1] ? 5 : 1); const k = Object.keys(f).sort((a, b) => f[b] - f[a] || b - a)[0]; return k ? +k : null; };
  function trouverTitres(rows, C, nom) {
    let best = null;
    for (let i = 0; i < Math.min(rows.length, 80); i++) {
      if (!ressembleTitre(rows[i])) continue; const haut = anneeDessus(rows.slice(Math.max(0, i - 15), i).map(r => r.map(v => sa(v)).join(' ')).join(' ') + ' ' + sa(nom));
      const L0 = titresNets(rows[i]), essais = [{ h: L0, fin: i }]; if (rows[i + 1] && ressembleTitre(rows[i + 1])) { const d = reunir(rows[i], rows[i + 1]); essais.push({ h: d, fin: i + 1, deux: true }); if (rows[i + 2] && ressembleTitre(rows[i + 2])) essais.push({ h: reunir(d, rows[i + 2]), fin: i + 2, deux: true }); }
      for (const e of essais) { const map = correspondance(e.h, C, colonnesTexte(rows, e.fin + 1), haut); const k = e.h.map(h => cle(propre(h))); if (!aMontant(map) && !e.h.some(h => MT_SCDL[cle(h)]) && !(k.some(h => /\bdepenses?\b/.test(h) && !/\brecettes?\b/.test(h)) && k.some(h => /\brecettes?\b/.test(h) && !/\bdepenses?\b/.test(h)))) continue; const s = nbChamps(map) + (map.compte != null ? 1.5 : 0) - (e.deux ? .6 : 0) - i / 1000; if (!best || s > best.s) best = { s, i, fin: e.fin, titres: e.h.map(v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim()), map }; }
    }
    return best;
  }
  const estCompte = v => /^\s*'?[1267]\d{2,7}(?:\.0)?\s*$/.test(String(v == null ? '' : v));
  /* sans titre pour le compte ou le libellé : on regarde ce que contiennent les colonnes */
  const LIBCOMPTE = /^\s*\d{3,8}\s*[-–:]?\s+[^\d\s]/, HORS = /\bfonctions?\b|\brubriques?\b|\boperations?\b|\bprogrammes?\b|\bactions?\b|\bid\b|\bcode postal\b|\bsecteurs?\b|\bservices?\b|\bcontrat\b|\baxe\b/;
  function parContenu(rows, d, map, larg, sauf, K, C) {
    const prises = new Set(AMOUNTS.concat('compte', 'libelle', 'chapitre', 'fonction', 'section', 'sens', 'service').map(k => map[k]).filter(j => j != null).concat([...(sauf || [])])), E = rows.slice(d, d + 400); const note = [];
    for (let j = 0; j < larg; j++) { if (prises.has(j)) continue; const V = E.map(r => r[j]).filter(v => !vide(v)); if (V.length < 3) continue; note.push({ j, c: V.filter(v => estCompte(v) || /^\s*\d{3,7}\s*[-–:]\s*\D/.test(String(v))).length / V.length, t: V.filter(v => typeof v === 'string' && /[a-zà-ÿ]{3}/i.test(v)).length / V.length, n: V.length }); }
    const ensemble = () => { if (map.compte != null || map.libelle == null) return; const V = rows.slice(d, d + 600).map(r => r[map.libelle]).filter(v => !vide(v)); if (V.length > 5 && V.filter(v => LIBCOMPTE.test(String(v))).length >= .3 * V.length && V.filter(v => /^\s*\d{1,8}\s*[-–:]?\s+[^\d\s]/.test(String(v))).length >= .75 * V.length) { map.compte = map.libelle; } };
    ensemble(); if (map.compte == null) { const c = note.filter(x => x.c >= .6 && !(K && HORS.test(K[x.j] || '')) && (!C || E.map(r => r[x.j]).filter(v => estCompte(v) && C.compteConnu(String(v).replace(/\D/g, ''))).length >= .6 * x.c * x.n)).sort((a, b) => b.c - a.c || a.j - b.j)[0]; if (c) { map.compte = c.j; note.splice(note.indexOf(c), 1); } }
    if (map.libelle == null) { const c = note.filter(x => x.t >= .7).sort((a, b) => b.n * b.t - a.n * a.t || a.j - b.j)[0]; if (c) map.libelle = c.j; }
    ensemble(); return map;
  }

  /* ---------- RG-99 : ce que contiennent les colonnes, quel que soit leur titre ---------- */
  const VSENS = /^(?:d|r|dep|rec|depenses?|recettes?|df|rf|di|ri|dr|[dr] [fi])$/, VSEC = /^(?:f|i|fonc|fonct|fct|fonctionnement|exploitation|expl|inv|invest|investissement|section (?:de |d )?(?:fonctionnement|exploitation|investissement)|df|rf|di|ri|[dr] [fi])$/, VORDRE = /^(?:reel(?:le)?s?|ordre|o|n|r|oui|non|os|oi|oe|or|mixtes?|operations? (?:reelles?|d ordre))$/;
  const VDOC = /^(?:bp|bs|dm\d*|ca|cfu|cg|budgets? (?:primiti?fs?|supplementaires?)|decisions? modificatives?(?: n? ?\d+)?|comptes? (?:administratifs?|financiers?(?: uniques?)?|de gestion))\b/;
  const estCode = v => typeof v === 'string' && /^\s*0\d/.test(v) && !/[.,]\d/.test(v), numCompte = v => { const m = /^\s*'?[A-Za-z]?([1267]\d{2,7})(?:\.\d*)?\s*(?:[-–:]\s*\D.*)?$/.exec(String(v == null ? '' : v)); return m ? m[1] : ''; };
  const numChap = v => { const m = /^\s*'?[A-Za-z]?(\d{1,3})(?:\.0*)?\s*(?:[-–:]?\s*[^\d\s].*)?$/.exec(String(v == null ? '' : v)); return m ? m[1] : ''; };
  function profil(rows, d, larg, C) {
    const P = Array.from({ length: larg }, () => ({ n: 0, num: 0, sens: 0, sec: 0, ordre: 0, doc: 0, an: 0, cpt: 0, long: 0, chap: 0, zero: 0, code: 0, vals: new Map() })), pas = Math.max(1, Math.floor((rows.length - d) / 4000));
    for (let i = d; i < rows.length; i += pas) {
      const r = rows[i]; if (r.filter(v => !vide(v)).length < 2) continue;
      for (let j = 0; j < larg; j++) {
        const v = r[j]; if (vide(v)) continue; const p = P[j], k = typeof v === 'string' && v.length < 40 ? cle(v) : ''; p.n++;
        if (k && VSENS.test(k)) p.sens++; if (k && VSEC.test(k)) p.sec++; if (k && VORDRE.test(k)) p.ordre++; if (k && VDOC.test(k)) p.doc++; if (/^\s*(?:19|20)\d\d(?:\.0)?\s*$/.test(String(v))) p.an++;
        const c = numCompte(v); if (c && C.compteConnu(c)) { p.cpt++; if (c.length > 3) p.long++; } if (numChap(v)) p.chap++; if (estCode(v)) p.code++; if (estNombre(v)) { p.num++; if (!montant(v, 'fr')) p.zero++; }
        if (p.vals.size < 200) { const x = String(v).replace(/\s+/g, ' ').trim(); p.vals.set(x, (p.vals.get(x) || 0) + 1); }
      }
    }
    return P;
  }
  const cles = p => [...p.vals.keys()].map(cle);
  /* qui dit la dépense ou la recette, la section, le réel ou l'ordre, l'année, le budget, le type de document */
  function roles(H, P) {
    const R = {}, K = H.map(h => cle(propre(h))), pris = new Set(), mieux = (nom, ok, note) => { let b = null; P.forEach((p, j) => { if (pris.has(j) || p.n < 2 || !ok(p, j, K[j] || '')) return; const s = note(p, j, K[j] || ''); if (!b || s > b.s) b = { j, s }; }); if (b) { R[nom] = b.j; pris.add(b.j); } };
    const TS = /\bsens\b|\bd r\b|\bdepenses? (?:ou |et )?recettes?\b|\bdep rec\b/, TE = /\bsection\b|^sect|\bi f\b|\bf i\b|\binvestiss?\w* fonct|\bfonct\w* invest|\bdestination\b/, TO = /\bordre\b|\breel\b|\bmouvements?\b|\bmvt\b|\boi or\b/;
    const deux = (p, a, b) => { const c = cles(p); return c.some(x => a.test(x)) && c.some(x => b.test(x)); };
    mieux('sens', (p, j, k) => p.sens >= .9 * p.n && (!/\bordre\b|\breel\b/.test(k) || deux(p, /^d/, /^r/)) && (deux(p, /^d/, /^r/) || TS.test(k)), (p, j, k) => p.n + (TS.test(k) ? p.n : 0) + (deux(p, /^d/, /^r/) ? 2 * p.n : 0));
    mieux('section', (p, j, k) => p.sec >= .85 * p.n && (deux(p, /^f|fonct|exploit|^[dr] ?f/, /^i|invest|^[dr] ?i/) || TE.test(k)), (p, j, k) => p.n + (TE.test(k) ? p.n : 0) + (deux(p, /^f|fonct|exploit/, /^i|invest/) ? 2 * p.n : 0));
    if (R.sens != null && cles(P[R.sens]).every(x => /^[dr] ?[fi]$/.test(x))) R.section = R.sens;
    mieux('ordre', (p, j, k) => TO.test(k) && p.ordre >= .95 * p.n, (p, j, k) => p.n + (/ordre/.test(k) ? 1 : 0));
    mieux('an', (p, j, k) => (/^(?:exer|an|millesime)$/.test(k) || /\bexercice\b|\bannee\b/.test(k) && !/\bprecedent|\bsuivant|\bmontant|\bvote\b|\bmandat/.test(k)) && p.an >= .8 * p.n, p => p.n);
    mieux('doc', (p, j, k) => p.doc >= .8 * p.n && p.vals.size < 40, p => p.n);
    const TB = /^(?:(?:code|libelle|nom|intitule|type) (?:du |de |de la )?)?(?:budgets?|entite (?:financiere|juridique)(?: programme)?|perimetre(?: financier)?|collectivite)(?: (?:libelle|nom|code))?$|^(?:filename|(?:nom (?:du )?)?fichier)$/, parle = p => { const v = [...p.vals.keys()]; return p.n >= 10 && p.vals.size <= p.n / 4 && (v.filter(x => /\bbudgets?\b|^annexe\b|^r[ée]gie\b|\bprincipal$/i.test(x)).length >= .5 * v.length || v.length < 40 && v.some(x => /\bbudget principal\b/i.test(x))); };
    mieux('budget', (p, j, k) => p.vals.size < 150 && p.vals.size <= Math.max(2, p.n / 3) && p.an < p.n && (TB.test(k) && (p.num < p.n || p.code > 0 || p.vals.size > 1 && /code/.test(k) || p.vals.size === 1) || p.vals.size > 1 && p.num < .1 * p.n && parle(p)), (p, j, k) => (p.vals.size > 1 ? 1000 : 0) + (parle(p) ? 400 : 0) + (/budget/.test(k) ? 200 : 0) + Math.min(100, p.vals.size) - (/^(?:type|cat)/.test(k) ? 300 : 0));
    return R;
  }
  /* une colonne de codes n'est pas une colonne de montants : « Budget 01 », numéro de budget répété partout, identifiant */
  const codesDe = (H, P) => { const S = new Set(); P.forEach((p, j) => { const k = cle(propre(H[j])); if (!p.n) { S.add(j); return; } if (p.n < 3) return; if (/^(?:code |numero )?budgets?$/.test(k) && p.n > 20 && p.vals.size <= Math.max(3, p.n / 20) && [...p.vals.keys()].every(v => /^\d{1,4}(?:\.0)?$/.test(v))) { S.add(j); return; } if (p.code > .5 * p.n || p.vals.size === 1 && p.n >= 8 && !/\b(?:dm\d*|bs|bp|decisions? modificatives?|virements?|montants?|credits?|votes?|mandate\w*|titre\w*|engage\w*|realise\w*|propos\w*)\b/.test(k) && p.num === p.n && !p.zero && !/\bmontant|\bcredit|\brealise|\bvote\b/.test(k) || /^(?:code|numero|n|no|id|type)\b/.test(k) && p.num > .5 * p.n || p.an >= .95 * p.n && p.n > 5 && p.vals.size <= 12) S.add(j); }); return S; };
  /* le compte, le chapitre, la fonction et le libellé : le titre propose, le contenu tranche */
  function affiner(map, H, P, R, rows, d, C) {
    const K = H.map(h => cle(propre(h))), role = new Set(Object.values(R)), mt = new Set(AMOUNTS.map(k => map[k]).filter(j => j != null)), part = (j, x) => P[j] && P[j].n ? P[j][x] / P[j].n : 0, libre = j => K[j] && !PIEGE.test(K[j]) && !role.has(j) && !mt.has(j) && P[j] && P[j].n > 1;
    ['compte', 'chapitre', 'fonction', 'libelle', 'service', 'section', 'sens'].forEach(k => { if (map[k] != null && role.has(map[k])) delete map[k]; });
    ['sens', 'section', 'ordre'].forEach(k => { if (R[k] != null) map[k] = R[k]; });
    const coherent = j => { if (R.section == null) return true; let n = 0, faux = 0; for (let i = d; i < rows.length && n < 1500; i++) { const c = numCompte(rows[i][j]), s = cle(rows[i][R.section]); if (!c || !s || !VSEC.test(s)) continue; n++; if (/^[67]/.test(c) !== /^f|fonct|exploit|^[dr]f$/.test(s)) faux++; } return faux <= .15 * n; };
    const c0 = map.compte, bon = j => part(j, 'cpt') >= .3 || part(j, 'cpt') + part(j, 'chap') >= .8;
    if (c0 == null || !bon(c0) || !coherent(c0) || part(c0, 'long') < .3) {
      const T = K.map((k, j) => j).filter(j => libre(j) && !HORS.test(K[j]) && !PIEGE.test(K[j]) && /\b(?:comptes?|natures?|articles?|imputations?|chap\w*|c?pte|art|code|poste|contnat)\b/.test(K[j]) && part(j, 'cpt') >= .6 && part(j, 'long') >= .4 && coherent(j)).sort((a, b) => part(b, 'cpt') * P[b].n - part(a, 'cpt') * P[a].n);
      if (T.length && (c0 == null || part(T[0], 'long') * P[T[0]].n > part(c0, 'long') * P[c0].n)) { map.compte = T[0]; if (map.chapitre === T[0]) delete map.chapitre; if (c0 != null && map.chapitre == null && part(c0, 'chap') >= .8) map.chapitre = c0; } else if (c0 != null && !coherent(c0)) delete map.compte;
    }
    const chap = K.map((k, j) => j).filter(j => libre(j) && j !== map.compte && /\bchap(?:itre)?s?\b/.test(K[j]) && part(j, 'chap') >= .6).sort((a, b) => /nature/.test(K[b]) - /nature/.test(K[a]) || P[b].n - P[a].n || a - b)[0]; if (chap != null) map.chapitre = chap;
    if (map.chapitre == null && map.compte == null) { const j = K.map((k, j) => j).filter(j => K[j] && !role.has(j) && !mt.has(j) && !HORS.test(K[j]) && part(j, 'chap') >= .8 && P[j].vals.size > 3 && [...P[j].vals.keys()].filter(v => C.CHAPITRES_M57[numChap(v).padStart(numChap(v).length < 2 ? 3 : 2, '0')] || C.CHAPITRES_M57['0' + numChap(v)]).length >= .7 * P[j].vals.size)[0]; if (j != null) map.chapitre = j; }
    if (map.chapitre != null && map.chapitre === map.compte) delete map.chapitre; if (map.chapitre != null && !P[map.chapitre].n) delete map.chapitre;
    const LF = /\b(?:fonctions?|rubriques?)\b/; if (map.fonction == null || !P[map.fonction] || !P[map.fonction].n || !LF.test(K[map.fonction]) || /\blib|\bnom\b/.test(K[map.fonction])) { const f = K.map((k, j) => j).filter(j => libre(j) && j !== map.compte && j !== map.chapitre && LF.test(K[j]) && !/\blib|\bnom\b/.test(K[j]) && P[j].num + P[j].code >= .6 * P[j].n)[0]; if (f != null) map.fonction = f; else if (map.fonction != null && !(P[map.fonction] && P[map.fonction].n)) delete map.fonction; }
    const L = K.map((k, j) => j).filter(j => libre(j) && /\blib(?:elle)?s?\b|\bdesignation\b|\bintitule\b|\bobjet\b/.test(K[j]) && P[j].num < .5 * P[j].n && ![map.compte, map.chapitre, map.fonction].includes(j)), ailleurs = j => /\bchap|\bfonction|\brubrique|\bsecteur|\bprogramme|\baxe\b|\bbudget|\bcollectivite|\bservice/.test(K[j]);
    const l = L.filter(j => /\bnature\b|\barticle\b|\bcompte\b/.test(K[j]))[0], l2 = l != null ? l : L.filter(j => !ailleurs(j))[0]; if (l2 != null) map.libelle = l2; else if (map.libelle != null && map.compte != null && ailleurs(map.libelle)) delete map.libelle; else if (map.compte == null && L.length) { const c = L.find(j => /\bchap/.test(K[j])); if (c != null) map.libelle = c; }
    ['service', 'libelle'].forEach(k => { if (map[k] != null && (role.has(map[k]) || !P[map[k]] || !P[map[k]].n)) delete map[k]; });
    return map;
  }
  /* plusieurs années, plusieurs budgets ou plusieurs documents dans la même feuille : un seul à la fois, au choix */
  const PRINCIPAL = /\bprincipal\b|\bgeneral\b|\bville\b|\bcommune\b|\bdepartement\b|\bregion\b/;
  const nature = t => { const k = ' ' + cle(t) + ' '; return / (?:(?:dm|bs)\d*|bs(?= 20\d\d)|decisions? modificatives?|budgets? supplementaires?|supplementaire) /.test(k) ? 'dm' : / (?:(?:ca|cfu|cg)(?:20\d\d)?|comptes? administratifs?|comptes? financiers?(?: uniques?)?|compte de gestion) /.test(k) ? 'ca' : / (?:bp(?:20\d\d)?|budgets? primit\w*|primitif) /.test(k) ? 'bp' : ''; };
  function filtres(rows, d, R, J) {
    const D = [['an', R.an], ['budget', R.budget], ['doc', R.doc]].filter(x => x[1] != null); if (!D.length) return null;
    const lu = (r, id, j) => { const v = vide(r[j]) ? '' : String(r[j]).replace(/\s+/g, ' ').trim(); return id === 'an' ? (/\b(20\d\d|19\d\d)\b/.exec(v) || [''])[0] : v; }, G = new Map();
    for (let i = d; i < rows.length; i++) { const r = rows[i]; if (r.filter(v => !vide(v)).length < 3 || J.length && J.every(j => vide(r[j]))) continue; const k = JSON.stringify(D.map(([id, j]) => lu(r, id, j))); G.set(k, (G.get(k) || 0) + 1); }
    const T = [...G].map(([k, n]) => ({ v: JSON.parse(k), n })), F = { cols: D, groupes: T, lu };
    F.options = (id, choix) => { const q = D.findIndex(x => x[0] === id), M = new Map(); if (q < 0) return []; T.forEach(g => { if (!g.v[q] || !D.every(([i2], k) => k >= q || !choix[i2] || !g.v[k] || g.v[k] === choix[i2])) return; M.set(g.v[q], (M.get(g.v[q]) || 0) + g.n); }); return [...M].map(([v, n]) => ({ v, n })); };
    F.completer = choix => { const c = {}; for (const [id] of D) { const O = F.options(id, c); if (!O.length) continue; const voulu = O.find(o => choix && o.v === choix[id]);
      c[id] = (voulu || O.sort((a, b) => id === 'an' ? b.v - a.v : id === 'budget' ? PRINCIPAL.test(cle(b.v)) - PRINCIPAL.test(cle(a.v)) || b.n - a.n : ['bp', 'ca', 'dm', ''].indexOf(nature(a.v)) - ['bp', 'ca', 'dm', ''].indexOf(nature(b.v)) || b.n - a.n)[0]).v; } return c; };
    F.garder = (r, choix) => D.every(([id, j]) => { const v = lu(r, id, j); return !v || !choix[id] || v === choix[id]; });
    F.vide = r => D.some(([id, j]) => !lu(r, id, j));
    return F;
  }
  /* les colonnes du schéma national « budget » (BGT_…) : ce qu'elles veulent dire dépend du document (RG-100) */
  function montantsSCDL(b, map) {
    const J = {}; b.titres.forEach((h, j) => { const k = MT_SCDL[cle(h)]; if (k) J[k] = j; }); if (!Object.keys(J).length) return map; if (AMOUNTS.some(k => map[k] != null) && !Object.values(J).some(j => b.profil[j].n > b.profil[j].zero)) return map;
    const S = {}, X = {}; for (const k in J) { S[k] = 0; X[k] = { d: 0, r: 0 }; } const style = styleNombres([].concat(...b.lignes.slice(b.entete + 1, b.entete + 400).map(r => Object.values(J).map(j => r[j]).filter(v => typeof v === 'string'))));
    for (let i = b.entete + 1; i < b.lignes.length; i++) { const r = b.lignes[i]; if (b.filtres && !b.filtres.garder(r, b.choix)) continue; for (const k in J) { const v = montant(r[J[k]], style); if (v) { S[k]++; if (map.sens != null) X[k][/^r/.test(sa(r[map.sens]).trim()) ? 'r' : 'd'] += v; } } }
    AMOUNTS.forEach(k => delete map[k]); const max = Math.max(...Object.values(S), 1), a = k => S[k] > (b.nature === 'dm' || k === 'rarp' ? 0 : .02 * max), met = (ch, k) => { if (J[k] != null && k && a(k)) { map[ch] = J[k]; return true; } return false; }, nat = b.nature;
    if (nat === 'ca') { met('re', 'real') || met('re', 'cred'); if (map.re !== J.cred) met('vo', 'cred') || met('bp', 'prev') || met('bp', 'prec'); }
    else if (nat === 'dm') { met('dm', 'prev') || met('dm', 'prop'); if (map.dm != null) { met('bp', 'prec'); met('rp', 'rarp'); } else met('vo', 'cred'); }
    else if (met('bp', 'prev') || met('bp', 'prop')) { met('rp', 'rarp'); if (a('real')) b.dit = 'La colonne BGT_MTREAL de ce budget primitif n’est pas reprise : elle ne dit pas de quelle année est ce réalisé'; }
    else if (!met('vo', 'cred') && a('real')) { const e = Math.abs(X.real.d - X.real.r) <= Math.max(1, 1e-6 * X.real.d); map[e || nature(b.fichier) !== 'ca' && nat === 'bp' && !/\bca\b/.test(cle(b.fichier)) ? 'bp' : 're'] = J.real; if (map.re != null && nat === 'bp') b.dit = 'Le fichier se dit « budget primitif », mais son nom parle de compte administratif et les dépenses n’égalent pas les recettes : montants lus comme du réalisé'; }
    return map;
  }

  /* ---------- RG-84 : des feuilles aux blocs (un bloc = des lignes et une correspondance) ---------- */
  const MOIS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
  function dateDans(t) {
    const s = sa(t); let m = /\b(?:au|le|arrete[e]? au|du)\s+(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/.exec(s); if (!m) { const q = new RegExp('\\b(?:au|le)\\s+(\\d{1,2})(?:er)?\\s+(' + Object.keys(MOIS).join('|') + ')\\s+(20\\d\\d)\\b').exec(s); if (q) m = [0, q[1], MOIS[q[2]], q[3]]; }
    if (!m || +m[2] > 12 || +m[1] > 31) return null; return m[3] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0');
  }
  const contexte = t => { const s = sa(t), c = {}; if (/\bdepenses?\b|\bdf\b|\bdi\b/.test(s)) c.sens = 'D'; if (/\brecettes?\b|\brf\b|\bri\b/.test(s)) c.sens = c.sens ? null : 'R'; if (/\bfonctionnement\b|\bexploitation\b|\b[dr]f\b|\bfonct\b/.test(s)) c.sec = 'fonctionnement'; if (/\binvestissement\b|\b[dr]i\b|\binvest\b/.test(s)) c.sec = c.sec ? null : 'investissement'; if (!c.sens) delete c.sens; if (!c.sec) delete c.sec; return c; };
  const lettre = j => { let s = ''; j++; while (j) { const m = (j - 1) % 26; s = String.fromCharCode(65 + m) + s; j = Math.floor((j - 1) / 26); } return s; };
  /* aucune ligne de titres reconnue : la personne désigne les colonnes, l'outil propose seulement le compte et le libellé */
  function sansTitres(F) {
    const rows = F.lignes, larg = Math.min(60, Math.max(0, ...rows.slice(0, 200).map(r => r.length))), ex = j => { const v = rows.slice(0, 30).map(r => r[j]).find(x => !vide(x)); return v == null ? '' : ' (ex. ' + String(v).slice(0, 18) + ')'; };
    return { feuille: F.nom, lignes: rows, titres: Array.from({ length: larg }, (x, j) => 'Colonne ' + lettre(j) + ex(j)), entete: -1, facteur: 1, annee: anneeDessus(sa(F.nom)), date: null, ctx: contexte(F.nom), map: parContenu(rows, 0, {}, larg), secours: true };
  }
  function analyserFeuille(F, C, o) {
    const fichier = (o && o.fichier) || '', rows = F.lignes, T = trouverTitres(rows, C, F.nom); if (!T) return { nom: F.nom, lignes: rows, blocs: [], cachee: F.cachee };
    const larg = Math.min(COL_MAX, Math.max(...rows.slice(T.i, T.i + 60).map(r => r.length), T.titres.length)), dessus = rows.slice(0, T.i), H = T.titres, K = H.map(h => cle(propre(h))), debut = T.fin + 1; while (H.length < larg) { H.push(''); K.push(''); }
    const txt = dessus.map(r => r.filter(v => typeof v === 'string').join(' ')).concat(H, [F.nom]).join(' \n '), s = sa(txt);
    const facteur = /\ben (?:millions|m€)|\bmillions d euros/.test(s) ? 1e6 : /\ben (?:milliers|k€|keuros?|k euros?)|\bmilliers d euros|\(k€\)|\bk€/.test(s) ? 1e3 : 1;
    const annee = T.map.$annee || null, titreHaut = dessus.map(r => r.filter(v => typeof v === 'string').join(' ')).join(' ');
    const base = { feuille: F.nom, lignes: rows, titres: H, entete: T.fin, facteur, annee, date: dateDans(txt), ctx: Object.assign({}, contexte(fichier), contexte(F.nom)), fichier, xml: F.xml }; for (const l of rows.slice(Math.max(0, T.i - 4), T.i)) { const q = l.filter(v => !vide(v)).map(String); if (q.length && q.length < 3 && CTX_SEUL.test(cle(q.join(' ')))) Object.assign(base.ctx, contexte(q.join(' '))); }
    { const c = H.filter(h => h && String(h).length < 60).map(contexte).find(c => c.sens && c.sec); if (c) base.ctx = Object.assign({}, base.ctx, c); } let blocs = [];
    const pivot = T.map.compte != null ? T.map.compte : T.map.libelle, suivants = pivot == null ? [] : K.map((h, j) => j).filter(j => j > pivot && K[j] && K[j] === K[pivot]);
    if (suivants.length) {                                                 // dépenses et recettes côte à côte : le titre du compte (ou du libellé) revient plus loin
      const avant = pivot - K.findIndex(h => h), dep = [pivot].concat(suivants).map(j => Math.max(0, j - avant));
      dep.forEach((a, q) => { const b = dep[q + 1] || larg, h = H.map((x, j) => j >= a && j < b ? x : ''), map = correspondance(h, C, null, T.map.$annee); if (!aMontant(map)) return; const t = dessus.concat([rows[T.i]]).map(r => r.slice(a, b).filter(v => typeof v === 'string').join(' ')).join(' '); blocs.push(Object.assign({}, base, { map: parContenu(rows.map(r => r.map((v, j) => j >= a && j < b ? v : '')), debut, map, b), ctx: Object.assign({}, base.ctx, contexte(t)), titres: h, part: contexte(t).sens === 'R' ? 'recettes' : contexte(t).sens === 'D' ? 'dépenses' : 'partie ' + (q + 1), morceau: [a, b] })); });
    } else {
      const P = base.profil = profil(rows, debut, larg, C), R = roles(H, P), role = new Set(Object.values(R)), sans = new Set([...colonnesTexte(rows, debut), ...codesDe(H, P)]), jm = K.map((h, j) => j).filter(j => P[j].n && (MT_SCDL[cle(H[j])] || /\bmontant|\bcredits?\b|\bbp\b|\bvote|\bmandate|\brealise|\bprevu|\bcfu\b/.test(K[j]) && P[j].num > .5 * P[j].n && !role.has(j))), F0 = filtres(rows, debut, R, jm);
      if (F0) { base.filtres = F0; base.choix = F0.completer({}); if (base.choix.an) base.annee = +base.choix.an; }
      const carte = titres => {
        const map = affiner(correspondance(titres.map((h, j) => role.has(j) ? '' : h), C, sans, base.annee || T.map.$annee), H, P, R, rows, debut, C), k = j => K[j] || '';
        if (map.vo != null && /^(?:enveloppe|budget|credits?)$/.test(K[map.vo])) { const m = K.findIndex((h, j) => /^montants?\b/.test(h) && !PIEGE.test(h) && !sans.has(j) && !role.has(j) && !AMOUNTS.some(q => map[q] === j) && P[j].num > .8 * P[j].n && titres[j]); if (m >= 0) map.vo = m; }
        if (map.r1 != null && !AMOUNTS.some(q => q !== 'r1' && map[q] != null)) { map.re = map.r1; delete map.r1; const y = an1(k(map.re)); if (y && !(base.choix && base.choix.an)) base.annee = y; }
        if (map.bp != null && map.vo == null) { const pv = K.findIndex((h, j) => j !== map.bp && /^(?:prevu|total prevu|total budget)$/.test(h) && !sans.has(j)); if (pv >= 0 && K.some(h => /^dm\b|^decision|^report/.test(h))) map.vo = pv; }
        if (map.vo == null && map.bp != null) { const rp = K.findIndex((h, j) => /^(?:montant |total )?reports?(?: de credits?| budgetaires?)?(?: (?:sur |de |en )?20\d\d)?$/.test(h) && (!an1(h) || !base.annee || an1(h) === base.annee) && P[j].num > .5 * P[j].n && titres[j]); if (rp >= 0) map.rp = rp; }
        return map; };
      // les colonnes « montant » sans plus de précision, et celles du schéma national, dépendent du document choisi
      base.refaire = function () {
        const v = this.choix || {}; if (v.an) this.annee = +v.an; this.nature = nature(v.doc) || nature(titreHaut) || nature(F.nom) || nature(fichier); this.dit = ''; const map = Object.assign({}, this.carte);
        const vague = /^(?:montants?(?: totals?| budget cp| cp)?|totals?|valeur|somme)$/; if (this.nature === 'dm' && map.dm == null && map.vo != null && /\bvote\b/.test(this.noms[map.vo])) { map.dm = map.vo; delete map.vo; } if (map.vo != null && (vague.test(this.noms[map.vo]) || this.force && this.noms[map.vo] === 'budget') && map.re == null) { if (this.nature === 'ca') { map.re = map.vo; delete map.vo; } else if (this.nature === 'dm' && map.dm == null) { map.dm = map.vo; delete map.vo; } }
        this.map = montantsSCDL(this, map); this.lu = null; return this;
      };
      // une colonne pour les dépenses, une autre pour les recettes
      const mot = m => { const c = K.map((h, j) => m.test(h) && !PIEGE.test(h) && !role.has(j) && !/\bordre\b/.test(h)), tot = c.some((x, j) => x && /\btotal\b/.test(K[j])); return c.map((x, j) => x && (!tot || /\btotal\b/.test(K[j]))); };
      const cD = mot(/\bdepenses?\b/), cR = mot(/\brecettes?\b/), autres = K.map((h, j) => /\bdepenses?\b|\brecettes?\b/.test(h) && !cD[j] && !cR[j] && !role.has(j));
      if (R.sens != null && cD.some(Boolean) && cR.some(Boolean)) { cD.forEach((x, j) => { if (x || cR[j]) sans.add(j); }); }   // la colonne qui les réunit suffit
      const colonnesDR = cD.some(Boolean) && cR.some(Boolean) && R.sens == null && T.map.sens == null && H.some((h, j) => (cR[j] || cD[j]) && rows.slice(debut, debut + 60).some(r => estNombre(r[j])));
      if (colonnesDR) for (const [sens, garde, autre, nom] of [['D', cD, cR, 'dépenses'], ['R', cR, cD, 'recettes']]) {
        const h = H.map((x, j) => autre[j] || autres[j] ? '' : garde[j] ? (K[j].replace(/\b(?:depenses?|recettes?)\b/g, ' ').replace(/\b(?:de|des|en|prevues?|previsionnel(?:le)?s?)\b/g, m => /^prev/.test(m) ? 'prevu' : ' ').replace(/\s+/g, ' ').trim() || 'budget') : x), K0 = K.slice(); h.forEach((x, j) => { K[j] = garde[j] || autre[j] || autres[j] ? cle(propre(x)) : K0[j]; });
        blocs.push(Object.assign({}, base, { carte: parContenu(rows, debut, carte(h), larg, role, K, C), noms: K.slice(), force: sens, titres: H.map((x, j) => autre[j] ? '' : x), part: nom, siMontant: true }).refaire()); K.splice(0, K.length, ...K0);
      }
      else blocs.push(Object.assign({}, base, { carte: parContenu(rows, debut, carte(H), larg, role, K, C), noms: K }).refaire());
    }
    blocs = blocs.filter(b => (aMontant(b.map) || b.titres.some(h => MT_SCDL[cle(h)])) && (b.map.compte != null || b.map.libelle != null || b.map.chapitre != null));
    return { nom: F.nom, lignes: rows, blocs, cachee: F.cachee };
  }
  const sig = b => b.titres.map(cle).join('|') + (b.part ? '#' + b.part : '');

  /* ---------- RG-85 : sous-totaux ---------- */
  const CTX_SEUL = /^(?:total (?:des |de )?)?(?:depenses?|recettes?|section|fonctionnement|investissement|exploitation|mouvements?|reels?|operations?|de|du|des|d|la|les|et|budget|principal|general|\s)+$/;
  const TOTAL = /^\s*(?:sous[- ]?tota(?:l|ux)|tota(?:l|ux)|s\/\s?t|st|ss[- ]?t(?:otal)?)\b/, REPORT = /^\s*(?:reports?|soldes?|resultats?|cumul|ensemble|ecarts?|differences?|equilibre|balance|excedents?|deficits?)\b/;
  function lignesDuBloc(b, C) {
    const { map, lignes: rows } = b, g = (r, k) => map[k] == null ? '' : r[map[k]] == null ? '' : r[map[k]], [a, z] = b.morceau || [0, COL_MAX];
    const textes = []; for (let i = b.entete + 1; i < rows.length && textes.length < 4000; i++) for (const k of AMOUNTS) { const v = g(rows[i], k); if (typeof v === 'string' && v) textes.push(v); }
    const lireSec = v => { const k = cle(v); return !k ? '' : /^i|invest|^[dr] ?i$/.test(k) ? 'investissement' : /^f|fonct|exploit|^[dr] ?f$/.test(k) ? 'fonctionnement' : ''; }, brutF = v => String(v == null ? '' : v).replace(/\s/g, '').replace(/\.0+$/, '').replace(/^[A-Za-z](?=\d)/, ''), plusieurs = b.filtres && b.filtres.groupes.length > 1;
    const sansZero = map.chapitre != null && !b.lignes.slice(b.entete + 1).some(r => /^\s*'?0\d/.test(String(r[map.chapitre] == null ? '' : r[map.chapitre])));   // Excel perd les zéros de tête : « 11 » pour 011
    const zeros = (c, sec, lib) => { if (!sansZero || !/^\d{1,2}$/.test(c)) return c; const n = +c, k = sa(lib); if (n === 1 || n === 2) return '00' + n; if (sec === 'fonctionnement' && (n >= 11 && n <= 14 || n === 22 || n === 23 || n === 42 || n === 43) || sec === 'investissement' && (n === 40 || n === 41 || n === 21 && /virement/.test(k) || n === 20 && /imprevu/.test(k))) return '0' + n; return c; };
    const style = styleNombres(textes), S = []; let ctx = Object.assign({}, b.ctx), chapCtx = '';
    const aRemplir = !b.morceau && ['sens', 'section'].filter(k => { if (map[k] == null || b.xml) return false; let n = 0, v = 0, t = 0; for (let i = b.entete + 1; i < rows.length; i++) { const c = map.chapitre != null ? map.chapitre : map.compte; if (c == null) continue; if (vide(rows[i][c])) { if (!vide(rows[i][map[k]])) t++; continue; } n++; if (vide(rows[i][map[k]])) v++; } return n > 3 && t > 1 && v > .95 * n; }), dernier = {};
    for (let i = b.entete + 1; i < rows.length; i++) {
      if (aRemplir && aRemplir.length) { const l = rows[i], c = map.chapitre != null ? map.chapitre : map.compte; aRemplir.forEach(k => { if (!vide(l[map[k]])) { if (TOTAL.test(sa(l[map[k]]))) return; dernier[k] = l[map[k]]; if (k === 'section') delete dernier.sens; } }); if (vide(l[c]) && aRemplir.some(k => !vide(l[map[k]]))) continue; if (!vide(l[c])) { rows[i] = l.slice(); aRemplir.forEach(k => { if (vide(l[map[k]]) && dernier[k]) rows[i][map[k]] = dernier[k]; }); } }
      const r = rows[i].slice(0, z).map((v, j) => j < a ? '' : v), pleins = r.filter(v => !vide(v)); if (!pleins.length) continue;
      const nt = b.titres.filter(Boolean).length; if (nt > 2) { const d = []; b.titres.forEach((t, j) => { if (t && cle(r[j]) !== cle(t)) d.push(j); }); if (!d.length) continue;     // titres répétés à chaque page
        if (d.length === 1 && nt > 3 && !estNombre(r[d[0]])) { const c = contexte(r[d[0]]); if (c.sens || c.sec) { ctx = Object.assign({}, b.ctx, c); chapCtx = ''; } continue; } }
      const lus = AMOUNTS.map(k => montant(g(r, k), style)), illis = AMOUNTS.filter((k, q) => Number.isNaN(lus[q])), nums = lus.map(v => Number.isNaN(v) ? null : v == null ? null : v * b.facteur);
      if (map.$enPlus && nums[3] != null) nums[3] += nums[4] || 0;
      if (b.filtres && !b.filtres.garder(r, b.choix)) continue;      // un seul exercice, un seul budget, un seul document
      const textesLigne = r.filter((v, j) => !vide(v) && !AMOUNTS.some(k => map[k] === j)).map(String), joint = textesLigne.join(' ');
      const imp = C.decouperImputation(String(g(r, 'compte')).replace(/^\s*'?[A-Za-z]?(\d{3,8})(?:\.\d{1,3})?\s*$/, '$1')), chapBrut = String(g(r, 'chapitre')).replace(/\.0*$/, ''), secLu = lireSec(g(r, 'section')), chapNum = zeros((/\d{2,4}/.exec(chapBrut) || /^\s*[12]\s*$/.exec(sansZero ? chapBrut : '') || [''])[0].trim(), secLu || b.ctx.sec || (/^[67]/.test(imp.compte || '') ? 'fonctionnement' : imp.compte ? 'investissement' : ''), String(g(r, 'libelle')));
      let compte = imp.compte || (estCompte(g(r, 'compte')) && !C.CHAPITRES_M57[String(g(r, 'compte')).trim()] ? String(g(r, 'compte')).replace(/\D/g, '') : ''), chapitre = chapNum || imp.chapitre || '';
      { const q = /^\s*'?0{0,2}([12])\d?\s*$/.exec(String(g(r, 'compte')) || chapBrut), l = sa(String(g(r, 'libelle')) + ' ' + textesLigne.join(' ')); if (q && !compte && !/^0?[1-9]\d$/.test(String(g(r, 'compte')).trim()) && /\b(?:report\w*|solde d execution|resultat de fonctionnement|excedent d\w*|deficit d\w*)\b/.test(l)) chapitre = '00' + q[1]; }
      { const q = /^\s*'?(00[12]|02[0-4])(?:\.\d+)?(?:\s*[-–:].*|\s+[^\d\s].*)?\s*$/.exec(String(g(r, 'compte'))); if (q && !compte) chapitre = q[1]; }   // « 023.01 » dans la colonne du compte
      if (!compte && !chapitre && typeof g(r, 'compte') !== 'undefined') { const q = /^\s*(?:chap(?:itre)?\.?\s*)?(\d{2,3})\b/i.exec(String(g(r, 'compte')) || String(g(r, 'libelle'))); if (q && C.CHAPITRES_M57[q[1]]) chapitre = q[1]; }
      const o = { i, r, nums, illis, compte, chapitre, chapEcrit: cle(chapBrut), fonction: brutF(g(r, 'fonction') || imp.fonction || ''), lib: String(map.compte != null && map.compte === map.libelle ? String(g(r, 'libelle')).replace(/^\s*\d{2,8}\s*[-–:]?\s*/, '') : g(r, 'libelle') || imp.libelle || '').trim(), code: String(g(r, 'compte')), joint, sensLu: sa(g(r, 'sens')).trim(), secLu, ordre: map.ordre == null || vide(g(r, 'ordre')) ? '' : /^(?:ordre|o|oui|os|oi|oe|operations? d ordre)$/.test(cle(g(r, 'ordre'))) ? 'O' : 'R' };
      const titre = nums.every(v => v == null) && !compte && pleins.length <= 4 && pleins.every(v => typeof v === 'string'); if (titre) { o.joint = pleins.join(' '); if (!chapitre) { const q = /\bchap(?:itre)?\.?\s*(\d{2,3})\b/i.exec(o.joint); if (q) chapitre = q[1]; } }
      if (nums.every(v => v == null) && (!illis.length || titre)) { if (!compte && pleins.length <= 4) { const joint = o.joint; const c = contexte(joint); if (c.sens || c.sec) { ctx = Object.assign({}, b.ctx, c.sec && !c.sens ? { sens: undefined } : {}, ctx.sec && !c.sec ? { sec: ctx.sec } : {}, c); chapCtx = ''; } if (!compte && chapitre) chapCtx = chapitre; } else if (compte) { S.push(Object.assign(o, { ctx, sorte: 'vide' })); } continue; }
      if (nums.every(v => v == null) && !compte && !o.lib) continue;
      if (map.section != null && /^hors\b/.test(cle(g(r, 'section')))) { S.push(Object.assign(o, { ctx, sorte: 'hors' })); continue; }
      const donnee = map.sens != null && !!cle(g(r, 'sens')), mots = donnee || compte ? [g(r, 'libelle'), g(r, 'compte'), g(r, 'chapitre')].filter(v => typeof v === 'string') : textesLigne;
      const total = !textesLigne.length && !illis.length || mots.some(t => donnee && compte ? /^\s*(?:sous[- ]?)?tota(?:l|ux)\s*(?:$|general|du|des?|chap|compte|art|section|\d)/.test(sa(t)) : TOTAL.test(sa(t)) || !donnee && !compte && !chapitre && REPORT.test(sa(t))), seul = !compte && CTX_SEUL.test(cle(joint) || 'x');
      if (seul && !total) { const c = contexte(joint); ctx = Object.assign({}, b.ctx, c.sec && !c.sens && ctx.sens ? { sens: ctx.sens } : {}, c); }
      if (b.siMontant && nums.every(v => !v)) continue;
      if (total && plusieurs && b.filtres.vide(r)) o.hors = true;
      S.push(Object.assign(o, { ctx: b.force ? Object.assign({}, ctx, { sens: b.force }) : ctx, sorte: total || seul ? 'total' : compte ? 'compte' : chapitre ? 'chapitre' : 'libelle', chapCtx: compte ? chapCtx : '' }));
    }
    // un chapitre, ou un compte plus court, dont le détail est présent ailleurs dans le bloc est un sous-total
    const ref = o => { const v = o.nums[2] != null ? o.nums[2] : (o.nums[0] || 0) + (o.nums[1] || 0) + (o.nums[7] || 0) || o.nums[4]; return v == null ? 0 : v; };
    const D = S.filter(o => o.sorte === 'compte'), parChap = new Map();
    for (const o of D) { const c = o.chapitre || o.chapCtx || C.chapitreDuCompte(o.compte, sensDe(o)); parChap.set(c, (parChap.get(c) || 0) + 1); }
    // tableau de données (une colonne dit la dépense ou la recette à chaque ligne) : une ligne de chapitre n'est un sous-total que si elle en a le montant
    const seul1 = o => /^(?:00[12]|02[0-4])$/.test(o.chapitre) && /report|virement|imprevu|solde|resultat|exced|deficit|cession/.test(sa(o.joint)), net = map.sens != null && D.length > 20, egal = (o, F) => F.length && o.nums.some(Boolean) && o.nums.every((v, k) => v == null || Math.abs(v - F.reduce((t, x) => t + (x.nums[k] || 0), 0)) < .05 * b.facteur + .001);
    for (const o of S) if (o.sorte === 'chapitre') {
      const code1 = /^(?:00[12]|02[0-4])$/.test(o.chapitre); if (code1 && !cle(o.code) && S.some(x => x !== o && x.sorte !== 'total' && x.chapitre === o.chapitre && !x.compte && cle(x.code) && memeSens(x, o) && x.nums.every((v, k) => (v || 0) === (o.nums[k] || 0)))) { o.sorte = 'total'; o.deduit = true; continue; } if (seul1(o)) continue;
      const ok = x => memeSens(x, o) && (!o.secLu || !x.secLu || o.secLu === x.secLu), E = [D.filter(x => ok(x) && (x.chapitre || x.chapCtx || C.chapitreDuCompte(x.compte, sensDe(x))) === o.chapitre), D.filter(x => ok(x) && x.compte.startsWith(o.chapitre)), o.chapEcrit ? D.filter(x => ok(x) && x.chapEcrit === o.chapEcrit) : []];
      if (net ? E.some(F => F.length && !ref(o) || [null, 'D', 'R'].some(s => egal(o, s ? F.filter(x => sensDe(x) === s) : F))) : parChap.has(o.chapitre) || D.some(x => x.compte.startsWith(o.chapitre))) { o.sorte = 'total'; o.deduit = net; }
    }
    // « 022 » écrit à chaque niveau (chapitre, article, ligne) : une seule fois suffit
    S.forEach((o, q) => { const s = S[q + 1]; if (s && o.sorte === 'chapitre' && s.sorte === 'chapitre' && /^(?:00[12]|02[0-4])$/.test(o.chapitre) && s.chapitre === o.chapitre && memeSens(s, o) && ref(o) && s.i - o.i <= 2 && o.nums.every((v, k) => (v || 0) === (s.nums[k] || 0)) && (/^\s*\d+/.exec(o.code) || [''])[0].trim() === (/^\s*\d+/.exec(s.code) || [''])[0].trim()) o.sorte = 'total'; });
    let peres = 0, memes = 0; const tri = D.slice().sort((x, y) => x.compte < y.compte ? -1 : 1), M = new Map(); tri.forEach((o, k) => { if (!M.has(o.compte)) M.set(o.compte, k); });
    for (const o of D) {
      const fils = []; for (let k = M.get(o.compte); k < tri.length && tri[k].compte.startsWith(o.compte); k++) if (tri[k].compte.length > o.compte.length && tri[k].sorte === 'compte' && memeSens(tri[k], o) && (!tri[k].chapitre || !o.chapitre || tri[k].chapitre === o.chapitre)) fils.push(tri[k]);
      if (!fils.length || !ref(o)) continue; peres++; const bouts = fils.filter(x => !fils.some(y => y !== x && y.compte.length > x.compte.length && y.compte.startsWith(x.compte)));
      const t = bouts.reduce((s, x) => s + ref(x), 0); if (Math.abs(t - ref(o)) <= .05 * b.facteur) { memes++; o.regroupe = true; }
    }
    // des comptes de regroupement, ou une coïncidence ? Il en faut plusieurs, et la plupart doivent tomber juste
    if (net ? memes > 2 && memes >= peres * .8 : memes > peres * .5) D.forEach(o => { if (o.regroupe) { o.sorte = 'total'; o.deduit = net; } });
    // une ligne sans compte dont tous les montants sont la somme des lignes qui suivent, ou qui précèdent : un sous-total sans le mot « total »
    if (D.length >= 3) for (const sensLecture of [-1, 1]) for (let q0 = 0; q0 < S.length; q0++) (q => {                 // du plus petit niveau au plus grand
      const o = S[q];
      if (o.sorte !== 'chapitre' && o.sorte !== 'libelle' || o.compte || !ref(o) || seul1(o) || net && (o.chapitre || o.sensLu)) return;
      for (const pas of [1, -1]) { const t = AMOUNTS.map(() => 0); let n = 0; for (let k = q + pas; k >= 0 && k < S.length; k += pas) { if (S[k].sorte === 'vide' || S[k].sorte === 'total') continue; if (S[k].sorte !== 'compte') break; S[k].nums.forEach((v, j) => { t[j] += v || 0; }); n++; if (o.nums.every((v, j) => v == null || Math.abs(v - t[j]) < .05 * b.facteur + .001) && n) { o.sorte = 'total'; return; } } }
    })(sensLecture < 0 ? S.length - 1 - q0 : q0);
    // « 60 Achats », « 62 Autres services » : un numéro court qui vaut la somme de ses comptes
    S.forEach(o => { if (o.sorte !== 'chapitre' && o.sorte !== 'libelle' || !ref(o) || seul1(o)) return; const code = /^\s*(\d{1,3})\b/.exec(o.code) || /^\s*(\d{2,3})\b/.exec(o.joint); if (!code) return;
      const F = D.filter(x => x.sorte === 'compte' && x.compte.startsWith(code[1]) && memeSens(x, o)); if (F.length && Math.abs(F.reduce((t, x) => t + ref(x), 0) - ref(o)) < .05 * b.facteur + .001) o.sorte = 'total'; });
    S.forEach(o => { if (o.sorte !== 'libelle' || o.lib || o.compte || o.chapitre || o.sensLu || cle(o.code)) return; const X = S.filter(x => x !== o && x.sorte !== 'total' && x.sorte !== 'vide' && x.sorte !== 'hors'), k = o.nums.findIndex(Boolean); if (k < 0 || X.length < 3) return;
      const s = c => X.reduce((t, x) => t + (!c || sensDe(x) === c ? x.nums[k] || 0 : 0), 0), v = o.nums[k]; if ([s(), s('D'), s('R'), s('R') - s('D')].some(y => Math.abs(y - v) < .05 * b.facteur + .001)) o.sorte = 'total'; });
    return { S, style };
  }
  const chapSens = c => /^(?:013|7\d*|021|10|13|024)$/.test(c) ? 'R' : 'D';
  const sensDe = o => /^r|recette|titre/.test(o.sensLu) ? 'R' : /^d|depense|mandat/.test(o.sensLu) ? 'D' : o.ctx.sens || null, memeSens = (x, y) => { const a = sensDe(x), b = sensDe(y); return !a || !b || a === b; };

  /* choix proposés : quelles feuilles prendre, avec quelles colonnes ; tout reste modifiable à l'écran */
  function preparer(feuilles, C, o) {
    const A = feuilles.map(F => analyserFeuille(F, C, o));
    A.forEach(a => { a.lus = a.blocs.map(b => lignesDuBloc(b, C)); a.detail = a.lus.reduce((s, x) => s + x.S.filter(o => o.sorte === 'compte').length, 0); a.nb = a.lus.reduce((s, x) => s + x.S.filter(o => o.sorte !== 'total').length, 0); a.prendre = a.nb > 0 && !a.cachee; a.raison = a.cachee ? 'feuille masquée' : !a.blocs.length ? 'aucune colonne de montant reconnue' : !a.nb ? 'aucune ligne' : ''; });
    // une feuille au seul chapitre est un récapitulatif quand ses chapitres sont détaillés ailleurs
    const chaps = (a, det) => new Set([].concat(...a.lus.map(x => x.S.filter(o => (o.sorte === 'compte') === det && o.sorte !== 'total').map(o => o.chapitre || o.chapCtx || (o.compte ? C.chapitreDuCompte(o.compte, sensDe(o)) : '')))));
    const vusDet = new Set([].concat(...A.filter(a => a.prendre && a.detail).map(a => [...chaps(a, true)]))); if (vusDet.size) A.forEach(a => { if (a.prendre && !a.detail) { const c = [...chaps(a, false)].filter(Boolean); if (!c.length || c.filter(x => vusDet.has(x)).length >= c.length * .6) { a.prendre = false; a.raison = 'récapitulatif : le détail est dans une autre feuille'; } } });
    // deux feuilles qui répètent les mêmes lignes : la plus complète suffit
    const emp = a => { const M = new Map(); a.lus.forEach(x => x.S.forEach(o => { if (o.sorte === 'compte') { const k = [o.compte, o.fonction, o.nums.filter(v => v).map(v => Math.round(v * 100)).sort().join(',')].join('|'); M.set(k, (M.get(k) || 0) + 1); } })); return M; };
    const P = A.filter(a => a.prendre).sort((x, y) => y.detail - x.detail), E = P.map(emp);
    P.forEach((a, k) => { if (a.detail < 4) return; for (let q = 0; q < k; q++) { if (!P[q].prendre) continue; let n = 0; E[k].forEach((v, c) => { n += Math.min(v, E[q].get(c) || 0); }); if (n >= .8 * a.detail) { a.prendre = false; a.raison = 'répète la feuille « ' + P[q].nom + ' »'; break; } } });
    const choisir = (groupe, garde, dit) => { if (groupe.length > 1 && garde) groupe.forEach(a => { if (a !== garde) { a.prendre = false; a.raison = dit(a); } }); };
    const pris = () => A.filter(a => a.prendre), aRe = a => a.lus.some(x => x.S.some(o => o.nums[4]));
    const an = a => { const y = [...new Set(String(a.nom).match(/20\d\d/g) || [])]; return y.length === 1 ? +y[0] : null; }, G = pris().filter(an), ans = [...new Set(G.map(an))].sort((x, y) => y - x);
    if (ans.length > 1) { const y = ans.find(v => G.some(a => an(a) === v && aRe(a))) || ans[0]; G.forEach(a => { if (an(a) !== y) { a.prendre = false; a.raison = 'autre année : ' + an(a); } else a.blocs.forEach(b => { b.annee = b.annee || y; }); }); }
    pris().forEach(a => { if (an(a)) a.blocs.forEach(b => { b.annee = b.annee || an(a); }); });
    const rang = a => { const w = ' ' + cle(a.nom) + ' '; for (const m in MOIS) if (w.includes(' ' + m + ' ') || w.includes(' ' + m.slice(0, m === 'juillet' || m === 'juin' ? 4 : 3) + ' ')) return MOIS[m]; return 0; }, Mo = pris().filter(rang).sort((x, y) => rang(y) - rang(x));
    choisir(Mo, Mo.find(aRe) || Mo[0], () => 'autre mois : le dernier suffit');
    const ANNEXE = /\b(?:eau|assainissement|spanc|lotissements?|ccas|cias|caisse des ecoles|annexe|camping|port|ordures|om|teom|reom|zac|za|zone d activites?|transports?|photovoltaique|chaufferie|cimetiere|pompes funebres|locations?)\b/, PRINC = /\b(?:principal|general|commune|ville|mairie|communaute|bp|budget|m57)\b/;
    const Ax = pris().filter(a => ANNEXE.test(cle(a.nom))), Pr = pris().filter(a => !ANNEXE.test(cle(a.nom)) && PRINC.test(cle(a.nom)));
    if (Ax.length && Pr.length) Ax.forEach(a => { a.prendre = false; a.raison = 'autre budget, à ouvrir à part'; });
    if (!A.some(a => a.prendre)) { const a = A.find(x => x.blocs.length) || A[0]; if (!a.blocs.length) { const m = A.filter(x => !x.cachee).sort((x, y) => y.lignes.length - x.lignes.length)[0] || a; m.blocs = [sansTitres(m)]; m.lus = [lignesDuBloc(m.blocs[0], C)]; m.prendre = true; m.raison = ''; } else a.prendre = true; }
    return A;
  }

  /* le nom de la collectivité et du budget, quand le fichier les donne */
  function nommer(A) {
    const b = [].concat(...A.filter(a => a.prendre).map(a => a.blocs))[0]; if (!b) return ''; const N = [b.xml && b.xml.collectivite];
    if (b.profil) b.titres.forEach((h, j) => { const k = cle(propre(h)), p = b.profil[j]; if (p && p.vals.size === 1 && p.num < p.n && /^(?:nom |coll |entite juridique|collectivite)/.test(k + ' ') && !/\bcode\b/.test(k)) N.push([...p.vals.keys()][0]); });
    N.push(b.choix && b.choix.budget); const vus = new Set(); return N.filter(x => x && /[a-z]{3}/i.test(x) && !vus.has(cle(x)) && vus.add(cle(x))).map(x => x.length > 60 ? x.slice(0, 60) : x).slice(0, 3).join(', ');
  }
  /* un nom tel qu'on l'écrirait : « VILLE DE BRAY-SUR-TEST - BUDGET PRINCIPAL » devient « Ville de Bray-sur-Test » */
  const PETITS = /^(?:de|du|des|la|le|les|sur|sous|en|et|aux?|lès|lez|d|l)$/i, SIGLES = /^(?:cc|ca|cu|ccas|cias|sivu|sivom|spanc|za|zac|zi|ht|ttc|rpa|ehpad|teom|reom|sictom|smictom|siaep|epci|m\d\d?)$/i;
  function nomPropre(s) {
    const mots = (x, i) => x.replace(/[A-Za-zÀ-ÿ]+/g, (m, k) => SIGLES.test(m) ? (m === m.toUpperCase() ? m : m) : m.length > 1 && m === m.toUpperCase() ? (i || k && PETITS.test(m) ? m.toLowerCase() : m[0] + m.slice(1).toLowerCase()) : k && m === m.toUpperCase() && PETITS.test(m) ? m.toLowerCase() : m);
    const P = String(s || '').replace(/\s+/g, ' ').trim().split(/\s+[-–—]\s+|\s*,\s*/).filter(Boolean); if (!P.length) return ''; const dit = [];
    P.forEach((x, k) => { const i = dit.length; if (/^(?:budget\s+)?(?:principal|g[ée]n[ée]ral|primitif)(?:\s+(?:ville|commune|principal|mairie))*(?:\s+20\d\d)?$/i.test(x) && (k || /^budget|^(?:principal|primitif)/i.test(x))) return; const y = mots(x.replace(/\s+20\d\d$/, ''), i); dit.push(!i ? y[0].toUpperCase() + y.slice(1) : /^[A-ZÀ-Ý]{2}/.test(y) ? y : y[0].toLowerCase() + y.slice(1)); }); return dit.join(', ');
  }
  /* le nom écrit au-dessus du tableau : « COMMUNE DE … — BUDGET ANNEXE EAU 2026 » */
  function nommerDessus(feuilles) {
    for (const F of feuilles.slice(0, 6)) for (const l of F.lignes.slice(0, 14)) { const s = l.filter(x => typeof x === 'string').join('   ').replace(/[\u00a0\u202f]/g, ' '); if (!s || s.length > 240) continue;
      const m = /(?:^|[\s:(])((?:commune|ville|mairie|communaut[ée] (?:de communes|d[’']\s?agglom[ée]ration|urbaine)|syndicat(?: \w+){0,3}|cc|sivu|sivom)\s+(?:de la |de l[’']|des |du |de |d[’'])[A-ZÀ-Ýa-zà-ÿ][A-Za-zÀ-ÿ’' -]{1,60}?)(?=\s{2,}|\s*[-–—,;:(|]\s|\s*\d|\s+(?:budget|exercice|compte|situation|bp|ca|dm|cfu|balance|suivi|ann[ée]e)\b|\s*$)/i.exec(s);
      if (!m) continue; const a = /budget\s+(?:annexe\s+)?(?:de la |de l[’']|des |du |de |d[’'])?((?!primitif|principal|vot[ée]|g[ée]n[ée]ral|suppl[ée]mentaire|annexe|pr[ée]visionnel|ex[ée]cut[ée]|total|n\b|exercice|commune|ville|mairie|\d)[A-Za-zÀ-ÿ’']{3,20})/i.exec(s.slice(m.index)); return nomPropre(m[1].trim()) + (a ? ', budget ' + a[1].toLowerCase() : ''); }
    return '';
  }
  /* les choix possibles (année, budget, document) d'un classeur, et leur changement */
  const choixDe = A => { const b = [].concat(...A.filter(a => a.prendre).map(a => a.blocs)).find(b => b.filtres && b.filtres.groupes.length > 1); if (!b) return null; const R = b.filtres.cols.map(([id]) => ({ id, options: b.filtres.options(id, b.choix), choisi: b.choix[id] || '' })).filter(x => x.options.length > 1); return R.length ? R : null; };
  const choisir = (A, id, v) => A.forEach(a => a.blocs.forEach(b => { if (!b.filtres) return; const c = Object.assign({}, b.choix); c[id] = v; b.choix = b.filtres.completer(c); if (b.manuel) { b.lu = null; if (b.choix.an) b.annee = +b.choix.an; } else b.refaire(); }));

  /* ---------- RG-86 : importer et prouver ---------- */
  const eu = v => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0€';
  function importer(A, C, o) {
    o = o || {}; const blocs = [].concat(...A.filter(a => a.prendre).map(a => a.blocs)); if (!blocs.length) throw new Error('Aucune colonne de montant reconnue. Vérifier que la feuille a une ligne de titres : compte, libellé, voté, réalisé.');
    if (!blocs.some(b => aMontant(b.map))) throw new Error('Aucune colonne de montant voté ou réalisé reconnue. S’il y en a une, la choisir dans « Colonnes reconnues ».'); if (!blocs.some(b => b.map.compte != null || b.map.libelle != null || b.map.chapitre != null)) throw new Error('Ni compte, ni chapitre, ni libellé dans ce tableau. Choisir la colonne, ou ouvrir l’export « par nature ».');
    const f = {}; blocs.forEach(b => { if (b.annee) f[b.annee] = (f[b.annee] || 0) + b.lignes.length; }); const nomAns = [...new Set(((o.fichier || '') + ' ' + blocs.map(b => b.feuille).join(' ')).match(/(?<!\d)20[0-4]\d(?!\d)/g) || [])], deNom = nomAns.length ? [0, nomAns[0]] : null;
    const N = +(o.annee || Object.keys(f).sort((x, y) => f[y] - f[x])[0] || (nomAns.length === 1 && nomAns[0])) || new Date().getFullYear(), avert = [], notes = [], tout = [], totaux = [], illis = [], horsB = [];
    for (const b of blocs) {
      const { S } = b.lu && b.lu.map === JSON.stringify(b.map) ? b.lu : (b.lu = Object.assign(lignesDuBloc(b, C), { map: JSON.stringify(b.map) }));
      const F = { nom: b.feuille, entete: -1, lignes: [], normal: [] };
      for (const x of S) {
        x.illis.forEach(k => illis.push({ f: b.feuille, i: x.i, v: String(x.r[b.map[k]]) }));
        if (x.sorte === 'total') { totaux.push({ x, b, rang: tout.length + F.normal.length }); continue; } if (x.sorte === 'vide') continue; if (x.sorte === 'hors') { horsB.push({ x, b }); continue; }
        F.normal.push(x);
      }
      F.normal.forEach(x => tout.push({ x, b }));
      if (b.alerte) avert.push(b.alerte);
      if (b.dit) notes.push(b.dit); if (b.xml && !/^M57/i.test(b.xml.nomenclature || 'M57')) notes.push('Budget en ' + b.xml.nomenclature.replace(/-.*$/, '') + ' : les comptes propres à cette nomenclature sont rangés selon la M57');
      if (b.facteur > 1) notes.push('Montants en ' + (b.facteur === 1e3 ? 'milliers' : 'millions') + ' d’euros, convertis en euros');
    }
    const H = { ordre: 14, rp: 15, sec: 0, sens: 1, chapitre: 2, compte: 3, fonction: 4, service: 5, libelle: 6, bp: 7, dm: 8, vo: 9, en: 10, re: 11, pr: 12, r1: 13 };
    const rows = tout.map(({ x, b }) => { const sens = sensDe(x) || (!x.compte && x.chapitre ? chapSens(x.chapitre) : null), sec = /^[67]\d/.test(x.compte) ? 'fonctionnement' : /^[12]\d/.test(x.compte) ? 'investissement' : x.secLu || (x.ctx.sec || ''); /* la classe du compte prime sur un titre */ return [sec, sens || '', x.chapitre || x.chapCtx || '', x.compte, x.fonction, b.map.service == null ? '' : String(x.r[b.map.service] || ''), x.lib || (x.compte ? '' : b.map.libelle == null && x.chapitre && C.CHAPITRES_M57[x.chapitre] || x.joint), ...[0, 1, 2, 3, 4, 5, 6].map(k => x.nums[k]), x.ordre, x.nums[7]]; });
    const date = o.date || blocs.map(b => b.date).filter(Boolean).filter(d => +d.slice(0, 4) === N).sort().pop();
    const ex = C.importerTableau([{ nom: '', lignes: rows, entete: -1 }], { section: 0, sens: 1, chapitre: 2, compte: 3, fonction: 4, service: 5, libelle: 6, bp: 7, dm: 8, vo: 9, en: 10, re: 11, ...(blocs.some(b => b.map.pr != null) ? { pr: 12 } : {}), r1: 13, ordre: 14, rp: 15 }, Object.assign({}, o, { annee: N, date, decoupe: true }));
    // schéma national : une ligne par opération ou par service non nommé ; même compte, même fonction, même sens : une seule ligne
    if (blocs.every(b => b.xml || b.titres.some(h => MT_SCDL[cle(h)]))) { const M = new Map(); ex.lignes = ex.lignes.filter(l => { const k = l.cle.replace(/\|\d+$/, m => l.cle.split('|').length > 7 ? '' : m), v = M.get(k); if (!v) { l.cle = k; M.set(k, l); return true; } for (const c of ['bp', 'vo', 'en', 're']) v[c] = Math.round((v[c] + l[c]) * 100) / 100; if (l.rp) v.rp = Math.round(((v.rp || 0) + l.rp) * 100) / 100; if (l.pr != null) v.pr = (v.pr || 0) + l.pr; for (const y in l.rea) if (l.rea[y] != null) v.rea[y] = (v.rea[y] || 0) + l.rea[y]; return false; }); }
    // chaque ligne écartée reste consultable : feuille, numéro de ligne, texte, montant
    ex.ecartees = ex.ecartees.map(e => { const t = tout[e.rang - 1]; return t ? { motif: e.motif, rang: t.x.i + 1, feuille: t.b.feuille, texte: t.x.lib || t.x.joint, v: t.x.nums, hors: e.hors } : e; }).concat(horsB.map(t => ({ motif: 'hors budget, selon le fichier', rang: t.x.i + 1, feuille: t.b.feuille, texte: t.x.lib || t.x.joint, v: t.x.nums })), totaux.map(t => ({ motif: 'totaux et sous-totaux', rang: t.x.i + 1, feuille: t.b.feuille, texte: t.x.joint, v: t.x.nums })));
    // preuve : chaque total du fichier doit être retrouvé dans les lignes gardées
    const mes = blocs.some(b => b.map.vo != null || b.map.bp != null || b.map.dm != null) ? 'vo' : 're', val = n => mes === 'vo' ? (n[2] != null ? n[2] : n[0] != null || n[1] != null || n[7] != null ? (n[0] || 0) + (n[1] || 0) + (n[7] || 0) : null) : n[4];
    const V = tout.map(({ x, b }) => ({ v: val(x.nums) || 0, s: sensDe(x) || (!x.compte && x.chapitre ? chapSens(x.chapitre) : C.sensDuCompte(x.compte, null)), c: x.chapitre || x.chapCtx || C.chapitreDuCompte(x.compte, sensDe(x)), e: /^[67]\d/.test(x.compte) ? 'F' : /^[12]\d/.test(x.compte) ? 'I' : x.secLu ? x.secLu[0].toUpperCase() : x.ctx.sec ? x.ctx.sec[0].toUpperCase() : x.compte ? C.sectionDuCompte(x.compte)[0].toUpperCase() : C.sectionDuChapitre(x.chapitre).slice(0, 1).toUpperCase(), b, k: x.compte, o: x.ordre }));
    const reel = x => x.o !== 'O' && !/^(?:00[12]|02[123]|04[0-3])$/.test(x.c) && !/^(?:00[12]|02[123])$/.test(x.k), som = p => V.reduce((s, x) => s + (p(x) ? x.v : 0), 0);
    const base = [() => true, x => x.s === 'D', x => x.s === 'R', x => x.e === 'F', x => x.e === 'I'].concat(...['D', 'R'].map(s => ['F', 'I'].map(e => x => x.s === s && x.e === e))).concat(blocs.map(b => x => x.b === b));
    // les totaux d'un logiciel comptent tantôt toutes les opérations, tantôt les seules opérations réelles
    const cribles = V.every(reel) ? base : base.concat(base.map(p => x => reel(x) && p(x)));
    const ecart = t => t.x.sorte === 'total' && REPORT.test(sa(t.x.joint)) && !TOTAL.test(sa(t.x.joint)), couverts = new Set();
    let bons = 0; const rates = [];
    for (const t of totaux) {
      const v = val(t.x.nums); if (v == null || !v || ecart(t) || t.x.hors || t.x.deduit) continue; const pres = a => Math.abs(a - v) <= Math.max(1, .0001 * Math.abs(v)); let ok = false;
      const P = cribles.concat(t.x.chapitre ? [null, 'D', 'R'].map(s => x => x.c === t.x.chapitre && (!s || x.s === s)) : [], t.x.compte ? [x => x.k !== t.x.compte && x.k.startsWith(t.x.compte)] : []);
      for (const p of P) if (pres(som(p))) { ok = true; V.forEach((x, k) => { if (p(x)) couverts.add(k); }); }
      if (!ok && !t.x.compte && [[() => true], [x => x.e === 'F'], [x => x.e === 'I']].some(([p]) => pres(Math.abs(som(x => x.s === 'R' && p(x)) - som(x => x.s === 'D' && p(x)))))) ok = true;   // « total général » qui est un résultat : recettes moins dépenses
      if (!ok) for (const pas of [-1, 1]) { let s = 0; const vus = []; for (let k = pas < 0 ? t.rang - 1 : t.rang; k >= 0 && k < V.length && !ok; k += pas) { s += V[k].v; vus.push(k); if (pres(s)) { ok = true; vus.forEach(q => couverts.add(q)); } } if (ok) break; }
      if (ok) bons++; else rates.push(t);
    }
    // RG-102 : un budget se vote en équilibre. Dépenses = recettes, section par section : la preuve que tout est lu, une seule fois
    const T4 = {}; for (const s of ['D', 'R']) for (const e of ['F', 'I']) T4[s + e] = Math.round(som(x => x.s === s && x.e === e) * 100) / 100; const ronds = V.every(x => Number.isInteger(x.v)), tol = x => Math.max(1, 2e-7 * x, ronds ? Math.min(V.length * .25, 1e-5 * x) : 0), proche = e => Math.abs(T4['D' + e] - T4['R' + e]) <= tol(T4['D' + e]), eD = T4.DF + T4.DI, eR = T4.RF + T4.RI;
    const tx = blocs.find(b => b.xml && b.xml.tete); if (tx) ex.tete = tx.xml.tete;
    ex.sommes = T4; if (mes === 'vo') { if (T4.DF > 0 && proche('F') && proche('I')) { ex.equilibre = [T4.DF, T4.DI]; ex.equilibreEcart = Math.max(Math.abs(T4.DF - T4.RF), Math.abs(T4.DI - T4.RI)); } else if (eD > 0 && T4.DF && T4.RF && Math.abs(eD - eR) <= tol(eD)) { ex.equilibre = [eD]; ex.equilibreEcart = Math.abs(eD - eR); }
      else if (T4.DF + T4.DI && T4.RF + T4.RI && (!V.every(reel) || V.length > 200 && blocs.some(b => b.nature === 'bp' && b.map.sens != null))) avert.push('Le voté ne s’équilibre pas : ' + [['F', 'en fonctionnement'], ['I', 'en investissement']].filter(([e]) => !proche(e)).map(([e, m]) => eu(T4['D' + e]) + ' de dépenses et ' + eu(T4['R' + e]) + ' de recettes ' + m).join(' ; ') + '. Vérifier qu’aucune ligne ne manque au fichier (restes à réaliser, résultat reporté)'); }
    // un budget n'a qu'un virement entre ses sections : plusieurs, et le fichier mélange des budgets ou des années
    const vir = [['023', 'D'], ['021', 'R']].map(([c, s]) => V.filter(x => (x.c === c || x.k === c) && x.s === s && x.v).length), fois = Math.max(...vir); if (fois > 1) avert.push('Le virement entre les sections (023 ou 021) est écrit ' + fois + ' fois : ce fichier mélange peut-être plusieurs budgets ou plusieurs années');
    const nD = V.filter(x => x.s === 'D' && x.v).length, nR = V.filter(x => x.s === 'R' && x.v).length; if (nD + nR >= 10 && !(nD && nR)) avert.push(nD ? 'Aucune recette dans ce fichier : seules les dépenses sont lues' : 'Aucune dépense dans ce fichier : seules les recettes sont lues');
    if (tout.length > 50 && tout.every(({ x }) => !x.compte && !x.chapitre)) avert.push('Ni compte ni chapitre dans ce tableau : les lignes sont reprises sur leur seul libellé. Est-ce bien un budget ?');
    if (nomAns.length === 1 && blocs.some(b => b.annee) && +nomAns[0] !== N) avert.push('Le nom du fichier ou de la feuille dit ' + nomAns[0] + ', son contenu dit ' + N + ' : vérifier l’année'); ex.anneeSupposee = !o.annee && !blocs.some(b => b.annee) && nomAns.length !== 1;
    // aucune ligne chiffrée ne disparaît sans être nommée
    const perdues = ex.ecartees.filter(e => !/ordre|totaux|hors budget/.test(e.motif)); if (perdues.length) avert.push(perdues.length + ' ligne(s) chiffrée(s) sans compte ni libellé : non reprises, par exemple la ligne ' + perdues[0].rang);
    if (rates.length) avert.push((rates.length > 1 ? rates.length + ' totaux du fichier ne sont pas retrouvés' : 'Un total du fichier n’est pas retrouvé') + ' : « ' + (rates[0].x.joint.slice(0, 50) || 'ligne ' + (rates[0].x.i + 1)) + ' », ' + eu(val(rates[0].x.nums)));
    if (illis.length) { const c = illis.filter(x => x.v === ILLISIBLE).length; if (c) avert.push(c + ' formule(s) sans résultat : ouvrir le fichier dans Excel, l’enregistrer, puis recommencer'); if (illis.length > c) { const x = illis.find(q => q.v !== ILLISIBLE); avert.push((illis.length - c) + ' montant(s) illisible(s), compté(s) à zéro : ligne ' + (x.i + 1) + (x.f ? ' de « ' + x.f + ' »' : '') + ', « ' + x.v.slice(0, 30) + ' »'); } }
    const sansS = tout.filter(({ x, b }) => !sensDe(x) && x.nums.some(Boolean) && (!x.compte && !/^(?:0(?:1[1-4]|2[1-4])|6\d|7\d+)$/.test(x.chapitre) || b.map.sens != null && !x.sensLu)).length; if (sansS) avert.push(sansS + ' ligne(s) sans indication de dépense ou de recette : sens déduit du compte, sinon comptées en dépenses');
    const amb = tout.filter(({ x }) => !sensDe(x) && /^(?:16|26|27|45)/.test(x.compte) && x.nums.some(Boolean)); if (amb.length) avert.push(amb.length + ' ligne(s) d’emprunt ou d’opération de tiers sans indication de sens, comptée(s) en dépenses : ' + amb.slice(0, 3).map(({ x }) => x.compte).join(', '));
    const plan = o.plan || {}, cles = Object.keys(plan); if (cles.length) { const inc = [...new Set(tout.map(({ x }) => x.compte).filter(Boolean))].filter(c => !plan[c] && !cles.some(k => k.startsWith(c)) && !plan[c.slice(0, -1)] && !plan[c.slice(0, -2)]); const inc2 = inc.filter(c => !/^45/.test(c)); if (inc2.length > 2 || inc2.length > .05 * tout.length) avert.push(inc.length + ' compte(s) absent(s) du plan M57 : ' + inc.slice(0, 4).join(', ') + (inc.length > 4 ? '…' : '')); else if (inc.length) notes.push(inc.length + ' compte(s) absent(s) du plan M57 : ' + inc.slice(0, 4).join(', ') + (inc.length > 4 ? '…' : '')); }
    if (N > 2100 || N < 2000) avert.push('Année du budget à préciser');
    ex.avertissements = (ex.avertissements || []).concat(avert); ex.notes = [...new Set(notes)]; ex.controle = bons && !rates.length ? (bons > 1 ? bons + ' totaux du fichier sont retrouvés' : 'Le total du fichier est retrouvé') : ''; ex.totauxVus = bons + rates.length; ex.complet = bons > 0 && !rates.length && V.every((x, k) => !x.v || couverts.has(k));
    if (date) ex.dateArrete = date;
    return ex;
  }
  return { lireClasseur, decoder, montant, styleNombres, correspondance, trouverTitres, preparer, importer, nommer, nommerDessus, nomPropre, choixDe, choisir, lireBudgetXML, sig, lettre, ILLISIBLE, AMOUNTS };
});
