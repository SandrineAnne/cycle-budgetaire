/* ==========================================================================
   Cycle budgétaire — cœur de calcul (sans interface, sans réseau, sans stockage)
   Toutes les règles de gestion (RG-xx) de SPEC.md sont ici ; l'interface ne fait qu'afficher.
   Utilisable dans le navigateur (window.Coeur) et sous Node (require) pour les tests.
   ========================================================================== */
/* COEUR-DEBUT : repère lu par tests/reference/verifier.js pour retrouver ce code dans le fichier HTML */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Coeur = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- montants : centimes entiers pour additionner sans erreur d'arrondi ---------- */
  const cts = v => Math.round((Number(v) || 0) * 100);
  const eur = c => c / 100;

  /* Montant au format français de l'extraction : « 135 499 288,82 », espaces insécables, vide = 0 */
  function nombre(s) {
    if (s == null) return 0;
    const t = String(s).replace(/[\s  ]/g, '').replace('%', '').replace(',', '.');
    if (t === '' || t === '-') return 0;
    const n = Number(t);
    if (!Number.isFinite(n)) throw new Error('Montant illisible : « ' + String(s).slice(0, 30) + ' »');
    return n;
  }

  /* ---------- lecture CSV (guillemets, virgule ou point-virgule) ---------- */
  function lireCSV(texte) {
    const t = String(texte).replace(/^﻿/, '');
    // séparateur : celui qui revient le plus sur les 20 premières lignes (une ligne de titre peut n'en porter aucun : RG-32)
    const debut = t.split(/\r?\n/).slice(0, 20), cpt = c => debut.reduce((a, l) => a + l.split(c).length - 1, 0);
    const sep = [';', '\t', ','].sort((a, b) => cpt(b) - cpt(a))[0] || ',';
    const lignes = []; let champ = '', ligne = [], guill = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (guill) {
        if (c === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else guill = false; }
        else champ += c;
      } else if (c === '"') guill = true;
      else if (c === sep) { ligne.push(champ); champ = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && t[i + 1] === '\n') i++;
        ligne.push(champ); champ = '';
        if (ligne.some(x => x !== '')) lignes.push(ligne);
        ligne = [];
      } else champ += c;
    }
    ligne.push(champ); if (ligne.some(x => x !== '')) lignes.push(ligne);
    return lignes;
  }

  /* ---------- RG-01, RG-02, RG-02bis, RG-03 : lire l'extraction BI ---------- */
  const COLONNES = ["Clé d'imputation", 'Type de mouvement', 'Section', 'Sens', 'Politique', 'Politique libellé',
    'Action', 'Action libellé', 'Nature', 'Nature libellé', 'Service gestionnaire', 'Divers1',
    'BP N', 'Voté N', 'Engagé N', 'Réalisé N'];
  // RG-02bis : « Montant demandé » ignoré ; « Montant arbitré », à défaut « Montant proposé », donne le projet du BP N+1
  const IGNOREES = ['Montant Demandé'];
  const TAILLE_MAX = 30 * 1024 * 1024;

  /* RG-01bis : la « base de données BP » de la direction des Finances (ex. « BP 27 post auditions budgétaires ») porte
     les mêmes données que l'extraction BI sous d'autres noms de colonnes (« Clé », « CA 2025 », « BP 2026 »,
     « Projet de BP 2027 (proposé) »…) et des colonnes en plus (commission, direction, descriptif) : on la ramène au format BI. */
  const net = x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
  const estEntete = r => r.some(c => net(c) === "Clé d'imputation") || (r.some(c => net(c) === 'Clé') && r.some(c => net(c) === 'Type de mouvement'));
  function normaliserEntete(h0) {
    const h = h0.map(net);
    if (h.includes("Clé d'imputation")) return { h, format: 'BI' };
    const a = h.slice(), ren = (de, vers) => { const i = a.indexOf(de); if (i >= 0) a[i] = vers; };
    if (h.includes('Politique (code)')) ren('Politique', 'Politique (finances)');   // colonne « G04 - … » en fin de tableau
    if (h.includes('Section (code)')) { ren('Section', 'Section libellé'); ren('Section (code)', 'Section'); }
    if (h.includes('Sens (code)')) { ren('Sens', 'Sens libellé'); ren('Sens (code)', 'Sens'); }
    ren('Clé', "Clé d'imputation"); ren('Politique (code)', 'Politique'); ren('Politique (libellé', 'Politique libellé'); ren('Politique (libellé)', 'Politique libellé');
    ren('Action (code)', 'Action'); ren('Action (libellé)', 'Action libellé'); ren('Libellé nature', 'Nature libellé'); ren('Divers 1', 'Divers1');
    a.forEach((c, i) => { const m = /^CA (20\d\d)$/.exec(c); if (m) a[i] = m[1]; });
    let anneeBP = null;
    a.forEach((c, i) => {
      let m = /^(BP|Voté|Engagé|Réalisé|Disponible) (20\d\d)$/.exec(c);
      if (m) { a[i] = m[1] === 'Disponible' ? 'Disponible' : m[1] + ' N'; if (m[1] === 'BP') anneeBP = +m[2]; return; }
      m = /^Projet de BP 20\d\d \((demandé|arbitré|proposé)\)$/i.exec(c);
      if (m) a[i] = 'Montant ' + m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
    });
    return { h: a, format: 'finances', anneeBP };
  }

  function dateDuNom(nom) {
    const s = String(nom || '');
    let m = s.match(/(20\d\d)[-_.](\d\d)[-_.](\d\d)/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/(\d\d)[-_.](\d\d)[-_.](20\d\d)/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    return null;
  }

  /* source : texte CSV, ou tableau de lignes déjà lu (classeur Excel, voir lireXlsx) */
  function lireExtraction(source, nomFichier) {
    if (typeof source === 'string' && source.length > TAILLE_MAX) throw new Error('Fichier trop volumineux (plus de 30 Mo) : est-ce bien l\'extraction « détail crédits annuels » ?');
    const brut = Array.isArray(source) ? source : lireCSV(source);
    if (!brut.length) throw new Error('Le fichier est vide.');
    // l'en-tête peut être précédé de lignes de titre (export Excel) : on la cherche dans les 30 premières lignes
    let d0 = brut.slice(0, 30).findIndex(estEntete);
    if (d0 < 0) d0 = 0;
    const L = brut.slice(d0);
    const E = normaliserEntete(L[0]), h = E.h;
    const manquantes = COLONNES.filter(c => !h.includes(c));
    if (manquantes.length) throw new Error('Colonne absente de l\'extraction : « ' + manquantes.join(' », « ') + ' ». Vérifiez qu\'il s\'agit bien de l\'extraction BI « détail crédits annuels ».');
    const ix = {}; h.forEach((c, i) => { ix[c] = i; });
    const annees = h.filter(c => /^20\d\d$/.test(c)).map(Number).sort();
    if (!annees.length) throw new Error('Aucune colonne d\'année de réalisé (2019, 2020…) : impossible de déduire l\'année du budget.');
    const N = annees[annees.length - 1] + 1;                                  // RG-02
    if (E.anneeBP && E.anneeBP !== N) throw new Error('Colonnes incohérentes : dernier compte administratif ' + (N - 1) + ' mais « BP ' + E.anneeBP + ' ».');
    const lignes = [], ecartees = [];
    for (let i = 1; i < L.length; i++) {
      const r = L[i];
      if (!r.some(c => c !== '' && c != null)) continue;
      if (r.length < h.length && !Array.isArray(source)) { if (r.length > 1) ecartees.push({ motif: 'ligne incomplète', rang: i + 1 }); continue; }
      const g = c => (r[ix[c]] == null ? '' : String(r[ix[c]])).trim();
      const rea = {}; annees.forEach(a => { rea[a] = nombre(g(String(a))); });
      const l = {
        cle: g("Clé d'imputation"), mvt: g('Type de mouvement'), sec: g('Section') === 'F' ? 'fonctionnement' : 'investissement',
        sens: g('Sens') === 'R' ? 'R' : 'D', pol: g('Politique'), polL: g('Politique libellé'), ac: g('Action'), acL: g('Action libellé'),
        nat: g('Nature'), natL: g('Nature libellé'), svc: g('Service gestionnaire'), div: g('Divers1'),
        rea, bp: nombre(g('BP N')), vo: nombre(g('Voté N')), en: nombre(g('Engagé N')), re: nombre(g('Réalisé N')),
        // RG-02bis : projet du BP N+1 avant son vote = montant arbitré, à défaut montant proposé (vide ≠ 0)
        ar: ix['Montant Arbitré'] != null && g('Montant Arbitré') !== '' ? nombre(g('Montant Arbitré')) : null,
        pr: ix['Montant Proposé'] != null && g('Montant Proposé') !== '' ? nombre(g('Montant Proposé')) : null
      };
      if (E.format === 'finances') {                                         // RG-01bis : colonnes en plus du fichier des Finances
        const v = c => { const x = ix[c] != null ? g(c) : ''; return x === '#N/A' ? '' : x; };
        l.comF = (/^([A-G]) - /.exec(v('Commission')) || [])[1] || ''; l.dir = v('Direction'); l.desc = v('Descriptif');
      }
      // RG-03 : mouvements réels, quelle que soit la catégorie « Divers1 » (AP, AE, HAP, HAE, HOP, NR) — la catégorie NR porte
      // notamment l'essentiel de l'investissement (routes, collèges, très haut débit, électrification), repris par les esquisses
      if (l.mvt !== 'R') { ecartees.push(Object.assign({ motif: 'mouvement d\'ordre ' + (l.mvt || '?') }, l)); continue; }
      // reprise du résultat de l'exercice précédent (001, 002) : ni un crédit à préparer ni une dépense de l'année
      if (l.nat === '001' || l.nat === '002') { ecartees.push(Object.assign({ motif: 'résultat reporté (' + l.nat + ')' }, l)); continue; }
      if (!l.cle) { ecartees.push(Object.assign({ motif: 'sans clé' }, l)); continue; }
      lignes.push(l);
    }
    return { lecture: LECTURE, N, annees, format: E.format, dateArrete: dateDuNom(nomFichier), nomFichier: nomFichier || '', lignes, ecartees,
      ignorees: IGNOREES.filter(c => h.includes(c)), projet: h.includes('Montant Arbitré') || h.includes('Montant Proposé') };
  }

  /* ---------- RG-01 : classeur Excel (.xlsx), lu sans bibliothèque ----------
     Un .xlsx est une archive zip de fichiers XML. On lit l'annuaire de l'archive, on décompresse avec le
     DecompressionStream du navigateur, puis on lit les cellules. Garde-fous (règle 10) : taille décompressée
     plafonnée, XML refusé s'il déclare un DOCTYPE ou des entités, aucun contenu inséré tel quel dans la page. */
  const XLSX_MAX = 200 * 1024 * 1024;
  async function lireZip(buf) {
    const dv = new DataView(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Ce fichier n\'est pas un classeur Excel .xlsx lisible.');
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    const E = {}; const dec = new TextDecoder();
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Classeur Excel endommagé (annuaire de l\'archive illisible).');
      const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      E[dec.decode(new Uint8Array(buf, p + 46, nl))] = { m: dv.getUint16(p + 10, true), cs: dv.getUint32(p + 20, true), us: dv.getUint32(p + 24, true), lh: dv.getUint32(p + 42, true) };
      p += 46 + nl + el + cl;
    }
    let total = 0;
    return {
      noms: Object.keys(E),
      async lire(nom, brut) {
        const e = E[nom]; if (!e) return null;
        total += e.us; if (e.us > XLSX_MAX || total > XLSX_MAX) throw new Error('Classeur trop volumineux une fois décompressé.');
        const nl = dv.getUint16(e.lh + 26, true), el = dv.getUint16(e.lh + 28, true);
        const data = new Uint8Array(buf, e.lh + 30 + nl + el, e.cs);
        let txt; if (brut) { if (e.m === 0) return data.slice(); if (e.m === 8) return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
        if (e.m === 0) txt = dec.decode(data);
        else if (e.m === 8) txt = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
        else throw new Error('Classeur Excel compressé d\'une façon non prise en charge.');
        if (/<!DOCTYPE|<!ENTITY/i.test(txt)) throw new Error('Classeur refusé : il contient des déclarations XML non autorisées.');
        return txt;
      }
    };
  }
  const xmlTexte = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[k];
  });
  const textesDe = frag => { let t = ''; frag.replace(/<t\b[^>]*>([\s\S]*?)<\/t>/g, (m, x) => { t += xmlTexte(x); return m; }); return t; };
  function colonne(ref) { let n = 0; for (const ch of String(ref).replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
  function feuilleEnLignes(xml, partages) {
    const lignes = [];
    xml.replace(/<row\b([^>]*)>([\s\S]*?)<\/row>/g, (m, attr, corps) => {
      const rr = /\br="(\d+)"/.exec(attr); const ri = rr ? Number(rr[1]) - 1 : lignes.length;
      const ligne = [];
      corps.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (m2, a, v) => {
        const ref = /\br="([A-Z]+)\d*"/.exec(a), t = /\bt="(\w+)"/.exec(a);
        const ci = ref ? colonne(ref[1]) : ligne.length;
        let val = '';
        if (v != null) {
          const vv = /<v>([\s\S]*?)<\/v>/.exec(v);
          if (t && t[1] === 's') val = vv ? (partages[Number(vv[1])] || '') : '';
          else if (t && t[1] === 'inlineStr') val = textesDe(v);
          else val = vv ? xmlTexte(vv[1]) : '';
        }
        ligne[ci] = val; return m2;
      });
      for (let i = 0; i < ligne.length; i++) if (ligne[i] == null) ligne[i] = '';
      lignes[ri] = ligne; return m;
    });
    for (let i = 0; i < lignes.length; i++) if (!lignes[i]) lignes[i] = [];
    return lignes;
  }
  async function lireXlsx(buf, toutes) {
    const z = await lireZip(buf);
    if (!z.noms.includes('xl/workbook.xml')) throw new Error('Ce fichier n\'est pas un classeur Excel .xlsx.');
    const ss = await z.lire('xl/sharedStrings.xml');
    const partages = [];
    if (ss) ss.replace(/<si\b[^>]*>([\s\S]*?)<\/si>/g, (m, x) => { partages.push(textesDe(x)); return m; });
    const wb = await z.lire('xl/workbook.xml'), rels = (await z.lire('xl/_rels/workbook.xml.rels')) || '';
    const cible = {}; rels.replace(/<Relationship\b([^>]*)\/?>/g, (m, a) => { const id = /\bId="([^"]+)"/.exec(a), t = /\bTarget="([^"]+)"/.exec(a); if (id && t) cible[id[1]] = t[1].replace(/^\/?(xl\/)?/, 'xl/'); return m; });
    const feuilles = []; wb.replace(/<sheet\b([^>]*)\/?>/g, (m, a) => { const r = /\br:id="([^"]+)"/.exec(a) || /\bid="([^"]+)"/.exec(a), nm = /\bname="([^"]*)"/.exec(a); if (r && cible[r[1]]) feuilles.push({ nom: nm ? xmlTexte(nm[1]) : '', chemin: cible[r[1]] }); return m; });
    if (!feuilles.length) z.noms.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort().forEach(c => feuilles.push({ nom: c, chemin: c }));
    if (toutes) { const R = []; for (const f of feuilles) R.push({ nom: f.nom, lignes: feuilleEnLignes(await z.lire(f.chemin) || '', partages) }); return R; }   // RG-32 : toutes les feuilles
    for (const f of feuilles) {                                     // la première feuille qui porte l'en-tête attendu
      const L = feuilleEnLignes(await z.lire(f.chemin) || '', partages);
      if (L.slice(0, 30).some(estEntete)) {
        // RG-02 : à défaut de date dans le nom du fichier, la plus récente des dates de création et de dernière
        // modification du classeur (un classeur modèle des Finances peut avoir été créé des années plus tôt)
        const core = (await z.lire('docProps/core.xml')) || '';
        const dt = t => (new RegExp('<dcterms:' + t + '\\b[^>]*>(\\d{4}-\\d\\d-\\d\\d)').exec(core) || [])[1] || '';
        const d = [dt('created'), dt('modified')].sort().pop() || null;
        return { lignes: L, feuille: f.nom, date: d };
      }
    }
    throw new Error('Aucune feuille du classeur ne contient la colonne « Clé d\'imputation » (ou « Clé ») : est-ce bien l\'extraction « détail crédits annuels » ou la base de données BP des Finances ?');
  }

  /* ---------- RG-04, RG-14 : commission d'une clé, la règle la plus précise l'emportant ---------- */
  /* RG-04bis : la commission portée par le fichier des Finances (colonne « Commission ») passe avant les répartitions
     par politique « à confirmer » (poids 10) mais après les choix arrêtés : règles par clé, service ou action, et règles
     par politique marquées « ferme » (informatique et numérique en B, D03 en D…) ou ajoutées sur le poste. */
  const POIDS = { cle: 100, svcpol: 40, svc: 30, ac: 20, polferme: 16, finances: 15, pol: 10 };
  function poidsRegle(r) {
    if (r.cle) return POIDS.cle;
    if (r.svc && r.pol) return POIDS.svcpol;
    if (r.svc) return POIDS.svc;
    if (r.ac) return POIDS.ac;
    if (r.pol) return r.ferme ? POIDS.polferme : POIDS.pol;
    return 0;
  }
  const REGLE_FINANCES = { source: 'fichier des Finances (colonne « Commission »)', finances: true };
  function commissionDe(l, regles) {
    let meilleure = null, p = 0;
    for (const r of regles || []) {
      if (r.cle && r.cle !== l.cle) continue;
      if (r.svc && r.svc !== l.svc) continue;
      if (r.ac && r.ac !== l.ac) continue;
      if (r.pol && r.pol !== l.pol) continue;
      const w = poidsRegle(r);
      if (w > p) { p = w; meilleure = r; }
    }
    if (l.comF && p < POIDS.finances) return { com: l.comF, regle: REGLE_FINANCES };
    return meilleure ? { com: meilleure.com, regle: meilleure } : { com: null, regle: null };
  }

  /* ---------- thématique d'une ligne (préfixe d'action, sinon politique) ---------- */
  function themeDe(l, themes) {
    let best = null, sc = 0;
    for (const t of themes || []) for (const p of t.m || []) {
      const s = (p.length >= 5 && String(l.ac || '').startsWith(p)) ? 10 + p.length : (l.pol === p ? 1 : 0);
      if (s > sc) { best = t; sc = s; }
    }
    return best ? { id: best.id, lab: best.lab, color: best.color } : { id: 'P:' + l.pol, lab: lisible(l.polL) || l.pol, color: null };
  }
  /* RG-05 : réglages d'avant la 0.3.2 — les thématiques portaient des codes de la chaîne D/E/F (A06A, A06S, A06N, D03D, C01H…)
     absents de l'extraction ; on les traduit en préfixes d'action pour que chaque ligne trouve sa thématique. */
  const SOUS_BLOCS = { A06A: ['A0604104'], A06S: ['A0603103', 'A0603503'], A06N: ['A0603507', 'A0603504'], D03D: ['D0301203'],
    C01H: ['C0104'], C01A: ['C0101'], C01M: ['C0102'], C01P: ['C01031'], C01S: ['C01033'] };
  function migrerReglages(R, livres) {
    if (!R) return R;
    // les thématiques ne se modifient pas dans l'outil : des réglages mémorisés plus anciens reprennent celles livrées
    if (livres && livres.themes && (R.versionThemes || 1) < (livres.versionThemes || 1)) R = Object.assign({}, R, { themes: livres.themes, versionThemes: livres.versionThemes });
    // lignes de lecture : non modifiables dans l'outil, celles livrées remplacent des réglages mémorisés plus anciens
    if (livres && livres.lignes && (R.versionLignes || 1) < (livres.versionLignes || 1)) R = Object.assign({}, R, { lignes: livres.lignes, versionLignes: livres.versionLignes });
    if (livres && Array.isArray(R.regles) && (R.versionRegles || 1) < (livres.versionRegles || 1)) {
      const cle = r => ['cle', 'svc', 'ac', 'pol'].map(k => r[k] || '').join('|');
      const fermes = new Map((livres.regles || []).filter(r => r.ferme).map(r => [cle(r), r]));
      const regles = R.regles.map(r => { const f = fermes.get(cle(r)); return f ? Object.assign({}, r, { com: f.com, ferme: true, source: f.source }) : r; });
      for (const [k, f] of fermes) if (!R.regles.some(r => cle(r) === k)) regles.push(f);
      R = Object.assign({}, R, { regles, versionRegles: livres.versionRegles });
    }
    if (!R.themes) return R;
    let change = false;
    const themes = {};
    for (const [com, ths] of Object.entries(R.themes)) themes[com] = (ths || []).map(t => {
      const m = [];
      for (const p of t.m || []) for (const q of (SOUS_BLOCS[p] || [p])) { if (SOUS_BLOCS[p]) change = true; if (!m.includes(q)) m.push(q); }
      return Object.assign({}, t, { m });
    });
    return change ? Object.assign({}, R, { themes }) : R;
  }
  function lisible(s) {
    const t = String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
    return t ? t[0].toUpperCase() + t.slice(1) : '';
  }

  /* ---------- RG-05, RG-15 : lignes de lecture ---------- */
  function vide() { return { ut: 0, r1: 0, r2: 0, bp: 0, vo: 0, en: 0, re: 0, pj: 0, npj: 0, nar: 0, pr: 0, npr: 0, ar: 0, bp1: 0, vo1: 0, nref: 0 }; }
  /* RG-02bis : la colonne « Montant Arbitré » n'est prise en compte que si l'arbitrage a commencé, c'est-à-dire si au moins
     une ligne retenue porte un arbitré non nul ; une colonne entièrement à 0 (export avant arbitrage) vaut « pas encore arbitré ». */
  function arbitrageCommence(ex) { return ex.lignes.some(l => l.ar); }
  /* RG-02ter : les colonnes « proposé » et « arbitré » ne valent projet du BP N+1 que pendant sa préparation, c'est-à-dire
     pour une extraction de l'année N arrêtée à partir du 1er septembre N (réglable : debutPreparation, « MM-JJ »).
     Une fois le BP N+1 voté, l'extraction passe à l'année N+1 : ses colonnes « BP N » et « Voté N » prennent le relais
     et les montants proposés ou arbitrés qu'elle porte encore (ceux du BP voté) sont retirés jusqu'à la préparation suivante. */
  const DEBUT_PREPARATION = '09-01';
  function projetActif(ex, reglages) {
    if (!ex || ex.projet === false) return false;
    if (ex.generique) return true;                                             // tableur d'une collectivité : une colonne « Proposition N+1 » vaut proposition, quelle que soit la date
    const debut = (reglages && reglages.debutPreparation) || DEBUT_PREPARATION;
    return !ex.dateArrete || ex.dateArrete >= ex.N + '-' + debut;
  }
  function projetDe(l, arb) { const ar = arb ? l.ar : null; return ar != null ? ar : l.pr; }
  /* RG-16 : référence de l'année N−1 = BP et voté de la dernière extraction de cette année-là (le réalisé N−1,
     lui, vient de la colonne « N−1 » de l'extraction en cours, qui est le compte administratif). */
  function reference(ex) {
    const cles = {};
    for (const l of ex.lignes) cles[l.cle] = { bp: cts(l.bp), vo: cts(l.vo), re: cts(l.re) };
    return { N: ex.N, dateArrete: ex.dateArrete || null, cles, lecture: LECTURE };
  }
  /* RG-03 : version des règles de lecture de la requête. Une requête lue et mémorisée sur le poste par une version dont
     les règles diffèrent (jusqu'à la 0.8.3, la catégorie NR était écartée) ne doit pas resservir : ses montants
     manqueraient en face des chiffres des auditions, qui eux la comprennent. On demande de la déposer à nouveau. */
  const LECTURE = 2;
  function lectureAJour(x) { return !!(x && x.lecture === LECTURE); }
  /* RG-23 : ouverture de l'année N+1 avant sa première requête (outil « Suivi du budget N+1 »).
     À partir de la requête de l'année N (auditions appliquées), on bâtit l'extraction de l'année N+1 telle qu'elle
     s'ouvrira : BP N+1 = projet (arbitré, sinon proposé) ; voté N+1 = BP N+1 ; engagé et consommé N+1 à zéro ;
     réalisé N = réalisé de la requête à sa date (provisoire), en colonne « N » ; BP et voté N passent en référence
     (reference()). Les saisies de DM N+1 faites sur cette base restent quand la vraie requête N+1 arrive (même année). */
  function ouvrirAnnee(ex, reglages) {
    const ARB = arbitrageCommence(ex);
    const N = ex.N + 1, annees = (ex.annees || []).concat([ex.N]);
    const lignes = ex.lignes.map(l => {
      const pj = projetDe(l, ARB);
      const rea = Object.assign({}, l.rea, { [ex.N]: l.re });
      return Object.assign({}, l, { rea, bp: pj || 0, vo: pj || 0, en: 0, re: 0, pr: null, ar: null });
    });
    return { N, annees, format: ex.format, dateArrete: ex.dateArrete, dateDevinee: ex.dateDevinee, dateSource: ex.dateSource, nomFichier: ex.nomFichier,
      lignes, ecartees: ex.ecartees, ignorees: ex.ignorees, projet: false, auditions: ex.auditions, lecture: ex.lecture,
      ouverture: { depuis: ex.N, dateArrete: ex.dateArrete || null, source: ARB ? 'arbitré' : 'proposé' } };
  }
  function construire(ex, reglages, ref) {
    const R = reglages || {};
    const REF = (ref && ref.N === ex.N - 1) ? ref.cles : null;
    const ACT = projetActif(ex, R), ARB = ACT && arbitrageCommence(ex);
    const parCle = new Map(ex.lignes.map(l => [l.cle, l]));
    const N1 = ex.N - 1, N2 = ex.N - 2;
    const vues = new Set(); const lignes = []; const signal = [];
    const ajouter = (def, cles) => {
      const src = cles.map(c => parCle.get(c));
      const coms = new Map();
      for (const l of src) { const r = commissionDe(l, R.regles); coms.set(r.com, r); }
      const premier = src[0];
      const m = { D: vide(), R: vide() };
      for (const l of src) {
        const t = m[l.sens];
        t.r1 += cts(l.rea[N1]); t.r2 += cts(l.rea[N2]); t.bp += cts(l.bp); t.vo += cts(l.vo); t.en += cts(l.en); t.re += cts(l.re);
        t.ut += ex.generique ? Math.max(cts(l.en), cts(l.re)) : cts(l.en);        // RG-60 : un fichier sans colonne « Engagé » ne fait pas croire que tout est disponible
        const pj = ACT ? projetDe(l, ARB) : null;                                // RG-02bis, RG-02ter
        if (pj != null) { t.pj += cts(pj); t.npj++; if (ARB && l.ar != null) { t.nar++; t.ar += cts(l.ar); } }
        if (ACT && l.pr != null) { t.pr += cts(l.pr); t.npr++; }
        if (REF && REF[l.cle]) { t.bp1 += REF[l.cle].bp; t.vo1 += REF[l.cle].vo; t.nref++; }
      }
      const com = [...coms.keys()][0];
      if (coms.size > 1) signal.push({ type: 'commissions mêlées', id: def.id, cles });
      const lig = {
        id: def.id, sec: premier.sec, com, regle: coms.get(com).regle, pol: premier.pol, polL: premier.polL,
        ac: premier.ac, acL: premier.acL, svc: premier.svc, nat: premier.natL, dir: premier.dir || '',
        comF: [...new Set(src.map(l => l.comF).filter(Boolean))].join(', '),
        // RG-05 : à défaut d'intitulé des réglages, le descriptif des Finances s'il est unique, sinon action — nature
        nl: def.nl || (src.length === 1 && premier.desc ? lisible(premier.desc) + ' — ' + lisible(premier.acL)
          : lisible(premier.acL) + (premier.natL && !(ex.generique && sansAcc(lisible(premier.natL.replace(/^\S+\s*-\s*/, ''))).replace(/[^a-z0-9]/g, '') === sansAcc(lisible(premier.acL)).replace(/[^a-z0-9]/g, '')) ? ' — ' + lisible(premier.natL.replace(/^\S+\s*-\s*/, '')) : '')),   // RG-32 : pas de libellé redoublé (« Eau — Eau »)
        cles, details: (def.details || []).map(d => ({ id: d.id, nl: d.nl, bpD: cts(d.bpD), bpR: cts(d.bpR), cles: d.cles || null, pjD: d.pjD == null ? null : d.pjD, pjR: d.pjR == null ? null : d.pjR })),
        defaut: !def.nl || !!def.groupe, groupe: !!def.groupe, autres: !!def.autres, m
      };
      if (ex.generique) { const r = src.find(l => l.sens === 'R'); if (r && r.acL && r.acL !== premier.acL) lig.nlR = lisible(r.acL); }   // un compte sert en dépense et en recette (1641) : chaque sens garde son libellé
      lig.ref = !!REF;
      lig.theme = themeDe(lig, (R.themes || {})[com]);
      lignes.push(lig);
    };
    /* RG-15bis : une clé nouvelle (sans réalisé ni BP sur les années passées) qui porte un montant reprend la ligne des
       clés de même action, nature et sens, quand cette ligne est seule : c'est le cas des crédits qu'une audition ou un BP
       passe d'une ancienne clé sur une nouvelle (programme renommé ou recodé d'une année sur l'autre). */
    const definies = new Map(); for (const def of R.lignes || []) for (const c of def.cles || []) if (!definies.has(c)) definies.set(c, def.id);
    const ajouts = new Map();
    const montant = l => l.bp || l.vo || l.pr || l.ar || l.re || l.en;
    // sans passé : aucun réalisé avant l'année N, aucun BP N−1 en référence, et, pendant la préparation du BP N+1, pas de BP N
    const sansPasse = l => !Object.entries(l.rea || {}).some(([a, v]) => Number(a) < ex.N && v) && !(REF && REF[l.cle] && (REF[l.cle].bp || REF[l.cle].vo)) && !(ACT && (l.bp || l.vo));
    const sœurs = new Map();
    for (const l of ex.lignes) if (definies.has(l.cle)) { const k = l.ac + '|' + l.nat + '|' + l.sens; if (!sœurs.has(k)) sœurs.set(k, new Set()); sœurs.get(k).add(definies.get(l.cle)); }
    for (const l of ex.lignes) {
      if (definies.has(l.cle) || !montant(l) || !sansPasse(l)) continue;
      const s = sœurs.get(l.ac + '|' + l.nat + '|' + l.sens);
      if (s && s.size === 1) { const id = [...s][0]; if (!ajouts.has(id)) ajouts.set(id, []); ajouts.get(id).push(l.cle); signal.push({ type: 'clé nouvelle rattachée', id, cle: l.cle }); }
    }
    for (const def0 of R.lignes || []) {
      const def = ajouts.has(def0.id) ? Object.assign({}, def0, { cles: (def0.cles || []).concat(ajouts.get(def0.id)) }) : def0;
      const cles = (def.cles || []).filter(c => parCle.has(c) && !vues.has(c));
      (def.cles || []).filter(c => !parCle.has(c)).forEach(c => signal.push({ type: 'clé absente de l\'extraction', id: def.id, cle: c }));
      if (!cles.length) continue;
      cles.forEach(c => vues.add(c));
      ajouter(def, cles);
    }
    /* RG-15 : les clés sans ligne de lecture sont regroupées par commission, action et section (une ligne au libellé de
       l'action, le détail des clés restant dans la fiche) ; une clé seule garde sa ligne, au libellé « action — nature ». */
    const groupes = new Map();
    for (const l of ex.lignes) {
      if (vues.has(l.cle)) continue;
      vues.add(l.cle);
      const k = (commissionDe(l, R.regles).com || '?') + ':' + l.ac + ':' + (l.sec === 'fonctionnement' ? 'F' : 'I');
      if (!groupes.has(k)) groupes.set(k, []);
      groupes.get(k).push(l);
    }
    /* Présentation des fichiers « Esquisse » préservée : dans une commission qui a ses lignes de lecture, les clés restantes
       ne s'intercalent pas entre elles ; elles forment, par thématique et par section, une seule ligne « Autres crédits »
       dont les sous-lignes sont les actions (montants et projet des clés, saisie possible par action). */
    const avecLignes = new Set(lignes.map(l => l.com || '?'));
    const autres = new Map();
    for (const [k, G] of groupes) {
      const [com, , s] = k.split(':');
      if (!avecLignes.has(com)) {
        if (G.length === 1) ajouter({ id: G[0].cle }, [G[0].cle]);
        else {
          const autre = k.slice(0, -1) + (k.endsWith('F') ? 'I' : 'F'), suffixe = groupes.has(autre) ? (k.endsWith('F') ? ' (fonctionnement)' : ' (investissement)') : '';
          ajouter({ id: 'G:' + k, nl: (lisible(G[0].acL) || G[0].ac) + suffixe, groupe: true }, G.map(l => l.cle));
        }
        continue;
      }
      const th = themeDe(G[0], (R.themes || {})[com]);
      const ka = com + ':' + th.id + ':' + s;
      if (!autres.has(ka)) autres.set(ka, { th, s, G: [] });
      autres.get(ka).G.push(G);
    }
    for (const [ka, x] of autres) {
      const cles = x.G.flat().map(l => l.cle);
      const somme = (G, sens, f) => G.filter(l => l.sens === sens).reduce((a, l) => a + cts(f(l)), 0);
      const pj = (G, sens) => { const v = G.filter(l => l.sens === sens).map(l => ACT ? projetDe(l, ARB) : null).filter(v => v != null); return v.length ? v.reduce((a, b) => a + cts(b), 0) : null; };
      const deux = [...autres.keys()].includes(ka.slice(0, -1) + (x.s === 'F' ? 'I' : 'F'));
      ajouter({ id: 'A:' + ka, nl: 'Autres crédits' + (deux ? (x.s === 'F' ? ' de fonctionnement' : ' d\'investissement') : '') + ' — ' + x.th.lab.toLowerCase().replace(/^./, c => c), groupe: true, autres: true,
        details: x.G.map(G => ({ id: 'G:' + (G[0] && (commissionDe(G[0], R.regles).com || '?')) + ':' + G[0].ac + ':' + x.s, nl: (lisible(G[0].desc && G.length === 1 ? G[0].desc : G[0].acL) || G[0].ac) + (G.length === 1 && !G[0].desc && G[0].natL ? ' — ' + lisible(G[0].natL.replace(/^\S+\s*-\s*/, '')) : ''),
          bpD: somme(G, 'D', l => l.bp) / 100, bpR: somme(G, 'R', l => l.bp) / 100, pjD: pj(G, 'D'), pjR: pj(G, 'R'), cles: G.map(l => l.cle) })) }, cles);
    }
    return { lignes, signal };
  }

  /* ---------- saisie d'une ligne (avec ou sans détail : RG-15) ---------- */
  function saisieLigne(lig, entries) {
    const E = entries || {};
    const get = id => E[id] || {};
    const somme = f => {
      if (lig.details.length && lig.details.some(d => get(d.id)[f] != null)) {
        // sous-ligne sans saisie : son projet s'il est connu (sous-lignes « Autres crédits »), sinon 0
        const pjd = d => f === 'd' ? d.pjD : f === 'r' ? d.pjR : null;
        return lig.details.reduce((a, d) => a + (get(d.id)[f] != null ? cts(get(d.id)[f]) : (pjd(d) || 0)), 0);
      }
      const v = get(lig.id)[f];
      return v == null ? null : cts(v);
    };
    const d = somme('d'), r = somme('r');
    // RG-07 : esquisse N+1 = saisie, à défaut projet du BP N+1 lu dans l'extraction (arbitré, sinon proposé)
    const pjD = lig.m.D.npj ? lig.m.D.pj : null, pjR = lig.m.R.npj ? lig.m.R.pj : null;
    return { d, r, dmd: somme('dmd'), dmr: somme('dmr'),
      ed: d != null ? d : pjD, er: r != null ? r : pjR, sd: d != null ? 'saisie' : (pjD != null ? 'projet' : null), sr: r != null ? 'saisie' : (pjR != null ? 'projet' : null) };
  }
  function ecartDetails(lig) {
    if (!lig.details.length) return null;
    return { D: lig.details.reduce((a, d) => a + d.bpD, 0) - lig.m.D.bp, R: lig.details.reduce((a, d) => a + d.bpR, 0) - lig.m.R.bp };
  }

  /* ---------- agrégats, RG-07 évolution sur lignes arbitrées, RG-08 consommé ---------- */
  function agreger(lignes, entries) {
    const t = { D: Object.assign(vide(), { es: 0, base: 0, n: 0, ns: 0, np: 0, dm: 0, lref: 0 }), R: Object.assign(vide(), { es: 0, base: 0, n: 0, ns: 0, np: 0, dm: 0, lref: 0 }), lignes: lignes.length };
    for (const l of lignes) {
      const s = saisieLigne(l, entries);
      for (const S of ['D', 'R']) {
        const a = t[S], m = l.m[S];
        a.r1 += m.r1; a.r2 += m.r2; a.bp += m.bp; a.vo += m.vo; a.en += m.en; a.re += m.re; a.ut += m.ut != null ? m.ut : m.en;
        a.pj += m.pj; a.npj += m.npj; a.nar += m.nar; a.pr += m.pr; a.npr += m.npr; a.ar += m.ar; a.bp1 += m.bp1; a.vo1 += m.vo1; if (l.ref) a.lref++;
        const e = S === 'D' ? s.ed : s.er, src = S === 'D' ? s.sd : s.sr;
        if (e != null) { a.es += e; a.base += m.bp; a.n++; if (src === 'saisie') a.ns++; else a.np++; }
        const dm = S === 'D' ? s.dmd : s.dmr;
        if (dm != null) a.dm += dm;
      }
    }
    for (const S of ['D', 'R']) {
      const a = t[S];
      a.ecart = a.n ? a.es - a.base : null;                     // RG-07
      a.taux = a.vo ? a.re / a.vo : null;                        // RG-08 : 100 % = voté N
      a.apresDM = a.vo + a.dm;                                   // RG-10
    }
    t.soldeDM = t.D.dm - t.R.dm;                                 // RG-10 : dépenses moins recettes
    return t;
  }

  /* ---------- RG-21 : chiffres des auditions budgétaires figés dans l'outil ----------
     Les montants proposés à l'issue des auditions du BP N+1 (fichier des Finances) sont livrés avec l'outil. Avec une
     extraction BI de l'année N antérieure à leur date (ou sans date), ils remplacent la colonne « Montant Proposé » de
     l'extraction (qui peut être vide ou plus ancienne) ; une extraction du même jour ou plus récente fait foi ; la commission et la direction des Finances sont reprises ; une clé des auditions absente de
     l'extraction est ajoutée (sans BP, voté ni réalisé) pour que son montant ne se perde pas. L'arbitré de l'extraction,
     s'il existe, garde la priorité (RG-02bis) ; après le vote du BP N+1, l'extraction passe à l'année N+1 et rien
     n'est appliqué (RG-02ter). L'opération ne s'applique qu'une fois par extraction. */
  function appliquerAuditions(ex, A) {
    const bilan = { applique: false, annee: A && A.annee, source: A && A.source, remplaces: 0, gardes: 0, ajoutees: 0, ajoutD: 0, ajoutR: 0, cles: 0 };
    if (!ex || !A || !A.cles) return bilan;
    if (ex.auditions) return ex.auditions;
    if (ex.N === A.annee) {                                                  // RG-23 : année N+1 votée — commission, direction
      for (const l of ex.lignes) {                                         // et descriptif des Finances seulement, pour que
        const a = A.cles[l.cle]; if (!a) continue;                          // chaque clé reste dans sa commission
        if (!l.comF && a[7]) l.comF = a[7];
        if (!l.dir && a[8] >= 0) l.dir = A.directions[a[8]] || '';
        if (!l.desc && a[9]) l.desc = a[9];
      }
      ex.auditions = Object.assign(bilan, { commissions: true });
      return bilan;
    }
    if (ex.N !== A.annee - 1) return bilan;
    // une extraction datée du jour des chiffres figés ou après, qui porte la colonne « Montant Proposé », fait foi pour ce montant
    const recente = !!(ex.dateArrete && A.date && ex.dateArrete >= A.date && ex.projet);
    bilan.recente = recente;
    const vus = new Set();
    for (const l of ex.lignes) {
      const a = A.cles[l.cle]; if (!a) continue;
      vus.add(l.cle);
      if (recente && l.pr != null) { if (a[0] !== l.pr) bilan.gardes++; }       // requête au moins aussi récente : elle fait foi
      // les auditions sont complètes : une clé sans montant proposé n'aura rien au BP N+1 (0, et non « à renseigner »),
      // pour que l'évolution porte sur tout le BP N, comme un calcul direct sur la requête
      else { const v = a[0] == null ? 0 : a[0]; if (v !== l.pr) { if (l.pr != null || a[0] != null) bilan.remplaces++; l.pr = v; } }
      if (!l.comF && a[7]) l.comF = a[7];
      if (!l.dir && a[8] >= 0) l.dir = A.directions[a[8]] || '';
      if (!l.desc && a[9]) l.desc = a[9];
    }
    for (const [cle, a] of Object.entries(A.cles)) {
      if (vus.has(cle) || a[0] == null || !a[0]) continue;
      const rea = {}; (ex.annees || []).forEach(y => { rea[y] = null; });
      ex.lignes.push({ cle, mvt: 'R', sec: a[2] === 'F' ? 'fonctionnement' : 'investissement', sens: a[1] === 'R' ? 'R' : 'D', pol: a[3], polL: (A.politiques || {})[a[3]] || '',
        ac: a[4], acL: (A.actions || {})[a[4]] || '', nat: a[5], natL: (A.natures || {})[a[5]] || '', svc: a[6], div: '', rea, bp: null, vo: null, en: null, re: null,
        ar: null, pr: a[0], comF: a[7] || '', dir: a[8] >= 0 ? (A.directions[a[8]] || '') : '', desc: a[9] || '', aud: true });
      bilan.ajoutees++; if (a[1] === 'R') bilan.ajoutR += cts(a[0]); else bilan.ajoutD += cts(a[0]);
    }
    bilan.cles = vus.size + bilan.ajoutees; bilan.applique = true;
    ex.auditions = bilan; ex.projet = true;
    return bilan;
  }

  /* ---------- RG-19 : export Excel (.xlsx) écrit dans l'outil, sans bibliothèque ----------
     Archive zip « stockée » (sans compression) ; textes en chaînes en ligne (jamais de formule : rien ne s'exécute à
     l'ouverture) ; nombres en vrais nombres au format « # ##0 » ; première ligne en gras, figée. */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStocke(fichiers) {
    const enc = new TextEncoder(), parts = [], centre = []; let off = 0;
    for (const [nom, txt] of fichiers) {
      const n = enc.encode(nom), d = enc.encode(txt), c = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true);
      h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), n, d);
      const z = new DataView(new ArrayBuffer(46));
      z.setUint32(0, 0x02014b50, true); z.setUint16(4, 20, true); z.setUint16(6, 20, true); z.setUint16(8, 0x0800, true); z.setUint16(10, 0, true);
      z.setUint16(12, 0, true); z.setUint16(14, 0x21, true); z.setUint32(16, c, true); z.setUint32(20, d.length, true); z.setUint32(24, d.length, true);
      z.setUint16(28, n.length, true); z.setUint32(42, off, true);
      centre.push(new Uint8Array(z.buffer), n);
      off += 30 + n.length + d.length;
    }
    const tc = centre.reduce((a, x) => a + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, fichiers.length, true); e.setUint16(10, fichiers.length, true); e.setUint32(12, tc, true); e.setUint32(16, off, true);
    const tout = [...parts, ...centre, new Uint8Array(e.buffer)], out = new Uint8Array(tout.reduce((a, x) => a + x.length, 0));
    let p = 0; for (const x of tout) { out.set(x, p); p += x.length; }
    return out;
  }
  const xe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const lettre = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  function ecrireXlsx(feuilles, meta) {
    const F = feuilles.map((f, k) => {
      const lignes = f.lignes.map((r, i) => '<row r="' + (i + 1) + '">' + r.map((v, j) => {
        const ref = lettre(j) + (i + 1), jaune = i > 0 && f.jaunes && f.jaunes.includes(j), st = jaune ? ' s="6"' : i === 0 ? ' s="1"' : (f.gras && f.gras.includes(i) ? ' s="3"' : '');
        if (v == null || v === '') return jaune ? '<c r="' + ref + '" s="' + (typeof f.jaunesTexte === 'object' && f.jaunesTexte.includes(j) ? 6 : 5) + '"/>' : '';
        if (jaune && typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '" s="5"><v>' + v + '</v></c>';
        if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + (i === 0 ? st : (f.gras && f.gras.includes(i) ? ' s="4"' : ' s="2"')) + '><v>' + v + '</v></c>';
        return '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + xe(v) + '</t></is></c>';
      }).join('') + '</row>').join('');
      const cols = (f.largeurs || []).map((w, j) => '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + w + '" customWidth="1"/>').join('');
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<sheetViews><sheetView workbookViewId="0"' + (k === 0 ? ' tabSelected="1"' : '') + '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
        (cols ? '<cols>' + cols + '</cols>' : '') + '<sheetData>' + lignes + '</sheetData></worksheet>';
    });
    const nomF = feuilles.map(f => xe(String(f.nom).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31)));
    const fich = [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        F.map((x, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'],
      ['docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + xe((meta && meta.titre) || '') + '</dc:title><dc:creator>' + xe((meta && meta.auteur) || '') + '</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + ((meta && meta.date) || new Date().toISOString().slice(0, 19) + 'Z') + '</dcterms:created></cp:coreProperties>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        nomF.map((n, i) => '<sheet name="' + n + '" sheetId="' + (i + 1) + '"' + (feuilles[i].cachee ? ' state="hidden"' : '') + ' r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        F.map((x, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
        '<Relationship Id="rId' + (F.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>' +
        '<fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FF283583"/><name val="Arial"/></font></fonts>' +
        '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F8"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF4C2"/></patternFill></fill></fills>' +
        '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf/>' +
        '<xf fontId="1" fillId="2" applyFont="1" applyFill="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="164" applyNumberFormat="1"/>' +
        '<xf fontId="1" applyFont="1"/><xf numFmtId="164" fontId="1" applyNumberFormat="1" applyFont="1"/><xf numFmtId="164" fillId="3" applyNumberFormat="1" applyFill="1"/><xf fillId="3" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ...F.map((x, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', x])
    ];
    return zipStocke(fich);
  }

  /* RG-04bis : commission de l'outil comparée à celle du fichier des Finances, quand il la porte ; les règles de l'outil
     (choix de l'émettrice, ex. RG-14) restent celles qui s'appliquent, les différences sont seulement montrées. */
  function ecartsCommission(lignes) {
    const g = new Map();
    for (const l of lignes) {
      if (!l.comF || l.comF === (l.com || '?')) continue;
      const k = (l.com || '?') + '|' + l.comF + '|' + l.pol;
      const x = g.get(k) || { outil: l.com || '?', finances: l.comF, pol: l.pol, polL: l.polL, n: 0, bp: 0, pj: 0 };
      x.n++; x.bp += l.m.D.bp + l.m.R.bp; x.pj += l.m.D.pr + l.m.R.pr; g.set(k, x);
    }
    return [...g.values()].sort((a, b) => b.n - a.n);
  }

  /* ---------- RG-06 : contrôle au centime contre l'extraction ---------- */
  function controler(ex, lignes, reglages) {
    const cle = (a, b, c, d) => a + '|' + b + '|' + c + '|' + d;
    const attendu = new Map(), obtenu = new Map();
    const N1 = ex.N - 1;
    const ajout = (M, k, l) => { const t = M.get(k) || { r1: 0, bp: 0, vo: 0, en: 0, re: 0, pj: 0 }; for (const f in t) t[f] += l[f]; M.set(k, t); };
    const ACT = projetActif(ex, reglages), ARB = ACT && arbitrageCommence(ex);
    const val = l => ({ r1: cts(l.rea[N1]), bp: cts(l.bp), vo: cts(l.vo), en: cts(l.en), re: cts(l.re), pj: ACT ? cts(projetDe(l, ARB)) : 0 });
    for (const l of ex.lignes) ajout(attendu, cle(l.sec, l.sens, l.pol, '*'), val(l));
    const vu = new Map();
    for (const lg of lignes) for (const c of lg.cles) vu.set(c, (vu.get(c) || 0) + 1);
    for (const l of ex.lignes) if (vu.get(l.cle)) for (let i = 0; i < vu.get(l.cle); i++) ajout(obtenu, cle(l.sec, l.sens, l.pol, '*'), val(l));
    const ecarts = [];
    let n = 0;
    for (const [k, a] of attendu) {
      const o = obtenu.get(k) || { r1: 0, bp: 0, vo: 0, en: 0, re: 0, pj: 0 };
      for (const f of ['r1', 'bp', 'vo', 'en', 're', 'pj']) { n++; if (a[f] !== o[f]) ecarts.push({ groupe: k, colonne: f, attendu: a[f], obtenu: o[f] }); }
    }
    const doublons = [...vu.entries()].filter(([, v]) => v > 1).map(([c]) => c);
    const sansCommission = lignes.filter(l => !l.com).map(l => l.id);
    return { n, ecarts, doublons, sansCommission, ecartees: (ex.ecartees || []).reduce((a, e) => a + (e.n != null && !e.cle ? e.n : 1), 0) };
  }

  /* ---------- RG-09 : suivi de la consommation ---------- */
  function avancementAnnee(dateIso, N) {
    if (!dateIso) return null;
    const d = new Date(dateIso + 'T12:00:00Z');
    if (d.getUTCFullYear() !== N - 1 && d.getUTCFullYear() !== N) return null;
    const debut = Date.UTC(d.getUTCFullYear(), 0, 1), fin = Date.UTC(d.getUTCFullYear() + 1, 0, 1);
    return Math.min(1, Math.max(0, (d - debut) / (fin - debut)));
  }
  function alerteSuivi(m, avancement, seuilPoints) {
    if (!m.vo) return m.re > 0 ? 'sans crédit' : null;
    const t = m.re / m.vo;
    if (m.re > m.vo + 50) return 'dépassement';                  // au-delà de 0,50 € (arrondis)
    const s = (seuilPoints == null ? 30 : seuilPoints) / 100;
    if (avancement != null && t < avancement - s) return 'en retard';
    return null;
  }
  /* RG-24 : crédits engagés. Disponible = voté − engagé (même règle que la colonne « Disponible » de la requête BI) ;
     négatif quand l'engagé dépasse le voté. Une DM qui rend plus que le disponible retire des crédits déjà engagés. */
  function disponible(m) { return (m.vo || 0) - ((m.ut != null ? m.ut : m.en) || 0); }
  function dmAuDelaDuDisponible(m, dm) {
    if (dm == null || dm >= 0) return false;
    return -dm > Math.max(0, disponible(m)) + 50;                       // au-delà de 0,50 € (arrondis)
  }

  /* ---------- RG-11, RG-12 : journal ---------- */
  function egales(a, b) {
    const k = o => JSON.stringify(Object.keys(o || {}).sort().map(x => [x, o[x]]));
    return k(a) === k(b);
  }
  function importerJournal(courant, versions, journal, maintenant) {
    if (!journal || typeof journal !== 'object' || (!journal.courant && !Array.isArray(journal.versions))) throw new Error('Ce fichier n\'est pas un journal de saisie.');
    const vs = (versions || []).slice();
    if (Object.keys(courant || {}).length && !egales(courant, journal.courant || {})) {
      vs.unshift({ id: 'auto-' + (maintenant || Date.now()), label: 'Saisie de ce poste avant import du journal', kind: 'auto',
        createdAt: new Date(maintenant || Date.now()).toISOString(), entries: JSON.parse(JSON.stringify(courant)) });
    }
    const ids = new Set(vs.map(v => v.id));
    for (const v of journal.versions || []) if (v && v.entries && !ids.has(v.id)) vs.push(v);
    vs.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return { courant: JSON.parse(JSON.stringify(journal.courant || courant || {})), versions: vs };
  }
  /* RG-11 : import d'un journal « commentaires seulement » — utile pour un journal des anciens fichiers « Esquisse », dont
     les montants 2027 (saisis avant les auditions) ne doivent pas passer devant les auditions : seuls le commentaire et
     la justification de DM sont repris ; les montants de ce poste ne bougent pas. */
  function commentairesSeuls(courant, journal) {
    const out = JSON.parse(JSON.stringify(courant || {})); let n = 0;
    for (const [id, e] of Object.entries((journal && journal.courant) || {})) for (const f of ['n', 'dmn']) {
      if (e && typeof e[f] === 'string' && e[f].trim()) { out[id] = Object.assign({}, out[id], { [f]: e[f].trim().slice(0, 1000) }); n++; }
    }
    return { courant: out, n };
  }
  /* RG-15 : une saisie faite sur une clé (ligne d'une version précédente) passe sur la ligne qui la regroupe désormais :
     montants additionnés, textes mis bout à bout ; renvoie le nombre de saisies déplacées. */
  function regrouperSaisies(entries, lignes) {
    let n = 0;
    for (const l of lignes) {
      if (!l.groupe) continue;
      for (const c of l.cles) {
        const e = entries[c]; if (!e) continue;
        const dst = (l.details.find(d => d.cles && d.cles.includes(c)) || l).id;
        const t = Object.assign({}, entries[dst]);
        for (const f of ['d', 'r', 'dmd', 'dmr']) if (e[f] != null) t[f] = Math.round(((t[f] || 0) + e[f]) * 100) / 100;
        for (const f of ['n', 'dmn']) if (e[f]) t[f] = t[f] ? t[f] + ' ; ' + e[f] : e[f];
        entries[dst] = t; delete entries[c]; n++;
      }
    }
    return n;
  }
  function saisiesOrphelines(entries, lignes) {
    const ids = new Set();
    for (const l of lignes) { ids.add(l.id); l.details.forEach(d => ids.add(d.id)); }
    return Object.keys(entries || {}).filter(k => !ids.has(k) && Object.values(entries[k] || {}).some(v => v !== '' && v != null));
  }

  /* ---------- RG-25 : projets de rapports budgétaires (Word) ----------
     Un rapport par politique, au modèle des rapports de session (en-tête, I présentation, II propositions avec le tableau
     de synthèse « budget pluriannuel / budget annuel », détail par action, III décisions). Chiffres : CFU N−1
     (réalisé N−1), voté N et projet de BP N+1 (saisie de l'outil, à défaut auditions), par section et par sens, au
     centime ; les totaux de la politique égalent ceux des lignes de l'outil. Ce que l'outil ne sait pas (présentation,
     autorisations de programme, références de séance, décisions) est laissé en texte surligné jaune, à compléter. */
  function rapportsBudgetaires(lignes, entries, ex, opts) {
    const o = opts || {}, E = entries || {}, N = ex.N, arb = !!o.arb;
    const parCle = new Map(ex.lignes.map(l => [l.cle, l]));
    const SECS = ['fonctionnement', 'investissement'];
    const zero = () => ({ r1: 0, vo: 0, es: 0 });
    const bloc = () => ({ fonctionnement: { D: zero(), R: zero() }, investissement: { D: zero(), R: zero() } });
    /* regroupement : affectation(politique, action) donne la clé du rapport (null = non repris) ;
       par défaut, un rapport par politique. Les politiques et actions de même clé font un seul rapport. */
    const aff = typeof o.affectation === 'function' ? o.affectation : pol => pol;
    const pjAbs = x => Math.abs(cts(projetDe(x, arb) || 0));
    const raps = new Map(), actionsDePol = new Map(), libPol = new Map();
    const rapDe = cle => {
      if (!raps.has(cle)) raps.set(cle, { cle, coms: new Map(), dirs: new Map(), t: bloc(), actions: new Map() });
      return raps.get(cle);
    };
    const polDeCle = (x, l) => x.pol || l.pol;
    const actDe = (R, x, l) => {
      if (!R.actions.has(x.ac)) R.actions.set(x.ac, { ac: x.ac, acL: lisible(x.acL), pol: polDeCle(x, l), t: bloc(), commentaires: [], lignes: [] });
      return R.actions.get(x.ac);
    };
    const ajoute = (R, A, sec, sens, k, v) => { if (!v) return; R.t[sec][sens][k] += v; A.t[sec][sens][k] += v; };
    const nonNul = t => SECS.some(sc => ['D', 'R'].some(sn => t[sc][sn].r1 || t[sc][sn].vo || t[sc][sn].es));
    for (const l of lignes) {
      if (!l.cles.length || (o.pols && !o.pols.includes(l.pol))) continue;
      const s = saisieLigne(l, E);
      const xs = l.cles.map(c => parCle.get(c)).filter(Boolean);
      if (!xs.length) continue;
      const cleRap = x => aff(polDeCle(x, l), x.ac);
      for (const x of xs) {
        const pol = polDeCle(x, l);
        if (!libPol.has(pol)) libPol.set(pol, lisible(x.polL || l.polL));
        const v = cts(x.rea[N - 1]) || cts(x.vo) || cts(projetDe(x, arb) || 0);
        if (v) { if (!actionsDePol.has(pol)) actionsDePol.set(pol, new Set()); actionsDePol.get(pol).add(x.ac); }
        const k = cleRap(x); if (k == null) continue;
        const R = rapDe(k), A = actDe(R, x, l), pj = projetDe(x, arb);
        R.coms.set(l.com || '', (R.coms.get(l.com || '') || 0) + 1);
        ajoute(R, A, x.sec, x.sens, 'r1', cts(x.rea[N - 1]));
        ajoute(R, A, x.sec, x.sens, 'vo', cts(x.vo));
        if (pj != null) ajoute(R, A, x.sec, x.sens, 'es', cts(pj));
      }
      // par défaut, projet de BP N+1 = chiffres des auditions ; sur option, les corrections saisies dans l'outil s'y ajoutent
      // (l'écart avec le projet va à l'action qui porte la ligne ou la sous-ligne)
      const pjL = sens => (l.m[sens].npj ? l.m[sens].pj : null);
      const ed = o.saisies ? s.ed : pjL('D'), er = o.saisies ? s.er : pjL('R');
      for (const [sens, f, e, src] of [['D', 'd', s.ed, s.sd], ['R', 'r', s.er, s.sr]]) {
        if (!o.saisies || src !== 'saisie') continue;
        const avecSous = l.details.length && l.details.some(d => (E[d.id] || {})[f] != null);
        const parts = avecSous
          ? l.details.map(d => { const pjd = (f === 'd' ? d.pjD : d.pjR) || 0, v = (E[d.id] || {})[f]; return { cles: d.cles || l.cles, delta: v == null ? 0 : cts(v) - pjd }; })
          : [{ cles: l.cles, delta: e - (l.m[sens].npj ? l.m[sens].pj : 0) }];
        for (const p of parts) {
          if (!p.delta) continue;
          const xs2 = p.cles.map(c => parCle.get(c)).filter(x => x && x.sens === sens).sort((a, b) => pjAbs(b) - pjAbs(a));
          const x = xs2[0] || xs.find(y => y.sens === sens) || xs[0], k = cleRap(x);
          if (k == null) continue;
          ajoute(rapDe(k), actDe(rapDe(k), x, l), l.sec, sens, 'es', p.delta);
        }
      }
      const principal = xs.slice().sort((a, b) => pjAbs(b) - pjAbs(a))[0], kp = cleRap(principal);
      if (kp != null) {
        const R = rapDe(kp), A = actDe(R, principal, l);
        const com = (E[l.id] || {}).n;
        if (com && String(com).trim()) A.commentaires.push({ ligne: l.nl, texte: String(com).trim() });
        for (const [sens, e] of [['D', ed], ['R', er]]) if (e) A.lignes.push({ nl: l.nl, sec: l.sec, sens, es: e });
        if (l.dir && ed) R.dirs.set(l.dir, (R.dirs.get(l.dir) || 0) + Math.abs(ed));
      }
    }
    /* AP/AE du BP N+1 (feuille « ajustements apae » des Finances) : rangées dans le rapport et l'action de leur politique et
       de leur action, comme les crédits ; le tableau « budget pluriannuel » porte les dépenses (AE en fonctionnement, AP en
       investissement), comme le modèle des Finances. Sans aucune AP/AE, le rapport n'a pas de tableau pluriannuel. */
    for (const z of o.apae || []) {
      const [code, sens, sc, , pol, ac, lib, m] = z;
      if (!m || (o.pols && !o.pols.includes(pol))) continue;
      const k = aff(pol, ac); if (k == null || !raps.has(k)) continue;
      const R = raps.get(k), sec = sc === 'F' ? 'fonctionnement' : 'investissement', v = cts(m);
      if (!R.pluri) R.pluri = { fonctionnement: 0, investissement: 0, n: 0 };
      if (sens === 'D') { R.pluri[sec] += v; R.pluri.n++; }
      if (!R.actions.has(ac)) R.actions.set(ac, { ac, acL: lisible(lib), pol, t: bloc(), commentaires: [], lignes: [] });
      const A = R.actions.get(ac);
      if (!A.ap) A.ap = { fonctionnement: 0, investissement: 0, lignes: [] };
      if (sens === 'D') A.ap[sec] += v;
      A.ap.lignes.push({ code, sens, sec, lib: lisible(lib), montant: v });
    }
    const tri = (a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true });
    return [...raps.values()].filter(R => nonNul(R.t)).sort((a, b) => tri(a.cle, b.cle)).map(R => {
      const actions = [...R.actions.values()].filter(A => nonNul(A.t) || (A.ap && A.ap.lignes.length)).sort((a, b) => a.ac.localeCompare(b.ac)).map(A => {
        const pref = A.lignes.map(z => (/^(.{3,}?) : /.exec(z.nl) || [])[1]).filter(Boolean);
        const freq = new Map(); pref.forEach(p => freq.set(p, (freq.get(p) || 0) + 1));
        const best = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
        const intitule = best && best[1] * 2 > A.lignes.length ? best[0] : '';
        return Object.assign(A, { intitule, lignes: A.lignes.map(z => Object.assign(z, { court: intitule && z.nl.startsWith(intitule + ' : ') ? z.nl.slice(intitule.length + 3) : z.nl })) });
      });
      // parties du rapport : une politique entière, ou seulement certaines de ses actions
      const parPol = new Map(); actions.forEach(A => { if (!parPol.has(A.pol)) parPol.set(A.pol, []); parPol.get(A.pol).push(A); });
      const parties = [...parPol.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([pol, As]) => {
        const toutes = actionsDePol.get(pol) || new Set();
        const entiere = [...toutes].every(ac => As.some(A => A.ac === ac));
        const hors = [...toutes].filter(ac => !As.some(A => A.ac === ac)).sort();
        // la plupart des actions restent : on parle toujours de la politique (ex. A05 sans le partenariat SDIS, comme dans les rapports)
        return { pol, polL: libPol.get(pol) || '', entiere, majoritaire: !entiere && As.length > hors.length, hors, actions: entiere ? [] : As.map(A => ({ ac: A.ac, lib: A.intitule || A.acL })) };
      });
      const p0 = parties[0] || { pol: '', polL: '' };
      return {
        cle: R.cle, pol: p0.pol, polL: p0.polL, parties, N,
        com: [...R.coms.entries()].sort((a, b) => b[1] - a[1])[0][0],
        direction: [...R.dirs.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || '',
        sections: SECS.filter(sc => ['D', 'R'].some(sn => R.t[sc][sn].r1 || R.t[sc][sn].vo || R.t[sc][sn].es)),
        t: R.t, pluri: R.pluri || null, actions
      };
    });
  }


  /* RG-26 : textes des rapports budgétaires de l'année précédente (session du BP N, lus dans les PDF).
     affectationPrecedente : numéros de rapport de l'année précédente dans la commission, par politique et pour les actions
     qui étaient dans un autre rapport que leur politique (ex. G0103102 avec A02, partenariat SDIS à part). */
  function affectationPrecedente(prec, com, pols) {
    const rs = ((prec && prec.rapports) || []).filter(r => r.com === com);
    const pol = new Map(), act = new Map();
    for (const p of pols || []) {
      let best = null, sc = 0;
      for (const r of rs) {
        const n = r.actions.filter(a => a.ac.slice(0, 3) === p).length + (r.actionsObjet || []).filter(a => a.slice(0, 3) === p).length;
        const s2 = (r.pols.includes(p) ? 100 : 0) + n;
        if (s2 > sc) { sc = s2; best = r; }
      }
      if (best) pol.set(p, best.num);
    }
    for (const r of rs) for (const ac of r.actions.map(a => a.ac).concat(r.actionsObjet || [])) {
      if (pol.get(ac.slice(0, 3)) !== r.num && !act.has(ac)) act.set(ac, r.num);
    }
    const nums = rs.map(r => Number(r.num)).filter(Boolean);
    return { pol, act, max: nums.length ? Math.max(...nums) : 0 };
  }
  /* enrichirRapports : pour chaque rapport, le rapport de l'année précédente qui lui correspond (même numéro dans la
     commission, mêmes politiques ou mêmes actions) ; objet, introduction, présentation et blocs repris seulement si le
     périmètre est le même ; texte de chaque action repris par son code. */
  // phrase d'introduction (« … au titre de l'année 2026. ») et ce qui la suit avant la partie I
  function introDe(t) {
    const m = /^(.*?au titre de l['’]ann[ée]e \d{4}\s*\.)\s*(.*)$/s.exec(String(t || ''));
    return m ? { phrase: m[1], suite: m[2].trim() } : { phrase: String(t || ''), suite: '' };
  }
  function enrichirRapports(raps, prec, com) {
    if (!prec || !prec.rapports || !prec.rapports.length) return raps;
    const A0 = prec.annee, A1 = A0 + 1;
    const parCode = new Map();
    for (const r of prec.rapports) for (const a of r.actions) if (!parCode.has(a.ac)) parCode.set(a.ac, { r, a });
    const progs = new Map();                              // intitulés des programmes, tous rapports confondus (« PROGRAMME 01 – … »)
    for (const r of prec.rapports) for (const q of r.programmes || []) if (!progs.has(q.code)) progs.set(q.code, q);
    for (const R of raps) {
      const parts = R.parties || [];
      const pols = parts.filter(q => q.entiere || q.majoritaire).map(q => q.pol).sort();
      const acts = R.actions.map(a => a.ac);
      let best = null, sc = 0;
      for (const r of prec.rapports) {
        const ra = new Set(r.actions.map(a => a.ac).concat(r.actionsObjet || []));
        const ov = acts.filter(a => ra.has(a)).length / Math.max(1, acts.length);
        const op = pols.filter(p => (r.pols.length ? r.pols : r.actions.map(a => a.ac.slice(0, 3))).includes(p)).length;
        if (!ov && !op) continue;
        const s2 = (r.com === com && r.num === String(R.cle).split('|')[0] ? 2 : 0) + ov + op;
        if (s2 > sc) { sc = s2; best = r; }
      }
      const r = best;
      // exact : mêmes politiques (et actions de l'objet) qu'à la session précédente ; proche : une politique en commun ou
      // la plupart des actions ; proche suffit pour reprendre présentation et blocs, l'objet repris est alors surligné
      let meme = false, exact = false;
      if (r) {
        const ra = new Set(r.actions.map(a => a.ac).concat(r.actionsObjet || []));
        const ov = acts.filter(a => ra.has(a)).length / Math.max(1, acts.length);
        // politiques de l'ancien rapport : celles de son objet, à défaut celles de ses actions (ex. un objet qui ne cite aucun code de politique)
        const rp = r.pols.length ? r.pols : [...new Set(r.actions.map(a => a.ac.slice(0, 3)))];
        // couverture : politiques citées ou dont une action figure au rapport, des deux côtés
        const couv26 = [...new Set(rp.concat(r.actions.map(a => a.ac.slice(0, 3)), (r.actionsObjet || []).map(a => a.slice(0, 3))))].sort().join();
        const couv27 = [...new Set(parts.map(q => q.pol))].sort().join();
        exact = couv26 === couv27 && (r.actionsObjet || []).every(a => acts.includes(a));
        meme = exact || (pols.some(p => rp.includes(p)) && ov > 0) || ov >= 0.6;
      }
      R.prec = r ? {
        annee: A0, com: r.com, num: r.num, meme, exact, direction: meme ? r.direction || '' : '',
        objet: meme ? r.objet : '', intro: meme ? introDe(r.intro).phrase.replace(new RegExp('\\b' + A0 + '\\b', 'g'), String(A1)) : '',
        presentation: meme ? (introDe(r.intro).suite ? [{ t: introDe(r.intro).suite }] : []).concat(r.presentation) : [], blocs: meme ? (r.blocs || []).filter(b => b.paras && b.paras.length) : []
      } : null;
      R.programmes = {};
      for (const A of R.actions) {
        const pc = A.ac.slice(0, 5);
        if (R.programmes[pc]) continue;
        const pr = (r && (r.programmes || []).find(q => q.code === pc)) || progs.get(pc);
        if (pr) R.programmes[pc] = { titre: pr.titre, paras: r && (r.programmes || []).includes(pr) ? pr.paras || [] : [] };
      }
      for (const A of R.actions) {
        const dans = r && r.actions.find(a => a.ac === A.ac);
        const x = dans ? { a: dans } : parCode.get(A.ac);
        if (x && (x.a.paras.length || x.a.intitule)) A.prec = { intitule: x.a.intitule || '', paras: x.a.paras };
      }
    }
    return raps;
  }
  /* euros au format des rapports : « 63 840 € », « 16 054,48 € » (centimes seulement s'il y en a) */
  function eurosRapport(c) {
    const v = Math.round(c), a = Math.abs(v), e = Math.floor(a / 100), d = a % 100;
    return (v < 0 ? '-' : '') + String(e).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + String(d).padStart(2, '0') : '') + ' €';
  }
  /* évolution du voté N au projet de BP N+1, comme le modèle : « -82,3 % », « 0,0 % » ; 0 € face à 0 € : « 0 % » */
  function evolutionRapport(es, vo) {
    if (!vo) return es ? 'n.s.' : '0 %';
    return (Math.round((es - vo) / vo * 1000) / 10).toFixed(1).replace('.', ',') + ' %';
  }
  function phraseVariation(es, vo, annee) {
    const d = es - vo;
    if (!d) return ' (identique à ' + annee + ')';
    return ', soit une ' + (d > 0 ? 'hausse' : 'baisse') + ' de ' + eurosRapport(Math.abs(d)) + ' par rapport à ' + annee;
  }

  function ecrireDocx(rapports, meta) {
    const M = meta || {};
    const x = s => xe(s);
    // runs : [texte, options] ; options : b, i, u, hl (surligné jaune), sz (demi-points), caps, color
    const run = (t, f) => {
      f = f || {};
      const fo = f.font || 'Arial';
      const pr = '<w:rFonts w:ascii="' + fo + '" w:hAnsi="' + fo + '" w:cs="' + fo + '"/>' + (f.b ? '<w:b/><w:bCs/>' : '') + (f.i ? '<w:i/><w:iCs/>' : '') + (f.smcaps ? '<w:smallCaps/>' : '') +
        (f.color ? '<w:color w:val="' + f.color + '"/>' : '') + (f.sz ? '<w:sz w:val="' + f.sz + '"/><w:szCs w:val="' + f.sz + '"/>' : '') +
        (f.hl ? '<w:highlight w:val="yellow"/>' : '') + (f.u ? '<w:u w:val="single"/>' : '');
      return String(t).split('\t').map((seg, i) => (i ? '<w:r><w:rPr>' + pr + '</w:rPr><w:tab/></w:r>' : '') +
        (seg ? '<w:r><w:rPr>' + pr + '</w:rPr><w:t xml:space="preserve">' + x(seg) + '</w:t></w:r>' : '')).join('');
    };
    const A_COMPLETER = t => run('[' + t + ']', { hl: true });
    // texte repris de l'année précédente : années, montants et pourcentages surlignés, à actualiser
    const RE_CHIFFRE = /((?:19|20)\d{2}(?:[-–](?:19|20)?\d{2})?|\d[\d\s\u00A0\u202F.,]*\s?(?:M\s?€|k€|€|%|millions?\b|milliards?\b|euros?\b))/g;
    const runRepris = (t, f) => String(t).split(RE_CHIFFRE).map((x, k) => !x ? '' : run(x, k % 2 ? Object.assign({}, f, { hl: true }) : f)).join('');
    /* retours à la ligne du modèle : les espaces entre titres, sous-parties et paragraphes sont de vrais paragraphes vides
       (Arial 11), comme dans les rapports de session ; deux espaces qui se suivent sont fusionnés (le plus grand l'emporte) */
    const BL = n => '\u0000BL' + n + '\u0000';
    const VIDE = '<w:p><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>';
    const retours = xml => xml.replace(/(?:\u0000BL\d+\u0000)+/g, m => VIDE.repeat(Math.max(...m.match(/\d+/g).map(Number))));
    // paragraphe : contenu (runs déjà écrits), options de mise en forme ; ap / av = lignes vides après / avant (1 après par défaut)
    const par = (contenu, f) => {
      f = f || {};
      const pr = (f.style ? '<w:pStyle w:val="' + f.style + '"/>' : '') + (f.keep ? '<w:keepNext/>' : '') + (f.saut ? '<w:pageBreakBefore/>' : '') +
        (f.puce ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : '') +
        (f.bordBas || f.bordHaut ? '<w:pBdr>' + (f.bordHaut ? '<w:top w:val="single" w:sz="' + (f.bordSz || 4) + '" w:space="' + (f.bordHaut === true ? 1 : f.bordHaut) + '" w:color="000000"/>' : '') + (f.bordBas ? '<w:bottom w:val="single" w:sz="' + (f.bordSz || 4) + '" w:space="' + (f.bordBas === true ? 1 : f.bordBas) + '" w:color="000000"/>' : '') + '</w:pBdr>' : '') +
        (f.fond ? '<w:shd w:val="clear" w:color="auto" w:fill="' + f.fond + '"/>' : '') + (f.tabs ? '<w:tabs>' + f.tabs + '</w:tabs>' : '') +
        '<w:spacing w:before="' + (f.avant || 0) + '" w:after="0" w:line="240" w:lineRule="auto"/>' +
        (f.ind ? '<w:ind ' + f.ind + '/>' : '') + (f.jc ? '<w:jc w:val="' + f.jc + '"/>' : '') + (f.sect || '');
      const apres = f.ap != null ? f.ap : f.apres == null ? 1 : Math.round(f.apres / 240);
      return (f.av ? BL(f.av) : '') + '<w:p><w:pPr>' + pr + '</w:pPr>' + (contenu || '') + '</w:p>' + (apres ? BL(apres) : '');
    };
    const P = (t, f, rf) => par(run(t, rf), f);
    const cellule = (contenu, w, f) => {
      f = f || {};
      const b = f.sansBord ? '<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tcBorders>'
        : f.coin ? '<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/></w:tcBorders>' : '';
      return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (f.span ? '<w:gridSpan w:val="' + f.span + '"/>' : '') + b +
        (f.fond ? '<w:shd w:val="clear" w:color="auto" w:fill="' + f.fond + '"/>' : '') + (f.noWrap ? '<w:noWrap/>' : '') + '<w:vAlign w:val="center"/></w:tcPr>' +
        (Array.isArray(contenu) ? contenu.join('') : contenu) + '</w:tc>';
    };
    const pc = (t, f, rf) => par(run(t, Object.assign({ sz: 18 }, rf)), Object.assign({ apres: 0, jc: 'center', ligne: true }, f));
    const eur0 = c => eurosRapport(Math.round(c / 100) * 100);
    const tableau = (largeurs, lignesXml, f) => {
      f = f || {};
      const total = largeurs.reduce((a, b) => a + b, 0);
      const bord = f.sansBord ? '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(c => '<w:' + c + ' w:val="nil"/>').join('') + '</w:tblBorders>'
        : '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(c => '<w:' + c + ' w:val="single" w:sz="4" w:space="0" w:color="000080"/>').join('') + '</w:tblBorders>';
      return '<w:tbl><w:tblPr><w:tblW w:w="' + total + '" w:type="dxa"/>' + (f.ind ? '<w:tblInd w:w="' + f.ind + '" w:type="dxa"/>' : '') + bord +
        '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="' + (f.marge == null ? 40 : f.marge) + '" w:type="dxa"/><w:right w:w="' + (f.marge == null ? 40 : f.marge) + '" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
        largeurs.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>' + lignesXml.map(r => '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r + '</w:tr>').join('') + '</w:tbl>';
    };
    const sansRatifier = t => String(t).replace(/\bratifier\b/g, 'adopter').replace(/\bRatifier\b/g, 'Adopter');
    const CI = M.type === 'commission';                  // RG-27 : rapport de Commission intérieure (avis) ou de Session (décision)
    const titreSection = t => par(run(t, { b: true, sz: 28 }), { keep: true, av: 3, ap: 2, style: 'TitreSection' });
    const LARG = 9372;                                   // largeur du texte : A4, marges 2 cm à gauche, 2,47 cm à droite (modèle)
    const blocs = rapports.map((R, k) => {
      const N = R.N, Np = N + 1, N1 = N - 1;
      const com = R.com || '';
      const out = [];
      // périmètre du rapport : politiques entières et actions isolées (rapports regroupés, RG-25)
      const parties = R.parties && R.parties.length ? R.parties : [{ pol: R.pol, polL: R.polL, entiere: true, actions: [] }];
      const items = parties.flatMap(q => q.entiere || q.majoritaire ? [{ type: 'politique', code: q.pol, lib: q.polL || 'politique ' + q.pol }] : q.actions.map(a => ({ type: 'action', code: a.ac, lib: a.lib || a.ac })));
      const etListe = t => t.length < 2 ? t.join('') : t.slice(0, -1).join(', ') + ' et ' + t[t.length - 1];
      const pols = items.filter(i => i.type === 'politique').map(i => i.code), acts = items.filter(i => i.type === 'action').map(i => i.code);
      const codes = etListe([pols.length ? (pols.length > 1 ? 'politiques ' : 'politique ') + etListe(pols) : '', acts.length ? (acts.length > 1 ? 'actions ' : 'action ') + etListe(acts) : ''].filter(Boolean));
      const codesArt = etListe([pols.length ? (pols.length > 1 ? 'les politiques ' : 'la politique ') + etListe(pols) : '', acts.length ? (acts.length > 1 ? 'les actions ' : 'l’action ') + etListe(acts) : ''].filter(Boolean));
      const plusieurs = items.length > 1, lib = etListe(items.map(i => i.lib));
      // en-tête, au modèle des rapports de session (le bandeau du conseil est dans l'en-tête de la 1re page)
      const dirTxt = (R.prec && R.prec.direction) || R.direction;
      out.push(par(dirTxt ? run(dirTxt.toUpperCase(), { b: true, i: true }) : A_COMPLETER('DIRECTION À COMPLÉTER'), { avant: 0, apres: 0, ind: 'w:left="60"' }));
      // « Ref : » à gauche et « N° D … » à droite, sur la même ligne (modèle)
      out.push(par(run('Ref : ', { sz: 16 }) + A_COMPLETER('référence') + run('\t') + run('N° ', { b: true, sz: 24 }) + run(com + ' ', { sz: 32 }) + (R.numero ? run(R.numero, { sz: 32, hl: true }) : A_COMPLETER('numéro attribué par le service des Assemblées')),
        { av: 1, apres: 0, tabs: '<w:tab w:val="right" w:pos="' + (LARG + 220) + '"/>' }));
      out.push(CI ? par(run('Commission intérieure ', { sz: 28, u: true }) + (M.commissionDate ? run(M.commissionDate, { b: true, sz: 28, u: true }) : A_COMPLETER('du … janvier ' + Np)), { av: 4, apres: 0 })
        : par(run('Session ', { sz: 28, u: true }) + (M.session ? run(M.session, { b: true, sz: 28, u: true }) : A_COMPLETER('des … ' + Np)), { av: 4, apres: 0 }));
      const PR = R.prec || null, AP0 = PR ? PR.annee : N;
      const tagRepris = pres => par(A_COMPLETER('Texte du rapport BP ' + AP0 + ' repris : à actualiser (années et chiffres surlignés)' + (pres ? ' ; présentation : 1 page maximum' : '')), { apres: 0 });
      const parasRepris = ps => ps.forEach((q, i) => out.push(par(runRepris(sansRatifier(q.t), q.gras ? { b: true } : {}), q.puce ? { puce: true, apres: ps[i + 1] && ps[i + 1].puce ? 0 : 240, jc: 'both' } : { jc: 'both', keep: !!q.gras })));
      const objetRuns = (PR && PR.objet ? run(PR.objet, { b: true, hl: !PR.exact }) + (PR.exact ? '' : run(' [périmètre ' + Np + ' : ' + codes + ']', { b: true, hl: true })) : run(lib, { b: true, hl: true }) + run(' (' + codes + ')', { b: true }));
      out.push(par(run('Objet :', { u: true }) + run('\t') + objetRuns,
        { ind: 'w:left="920" w:hanging="860"', tabs: '<w:tab w:val="left" w:pos="920"/>', av: 2, apres: 0 }));
      out.push(P(CI ? 'POUR AVIS AVANT PRESENTATION EN SESSION' : 'POUR DECISION', { jc: 'right', bordHaut: 13, bordBas: 12, av: 5, apres: 0, ind: 'w:left="-40" w:right="-580"' }, { b: true }));
      const intro = PR && PR.intro ? run(PR.intro.replace(/^Le présent rapport a pour objet (de vous|de) présenter les moyens à allouer\s*/, '').replace(/\.$/, '')) : plusieurs && !acts.length
        ? run('aux politiques départementales ') + items.map((i, n) => (n ? run(n === items.length - 1 ? ' et ' : ', ') : '') + run('« ') + run(i.lib, { hl: true }) + run(' » (' + i.code + ')')).join('')
        : items.map((i, n) => (n ? run(n === items.length - 1 ? ' et ' : ', ') : '') + run(i.type === 'politique' ? 'à la politique départementale « ' : 'à l’action « ') + run(i.lib, { hl: true }) + run(' »' + (plusieurs ? ' (' + i.code + ')' : ''))).join('');
      if (PR && PR.intro) out.push(par(run(PR.intro), { jc: 'both', av: 2, apres: 0 }));
      else out.push(par(run('Le présent rapport a pour objet de présenter les moyens à allouer ') + intro + run(', au titre de l’année ' + Np + '.'), { jc: 'both', av: 2, apres: 0 }));
      // I
      out.push(titreSection(plusieurs ? (pols.length > 1 && !acts.length ? 'I – PRESENTATION DES POLITIQUES' : 'I – PRESENTATION') : 'I – PRESENTATION DE LA POLITIQUE'));
      if (PR && PR.presentation.length) { out.push(tagRepris(true)); parasRepris(PR.presentation); } else {
      out.push(par(A_COMPLETER('À compléter (1 page maximum) : contexte ' + (plusieurs ? 'des politiques' : 'de la politique') + ', rôle et compétences du Département, objectifs, faits marquants de ' + N + ' et orientations pour ' + Np), { jc: 'both' }));
      out.push(par(run((plusieurs ? 'Ce rapport porte sur ' : 'Cette politique départementale s’organise autour de ') + R.actions.length + ' action' + (R.actions.length > 1 ? 's' : '') + ' :', { hl: true }), { jc: 'both' }));
      R.actions.forEach((A, i) => out.push(par(run(A.intitule || A.acL || A.ac, { hl: true }) + run(R.actions.length > 1 ? (A === R.actions[R.actions.length - 1] ? '.' : ',') : '.', { hl: true }), { puce: true, apres: i === R.actions.length - 1 ? 240 : 0 })));
      }
      // II
      out.push(titreSection('II – PROPOSITIONS AU TITRE DU BUDGET PRIMITIF ' + Np));
      out.push(P('Globalement, pour ' + (plusieurs ? codesArt : (acts.length ? 'cette action' : 'cette politique')) + ', il vous est proposé de prévoir pour ' + Np + ' :', { jc: 'both' }));
      const secs = R.sections.length ? R.sections : ['fonctionnement'];
      const nomSec = sc => sc === 'fonctionnement' ? 'Fonctionnement' : 'Investissement';
      const BLEU = '0066CC', CYAN = 'CCFFFF';
      // budget pluriannuel : AE (fonctionnement) et AP (investissement) votées au BP N+1, dépenses ; sans AP/AE, pas de tableau (modèle E02)
      if ((R.pluri && R.pluri.n) || (!R.pluri && M.apaeInconnues)) {
        out.push(P('budget pluriannuel', { puce: true, keep: true }));
        if (R.pluri && R.pluri.n) {
          const sp = ['fonctionnement', 'investissement'].filter(sc => secs.includes(sc) || R.pluri[sc]);
          const lp = sp.map(sc => sc === 'fonctionnement' ? 1960 : 1840);
          out.push(tableau(lp, [
            sp.map((sc, i) => cellule(pc(nomSec(sc), {}, { b: true, sz: 22, color: '000000' }), lp[i], { fond: BLEU })).join(''),
            sp.map((sc, i) => cellule(pc(eurosRapport(R.pluri[sc]), {}, { sz: 22 }), lp[i], { noWrap: true })).join('')
          ], { ind: -20 }) + BL(1));
        } else out.push(par(A_COMPLETER('AP / AE à compléter, ou supprimer'), {}));
      }
      // budget annuel : tableau du modèle (CFU N−1, voté N, projet de BP N+1, évolution), 9 pt, colonnes à la largeur des montants
      out.push(P('budget annuel', { puce: true, keep: true }));
      const cel = (sc, sens) => { const v = R.t[sc][sens]; return [eurosRapport(v.r1), eurosRapport(v.vo), eurosRapport(v.es), evolutionRapport(v.es, v.vo)]; };
      const lab = 1140, minC = [1000, 960, 1000, 1000];
      let larg0 = secs.flatMap(sc => [0, 1, 2, 3].map(j => Math.max(minC[j], Math.max(...['D', 'R'].map(sn => cel(sc, sn)[j].length)) * 100 + 140)));
      const dispo = 10500 - lab, tot0 = larg0.reduce((a, b) => a + b, 0);
      const sz = tot0 > dispo ? 16 : 18;
      if (tot0 > dispo) larg0 = larg0.map(w => Math.floor(w * dispo / tot0));
      const larg = [lab].concat(larg0), totL = larg.reduce((a, b) => a + b, 0);
      const ind = Math.round(Math.min(-240, (LARG - totL) / 2));                           // centré sur la page, débordant un peu les marges comme le modèle
      const ent1 = cellule(pc(''), lab, { coin: true }) + secs.map((sc, i) => cellule(pc(nomSec(sc), {}, { b: true, sz: 18 }), larg0.slice(i * 4, i * 4 + 4).reduce((a, b) => a + b, 0), { span: 4 })).join('');
      const ent2 = cellule(pc(''), lab, { coin: true }) + secs.map((sc, i) => ['CFU ' + N1, 'Voté ' + N, 'Projet de BP ' + Np, 'Evolution Voté à BP (%)'].map((t, j) => cellule(pc(t, {}, { b: true, sz: 18 }), larg0[i * 4 + j])).join('')).join('');
      const ligneT = sens => cellule(pc(sens === 'D' ? 'DEPENSES REELLES' : 'RECETTES REELLES', { jc: 'left' }, { b: true, sz: 18 }), lab) + secs.map((sc, i) =>
        cel(sc, sens).map((t, j) => cellule(pc(t, { jc: 'right' }, { sz }), larg0[i * 4 + j], j === 2 ? { fond: CYAN, noWrap: true } : { noWrap: true })).join('')).join('');
      out.push(tableau(larg, [ent1, ent2, ligneT('D'), ligneT('R')], { ind }) + BL(1));
      out.push(P('Le détail de ces propositions vous est présenté, ci-après, par programme et par action.', { jc: 'both' }));
      if (PR && PR.blocs.length) {
        out.push(par(A_COMPLETER('Textes du rapport BP ' + AP0 + ' sans code d’action (programmes, dispositifs) : à répartir dans les actions ci-dessous, ou supprimer'), {}));
        PR.blocs.forEach(b => { out.push(par(run(b.titre, { b: true }), { keep: true })); parasRepris(b.paras); });
      }
      // programme (5 premiers caractères du code d'action) : Arial 13 gras, petites majuscules, grisé −15 %, retrait 1,25 cm,
      // 2 interlignes avant et après ; l'intitulé vient du rapport précédent, sinon à compléter
      const progs = R.programmes || {};
      let progCourant = null;
      const actionsTriees = R.actions.slice().sort((a, b) => a.ac < b.ac ? -1 : a.ac > b.ac ? 1 : 0);
      for (const A of actionsTriees) {
        const pc = A.ac.slice(0, 5);
        if (pc !== progCourant) {
          progCourant = pc;
          const pg = progs[pc];
          out.push(par(run('PROGRAMME ' + pc.slice(3, 5) + ' – ', { b: true, sz: 26, smcaps: true }) + (pg ? run(pg.titre, { b: true, sz: 26, smcaps: true }) : run('[nom du programme ' + pc + ']', { b: true, sz: 26, smcaps: true, hl: true })),
            { keep: true, av: 2, ap: 2, fond: 'D9D9D9', ind: 'w:left="709"' }));
          if (pg && pg.paras && pg.paras.length) { out.push(tagRepris()); parasRepris(pg.paras); }
        }
        out.push(par(run('Action ' + A.ac + ' : ', { b: true, sz: 26 }) + run((A.prec && A.prec.intitule) || A.intitule || A.acL || '', { b: true, sz: 26, hl: !(A.prec && A.prec.intitule) && !A.intitule }), { keep: true, av: 2, jc: 'both', ind: 'w:left="1418"' }));
        if (A.prec && A.prec.paras.length) { out.push(tagRepris()); parasRepris(A.prec.paras); } else
        out.push(par(A_COMPLETER('À compléter : présentation de l’action, dispositifs, bénéficiaires et justification de l’évolution proposée'), { jc: 'both' }));
        const liste = (titre, items) => { out.push(par(run(titre, { i: true, hl: true }), { keep: true, apres: 0 })); items.forEach((t, i) => out.push(par(run(t, { hl: true }), { puce: true, jc: 'both', apres: i === items.length - 1 ? 240 : 0 }))); };
        if (A.commentaires.length) liste('Éléments saisis dans l’outil (à reformuler) :', A.commentaires.map(c => c.ligne + ' : ' + c.texte));
        const det = A.lignes.filter(z => z.es).sort((a, b) => b.es - a.es);
        if (det.length > 1) liste('Répartition des crédits proposés par ligne (à reprendre ou supprimer) :', det.slice(0, 12).map(z => z.court + ' (' + (z.sens === 'D' ? 'dépenses' : 'recettes') + ' de ' + z.sec + ') : ' + eurosRapport(z.es)).concat(det.length > 12 ? ['… et ' + (det.length - 12) + ' autre(s) ligne(s), détail dans l’outil'] : []));
        if (A.ap && A.ap.lignes.length > 1) liste('Autorisations de programme et d’engagement de l’action (à reprendre ou supprimer) :', A.ap.lignes.map(z => z.lib + ' (' + z.code + (z.sens === 'R' ? ', recette' : '') + ') : ' + eurosRapport(z.montant)));
        /* propositions (consignes du service des Assemblées) : toujours « Propositions budgétaires pour cette action : »,
           CP et AE / AP comparés à l'exercice précédent, recettes toujours renseignées ; « ; » entre dépenses et recettes,
           « . » en fin de section, une ligne vide entre fonctionnement et investissement (modèle) */
        let secsA = ['fonctionnement', 'investissement'].filter(sc => ['D', 'R'].some(sn => A.t[sc][sn].es || A.t[sc][sn].vo || A.t[sc][sn].r1) || (A.ap && A.ap[sc]));
        if (!secsA.length) secsA = ['fonctionnement'];
        out.push(par(run('Propositions budgétaires pour cette action :', { b: true }), { keep: true, av: 1, apres: 0 }));
        secsA.forEach((sc, k) => {
          const fct = sc === 'fonctionnement', d = A.t[sc].D, r = A.t[sc].R;
          const comp = v => v.es === v.vo ? ', identique au budget voté ' + N : ', contre ' + eurosRapport(v.vo) + ' au budget voté ' + N;
          const mAp = A.ap ? A.ap[sc] : 0, nomAp = fct ? 'autorisation d’engagement' : 'autorisation de programme';
          const ap = !mAp ? '' : run(' (et ' + (mAp > 0 ? eurosRapport(mAp) + ' en ' + nomAp : 'une réduction de ' + eurosRapport(-mAp) + ' d’' + nomAp) + ', contre ') + A_COMPLETER('… € en ' + N) + run(')');
          out.push(par(run('En dépenses ' + (fct ? 'de fonctionnement' : 'd’investissement') + ' : ' + eurosRapport(d.es) + ' en crédits de paiement' + comp(d)) + ap + run(' ;'), { ind: 'w:left="709"', jc: 'both', apres: 0, keep: true }));
          out.push(par(run('En recettes ' + (fct ? 'de fonctionnement' : 'd’investissement') + ' : ' + (r.es || r.vo ? eurosRapport(r.es) + comp(r) : 'néant') + '.'), { ind: 'w:left="709"', jc: 'both', apres: 0 }));
          if (k < secsA.length - 1) out.push(BL(1));
        });
        out.push(BL(2));
      }
      // III
      /* III : formulations imposées par le service des Assemblées (jamais « ratifier ») ; décisions toujours prévues :
         opérations nouvelles, nouvelles adhésions, subventions, conventions et avenants, demandes de subventions —
         surlignées, à compléter ou supprimer */
      const objPol = (plusieurs && pols.length > 1 && !acts.length ? 'des politiques, présentées' : plusieurs ? 'des politiques et actions, présentées' : (acts.length ? 'de l’action, présentée' : 'de la politique, présentée')) + ' ci-dessus';
      const tiret = (contenu, f) => par(run('- ') + contenu, Object.assign({ ind: 'w:left="709"', jc: 'both' }, f || {}));
      if (CI) {
        out.push(titreSection('III – AVIS SOLLICITES'));
        out.push(par(run('La Commission ') + (M.commission ? run(M.commission, { hl: true }) : A_COMPLETER('…')) + run(' est sollicitée sur ce dossier à présenter aux délibérations de la Session ') + (M.session ? run(M.session) : A_COMPLETER('des …')) + run(' pour :'), { jc: 'both' }));
      } else {
        out.push(titreSection('III – DECISIONS PROPOSEES'));
        out.push(P('Il est proposé d’ :'));
      }
      out.push(tiret(run('adopter les crédits ' + Np + ' nécessaires à la mise en œuvre ' + objPol + '.')));
      out.push(tiret(A_COMPLETER('adopter les opérations nouvelles telles que proposées dans le rapport (préciser dans le corps du rapport le numéro d’opération, le libellé et le montant), ou supprimer') + run(',')));
      out.push(tiret(A_COMPLETER('adhérer aux organismes : uniquement pour les nouvelles adhésions et préciser le nom de l’organisme, montant de l’adhésion/cotisation, ou supprimer') + run(',')));
      out.push(tiret(A_COMPLETER('allouer à l’association XXXX une subvention de XXXX € avec la modalité de versement « XX » conformément à l’annexe 1 du règlement budgétaire et financier. Cette subvention sera imputée au chapitre XXX, nature XXX, fonction XXX du budget départemental …, ou supprimer') + run(','), { apres: 0 }));
      out.push(par(run('NB : préciser dans le rapport le montant de subventions allouées, les imputations budgétaires et les modalités de versement en adoptant la nouvelle codification définie dans la nouvelle version du Règlement Budgétaire et Financier adoptée lors de la Session des 12 et 13 décembre 2024 (F1, F2, I1, I2).', { i: true, sz: 18, hl: true }), { ind: 'w:left="1418"', jc: 'both' }));
      out.push(tiret(A_COMPLETER('adopter les termes de la convention/de l’avenant … tel qu’annexé et ' + (CI ? 'autoriser Monsieur le Président du Conseil Départemental' : 'm’autoriser') + ' à la/le signer, ou supprimer') + run(',')));
      out.push(tiret(A_COMPLETER((CI ? 'autoriser Monsieur le Président du Conseil Départemental' : 'm’autoriser') + ' à solliciter les subventions pouvant être allouées par l’Etat, l’Union européenne, ' + (M.region || 'la Région') + ', les agences de l’eau, etc., ou supprimer') + run('.')));
      out.push(P('J’ai l’honneur de soumettre le présent rapport à vos délibérations.', { av: 2 }));
      out.push(P('Le Président', { ind: 'w:left="3380"', jc: 'center', apres: 0 }));
      out.push(P('du Conseil Départemental', { ind: 'w:left="3380"', jc: 'center', apres: 0 }));
      out.push(par(M.president ? run(M.president) : A_COMPLETER('Prénom NOM'), { ind: 'w:left="3380"', jc: 'center', av: 3, apres: 0 }));
      out.push(par(run('Annexe', { u: true }) + run(' : ') + A_COMPLETER('liste des annexes (conventions, avenants…), ou supprimer'), { av: 2, apres: 0 }));
      // projet de délibération (consignes : articles 1 et 2 imposés, à compléter des autres décisions proposées)
      if (M.deliberation) {
        out.push(par(run('PROJET DE DELIBERATION', { b: true, sz: 28 }), { saut: true, jc: 'center', ap: 2 }));
        out.push(par(run('Objet :', { u: true }) + run('\t') + objetRuns, { ind: 'w:left="920" w:hanging="860"', tabs: '<w:tab w:val="left" w:pos="920"/>', ap: 2 }));
        out.push(par(run('Article 1', { b: true }) + run(' : Le rapport (et son annexe, le cas échéant) sont adoptés.'), { jc: 'both' }));
        out.push(par(run('Article 2', { b: true }) + run(' : Les crédits ' + Np + ' nécessaires à la mise en œuvre ' + objPol.replace(/, présentées? ci-dessus$/, '') + ' sont adoptés.'), { jc: 'both' }));
        out.push(par(A_COMPLETER('Article 3 et suivants : autres décisions proposées dans le rapport (opérations nouvelles, nouvelles adhésions, subventions, conventions et avenants, demandes de subventions), ou supprimer'), { jc: 'both', apres: 0 }));
      }
      // fin de section : la pagination repart à 1 pour chaque rapport, pas de numéro sur la première page
      const sect = '<w:sectPr><w:headerReference w:type="default" r:id="rIdEnTete"/><w:headerReference w:type="first" r:id="rIdBandeau"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1400" w:bottom="1200" w:left="1134" w:header="740" w:footer="567" w:gutter="0"/><w:pgNumType w:start="1"/><w:titlePg/></w:sectPr>';
      return { xml: retours(out.join('')).replace(new RegExp('(' + VIDE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')+$'), ''), sect, dernier: k === rapports.length - 1 };
    });
    const corps = blocs.map(b => b.dernier ? b.xml : b.xml + par('', { apres: 0, sect: b.sect })).join('') + (blocs.length ? blocs[blocs.length - 1].sect : '');
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + corps + '</w:body></w:document>';
    const tnr = '<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="20"/></w:rPr>';
    const entete = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ' + NS + '><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r>' + tnr + '<w:fldChar w:fldCharType="begin"/></w:r><w:r>' + tnr + '<w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r>' + tnr + '<w:fldChar w:fldCharType="separate"/></w:r><w:r>' + tnr + '<w:t>2</w:t></w:r><w:r>' + tnr + '<w:fldChar w:fldCharType="end"/></w:r></w:p></w:hdr>';
    // bandeau de la 1re page : nom du conseil (Arial Black 18) et, à droite, « REPUBLIQUE FRANCAISE » filet nom du département (Arial Black 10)
    const bandeau = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ' + NS + '>' + tableau([6500, 3400], [
      cellule(par(run(M.conseil || 'Conseil départemental', { font: 'Arial Black', sz: 36 }), { apres: 0 }), 6500, { sansBord: true, noWrap: true }) +
      cellule([par(run('REPUBLIQUE FRANCAISE', { font: 'Arial Black', sz: 20, u: true }), { jc: 'center', apres: 0 }), par(run(M.departement || 'DÉPARTEMENT', { font: 'Arial Black', sz: 20 }), { jc: 'center', apres: 0 })], 3400, { sansBord: true, noWrap: true })
    ], { sansBord: true, ind: -80, marge: 0 }) + '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p></w:hdr>';
    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR" w:eastAsia="fr-FR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="TitreSection"><w:name w:val="Titre de partie (rapport)"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pBdr><w:top w:val="single" w:sz="4" w:space="1" w:color="000000"/><w:left w:val="single" w:sz="4" w:space="1" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="1" w:color="000000"/><w:right w:val="single" w:sz="4" w:space="1" w:color="000000"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="BFBFBF"/><w:spacing w:before="0" w:after="0"/><w:ind w:left="-20" w:right="-100"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>' +
      '<w:style w:type="table" w:default="1" w:styleId="TableauNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>';
    const numerotation = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>';
    const reglagesDoc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="709"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';
    const fich = [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
        '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
        '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/header2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'],
      ['docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + x(M.titre || 'Projets de rapports budgétaires') + '</dc:title><dc:creator>' + x(M.auteur || '') + '</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + (M.date || new Date().toISOString().slice(0, 19) + 'Z') + '</dcterms:created></cp:coreProperties>'],
      ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdEnTete" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rIdBandeau" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/></Relationships>'],
      ['word/document.xml', doc], ['word/styles.xml', styles], ['word/numbering.xml', numerotation], ['word/settings.xml', reglagesDoc], ['word/header1.xml', entete], ['word/header2.xml', bandeau]
    ];
    return zipStocke(fich);
  }

  /* =====================================================================================================================
     RG-35 : documents budgétaires d'une collectivité (version publique) — projets pré-rédigés, à relire : présentation
     brève et synthétique (CGCT L1612-35 IV), rapport d'orientation budgétaire (L1612-26), délibérations de prise d'acte du
     débat, d'adoption du budget primitif et de décision modificative. Pas d'IA : des modèles remplis avec les chiffres de
     l'outil ; ce qui reste à écrire ou à vérifier est surligné en jaune. Articles vérifiés sur Légifrance (rédaction en
     vigueur au 1er janvier 2026, ordonnance n° 2025-526).
     ===================================================================================================================== */
  const TYPES_COLL = {
    commune: { nom: 'commune', assemblee: 'conseil municipal', Assemblee: 'Le Conseil municipal', executif: 'le Maire', Executif: 'Le Maire', membres: 'conseillers municipaux',
      visas: ['L2121-29'], dob: 'Les communes de moins de 3 500 habitants ne sont pas tenues de présenter ce rapport (CGCT, art. L2312-1).' },
    cc: { nom: 'communauté de communes', assemblee: 'conseil communautaire', Assemblee: 'Le Conseil communautaire', executif: 'le Président', Executif: 'Le Président', membres: 'conseillers communautaires',
      visas: ['L5211-36'], dob: 'Obligatoire si la communauté comprend au moins une commune de 3 500 habitants et plus ; le rapport est alors transmis aux communes membres (CGCT, art. L5211-36).' },
    ca: { nom: 'communauté d’agglomération', assemblee: 'conseil communautaire', Assemblee: 'Le Conseil communautaire', executif: 'le Président', Executif: 'Le Président', membres: 'conseillers communautaires',
      visas: ['L5211-36'], dob: 'Le rapport est transmis aux communes membres (CGCT, art. L5211-36).' },
    syndicat: { nom: 'syndicat', assemblee: 'comité syndical', Assemblee: 'Le Comité syndical', executif: 'le Président', Executif: 'Le Président', membres: 'délégués',
      visas: ['L5211-36'], dob: 'Pour un syndicat de communes : obligatoire s’il comprend au moins une commune de 3 500 habitants et plus (CGCT, art. L5211-36) ; syndicat mixte : à vérifier selon ses statuts.' }
  };
  /* chiffres utiles aux documents, calculés sur les lignes de l'outil (montants en centimes) */
  function donneesDocsCollectivite(lignes, entries, ex) {
    const N = ex.N, D = { N, Np: N + 1, N1: ex.anRef || N - 1, dateArrete: ex.dateArrete || null, nom: ex.collectivite || '' };
    const cle = (sec, sens) => sec[0].toUpperCase() + sens;
    const tot = {}; ['FD', 'FR', 'ID', 'IR'].forEach(k => { tot[k] = { bp: 0, vo: 0, re: 0, r1: 0, es: 0, dm: 0 }; });
    const chap = {}, lignesInv = [], dm = [], mouv = [];
    for (const l of lignes) {
      const s = saisieLigne(l, entries);
      for (const S of ['D', 'R']) {
        const m = l.m[S]; if (!m.bp && !m.vo && !m.re && !m.r1 && !(S === 'D' ? s.ed : s.er) && !(S === 'D' ? s.dmd : s.dmr)) continue;
        const k = cle(l.sec, S), t = tot[k], es = (S === 'D' ? s.ed : s.er);
        if (es == null && (m.vo || m.bp || m.r1)) D.sansMontant = (D.sansMontant || 0) + 1;
        const esv = es != null ? es : m.vo;   // sans proposition : voté reconduit
        t.bp += m.bp; t.vo += m.vo; t.re += m.re; t.r1 += m.r1; t.es += esv;
        const dmv = S === 'D' ? s.dmd : s.dmr; if (dmv) { t.dm += dmv; dm.push({ sens: S, sec: l.sec, chap: l.pol, chapL: l.polL, compte: l.ac || '', lib: S === 'R' && l.nlR || l.acL || l.nl, montant: dmv, note: ((entries || {})[l.id] || {}).dmn || '' }); }
        const kc = k + '|' + l.pol; chap[kc] = chap[kc] || { k, chap: l.pol, lib: l.polL, bp: 0, es: 0, r1: 0, vo: 0, re: 0 };
        chap[kc].vo += m.vo; chap[kc].re += m.re; if (es != null && Math.abs(es - m.vo) >= 100) mouv.push({ k, lib: S === 'R' && l.nlR || l.acL || l.nl, chap: l.pol, d: es - m.vo, es });
        chap[kc].bp += m.bp; chap[kc].es += esv; chap[kc].r1 += m.r1;
        if (k === 'ID' && esv) lignesInv.push({ lib: l.acL || l.nl, es: esv, chap: l.pol });
      }
    }
    D.tot = tot; D.mouv = mouv.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)); D.reports = {}; for (const k in ex.reports || {}) D.reports[k] = Math.round(ex.reports[k] * 100);
    D.chap = Object.values(chap).sort((a, b) => b.es - a.es);
    D.inv = lignesInv.sort((a, b) => b.es - a.es).slice(0, 6);
    D.dm = dm.sort((a, b) => (a.sec === b.sec ? 0 : a.sec === 'fonctionnement' ? -1 : 1) || (a.sens === b.sens ? 0 : a.sens === 'D' ? -1 : 1) || b.montant - a.montant);
    const c = (k, ch) => D.chap.find(x => x.k === k && x.chap === ch) || { bp: 0, es: 0, r1: 0 };
    D.personnel = c('FD', '012'); D.interets = c('FD', '66'); D.capital = c('ID', '16'); D.emprunt = c('IR', '16');
    D.epargneN1 = tot.FR.r1 - tot.FD.r1; D.epargneNp = tot.FR.es - tot.FD.es;
    return D;
  }
  /* RG-97 : l'excédent de fonctionnement couvre d'abord le besoin de financement de l'investissement ; le reste est libre (R1612-53) */
  function affecterResultat(R) {
    const v = k => R[k] || 0, cumul = v('resF') + v('repF'), besoin = Math.max(0, -(v('soldeI') + v('rarR') - v('rarD'))), dispo = Math.max(0, cumul), r1068 = Math.min(dispo, besoin);
    return { cumul, besoin, r1068, r002: dispo - r1068, manque: besoin - r1068 };
  }
  function ecrireDocsCollectivite(D, M) {
    M = M || {};
    const T = TYPES_COLL[M.type] || TYPES_COLL.commune, docs = M.docs || [], N = D.N, Np = D.Np, N1 = D.N1;
    const x = s => xe(s);
    const run = (t, f) => { f = f || {}; const pr = (f.b ? '<w:b/><w:bCs/>' : '') + (f.i ? '<w:i/>' : '') + (f.u ? '<w:u w:val="single"/>' : '') + (f.color ? '<w:color w:val="' + f.color + '"/>' : '') +
      (f.sz ? '<w:sz w:val="' + f.sz + '"/><w:szCs w:val="' + f.sz + '"/>' : '') + (f.hl ? '<w:highlight w:val="yellow"/>' : '') + (f.caps ? '<w:caps/>' : '');
      return '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + x(t) + '</w:t></w:r>'; };
    const AC = t => run('[' + t + ']', { hl: true });
    const par = (c, f) => { f = f || {}; return '<w:p><w:pPr>' + (f.style ? '<w:pStyle w:val="' + f.style + '"/>' : '') + (f.saut ? '<w:pageBreakBefore/>' : '') + (f.keep ? '<w:keepNext/>' : '') +
      (f.puce ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : '') + (f.fond ? '<w:shd w:val="clear" w:color="auto" w:fill="' + f.fond + '"/>' : '') +
      '<w:spacing w:before="' + (f.av == null ? 0 : f.av) + '" w:after="' + (f.ap == null ? 120 : f.ap) + '"/>' + (f.ind ? '<w:ind ' + f.ind + '/>' : '') + (f.jc ? '<w:jc w:val="' + f.jc + '"/>' : '') + '</w:pPr>' + (c || '') + '</w:p>'; };
    const P = (t, f, rf) => par(run(t, rf), f);
    const H1 = (t, saut) => par(run(t), { style: 'Titre1', saut, keep: true });
    const H2 = t => par(run(t), { style: 'Titre2', keep: true });
    const puce = c => par(c, { puce: true, ap: 60 });
    let exact = false;   // une délibération s'écrit au centime ; un rapport s'arrondit à l'euro
    const E = c => eurosRapport(exact ? Math.round(c || 0) : Math.round((c || 0) / 100) * 100);
    const pct = (a, b) => { if (!b) return '—'; const v = Math.round((a / b * 100 - 100) * 10) / 10; return v ? (v > 0 ? '+' : '') + v.toFixed(1).replace('.', ',') + ' %' : '0 %'; };
    const part = (a, b) => b ? Math.round(a / b * 100) + ' %' : '—';
    const LARG = 9638;
    const cell = (c, w, f) => { f = f || {}; return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (f.fond ? '<w:shd w:val="clear" w:color="auto" w:fill="' + f.fond + '"/>' : '') + '<w:vAlign w:val="center"/></w:tcPr>' +
      par(run(c, { b: f.b, sz: 19, color: f.color, hl: /^\[.*\]$/.test(c) }), { ap: 0, jc: f.jc || 'left' }) + '</w:tc>'; };
    const tab = (larg, entete, rows, totalRow) => {
      const tot = larg.reduce((a, b) => a + b, 0), bd = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(c => '<w:' + c + ' w:val="single" w:sz="4" w:space="0" w:color="9AA3BF"/>').join('');
      const ligne = (r, f) => '<w:tr><w:trPr><w:cantSplit/>' + (f && f.head ? '<w:tblHeader/>' : '') + '</w:trPr>' + r.map((c, i) => cell(c, larg[i], Object.assign({ jc: i ? 'right' : 'left' }, f))).join('') + '</w:tr>';
      return '<w:tbl><w:tblPr><w:tblW w:w="' + tot + '" w:type="dxa"/><w:tblBorders>' + bd + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
        larg.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>' + ligne(entete, { b: true, fond: 'E8EBF4', head: true }) + rows.map(r => ligne(r)).join('') + (totalRow ? ligne(totalRow, { b: true, fond: 'F4F6FA' }) : '') + '</w:tbl>' + P('', { ap: 60 });
    };
    const nomColl = M.nom || D.nom || 'Nom de la collectivité';
    const seance = M.seance ? run(M.seance, { b: true }) : AC('date de la séance');
    const signe = (fonction) => [P('Fait et délibéré les jour, mois et an susdits.', { av: 240 }), P(fonction || ('Pour extrait conforme, ' + T.executif + ',').replace(/^./, c => c.toUpperCase()), { ind: 'w:left="5200"', ap: 0 }),
      par(M.signataire ? run(M.signataire, { b: true }) : AC('Prénom NOM'), { ind: 'w:left="5200"', av: 600 })].join('');
    const entete = (titre, sousTitre, saut) => [par(run(nomColl.toUpperCase(), { b: true, sz: 24, color: '0F4C5C' }), { saut, ap: 0 }),
      P(T.nom.replace(/^./, c => c.toUpperCase()), { ap: 240 }, { sz: 18, color: '5F6783' }),
      par(run(titre, { b: true, sz: 34 }), { ap: 60, style: 'Titre' }), sousTitre ? P(sousTitre, { ap: 240 }, { i: true, color: '5F6783' }) : ''].join('');
    const visas = arts => P('Vu le code général des collectivités territoriales, notamment ' + (arts.concat(T.visas).length > 1 ? 'ses articles ' : 'son article ') + arts.concat(T.visas).filter((v, i, a) => a.indexOf(v) === i).join(', ').replace(/, ([^,]*)$/, ' et $1') + ',', { jc: 'both', ap: 60 });
    const incomplet = D.sansMontant ? par(AC(D.sansMontant + ' ligne' + (D.sansMontant > 1 ? 's' : '') + ' sans montant ' + Np + ' : le voté ' + N + ' y est repris. Compléter le budget avant de diffuser ce document.'), { ap: 160 }) : '';
    const delibEntete = (objet, saut) => [entete('Extrait du registre des délibérations', T.assemblee.replace(/^./, c => c.toUpperCase()) + ' · séance du ' + (M.seance || '…'), saut),
      par(run('Membres en exercice : ') + AC('…') + run('   Présents : ') + AC('…') + run('   Votants : ') + AC('…'), { ap: 60 }),
      par(run('Date de la convocation : ') + AC('…') + run('   Secrétaire de séance : ') + AC('…'), { ap: 240 }),
      par(run('Objet : ', { b: true }) + run(objet, { b: true }), { fond: 'F4F6FA', ap: 240 })].join('');
    const SEC = { fonctionnement: 'Fonctionnement', investissement: 'Investissement' };
    const totaux = () => tab([3238, 1600, 1600, 1600, 1600], ['', 'Dépenses BP ' + Np, 'Recettes BP ' + Np, 'Rappel dépenses BP ' + N, 'Rappel recettes BP ' + N], [
      ['Fonctionnement', E(D.tot.FD.es), E(D.tot.FR.es), E(D.tot.FD.bp), E(D.tot.FR.bp)],
      ['Investissement', E(D.tot.ID.es), E(D.tot.IR.es), E(D.tot.ID.bp), E(D.tot.IR.bp)]],
      ['Total (mouvements réels)', E(D.tot.FD.es + D.tot.ID.es), E(D.tot.FR.es + D.tot.IR.es), E(D.tot.FD.bp + D.tot.ID.bp), E(D.tot.FR.bp + D.tot.IR.bp)]);
    const chapitres = (k, max) => { const L = D.chap.filter(c => c.k === k && (c.es || c.bp)), t = L.reduce((a, c) => a + c.es, 0), top = L.slice(0, max || 8);
      return tab([4838, 1600, 1600, 1600], ['Chapitre', 'BP ' + Np, 'Part', 'Évolution / BP ' + N], top.map(c => [c.chap + ' – ' + c.lib, E(c.es), part(c.es, t), pct(c.es, c.bp)]), ['Total', E(t), '100 %', pct(t, L.reduce((a, c) => a + c.bp, 0))]); };
    const out = [];
    let premier = true;
    const saut = () => { const s = !premier; premier = false; return s; };
    // ---------- briques communes aux rapports au conseil ----------
    const LIB = { FD: 'Dépenses de fonctionnement', FR: 'Recettes de fonctionnement', ID: 'Dépenses d’investissement', IR: 'Recettes d’investissement' };
    const signeE = v => (v > 0 ? '+' : '') + E(v);
    const noteSynthese = () => P(M.type === 'commune' ? 'Ce rapport vaut note explicative de synthèse. Dans les communes de 3 500 habitants et plus, elle est envoyée avec la convocation, cinq jours francs avant la séance (CGCT, art. L2121-12).' : 'Ce rapport vaut note explicative de synthèse, envoyée avec la convocation, cinq jours francs avant la séance (CGCT, art. L2121-12 et L5211-1).', { jc: 'both', ap: 200 }, { i: true, sz: 18, color: '5F6783' });
    const visasCGI = () => P('Vu le code général des impôts, notamment ses articles 1636 B sexies et 1639 A,', { jc: 'both', ap: 60 });
    const decide = mot => [P('Après en avoir délibéré,', { av: 120 }), P(mot || 'DÉCIDE', { jc: 'center', av: 120, ap: 120 }, { b: true })].join('');
    const art = (n, c) => par(run('Article ' + n, { b: true }) + run(' : ') + c, { jc: 'both' });
    // ---------- RG-93 : rapport au conseil, budget primitif ----------
    exact = false; if (docs.includes('rapbp')) {
      out.push(entete('Le budget primitif ' + Np, 'Rapport au ' + T.assemblee + ', présenté par ' + T.executif, saut())); if (incomplet) out.push(incomplet);
      out.push(noteSynthese()); out.push(H1('1. L’essentiel'));
      out.push(puce(run('Le budget ' + Np + ' prévoit ' + E(D.tot.FD.es) + ' pour le fonctionnement et ' + E(D.tot.ID.es) + ' pour l’investissement.')));
      out.push(puce(run('Par rapport au budget primitif ' + N + ' : ' + pct(D.tot.FD.es, D.tot.FD.bp) + ' en fonctionnement, ' + pct(D.tot.ID.es, D.tot.ID.bp) + ' en investissement.')));
      out.push(puce(D.epargneNp >= 0 ? run('Les recettes de fonctionnement dépassent les dépenses de ') + run(E(D.epargneNp), { b: true }) + run('. ' + (D.capital.es ? 'Ce montant ' + (D.epargneNp >= D.capital.es ? 'couvre' : 'ne couvre pas') + ' le remboursement du capital de la dette (' + E(D.capital.es) + ').' : 'Ce montant finance l’investissement.')) : run('Les dépenses de fonctionnement dépassent les recettes de ' + E(-D.epargneNp) + '. ') + AC('expliquer comment l’équilibre est obtenu : excédent reporté, économies, recettes nouvelles')));
      out.push(puce(AC('Une phrase : ce que ce budget change pour les habitants')));
      out.push(H1('2. L’équilibre général')); out.push(totaux());
      out.push(H1('3. Ce qui change par rapport au budget voté en ' + N));
      if (D.mouv.length) ['FD', 'FR', 'ID', 'IR'].forEach(k => { const L = D.mouv.filter(m => m.k === k).slice(0, 5); if (!L.length) return; out.push(H2(LIB[k])); out.push(tab([4438, 1600, 1600, 2000], ['Ligne', 'Proposé ' + Np, 'Évolution', 'Pourquoi'], L.map(m => [m.chap + ' – ' + m.lib, E(m.es), signeE(m.d), '[à expliquer]']))); });
      else out.push(par(AC('Aucune proposition ' + Np + ' saisie : compléter l’écran « Budget ' + Np + ' »')));
      out.push(H1('4. Les dépenses de fonctionnement')); out.push(chapitres('FD', 8)); out.push(H1('5. Les recettes de fonctionnement')); out.push(chapitres('FR', 8)); out.push(par(AC('Taux d’imposition : maintien ou évolution, et produit attendu')));
      out.push(H1('6. L’investissement et son financement')); out.push(chapitres('ID', 8)); if (D.tot.IR.es) out.push(chapitres('IR', 6));
      out.push(H1('7. La dette')); out.push(puce(run('Annuité ' + Np + ' : ' + E(D.capital.es + D.interets.es) + ', dont capital ' + E(D.capital.es) + ' et intérêts ' + E(D.interets.es) + '.' + (D.emprunt.es ? ' Emprunt nouveau inscrit : ' + E(D.emprunt.es) + '.' : ' Aucun emprunt nouveau inscrit.'))));
      out.push(H1('Il est proposé au ' + T.assemblee)); out.push(puce(run('d’adopter le budget primitif ' + Np + ', voté par chapitre ;'))); out.push(puce(run('d’autoriser, s’il le souhaite, ' + T.executif + ' à déplacer des crédits entre chapitres dans la limite fixée par la loi.')));
    }
    // ---------- présentation brève et synthétique ----------
    exact = false; if (docs.includes('presentation')) {
      out.push(entete('Le budget ' + Np + ' en bref', 'Présentation brève et synthétique jointe au budget primitif, à mettre en ligne après son adoption (CGCT, art. L1612-35 IV)', saut())); if (incomplet) out.push(incomplet);
      out.push(P('Ce document permet à chacun de saisir les enjeux du budget ' + Np + ' de la ' + T.nom + '. Il est établi à partir du projet de budget soumis au ' + T.assemblee + '.', { jc: 'both' }));
      out.push(par(AC('Une ou deux phrases sur les priorités de l’année : ce que le budget ' + Np + ' permet de faire pour les habitants.'), { jc: 'both' }));
      out.push(H2('Le budget ' + Np + ' en chiffres'));
      out.push(totaux());
      out.push(P('Montants des mouvements réels, hors opérations d’ordre et reports.', { ap: 200 }, { i: true, sz: 18, color: '5F6783' }));
      out.push(H2('D’où viennent les recettes de fonctionnement ?')); out.push(chapitres('FR', 6));
      out.push(H2('À quoi servent les dépenses de fonctionnement ?')); out.push(chapitres('FD', 6));
      out.push(H2('Les principaux investissements'));
      if (D.inv.length) D.inv.forEach(i => out.push(puce(run(i.lib + ' : ') + run(E(i.es), { b: true }))));
      else out.push(par(AC('principaux projets d’investissement')));
      { const NR = { '10': 'fonds de compensation de la TVA et taxe d’aménagement', '13': 'subventions', '16': 'emprunt', '024': 'ventes de biens' }, L = D.chap.filter(c => c.k === 'IR' && c.es).slice(0, 5).map(c => (NR[c.chap] || c.lib) + ' ' + E(c.es)); if (D.epargneNp > 0) L.push('épargne dégagée en fonctionnement ' + E(D.epargneNp));
        out.push(puce(L.length ? run('Financés par : ' + L.join(', ') + '.') : run('Financés par : ') + AC('subventions, FCTVA, autofinancement, emprunt'))); }
      out.push(H2('La dette'));
      out.push(puce(run('Remboursement du capital prévu en ' + Np + ' : ' + E(D.capital.es) + ' ; intérêts : ' + E(D.interets.es) + '.')));
      { const d = ((M.officiel && M.officiel.serie) || []).filter(x => x.de != null).slice(-1)[0]; out.push(puce(run('Encours de la dette au 1er janvier ' + Np + ' : ') + AC('montant') + run('.' + (d ? ' Dernier montant publié : ' + E(d.de * 100) + ' au 31 décembre ' + d.an + '.' : '')))); }
      out.push(H2('Pour aller plus loin'));
      out.push(par(run('Le budget complet est consultable ') + AC('lieu et site internet') + run('.'), { jc: 'both' }));
    }
    // ---------- rapport d'orientation budgétaire ----------
    exact = false; if (docs.includes('rob')) {
      out.push(entete('Rapport d’orientation budgétaire ' + Np, 'Présenté par ' + T.executif + ' au ' + T.assemblee + ' dans les dix semaines précédant l’examen du budget (CGCT, art. L1612-26)', saut())); if (incomplet) out.push(incomplet);
      out.push(par(run('À savoir : ', { b: true }) + run(T.dob), { fond: 'FFF8E1', jc: 'both' }));
      out.push(H1('1. Le contexte'));
      out.push(par(AC('Contexte national (loi de finances ' + Np + ', dotations, inflation, taux d’intérêt) et local (population, projets du territoire). Quelques lignes.'), { jc: 'both' }));
      out.push(H1('2. La situation financière'));
      if (M.officiel && M.officiel.serie && M.officiel.serie.length) {   // RG-75 : huit années de comptes officiels (OFGL)
        const S8 = M.officiel.serie.slice(-6), e = v => v == null ? '—' : E(v * 100), w = Math.floor((LARG - 2600) / S8.length);
        out.push(H2('Les comptes de ' + S8[0].an + ' à ' + S8[S8.length - 1].an));
        out.push(tab([LARG - w * S8.length].concat(S8.map(() => w)), ['Budget principal'].concat(S8.map(x => String(x.an))), [['Recettes de fonctionnement', 'rf'], ['Dépenses de fonctionnement', 'df'], ['Épargne brute', 'eb'], ['Dépenses d’équipement', 'eq'], ['Dette au 31 décembre', 'de']].map(([n, k]) => [n].concat(S8.map(x => e(x[k]))))));
        const d = S8[S8.length - 1]; if (d.de != null && d.eb > 0) out.push(puce(run('Dette au 31 décembre ' + d.an + ' : ' + e(d.de) + ', soit ' + (d.de / d.eb).toFixed(1).replace('.', ',') + ' années d’épargne brute.')));
        out.push(P('Source : comptes individuels, Observatoire des finances et de la gestion publique locales (OFGL), données DGFiP.', { ap: 160 }, { i: true, sz: 18, color: '5F6783' }));
      }
      out.push(H2('Exercice ' + N1 + ' (réalisé)'));
      out.push(puce(run('Recettes réelles de fonctionnement : ' + E(D.tot.FR.r1) + ' ; dépenses réelles de fonctionnement : ' + E(D.tot.FD.r1) + '.')));
      out.push(puce(run('Épargne brute estimée (recettes moins dépenses réelles de fonctionnement) : ') + run(E(D.epargneN1), { b: true }) + run('.')));
      out.push(puce(run('Dépenses réelles d’investissement : ' + E(D.tot.ID.r1) + '.')));
      out.push(H2('Exercice ' + N + ' (exécution au ' + (D.dateArrete ? D.dateArrete.split('-').reverse().join('/') : '…') + ')'));
      out.push(puce(run('Fonctionnement : ' + E(D.tot.FD.re) + ' de dépenses réalisées sur ' + E(D.tot.FD.vo) + ' votés (' + part(D.tot.FD.re, D.tot.FD.vo) + ').')));
      out.push(puce(run('Investissement : ' + E(D.tot.ID.re) + ' réalisés sur ' + E(D.tot.ID.vo) + ' votés (' + part(D.tot.ID.re, D.tot.ID.vo) + ').')));
      out.push(puce(AC('Faits marquants de l’année ' + N)));
      out.push(H1('3. Les orientations pour ' + Np));
      out.push(H2('Fonctionnement'));
      out.push(puce(run('Dépenses : ' + E(D.tot.FD.es) + ' (' + pct(D.tot.FD.es, D.tot.FD.bp) + ' par rapport au BP ' + N + ').')));
      out.push(puce(run('Recettes : ' + E(D.tot.FR.es) + ' (' + pct(D.tot.FR.es, D.tot.FR.bp) + ').')));
      out.push(puce(run('Épargne brute prévisionnelle : ') + run(E(D.epargneNp), { b: true }) + run('.')));
      out.push(puce(AC('Évolution des taux de fiscalité envisagée, ou maintien')));
      out.push(H2('Investissement'));
      out.push(puce(run('Dépenses réelles prévues : ' + E(D.tot.ID.es) + ' ; recettes : ' + E(D.tot.IR.es) + '.')));
      D.inv.slice(0, 4).forEach(i => out.push(puce(run(i.lib + ' : ' + E(i.es)))));
      out.push(H1('4. Les engagements pluriannuels'));
      if (M.horizon && M.horizon.annees && M.horizon.annees.length > 1) {   // RG-113 : la projection de l'écran « Jusqu'en 2029 », avec ses hypothèses
        const Z = M.horizon, Y = Z.annees, e = v => v == null ? '—' : E(v * 100), w = Math.floor((LARG - 2500) / Y.length);
        out.push(H2('Les années ' + Y[1].an + ' à ' + Y[Y.length - 1].an + ', à décisions inchangées' + (Z.choix.length ? ', avec les choix listés' : '')));
        out.push(P(Z.dit, { jc: 'both' }));
        out.push(tab([LARG - w * Y.length].concat(Y.map(() => w)), ['Budget principal'].concat(Y.map(x => x.an + (x.base ? ' (réel)' : ' (estimé)'))), [['Recettes de fonctionnement', 'rf'], ['Dépenses de fonctionnement', 'df'], ['Épargne brute', 'eb'], ['Remboursement de la dette', 'remb'], ['Épargne nette', 'en'], ['Dépenses d’équipement', 'eq'], ['Emprunt', 'emp'], ['Dette au 31 décembre', 'dette']].filter(([, k]) => Y.some(x => x[k] != null)).map(([n, k]) => [n].concat(Y.map(x => e(x[k]))))));
        Z.alertes.forEach(x => out.push(puce(run(x, { b: true }))));
        if (Z.choix.length) { out.push(P('Choix comptés :', { av: 120 }, { b: true })); Z.choix.forEach(x => out.push(puce(run(x)))); }
        out.push(P('Hypothèses :', { av: 120 }, { b: true })); Z.hypotheses.forEach(x => out.push(puce(run(x))));
        out.push(P('Estimation, à actualiser. Sources : comptes publiés par la DGFiP et l’OFGL ; Banque de France, projections du 18 décembre 2026 ; décret n° 2025-86 du 30 janvier 2025 (CNRACL).', { ap: 160 }, { i: true, sz: 18, color: '5F6783' }));
      }
      out.push(par(AC('Autorisations de programme et crédits de paiement, plan pluriannuel d’investissement : projets, montants et calendrier.'), { jc: 'both' }));
      out.push(H1('5. Les dépenses de personnel et les effectifs'));
      out.push(puce(run('Dépenses de personnel (chapitre 012) : ' + E(D.personnel.r1) + ' réalisés en ' + N1 + ', ' + E(D.personnel.bp) + ' au BP ' + N + ', ' + E(D.personnel.es) + ' proposés pour ' + Np + ' (' + pct(D.personnel.es, D.personnel.bp) + ').')));
      out.push(puce(AC('Structure et évolution des effectifs, rémunérations, avantages en nature, temps de travail (contenu prévu par l’art. L1612-26)')));
      out.push(H1('6. La dette'));
      out.push(puce(run('Annuité prévue en ' + Np + ' : ' + E(D.capital.es + D.interets.es) + ' (capital ' + E(D.capital.es) + ', intérêts ' + E(D.interets.es) + ')' + (D.emprunt.es ? ' ; emprunt nouveau envisagé : ' + E(D.emprunt.es) : '') + '.')));
      out.push(puce(AC('Encours, structure (taux fixe / variable), durée de vie résiduelle, capacité de désendettement')));
    }
    // ---------- délibération : prise d'acte du débat d'orientation budgétaire ----------
    exact = false; if (docs.includes('dob')) {
      out.push(delibEntete('Débat d’orientation budgétaire ' + Np, saut()));
      out.push(P(T.Assemblee + ',', { ap: 60 }));
      out.push(visas(['L1612-26']));
      out.push(P('Vu le rapport d’orientation budgétaire ' + Np + ' présenté par ' + T.executif + ' et transmis aux ' + T.membres + ',', { jc: 'both', ap: 60 }));
      out.push(par(run('Considérant que ce rapport a donné lieu à un débat lors de la séance du ') + seance + run(',')));
      out.push(P('Après en avoir débattu,', { av: 120 }));
      out.push(P('PREND ACTE', { jc: 'center', av: 120, ap: 120 }, { b: true }));
      out.push(par(run('Article 1', { b: true }) + run(' : de la tenue du débat d’orientation budgétaire pour l’exercice ' + Np + ', sur la base du rapport annexé à la présente délibération.'), { jc: 'both' }));
      out.push(par(run('Article 2', { b: true }) + run(' : la présente délibération et le rapport sont transmis au représentant de l’État et publiés' + (M.type === 'commune' ? '' : ', et le rapport est transmis aux communes membres') + '.'), { jc: 'both' }));
      out.push(signe());
    }
    // ---------- délibération : budget primitif ----------
    exact = true; if (docs.includes('bp')) {
      out.push(delibEntete('Budget primitif ' + Np, saut())); if (incomplet) out.push(incomplet);
      out.push(P(T.Assemblee + ',', { ap: 60 }));
      out.push(visas(['L1612-2', 'L1612-26', 'L1612-35']));
      out.push(P('Vu l’instruction budgétaire et comptable M57,', { ap: 60 }));
      out.push(par(run('Vu le débat d’orientation budgétaire du ') + AC('date, ou supprimer si non requis') + run(',')));
      out.push(P('Vu le projet de budget primitif ' + Np + ' et ses annexes, communiqués aux ' + T.membres + ' douze jours au moins avant la séance,', { jc: 'both', ap: 60 }));
      out.push(P('Après en avoir délibéré,', { av: 120 }));
      out.push(P('DÉCIDE', { jc: 'center', av: 120, ap: 120 }, { b: true }));
      out.push(par(run('Article 1', { b: true }) + run(' : le budget primitif ' + Np + ' est adopté. Il s’équilibre en dépenses et en recettes comme suit :'), { jc: 'both' }));
      out.push(totaux());
      { const ec = D.tot.FR.es + D.tot.IR.es - D.tot.FD.es - D.tot.ID.es; if (Math.abs(ec) >= 100) out.push(par(AC(ec < 0 ? 'Il manque ' + E(-ec) + ' de recettes : reprendre le résultat ' + N + ' (001, 002, 1068), inscrire un emprunt ou réduire les dépenses. Un budget se vote en équilibre' : 'Les recettes dépassent les dépenses de ' + E(ec) + ' : vérifier l’équilibre avant le vote'), { jc: 'both' })); }
      out.push(par(AC('Ajouter les opérations d’ordre et le virement entre sections : le tableau ne reprend que les mouvements réels de l’outil ; vérifier l’équilibre de chaque section'), { jc: 'both' }));
      out.push(par(run('Article 2', { b: true }) + run(' : le budget est voté ') + AC('par nature, au niveau du chapitre (à vérifier selon le mode de vote retenu)') + run('.'), { jc: 'both' }));
      out.push(par(run('Article 3', { b: true }) + run(' : ' + T.executif + ' est chargé de l’exécution de la présente délibération.'), { jc: 'both' }));
      out.push(signe());
    }
    // ---------- RG-94 : délibération, taux d'imposition ----------
    exact = false; if (docs.includes('taux')) {
      out.push(delibEntete('Taux des impôts directs locaux pour ' + Np, saut())); out.push(P(T.Assemblee + ',', { ap: 60 })); out.push(visas([])); out.push(visasCGI());
      out.push(par(run('Vu l’état de notification des bases prévisionnelles ' + Np + ' (état 1259) transmis par les services fiscaux') + run(','), { ap: 60 }));
      out.push(P('Considérant que les taux sont votés chaque année et transmis aux services fiscaux avant le 15 avril, ou avant le 30 avril l’année du renouvellement de l’assemblée,', { jc: 'both', ap: 60 })); out.push(decide());
      const f = (M.officiel && M.officiel.taux) || {}, TX = [['TFPB', 'Taxe foncière sur les propriétés bâties'], ['TFPNB', 'Taxe foncière sur les propriétés non bâties'], ['THRS', 'Taxe d’habitation sur les résidences secondaires'], ['CFE', 'Cotisation foncière des entreprises (si elle est perçue)']], anT = M.officiel && M.officiel.anTaux, p2 = v => String(v).replace('.', ',') + ' %';
      out.push(art(1, run('les taux ' + Np + ' sont fixés comme suit :')));
      out.push(tab([5238, 2200, 2200], ['Taxe', anT ? 'Rappel ' + anT : 'Rappel ' + N, 'Taux ' + Np], TX.map(([k, n]) => [n, f[k] ? p2(f[k][1]) : '[taux]', '[taux]'])));
      out.push(par(AC('Maintien ou évolution. En cas de variation différente d’une taxe à l’autre, respecter les règles de lien de l’article 1636 B sexies : en général, le foncier non bâti, les résidences secondaires et la CFE ne peuvent pas augmenter plus que le foncier bâti'), { jc: 'both' }));
      if (f.TFPB) out.push(par(AC('Repère : un point de foncier bâti rapportait environ ' + E(Math.round(f.TFPB[0])) + ' en ' + anT + ' (bases × 1 %). Refaire le calcul avec les bases notifiées'), { jc: 'both' }));
      out.push(art(2, run(T.executif + ' est chargé de transmettre cette décision aux services fiscaux, par l’intermédiaire de la préfecture.'))); out.push(signe());
    }
    // ---------- RG-95 : délibération, mouvements de crédits entre chapitres ----------
    exact = true; if (docs.includes('virements')) {
      const max = v => Math.floor(v * .075 / 100) * 100;
      out.push(delibEntete('Mouvements de crédits entre chapitres, budget ' + Np, saut())); if (incomplet) out.push(incomplet); out.push(P(T.Assemblee + ',', { ap: 60 })); out.push(visas(['L1612-28']));
      out.push(P('Considérant que l’assemblée peut, en votant le budget, déléguer à l’exécutif la possibilité de déplacer des crédits d’un chapitre à l’autre, dans une limite qu’elle fixe et qui ne peut dépasser 7,5 % des dépenses réelles de chaque section, dépenses de personnel exclues,', { jc: 'both', ap: 60 })); out.push(decide());
      out.push(art(1, run(T.executif + ' est autorisé, pour l’exercice ' + Np + ', à procéder à des mouvements de crédits de chapitre à chapitre dans la limite de ') + AC('7,5 % au plus') + run(' des dépenses réelles de chaque section, à l’exclusion des crédits de personnel.')));
      out.push(tab([4038, 2800, 2800], ['Section', 'Dépenses réelles ' + Np, 'Limite à 7,5 %'], [['Fonctionnement', E(D.tot.FD.es), E(max(D.tot.FD.es))], ['Investissement', E(D.tot.ID.es), E(max(D.tot.ID.es))]]));
      out.push(art(2, run(T.executif + ' informe l’assemblée de ces mouvements lors de sa plus proche séance.'))); out.push(signe());
    }
    // ---------- RG-93 : rapport au conseil, décision modificative ----------
    exact = false; if (docs.includes('rapdm')) {
      const BS = M.modif === 'bs', t = k => D.dm.filter(d => d.sec[0].toUpperCase() + d.sens === k).reduce((a, d) => a + d.montant, 0);
      out.push(entete((BS ? 'Le budget supplémentaire ' : 'La décision modificative n° ' + (M.numDM || '1') + ' du budget ') + N, 'Rapport au ' + T.assemblee + ', présenté par ' + T.executif, saut())); out.push(noteSynthese());
      out.push(H1('1. Pourquoi ajuster le budget')); out.push(par(AC('Une ou deux phrases : ce qui a changé depuis le vote du budget')));
      const dep = D.chap.filter(c => c.k === 'FD' || c.k === 'ID').filter(c => c.re > c.vo + 100); dep.slice(0, 6).forEach(c => out.push(puce(run('Le chapitre ' + c.chap + ' – ' + c.lib + ' est dépassé de ' + E(c.re - c.vo) + '.'))));
      out.push(H1('2. Ce qui est proposé'));
      if (D.dm.length) {
        out.push(tab([4238, 1700, 3700], ['Ligne', 'Montant', 'Motif'], D.dm.map(d => [LIB[d.sec[0].toUpperCase() + d.sens] + ' · ' + d.chap + ' – ' + d.lib, signeE(d.montant), d.note || '[à expliquer]'])));
        out.push(H1('3. L’équilibre')); out.push(tab([3638, 2000, 2000, 2000], ['Section', 'Dépenses', 'Recettes', 'Écart'], [['F', 'Fonctionnement'], ['I', 'Investissement']].map(([s, n]) => [n, signeE(t(s + 'D')), signeE(t(s + 'R')), signeE(t(s + 'R') - t(s + 'D'))])));
        if (['F', 'I'].some(s => t(s + 'R') !== t(s + 'D'))) out.push(par(AC('Une décision modificative se vote en équilibre, section par section : ajuster une recette, une autre dépense, ou le virement entre sections'), { jc: 'both' }));
      } else out.push(par(AC('Aucun ajustement saisi : compléter l’écran « Ajuster ' + N + ' »')));
      out.push(H1('Il est proposé au ' + T.assemblee)); out.push(puce(run(BS ? 'd’adopter le budget supplémentaire ' + N + '.' : 'd’adopter la décision modificative n° ' + (M.numDM || '1') + '.')));
    }
    // ---------- RG-129 : le cahier de relais ----------
    if (docs.includes('relais') && M.relais) {
      const R = M.relais, vide = s => /^\[/.test(s) ? AC(s.slice(1, -1)) : run(s);
      out.push(entete('Cahier de relais', 'Budget ' + N + ', fait le ' + R.le + '. À relire à chaque changement, au moins deux fois par an.', saut())); if (R.demo) out.push(P('Exemple inventé.', {}, { i: true }));
      out.push(H1('1. Où en est le budget')); if (R.titre) { out.push(P(R.titre, { ap: 60 }, { b: true, sz: 26 })); out.push(P(R.suite)); out.push(P('Chiffres au ' + R.arret + '.', {}, { i: true, color: '5F6783' })); } else out.push(P('Le budget ' + Np + ' est en préparation, d’après les comptes publiés.'));
      if (R.chap.length) out.push(tab([4838, 1600, 1600, 1600], ['Chapitre de fonctionnement', 'Voté', 'Utilisé', 'Reste'], R.chap.map(c => [c[0], E(c[1]), E(c[2]), E(c[3])]))); if (R.alertes.length) { out.push(H2('Ce qui demande attention')); R.alertes.forEach(a => out.push(puce(run(a)))); }
      if (R.notees) out.push(P(R.notees + ' dépense(s) notée(s) dans l’outil, à retrouver dans « Peut-on dépenser ? ».'));
      out.push(H1('2. Les prochaines dates')); R.dates.forEach(d => out.push(par(run(d[0] + ' : ', { b: true }) + run(d[1]), { puce: true, ap: 60 }))); out.push(par(AC('ajouter les conseils prévus, les échéances d’emprunt, les fins de contrat'), { puce: true, ap: 60 }));
      out.push(H1('3. L’argent sur le compte')); if (R.caisse) { out.push(P(R.caisse)); if (R.gros.length) R.gros.forEach(g => out.push(puce(run(g[0] + ' : ' + g[1] + ', ' + g[2])))); } else out.push(par(AC('solde du compte 515, et date. L’écran « Sur le compte » en fait une estimation sur douze mois')));
      out.push(H1('4. Qui appeler')); R.qui.forEach(([n, p, c]) => out.push(par(run(n + '. ', { b: true }) + run(p + ' : ') + vide(c), { ap: 80 })));
      out.push(H1('5. Ce qu’il faut savoir')); R.textes.forEach(([n, x]) => { out.push(H2(n)); const L = String(x || '').split(/\n+/).filter(Boolean); if (L.length) L.forEach(l => out.push(P(l, { ap: 60 }))); else out.push(par(vide('[à compléter]'))); });
      out.push(H1('6. Reprendre le travail dans l’outil')); out.push(puce(run('Le travail se trouve dans un classeur Excel fait avec le bouton « Enregistrer ».' + (R.fichier ? ' Le dernier date du ' + R.fichier + '.' : ''))));  out.push(puce(run('Dossier où il est rangé : ') + AC('chemin du dossier partagé'))); out.push(puce(run('Ouvrir l’outil, choisir « Reprendre un travail », puis ce classeur. Les saisies reviennent.')));
      out.push(P('Ce cahier contient des coordonnées. Il se garde dans un dossier réservé à l’équipe, sans mot de passe écrit dedans.', { av: 240 }, { i: true, color: '5F6783' }));
    }
    // ---------- délibération : décision modificative ----------
    exact = true; if (docs.includes('dm')) {
      // RG-35 : budget supplémentaire (reprise des résultats de l'exercice précédent, une fois par an) ou décision modificative numérotée ;
      // les deux sont votés par l'assemblée (L1612-26) et redonnent les annexes modifiées (L1612-35 III)
      const BS = M.modif === 'bs';
      out.push(delibEntete(BS ? 'Budget supplémentaire ' + N : 'Décision modificative n° ' + (M.numDM || '1') + ' – budget ' + N, saut()));
      out.push(P(T.Assemblee + ',', { ap: 60 }));
      out.push(visas(['L1612-26', 'L1612-35']));
      out.push(par(run('Vu le budget primitif ' + N + ' adopté le ') + AC('date') + run(','), { ap: 60 }));
      if (BS) out.push(par(run('Vu le compte financier unique ' + N1 + ' adopté le ') + AC('date') + run(' et la délibération d’affectation du résultat du ') + AC('date') + run(','), { ap: 60 }));
      out.push(P(BS ? 'Considérant la nécessité de reprendre les résultats de l’exercice ' + N1 + ' et d’ajuster les crédits ouverts au budget ' + N + ' pour les motifs indiqués ci-dessous,' : 'Considérant la nécessité d’ajuster les crédits ouverts au budget ' + N + ' pour les motifs indiqués ci-dessous,', { jc: 'both', ap: 60 }));
      out.push(P('Après en avoir délibéré,', { av: 120 }));
      out.push(P('DÉCIDE', { jc: 'center', av: 120, ap: 120 }, { b: true }));
      out.push(par(run('Article 1', { b: true }) + run(BS ? ' : le budget supplémentaire ' + N + ' est adopté. Il reprend les résultats de l’exercice ' + N1 + ' et modifie les crédits comme suit :' : ' : les crédits du budget ' + N + ' sont modifiés comme suit :'), { jc: 'both' }));
      if (BS) out.push(par(AC('Résultats repris : excédent ou déficit de fonctionnement reporté (002), solde d’exécution d’investissement reporté (001), restes à réaliser, affectation au compte 1068'), { jc: 'both' }));
      if (D.dm.length) {
        const rows = D.dm.map(d => [SEC[d.sec] + ' · ' + (d.sens === 'D' ? 'dépense' : 'recette') + ' · ' + d.chap + (d.compte ? ' / ' + d.compte : '') + ' – ' + d.lib + (d.note ? ' (' + d.note + ')' : ''), E(d.montant)]);
        out.push(tab([7638, 2000], ['Section, sens, chapitre / compte, objet', 'Montant'], rows));
        const solde = sec => D.dm.filter(d => d.sec === sec).reduce((a, d) => a + (d.sens === 'R' ? d.montant : -d.montant), 0);
        ['fonctionnement', 'investissement'].forEach(sec => { const s = solde(sec); if (D.dm.some(d => d.sec === sec)) out.push(par(run(SEC[sec] + ' : recettes moins dépenses modifiées = ' + E(s) + '. ') + (s ? AC('à équilibrer : ajouter les recettes, les dépenses imprévues ou le virement entre sections correspondants') : run('Section équilibrée.')), { ap: 60 })); });
      } else out.push(par(AC('tableau des crédits modifiés : saisissez les besoins dans l’onglet « Ajustements » de l’outil')));
      out.push(par(run('Article 2', { b: true }) + run(' : ' + T.executif + ' est chargé de l’exécution de la présente délibération.'), { jc: 'both', av: 120 }));
      out.push(signe());
    }
    // ---------- RG-67 : délibération autorisant l'investissement avant le vote du budget (L1612-1) ----------
    exact = true; if (docs.includes('quart') && M.quart) {
      const Q = M.quart;
      out.push(delibEntete('Autorisation d’engager, de liquider et de mandater des dépenses d’investissement avant le vote du budget ' + Np, saut()));
      out.push(P(T.Assemblee + ',', { ap: 60 }));
      out.push(visas(['L1612-1']));
      out.push(P('Considérant que le budget ' + Np + ' ne sera pas adopté avant le 1er janvier ' + Np + ',', { jc: 'both', ap: 60 }));
      out.push(P('Considérant que, jusqu’à l’adoption du budget ou jusqu’au 15 avril, l’exécutif peut, sur autorisation de l’assemblée délibérante, engager, liquider et mandater les dépenses d’investissement dans la limite du quart des crédits ouverts au budget de l’exercice précédent, non compris les crédits afférents au remboursement de la dette,', { jc: 'both', ap: 60 }));
      out.push(P('Après en avoir délibéré,', { av: 60, ap: 0 }));
      out.push(P('DÉCIDE', { jc: 'center', av: 60, ap: 80 }, { b: true }));
      out.push(par(run('Article 1', { b: true }) + run(' : ' + T.executif + ' est autorisé à engager, liquider et mandater des dépenses d’investissement avant l’adoption du budget ' + Np + ', dans la limite de ' + E(Q.total.quart) + ', selon le calcul suivant :'), { jc: 'both' }));
      out.push(tab([3638, 1500, 1500, 1500, 1500], ['Chapitre', 'Crédits ouverts ' + N, 'dont restes à réaliser ' + N1, 'Base', 'Quart'], Q.chapitres.map(c => [c.code + ' – ' + c.nom, E(c.vo), E(c.rar), E(c.base), E(c.quart)]), ['Total', E(Q.total.vo), E(Q.total.rar), E(Q.total.base), E(Q.total.quart)]));
      out.push(par(AC('Vérifier que les restes à réaliser repris de ' + N1 + ' et le remboursement de la dette sont bien exclus'), { jc: 'both', ap: 60 }));
      out.push(par(run('Article 2', { b: true }) + run(' : ces crédits sont affectés aux dépenses suivantes :'), { jc: 'both' }));
      out.push(tab([5638, 2000, 2000], ['Objet de la dépense', 'Chapitre / compte', 'Montant'], Q.chapitres.map(c => ['[à compléter]', c.code + ' / [compte]', '[montant]'])));
      out.push(par(AC('Le texte exige le montant ET l’affectation des crédits : compléter ce tableau, sans dépasser le quart de chaque chapitre'), { jc: 'both' }));
      out.push(par(run('Article 3', { b: true }) + run(' : ces crédits seront inscrits au budget ' + Np + ' lors de son adoption. ' + T.Executif + ' est chargé de l’exécution de la présente délibération.'), { jc: 'both' }));
      out.push(signe());
    }
    // ---------- RG-96 : approbation des comptes (compte financier unique), rapport et délibération ----------
    const execution = k => { const L = D.chap.filter(c => c.k === k && (c.vo || c.re)).sort((a, b) => b.vo - a.vo); return L.length ? tab([4438, 1800, 1800, 1600], [LIB[k], 'Voté ' + N, 'Réalisé ' + N, 'Taux'], L.map(c => [c.chap + ' – ' + c.lib, E(c.vo), E(c.re), part(c.re, c.vo)]), ['Total', E(D.tot[k].vo), E(D.tot[k].re), part(D.tot[k].re, D.tot[k].vo)]) : ''; };
    const provisoire = D.dateArrete && D.dateArrete.slice(5) !== '12-31' ? par(AC('Chiffres au ' + D.dateArrete.split('-').reverse().join('/') + ' : à refaire avec la situation définitive de ' + N), { jc: 'both' }) : '';
    const Rz = M.resultats || null, sg = v => v == null ? '[montant]' : E(v);
    const tabResultats = () => { const A = affecterResultat(Rz || {}); return tab([7038, 2600], ['Résultats ' + N + ' (budget principal)', 'Montant'], [['Résultat de fonctionnement de l’exercice', sg(Rz && Rz.resF)], ['Résultat de fonctionnement reporté de ' + N1, sg(Rz && Rz.repF)], ['Résultat de fonctionnement cumulé (A)', Rz ? E(A.cumul) : '[montant]'], ['Solde d’exécution d’investissement, reports compris (B)', sg(Rz && Rz.soldeI)], ['Restes à réaliser, dépenses', sg(Rz && Rz.rarD)], ['Restes à réaliser, recettes', sg(Rz && Rz.rarR)], ['Besoin de financement de l’investissement (C)', Rz ? E(A.besoin) : '[montant]']]); };
    exact = true; if (docs.includes('rapcfu')) {
      out.push(entete('Les comptes ' + N, 'Rapport au ' + T.assemblee + ' sur le compte financier unique', saut())); out.push(noteSynthese()); if (provisoire) out.push(provisoire);
      out.push(H1('1. L’essentiel')); out.push(puce(run('En fonctionnement, ' + E(D.tot.FD.re) + ' ont été dépensés sur ' + E(D.tot.FD.vo) + ' votés (' + part(D.tot.FD.re, D.tot.FD.vo) + '), et ' + E(D.tot.FR.re) + ' encaissés.')));
      out.push(puce(run(D.tot.FR.re >= D.tot.FD.re ? 'Les recettes réelles dépassent les dépenses réelles de ' : 'Les recettes réelles sont inférieures aux dépenses réelles de ') + run(E(Math.abs(D.tot.FR.re - D.tot.FD.re)), { b: true }) + run('.')));
      out.push(puce(run('En investissement, ' + E(D.tot.ID.re) + ' ont été payés sur ' + E(D.tot.ID.vo) + ' votés (' + part(D.tot.ID.re, D.tot.ID.vo) + ').')));
      out.push(H1('2. L’exécution par chapitre')); ['FD', 'FR', 'ID', 'IR'].forEach(k => { const t = execution(k); if (t) out.push(t); });
      out.push(P('Opérations réelles. Les totaux du compte financier unique comprennent aussi les opérations d’ordre.', { ap: 160 }, { i: true, sz: 18, color: '5F6783' }));
      out.push(H1('3. Les résultats')); out.push(tabResultats()); if (!Rz) out.push(par(AC('Reprendre les résultats du compte financier unique, établi avec le comptable public'), { jc: 'both' }));
      out.push(H1('Il est proposé au ' + T.assemblee)); out.push(puce(run('d’approuver le compte financier unique ' + N + ' ;'))); out.push(puce(run('d’affecter le résultat comme indiqué dans la délibération jointe.')));
    }
    exact = true; if (docs.includes('cfu')) {
      out.push(delibEntete('Compte financier unique ' + N, saut())); out.push(P(T.Assemblee + ',', { ap: 60 })); out.push(visas(['L1612-12', 'L2121-14'].concat(M.type === 'commune' ? [] : ['L5211-1'])));
      out.push(par(run('Vu le compte financier unique ' + N + ' présenté par ' + T.executif) + run(','), { ap: 60 }));
      out.push(par(run('Réuni sous la présidence de ') + AC('Prénom NOM, élu président de séance') + run(', ' + T.executif + ' s’étant retiré au moment du vote,'), { jc: 'both', ap: 60 })); out.push(decide());
      out.push(art(1, run('le compte financier unique ' + N + ' du budget principal est approuvé, avec les résultats suivants :'))); out.push(tabResultats()); if (!Rz) out.push(par(AC('Reprendre les montants du compte financier unique'))); if (provisoire) out.push(provisoire);
      out.push(art(2, run('la présente délibération est transmise au représentant de l’État et au comptable public.'))); out.push(signe('Le président de séance,'));
      out.push(par(AC('Vote au plus tard le 30 juin ' + Np + '. Le compte est approuvé si une majorité des voix ne s’est pas dégagée contre son adoption (art. L1612-12)'), { jc: 'both' }));
    }
    // ---------- RG-97 : affectation du résultat (L1612-32, R1612-52, R1612-53) ----------
    exact = true; if (docs.includes('affectation')) {
      const A = affecterResultat(Rz || {});
      out.push(delibEntete('Affectation du résultat ' + N, saut())); out.push(P(T.Assemblee + ',', { ap: 60 })); out.push(visas(['L1612-32', 'R1612-52', 'R1612-53']));
      out.push(par(run('Vu le compte financier unique ' + N + ' approuvé le ') + AC('date') + run(','), { ap: 60 })); out.push(P('Considérant les résultats suivants :', { ap: 60 })); out.push(tabResultats()); out.push(decide());
      if (Rz && A.cumul < 0) out.push(art(1, run('le déficit de fonctionnement de ' + E(-A.cumul) + ' est ajouté aux dépenses de fonctionnement du budget ' + Np + ' (002).')));
      else out.push(art(1, run('le résultat de fonctionnement cumulé de ' + (Rz ? E(A.cumul) : '') ) + (Rz ? '' : AC('montant A')) + run(' est affecté comme suit au budget ' + Np + ' :')) + tab([7038, 2600], ['Affectation', 'Montant'], [['En réserves (compte 1068), pour couvrir le besoin de financement', Rz ? E(A.r1068) : '[C, dans la limite de A]'], ['En excédent de fonctionnement reporté (002)', Rz ? E(A.r002) : '[A moins 1068]']]));
      out.push(art(2, run('le solde d’exécution d’investissement de ') + (Rz ? run(E(Rz.soldeI)) : AC('montant B')) + run(' est repris au budget ' + Np + ' (001).')));
      if (Rz && A.r002 > 0) out.push(par(AC('L’assemblée peut mettre en réserves plus que le minimum : le reste (' + E(A.r002) + ') est libre'), { jc: 'both' }));
      if (Rz && A.manque > 0) out.push(par(AC('Le résultat ne suffit pas à couvrir le besoin de financement : il manque ' + E(A.manque) + ', à trouver au budget ' + Np), { jc: 'both' }));
      out.push(art(3, run(T.executif + ' est chargé de l’exécution de la présente délibération, produite à l’appui de la décision budgétaire de reprise.'))); out.push(signe());
    }
    // ---------- RG-68 : état des restes à réaliser (R1612-52, R1612-64) ----------
    exact = true; if (docs.includes('rar') && M.rar) {
      const t = L => L.reduce((a, x) => a + x.montant, 0), lig = L => L.map(x => [x.chap + ' / ' + x.ac + ' – ' + x.nl, E(x.montant)]);
      out.push(entete('État des restes à réaliser ' + N, 'Section d’investissement, à la clôture de l’exercice (CGCT, art. R1612-52 et R1612-64)', saut()));
      out.push(par(run('Dépenses engagées avant le 31 décembre ' + N + ' et non mandatées, et recettes certaines n’ayant pas donné lieu à l’émission d’un titre.'), { jc: 'both' }));
      if (D.dateArrete && D.dateArrete.slice(5) !== '12-31') out.push(par(AC('Chiffres au ' + D.dateArrete.split('-').reverse().join('/') + ' : à refaire avec la situation au 31 décembre ' + N), { jc: 'both' }));
      out.push(H2('Dépenses')); out.push(M.rar.depenses.length ? tab([7638, 2000], ['Chapitre / compte, objet', 'Reste à réaliser'], lig(M.rar.depenses), ['Total', E(t(M.rar.depenses))]) : P('Néant.'));
      out.push(H2('Recettes')); out.push(M.rar.recettes.length ? tab([7638, 2000], ['Chapitre / compte, objet', 'Reste à réaliser'], lig(M.rar.recettes), ['Total', E(t(M.rar.recettes))]) : P('Néant.'));
      out.push(par(run('Solde (recettes moins dépenses) : ') + run(E(t(M.rar.recettes) - t(M.rar.depenses)), { b: true }) + run('.')));
      out.push(par(AC('Joindre les pièces : marchés, bons de commande, arrêtés ou conventions de subvention'), { jc: 'both' }));
      out.push(par(run('Arrêté le présent état à la somme de ' + E(t(M.rar.depenses)) + ' en dépenses et de ' + E(t(M.rar.recettes)) + ' en recettes.')));
      out.push(par(run('Fait à ') + AC('lieu') + run(', le ') + AC('date'), { av: 240 })); out.push(P(T.Executif + ',', { ind: 'w:left="5200"', ap: 0 })); out.push(par(M.signataire ? run(M.signataire, { b: true }) : AC('Prénom NOM'), { ind: 'w:left="5200"', av: 600 }));
    }
    out.push(P('Projet préparé avec l’outil Cycle budgétaire à partir des chiffres saisis : à relire, compléter (passages surlignés) et faire valider avant toute diffusion.', { av: 360, ap: 0 }, { i: true, sz: 16, color: '5F6783' }));
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    const sect = '<w:sectPr><w:footerReference w:type="default" r:id="rIdPied"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
    const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + out.join('') + sect + '</w:body></w:document>';
    const pied = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + NS + '><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="5F6783"/></w:rPr><w:t xml:space="preserve">' + x(nomColl) + ' · page </w:t></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>';
    const sty = (id, nom, rpr, ppr) => '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + nom + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/>' + ppr + '</w:pPr><w:rPr>' + rpr + '</w:rPr></w:style>';
    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      sty('Titre', 'Title', '<w:b/><w:sz w:val="34"/><w:color w:val="15192B"/>', '<w:spacing w:before="0" w:after="60"/><w:outlineLvl w:val="0"/>') +
      sty('Titre1', 'heading 1', '<w:b/><w:sz w:val="28"/><w:color w:val="0F4C5C"/>', '<w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="1"/>') +
      sty('Titre2', 'heading 2', '<w:b/><w:sz w:val="24"/><w:color w:val="0F4C5C"/>', '<w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="2"/>') + '</w:styles>';
    const numerotation = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>';
    const CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
    return zipStocke([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="' + CT + 'document.main+xml"/><Override PartName="/word/styles.xml" ContentType="' + CT + 'styles+xml"/><Override PartName="/word/numbering.xml" ContentType="' + CT + 'numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="' + CT + 'footer+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rIdPied" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>'],
      ['word/document.xml', doc], ['word/styles.xml', styles], ['word/numbering.xml', numerotation], ['word/footer1.xml', pied]
    ]);
  }


  /* ---------- RG-29 : questions sur les chiffres posées à l'assistant (calcul local, sur les lignes déjà chargées) ----------
     « combien pour le tourisme ? », « quelles lignes à surveiller en commission D ? », « plus grosses hausses en
     investissement », « reste disponible sur les collèges »… Renvoie null si la question ne porte pas sur les chiffres. */
  const sa = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const MOTS_OUTIL = new Set(('combien montant montants total totaux budget budgets chiffre chiffres somme evolution evolue hausse hausses baisse baisses augmente augmentent augmentation diminue diminuent diminution ' +
    'plus gros grosse grosses grands grandes principales principaux top premieres lignes ligne reste restant disponible disponibles consomme consommation consommes taux realise realisation engage engages ' +
    'depasse depassement depassements surveiller alerte alertes retard vote votes propose proposes retenu bp dm cfu depense depenses recette recettes fonctionnement investissement commission ' +
    'departement tout tous toutes quel quelle quels quelles est sont pour sur dans les des la le de du en au aux et a l d un une qui quoi y il on me nous vous mon ma mes notre nos cette ce cet ces ' +
    'donne donner moi montre montrer affiche afficher liste lister voir sait savoir peux peut fait faire avons avez ont ai annee euros euro million millions mille par entre ' +
    'plus moins tres fort forte forts fortes faible faibles importante importantes importants gros grandes niveau niveaux point etat situation actuel actuelle actuellement').split(' '));
  function interrogerChiffres(question, lignes, entries, o) {
    o = o || {};
    const q = sa(question).replace(/[’']/g, ' ');
    if (/\b(comment|pourquoi|a quoi|faut[- ]il|ou (je|se|sont|est|trouver|mettre)|qu est[- ]ce)\b/.test(q)) return null;   // question d'aide
    // un numéro de compte présent dans les lignes chargées (« 60612 », « compte 2313 ») suffit à poser une question chiffrée
    const nums = q.match(/\b\d{3,7}\b/g) || [];
    const comptes = nums.filter(n => lignes.some(l => String(l.ac || '').startsWith(n)));
    (q.match(/\bcomptes?\s+(\d{3,7})\b/g) || []).map(x => x.replace(/\D/g, '')).forEach(n => { if (lignes.length && !comptes.includes(n)) comptes.push(n); });   // « compte 2313 » absent du fichier : on le dit
    if (!o.force && !comptes.length && !/\b(combien|montants?|totale?s?|budgets?|chiffres?|sommes?|evolution|hausses?|baisses?|augment\w*|diminu\w*|plus (gros|grosse|grosses|grands?|grandes?)|principa\w*|top|reste|restant|disponibles?|consomm\w*|taux|realise|engage|depass\w*|surveiller|alertes?|retard)\b/.test(q)) return null;
    const N = o.N || 0, Np = N + 1;
    const mc = q.match(/\bcommission\s+([a-g])\b/);
    const toutBudget = /\b(tout|toute|tous|toutes|ensemble)\s+(le|la|les|du|de la)\s+(budgets?|collectivite|departement|cartes?)\b|\bdepartement\b/.test(q);
    const comExplicite = !!mc || toutBudget, com0 = mc ? mc[1].toUpperCase() : (toutBudget ? 'all' : (o.com || 'all'));
    const sec = /\binvestissement/.test(q) ? 'investissement' : (/\bfonctionnement/.test(q) ? 'fonctionnement' : 'all');
    const sens = /\brecettes?\b/.test(q) ? 'R' : 'D';
    const type = /\b(surveiller|alertes?|depass\w*|retard)\b/.test(q) ? 'alertes'
      : /\b(hausses?|augment\w*)\b/.test(q) ? 'hausses' : /\b(baisses?|diminu\w*)\b/.test(q) ? 'baisses'
      : /\b(plus (gros|grosse|grosses|grands?|grandes?)|principa\w*|top)\b/.test(q) ? 'top'
      : /\b(reste|restant|disponibles?)\b/.test(q) ? 'dispo' : /\b(consomm\w*|taux|realise|engage)\b/.test(q) ? 'conso'
      : /\bevolution\b/.test(q) ? 'evolution' : 'montant';
    const sujet = q.replace(/\bcommission\s+[a-g]\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ')
      .filter(m => m.length >= 3 && !MOTS_OUTIL.has(m) && m !== 'compte' && m !== 'comptes' && !comptes.includes(m) && !/^(19|20)\d\d$/.test(m) && !/^(collectivite|cartes?)$/.test(m));
    if (o.force && !sujet.length && !comptes.length) return null;
    const racineS = m => m.length > 4 ? m.replace(/(es|s|x)$/, '') : m;
    const texte = l => sa([l.nl, l.theme && l.theme.lab, l.acL, l.ac, l.pol, l.polL, l.dir, l.svc, (l.cles || []).join(' ')].concat((l.details || []).map(d => d.nl)).join(' '));
    const filtrer = c => {
      let X = lignes.filter(l => (c === 'all' || l.com === c) && (sec === 'all' || l.sec === sec));
      if (comptes.length) X = X.filter(l => comptes.some(n => String(l.ac || '').startsWith(n)));
      let ap = false;
      if (sujet.length) {
        const tous = X.filter(l => { const t = texte(l); return sujet.every(m => t.includes(racineS(m))); });
        if (tous.length) X = tous;
        else { X = X.filter(l => { const t = texte(l); return sujet.some(m => m.length >= 4 && t.includes(racineS(m))); }); ap = true; }
      }
      return { X, ap };
    };
    let com = com0, { X: L, ap: approche } = filtrer(com), elargi = false;
    // rien sur la carte affichée : on cherche dans tout le budget (si l'application le permet), et on le dit
    if (o.elargir && !comExplicite && com !== 'all' && (sujet.length || comptes.length) && (!L.length || approche)) {
      const r2 = filtrer('all');
      if (r2.X.length && (!r2.ap || !L.length)) { com = 'all'; L = r2.X; approche = r2.ap; elargi = true; }
    }
    if (o.force && (!L.length || approche)) return null;   // question sans mot chiffré : seulement si des lignes correspondent vraiment
    const res = { type, com, sec, sens, sujet, comptes, elargi, approche, N, Np, n: L.length, filtre: { q: sujet.concat(comptes).join(' '), com, sec, sens, vue: ['alertes', 'dispo', 'conso'].includes(type) ? 'suivi' : 'bp' } };
    if (!L.length) return Object.assign(res, { vide: true });
    const a = agreger(L, entries)[sens];
    res.total = { es: a.es, base: a.base, vo: a.vo, bp: a.bp, r1: a.r1, en: a.en, re: a.re, dispo: disponible(a), n: a.n };
    const val = l => { const m = l.m[sens], z = saisieLigne(l, entries), e = sens === 'D' ? z.ed : z.er;
      return { id: l.id, nl: l.nl, com: l.com, es: e, bp: m.bp, vo: m.vo, en: m.en, re: m.re, r1: m.r1, ev: e == null ? null : e - m.bp, dispo: disponible(m), al: alerteSuivi(m, o.av, o.seuil) }; };
    let V = L.map(val).filter(v => v.es || v.bp || v.vo || v.re || v.en || v.r1);
    if (type === 'alertes') { V = V.filter(v => v.al); res.nAlertes = V.length; V.sort((x, y) => (y.re - y.vo) - (x.re - x.vo)); }
    else if (type === 'hausses') V = V.filter(v => v.ev > 0).sort((x, y) => y.ev - x.ev);
    else if (type === 'baisses') V = V.filter(v => v.ev < 0).sort((x, y) => x.ev - y.ev);
    else if (type === 'dispo') V.sort((x, y) => y.dispo - x.dispo);
    else if (type === 'conso') V.sort((x, y) => y.re - x.re);
    else V.sort((x, y) => ((y.es || 0) - (x.es || 0)) || (y.vo - x.vo));   // sans projet du BP suivant : par voté
    res.lignes = V.slice(0, o.max || 6); res.nLignes = V.length;
    return res;
  }


  /* =====================================================================================================================
     RG-32 : IMPORT GÉNÉRIQUE (version « collectivité ») — commune, intercommunalité, syndicat, sans format imposé.
     Trois entrées : (1) un tableau Excel ou CSV quelconque, dont on repère l'en-tête et dont on propose la
     correspondance des colonnes (confirmée par la personne, puis gardée comme modèle) ; (2) la balance comptable
     publiée par la DGFiP (data.economie.gouv.fr), reconnue d'elle-même ; (3) le document budgétaire XML transmis à la
     préfecture (TotEM, balises LigneBudget). Le chapitre, la section et le sens se déduisent du compte M57 quand le
     fichier ne les donne pas ; les opérations d'ordre et les résultats reportés sont écartés, comme pour le Département.
     ===================================================================================================================== */
  const sansAcc = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
  // chapitres M57 (libellés de la nomenclature) ; « ordre » : jamais repris (virements et opérations d'ordre)
  const CHAPITRES_M57 = {
    '011': 'Charges à caractère général', '012': 'Charges de personnel et frais assimilés', '013': 'Atténuations de charges', '014': 'Atténuations de produits',
    '65': 'Autres charges de gestion courante', '6586': 'Frais de fonctionnement des groupes d’élus', '66': 'Charges financières', '67': 'Charges spécifiques', '68': 'Dotations aux provisions et dépréciations',
    '022': 'Dépenses imprévues de fonctionnement', '70': 'Produits des services, du domaine et ventes diverses', '73': 'Impôts et taxes', '731': 'Fiscalité locale',
    '74': 'Dotations et participations', '75': 'Autres produits de gestion courante', '76': 'Produits financiers', '77': 'Produits spécifiques', '78': 'Reprises sur provisions et dépréciations',
    '20': 'Immobilisations incorporelles', '204': 'Subventions d’équipement versées', '21': 'Immobilisations corporelles', '22': 'Immobilisations reçues en affectation',
    '23': 'Immobilisations en cours', '26': 'Participations et créances rattachées', '27': 'Autres immobilisations financières', '10': 'Dotations, fonds divers et réserves',
    '13': 'Subventions d’investissement', '16': 'Emprunts et dettes assimilées', '18': 'Compte de liaison', '020': 'Dépenses imprévues d’investissement', '024': 'Produits des cessions d’immobilisations',
    '45': 'Opérations pour compte de tiers'
  };
/* CHAPITRES_OFFICIELS_DEBUT — généré par outils/fabriquer_chapitres_m57.py, ne pas modifier à la main.
     Plans de comptes M57 TotEM (2027_M57_D, 2027_M57_P, 2027_M57_A, 2026_M57_D, 2026_M57_P, 2026_M57_A, 2025_M57_D, 2025_M57_P, 2025_M57_A, 2024_M57_D, 2024_M57_P, 2024_M57_A) : compte:chapitre réel en dépense:chapitre réel en recette. */
  const CHAP_OFFICIELS_TXT = '1021:10:10;10221::;10222:10:10;10223:10:10;10226:10:10;10227:10:10;10228:10:10;102292::;102296::;102297::;102298::;10251:10:10;10259::;1027::;1064::;1068:10:10;110::;119::;12::;1311:13:13;1312:13:13;1313:13:13;13141:13:13;13142:13:13;13146:13:13;13148:13:13;13151:13:13;13156:13:13;13158:13:13;1316:13:13;13162:13:13;13168:13:13;1317:13:13;13171:13:13;13172:13:13;13173:13:13;13178:13:13;1318:13:13;1321:13:13;1322:13:13;1323:13:13;13241:13:13;13242:13:13;13246:13:13;13248:13:13;13251:13:13;13256:13:13;13258:13:13;1326:13:13;13262:13:13;13268:13:13;1327:13:13;13271:13:13;13272:13:13;13273:13:13;13278:13:13;1328:13:13;13311:13:13;133121:13:13;133122:13:13;133123:13:13;13313:13:13;13314:13:13;13332:13:13;13333:13:13;13334:13:13;1334:13:13;1335:13:13;13361:13:13;13362:13:13;13363::;13364::;13365::;13366::;1337:13:13;1338:13:13;13411:13:13;13413:13:13;1344:13:13;1345:13:13;13461:13:13;13462:13:13;1347:13:13;1348:13:13;138:13:13;1381:13:13;1382:13:13;1383:13:13;1384:13:13;1385:13:13;1386:13:13;13871:13:13;13872:13:13;13873:13:13;13878:13:13;1388:13:13;13911::;13912::;13913::;139141::;139142::;139146::;139148::;139151::;139156::;139158::;13916::;139162::;139168::;13917::;139171::;139172::;139173::;139178::;13918::;139311::;1393121::;1393122::;1393123::;139313::;139314::;139332::;139333::;139334::;13934::;13935::;139361::;139362::;13937::;13938::;15111::;15112::;15151::;15152::;15171::;15172::;15181::;15182::;1521::;1522::;1541::;1542::;15721::;15722::;1581::;1582::;16311:16:16;16318:16:16;1632::;1641:16:16;1643:16:16;16441:16:16;16449:16:16;16451:16:16;16452:16:16;165:16:16;166:16:16;167:16:16;1671:16:16;1672:16:16;1675:16:16;1676:16:16;1678:16:16;1681:16:16;16811:16:16;16812:16:16;16813:16:16;16814:16:16;16818:16:16;1682:16:16;16871:16:16;16872:16:16;16873:16:16;168741:16:16;168742:16:16;168748:16:16;168751:16:16;168758:16:16;16876:16:16;168762:16:16;168768:16:16;168771:16:16;168772:16:16;168778:16:16;16878:16:16;16883::;16884::;16888::;169::;181:18:18;192::;193::;194::;197::;198::;202:20:20;203:20:20;2031:20:20;2032:20:20;2033:20:20;204111:204:204;204112:204:204;204113:204:204;204114:204:204;204115:204:204;204121:204:204;204122:204:204;204123:204:204;204131:204:204;204132:204:204;204133:204:204;2041411:204:204;2041412:204:204;2041413:204:204;2041481:204:204;2041482:204:204;2041483:204:204;2041511:204:204;2041512:204:204;2041513:204:204;20415311:204:204;20415312:204:204;20415313:204:204;20415321:204:204;20415322:204:204;20415323:204:204;20415331:204:204;20415332:204:204;20415333:204:204;20415341:204:204;20415342:204:204;20415343:204:204;2041581:204:204;2041582:204:204;2041583:204:204;2041711:204:204;2041712:204:204;2041713:204:204;2041721:204:204;2041722:204:204;2041723:204:204;2041781:204:204;2041782:204:204;2041783:204:204;204181:204:204;204182:204:204;204183:204:204;20421:204:204;20422:204:204;20423:204:204;20431:204:204;20432:204:204;20433:204:204;204411::;204412::;204413::;204421::;204422::;204423::;2045:204:204;2046:204:204;2051:20:20;2053:20:20;2087:20:20;2088:20:20;2111:21:21;2112:21:21;2113:21:21;2114:21:21;2115:21:21;2116:21:21;2117:21:21;2118:21:21;212:21:21;2121:21:21;2128:21:21;2131:21:21;21311:21:21;21312:21:21;21313:21:21;21314:21:21;21315:21:21;21316:21:21;21318:21:21;2132:21:21;21321:21:21;21328:21:21;2135:21:21;21351:21:21;21352:21:21;2138:21:21;2141:21:21;2142:21:21;2143:21:21;2145:21:21;2148:21:21;2151:21:21;2152:21:21;21531:21:21;21532:21:21;21533:21:21;21534:21:21;21535:21:21;21536:21:21;21538:21:21;2154:21:21;2156:21:21;21561:21:21;21568:21:21;2157:21:21;21571:21:21;21572:21:21;215731:21:21;215738:21:21;215741:21:21;215742:21:21;21578:21:21;2158:21:21;21611:21:21;21612:21:21;21621:21:21;21622:21:21;2171:21:21;21711:21:21;21712:21:21;21713:21:21;21714:21:21;21715:21:21;21717:21:21;21718:21:21;2172:21:21;21721:21:21;21728:21:21;2173:21:21;217311:21:21;217312:21:21;217313:21:21;217314:21:21;217315:21:21;217318:21:21;217321:21:21;217328:21:21;21735:21:21;21738:21:21;2174:21:21;21741:21:21;21742:21:21;21745:21:21;21748:21:21;21751:21:21;21752:21:21;21753:21:21;217531:21:21;217532:21:21;217533:21:21;217534:21:21;217535:21:21;217536:21:21;217538:21:21;21754:21:21;217561:21:21;217568:21:21;21757:21:21;217571:21:21;217572:21:21;2175731:21:21;2175738:21:21;217578:21:21;21758:21:21;217611:21:21;217612:21:21;217621:21:21;217622:21:21;2178:21:21;217821:21:21;217828:21:21;217831:21:21;217838:21:21;217841:21:21;217848:21:21;21785:21:21;21786:21:21;21788:21:21;2181:21:21;2182:21:21;21821:21:21;21828:21:21;2183:21:21;21831:21:21;21838:21:21;2184:21:21;21841:21:21;21848:21:21;2185:21:21;2186:21:21;2188:21:21;221:22:22;2211:22:22;2212:22:22;2213:22:22;2214:22:22;2215:22:22;2217:22:22;2218:22:22;222:22:22;2221:22:22;2228:22:22;223:22:22;22311:22:22;22312:22:22;22313:22:22;22314:22:22;22315:22:22;22318:22:22;22321:22:22;22328:22:22;2235:22:22;2238:22:22;224:22:22;2241:22:22;2242:22:22;2245:22:22;2248:22:22;2251:22:22;2252:22:22;2253:22:22;22531:22:22;22532:22:22;22533:22:22;22534:22:22;22535:22:22;22536:22:22;22538:22:22;2254:22:22;2256:22:22;2257:22:22;22571:22:22;22572:22:22;225731:22:22;225738:22:22;22578:22:22;2258:22:22;22611:22:22;22612:22:22;22621:22:22;22622:22:22;228:22:22;2281:22:22;22821:22:22;22828:22:22;22831:22:22;22838:22:22;22841:22:22;22848:22:22;2285:22:22;2286:22:22;2288:22:22;229::;2291::;2292::;2293::;2294::;2295::;2296::;2298::;231:23:23;2312:23:23;2313:23:23;2314:23:23;2315:23:23;2316:23:23;2317:23:23;2318:23:23;2324:204:204;2328:23:23;235:23:23;236:23:23;237:23:23;238:23:23;241::;2411::;2418::;242::;2421::;2423::;2424::;2428::;243::;244::;245::;246::;248::;2491::;2492::;2493::;2494::;2495::;2496::;2498::;261:26:26;266:26:26;269:26:26;271:27:27;272:27:27;2731:27:27;2732:27:27;274:27:27;2741:27:27;2743:27:27;2744:27:27;2745:27:27;2748:27:27;275:27:27;2761:27:27;2762:27:27;27631:27:27;27632:27:27;27633:27:27;276341:27:27;276342:27:27;276348:27:27;276351:27:27;276358:27:27;27636:27:27;276362:27:27;276366:27:27;276368:27:27;27638:27:27;2764:27:27;2766:27:27;27682::;27684::;27688::;279:27:27;2802::;2803::;28031::;28032::;28033::;2804111::;2804112::;2804113::;2804114::;2804115::;2804121::;2804122::;2804123::;2804131::;2804132::;2804133::;28041411::;28041412::;28041413::;28041481::;28041482::;28041483::;28041511::;28041512::;28041513::;280415311::;280415312::;280415313::;280415321::;280415322::;280415323::;280415331::;280415332::;280415333::;280415341::;280415342::;280415343::;28041581::;28041582::;28041583::;28041711::;28041712::;28041713::;28041721::;28041722::;28041723::;28041781::;28041782::;28041783::;2804181::;2804182::;2804183::;280421::;280422::;280423::;280431::;280432::;280433::;2804411::;2804412::;2804413::;2804421::;2804422::;2804423::;28045::;28046::;2805::;28087::;28088::;2811::;2812::;28121::;28128::;28131::;281311::;281312::;281313::;281314::;281315::;281316::;281318::;28132::;281321::;281328::;28135::;281351::;281352::;28138::;28141::;28142::;28143::;28145::;28148::;28151::;28152::;281531::;281532::;281533::;281534::;281535::;281536::;281538::;28154::;28156::;281561::;281568::;28157::;281571::;281572::;2815731::;2815738::;2815741::;2815742::;281578::;28158::;28161::;28162::;28171::;28172::;281721::;281728::;28173::;2817311::;2817312::;2817313::;2817314::;2817315::;2817318::;2817321::;2817328::;281735::;281738::;28174::;281741::;281742::;281745::;281748::;281751::;281752::;281753::;2817531::;2817532::;2817533::;2817534::;2817535::;2817536::;2817538::;281754::;2817561::;2817568::;281757::;2817571::;2817572::;28175731::;28175738::;2817578::;281758::;281761::;281762::;28178::;2817821::;2817828::;2817831::;2817838::;2817841::;2817848::;281785::;281786::;281788::;28181::;28182::;281821::;281828::;28183::;281831::;281838::;28184::;281841::;281848::;28185::;28186::;28188::;2821::;2822::;28221::;28228::;2823::;282311::;282312::;282313::;282314::;282315::;282318::;282321::;282328::;28235::;28238::;2824::;28241::;28242::;28245::;28248::;28251::;28252::;28253::;282531::;282532::;282533::;282534::;282535::;282536::;282538::;28254::;28256::;28257::;282571::;282572::;2825731::;2825738::;282578::;28258::;2826::;2828::;28281::;282821::;282828::;282831::;282838::;282841::;282848::;28285::;28286::;28288::;29041::;29042::;29051::;29052::;29081::;29082::;29111::;29112::;29121::;29122::;29131::;29132::;29141::;29142::;291511::;291512::;291521::;291522::;291531::;291532::;291541::;291542::;291561::;291562::;291571::;291572::;291581::;291582::;29161::;29162::;291711::;291712::;291721::;291722::;291731::;291732::;291741::;291742::;2917511::;2917512::;2917521::;2917522::;2917531::;2917532::;2917541::;2917542::;2917561::;2917562::;2917571::;2917572::;2917581::;2917582::;291761::;291762::;291781::;291782::;29181::;29182::;29211::;29212::;29221::;29222::;29231::;29232::;29241::;29242::;292511::;292512::;292521::;292522::;292531::;292532::;292541::;292542::;292561::;292562::;292571::;292572::;292581::;292582::;29261::;29262::;29281::;29282::;29311::;29312::;29321::;29322::;29611::;29612::;29661::;29662::;29711::;29712::;29721::;29722::;29731::;29732::;29741::;29742::;29751::;29752::;297611::;297612::;297621::;297622::;297631::;297632::;297641::;297642::;311::;315::;32::;321::;3221::;3222::;3223::;3224::;3225::;3226::;3227::;3228::;323::;324::;3261::;3262::;3268::;328::;331::;3351::;3354::;3355::;3358::;33581::;33586::;34::;351::;3551::;3555::;358::;37::;3911::;3912::;392::;3931::;3932::;3941::;3942::;3951::;3952::;397::;4011::;40171::;40172::;40173::;40174::;4021::;4027::;403::;4041::;40471::;40472::;40473::;40474::;405::;4071::;4074::;408::;4091::;4092::;4093::;40971::;40976::;4098::;411::;412::;4134::;4138::;414::;415::;4161::;4162::;417::;4181::;4182::;4193::;4198::;421::;425::;427::;4282::;4286::;4287::;429::;431::;437::;4382::;4386::;4387::;4411::;44121::;44122::;4416::;441911::;441912::;441918::;441921::;441922::;441928::;4421::;4428::;44311::;44312::;44316::;44321::;44322::;44326::;44331::;44332::;44336::;44341::;44342::;44346::;44351::;44352::;44356::;44361::;44362::;44366::;44371::;44372::;44376::;44381::;44382::;44386::;444::;4452::;4453::;44551::;44558::;44562::;44565::;44566::;44567::;44568::;44571::;44578::;44581::;44583::;44585::;445884::;445885::;445886::;445888::;446::;447::;4482::;4486::;4487::;449::;451::;452::;4532::;4533::;4534::;4535::;4536::;4538::;4541:4541:4541;45411:45411:45411;45412:45412:45412;4542:4542:4542;45421:45421:45421;45422:45422:45422;45431:45431:45431;45432:45432:45432;45441:45441:45441;45442:45442:45442;4551:4551:4551;4552:4552:4552;4561::;4567::;45681::;45682::;45691::;45692::;4581:4581:4581;4582:4582:4582;461::;4621::;4626::;4631::;4632::;4633::;4641::;4642::;4643::;4645::;4647::;4648::;465::;466::;46711::;46717::;46721::;46726::;467311::;467316::;467321::;467326::;467331::;467336::;467341::;467346::;467351::;467356::;467381::;467386::;46751::;467511::;467516::;46752::;467521::;467526::;46771::;46772::;4678::;4686::;4687::;4711::;4712::;47131::;47132::;47133::;47134::;47138::;471411::;471412::;47142::;47143::;4715::;4716::;47171::;47172::;47173::;47174::;4718::;47211::;47212::;47213::;47218::;4722::;4725::;4727::;4728::;4751::;4757::;4758::;4759::;47611::;47612::;47621::;47622::;4768::;47711::;47712::;47721::;47722::;4778::;4781::;4784::;4788::;4815::;4816::;4817::;4818::;486::;487::;4911::;4912::;4961::;4962::;506::;507::;508::;5113::;5115::;5116::;51172::;51175::;51176::;51178::;5118::;515::;5161::;5162::;517::;5186::;5187::;5191::;5192::;51931::;51932::;5194::;5198::;5411::;5412::;5414::;5421::;5428::;5511::;5512::;5518::;552::;553::;558::;580::;584::;586::;5871::;5872::;588::;5891::;5892::;5893::;5894::;59061::;59062::;59081::;59082::;5951::;5952::;6011:011:013;6015:011:013;602:011:;6021:011:;60221:011:;60222:011:;602231:011:;602238:011:;60224:011:;60225:011:;60226:011:;60227:011:;60228:011:;6023:011:;60261:011:;60262:011:;60268:011:;6027:011:;6028:011:;60311::;60315::;6032:011:013;6037:011:013;6041:011:;6042:011:;6045:011:;605:011:;60611:011:;60612:011:;60613:011:;60618:011:;60621:011:;60622:011:;60623:011:;60624:011:;60628:011:;60631:011:;60632:011:;60633:011:;60636:011:;6064:011:;6065:011:;60661:011:;60662:011:;60668:011:;6067:011:;6068:011:;6071:011:;6078:011:;608:011:;609::013;6091::013;6092::013;6094::013;6095::013;6096::013;6097::013;6098::013;611:011:;612:011:;61221:011:;61228:011:;6125:011:;613:011:;6132:011:;61351:011:;61358:011:;614:011:;61521:011:;615221:011:;615228:011:;615231:011:;615232:011:;61524:011:;61551:011:;61558:011:;6156:011:;6161:011:;6162:011:;6168:011:;617:011:;618:011:;6182:011:;6183:011:;6184:011:;6185:011:;6188:011:;619::013;6211:012:;62121:012:;62122:012:;6213:012:;6214:012:;6215:012:;6216:012:;6217:012:;6218:012:;622:011:;6225:011:;62261:011:;62262:011:;62263:011:;62268:011:;6227:011:;6228:011:;623:011:;6231:011:;6232:011:;6233:011:;6234:011:;6236:011:;6237:011:;6238:011:;624:011:;6241:011:;6245:011:;6247:011:;6248:011:;625:011:;6251:011:;6255:011:;626:011:;6261:011:;6262:011:;627:011:;6281:011:;6282:011:;6283:011:;6284:011:;62871:011:;628721:011:;628722:011:;62873:011:;62874:011:;62875:011:;62876:011:;62878:011:;6288:011:;629::013;631:012:;633:012:;6331:012:;6332:012:;6333:012:;6336:012:;6338:012:;635:011:;63512:011:;63513:011:;6353:011:;6354:011:;6355:011:;6358:011:;637:011:;63711:011:;63712:011:;63713:011:;63718:011:;6378:011:;6411:012:;64111:012:;64112:012:;64113:012:;64116:012:;64118:012:;6412:012:;64121:012:;64123:012:;64126:012:;64128:012:;6413:012:;64131:012:;64132:012:;64136:012:;64138:012:;6414:012:;6415:012:;64161:012:;64162:012:;64168:012:;6417:012:;6419::013;642:012:;6431:012:;6439::013;6441:012:;6442:012:;6449::013;6450:012:;6451:012:;6453:012:;6454:012:;6455:012:;6456:012:;6457:012:;6458:012:;6459::013;646:012:;6470:012:;6471:012:;6472:012:;64731:012:;64732:012:;6474:012:;6475:012:;6478:012:;6479::013;648:012:;6484:012:;6488:012:;65111:65:;6511211:65:;6511212:65:;6511213:65:;6511214:65:;651122:65:;651123:65:;651128:65:;65113:65:;6511411:016:;6511412:016:;6511413:016:;651142:016:;651143:016:;651144:016:;651148:016:;65121:65:;65122:65:;65123:65:;65124:65:;65131:65:;65132:65:;65133:65:;65134:65:;65138:65:;6514:65:;6515:017:;6516::;65171:017:;65172:017:;65173:017:;65181:65:;65182:65:;65188:65:;65211:65:;65212:65:;6522:65:;6523:65:;652411:65:;652412:65:;652413:65:;652414:65:;652415:65:;652416:65:;652418:65:;65242:65:;65243:65:;6525:65:;6526:65:;65311:65:;65312:65:;65313:65:;65314:65:;65315:65:;65316:65:;653171:65:;653172:65:;653181:65:;653188:65:;65321:65:;65322:65:;65325:65:;65326:65:;65328:65:;65331:65:;65332:65:;65335:65:;65338:65:;6538:65:;6541:65:;6542:65:;655111:65:;655112:65:;655121:65:;655122:65:;65521:65:;65522:65:;655231:65:;655238:65:;6553:65:;65541:65:;65542:65:;6555:65:;65561:65:;65568:65:;65571:65:;65572:65:;65573:65:;65574:65:;6558:65:;6561:65:;6562:65:;65641:65:;65642:65:;65648:65:;6565:65:;6566:65:;65671:65:;65672:65:;6568:65:;65731:65:;65732:65:;65733:65:;657341:65:;657348:65:;657351:65:;657358:65:;657361:65:;65736211:65:;65736212:65:;65736221:65:;65736222:65:;657363:65:;657364:65:;6573641:65:;6573642:65:;6573643:65:;6573644:65:;657365:65:;65737:65:;65738:65:;657381:65:;657382:65:;65741:65:;65742:65:;65743:65:;65744:65:;65748:65:;6575:65:;6577:65:;65811:65:;65818:65:;65821:65:;65822:65:;65823:65:;65824:65:;65825:65:;6583:65:;6584:65:;6585:65:;65861:6586:;65862:6586:;65869::013;65881:65:;65882:65:;65883:65:;65886:65:;65888:65:;66111:66:;66112:66:;661131:66:;661132:66:;661133:66:;661138:66:;6615:66:;6616:66:;6618:66:;665:66:;666:66:;667:66:;6681:66:;6682:66:;6688:66:;673:67:;675::;6751::;6752::;6761::;6768:67:;681:68:;6811::;68126::;68128::;6815:68:;6816:68:;6817:68:;686:68:;6861::;6862::;6865:68:;6866:68:;7011::70;701241::70;701249:014:;701261::70;701269:014:;70128::70;7013::70;7015::70;7018::70;7021::70;7022::70;7023::70;7024::70;7025::70;7028::70;70311::70;70312::70;7032::70;70321::70;70322::70;70323::70;70328::70;7033::70;7034::70;7035::70;7036::70;7037::70;70382::70;70383::70;70384::70;70388::70;703892:014:;703894:014:;704::70;705::70;70610::70;70611::70;70612::70;70613::70;70619:014:;7062::70;7063::70;70631::70;70632::70;7064::70;70641::70;70642::70;7065::70;7066::70;7067::70;706811::70;7068121::70;7068129:014:;706813::70;706814::70;70682::70;70683::70;70684::70;70685::70;70686::70;70688::70;706881::70;706882::70;706883::70;706884::70;706888::70;7071::70;7078::70;7081::70;7082::70;7083::70;70841::70;708421::70;708422::70;70843::70;70844::70;70845::70;70846::70;70848::70;7085::70;70871::70;708721::70;708722::70;70873::70;70874::70;70875::70;70876::70;708771::70;708773::70;708774::70;708778::70;70878::70;7088::70;709:014:;7133::;7134::;71351::;71355::;72::;721::;722::;73111::731;73112::731;73113::731;73114::731;73118::731;73121::731;73122::731;73123::731;73128::731;73131::731;73132::731;73133::731;73134::731;73135::731;73136::731;73137::731;73138::731;73141::731;731421::731;731422::731;731423::731;731424::731;731425::731;731426::731;731428::731;73143::731;73144::731;73148::731;73151::731;73152::731;73153::731;73154::731;73155::;73156::731;73158::731;73171::731;73172::731;731721::731;731722::731;731731::731;731732::731;73174::731;73175::731;73176::731;731771::731;731772::;731773::731;731774::731;731775::731;73178::731;7318::731;73211::73;73212::73;73213::73;73214::73;73215::73;73218::73;732181::73;732188::73;73221::73;732221::73;732222::73;73223::73;73224::73;732251::73;732258::73;73228::73;7323::73;7324::73;7328::73;7331::73;7332::73;73331::73;73332::73;7334::73;7338::73;73411::73;73412::73;73413::73;7342::73;73431::73;73432::73;73433::73;73434::73;7345::73;73471::73;73472::73;734731::73;734732::73;734733::73;734734::73;734735::73;734736::73;734737::73;73474::73;73475::73;7348::73;735::73;7351::73;7352::73;7353::73;7358::73;738::73;7391111:014:;7391112:014:;7391113:014:;7391118:014:;739112::;739115:014:;739116:014:;739118:014:;73912:014:;73913:014:;73914:014:;739156:014:;739158:014:;7391731:014:;739178:014:;73918:014:;739211:014:;739212:014:;739213:014:;739214:014:;739215:014:;739218:014:;739221:014:;7392221:014:;7392222:014:;739224:014:;7392251:014:;7392258:014:;73928:014:;739331:014:;739332:014:;73934:014:;73942:014:;739421:014:;739422:014:;739423:014:;7395:014:;73951:014:;73952:014:;73953:014:;73958:014:;7398:014:;74111::74;741121::74;741123::74;741124::74;741125::74;741126::74;741127::74;741128::74;74114::74;74119:014:;74121::74;741221::74;741222::74;741223::74;74124::74;74131::74;74132::74;7414::74;742::74;743::74;744::74;7451::74;7452::74;7453::74;7454::74;7458::74;74611::74;74612::74;74621::74;74622::74;74631::74;74632::74;74641::74;74642::74;74681::74;74682::74;74711::74;74712::74;74713::74;74718::74;7472::74;7473::74;74741::74;74742::74;74748::74;74751::74;74752::74;74758::74;7476::74;74771::74;74772::74;74773::74;74778::74;7478::74;747811::016;747812::74;747813::74;7478141::74;7478142::74;747818::74;7478211::74;7478212::74;7478213::74;7478214::74;7478218::74;7478221::74;7478222::74;7478223::74;7478224::74;7478228::74;74783::74;74784::74;747882::74;747888::74;7481::74;7482::74;748311::74;748312::74;748313::74;748314::74;748315::74;74832::74;74833::74;74834::74;74835::74;74836::74;748371::74;748372::74;748373::74;748374::74;748381::74;748382::74;748383::74;748384::74;748388::74;7484::74;7485::74;74861::74;74869:014:;748711::74;748719:014:;748721::74;748729:014:;7488::74;74881::74;74882::74;74888::74;7491:014:;7492:014:;7498:014:;7511::75;7512::75;7513::75;7518::75;752::75;7531::017;7532::017;7533::016;75342::017;75343::017;75344::017;7535::75;7538::75;754::;755::75;756::75;757311::75;757318::75;75732::75;75733::75;757341::75;757348::75;757351::75;757358::75;757361::75;7573621::75;7573622::75;757363::75;757364::75;757368::75;75738::75;7574::75;75811::75;75812::75;75813::75;75814::75;75821::75;75822::75;75824::75;75825::75;7583::75;7584::75;7585::75;75861::75;75862::75;75882::75;75883::75;75886::75;75888::75;761::76;7621::76;7622::76;76231::76;76232::76;76233::76;762331::76;762332::76;76236::76;76237::76;76238::76;764::76;765::76;766::76;767::76;76811::76;76812::76;7688::76;7711::;7713::;7714::;7718::;773::77;7746::;7748::;775::77;7751::77;7752::77;7761::;77681::;77682::77;777::;781::78;7811::;7815::78;7816::78;7817::78;786::78;7865::78;7866::78;7875::;7876::;791::;796::;797::;8015::;80161::;80165::;8017::;8018::;80265::;8027::;8028::;861::;862::;863::';
  const CHAP_SECTION_INV = new Set(["10", "13", "16", "18", "20", "204", "21", "22", "23", "26", "27", "4541", "45411", "45412", "4542", "45421", "45422", "45431", "45432", "45441", "45442", "4551", "4552", "4581", "4582"]);
  const CHAP_LIBELLES_OFFICIELS = {"011": "Charges à caractère général", "012": "Charges de personnel et frais assimilés", "013": "Atténuations de charges", "014": "Atténuations de produits", "016": "APA", "017": "RSA / Régularisations de RMI", "10": "Dotations, fonds divers et réserves", "13": "Subventions d'investissement", "16": "Emprunts et dettes assimilées", "18": "Compte de liaison : affectation (budgets annexes - régies non personnalisées)", "20": "Immobilisations incorporelles", "204": "Subventions d'équipement versées", "21": "Immobilisations corporelles", "22": "Immobilisations reçues en affectation", "23": "Immobilisations en cours", "26": "Participations et créances rattachées à des participations", "27": "Autres immobilisations financières", "4541": "Travaux effectués d'office", "45411": "Travaux effectués d'office", "45412": "Travaux effectués d'office", "4542": "Travaux effectués d'office", "45421": "Opérations de remembrement", "45422": "Opérations de remembrement", "45431": "Opérations de défense contre la mer", "45432": "Opérations de défense contre la mer", "45441": "Opérations d'aménagement foncier", "45442": "Opérations d'aménagement foncier", "4551": "Opérations d'investissement sur EPLE", "4552": "Opérations d'investissement sur EPLE", "4581": "Opérations sous mandat", "4582": "Opérations sous mandat", "65": "Autres charges de gestion courante", "6586": "Frais de fonctionnement des groupes d'élus", "66": "Charges financières", "67": "Charges spécifiques", "68": "Dotations aux provisions et dépréciations", "70": "Produits des services, du domaine et ventes diverses", "73": "Impôts et taxes", "731": "Fiscalité locale", "74": "Dotations et participations", "75": "Autres produits de gestion courante", "76": "Produits financiers", "77": "Produits spécifiques", "78": "Reprises sur amortissements, dépréciations et provisions"};
  /* CHAPITRES_OFFICIELS_FIN */
  Object.keys(CHAP_LIBELLES_OFFICIELS).forEach(k => { if (!CHAPITRES_M57[k]) CHAPITRES_M57[k] = CHAP_LIBELLES_OFFICIELS[k].replace(/'/g, '’'); });
  const CHAP_ORDRE = new Set(['001', '002', '021', '023', '040', '041', '042', '043']);
  /* RG-42 : exercice du plan de comptes embarqué (src/reglages/plan-m57.json). À changer en même temps que le plan.
     Un plan de comptes vaut pour un exercice : au-delà, l'outil le dit au lieu de rester muet. */
  const PLAN_M57_EXERCICE = 2027;
  function avisPlan(exercice) {
    return exercice > PLAN_M57_EXERCICE ? 'Le plan de comptes M57 de l’outil est celui de ' + PLAN_M57_EXERCICE + '. Des comptes ont pu être créés ou supprimés depuis : vérifiez les articles concernés, et regardez s’il existe une version plus récente de l’outil.' : '';
  }
  const FONCTIONS_M57 = { '0': 'Services généraux', '1': 'Sécurité', '2': 'Enseignement, formation', '3': 'Culture, vie sociale, jeunesse, sports et loisirs',
    '4': 'Santé et action sociale', '5': 'Aménagement des territoires et habitat', '6': 'Action économique', '7': 'Environnement', '8': 'Transports', '9': 'Non ventilé' };
  // table officielle : compte → [chapitre réel en dépense, chapitre réel en recette] (vides : pas d'exécution réelle)
  const CHAP_OFFICIELS = new Map(CHAP_OFFICIELS_TXT.split(';').map(e => { const [c, d, r] = e.split(':'); return [c, [d, r]]; }));
  const chapOfficiel = c => CHAP_OFFICIELS.get(String(c || '').trim());
  // compte sans chapitre réel dans la nomenclature (amortissements, cessions, virements…) ; repli sur la règle d'avant pour un compte inconnu
  const estOrdreCompte = c => { const o = chapOfficiel(c); if (o) return !o[0] && !o[1];
    return /^(28|29|3\d|48|49|59|139|192|675|676|6811|6812|6815|6816|6817|6871|6872|6875|6876|7761|7768|7811|7815|7816|7817|7871|7872|7875|7876|777|021|023|040|041|042)/.test(c); };
  function sectionDuCompte(c) { const o = chapOfficiel(c); if (o && (o[0] || o[1])) return CHAP_SECTION_INV.has(o[0] || o[1]) ? 'investissement' : 'fonctionnement';
    return /^[123]/.test(c) || /^4[58]/.test(c) || /^(020|024|040|041|001|021)$/.test(c) ? 'investissement' : 'fonctionnement'; }
  /* la section d'un chapitre, y compris les chapitres par fonction des départements et des régions (900 à 954) */
  const sectionDuChapitre = c => { c = String(c || ''); return !c ? '' : /^(?:002|01[1-4]|02[23]|04[23]|[67]\d*|9[34]\d|95[23])$/.test(c) ? 'fonctionnement' : 'investissement'; };
  const PREFIXES = new Set([...CHAP_OFFICIELS.keys()].map(c => c.slice(0, 3))), compteConnu = c => PREFIXES.has(String(c).slice(0, 3));
  function sensDuCompte(c, ctx) {
    if (ctx === 'D' || ctx === 'R') return ctx;
    const o = chapOfficiel(c); if (o && !!o[0] !== !!o[1]) return o[0] ? 'D' : 'R';   // un seul sens possible dans la nomenclature
    if (/^739/.test(c)) return 'D';
    if (/^(6419|6459|6479|6619)/.test(c)) return 'R';
    if (/^[7]/.test(c)) return 'R';
    if (/^(10|13|024)/.test(c)) return 'R';
    if (/^16/.test(c)) return 'D';                                       // remboursement d'emprunt par défaut (à vérifier)
    return 'D';
  }
  function chapitreDuCompte(c, sens) {
    c = String(c || '');
    const o = chapOfficiel(c);
    if (o && (o[0] || o[1])) return (sens === 'R' ? o[1] : sens === 'D' ? o[0] : '') || o[0] || o[1];   // chapitre de la nomenclature officielle
    if (/^(6419|6459|6479|6619)/.test(c) && sens === 'R') return '013';
    if (/^739/.test(c)) return '014';
    if (/^(60|61|62|635|637)/.test(c) && !/^621/.test(c)) return '011';
    if (/^(621|631|633|64)/.test(c)) return '012';
    if (/^6586/.test(c)) return '6586';
    if (/^731/.test(c)) return '731';
    if (/^204/.test(c)) return '204';
    if (/^45/.test(c)) return '45';
    const d2 = c.slice(0, 2);
    if (['65', '66', '67', '68', '70', '73', '74', '75', '76', '77', '78', '20', '21', '22', '23', '26', '27', '10', '13', '16', '18'].includes(d2)) return d2;
    if (/^024/.test(c)) return '024';
    return d2;
  }
  /* champs reconnus et façons de les nommer (comparées sans accents ni majuscules) */
  const CHAMPS_IMPORT = [
    { id: 'compte', lab: 'Compte (article, nature)', mots: ['compte', 'article', 'nature', 'imputation', 'cpte', 'code nature', 'article budgetaire', 'n compte', 'no compte'] },
    { id: 'chapitre', lab: 'Chapitre', mots: ['chapitre', 'chap', 'chapitre budgetaire', 'code chapitre'] },
    { id: 'libelle', lab: 'Libellé', mots: ['libelle', 'intitule', 'designation', 'libelle compte', 'libelle article', 'objet', 'libelle de la ligne'] },
    { id: 'fonction', lab: 'Fonction', mots: ['fonction', 'fonc', 'code fonction', 'sous fonction', 'rubrique', 'sous rubrique'] },
    { id: 'section', lab: 'Section (fonctionnement / investissement)', mots: ['section', 'f i', 'fonct invest', 'section budgetaire'] },
    { id: 'sens', lab: 'Sens (dépense / recette)', mots: ['sens', 'd r', 'depense recette', 'dep rec', 'type de mouvement', 'mouvement'] },
    { id: 'service', lab: 'Service, opération ou programme', mots: ['service', 'gestionnaire', 'service gestionnaire', 'operation', 'programme', 'pole', 'antenne', 'centre de cout', 'code service', 'direction'] },
    { id: 'bp', lab: 'Budget primitif (BP)', mots: ['bp', 'budget primitif', 'prevu', 'prevision', 'previsions', 'montant prevu', 'bp n', 'primitif'] },
    { id: 'dm', lab: 'Décisions modificatives (DM, BS)', mots: ['dm', 'decision modificative', 'decisions modificatives', 'bs', 'budget supplementaire', 'virements', 'modifications'] },
    { id: 'vo', lab: 'Total voté (crédits ouverts)', mots: ['credits ouverts', 'total vote', 'vote', 'total budget', 'budget total', 'total credits', 'credits votes', 'montant vote', 'total prevu', 'bp dm', 'bp bs dm', 'budget', 'credits'] },
    { id: 'en', lab: 'Engagé', mots: ['engage', 'engagements', 'montant engage', 'engagement', 'reserve'] },
    { id: 're', lab: 'Réalisé (mandaté ou titré)', mots: ['realise', 'mandate', 'mandats', 'titre', 'titres', 'mandate titre', 'emis', 'consomme', 'execute', 'realisation', 'realisations', 'paye', 'liquide'] },
    { id: 'pr', lab: 'Proposition pour l’année suivante', mots: ['propose', 'proposition', 'propositions', 'propositions nouvelles', 'bp n 1', 'projet', 'demande', 'demandes', 'prevision n 1', 'souhaite'] },
    { id: 'r1', lab: 'Réalisé de l’année précédente (CA)', mots: ['ca', 'ca n 1', 'realise n 1', 'compte administratif', 'compte financier', 'cfu', 'realise annee precedente'] }
  ];
  const ANNEE_RE = /\b(20\d\d)\b/;
  /* ligne d'en-tête : celle des 40 premières qui reconnaît le plus de champs (au moins un compte et un montant) */
  function detecterEntete(rows) {
    let best = -1, sc = 0;
    rows.slice(0, 40).forEach((r, i) => {
      const m = proposerCorrespondance(r || []), n = Object.keys(m).length;
      if ((m.compte != null || m.libelle != null) && ['bp', 'vo', 're', 'pr', 'en', 'dm', 'r1'].some(k => m[k] != null) && n > sc) { sc = n; best = i; }
    });
    return best;
  }
  /* correspondance proposée : champ → numéro de colonne ; chaque colonne au plus une fois ; les années des titres
     (« BP 2026 », « Réalisé 2025 ») départagent : l'année la plus citée est l'exercice, l'année suivante la proposition,
     la précédente le réalisé N−1 */
  function proposerCorrespondance(entete) {
    const H = (entete || []).map(h => sansAcc(h).replace(/[^a-z0-9]+/g, ' ').trim());
    const ans = H.map(h => { const m = ANNEE_RE.exec(h); return m ? +m[1] : null; });
    const freq = {}; ans.forEach(a => { if (a) freq[a] = (freq[a] || 0) + 1; });
    const N = +Object.keys(freq).sort((a, b) => freq[b] - freq[a] || b - a)[0] || null;
    const cand = [];
    H.forEach((h, j) => {
      if (!h) return;
      const hs = h.replace(ANNEE_RE, '').replace(/\s+/g, ' ').trim();
      for (const ch of CHAMPS_IMPORT) {
        let s = 0;
        for (const w of ch.mots) {
          if (hs === w) s = Math.max(s, 3 + w.length / 100);
          else if ((' ' + hs + ' ').includes(' ' + w + ' ')) s = Math.max(s, 2 + w.length / 100);
        }
        if (!s) continue;
        const a = ans[j];
        if (a && N) {                                                    // l'année corrige le champ
          if (a === N + 1 && ['bp', 'vo', 'pr'].includes(ch.id)) { if (ch.id !== 'pr') continue; s += 1; }
          if (a === N - 1 && ['re', 'r1'].includes(ch.id)) { if (ch.id !== 'r1') continue; s += 1; }
          if (a === N - 1 && ch.id !== 'r1') continue;
        }
        cand.push({ ch: ch.id, j, s });
      }
      if (ans[j] && N && ans[j] === N + 1 && !cand.some(c => c.j === j)) cand.push({ ch: 'pr', j, s: 1.5 });
      if (ans[j] && N && ans[j] === N - 1 && !cand.some(c => c.j === j)) cand.push({ ch: 'r1', j, s: 1.5 });
    });
    cand.sort((a, b) => b.s - a.s);
    const m = {}, prises = new Set();
    for (const c of cand) if (m[c.ch] == null && !prises.has(c.j)) { m[c.ch] = c.j; prises.add(c.j); }
    if (N) m.$annee = N;
    return m;
  }
  /* contexte lu dans une ligne de titre (« DÉPENSES DE FONCTIONNEMENT ») ou un nom de feuille */
  function contexteDe(texte) {
    const t = sansAcc(texte), c = {};
    if (/\bdepenses?\b/.test(t)) c.sens = 'D'; else if (/\brecettes?\b/.test(t)) c.sens = 'R';
    if (/\bfonctionnement\b|\bexploitation\b/.test(t)) c.sec = 'fonctionnement'; else if (/\binvestissement\b/.test(t)) c.sec = 'investissement';
    return c;
  }
  /* « D-011-60611-020 », « 011 / 60611 / 020 », « 60611 - Eau et assainissement » : compte, chapitre, fonction, libellé */
  function decouperImputation(v) {
    const t = String(v || '').trim(), r = {};
    const lib = /^\s*[\dA-Za-z./\- ]*?\d{3,7}\s*[-–:]\s*(\D.*)$/.exec(t); if (lib) r.libelle = lib[1].trim();
    const head = lib ? t.slice(0, t.length - lib[1].length) : t;
    if (/(^|[^A-Za-z])R([^A-Za-z]|$)/.test(head.replace(/\d/g, ' ')) && /^\s*R\b/i.test(head)) r.sens = 'R';
    else if (/^\s*D\b/i.test(head)) r.sens = 'D';
    const nums = (head.match(/\d+/g) || []);
    const compte = nums.filter(n => n.length >= 4 && /^[1267]/.test(n)).sort((a, b) => b.length - a.length)[0] || nums.find(n => n.length === 3 && /^[1267]/.test(n) && !CHAPITRES_M57[n]);
    if (compte) r.compte = compte;
    else { const m = /^\s*([345]\d{2,7})(?:\s*[-–:]\s*\D.*|\s+[^\d\s].*)?\s*$/.exec(t); if (m && !CHAPITRES_M57[m[1]]) { r.compte = m[1]; return r; } }   // stocks, opérations pour le compte de tiers, charges à étaler
    const chap = nums.find(n => n !== compte && CHAPITRES_M57[n]) || (nums.length === 1 && CHAP_ORDRE.has(nums[0]) ? nums[0] : null); if (chap) r.chapitre = chap;
    const fct = nums.find(n => n !== compte && n !== chap && n.length <= 3 && n.length >= 1 && /^\d/.test(n)); if (fct && compte) r.fonction = fct;
    return r;
  }
  const montant = v => { if (v == null || v === '') return null; if (typeof v === 'number') return v; const n = nombre(String(v)); return isNaN(n) ? null : n; };
  /* lignes de l'outil à partir d'un tableau et de sa correspondance ; feuilles : [{ nom, lignes }] ; o.annee, o.regroupement
     ('fonction' | 'service' | 'aucun'), o.plan (libellés des comptes M57), o.nom (collectivité) */
  function importerTableau(feuilles, map, o) {
    o = o || {};
    const plan = o.plan || {}, N = +(o.annee || map.$annee) || new Date().getFullYear();
    const lignes = [], ecartees = [], vus = new Map(), reports = {};
    for (const F of feuilles) {
      const ctxF = contexteDe(F.nom || ''), rows = F.lignes || [];
      const h0 = F.entete != null ? F.entete : detecterEntete(rows);
      const ctx = Object.assign({}, ctxF);
      for (let i = h0 + 1; i < rows.length; i++) {
        const r = rows[i] || [], g = k => (map[k] == null ? '' : (r[map[k]] == null ? '' : r[map[k]]));
        const nonVides = r.filter(x => x !== '' && x != null);
        if (!nonVides.length) continue;
        const nums = ['bp', 'dm', 'vo', 'en', 're', 'pr', 'r1'].map(k => montant(g(k)));
        // ligne de titre (« SECTION DE FONCTIONNEMENT — DÉPENSES ») : elle fixe le contexte des lignes suivantes
        if (nums.every(x => x == null) && nonVides.length <= 3) { Object.assign(ctx, ctxF, contexteDe(nonVides.join(' '))); continue; }
        const lib0 = String(g('libelle') || '');
        if (!o.decoupe) if (/^\s*(sous[- ]?)?total|^\s*total|^\s*report|^\s*solde/i.test(lib0) || /^\s*(sous[- ]?)?total/i.test(String(g('compte')))) { ecartees.push({ motif: 'total', rang: i + 1 }); continue; }
        const imp = decouperImputation(g('compte'));
        let compte = imp.compte || '', chapitre = String(g('chapitre') || imp.chapitre || '').replace(/\D/g, '');
        let libelle = lib0 || imp.libelle || '';
        if (!o.decoupe && !compte && chapitre && !lib0) { ecartees.push({ motif: 'ligne de chapitre', rang: i + 1 }); continue; }
        const s0 = sansAcc(g('sens')), sec0 = sansAcc(g('section'));
        let sens = /^r|recette/.test(s0) ? 'R' : /^d|depense/.test(s0) ? 'D' : (imp.sens || ctx.sens || null);
        sens = sensDuCompte(compte, sens);
        // Excel perd les zéros de tête : « 2 » ou « 23 » avec un libellé de report ou de virement, c'est 002 ou 023
        const brut = String(g('chapitre') || g('compte') || '').trim(), li = sansAcc(libelle);
        if (/^0{0,2}[12]$/.test(brut) && /report/.test(li)) { chapitre = '00' + brut.slice(-1); compte = ''; } else if (/^2[13]$/.test(brut) && /virement.*section/.test(li)) { chapitre = '0' + brut; compte = ''; }
        if (!chapitre) chapitre = chapitreDuCompte(compte, sens);
        let sec = /^i|invest/.test(sec0) ? 'investissement' : /^f|fonct|exploit/.test(sec0) ? 'fonctionnement' : (ctx.sec || (compte ? sectionDuCompte(compte) : sectionDuChapitre(chapitre) || 'fonctionnement'));
        const dit = map.ordre == null ? '' : String(r[map.ordre] || '');   // « O » ou « R » quand le fichier dit lui-même si l’opération est d’ordre
        if (dit === 'O' || CHAP_ORDRE.has(chapitre) || /^00[12]$/.test(compte) || (compte && dit !== 'R' && estOrdreCompte(compte))) {
          const rep = /^00[12]$/.test(chapitre) ? chapitre : /^00[12]$/.test(compte) ? compte : ''; if (rep) { const k = (rep === '002' ? 'F' : 'I') + (sens || 'R'), v = nums[2] != null ? nums[2] : (nums[0] || 0) + (nums[1] || 0); if (v) reports[k] = Math.round(((reports[k] || 0) + v) * 100) / 100; }   // RG-88 : hors des tableaux, mais dans l'équilibre
          ecartees.push({ motif: 'opération d’ordre ou résultat reporté', rang: i + 1, compte, hors: { sens: sens || 'D', sec, chapitre, compte, fonction: String(g('fonction') || imp.fonction || '').replace(/\s/g, ''), nums: nums.concat(montant(r[map.rp])) } }); continue; }
        if (!compte && !libelle) { ecartees.push({ motif: 'sans compte ni libellé', rang: i + 1 }); continue; }
        const fonction = String(g('fonction') || imp.fonction || '').replace(/\s/g, '');
        const service = String(g('service') || '').trim();
        if (!libelle) libelle = plan[compte] || (compte ? 'Compte ' + compte : '');
        let [bp, dm, vo, en, re, pr, r1] = nums;
        const rp = montant(r[map.rp]); if (vo == null && (bp != null || dm != null || rp != null)) vo = (bp || 0) + (dm || 0) + (rp || 0);   // les restes à réaliser repris s’ajoutent aux crédits votés
        if (bp == null && vo != null && dm == null) bp = vo - (rp || 0);
        const cleBase = [sens, sec[0].toUpperCase(), chapitre, compte || sansAcc(libelle).slice(0, 30), fonction, service].join('|');
        const n = (vus.get(cleBase) || 0) + 1; vus.set(cleBase, n);
        const reg = o.regroupement === 'fonction' && fonction ? fonction[0] : o.regroupement === 'service' && service ? service : '';
        const rea = {}; rea[N - 1] = r1;
        lignes.push({ cle: cleBase + (n > 1 ? '|' + n : ''), mvt: 'R', sec, sens, pol: chapitre, polL: CHAPITRES_M57[chapitre] || (plan[chapitre] ? lisible(plan[chapitre]) : 'Chapitre ' + chapitre),
          ac: compte || chapitre, acL: libelle, nat: compte, natL: compte ? compte + ' - ' + (plan[compte] || libelle) : '', svc: service, div: fonction, rea,
          bp: bp || 0, vo: vo || 0, en: en || 0, re: re || 0, ar: null, pr: pr == null ? null : pr, comF: reg, desc: '' }); if (rp) lignes[lignes.length - 1].rp = rp;
      }
    }
    const ex = extractionGenerique(lignes, ecartees, N, o, feuilles.some((F, k) => true) && map.pr != null); if (Object.keys(reports).length) ex.reports = reports;
    // opérations d'ordre et résultats reportés : hors des écrans, gardés pour le fichier de la préfecture (RG-104)
    ex.ordre = ecartees.filter(e => e.hors).map(e => { const h = e.hors, n = h.nums; return { sens: h.sens, sec: h.sec, chapitre: h.chapitre, compte: h.compte, fonction: h.fonction, bp: n[0] != null ? n[0] : n[2] || 0, vo: n[2] != null ? n[2] : (n[0] || 0) + (n[1] || 0) + (n[7] || 0), re: n[4] || 0 }; }).filter(l => l.bp || l.vo || l.re);
    return ex;
  }
  function extractionGenerique(lignes, ecartees, N, o, projet) {
    return { lecture: LECTURE, N, annees: [N - 1], format: 'generique', generique: true, collectivite: o.nom || '', dateArrete: o.date || dateDuNom(o.fichier || '') || new Date().toISOString().slice(0, 10), dateDevinee: !o.date && !dateDuNom(o.fichier || ''),
      nomFichier: o.fichier || '', lignes, ecartees, ignorees: [], projet: !!projet };
  }
  /* balance comptable DGFiP (open data) : colonnes exer, compte, obnetdeb, obnetcre, oobdeb, oobcre (budgétaire net,
     moins l'ordre) ; une ligne par compte et par sens, réalisé de l'exercice ; classes 1, 2, 6 et 7 seulement */
  function estBalanceDGFiP(entete) { const h = (entete || []).map(sansAcc); return h.includes('compte') && h.includes('obnetdeb') && h.includes('obnetcre'); }
  function importerBalance(rows, o) {
    o = o || {};
    const plan = o.plan || {}, h = rows[0].map(sansAcc), ix = k => h.indexOf(k), lignes = [], ecartees = [];
    const v = (r, k) => { const j = ix(k); return j < 0 ? 0 : (montant(r[j]) || 0); };
    let N = null, nom = '', nomen = '';
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i]; if (!r || !r.length) continue;
      const compte = String(r[ix('compte')] || '').trim(); if (!/^([1267]|45)/.test(compte)) continue;
      // exer : « 2024 » (communes, groupements) ou « 2024-01-01 » (jeu des syndicats, colonne de type date)
      N = N || parseInt(String(r[ix('exer')] || '').slice(0, 4), 10) || null; nom = nom || String(r[ix('lbudg')] || ''); nomen = nomen || String(r[ix('nomen')] || '');
      if (estOrdreCompte(compte)) { ecartees.push({ motif: 'opération d’ordre', compte }); continue; }
      const deb = v(r, 'obnetdeb') - v(r, 'oobdeb'), cre = v(r, 'obnetcre') - v(r, 'oobcre');
      const off = chapOfficiel(compte);
      for (const [sens, m] of [['D', deb], ['R', cre]]) {
        if (Math.abs(m) < 0.005) continue;
        let s, val, chapitre;
        if (off) {
          // nomenclature officielle : chapitre réel du côté mouvementé ; sinon (annulation, réduction) en moins sur l'autre sens
          const ch = sens === 'D' ? off[0] : off[1], autre = sens === 'D' ? off[1] : off[0];
          if (ch) { s = sens; val = m; chapitre = ch; } else { s = sens === 'D' ? 'R' : 'D'; val = -m; chapitre = autre; }
        } else {
          // compte inconnu de la nomenclature : un compte de dépense crédité ou de recette débité, en moins sur son sens habituel
          const sensH = sensDuCompte(compte, null);
          s = (/^(16|27|45)/.test(compte)) ? sens : sensH; val = s === sens ? m : -m; chapitre = chapitreDuCompte(compte, s);
        }
        const sec = CHAP_SECTION_INV.has(chapitre) ? 'investissement' : (off ? 'fonctionnement' : sectionDuCompte(compte));
        const cle = [s, sec[0].toUpperCase(), chapitre, compte].join('|');
        const ex = lignes.find(l => l.cle === cle);
        if (ex) { ex.re += val; continue; }
        lignes.push({ cle, mvt: 'R', sec, sens: s, pol: chapitre, polL: CHAPITRES_M57[chapitre] || 'Chapitre ' + chapitre, ac: compte, acL: plan[compte] || 'Compte ' + compte,
          nat: compte, natL: compte + ' - ' + (plan[compte] || ''), svc: '', div: '', rea: {}, bp: 0, vo: 0, en: 0, re: val, ar: null, pr: null, comF: '', desc: '' });
      }
    }
    const ex = extractionGenerique(lignes, ecartees, N || new Date().getFullYear(), Object.assign({ nom: lisible(nom) }, o), false);
    ex.balance = { exercice: N, nomenclature: nomen, horsM57: !!nomen && !/^M57/i.test(nomen) };
    // l'outil ne connaît que la M57 (généralisée en 2024) : une balance en M14, M4, M49… est rangée par approximation, et on le dit
    if (ex.balance.horsM57) ex.avertissements = ['Balance en ' + nomen + ' (exercice ' + N + ') : l’outil range les comptes selon les chapitres de la M57, en vigueur depuis 2024. Les comptes propres à la ' + nomen + ' sont classés par approximation : vérifiez les chapitres avant tout document officiel.'];
    return ex;
  }
  /* réalisé N−1 d'une balance versé dans un budget N déjà chargé (par compte et sens) ; renvoie le nombre de comptes reliés */
  function verserRealiseN1(ex, bal) {
    if (!ex || !bal || bal.N !== ex.N - 1) return 0;
    let n = 0; const par = new Map(bal.lignes.map(l => [l.sens + '|' + l.nat, l]));
    for (const l of ex.lignes) { const b = par.get(l.sens + '|' + l.nat); if (b) { l.rea = l.rea || {}; l.rea[ex.N - 1] = b.re; par.delete(l.sens + '|' + l.nat); n++; } }
    if (!ex.annees.includes(ex.N - 1)) ex.annees = [ex.N - 1].concat(ex.annees);
    return n;
  }
  /* RG-121 : verser l'engagé et le réalisé d'un fichier sans montants votés sur le budget déjà ouvert. Rien n'est réparti à l'aveugle :
     une ligne sans correspondance unique reste à part, avec son montant ; les totaux par chapitre restent justes. */
  function verserExecution(st, ex) {
    const L = st.lignes.map(l => Object.assign({}, l, { en: 0, re: 0 })), par = new Map(), fin = c => String(c || '').replace(/0+$/, ''), k = (l, f) => l.sens + '|' + l.sec + '|' + fin(l.nat) + (f ? '|' + (l.div || '') + '|' + (l.svc || '') : '');
    L.forEach(l => { for (const f of [0, 1]) { const c = k(l, f); if (!par.has(c)) par.set(c, []); par.get(c).push(l); } }); const servies = new Set(); let seules = 0;
    for (const e of ex.lignes) { const a = par.get(k(e, 1)) || [], b = par.get(k(e, 0)) || [], l = a.length === 1 ? a[0] : b.length === 1 ? b[0] : null; if (l) { l.en += e.en || 0; l.re += e.re || 0; servies.add(l); } else { L.push(Object.assign({}, e)); seules++; } }
    return { lignes: L, servies: servies.size, seules };
  }
  /* réglages d'une collectivité : un « regroupement » (carte) par fonction M57, par service, ou un seul budget */
  function reglagesGeneriques(ex, mode, nom) {
    const codes = [...new Set(ex.lignes.map(l => l.comF).filter(Boolean))].sort();
    const commissions = codes.length ? codes.map(c => ({ code: c, nom: mode === 'fonction' ? (FONCTIONS_M57[c] || 'Fonction ' + c) : c, court: mode === 'fonction' ? (FONCTIONS_M57[c] || 'Fonction ' + c) : c }))
      : [{ code: 'B', nom: nom || 'Budget principal', court: nom || 'Budget principal' }];
    if (!codes.length) ex.lignes.forEach(l => { l.comF = 'B'; });
    return { format: 'cycle-budgetaire-reglages', version: 1, source: 'Réglages créés à l’import (' + (mode === 'fonction' ? 'regroupement par fonction' : mode === 'service' ? 'regroupement par service' : 'un seul budget') + ')',
      commissions, regles: [], lignes: [], themes: {}, generique: { mode, nom: nom || '' } };
  }
  /* modèle à remplir : en-tête et quelques lignes d'exemple (CSV, séparateur « ; ») */
  function modeleSaisieCSV(N) {
    const H = ['Section', 'Sens', 'Chapitre', 'Compte', 'Libellé', 'Fonction', 'Service', 'BP ' + N, 'DM ' + N, 'Engagé ' + N, 'Réalisé ' + N, 'Proposition ' + (N + 1), 'Réalisé ' + (N - 1)];
    const ex = [['Fonctionnement', 'Dépense', '011', '60611', 'Eau et assainissement', '020', 'Services techniques', '4000', '', '2500', '2300', '4200', '3900'],
      ['Fonctionnement', 'Dépense', '012', '6411', 'Personnel titulaire', '020', 'Administration', '250000', '5000', '', '190000', '262000', '241000'],
      ['Fonctionnement', 'Recette', '74', '74111', 'Dotation forfaitaire', '01', '', '180000', '', '', '135000', '182000', '178500'],
      ['Investissement', 'Dépense', '21', '2135', 'Installations générales, agencements', '212', 'Écoles', '60000', '-10000', '42000', '30000', '45000', '18000']];
    return '﻿' + [H].concat(ex).map(r => r.join(';')).join('\r\n');
  }

  return { nombre, lireCSV, lireZip, lireXlsx, lireExtraction, dateDuNom, commissionDe, poidsRegle, themeDe, construire, saisieLigne, ecartDetails,
    agreger, controler, ecartsCommission, ecrireXlsx, appliquerAuditions, ouvrirAnnee, reference, arbitrageCommence, projetActif, migrerReglages, avancementAnnee, alerteSuivi, disponible, dmAuDelaDuDisponible, importerJournal, commentairesSeuls, regrouperSaisies, saisiesOrphelines, cts, eur, rapportsBudgetaires, affectationPrecedente, enrichirRapports, ecrireDocx, eurosRapport, evolutionRapport, interrogerChiffres,
    detecterEntete, proposerCorrespondance, importerTableau, donneesDocsCollectivite, ecrireDocsCollectivite, affecterResultat, TYPES_COLL, decouperImputation, estBalanceDGFiP, importerBalance, verserRealiseN1, verserExecution, reglagesGeneriques, modeleSaisieCSV,
    chapitreDuCompte, sensDuCompte, sectionDuCompte, sectionDuChapitre, compteConnu, CHAMPS_IMPORT, CHAPITRES_M57, FONCTIONS_M57, PLAN_M57_EXERCICE, avisPlan, COLONNES, IGNOREES, LECTURE, lectureAJour };
});
/* COEUR-FIN */
