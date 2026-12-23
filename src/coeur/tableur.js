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
  function decoder(u) {
    if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(u);
    if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder('utf-16be').decode(u);
    let z = 0; const n = Math.min(u.length, 400); for (let i = 1; i < n; i += 2) if (!u[i]) z++; if (n > 20 && z > n * .35) return new TextDecoder('utf-16le').decode(u);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { return new TextDecoder('windows-1252').decode(u); }   // les logiciels Windows écrivent encore en ANSI
  }
  async function lireClasseur(buf, nom, C) {
    const u = new Uint8Array(buf); if (!u.length) throw new Error('Le fichier est vide.');
    let R;
    if (u[0] === 0x50 && u[1] === 0x4B) {
      const z = await C.lireZip(buf);
      if (z.noms.includes('xl/workbook.xml')) R = await lireXlsx(z);
      else if (z.noms.includes('xl/workbook.bin')) throw new Error('Classeur binaire (.xlsb) : l’ouvrir dans Excel, puis « Enregistrer sous », « Classeur Excel (.xlsx) ».');
      else if (z.noms.includes('content.xml')) { const x = await z.lire('content.xml'); if (!/<office:spreadsheet\b/.test(x)) throw new Error('Ce fichier LibreOffice n’est pas un tableur.'); R = lireOds(x); }
      else if (z.noms.includes('word/document.xml')) throw new Error('C’est un document Word. Copier le tableau dans Excel, l’enregistrer, puis recommencer.');
      else throw new Error('Cette archive ne contient pas de tableur. L’extraire d’abord, puis ouvrir le fichier qu’elle contient.');
    } else if (u[0] === 0xD0 && u[1] === 0xCF && u[2] === 0x11 && u[3] === 0xE0) {
      const debut = new TextDecoder('latin1').decode(u.subarray(0, Math.min(u.length, 4e6))).replace(/\0/g, '');
      if (/EncryptedPackage/.test(debut)) throw new Error('Ce classeur est protégé par un mot de passe. L’ouvrir dans Excel, retirer le mot de passe, l’enregistrer, puis recommencer.');
      const o = lireOle(buf), f = o.lire('Workbook') || o.lire('Book'); if (!f) throw new Error('Ce fichier n’est pas un classeur Excel.'); R = lireBiff(f);
    } else if (u[0] === 0x25 && u[1] === 0x50 && u[2] === 0x44) throw new Error('C’est un PDF. Demander l’export Excel ou CSV au logiciel financier : un PDF ne se lit pas de façon fiable.');
    else {
      const t = decoder(u).replace(/^\ufeff/, ''), tete = t.slice(0, 5000);
      if (/urn:schemas-microsoft-com:office:spreadsheet/.test(tete)) R = lireXml2003(t);
      else if (/<(?:html|table|!doctype html)\b/i.test(tete)) R = lireHtml(t);
      else if (/^\s*<\?xml/.test(tete)) throw new Error('Ce fichier XML n’est pas un tableur.');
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
    let t = String(v).replace(/[\s\u00a0\u202f\u2007]/g, '').replace(/[−–—]/g, '-').replace(/^[‘’']/, ''), k = 1; if (t === '') return null;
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
  const PIEGE = /%|\b(?:taux|pourcentage|pct|reste|restes|rar|solde|disponibles?|dispo|ecarts?|evolution|variation|ratio|part|par habitant|cumul precedent|tva|date|annule|annulation)\b/;
  const AMOUNTS = ['bp', 'dm', 'vo', 'en', 're', 'pr', 'r1'];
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
    const pieces = titres.some(h => /^(?:date|fournisseurs?|tiers|facture|n facture|no facture|mandat|n mandat|no mandat|numero de mandat|beneficiaire)\b/.test(cle(h))) && !titres.some(h => /\b(?:bp|budget|vote|prevu|credits?|realise|mandate)\b/.test(cle(h)));
    const brut = titres.map(h => String(h == null ? '' : h).replace(/\s+/g, ' ').trim());
    const net = brut.map(h => { const s = sa(relatif(h)); if (PIEGE.test(s)) return ''; return s; });
    const vus = {}, noms = net.map(h => h.replace(/\bn moins 1\b/, 'n 1').replace(/\b(?:au|le)\s+\d{1,2}[/.\- ]\d{1,2}[/.\- ](20)?\d\d\b/, ' ').replace(/\b(?:somme|total|montant|cumul)\s+(?:des?|du|d)\s+/, '').replace(/\b(?:votes|votees|votee)\b/, 'vote').replace(/\b(?:realisees|realisee|realises)\b/, 'realise').replace(/\b(?:engagees|engagee|engages)\b/, 'engage').replace(/\b(?:payees?|payes|depense a ce jour|deja depense)\b/, 'paye').replace(/\bmandatees?\b|\bmandates\b/, 'mandate').replace(/\btitrees?\b|\btitres?\b|\bencaissees?\b|\bencaisses?\b|\brecouvre\b/, 'titre'));
    const m = C.proposerCorrespondance(noms.map((h, j) => {
      const s = net[j]; if (/\bn moins [2-4]\b/.test(s)) return ''; const y = an1(s); if (y && N && y !== N) { if (y === N + 1) return DE_CA.test(s) ? '' : 'proposition'; return y === N - 1 && DE_CA.test(s) ? 'realise n 1' : ''; } h = h.replace(/\b20\d\d\b/g, ' ').replace(/\s+/g, ' ').trim(); if (/^(?:ca|cfu|compte administratif|compte financier(?: unique)?)$/.test(cle(h)) && !y) return 'realise n 1'; if (pieces && /\b(?:montant|ttc|total)\b/.test(s)) return 'realise'; if (pieces && /\bmandats?\b|\bfactures?\b/.test(s)) return '';
      if (/\bn plus 1\b/.test(s)) return 'proposition'; if (/\bn moins 1\b/.test(s)) return /\b(ca|realise|mandate|paye|cfu|compte)\b/.test(h) || !/\b(bp|vote|prevu|dm|budget)\b/.test(h) ? 'realise n 1' : '';
      if (/^(cpt|cptes?|n|no|num|numero|art|imput|code|etiquettes de lignes)$/.test(cle(h))) return cle(h) === 'code' || cle(h) === 'n' ? (Object.keys(vus).length ? '' : (vus.c = 1, 'compte')) : 'compte';
      if (/^(quoi|poste|postes|depenses?|recettes?|type de depense|nom|lignes?|ligne budgetaire|rubriques?)$/.test(cle(h)) && j < 3) return 'libelle';
      if (/\bcredits? (?:consommes?|utilises?|depenses?|mandates?)\b/.test(cle(h))) return 'realise'; if (/^total(?: 20\d\d)?$/.test(cle(h))) return h.replace(/total/i, 'total vote');
      if (/^(cumul|a ce jour|depense|consommation|facture|factures)$/.test(cle(h))) return 'realise'; if (/^(credits?|montant|enveloppe|alloue|autorise|ouvert|inscrit|inscriptions?)\b/.test(cle(h)) && !/\d|engage|realise|mandate|titre|paye|consomme|liquide|depense|propos|demand/.test(cle(h))) return 'budget';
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
      const essais = [{ h: rows[i], fin: i }]; if (rows[i + 1] && ressembleTitre(rows[i + 1])) { const d = reunir(rows[i], rows[i + 1]); essais.push({ h: d, fin: i + 1, deux: true }); if (rows[i + 2] && ressembleTitre(rows[i + 2])) essais.push({ h: reunir(d, rows[i + 2]), fin: i + 2, deux: true }); }
      for (const e of essais) { const map = correspondance(e.h, C, colonnesTexte(rows, e.fin + 1), haut); if (!aMontant(map)) continue; const s = nbChamps(map) + (map.compte != null ? 1.5 : 0) - (e.deux ? .6 : 0) - i / 1000; if (!best || s > best.s) best = { s, i, fin: e.fin, titres: e.h.map(v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim()), map }; }
    }
    return best;
  }
  const estCompte = v => /^\s*'?[1267]\d{2,7}(?:\.0)?\s*$/.test(String(v == null ? '' : v));
  /* sans titre pour le compte ou le libellé : on regarde ce que contiennent les colonnes */
  function parContenu(rows, d, map, larg) {
    const prises = new Set(AMOUNTS.concat('compte', 'libelle', 'chapitre', 'fonction', 'section', 'sens', 'service').map(k => map[k]).filter(j => j != null)), E = rows.slice(d, d + 400); const note = [];
    for (let j = 0; j < larg; j++) { if (prises.has(j)) continue; const V = E.map(r => r[j]).filter(v => !vide(v)); if (V.length < 3) continue; note.push({ j, c: V.filter(v => estCompte(v) || /^\s*\d{3,7}\s*[-–:]\s*\D/.test(String(v))).length / V.length, t: V.filter(v => typeof v === 'string' && /[a-zà-ÿ]{3}/i.test(v)).length / V.length, n: V.length }); }
    if (map.compte == null) { const c = note.filter(x => x.c >= .6).sort((a, b) => b.c - a.c || a.j - b.j)[0]; if (c) { map.compte = c.j; note.splice(note.indexOf(c), 1); } }
    if (map.libelle == null) { const c = note.filter(x => x.t >= .7).sort((a, b) => b.n * b.t - a.n * a.t || a.j - b.j)[0]; if (c) map.libelle = c.j; }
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
  function analyserFeuille(F, C) {
    const rows = F.lignes, T = trouverTitres(rows, C, F.nom); if (!T) return { nom: F.nom, lignes: rows, blocs: [], cachee: F.cachee };
    const larg = Math.max(...rows.slice(T.i, T.i + 60).map(r => r.length), T.titres.length), dessus = rows.slice(0, T.i), H = T.titres, K = H.map(cle), debut = T.fin + 1;
    const txt = dessus.map(r => r.filter(v => typeof v === 'string').join(' ')).concat(H, [F.nom]).join(' \n '), s = sa(txt);
    const facteur = /\ben (?:millions|m€)|\bmillions d euros/.test(s) ? 1e6 : /\ben (?:milliers|k€|keuros?|k euros?)|\bmilliers d euros|\(k€\)|\bk€/.test(s) ? 1e3 : 1;
    const annee = T.map.$annee || null;
    const base = { feuille: F.nom, lignes: rows, titres: H, entete: T.fin, facteur, annee, date: dateDans(txt), ctx: contexte(F.nom) }; let blocs = [];
    // colonne « Exercice » avec plusieurs années : la dernière ; colonne « Budget » avec plusieurs noms : à signaler
    const valeurs = j => { const M = new Map(); rows.slice(debut).forEach(r => { if (!vide(r[j])) { const v = String(r[j]).trim(); M.set(v, (M.get(v) || 0) + 1); } }); return M; };
    const jAn = K.findIndex(k => /^(?:exercice|annee|exer|an)$/.test(k)); if (jAn >= 0) { const Y = [...valeurs(jAn).keys()].map(v => +(/\b(20\d\d)\b/.exec(v) || [])[1]).filter(Boolean), y = [...new Set(Y)].sort(); if (y.length) { base.annee = y[y.length - 1]; if (y.length > 1) { base.colAn = jAn; base.alerte = 'Plusieurs années dans la même feuille : seule ' + base.annee + ' est gardée'; } } }
    const jB = K.findIndex(k => /^(?:budget|code budget|libelle budget|nom du budget|collectivite)$/.test(k)); if (jB >= 0) { const V = valeurs(jB), n = [...V.keys()].filter(v => /[a-z]/i.test(v) && !TOTAL.test(sa(v))); if (n.length > 1 && n.length < 12) base.alerte = 'Plusieurs budgets dans la même feuille : ' + n.slice(0, 4).join(', ') + '. Les séparer avant de les ouvrir'; }
    // dépenses et recettes côte à côte : le titre du compte (ou du libellé) revient plus loin
    const pivot = T.map.compte != null ? T.map.compte : T.map.libelle, suivants = pivot == null ? [] : K.map((h, j) => j).filter(j => j > pivot && K[j] && K[j] === K[pivot]);
    if (suivants.length) {
      const avant = pivot - K.findIndex(h => h), dep = [pivot].concat(suivants).map(j => Math.max(0, j - avant));
      dep.forEach((a, q) => { const b = dep[q + 1] || larg, h = H.map((x, j) => j >= a && j < b ? x : ''), map = correspondance(h, C, null, T.map.$annee); if (!aMontant(map)) return; const t = dessus.concat([rows[T.i]]).map(r => r.slice(a, b).filter(v => typeof v === 'string').join(' ')).join(' '); blocs.push(Object.assign({}, base, { map: parContenu(rows.map(r => r.map((v, j) => j >= a && j < b ? v : '')), debut, map, b), ctx: Object.assign({}, base.ctx, contexte(t)), titres: h, part: contexte(t).sens === 'R' ? 'recettes' : contexte(t).sens === 'D' ? 'dépenses' : 'partie ' + (q + 1), morceau: [a, b] })); });
    } else {
      // une colonne pour les dépenses, une autre pour les recettes
      const cD = H.map(h => /\bdepenses?\b/.test(sa(h)) && !PIEGE.test(sa(h))), cR = H.map(h => /\brecettes?\b/.test(sa(h)) && !PIEGE.test(sa(h)));
      const colonnesDR = cD.some(Boolean) && cR.some(Boolean) && T.map.sens == null && H.some((h, j) => (cR[j] || cD[j]) && rows.slice(debut, debut + 60).some(r => estNombre(r[j])));
      if (colonnesDR) for (const [sens, garde, autre, mot] of [['D', cD, cR, 'dépenses'], ['R', cR, cD, 'recettes']]) {
        const h = H.map((x, j) => autre[j] ? '' : garde[j] ? (cle(x).replace(/\b(?:depenses?|recettes?)\b/g, ' ').replace(/\b(?:de|des|en|prevues?|previsionnel(?:le)?s?)\b/g, m => /^prev/.test(m) ? 'prevu' : ' ').trim() || 'budget') : x), map = correspondance(h, C, null, T.map.$annee);
        blocs.push(Object.assign({}, base, { map: parContenu(rows, debut, map, larg), force: sens, titres: H.map((x, j) => autre[j] ? '' : x), part: mot, siMontant: true }));
      }
      else blocs.push(Object.assign({}, base, { map: parContenu(rows, debut, T.map, larg) }));
    }
    blocs = blocs.filter(b => b.map.compte != null || b.map.libelle != null || b.map.chapitre != null);
    return { nom: F.nom, lignes: rows, blocs, cachee: F.cachee };
  }
  const sig = b => b.titres.map(cle).join('|') + (b.part ? '#' + b.part : '');

  /* ---------- RG-85 : sous-totaux ---------- */
  const CTX_SEUL = /^(?:total (?:des |de )?)?(?:depenses?|recettes?|section|fonctionnement|investissement|exploitation|mouvements?|reels?|operations?|de|du|des|d|la|les|et|budget|principal|general|\s)+$/;
  const TOTAL = /^\s*(?:sous[- ]?tota(?:l|ux)|tota(?:l|ux)|s\/\s?t|st|ss[- ]?t(?:otal)?)\b/, REPORT = /^\s*(?:reports?|soldes?|resultats?|cumul|ensemble|ecarts?|differences?|equilibre|balance|excedents?|deficits?)\b/;
  function lignesDuBloc(b, C) {
    const { map, lignes: rows } = b, g = (r, k) => map[k] == null ? '' : r[map[k]] == null ? '' : r[map[k]], [a, z] = b.morceau || [0, COL_MAX];
    const textes = []; for (let i = b.entete + 1; i < rows.length && textes.length < 4000; i++) for (const k of AMOUNTS) { const v = g(rows[i], k); if (typeof v === 'string' && v) textes.push(v); }
    const style = styleNombres(textes), S = []; let ctx = Object.assign({}, b.ctx), chapCtx = '';
    for (let i = b.entete + 1; i < rows.length; i++) {
      const r = rows[i].slice(0, z).map((v, j) => j < a ? '' : v), pleins = r.filter(v => !vide(v)); if (!pleins.length) continue;
      if (b.titres.filter(Boolean).length > 2 && b.titres.every((t, j) => !t || cle(r[j]) === cle(t))) continue;     // titres répétés à chaque page
      const lus = AMOUNTS.map(k => montant(g(r, k), style)), illis = AMOUNTS.filter((k, q) => Number.isNaN(lus[q])), nums = lus.map(v => Number.isNaN(v) ? null : v == null ? null : v * b.facteur);
      if (map.$enPlus && nums[3] != null) nums[3] += nums[4] || 0;
      if (b.colAn != null && !vide(r[b.colAn]) && !String(r[b.colAn]).includes(String(b.annee))) continue;      // export de plusieurs exercices : une seule année
      const textesLigne = r.filter((v, j) => !vide(v) && !AMOUNTS.some(k => map[k] === j)).map(String), joint = textesLigne.join(' ');
      const imp = C.decouperImputation(g(r, 'compte')), chapBrut = String(g(r, 'chapitre')).replace(/\.0$/, ''), chapNum = (/\d{2,4}/.exec(chapBrut) || [''])[0];
      let compte = imp.compte || (estCompte(g(r, 'compte')) && !C.CHAPITRES_M57[String(g(r, 'compte')).trim()] ? String(g(r, 'compte')).replace(/\D/g, '') : ''), chapitre = chapNum || imp.chapitre || '';
      if (!compte && !chapitre && typeof g(r, 'compte') !== 'undefined') { const q = /^\s*(?:chap(?:itre)?\.?\s*)?(\d{2,3})\b/i.exec(String(g(r, 'compte')) || String(g(r, 'libelle'))); if (q && C.CHAPITRES_M57[q[1]]) chapitre = q[1]; }
      const o = { i, r, nums, illis, compte, chapitre, fonction: String(g(r, 'fonction') || imp.fonction || '').replace(/\s/g, ''), lib: String(g(r, 'libelle') || imp.libelle || '').trim(), code: String(g(r, 'compte')), joint, sensLu: sa(g(r, 'sens')), secLu: sa(g(r, 'section')) };
      const titre = nums.every(v => v == null) && !compte && pleins.length <= 4 && pleins.every(v => typeof v === 'string'); if (titre) { o.joint = pleins.join(' '); if (!chapitre) { const q = /\bchap(?:itre)?\.?\s*(\d{2,3})\b/i.exec(o.joint); if (q) chapitre = q[1]; } }
      if (nums.every(v => v == null) && (!illis.length || titre)) { if (!compte && pleins.length <= 4) { const joint = o.joint; const c = contexte(joint); if (c.sens || c.sec) { ctx = Object.assign({}, b.ctx, c.sec && !c.sens ? { sens: undefined } : {}, ctx.sec && !c.sec ? { sec: ctx.sec } : {}, c); chapCtx = ''; } if (!compte && chapitre) chapCtx = chapitre; } else if (compte) { S.push(Object.assign(o, { ctx, sorte: 'vide' })); } continue; }
      if (nums.every(v => v == null) && !compte && !o.lib) continue;
      const total = textesLigne.some(t => TOTAL.test(sa(t)) || !compte && !chapitre && REPORT.test(sa(t))), seul = !compte && CTX_SEUL.test(cle(joint) || 'x');
      if (seul && !total) { const c = contexte(joint); ctx = Object.assign({}, b.ctx, c.sec && !c.sens && ctx.sens ? { sens: ctx.sens } : {}, c); }
      if (b.siMontant && nums.every(v => !v)) continue;
      S.push(Object.assign(o, { ctx: b.force ? Object.assign({}, ctx, { sens: b.force }) : ctx, sorte: total || seul ? 'total' : compte ? 'compte' : chapitre ? 'chapitre' : 'libelle', chapCtx: compte ? chapCtx : '' }));
    }
    // un chapitre, ou un compte plus court, dont le détail est présent ailleurs dans le bloc est un sous-total
    const ref = o => { const v = o.nums[2] != null ? o.nums[2] : (o.nums[0] || 0) + (o.nums[1] || 0) || o.nums[4]; return v == null ? 0 : v; };
    const D = S.filter(o => o.sorte === 'compte'), parChap = new Map();
    for (const o of D) { const c = o.chapitre || o.chapCtx || C.chapitreDuCompte(o.compte, sensDe(o)); parChap.set(c, (parChap.get(c) || 0) + 1); }
    for (const o of S) if (o.sorte === 'chapitre' && (parChap.has(o.chapitre) || D.some(x => x.compte.startsWith(o.chapitre)))) o.sorte = 'total';
    // une ligne sans compte dont tous les montants sont la somme des lignes qui suivent, ou qui précèdent : un sous-total sans le mot « total »
    if (D.length >= 3) S.forEach((o, q) => {
      if (o.sorte !== 'chapitre' && o.sorte !== 'libelle' || o.compte || !ref(o)) return;
      for (const pas of [1, -1]) { const t = AMOUNTS.map(() => 0); let n = 0; for (let k = q + pas; k >= 0 && k < S.length; k += pas) { if (S[k].sorte === 'vide' || S[k].sorte === 'total') continue; if (S[k].sorte !== 'compte') break; S[k].nums.forEach((v, j) => { t[j] += v || 0; }); n++; if (o.nums.every((v, j) => v == null || Math.abs(v - t[j]) < .05 * b.facteur + .001) && n) { o.sorte = 'total'; return; } } }
    });
    const tri = D.slice().sort((x, y) => x.compte < y.compte ? -1 : 1), M = new Map(); tri.forEach((o, k) => { if (!M.has(o.compte)) M.set(o.compte, k); });
    for (const o of D) {
      const fils = []; for (let k = M.get(o.compte); k < tri.length && tri[k].compte.startsWith(o.compte); k++) if (tri[k].compte.length > o.compte.length && tri[k].sorte === 'compte' && memeSens(tri[k], o) && (!tri[k].chapitre || !o.chapitre || tri[k].chapitre === o.chapitre)) fils.push(tri[k]);
      if (!fils.length) continue; const bouts = fils.filter(x => !fils.some(y => y !== x && y.compte.length > x.compte.length && y.compte.startsWith(x.compte)));
      const t = bouts.reduce((s, x) => s + ref(x), 0); if (Math.abs(t - ref(o)) <= .05 * b.facteur && ref(o)) o.regroupe = true;
    }
    D.forEach(o => { if (o.regroupe) o.sorte = 'total'; });
    // « 60 Achats », « 62 Autres services » : un numéro court qui vaut la somme de ses comptes
    S.forEach(o => { if (o.sorte !== 'chapitre' && o.sorte !== 'libelle' || !ref(o)) return; const code = /^\s*(\d{1,3})\b/.exec(o.code) || /^\s*(\d{2,3})\b/.exec(o.joint); if (!code) return;
      const F = D.filter(x => x.sorte === 'compte' && x.compte.startsWith(code[1]) && memeSens(x, o)); if (F.length && Math.abs(F.reduce((t, x) => t + ref(x), 0) - ref(o)) < .05 * b.facteur + .001) o.sorte = 'total'; });
    return { S, style };
  }
  const sensDe = o => /^r|recette|titre/.test(o.sensLu) ? 'R' : /^d|depense|mandat/.test(o.sensLu) ? 'D' : o.ctx.sens || null, memeSens = (x, y) => { const a = sensDe(x), b = sensDe(y); return !a || !b || a === b; };

  /* choix proposés : quelles feuilles prendre, avec quelles colonnes ; tout reste modifiable à l'écran */
  function preparer(feuilles, C) {
    const A = feuilles.map(F => analyserFeuille(F, C));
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

  /* ---------- RG-86 : importer et prouver ---------- */
  const eu = v => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0€';
  function importer(A, C, o) {
    o = o || {}; const blocs = [].concat(...A.filter(a => a.prendre).map(a => a.blocs)); if (!blocs.length) throw new Error('Aucune colonne de montant reconnue. Vérifier que la feuille a une ligne de titres : compte, libellé, voté, réalisé.');
    if (!blocs.some(b => aMontant(b.map))) throw new Error('Choisir au moins une colonne de montant : prévu, voté ou réalisé.'); if (!blocs.some(b => b.map.compte != null || b.map.libelle != null || b.map.chapitre != null)) throw new Error('Choisir la colonne du compte, ou celle du libellé.');
    const f = {}; blocs.forEach(b => { if (b.annee) f[b.annee] = (f[b.annee] || 0) + b.lignes.length; }); const deNom = /\b(20\d\d)\b/.exec((o.fichier || '').replace(/[_-]/g, ' '));
    const N = +(o.annee || Object.keys(f).sort((x, y) => f[y] - f[x])[0] || (deNom && deNom[1])) || new Date().getFullYear(), avert = [], notes = [], tout = [], totaux = [], illis = [];
    for (const b of blocs) {
      const { S } = b.lu && b.lu.map === JSON.stringify(b.map) ? b.lu : (b.lu = Object.assign(lignesDuBloc(b, C), { map: JSON.stringify(b.map) }));
      const F = { nom: b.feuille, entete: -1, lignes: [], normal: [] };
      for (const x of S) {
        x.illis.forEach(k => illis.push({ f: b.feuille, i: x.i, v: String(x.r[b.map[k]]) }));
        if (x.sorte === 'total') { totaux.push({ x, b, rang: tout.length + F.normal.length }); continue; } if (x.sorte === 'vide') continue;
        F.normal.push(x);
      }
      F.normal.forEach(x => tout.push({ x, b }));
      if (b.alerte) avert.push(b.alerte);
      if (b.facteur > 1) notes.push('Montants en ' + (b.facteur === 1e3 ? 'milliers' : 'millions') + ' d’euros, convertis en euros');
    }
    const H = { sec: 0, sens: 1, chapitre: 2, compte: 3, fonction: 4, service: 5, libelle: 6, bp: 7, dm: 8, vo: 9, en: 10, re: 11, pr: 12, r1: 13 };
    const rows = tout.map(({ x, b }) => { const sens = sensDe(x), sec = /^[67]\d/.test(x.compte) ? 'fonctionnement' : /^[12]\d/.test(x.compte) ? 'investissement' : x.secLu || (x.ctx.sec || ''); /* la classe du compte prime sur un titre */ return [sec, sens || '', x.chapitre || x.chapCtx || '', x.compte, x.fonction, b.map.service == null ? '' : String(x.r[b.map.service] || ''), x.lib || (x.compte ? '' : x.joint), ...[0, 1, 2, 3, 4, 5, 6].map(k => x.nums[k])]; });
    const date = o.date || blocs.map(b => b.date).filter(Boolean).filter(d => +d.slice(0, 4) === N).sort().pop();
    const ex = C.importerTableau([{ nom: '', lignes: rows, entete: -1 }], { section: 0, sens: 1, chapitre: 2, compte: 3, fonction: 4, service: 5, libelle: 6, bp: 7, dm: 8, vo: 9, en: 10, re: 11, ...(blocs.some(b => b.map.pr != null) ? { pr: 12 } : {}), r1: 13 }, Object.assign({}, o, { annee: N, date, decoupe: true }));
    // chaque ligne écartée reste consultable : feuille, numéro de ligne, texte, montant
    ex.ecartees = ex.ecartees.map(e => { const t = tout[e.rang - 1]; return t ? { motif: e.motif, rang: t.x.i + 1, feuille: t.b.feuille, texte: t.x.lib || t.x.joint, v: t.x.nums } : e; }).concat(totaux.map(t => ({ motif: 'totaux et sous-totaux', rang: t.x.i + 1, feuille: t.b.feuille, texte: t.x.joint, v: t.x.nums })));
    // preuve : chaque total du fichier doit être retrouvé dans les lignes gardées
    const mes = blocs.some(b => b.map.vo != null || b.map.bp != null) ? 'vo' : 're', val = n => mes === 'vo' ? (n[2] != null ? n[2] : n[0] != null || n[1] != null ? (n[0] || 0) + (n[1] || 0) : null) : n[4];
    const V = tout.map(({ x, b }) => ({ v: val(x.nums) || 0, s: sensDe(x) || C.sensDuCompte(x.compte, null), c: x.chapitre || x.chapCtx || C.chapitreDuCompte(x.compte, sensDe(x)), e: x.secLu ? (/^i|invest/.test(x.secLu) ? 'I' : 'F') : x.ctx.sec ? (x.ctx.sec[0] === 'i' ? 'I' : 'F') : x.compte ? C.sectionDuCompte(x.compte)[0].toUpperCase() : '', b, k: x.compte }));
    const reel = x => !/^(?:00[12]|02[123]|04[0-3])$/.test(x.c) && !/^(?:00[12]|02[123])$/.test(x.k), som = p => V.reduce((s, x) => s + (p(x) ? x.v : 0), 0);
    const base = [() => true, x => x.s === 'D', x => x.s === 'R', x => x.e === 'F', x => x.e === 'I'].concat(...['D', 'R'].map(s => ['F', 'I'].map(e => x => x.s === s && x.e === e))).concat(blocs.map(b => x => x.b === b));
    // les totaux d'un logiciel comptent tantôt toutes les opérations, tantôt les seules opérations réelles
    const cribles = V.every(reel) ? base : base.concat(base.map(p => x => reel(x) && p(x)));
    const ecart = t => t.x.sorte === 'total' && REPORT.test(sa(t.x.joint)) && !TOTAL.test(sa(t.x.joint)), couverts = new Set();
    let bons = 0; const rates = [];
    for (const t of totaux) {
      const v = val(t.x.nums); if (v == null || !v || ecart(t)) continue; const pres = a => Math.abs(a - v) <= Math.max(1, .0001 * Math.abs(v)); let ok = false;
      const P = cribles.concat(t.x.chapitre ? [null, 'D', 'R'].map(s => x => x.c === t.x.chapitre && (!s || x.s === s)) : [], t.x.compte ? [x => x.k !== t.x.compte && x.k.startsWith(t.x.compte)] : []);
      for (const p of P) if (pres(som(p))) { ok = true; V.forEach((x, k) => { if (p(x)) couverts.add(k); }); }
      if (!ok) for (const pas of [-1, 1]) { let s = 0; const vus = []; for (let k = pas < 0 ? t.rang - 1 : t.rang; k >= 0 && k < V.length && !ok; k += pas) { s += V[k].v; vus.push(k); if (pres(s)) { ok = true; vus.forEach(q => couverts.add(q)); } } if (ok) break; }
      if (ok) bons++; else rates.push(t);
    }
    // aucune ligne chiffrée ne disparaît sans être nommée
    const perdues = ex.ecartees.filter(e => !/ordre|totaux/.test(e.motif)); if (perdues.length) avert.push(perdues.length + ' ligne(s) chiffrée(s) sans compte ni libellé : non reprises, par exemple la ligne ' + perdues[0].rang);
    if (rates.length) avert.push((rates.length > 1 ? rates.length + ' totaux du fichier ne sont pas retrouvés' : 'Un total du fichier n’est pas retrouvé') + ' : « ' + (rates[0].x.joint.slice(0, 50) || 'ligne ' + (rates[0].x.i + 1)) + ' », ' + eu(val(rates[0].x.nums)));
    if (illis.length) { const c = illis.filter(x => x.v === ILLISIBLE).length; if (c) avert.push(c + ' formule(s) sans résultat : ouvrir le fichier dans Excel, l’enregistrer, puis recommencer'); if (illis.length > c) { const x = illis.find(q => q.v !== ILLISIBLE); avert.push((illis.length - c) + ' montant(s) illisible(s), compté(s) à zéro : ligne ' + (x.i + 1) + (x.f ? ' de « ' + x.f + ' »' : '') + ', « ' + x.v.slice(0, 30) + ' »'); } }
    const sansS = tout.filter(({ x }) => !sensDe(x) && !C.sensDuCompte(x.compte, null) || !x.compte && !x.chapitre && !sensDe(x)).length; if (sansS) avert.push(sansS + ' ligne(s) sans indication de dépense ou de recette : comptées en dépenses');
    const amb = tout.filter(({ x }) => !sensDe(x) && /^(?:16|26|27|45)/.test(x.compte) && x.nums.some(Boolean)); if (amb.length) avert.push(amb.length + ' ligne(s) d’emprunt ou d’opération de tiers sans indication de sens, comptée(s) en dépenses : ' + amb.slice(0, 3).map(({ x }) => x.compte).join(', '));
    const plan = o.plan || {}, cles = Object.keys(plan); if (cles.length) { const inc = [...new Set(tout.map(({ x }) => x.compte).filter(Boolean))].filter(c => !plan[c] && !cles.some(k => k.startsWith(c)) && !plan[c.slice(0, -1)] && !plan[c.slice(0, -2)]); if (inc.length) avert.push(inc.length + ' compte(s) absent(s) du plan M57 : ' + inc.slice(0, 4).join(', ') + (inc.length > 4 ? '…' : '')); }
    if (N > 2100 || N < 2000) avert.push('Année du budget à préciser');
    ex.avertissements = (ex.avertissements || []).concat(avert); ex.notes = [...new Set(notes)]; ex.controle = bons && !rates.length ? (bons > 1 ? bons + ' totaux du fichier sont retrouvés' : 'Le total du fichier est retrouvé') : ''; ex.totauxVus = bons + rates.length; ex.complet = bons > 0 && !rates.length && V.every((x, k) => !x.v || couverts.has(k));
    if (date) ex.dateArrete = date;
    return ex;
  }
  return { lireClasseur, decoder, montant, styleNombres, correspondance, trouverTitres, preparer, importer, sig, lettre, ILLISIBLE, AMOUNTS };
});
