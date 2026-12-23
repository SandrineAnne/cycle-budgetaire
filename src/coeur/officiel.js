/* ==========================================================================
   Comptes officiels embarqués : balances DGFiP, comptes et dotations OFGL — lecture, repères, contrôles de vraisemblance
   Sans interface, sans réseau, sans stockage. Montants en euros entiers dans les paquets, en centimes à la sortie des contrôles.
   Règles RG-70 à RG-76 de SPEC.md. Les paquets sont fabriqués par outils/donnees_officielles.js.
   ========================================================================== */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Officiel = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const sa = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  /* ---------- lecture d'un paquet : base64 → gzip → JSON (décompression du navigateur, aucune bibliothèque) ---------- */
  async function ouvrirPaquet(b64) {
    const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const flux = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(flux).text());
  }

  /* ---------- RG-70 : chercher une collectivité par son nom, son code postal ou son code Insee ---------- */
  const ABREGE = t => (' ' + sa(t) + ' ').replace(/ communaute de communes /, ' cc ').replace(/ communaute d agglo(?:meration)? /, ' ca ').replace(/ communaute urbaine /, ' cu ').replace(/^ (?:commune|mairie|ville) d(?:e|u|es)? /, ' ').replace(/ st /g, ' saint ').replace(/ ste /g, ' sainte ').replace(/ s\/?s? /g, ' sur ').trim();
  function chercher(index, texte, max) {
    const q = ABREGE(texte); if (q.length < 2) return [];
    const mots = q.split(' '), code = /^\d[\dab]\d{3}$/.test(q) ? q.toUpperCase() : null, R = [];
    for (const c of index) {
      let s = 0;
      if (code) { if (c.insee === code) s = 100; else if ((c.cp || []).includes(code)) s = 90; }
      else { const n = c.q || (c.q = ABREGE(c.nom)); if (n === q) s = 80; else if (n.startsWith(q)) s = 60; else if (mots.every(m => (' ' + n).includes(' ' + m))) s = 40; else if (q.length > 3 && n.includes(q)) s = 20; }
      if (s) R.push([s - (c.t === 'S' ? 6 : c.t === 'G' ? 2 : 0) , c]);
    }
    // à égalité : ordre alphabétique, puis département ; jamais la taille, pour ne pas mettre les grandes villes en avant
    const T = R.sort((a, b) => b[0] - a[0] || a[1].nom.localeCompare(b[1].nom, 'fr') || a[1].dep.localeCompare(b[1].dep)).map(x => x[1]), L = T.slice(0, max || 8);
    // la dernière place revient à une intercommunalité si toutes ont été repoussées par des communes de même nom
    if (L.length < T.length && !L.some(c => c.t === 'G')) { const g = T.find(c => c.t === 'G'); if (g) L[L.length - 1] = g; }
    return L;
  }

  /* ---------- RG-71 : une collectivité du paquet, dépliée ---------- */
  function deplier(P, siren) {
    const r = P.c.find(x => x[0] === siren); if (!r) return null;
    const [sir, insee, nom, t, pop, epci, nomen, idx, mt, ag, dot, fisc] = r;
    let k = 0; const lignes = idx.map((d, i) => { k += d; const [sens, sec, chap, compte] = P.cles[k].split('|'); return { cle: P.cles[k], sens, sec: sec === 'I' ? 'investissement' : 'fonctionnement', chap, compte, re: mt[i] }; });
    const A = {}; P.ag.forEach((nomAg, i) => { A[nomAg] = {}; const L = ag[i] || []; P.ans.forEach((an, j) => { if (L[j] != null) A[nomAg][an] = L[j]; }); });
    const D = {}; for (const [v, L] of Object.entries(dot || {})) { D[P.dot[v]] = {}; P.ansDot.forEach((an, j) => { if (L[j] != null) D[P.dot[v]][an] = L[j]; }); }
    return { siren: sir, insee, nom, type: t, pop, epci, nomen, an: P.an, dep: P.dep, lignes, agregats: A, dotations: D, fiscalite: fisc || null, ans: P.ans };
  }

  /* RG-72 : la balance officielle devient un réalisé de l'année, ligne par ligne, avec les mêmes clés que l'import de la
     balance DGFiP (le paquet est fabriqué par le même code que cet import) */
  function enExtraction(o, C, plan) {
    const N = o.an;
    const lignes = o.lignes.map(l => ({ cle: l.cle, mvt: 'R', sec: l.sec, sens: l.sens, pol: l.chap, polL: C.CHAPITRES_M57[l.chap] || 'Chapitre ' + l.chap, ac: l.compte, acL: plan[l.compte] || 'Compte ' + l.compte,
      nat: l.compte, natL: l.compte + ' - ' + (plan[l.compte] || ''), svc: '', div: '', rea: {}, bp: 0, vo: 0, en: 0, re: l.re, ar: null, pr: null, comF: '', desc: '' }));
    return { lecture: C.LECTURE, N, annees: [N - 1], format: 'generique', generique: true, collectivite: o.nom, dateArrete: N + '-12-31', nomFichier: 'Balance DGFiP ' + N, lignes, ecartees: [], balance: { exercice: N, nomenclature: o.nomen, horsM57: !/^M57/i.test(o.nomen || '') } };
  }
  /* préparer l'année suivante sans aucun fichier : les lignes viennent du réalisé officiel, les cases restent à remplir */
  function pourPreparer(o, C, plan, N) {
    const ex = enExtraction(o, C, plan);
    // les comptes publiés peuvent avoir deux ans de retard sur le budget à préparer : « anRef » dit de quelle année ils sont
    ex.lignes.forEach(l => { l.rea = { [o.an]: l.re, [N - 1]: l.re }; l.re = 0; }); if (o.an !== N - 1) ex.anRef = o.an;
    ex.N = N; ex.annees = [o.an]; ex.dateArrete = N + '-01-01'; ex.sansBudget = true; ex.nomFichier = 'Comptes officiels ' + o.an;
    return ex;
  }

  /* ---------- RG-73 : repères — épargne, désendettement, comparaison ---------- */
  const val = (o, a, an) => { const x = o.agregats[a]; return x && x[an] != null ? x[an] : null; };
  function reperes(o) {
    const an = o.an, v = a => val(o, a, an), rf = v('Recettes de fonctionnement'), df = v('Dépenses de fonctionnement'), eb = v('Epargne brute'), en = v('Epargne nette'), de = v('Encours de dette');
    return { an, rf, df, eb, en, dette: de, equipement: v('Dépenses d\'équipement'), personnel: v('Frais de personnel'), fdr: v('Fonds de roulement'),
      tauxEpargne: rf ? eb / rf : null, partPersonnel: df ? v('Frais de personnel') / df : null,
      desendettement: de == null || eb == null ? null : de <= 0 ? 0 : eb <= 0 ? Infinity : de / eb,
      serie: o.ans.map(a => ({ an: a, rf: val(o, 'Recettes de fonctionnement', a), df: val(o, 'Dépenses de fonctionnement', a), eb: val(o, 'Epargne brute', a), eq: val(o, 'Dépenses d\'équipement', a), de: val(o, 'Encours de dette', a), pe: val(o, 'Frais de personnel', a) })).filter(x => x.rf != null) };
  }
  const STRATES = [[0, 100], [100, 200], [200, 500], [500, 1000], [1000, 2000], [2000, 3500], [3500, 5000], [5000, 10000], [10000, 20000], [20000, 50000], [50000, 100000], [100000, 1e9]];
  const strate = pop => STRATES.findIndex(([a, b]) => pop >= a && pop < b);
  const mediane = L => { const x = L.filter(v => v != null && isFinite(v)).sort((a, b) => a - b), n = x.length; return n ? (n % 2 ? x[(n - 1) / 2] : (x[n / 2 - 1] + x[n / 2]) / 2) : null; };

  /* ---------- RG-74 : contrôles de vraisemblance du budget face aux comptes officiels ----------
     L'outil signale, il ne corrige pas. Seuils : écart de 25 % et d'au moins 1 000 € et 0,3 % de la section. */
  const NOTIFIE = { C: [['74111', 'Montant Dotation forfaitaire', 'Dotation forfaitaire'], ['741121', 'Montant Dotation DSR', 'Dotation de solidarité rurale'], ['741123', 'Montant Dotation DSU', 'Dotation de solidarité urbaine'], ['741127', 'Montant Dotation DNP', 'Dotation nationale de péréquation']],
    G: [['741124', 'Montant Dotation intercommunalité', 'Dotation d’intercommunalité'], ['741126', 'Montant de la CPS après écrêtement des EPCI', 'Dotation de compensation']] };
  function controles(o, lignes, N) {
    const R = { notifie: [], ecarts: [], oubliees: [] };
    const som = (f, S) => lignes.filter(f).reduce((a, l) => a + l.m[S].vo, 0);
    for (const [cpt, cle, nom] of NOTIFIE[o.type] || []) {
      const off = o.dotations[cle] && o.dotations[cle][N]; if (off == null) continue;
      const vo = som(l => String(l.ac).startsWith(cpt), 'R');
      if (!vo && !off) continue;
      R.notifie.push({ compte: cpt, nom, notifie: Math.round(off * 100), budget: vo, ecart: vo - Math.round(off * 100), absent: !vo });
    }
    if (N - 1 === o.an || N === o.an) {
      const an = o.an;
      for (const S of ['D', 'R']) for (const sec of ['fonctionnement', 'investissement']) {
        const L = lignes.filter(l => l.sec === sec), tot = L.reduce((a, l) => a + l.m[S].vo, 0); if (!tot) continue;
        if (sec === 'investissement') continue;                          // les projets changent chaque année : rien à comparer
        const bud = new Map(), racine = c => String(c).slice(0, 5); for (const l of L) if (l.m[S].vo) { const k = racine(l.ac); const b = bud.get(k) || { vo: 0, nl: l.nl, id: l.id }; b.vo += l.m[S].vo; bud.set(k, b); }
        const off = new Map(); for (const l of o.lignes) if (l.sens === S && l.sec === sec) off.set(racine(l.compte), (off.get(racine(l.compte)) || 0) + l.re * 100);
        const seuil = Math.max(100000, tot * 0.003);
        for (const [k, re] of off) {
          const parent = [...bud.keys()].find(b => b === k || k.startsWith(b) || b.startsWith(k));   // « 6411 » au budget, « 64111 » dans la balance
          if (!parent) { if (re >= seuil) R.oubliees.push({ sens: S, compte: k, realise: re, an }); continue; }
          if (parent !== k) continue;
          const b = bud.get(k), d = b.vo - re; if (Math.abs(d) >= seuil && Math.abs(d) >= Math.abs(re) * 0.25) R.ecarts.push({ sens: S, compte: k, nl: b.nl, id: b.id, budget: b.vo, realise: re, ecart: d, an });
        }
      }
      R.oubliees.sort((a, b) => b.realise - a.realise); R.ecarts.sort((a, b) => Math.abs(b.ecart) - Math.abs(a.ecart));
    }
    return R;
  }
  return { ouvrirPaquet, chercher, deplier, enExtraction, pourPreparer, reperes, strate, STRATES, mediane, controles, sa };
});
