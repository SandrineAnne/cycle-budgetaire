/* ==========================================================================
   Lire un budget en PDF : le texte et sa place dans la page, puis les tableaux de la maquette officielle ou d'un état imprimé
   Sans bibliothèque, sans interface, sans réseau. Règles RG-117 à RG-119 de SPEC.md.
   Rien n'est deviné : chaque chapitre est recalculé à partir de ses articles et comparé au total imprimé.
   ========================================================================== */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.LirePDF = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PAGES_MAX = 600;

  /* ---------- 1. les objets du fichier ---------- */
  const BLANC = /[\0\t\n\f\r ]/, DELIM = /[()<>[\]{}/%]/;
  class Nom { constructor(n) { this.n = n; } } class Ref { constructor(n) { this.n = n; } } class Mot { constructor(m) { this.m = m; } }
  /* lecteur d'éléments : sert aux objets, aux contenus de page et aux tables de caractères */
  function lecteur(s, i) {
    const L = { i: i || 0, s };
    const blancs = () => { for (;;) { while (L.i < s.length && BLANC.test(s[L.i])) L.i++; if (s[L.i] === '%') { while (L.i < s.length && s[L.i] !== '\n' && s[L.i] !== '\r') L.i++; } else return; } };
    L.lire = function (prof) {
      blancs(); if (L.i >= s.length) return undefined; const c = s[L.i]; if ((prof || 0) > 60) throw new Error('structure trop profonde');
      if (c === '/') { let j = ++L.i; while (j < s.length && !BLANC.test(s[j]) && !DELIM.test(s[j])) j++; const n = s.slice(L.i, j).replace(/#([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))); L.i = j; return new Nom(n); }
      if (c === '(') { let p = 1, r = ''; L.i++; while (L.i < s.length && p) { const d = s[L.i++]; if (d === '\\') { const e = s[L.i++]; if (e >= '0' && e <= '7') { let o = e; while (o.length < 3 && s[L.i] >= '0' && s[L.i] <= '7') o += s[L.i++]; r += String.fromCharCode(parseInt(o, 8) & 255); } else if (e === '\r') { if (s[L.i] === '\n') L.i++; } else if (e !== '\n') r += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[e] || e; } else { if (d === '(') p++; if (d === ')') p--; if (p) r += d; } } return r; }
      if (c === '<' && s[L.i + 1] === '<') { L.i += 2; const o = {}; for (;;) { const k = L.lire((prof || 0) + 1); if (k === undefined || k instanceof Mot && k.m === '>>') return o; if (!(k instanceof Nom)) continue; let v = L.lire((prof || 0) + 1); if (v instanceof Mot && v.m === '>>') return o; if (typeof v === 'number') { const m = /^\s+(\d+)\s+R(?![A-Za-z])/.exec(s.slice(L.i, L.i + 24)); if (m) { L.i += m[0].length; v = new Ref(v); } } o[k.n] = v; } }
      if (c === '<') { const j = s.indexOf('>', L.i), h = s.slice(L.i + 1, j < 0 ? s.length : j).replace(/[^0-9a-f]/gi, ''); L.i = j < 0 ? s.length : j + 1; let r = ''; for (let k = 0; k < h.length; k += 2) r += String.fromCharCode(parseInt((h.slice(k, k + 2) + '0').slice(0, 2), 16)); const x = new String(r); x.hexa = true; return x; }   // eslint-disable-line no-new-wrappers
      if (c === '[') { L.i++; const a = []; for (;;) { const v = L.lire((prof || 0) + 1); if (v === undefined || v instanceof Mot && v.m === ']') return a; if (v instanceof Mot && v.m === 'R' && a.length > 1) { a.pop(); a.push(new Ref(a.pop())); } else a.push(v); } }
      if (c === '>' && s[L.i + 1] === '>') { L.i += 2; return new Mot('>>'); }
      if (c === ']' || c === ')' || c === '>' || c === '{' || c === '}') { L.i++; return new Mot(c); }
      let j = L.i; while (j < s.length && !BLANC.test(s[j]) && !DELIM.test(s[j])) j++; const m = s.slice(L.i, j); L.i = j;
      if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(m)) return Number(m); if (/^[+-]{2}\d/.test(m)) return Number(m.replace(/^[+-]+/, '-')); if (m === 'true') return true; if (m === 'false') return false; if (m === 'null') return null; return new Mot(m);
    };
    return L;
  }
  const latin = u8 => { let r = ''; for (let i = 0; i < u8.length; i += 32768) r += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return r; }, octets = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  async function gonfler(u8) {                                               // un flux abîmé à la fin garde ce qui a été lu
    for (const f of ['deflate', 'deflate-raw']) {
      const M = []; try { const d = new DecompressionStream(f), w = d.writable.getWriter(); w.write(f === 'deflate' ? u8 : u8.subarray(2)).catch(() => {}); w.close().catch(() => {}); const r = d.readable.getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; M.push(value); } } catch (e) { if (!M.length) continue; }
      const n = M.reduce((a, m) => a + m.length, 0), t = new Uint8Array(n); let k = 0; for (const m of M) { t.set(m, k); k += m.length; } return t;
    }
    return new Uint8Array(0);
  }
  function ascii85(s) { const o = []; let b = [], i = s.indexOf('<~') === 0 ? 2 : 0; for (; i < s.length; i++) { const c = s[i]; if (c === '~') break; if (BLANC.test(c)) continue; if (c === 'z' && !b.length) { o.push(0, 0, 0, 0); continue; } b.push(c.charCodeAt(0) - 33); if (b.length === 5) { let n = 0; b.forEach(x => { n = n * 85 + x; }); o.push(n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255); b = []; } } if (b.length > 1) { const k = b.length; while (b.length < 5) b.push(84); let n = 0; b.forEach(x => { n = n * 85 + x; }); [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255].slice(0, k - 1).forEach(x => o.push(x)); } return Uint8Array.from(o); }
  function lzw(u, tot) { const o = []; let D = [], w = 9, bits = 0, nb = 0, av = null; const raz = () => { D = []; for (let i = 0; i < 256; i++) D.push([i]); D.push(null, null); w = 9; av = null; }; raz(); for (let i = 0; i < u.length;) { while (nb < w && i < u.length) { bits = (bits << 8 | u[i++]) >>> 0; nb += 8; if (nb > 24) break; } if (nb < w) break; const c = bits >>> (nb - w) & ((1 << w) - 1); nb -= w; bits &= (1 << nb) - 1; if (c === 256) { raz(); continue; } if (c === 257) break; const e = D[c] || (av ? av.concat(av[0]) : null); if (!e) break; for (const x of e) o.push(x); if (av) D.push(av.concat(e[0])); av = e; const t = D.length + (tot ? 1 : 0); w = t >= 2048 ? 12 : t >= 1024 ? 11 : t >= 512 ? 10 : 9; } return Uint8Array.from(o); }

  async function ouvrir(buf) {
    const u8 = new Uint8Array(buf), s = latin(u8), O = new Map(); let enc = false;
    if (!/%PDF-\d/.test(s.slice(0, 1024))) throw new Error('Ce fichier n’est pas un PDF.');
    const re = /(?:^|[\s>])(\d+)\s+(\d+)\s+obj\b/g; let m; const lus = [];
    while ((m = re.exec(s))) lus.push([+m[1], m.index + m[0].length]);
    for (const [n, i] of lus) O.set(n, { i });                               // la dernière définition l'emporte (fichier modifié puis réenregistré)
    const tete = /\/Encrypt\b/.test(s);
    const P = { O, s, u8 };
    P.obj = function (r) { if (!(r instanceof Ref)) return r; const e = O.get(r.n); if (!e) return null; if ('v' in e) return e.v; const L = lecteur(s, e.i); e.v = null; try { e.v = L.lire(); } catch (x) { return null; } if (e.v && typeof e.v === 'object') { const z = /^\s*stream(\r\n|\n|\r)?/.exec(s.slice(L.i, L.i + 40)); if (z) e.f = L.i + z[0].length; } return e.v; };
    P.flux = async function (r) {
      const e = r instanceof Ref ? O.get(r.n) : null, d = P.obj(r); if (!e || !d || e.f == null) return new Uint8Array(0); if (e.d) return e.d;
      let n = P.obj(d.Length); const fin = () => { const j = s.indexOf('endstream', e.f); return j < 0 ? s.length : j; }; if (typeof n !== 'number' || !/^\s*endstream/.test(s.slice(e.f + n, e.f + n + 20))) n = fin() - e.f;
      let u = u8.subarray(e.f, e.f + n); const F = [].concat(P.obj(d.Filter) || []).map(x => (P.obj(x) || {}).n), Q = [].concat(P.obj(d.DecodeParms) || []);
      for (let k = 0; k < F.length; k++) { const p = P.obj(Q[k]) || {}; if (F[k] === 'FlateDecode' || F[k] === 'Fl') u = await gonfler(u); else if (F[k] === 'ASCII85Decode' || F[k] === 'A85') u = ascii85(latin(u)); else if (F[k] === 'ASCIIHexDecode' || F[k] === 'AHx') u = octets(String(lecteur('<' + latin(u).replace(/>[\s\S]*/, '') + '>').lire())); else if (F[k] === 'LZWDecode' || F[k] === 'LZW') u = lzw(u, p.EarlyChange !== 0); else return new Uint8Array(0); }
      e.d = u; return u;
    };
    // les objets rangés dans des flux (PDF 1.5 et suivants)
    for (const [n, e] of [...O]) { const t = s.slice(e.i, e.i + 400); if (!/\/ObjStm\b/.test(t)) continue; const d = P.obj(new Ref(n)); if (!d || !d.Type || d.Type.n !== 'ObjStm') continue; const x = latin(await P.flux(new Ref(n))), pr = P.obj(d.First), L = lecteur(x), N = P.obj(d.N), T = []; for (let k = 0; k < N; k++) { const a = L.lire(), b = L.lire(); if (typeof a !== 'number') break; T.push([a, b]); } for (const [a, b] of T) { if (O.has(a) && O.get(a).i != null && O.get(a).i > e.i) continue; try { O.set(a, { v: lecteur(x, pr + b).lire() }); } catch (y) { /* objet illisible */ } } }
    if (tete) { for (const t of s.matchAll(/trailer\s*[<]{2}/g)) { const d = lecteur(s, t.index + 7).lire(); if (d && d.Encrypt) enc = true; } for (const [n] of O) { const e = O.get(n); if (e.i != null && /\/XRef\b/.test(s.slice(e.i, e.i + 600))) { const d = P.obj(new Ref(n)); if (d && d.Encrypt) enc = true; } } }
    P.chiffre = enc; return P;
  }

  /* ---------- 2. les polices : un code → une lettre et une largeur ---------- */
  const WIN = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ', MAC = 'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»…\u00a0ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔ\uf8ffÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';
  const GL = { space: ' ', nbspace: ' ', hyphen: '-', minus: '−', period: '.', comma: ',', colon: ':', semicolon: ';', slash: '/', backslash: '\\', parenleft: '(', parenright: ')', bracketleft: '[', bracketright: ']', percent: '%', plus: '+', equal: '=', ampersand: '&', quotesingle: "'", quotedbl: '"', quoteright: '’', quoteleft: '‘', quotedblleft: '“', quotedblright: '”', asterisk: '*', underscore: '_', degree: '°', section: '§', Euro: '€', euro: '€', bullet: '•', endash: '–', emdash: '—', guillemotleft: '«', guillemotright: '»', exclam: '!', question: '?', at: '@', numbersign: '#', less: '<', greater: '>', ordmasculine: 'º', oe: 'œ', OE: 'Œ', ae: 'æ', AE: 'Æ', fi: 'fi', fl: 'fl', ccedilla: 'ç', Ccedilla: 'Ç', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };
  const ACC = { grave: '\u0300', acute: '\u0301', circumflex: '\u0302', dieresis: '\u0308', tilde: '\u0303' };
  const glyphe = n => { if (GL[n]) return GL[n]; if (/^[A-Za-z]$/.test(n)) return n; let m = /^([A-Za-z])(grave|acute|circumflex|dieresis|tilde)$/.exec(n); if (m) return (m[1] + ACC[m[2]]).normalize('NFC'); m = /^uni([0-9A-F]{4})/i.exec(n) || /^u([0-9A-F]{4,5})$/i.exec(n); if (m) return String.fromCodePoint(parseInt(m[1], 16)); return ''; };
  const utf16 = s => { let r = ''; for (let i = 0; i + 1 < s.length; i += 2) r += String.fromCharCode(s.charCodeAt(i) << 8 | s.charCodeAt(i + 1)); return r; }, code = s => { let n = 0; for (let i = 0; i < s.length; i++) n = n * 256 + s.charCodeAt(i); return n; };
  function tableUnicode(t) {
    const M = new Map(), L = lecteur(t); let pile = [], larg = 0;
    for (;;) { let v; try { v = L.lire(); } catch (e) { break; } if (v === undefined) break;
      if (v instanceof Mot) { if (v.m === 'endcodespacerange') { pile.forEach(x => { if (typeof x === 'object' && x.length) larg = Math.max(larg, x.length); }); } else if (v.m === 'endbfchar') { for (let i = 0; i + 1 < pile.length; i += 2) M.set(code(String(pile[i])), pile[i + 1] instanceof Nom ? glyphe(pile[i + 1].n) : utf16(String(pile[i + 1]))); } else if (v.m === 'endbfrange') { for (let i = 0; i + 2 < pile.length; i += 3) { const a = code(String(pile[i])), b = Math.min(code(String(pile[i + 1])), a + 65535), c = pile[i + 2]; if (Array.isArray(c)) c.forEach((x, k) => M.set(a + k, utf16(String(x)))); else { const u = utf16(String(c)), f = u.slice(0, -1), z = u.charCodeAt(u.length - 1); for (let k = a; k <= b; k++) M.set(k, f + String.fromCharCode(z + k - a)); } } } pile = []; } else pile.push(v); }
    return { M, larg };
  }
  async function police(P, r) {
    const f = P.obj(r) || {}, st = (P.obj(f.Subtype) || {}).n, F = { deux: st === 'Type0', uni: null, w: new Map(), dw: 500, base: null, k: .001 };
    if (f.ToUnicode instanceof Ref) { const t = tableUnicode(latin(await P.flux(f.ToUnicode))); if (t.M.size) F.uni = t.M; }
    if (F.deux) { const d = P.obj((P.obj(f.DescendantFonts) || [])[0]) || {}; F.dw = typeof P.obj(d.DW) === 'number' ? P.obj(d.DW) : 1000; const W = P.obj(d.W) || []; for (let i = 0; i < W.length;) { const a = P.obj(W[i]), b = P.obj(W[i + 1]); if (Array.isArray(b)) { b.forEach((x, k) => F.w.set(a + k, P.obj(x))); i += 2; } else { const c = P.obj(W[i + 2]); for (let k = a; k <= b && k - a < 70000; k++) F.w.set(k, c); i += 3; } } const e = P.obj(f.Encoding); if (e instanceof Nom && !/^Identity/.test(e.n)) F.uni = F.uni || null; }
    else {
      const E = P.obj(f.Encoding), b = E instanceof Nom ? E.n : E && E.BaseEncoding ? (P.obj(E.BaseEncoding) || {}).n : null, T = []; for (let i = 0; i < 256; i++) T.push(b === 'MacRomanEncoding' && i > 127 ? MAC[i - 128] || '' : i > 127 && i < 160 ? WIN[i - 128] : String.fromCharCode(i));
      if (E && !(E instanceof Nom) && P.obj(E.Differences)) { let k = 0; for (const x of P.obj(E.Differences)) { const y = P.obj(x); if (typeof y === 'number') k = y; else if (y instanceof Nom) { const g = glyphe(y.n); if (g) T[k] = g; k++; } } }
      F.base = T; const fc = P.obj(f.FirstChar) || 0, W = P.obj(f.Widths); if (Array.isArray(W)) W.forEach((x, i) => F.w.set(fc + i, P.obj(x))); const D = P.obj(f.FontDescriptor) || {}, mw = P.obj(D.MissingWidth); F.dw = typeof mw === 'number' && mw ? mw : 500; if (st === 'Type3') { const m = P.obj(f.FontMatrix); F.k = Array.isArray(m) ? Math.abs(P.obj(m[0])) || .001 : .001; }
      if (!F.w.size) { const c = /Courier/i.test((P.obj(f.BaseFont) || {}).n || ''); F.dw = c ? 600 : 520; if (!c) for (let i = 32; i < 256; i++) F.w.set(i, i >= 48 && i <= 57 ? 556 : i === 32 || i === 44 || i === 46 || i === 160 || i === 73 || i === 105 || i === 108 || i === 47 || i === 58 ? 278 : i >= 65 && i <= 90 ? 690 : 530); }
    }
    return F;
  }

  /* ---------- 3. le contenu d'une page : des morceaux de texte placés ---------- */
  const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
  async function contenu(P, s, res, ctm, sortie, FT, prof) {
    const L = lecteur(s), pile = []; let G = { m: ctm, f: null, t: 0, tc: 0, tw: 0, tz: 1, tl: 0, ts: 0 }, tm = [1, 0, 0, 1, 0, 0], lm = tm, A = [];
    const R = P.obj(res) || {}, polices = P.obj(R.Font) || {}, XO = P.obj(R.XObject) || {};
    const dire = x => { const F = G.f; if (!F) return; const t = String(x), n = F.deux ? 2 : 1; let txt = '', av = 0; const d = mul(tm, G.m);
      for (let i = 0; i < t.length; i += n) { const c = n === 2 ? t.charCodeAt(i) << 8 | (t.charCodeAt(i + 1) || 0) : t.charCodeAt(i), u = F.uni && F.uni.get(c), l = u != null && u !== '' && u !== '\0' ? u : F.base ? F.base[c] : ''; txt += l || (F.deux ? '\ufffd' : ''); const w = F.w.get(c); av += ((typeof w === 'number' ? w : F.dw) * F.k * G.t + G.tc + (c === 32 && n === 1 ? G.tw : 0)) * G.tz; }
      const e = mul([1, 0, 0, 1, av, 0], d), h = Math.hypot(d[2], d[3]) * Math.abs(G.t) || 1; if (txt) sortie.push({ x: d[4], y: d[5], x2: e[4], y2: e[5], h, t: txt }); tm = mul([1, 0, 0, 1, av, 0], tm); };
    for (let garde = 0; garde < 4e6; garde++) {
      let v; try { v = L.lire(); } catch (e) { break; } if (v === undefined) break; if (!(v instanceof Mot)) { A.push(v); if (A.length > 400) A = A.slice(-50); continue; }
      const a = A; A = [];
      switch (v.m) {
        case 'q': pile.push(Object.assign({}, G)); break; case 'Q': if (pile.length) G = pile.pop(); break; case 'cm': if (a.length >= 6) G.m = mul(a.slice(-6), G.m); break;
        case 'BT': tm = lm = [1, 0, 0, 1, 0, 0]; break; case 'Tf': { const n = a[0] instanceof Nom ? a[0].n : '', r = polices[n]; if (r != null) { const k = r instanceof Ref ? r.n : n + prof; if (!FT.has(k)) FT.set(k, await police(P, r)); G.f = FT.get(k); } G.t = +a[1] || 0; break; }
        case 'Td': tm = lm = mul([1, 0, 0, 1, a[0], a[1]], lm); break; case 'TD': G.tl = -a[1]; tm = lm = mul([1, 0, 0, 1, a[0], a[1]], lm); break; case 'Tm': if (a.length >= 6) tm = lm = a.slice(-6); break; case 'T*': tm = lm = mul([1, 0, 0, 1, 0, -G.tl], lm); break;
        case 'TL': G.tl = a[0]; break; case 'Tc': G.tc = +a[0] || 0; break; case 'Tw': G.tw = +a[0] || 0; break; case 'Tz': G.tz = (+a[0] || 100) / 100; break; case 'Ts': G.ts = a[0]; break;
        case 'Tj': dire(a[0] == null ? '' : a[0]); break; case "'": tm = lm = mul([1, 0, 0, 1, 0, -G.tl], lm); dire(a[0]); break; case '"': G.tw = +a[0] || 0; G.tc = +a[1] || 0; tm = lm = mul([1, 0, 0, 1, 0, -G.tl], lm); dire(a[2]); break;
        case 'TJ': for (const x of a[0] || []) { if (typeof x === 'number') tm = mul([1, 0, 0, 1, -x / 1000 * G.t * G.tz, 0], tm); else dire(x); } break;
        case 'Do': { const r = a[0] instanceof Nom && XO[a[0].n], d = r && P.obj(r); if (d && (P.obj(d.Subtype) || {}).n === 'Form' && prof < 6) { const M = P.obj(d.Matrix); await contenu(P, latin(await P.flux(r)), d.Resources || res, Array.isArray(M) ? mul(M.map(z => P.obj(z)), G.m) : G.m, sortie, FT, prof + 1); } else if (d && (P.obj(d.Subtype) || {}).n === 'Image') sortie.images = (sortie.images || 0) + 1; break; }
        case 'BI': { const j = s.slice(L.i).search(/[\s]EI[\s]/); if (j >= 0) L.i += j + 3; break; }
        default:
      }
    }
  }
  async function pages(buf, suivi) {
    const P = await ouvrir(buf); if (P.chiffre) throw Object.assign(new Error('Ce PDF est protégé.'), { pdf: 'protege' });
    const L = []; const vus = new Set();
    const descendre = (r, h) => { const k = r instanceof Ref ? r.n : r; if (vus.has(k) || L.length >= PAGES_MAX) return; vus.add(k); const d = P.obj(r); if (!d) return; const H = { res: d.Resources != null ? d.Resources : h.res, box: d.MediaBox != null ? P.obj(d.MediaBox) : h.box, rot: d.Rotate != null ? P.obj(d.Rotate) : h.rot }, K = P.obj(d.Kids); if (Array.isArray(K)) K.forEach(x => descendre(x, H)); else if (d.Contents != null) L.push({ d, H }); };
    let racine = null; for (const [n, e] of P.O) { if (e.i != null && !/\/Catalog\b/.test(P.s.slice(e.i, e.i + 6000).split('endobj')[0])) continue; const d = P.obj(new Ref(n)); if (d && d.Type instanceof Nom && d.Type.n === 'Catalog' && d.Pages) racine = d; }
    if (racine) descendre(racine.Pages, {}); if (!L.length) for (const [n, e] of P.O) { const d = P.obj(new Ref(n)); if (d && d.Type instanceof Nom && d.Type.n === 'Page' && L.length < PAGES_MAX) L.push({ d, H: { res: d.Resources, box: P.obj(d.MediaBox), rot: P.obj(d.Rotate) } }); }
    const R = [], FT = new Map(); let images = 0;
    for (let i = 0; i < L.length; i++) {
      const { d, H } = L[i], C = P.obj(d.Contents), F = Array.isArray(C) ? C : [d.Contents], M = []; let s = ''; for (const c of F) s += latin(await P.flux(c)) + '\n';
      try { await contenu(P, s, H.res, [1, 0, 0, 1, 0, 0], M, FT, 0); } catch (e) { /* page illisible : comptée comme vide */ }
      images += M.images || 0; R.push(redresser(M, H.rot)); if (suivi && i % 5 === 4) { suivi(i + 1, L.length); await new Promise(ok => setTimeout(ok, 0)); }
    }
    R.images = images; return R;
  }
  /* pages tournées d'un quart de tour : le texte est ramené à l'horizontale */
  function redresser(M, rot) {
    const v = M.filter(m => Math.abs(m.y2 - m.y) > Math.abs(m.x2 - m.x)).length > M.length / 2 ? (M.filter(m => m.y2 > m.y).length > M.length / 2 ? 90 : 270) : ((rot || 0) % 360 === 180 && M.every(m => m.x2 < m.x) ? 180 : 0);
    if (!v) return M.filter(m => Math.abs(m.y2 - m.y) <= Math.abs(m.x2 - m.x) + .01); const t = v === 90 ? (x, y) => [y, -x] : v === 270 ? (x, y) => [-y, x] : (x, y) => [-x, -y];
    return M.map(m => { const [x, y] = t(m.x, m.y), [x2, y2] = t(m.x2, m.y2); return { x, y, x2, y2, h: m.h, t: m.t }; }).filter(m => Math.abs(m.y2 - m.y) <= Math.abs(m.x2 - m.x) + .01);
  }

  /* ---------- 4. des morceaux aux lignes, des lignes aux cases ---------- */
  function lignes(M) {
    const T = M.filter(m => m.t.trim()).sort((a, b) => b.y - a.y || a.x - b.x), L = [];
    for (const m of T) { let l = null; for (let i = L.length - 1; i >= 0 && i > L.length - 4; i--) if (Math.abs(L[i].y - m.y) <= Math.min(L[i].h, m.h) * .35) { l = L[i]; break; } if (!l) { l = { y: m.y, h: m.h, M: [] }; L.push(l); } l.M.push(m); l.h = Math.max(l.h, m.h); }
    return L.map(l => {
      const C = []; for (const m of l.M.sort((a, b) => a.x - b.x)) { const d = C[C.length - 1], h = Math.min(m.h, d ? d.h : m.h); let t = m.t.replace(/[\u00a0\u202f\u2007\t]/g, ' '); const av = /^ */.exec(t)[0].length, ap = / *$/.exec(t)[0].length, par = (m.x2 - m.x) / Math.max(1, t.length), x = m.x + av * par, x2 = m.x2 - ap * par; t = t.trim();
        if (d && x > d.x - 1 && x2 < d.x2 + 1 && d.t.replace(/ /g, '').endsWith(t.replace(/ /g, '')) && (d.x2 - x2 < 1.5 || d.t === t)) continue;   // texte imprimé deux fois au même endroit
        const e = d ? x - d.x2 : 99; if (d && e < h * .62 && e > -h * 1.2) { d.t += (e > h * .16 || av || d.fin ? ' ' : '') + t; d.x2 = Math.max(d.x2, x2); d.fin = ap > 0; } else C.push({ x, x2, h: m.h, t, fin: ap > 0 }); }
      return { y: l.y, h: l.h, C };
    });
  }
  const sa = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/œ/g, 'oe').toLowerCase().replace(/\s+/g, ' ').trim();
  /* un montant imprimé : « 1 234 567,89 », « 9 235.73 », « -154 878.00 », « (120,00) » */
  const NB = /^[-−–+(]?\s*\d{1,3}(?:[ .]?\d{3})*(?:[.,]\d{1,2})?\s*[-)]?$/, nb = t => { let s = String(t).replace(/€/g, '').trim(); if (!NB.test(s)) return null; const n = /^[-−–(]|-$/.test(s); s = s.replace(/[^\d.,]/g, ''); const k = /[.,]\d{1,2}$/.exec(s), x = Number((k ? s.slice(0, k.index) : s).replace(/[.,]/g, '') + (k ? '.' + k[0].slice(1) : '')); return n ? -x : x; };

  /* ---------- 5. RG-118 : la maquette officielle, « III. Vote du budget », détail par article ---------- */
  const CH_F = new Set(['011', '012', '013', '014', '015', '016', '017', '022', '023', '042', '043', '002', '60', '65', '656', '6586', '66', '67', '68', '69', '70', '71', '72', '73', '731', '74', '75', '76', '77', '78', '79']), CH_I = new Set(['010', '018', '10', '13', '15', '16', '18', '19', '20', '204', '21', '22', '23', '26', '27', '28', '29', '39', '49', '59', '020', '021', '024', '040', '041', '001', '481', '45', '45x', '451', '454', '455', '456', '457', '458']);
  const ROLE = h => /credits? ouverts?/.test(h) ? 'ouv' : /budget precedent|bp ?\+|precedent \(|pour memoire/.test(h) ? 'prec' : /mandats? emis|titres? emis|realisations?(?! gerees)|emises/.test(h) && !/information|gerees|cumul/.test(h) ? 're' : /rattache/.test(h) ? 'rat' : /information|geres|gerees/.test(h) ? 'info' : /cumul/.test(h) ? 'cumul' : /rar|restes? a/.test(h) ? 'rar' : /seance|sur les a[pe]/.test(h) ? 'ap' : /proposition|nouvelles/.test(h) ? 'pn' : /total/.test(h) ? 'tot' : /annules|sans emploi/.test(h) ? 'ann' : /\bvote\b/.test(h) ? 'vo' : null;
  const joindre = l => l.C.map(c => c.t).join(' ');
  /* les colonnes de montants d'une page : par leur bord droit, puis par le titre au-dessus */
  function colonnes(L, i0) {
    const K = []; L.forEach((l, i) => { if (i < i0) return; l.C.forEach((c, j) => { if (!j && l.C.length > 1 && /^\d{2,10}$/.test(c.t)) return; if (nb(c.t) == null || !/[.,]\d{2}\)?$|^0$/.test(c.t)) return; let k = K.find(z => Math.abs(z.x - c.x2) < 3.2); if (!k) K.push(k = { x: c.x2, n: 0, g: c.x }); k.n++; k.g = Math.min(k.g, c.x); }); });
    return K.sort((a, b) => a.x - b.x);
  }
  /* « VILLE DE … - BUDGET PRINCIPAL - BP - 2023 », en haut de chaque page */
  function nomDe(L) { for (const l of L.slice(0, 4)) { const x = joindre(l), m = /^(.{3,140}?)\s[-–]\s*(?:(?:BP|BS|DM|CA|CFU|BUDGET PRIMITIF|COMPTE ADMINISTRATIF|D[ÉE]CISION MODIFICATIVE|BUDGET SUPPL[ÉE]MENTAIRE)\b.*?(?:20\d\d)?|Exercice\s*:?\s*20\d\d.*)$/i.exec(x); if (m) return x; } return ''; }
  function maquette(R) {
    let etat = null, garde = null, bud = 0; const G = new Map(), ops = [], rarCh = [], TOT = [], tete = [], pris = [], noms = [''], REP = [];
    const grp = (sec, S) => { const k = bud + sec + S; if (!G.has(k)) G.set(k, { bud, sec, S, rows: [], roles: new Set() }); return G.get(k); };
    R.forEach((page, np) => {
      const L = page.L || (page.L = lignes(page)), T = L.slice(0, 11).map(l => sa(joindre(l))); if (np < 2) L.slice(0, 40).forEach(l => tete.push(joindre(l)));
      L.forEach(l => { const m = /(?:^|[^a-z])([dr]) ?(00[12]) ?:? ?(?:resultat|solde|deficit|excedent)/.exec(sa(joindre(l))), z = m && nb(l.C[l.C.length - 1].t); if (z) REP.push({ S: m[1].toUpperCase(), code: m[2], x: Math.abs(z), nom: nomDe(L), page: np + 1 }); });
      const D = T.map((t, i) => [i, t]).filter(([, t]) => /section (?:de |d')(?:fonctionnement|exploitation|investissement)/.test(t) && /detail/.test(t) && !/croisee|operations? d'equipement|restes a realiser|vue d'ensemble/.test(t));
      if (D.length > 1 || T.some(t => /^sommaire$/.test(t))) { etat = null; return; }
      if (D.length) { const t = D[0][1] + ' ' + (T[D[0][0] + 1] || ''), s = /depenses/.exec(D[0][1]) ? 'D' : /recettes/.test(D[0][1]) ? 'R' : /depenses/.test(t) ? 'D' : 'R'; const c = /investissement/.test(D[0][1]) ? 'investissement' : 'fonctionnement'; if (/ [a-c]\d+(?:\.\d+)?$/.test(D[0][1]) && !/ (?:a[1-3]|b[12])$/.test(D[0][1])) { etat = null; return; } if (!etat || etat.sec !== c || etat.S !== s || etat.vue || etat.ops) { const n = nomDe(L); if (G.has(bud + c + s) && G.get(bud + c + s).rows.length) { bud = noms.length; noms.push(n); } else if (!noms[bud]) noms[bud] = n; etat = { sec: c, S: s, ch: null }; garde = null; } }
      else if (T.some(t => !/^\d/.test(t) && /detail des (?:chapitres (?:et articles )?d')?operations? d'equipement|chapitres d'operation/.test(t))) { etat = { ops: true, S: 'D', no: null, lib: '' }; garde = null; }
      else if (T.some(t => /section (?:de |d')(?:fonctionnement|exploitation|investissement).*chapitres/.test(t) && !/detail/.test(t))) { etat = { vue: true, sec: T.some(t => /section d'investissement/.test(t)) ? 'investissement' : 'fonctionnement', S: 'D' }; garde = null; }
      else if (T.some(t => /^(?:i{1,3}|iv|v|a|b|c|d)(?:\.\w+)? ?[-–] ?[a-z]/.test(t) || /presentation croisee/.test(t))) etat = null;
      if (!etat) return; const E = etat, inv = E.sec === 'investissement', CH = inv ? CH_I : CH_F;
      // première ligne de données : un numéro, un libellé, des montants
      let i0 = L.findIndex(l => l.C.length > 1 && (/^\d{2,10}(?:\s|$)/.test(l.C[0].t) || /^total/i.test(l.C[0].t)) && l.C.slice(1).some(c => nb(c.t) != null && /[.,]\d{2}\)?$/.test(c.t))); if (i0 < 0) i0 = L.findIndex(l => l.C.some(c => /[.,]\d{2}$/.test(c.t) && nb(c.t) != null)); if (i0 < 0) return;
      const K = colonnes(L, i0); let hd = L.slice(0, i0).findIndex(l => /chap|art\b|art\.|libelle/.test(sa(joindre(l)))); if (E.ops || E.vue) { const z = L.slice(0, i0).map(l => sa(joindre(l))); for (let q = 0; q < z.length; q++) if (/libelle/.test(z[q]) && /credits|propositions|vote|restes|realis/.test(z[q])) hd = q; }
      const rol = {}; if (hd >= 0) { const W = [].concat(...L.slice(Math.max(0, hd - 1), i0).filter((l, q) => q > 0 || hd === 0 || /budget|memoire|propos|credits/.test(sa(joindre(l)))).map(l => l.C)); K.forEach((k, j) => { const g = j ? K[j - 1].x : k.x - Math.max(70, K[1] ? (K[1].x - k.x) : 70), d = K[j + 1] ? k.x + (K[j + 1].x - k.x) * .22 : k.x + 25, h = sa(W.filter(w => { const m = (w.x + w.x2) / 2; return m > g + 1 && m <= d; }).map(w => w.t).join(' ')); k.titre = h; const r = ROLE(h); if (r && rol[r] == null) { rol[r] = k.x; k.r = r; } }); }
      if (garde && K.filter(k => garde.some(z => Math.abs(z.x - k.x) < 3.2)).length >= Math.min(2, K.length)) K.forEach(k => { const z = garde.find(z => Math.abs(z.x - k.x) < 3.2); k.r = z ? z.r : null; });   // mêmes colonnes que la page d'avant : mêmes titres
      else if (K.some(k => k.r)) garde = K.filter(k => k.r).map(k => ({ x: k.x, r: k.r }));
      const C_ = K.some(k => k.r) ? K.filter(k => k.r) : garde || []; if (!C_.length) return; pris.push(np + 1);
      const val = l => { const v = {}; let n = 0; l.C.forEach((c, j) => { const x = nb(c.t); if (x == null || !j && l.C.length > 1 && /^\d{2,10}$/.test(c.t)) return; let k = null; for (const z of C_) if (Math.abs(z.x - c.x2) < 6 && (!k || Math.abs(z.x - c.x2) < Math.abs(k.x - c.x2))) k = z; if (k) { v[k.r] = x; n++; } }); return n ? v : null; };
      for (let i = i0; i < L.length; i++) {
        const l = L[i], c0 = l.C[0], txt = joindre(l), t = sa(txt), v = val(l);
        if (/^\(\d{1,2}\)/.test(t) || /^page \d/.test(t)) continue;
        if (E.vue) { if (/^depenses (?:de|d')/.test(t) && !v) { E.S = 'D'; continue; } if (/^recettes (?:de|d')/.test(t) && !v) { E.S = 'R'; continue; } if (/recettes de (?:fonctionnement|l'exercice)|recettes d'investissement/.test(t) && !/^\d/.test(t) && !v) E.S = 'R'; const m = /^(\d{2,3})(?:\s|$)/.exec(txt); if (m && v && v.rar) rarCh.push({ bud, sec: E.sec, S: E.S, ch: m[1], lib: lib(l, m[1]), rar: v.rar }); continue; }
        if (E.ops) { const m = /operation d'equipement n° ?:? ?(\S+)/.exec(t); if (m) { E.no = /^[.…]/.test(m[1]) ? null : m[1].toUpperCase().replace(/\(\d+\)$/, ''); E.S = 'D'; E.lib = ''; } const li = /libell[ée] ?: ?(.+)$/i.exec(txt); if (li && !/^[.…]/.test(li[1])) E.lib = li[1].trim(); if (/^(?:total )?recettes/.test(t)) E.S = 'R'; if (/^(?:total )?depenses/.test(t)) E.S = 'D'; const a = /^(\d{2,8})(?:\s|$)/.exec(txt); if (a && v && E.no) ops.push({ bud, no: E.no, op: E.lib, S: E.S, code: a[1], lib: lib(l, a[1]), v, page: np + 1 }); continue; }
        const g = grp(E.sec, E.S); C_.forEach(k => g.roles.add(k.r));
        const rep = /(?:^|[^a-z])([dr]) ?(00[12])\b/.exec(t); if (rep) { E.ch = null; continue; }
        if (/^\+? ?restes a realiser/.test(t) && v) { g.rarTot = Object.values(v).pop(); E.ch = null; continue; }
        const op = /^(?:\d{1,8} )?(?:op\S* d'equipement|operation|chapitre d'operation) n° ?:? ?(\S+)/.exec(t); if (op && v) { g.rows.push({ op: op[1].toUpperCase().replace(/\(\d+\)$/, ''), code: '', ch: 'op', lib: txt.replace(/\s+[-\d][\d .,]*$/, '').slice(0, 90), v, page: np + 1 }); E.ch = null; continue; }
        const m = /^(\d{2,10})(?:\s|$)/.exec(c0.t); if (m && c0.x < K[0].x * .6 && (l.C.length > 1 || c0.t !== m[1])) { const code = m[1], ch = CH.has(code) || (inv && /^45/.test(code) && !E.ch45); if (ch && E.ch && E.ch.code === code && !E.ch.art.length && Object.keys(v || {}).every(k => v[k] === E.ch.v[k])) continue; if (ch) { E.ch = { code, ch: code, lib: lib(l, code), v: v || {}, chapitre: true, art: [], page: np + 1 }; g.rows.push(E.ch); } else { const dehors = !E.ch || /^[1-7]\d{1,2}$/.test(E.ch.code) && !code.startsWith(E.ch.code) && !(E.ch.code === '70' && code[0] === '7') && !(E.ch.code === '204' && code === '2324'), r = { code, ch: dehors ? null : E.ch.code, lib: lib(l, code), v: v || {}, page: np + 1 }; if (!dehors) E.ch.art.push(r); else g.rows.push(r); E.der = r; } if (ch) E.der = E.ch; continue; }
        if (/^total/.test(t)) { if (v) TOT.push({ bud, sec: E.sec, S: E.S, t, v }); if (/^total (?:des )?(?:depenses|recettes) (?:de |d')?(?:reelles|ordre|equipement|financieres|gestion|fonctionnement|exploitation|investissement|l'exercice)|^total des (?:operations|prelevements|depenses|recettes)/.test(t)) E.ch = null; E.der = null; continue; }
        if (!v && E.der && l.C.length <= 2 && c0.x < K[0].g && !/^[-+=]/.test(t) && E.der.lib.length < 90) E.der.lib = (E.der.lib + ' ' + txt).trim();
      }
    });
    // résultat et solde reportés (002, 001) : imprimés hors du tableau, parfois sur une autre page. Un seul montant possible, sinon rien.
    for (const g of G.values()) { const code = g.sec === 'investissement' ? '001' : '002', C = REP.filter(x => x.S === g.S && x.code === code && (noms.length === 1 || x.nom === noms[g.bud])), U = [...new Set(C.map(x => x.x))]; if (U.length === 1) g.rows.push({ code, ch: code, lib: g.sec === 'investissement' ? 'Solde d’investissement reporté' : 'Résultat de fonctionnement reporté', v: { vo: U[0], ouv: U[0], pn: U[0] }, report: true, page: C[0].page }); else if (U.length) g.reports = U; }
    // opérations pour compte de tiers imprimées seulement en total
    for (const x of TOT) if (/pour compte de tiers/.test(x.t)) { const g = G.get(x.bud + x.sec + x.S) || { rows: [] }, k = ['vo', 'pn', 'ouv', 're'].filter(z => x.v[z]); if (k.length && !g.rows.some(z => /^45/.test(z.code) && k.some(q => z.v[q]))) g.rows.push({ code: '458', ch: '45', lib: 'Opérations pour compte de tiers', v: x.v }); }
    return { G: [...G.values()], ops, rarCh, TOT, tete, pris, noms };
    function lib(l, code) { const T = []; l.C.forEach((c, j) => { let t = c.t; if (!j) t = t.slice(code.length).trim(); if (t && nb(t) == null) T.push(t); }); return T.join(' ').replace(/(?: ?\(\d{1,2}\))+$/, '').slice(0, 120); }
  }

  /* RG-119 : la maquette devient un tableau ordinaire, avec sa preuve : articles = chapitre, chapitres = total imprimé */
  const c2 = x => Math.round((x || 0) * 100) / 100, ORDRE = new Set(['021', '023', '040', '041', '042', '043']);
  /* un reste à réaliser donné seulement par chapitre est posé sur un compte courant du chapitre, dans une ligne à part */
  const REPORT = { '10': '10226', '13': '1328', '16': '1641', '20': '2031', '204': '20422', '21': '2188', '23': '2313', '26': '261', '27': '2764', '45': '4581', '011': '6188', '012': '6488', '65': '65888', '67': '6788', '70': '7088', '73': '7388', '731': '73118', '74': '74888', '75': '75888', '77': '7788' };
  function feuilles(R) {
    const M = maquette(R), utiles = M.G.filter(g => g.rows.some(r => Object.values(r.v).some(Boolean) || (r.art || []).some(a => Object.values(a.v).some(Boolean)))); if (!utiles.length) return null;
    const buds = [...new Set(utiles.map(g => g.bud))], txt = M.tete.join('\n'), T = sa(txt), L = [], P = { chapitres: 0, justes: 0, ecarts: [], totaux: 0, totauxJustes: 0, pages: M.pris.length };
    const ca = utiles.some(g => g.roles.has('ouv')), vote = utiles.some(g => g.rows.some(r => r.v.vo || (r.art || []).some(a => a.v.vo))), dm = /decision modificative|budget supplementaire/.test(T) && !/budget primitif/.test(sa(M.noms.join(' '))) && / - (?:dm|bs)\b/.test(sa(M.noms.join(' ')) + ' ');
    const V = (r, k) => k === 'vo' ? (ca ? r.v.ouv : vote ? r.v.vo : r.v.pn) || 0 : k === 're' ? c2((r.v.re || 0) + (r.v.rat || 0)) : r.v[k] || 0;
    const colR = !ca && utiles.some(g => g.rows.some(r => r.v.rar || (r.art || []).some(a => a.v.rar))), cles = ca ? ['vo', 're'] : ['vo', 'rar'];
    for (const g of utiles) {
      const S = g.S === 'D' ? 'Dépense' : 'Recette', sec = g.sec === 'investissement' ? 'Investissement' : 'Fonctionnement', ligne = (ch, code, lib, r, plus) => { const x = cles.map(k => V(r, k)); if (plus) x[1] = plus; if (!x.some(Boolean)) return; L.push({ bud: g.bud, sec, S, ch, code, lib, x: x.map(c2), rar: !!plus }); };
      const som = { vo: 0, re: 0, rar: 0 };
      for (const r of g.rows) {
        for (const k of cles) if (!r.report) som[k] += V(r, k);
        if (r.op) { const O = M.ops.filter(o => o.bud === g.bud && o.no === r.op && o.S === g.S && !CH_I.has(o.code)), s = O.reduce((a, o) => a + V(o, 'vo'), 0); if (O.length && Math.abs(s - V(r, 'vo')) < .05) O.forEach(o => ligne(o.code.startsWith('204') ? '204' : o.code.slice(0, 2), o.code, (o.lib + ', ' + (o.op || 'opération ' + o.no)).slice(0, 110), o)); else ligne('23', '2313', r.lib || 'Opération ' + r.op, r); continue; }
        if (r.chapitre && r.art.length) {
          let juste = true; for (const k of cles) { P.chapitres++; const a = c2(r.art.reduce((t, x) => t + V(x, k), 0)), b = c2(V(r, k)); if (Math.abs(a - b) < .02) P.justes++; else { juste = false; P.ecarts.push({ sec: g.sec, S: g.S, ch: r.code, lib: r.lib, k, articles: a, chapitre: b, page: r.page }); } }
          r.art.forEach(a => ligne(r.code, a.code, a.lib, a)); r.juste = juste;
        } else ligne(r.ch || (/^204/.test(r.code) ? '204' : r.code.slice(0, 2)), r.code, r.lib, r);
      }
      // restes à réaliser de l'année d'avant : par chapitre dans la vue d'ensemble, quand le détail ne les donne pas
      if (!ca && !colR) { const Z = M.rarCh.filter(x => x.bud === g.bud && x.sec === g.sec && x.S === g.S || x.bud === 0 && buds.length === 1 && x.sec === g.sec && x.S === g.S), s = c2(Z.reduce((a, x) => a + x.rar, 0)), n = c2(g.rarTot); if (n && Math.abs(s - n) < .05) Z.forEach(x => ligne(x.ch, REPORT[x.ch] || x.ch, 'Restes à réaliser, ' + x.lib, { v: {} }, x.rar)); else if (n) { const ch = g.sec === 'investissement' ? (g.S === 'D' ? '21' : '13') : (g.S === 'D' ? '011' : '74'); ligne(ch, REPORT[ch], 'Restes à réaliser, tous chapitres', { v: {} }, n); } }
      const Tt = M.TOT.filter(x => x.bud === g.bud && x.sec === g.sec && x.S === g.S && (/^total( [-\d]|$)/.test(x.t) || /^total (?:des )?(?:depenses|recettes) (?:de |d')(?:fonctionnement|investissement|exploitation)\b(?!.*cumul)/.test(x.t))); const k = ca ? 'ouv' : vote ? 'vo' : 'pn', t0 = Tt.find(x => x.v[k] != null); if (t0) { P.totaux++; const s = c2(som.vo); if (Math.abs(s - t0.v[k]) < .05) P.totauxJustes++; else P.ecarts.push({ sec: g.sec, S: g.S, ch: '', lib: 'Total imprimé', k: 'vo', articles: s, chapitre: t0.v[k] }); }
    }
    if (!L.length) return null; const n0 = M.noms.find(Boolean) || '', an = /(20\d\d)\s*$/.exec(n0.trim()) || /exercice\s*:?\s*(20\d\d)/i.exec(txt) || /(?:budget primitif|compte administratif|budget)[^\n]{0,40}(20\d\d)/i.exec(txt) || /ann[ée]e\s*:?\s*(20\d\d)/i.exec(txt), si = /(\d{3} ?\d{3} ?\d{3} ?\d{5})(?!\d)/.exec(txt.slice(Math.max(0, T.indexOf('siret')))), doc = ca ? 'compte administratif' : dm ? 'décision modificative' : 'budget primitif', siret = si && T.includes('siret') ? si[1].replace(/ /g, '') : '';
    const net = n => String(n || '').replace(/\s*[-–]\s*(?:BP|BS|DM|CA|CFU|BUDGET PRIMITIF|COMPTE ADMINISTRATIF|Exercice)\b.*$/i, '').trim(), nom = net(n0), NB_ = b => net(M.noms[b]) || (buds.length > 1 ? 'Budget ' + (b + 1) : nom);
    // écrit comme le schéma national des budgets : l'outil sait déjà le lire, avec l'ordre, les reports et plusieurs budgets
    const titres = ['BGT_NATDEC', 'BGT_ANNEE', 'BGT_SIRET', 'BGT_NOM', 'BGT_CONTNAT', 'BGT_NATURE', 'BGT_NATURE_LABEL', 'BGT_OPERATION', 'BGT_SECTION', 'BGT_OPBUDG', 'BGT_CODRD', 'BGT_MTREAL', 'BGT_MTRARPREC', 'BGT_MTPROPNOUV', 'BGT_MTPREV', 'BGT_CREDOUV'];
    const F = [titres].concat(L.map(l => [doc, an ? an[1] : '', siret, NB_(l.bud), l.ch, l.code, l.lib, l.rar ? 'Restes à réaliser' : '', l.sec.toLowerCase(), ORDRE.has(l.ch) ? 'ordre' : 'réel', l.S === 'Dépense' ? 'dépense' : 'recette', ca ? l.x[1] : '', ca ? '' : l.x[1] || '', ca ? '' : l.x[0], ca ? '' : l.x[0], ca ? l.x[0] : '']));
    return { feuilles: [{ nom: '', pdf: true, lignes: F }], preuve: P, nom, annee: an ? +an[1] : null, siren: siret.slice(0, 9) || null, doc, vote: vote || ca };
  }

  /* ---------- 6. un état imprimé qui n'est pas la maquette ----------
     Les nombres s'alignent à droite, les textes à gauche : chaque colonne se reconnaît à son bord. Les titres suivent la colonne qu'ils surplombent. */
  const VIDE = /^[-−–—]+\s*€?$/, chiffre = c => nb(c.t) != null || VIDE.test(c.t);                // un tiret seul vaut zéro, et s'aligne comme un nombre
  function decouper(L) {
    const D = L.filter(l => l.C.length > 1 && l.C.some(c => nb(c.t) != null)); if (D.length < 3) return null;
    const amas = V => { const A = []; V.sort((a, b) => a.b - b.b).forEach(v => { const d = A[A.length - 1]; if (d && v.b - d.fin <= 2.2) { d.fin = v.b; d.V.push(v); } else A.push({ deb: v.b, fin: v.b, V: [v] }); }); return A; };
    const N = [], T = []; D.forEach(l => l.C.forEach((c, j) => (chiffre(c) ? N : T).push({ b: chiffre(c) ? c.x2 : c.x, c, j }))); if (!N.length) return null;
    const min = Math.max(2, D.length * .04), K = [];
    // un nombre aligné à gauche est un code : il compte comme un texte
    const gauche = amas(N.map(v => ({ b: v.c.x, c: v.c }))), droite = amas(N.slice()), codes = new Set();
    gauche.forEach(g => { const larg = new Set(g.V.map(v => Math.round(v.c.x2 / 2))).size; if (g.V.length >= min && g.fin - g.deb < 1.5 && (larg > 1 && g.V.every(v => !/[.,]\d{2}\)?$/.test(v.c.t)) || larg > 2)) g.V.forEach(v => codes.add(v.c)); });
    droite.forEach(d => { const V = d.V.filter(v => !codes.has(v.c)); if (V.length >= Math.min(min, 3)) K.push({ n: true, g: Math.min(...V.map(v => v.c.x)), d: Math.max(...V.map(v => v.c.x2)), q: V.length }); });
    amas(T.concat([...codes].map(c => ({ b: c.x, c })))).forEach(a => { if (a.V.length >= Math.max(2, D.length * .08)) K.push({ n: false, g: a.deb, d: Math.max(...a.V.map(v => v.c.x2)), q: a.V.length }); });
    K.sort((a, b) => (a.n ? a.d : a.g) - (b.n ? b.d : b.g));
    const B = [];
    for (let k = 0; k + 1 < K.length; k++) { const a = K[k], b = K[k + 1]; if (!b.n) B.push(a.n ? Math.min(b.g - .5, (a.d + b.g) / 2) : b.g - 1.5); else if (a.n) B.push(a.d + 1); else { const V = D.map(l => l.C.filter(c => !chiffre(c) || codes.has(c)).filter(c => Math.abs(c.x - a.g) < 3).map(c => c.x2)).flat().sort((x, y) => x - y), f = V.length ? V[V.length - 1] : a.g; B.push(f < b.g ? f + .5 : b.g - .5); } }
    return { K, B };
  }
  const bords = L => { const M = new Map(); L.forEach(l => l.C.forEach(c => { if (nb(c.t) != null && l.C.length > 1) { const k = Math.round(c.x2); M.set(k, (M.get(k) || 0) + 1); } })); return [...M].filter(([, n]) => n > 1).map(([k]) => k); };
  /* une colonne de nombres sans titre, jamais remplie en même temps que sa voisine titrée, en est le prolongement (nombres mal alignés) */
  function raccorder(rows, H) {
    if (!H) return rows; const h = rows.findIndex(l => l.every((x, k) => x === H[k])); if (h < 0) return rows; const D = rows.slice(h + 1), num = k => { const V = D.map(l => l[k]).filter(Boolean); return V.length > 0 && V.filter(x => nb(x) != null || /^[\d\s?.,()-]+$/.test(x)).length >= V.length * .8; }; let G = H.slice();
    for (let k = 0; k < G.length; k++) { if (G[k] || !num(k)) continue; const libre = j => j >= 0 && j < G.length && !D.some(l => l[j] && l[k]); let j = -1, a = k - 1, b = k + 1; while (a >= 0 && !G[a] && libre(a)) a--; while (b < G.length && !G[b] && libre(b)) b++; if (a >= 0 && G[a] && libre(a) && (num(a) || !D.some(l => l[a]))) j = a; else if (b < G.length && G[b] && libre(b) && (num(b) || !D.some(l => l[b]))) j = b;
      if (j >= 0) D.forEach(l => { if (l[k]) { l[j] = l[k]; l[k] = ''; } }); }
    return rows;
  }
  function grille(R) {
    // les pages dont les nombres s'alignent au même endroit forment un seul tableau : ses colonnes se cherchent sur l'ensemble
    const G = []; R.forEach((page, np) => { const L = page.L || (page.L = lignes(page)), g = G[G.length - 1]; let B = bords(L);
      if (!B.length && g && L.some(l => l.C.filter(c => nb(c.t) != null && g.B.some(x => Math.abs(x - c.x2) <= 2)).length >= Math.min(2, g.B.length))) { g.pages.push(L); return; }   // une fin de tableau d'une seule ligne
      if (!B.length) return; const com = g ? B.filter(b => g.B.some(x => Math.abs(x - b) <= 2)).length : 0; if (g && com >= Math.max(2, Math.min(B.length, g.B.length) * .7)) { g.pages.push(L); B.forEach(b => { if (!g.B.some(x => Math.abs(x - b) <= 2)) g.B.push(b); }); } else G.push({ B, pages: [L], page: np + 1 }); });
    const F = [];
    for (const g of G) {
      const X = decouper([].concat(...g.pages)); if (!X || X.K.length < 3) continue; const { K, B } = X;
      const borne = k => [k ? B[k - 1] : -1e9, k < B.length ? B[k] : 1e9], ranger = l => { const r = Array.from({ length: K.length }, () => []); l.C.forEach(c => { let q = 0; if (chiffre(c)) { q = B.findIndex(b => c.x2 - .8 < b); if (q < 0) q = B.length; } else { let m = -1; for (let k = 0; k < K.length; k++) { const [a, z] = borne(k), o = Math.min(c.x2, z) - Math.max(c.x, a); if (o > m + .01) { m = o; q = k; } } } r[q].push(c); }); return r; };
      const P = g.pages.map(L => L.map(ranger)), tete = [].concat(...P).slice(0, 25).filter(r => r.filter(z => z.length).length >= K.length * .5 && r.every(z => z.every(c => nb(c.t) == null || /^20\d\d$/.test(c.t)))).sort((a, b) => b.reduce((n, z) => n + z.length, 0) - a.reduce((n, z) => n + z.length, 0))[0];
      // deux titres au-dessus d'une même colonne de nombres : la colonne se partage, chaque nombre va sous le titre qui le surplombe
      const part = K.map((_, k) => tete && tete[k].length > 1 ? tete[k] : null), sous = (T, c) => { let m = -1e9, q = 0; T.forEach((h, i) => { const o = Math.min(h.x2, c.x2) - Math.max(h.x, c.x); if (o > m) { m = o; q = i; } }); return q; };
      const ecrire = Z => Z.reduce((s, c) => s ? s + (chiffre(c) && /^[\d\s.,()-]+$/.test(s) ? ' ? ' : ' ') + c.t : c.t, '').replace(/(\d)\s+[-−–—]\s{2,}€$/, '$1'), plat = r => [].concat(...r.map((Z, k) => { if (!part[k]) return [ecrire(Z)]; const S = part[k].map(() => []); Z.forEach(c => S[sous(part[k], c)].push(c)); return S.map(ecrire); }));   // deux nombres dans une case : illisible, donc signalé
      const rows = []; P.forEach((R_, p) => { const tt = rows.slice(0, 14).map(x => x.join('|')); R_.map(plat).forEach(x => { if (!p || !tt.includes(x.join('|'))) rows.push(x); }); }); F.push({ rows: raccorder(rows, tete ? [].concat(...K.map((_, k) => part[k] ? part[k].map(h => h.t) : [ecrire(tete[k])])) : null) });
    }
    return F.map((f, i) => ({ nom: F.length > 1 ? 'Tableau ' + (i + 1) : '', pdf: true, lignes: f.rows }));
  }
  /* point d'entrée : { feuilles, preuve | null, … } ; une erreur dit quoi faire */
  async function lire(buf, suivi) {
    let R; try { R = await pages(buf, suivi); } catch (e) { if (e.pdf === 'protege') throw Object.assign(new Error('Ce PDF est verrouillé : son texte ne peut pas être lu.'), { aide: 'pdf-verrou' }); throw Object.assign(new Error('Ce PDF ne s’ouvre pas. Il est peut-être abîmé, ou incomplet.'), { aide: 'pdf' }); }
    const n = R.reduce((a, p) => a + p.length, 0); if (n < 8 || R.images >= R.length && n < R.length * 25) throw Object.assign(new Error('Ce PDF est une photo de pages papier : il n’y a pas de texte à lire.'), { aide: 'pdf-image' });
    const M = feuilles(R); if (M) return Object.assign(M, { pages: R.length });
    const F = grille(R); if (!F.length) throw Object.assign(new Error('Aucun tableau de budget trouvé dans ce PDF.'), { aide: 'pdf' });
    return { feuilles: F, preuve: null, pages: R.length, scan: R.images >= R.length };
  }
  return { pages, lignes, ouvrir, nb, sa, maquette, feuilles, grille, lire };
});
