  /* ==========================================================================
     LE FLEUVE DU BUDGET ET LE MODE CONSEIL (RG-87 à RG-92)
     Un courant = un chapitre, large comme son montant. Toucher un courant l'interroge ; le curseur montre l'effet d'une hausse ou d'une baisse.
     ========================================================================== */
  const FL = window.Fleuve;
  const COUL = {
    jour: { fond: '#e4f0f3', src: ['#a9dbe8', '#2f8fae'], lit: '#2f8fae', use: ['#2f8fae', '#0f4c5c'], or: '#f2b705', manque: '#b5341d', stock: '#8d7cc3', texte: '#0b2f3d', doux: '#3f5c69', fil: 'rgba(255,255,255,.55)', filOr: 'rgba(255,255,255,.75)', sel: '#0b2f3d' },
    nuit: { fond: '#062430', src: ['#d9f3f9', '#3fb0d0'], lit: '#3fb0d0', use: ['#3fb0d0', '#8fd3e4'], or: '#ffc933', manque: '#ff8a6b', stock: '#b9a8ee', texte: '#f2fbfd', doux: '#b5d6df', fil: 'rgba(6,36,48,.34)', filOr: 'rgba(6,36,48,.3)', sel: '#ffffff' }
  };
  /* arrondi unique pour tout l'écran : les montants affichés s'additionnent sous les yeux des élus */
  let PAS_FL = 100;
  const Mf = c => PAS_FL >= 1e6 ? nfU.format(Math.round(c / 1e7) / 10).replace('-', '−') + ' M€' : nf0.format(Math.round(c / 100 / PAS_FL) * PAS_FL).replace('-', '−') + ' €';
  const etatFl = () => S.fl || (S.fl = { mes: null, unite: 'euros', sel: null, aj: {} });
  const popColl = () => (OFF && !EX.demo && OFF.type === 'C' && OFF.pop) || 0;
  function mesuresFl() {
    const a = k => LIG.some(l => l.m.D[k] || l.m.R[k]), M_ = [];
    if (!EX.sansBudget && a('vo')) M_.push(['vo', 'Budget ' + Nn(), 'le budget ' + Nn() + ' voté']);
    if (LIG.some(l => { const s = C.saisieLigne(l, entries); return s.ed != null || s.er != null; })) M_.push(['es', 'Budget ' + Np() + ' proposé', 'le budget ' + Np() + ' proposé']);
    if (!EX.sansBudget && a('re')) M_.push(['re', 'Payé et encaissé en ' + Nn(), 'ce qui est payé et encaissé en ' + Nn()]);
    if (a('r1')) M_.push(['r1', 'Comptes ' + N1(), 'les comptes ' + N1()]);
    return M_;
  }
  function donneesFl(mes, aj) {
    const lit = mes === 'es' ? l => { const s = C.saisieLigne(l, entries); return { D: s.ed != null ? s.ed : l.m.D.vo, R: s.er != null ? s.er : l.m.R.vo }; } : l => ({ D: l.m.D[mes], R: l.m.R[mes] }), rep = {};
    if (mes === 'vo') for (const k in EX.reports || {}) rep[k] = Math.round(EX.reports[k] * 100);
    const B = FL.calculer(LIG, lit, { reports: rep, ajust: aj, clos: mes === 're' || mes === 'r1' }); B.mes = mes; const gr = Math.max(B.tFR, B.tFD, B.disponible) / 100; PAS_FL = gr < 3e6 ? 100 : gr < 3e7 ? 1000 : gr < 3e8 ? 10000 : 1e6; B.aCompleter = mes === 'es' ? sansMontant(LIG, 'D') + sansMontant(LIG, 'R') : 0; return B;
  }
  const baseFl = (B, g) => g[0] === 'F' ? Math.max(B.tFR, B.tFD) : Math.max(B.disponible, B.tID);
  const sur100 = (v, b) => { const p = b ? v / b * 100 : 0; return (p && p < 10 ? nfU.format(Math.round(p * 10) / 10) : nf0.format(Math.round(p))) + ' €'; };
  const nfU = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
  function montantFl(B, g, v) { const u = etatFl().unite; return u === 'cent' ? sur100(v, baseFl(B, g)) : u === 'hab' && popColl() ? nf0.format(Math.round(v / 100 / popColl())) + ' €' : Mf(v); }
  const TITRES = B => { const m = (g, v) => montantFl(B, g, v), an = B.mes === 'es' ? Np() : B.mes === 'r1' ? N1() : Nn(); return {
    sources: ['D’où vient l’argent', m('FR', B.tFR) + ' de recettes en ' + an], usages: ['Où il va', m('FD', B.tFD) + ' pour faire vivre les services'],
    reste: B.epargne > 0 ? ['Ce qui reste pour investir', m('FR', B.epargne)] : ['Rien ne reste pour investir', B.epargne < 0 ? 'il manque ' + m('FR', -B.epargne) : ''], ajouts: ['Ce qui s’y ajoute', m('IR', B.tIR)], investir: ['Ce que cela paie', m('ID', B.tID)] }; };

  /* le dessin complet, avec ses couleurs dans le fichier : il s'imprime, s'enregistre en image et se projette sans rien d'autre */
  function svgFl(B, W, o) {
    o = o || {}; const T = COUL[o.nuit ? 'nuit' : 'jour'], etroit = W < 560, haut = o.entete ? 118 : 18, P = FL.tracer(B, { W, haut, bas: o.entete ? 54 : 20 }), sel = o.sel, t1 = etroit ? 13.5 : 16, t2 = etroit ? 14.5 : 17, tt = etroit ? 20 : 31;
    const g = (id, x0, x1, c) => '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + x0 + '" x2="' + x1 + '" y1="0" y2="0"><stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient>', id = o.id || 'fl';
    const m = P.courants[0] ? P.courants[0].xl + 10 : 0, defs = '<defs>' + g(id + 's', m, W * .5, T.src) + g(id + 'u', W * .52, W - m, T.use) + '</defs>', txt = (x, y, s, f, a, c, extra) => '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + s + '" font-weight="' + f + '" text-anchor="' + a + '" fill="' + c + '"' + (extra || '') + '>';
    const fils = (L, c, w) => '<g class="fils" fill="none" stroke="' + c + '" stroke-width="' + (w < 6 ? .8 : 1.3) + '" stroke-linecap="round" stroke-dasharray="18 52">' + L.map((d, i) => '<path d="' + d + '" style="animation-delay:-' + (i * 1.7 % 5).toFixed(1) + 's"/>').join('') + '</g>';
    let h = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + P.H + '" width="' + W + '" height="' + P.H + '" font-family="Figtree, Arial, sans-serif"' + (o.muet ? ' aria-hidden="true"' : ' role="group" aria-label="Le fleuve du budget"') + '>' + defs + (o.fond ? '<rect width="' + W + '" height="' + P.H + '" fill="' + T.fond + '"/>' : '');
    if (o.entete) h += txt(40, 56, 34, 600, 'start', T.texte, ' style="font-family:Literata,Georgia,serif"') + esc(o.entete[0]) + '</text>' + txt(40, 84, 16, 400, 'start', T.doux) + esc(o.entete[1]) + '</text>' + txt(40, P.H - 20, 13, 400, 'start', T.doux) + esc(o.entete[2]) + '</text>';
    for (const c of P.courants) {
      const gch = c.cote === 'g', gr = c.k.slice(0, 2), coul = c.manque ? T.manque : c.reserve || c.deficit ? T.stock : c.reste ? T.or : 'url(#' + id + (gch ? 's' : 'u') + ')', on = sel === c.k, aj = o.entete ? 0 : etatFl().aj[c.k] || 0, n = Math.floor((etroit ? P.courants[0].xl - 6 : P.courants[0].xl - 14) / (t1 * .53)), L = FL.couper(c.nom, n), x = c.xl + (gch ? -2 : 2), a = gch ? 'end' : 'start';
      const y = c.cy - (L.length * (t1 + 2) + t2) / 2 + t1;
      h += '<g class="courant' + (on ? ' on' : '') + (sel && !on ? ' hors' : '') + '" data-k="' + esc(c.k) + '"' + (o.muet ? '' : ' role="button" tabindex="0" aria-pressed="' + on + '" aria-label="' + esc(c.nom + ' : ' + montantFl(B, gr, c.v)) + '"') + '>' +
        '<rect x="' + (gch ? 0 : c.x0) + '" y="' + (c.cy - Math.max(c.h, c.w) / 2) + '" width="' + (gch ? c.x1 : W - c.x0) + '" height="' + Math.max(c.h, c.w) + '" fill="transparent"/><path class="eau" d="' + c.d + '" fill="' + coul + '"/>' + fils(c.fils, c.reste ? T.filOr : T.fil, c.w) +
        L.map((l, i) => txt(x, y + i * (t1 + 2), t1, 500, a, c.manque ? T.manque : T.texte) + esc(l) + '</text>').join('') + txt(x, y + L.length * (t1 + 2) + 1, t2, 700, a, c.manque ? T.manque : T.texte) + esc(montantFl(B, gr, c.v)) + (aj ? '<tspan font-size="' + (t1 - 1) + '" font-weight="600" dx="6">' + (aj > 0 ? '+' : '−') + Math.abs(aj) + ' %</tspan>' : '') + '</text></g>';
    }
    for (const t of P.tronc) h += (t.mince ? '<path class="eau lit" d="' + t.mince + '" fill="none" stroke="' + (t.cle ? T.or : T.lit) + '" stroke-width="' + t.w.toFixed(1) + '"/>' : '<path class="eau lit" d="' + t.d + '" fill="' + (t.cle ? T.or : T.lit) + '"/>') + fils(t.fils, t.cle ? T.filOr : T.fil, t.w);
    if (o.titres !== false) { const TT = TITRES(B); for (const t of P.titres) { const gch = t.cote === 'g', x = gch ? t.x - (etroit ? 14 : 34) : t.x + (etroit ? 12 : 34), dispo = gch ? x - 6 : W - x - 6, a = gch ? 'end' : 'start', L = FL.couper(TT[t.cle][0], Math.floor(dispo / (tt * .5)), 3), l2 = FL.couper(TT[t.cle][1], Math.floor(dispo / (t2 * .54)), 3); let y = t.y + tt;
      h += '<g class="titre-fl">' + L.map((l, i) => txt(x, y + i * tt * 1.08, tt, 600, a, T.texte, ' style="font-family:Literata,Georgia,serif"') + esc(l) + '</text>').join('') + l2.map((l, i) => txt(x, y + (L.length - 1) * tt * 1.08 + (i + 1) * (t2 + 5) + 4, t2, 500, a, T.doux) + esc(l) + '</text>').join('') + '</g>'; } }
    return { svg: (h + '</svg>').replace(/>[^<]+/g, insecables), P };
  }

  function phraseFl(B, B0) {
    const aj = Object.keys(etatFl().aj).filter(k => etatFl().aj[k]);
    if (aj.length) { const d = B.epargne - B0.epargne, dI = (B.disponible - B.tID) - (B0.disponible - B0.tID); return ['Et si…', (B.epargne > 0 ? 'Il resterait <b>' + Mf(B.epargne) + '</b> pour investir' : 'Il ne resterait rien pour investir') + (d ? ', ' + Mf(Math.abs(d)) + ' de ' + (d < 0 ? 'moins' : 'plus') : ', autant qu’avant') + '.' + (dI < 0 ? ' Pour garder les mêmes projets, il faudrait trouver <b>' + Mf(-dI) + '</b>.' : '')]; }
    if (!B.recettes) return ['Le fleuve du budget', B.mes === 'vo' || B.mes === 'es' ? 'Il manque les recettes : ce fichier ne contient que des dépenses. Avec elles, le fleuve montre ce qui reste pour investir.' : 'Il manque les recettes de cette colonne.'];
    return ['Le fleuve du budget', B.epargne > 0 ? (e => 'Sur 100 € reçus, ' + nfU.format(100 - e) + ' € font vivre les services. Il en reste <b>' + nfU.format(e) + ' €</b> pour investir.')(B.epargne / B.tFR < .1 ? Math.round(B.epargne / B.tFR * 1000) / 10 : Math.round(B.epargne / B.tFR * 100)) : 'Les recettes courantes ne couvrent pas les dépenses courantes : il manque <b>' + Mf(-B.epargne) + '</b>.'];
  }
  function vueFleuve() {
    const X = etatFl(), M_ = mesuresFl(); if (!M_.length) return '<main class="page"><h2>Le fleuve du budget</h2><p class="grande">Aucun montant à montrer pour l’instant.</p></main>';
    if (!M_.some(m => m[0] === X.mes)) { X.mes = M_[0][0]; X.aj = {}; } if (X.unite === 'hab' && !popColl()) X.unite = 'euros';
    const seg = (n, L, v) => '<div class="seg" role="group" aria-label="' + n + '">' + L.map(([k, t]) => '<button type="button" data-' + (n === 'Budget montré' ? 'mes' : 'unite') + '="' + k + '" aria-pressed="' + (k === v) + '">' + t + '</button>').join('') + '</div>';
    return '<main class="page page-fl" data-novocab><section class="rep" id="fl-rep" aria-live="polite"></section>' +
      '<div class="fl-outils">' + (M_.length > 1 ? seg('Budget montré', M_, X.mes) : '') + seg('Unité', [['euros', 'En euros'], ['cent', 'Sur 100 €']].concat(popColl() ? [['hab', 'Par habitant']] : []), X.unite) + '<span class="sp"></span><button type="button" class="btn pri" id="fl-conseil" data-tuto="conseil">Présenter au conseil</button></div>' +
      '<div class="fl-corps"><div class="fl-dessin" id="fl-dessin" data-tuto="fleuve"></div><aside class="fl-cote" id="fl-cote" aria-live="polite"></aside></div><p class="methode" id="fl-note"></p><p class="actes"><button type="button" class="btn" id="fl-impr">Imprimer le fleuve</button><button type="button" class="btn" id="fl-img">Enregistrer l’image pour le bulletin ou le site</button></p>' +
      '<details class="detail" id="fl-table"><summary>Les mêmes chiffres en tableau</summary><div></div></details></main>';
  }
  const noteFl = B => (B.aCompleter ? B.aCompleter + ' ligne' + (B.aCompleter > 1 ? 's' : '') + ' sans montant ' + Np() + ' : le voté ' + Nn() + ' y est repris. ' : '') + 'La largeur suit le montant, à la même échelle du haut en bas. Opérations réelles de l’année, sans les écritures d’ordre.' + (B.flou > 100 ? ' Le fichier ne détaille pas le chapitre 10 : s’il contient des réserves (compte 1068), elles sont comptées ici comme une recette.' : '') +
    (Math.abs(B.solde) > 100 && !Object.values(etatFl().aj).some(Boolean) ? ' ' + solde(B) : '');
  /* RG-140 : le solde du schéma est la variation du fonds de roulement ; les réserves reprises au budget sont dites à part */
  const solde = B => 'Recettes moins dépenses de l’année : ' + (B.solde > 0 ? '+' : '') + Mf(B.solde) + '. C’est la variation du fonds de roulement' + (B.mes === 'vo' || B.mes === 'es' ? ' prévue' : B.mes === 're' ? ' à cette date' : '') + '. ' + (Math.abs(B.provisions) > 100 ? 'Provisions comprises : ' + (B.provisions > 0 ? '+' : '') + Mf(B.provisions) + '. Les comptes publiés par l’État les laissent de côté. ' : '') +
    (B.solde < 0 ? (B.clos ? 'Cette somme est prise sur les réserves des années d’avant.' : B.reserves > 0 ? Mf(Math.min(B.reserves, -B.solde)) + ' sont pris sur les réserves des années d’avant (résultats reportés, compte 1068) : un stock, pas une recette de l’année.' : '') : B.clos ? 'Les réserves augmentent d’autant.' : B.reserves < 0 ? Mf(Math.min(-B.reserves, B.solde)) + ' comblent le déficit des années d’avant.' : '') +
    (B.manque > 100 ? ' Il manque ' + Mf(B.manque) + ' : ' + (B.mes === 'es' ? 'à couvrir par le résultat ' + Nn() + ', un emprunt ou des dépenses en moins.' : 'le fichier ne contient peut-être pas les résultats reportés (001 et 002).') : B.sansEmploi > 100 ? ' Il reste ' + Mf(B.sansEmploi) + ' sans emploi : à vérifier avant le vote.' : '');
  function tableFl(B) {
    const t = (l, g, tot) => B[g].length ? '<tr><th scope="rowgroup" colspan="2">' + l + '</th></tr>' + B[g].map(c => '<tr><th scope="row">' + esc(c.nom) + (c.chapitres.length ? '<small>' + c.chapitres.map(x => esc(x.nom)).join(', ') + '</small>' : '') + '</th><td>' + E(c.v) + '</td></tr>').join('') + '<tr class="tot"><th scope="row">Total</th><td>' + E(tot) + '</td></tr>' : '';
    return '<table class="simple"><tbody>' + t('Recettes de fonctionnement', 'FR', B.tFR) + t('Dépenses de fonctionnement', 'FD', B.tFD) + '<tr class="tot"><th scope="row">Reste pour investir</th><td>' + E(B.epargne) + '</td></tr>' + t('Recettes d’investissement', 'IR', B.tIR) + t('Dépenses d’investissement', 'ID', B.tID) + '<tr class="tot"><th scope="row">Variation du fonds de roulement<small>recettes moins dépenses de l’année</small></th><td>' + E(B.solde) + '</td></tr>' + (Math.abs(B.reserves) > 100 ? '<tr><th scope="row">' + (B.reserves > 0 ? 'Réserves des années d’avant reprises au budget' : 'Déficit des années d’avant à combler') + '<small>un stock : résultats reportés (001 et 002) et compte 1068</small></th><td>' + E(Math.abs(B.reserves)) + '</td></tr>' : '') + '</tbody></table>';
  }
  const trouverFl = (B, k) => B[k.slice(0, 2)] && B[k.slice(0, 2)].find(c => c.k === k);
  const curseurFl = (c, i) => '<label class="fl-cur"><span>' + esc(c.nom) + ' <output>' + (etatFl().aj[c.k] > 0 ? '+' : '') + String(etatFl().aj[c.k] || 0).replace('-', '−') + ' %</output></span><input type="range" min="-30" max="30" step="1" value="' + (etatFl().aj[c.k] || 0) + '" data-aj="' + esc(c.k) + '" aria-label="Faire varier : ' + esc(c.nom) + ', en pour cent"></label>';
  function coteFl(B) {
    const X = etatFl(), c = X.sel && trouverFl(B, X.sel), raz = Object.values(X.aj).some(Boolean) ? '<button type="button" class="btn" id="fl-raz">Revenir au budget</button>' : '';
    if (!c) return '<h3>Et si… ?</h3><p>Bouger un curseur : le fleuve répond aussitôt. Rien n’est enregistré.</p>' + [B.FD[0], B.FD[1], B.FR[0]].filter(Boolean).map(curseurFl).join('') + '<p id="fl-dit"></p>' + raz + '<p class="lg">Toucher un courant pour voir ce qu’il contient.</p>';
    const g = c.k.slice(0, 2), S_ = g[1], ids = new Set(c.ids), D = LIG.filter(l => ids.has(l.id)).map(l => { const s = C.saisieLigne(l, entries), m = l.m[S_]; return [K.nom(l, S_), B.mes === 'es' ? ((S_ === 'D' ? s.ed : s.er) != null ? (S_ === 'D' ? s.ed : s.er) : m.vo) : m[B.mes]]; }).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    return '<h3>' + esc(c.nom) + '</h3><p class="fl-mt">' + Mf(c.v) + '</p><p>' + sur100(c.v, baseFl(B, g)) + ' sur 100 €' + (popColl() ? ', soit ' + nf0.format(Math.round(c.v / 100 / popColl())) + ' € par habitant' : '') + '.</p>' + (c.chapitres.length ? '<p class="lg">' + c.chapitres.map(x => esc(x.nom)).join(', ') + '.</p>' : '') +
      (D.length ? '<ul class="fl-l">' + D.slice(0, 5).map(x => '<li><span>' + esc(x[0]) + '</span><b>' + Mf(x[1]) + '</b></li>').join('') + '</ul><p><button type="button" class="lien" id="fl-lignes">' + (D.length > 5 ? 'Voir les ' + D.length + ' lignes' : 'Voir dans le tableau') + '</button></p>' : '') + curseurFl(c) + '<p id="fl-dit"></p><p class="actes">' + raz + '<button type="button" class="btn" id="fl-ferme">Fermer</button></p>';
  }
  function dessinerFl(tout) {
    const X = etatFl(), z = $('#fl-dessin'); if (!z) return; const B0 = donneesFl(X.mes), B = donneesFl(X.mes, X.aj), W = Math.max(340, Math.round(z.clientWidth)); if (X.sel && !trouverFl(B, X.sel)) X.sel = null;
    const [t, p] = phraseFl(B, B0), foc = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    $('#fl-rep').innerHTML = '<h2>' + t + '</h2><p class="grande">' + insecables(p) + '</p>'; z.innerHTML = B.recettes ? svgFl(B, W, { sel: X.sel }).svg : ''; const sansR = !B.recettes; ['#fl-conseil', '#fl-impr', '#fl-img', '.fl-corps', '#fl-note'].forEach(s => { $(s).hidden = sansR; }); $('#fl-note').textContent = insecables(noteFl(B));   // nosec : esc()
    $('#fl-table div').innerHTML = tableFl(B);
    const dit = () => { const d = $('#fl-dit'); if (d) d.innerHTML = Object.keys(X.aj).length ? insecables(p) : ''; };   // nosec : esc()
    if (tout !== false) { $('#fl-cote').innerHTML = coteFl(B).replace(/>[^<]+/g, insecables); brancherCote(() => dessinerFl(false)); } dit();                    // nosec : esc()
    const choisir = k => { X.sel = X.sel === k ? null : k; dessinerFl(); if (innerWidth < 980 && X.sel) $('#fl-cote').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
    z.querySelectorAll('.courant').forEach(g => { if (/\|(manque|reste|reserve|deficit)$/.test(g.dataset.k)) { g.removeAttribute('role'); g.removeAttribute('tabindex'); g.removeAttribute('aria-pressed'); return; } g.addEventListener('click', () => choisir(g.dataset.k)); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(g.dataset.k); } }); });
    if (foc) { const g = [...z.querySelectorAll('.courant')].find(x => x.dataset.k === foc); if (g) g.focus({ preventScroll: true }); }
  }
  function brancherCurseurs(z, suite) {
    z.querySelectorAll('[data-aj]').forEach(i => i.addEventListener('input', () => { const v = +i.value; if (v) etatFl().aj[i.dataset.aj] = v; else delete etatFl().aj[i.dataset.aj]; i.closest('label').querySelector('output').textContent = (v > 0 ? '+' : '') + String(v).replace('-', '−') + '\u00a0%'; suite(); }));
  }
  function brancherCote(suite) {
    const X = etatFl(), z = $('#fl-cote'); brancherCurseurs(z, () => { suite(); if (!$('#fl-raz')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.id = 'fl-raz'; b.textContent = 'Revenir au budget'; b.onclick = raz; z.querySelector('.actes') ? z.querySelector('.actes').prepend(b) : z.querySelector('.lg').before(b); } });
    const raz = () => { X.aj = {}; dessinerFl(); }; const q = (s, f) => { const b = z.querySelector(s); if (b) b.addEventListener('click', f); };
    q('#fl-raz', raz); q('#fl-ferme', () => { const k = X.sel; X.sel = null; dessinerFl(); const g = [...document.querySelectorAll('.courant')].find(x => x.dataset.k === k); if (g) g.focus({ preventScroll: true }); });
    q('#fl-lignes', () => { const c = trouverFl(donneesFl(X.mes), X.sel), g = X.sel; S.q = ''; S.com = 'all'; S.svc = 'all'; S.sens = g[1]; S.sec = g[0] === 'F' ? 'fonctionnement' : 'investissement'; montrerLignes(c.ids); });
  }
  const titreFl = mes => { const an = mes === 'es' ? Np() : mes === 'r1' ? N1() : Nn(); return (mes === 'r1' ? 'Les comptes ' : 'Le budget ') + an + (mes === 'es' ? ' proposé' : ''); };
  function affiche() {                                                              // la même image pour le papier, le bulletin et le site
    const X = etatFl(), B = donneesFl(X.mes), u = X.unite === 'cent' ? 'Pour 100 € de recettes. ' : X.unite === 'hab' ? 'En euros par habitant. ' : '';
    return svgFl(B, 960, { fond: true, muet: true, id: 'af', entete: [titreFl(X.mes) + (EX.collectivite ? ', ' + EX.collectivite : ''), u + (X.mes === 're' ? 'Payé et encaissé au ' + jour(EX.dateArrete) + '. ' : '') + 'Chaque courant est large comme son montant.', (EX.demo ? 'Exemple inventé. ' : '') + 'Opérations réelles. Produit avec Cycle budgétaire v' + APP_VERSION + '.'] });
  }
  async function imageFl() {
    try {
      let fontes = ''; for (const f of document.styleSheets) { try { for (const r of f.cssRules) if (r.type === 5) fontes += r.cssText; } catch (e) { /* feuille illisible : police de secours */ } }
      const { svg, P } = affiche(), img = new Image(), u = URL.createObjectURL(new Blob([svg.replace('<defs>', '<defs><style>' + fontes + '</style>')], { type: 'image/svg+xml' }));
      await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error('image refusée par le navigateur')); img.src = u; }); await new Promise(r => setTimeout(r, 120));
      const c = document.createElement('canvas'); c.width = P.W * 2; c.height = P.H * 2; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      const b = await new Promise(r => c.toBlob(r, 'image/png')); if (!b) throw new Error('image vide'); telecharger('fleuve-du-budget-' + DOS.nomNet(EX.collectivite || 'budget') + '.png', b, 'image/png');
    } catch (e) { toast('Image impossible : ' + e.message + '. L’impression reste possible.'); }
  }
  function brancherFleuve() {
    const X = etatFl(); if (!$('#fl-dessin')) return; dessinerFl();
    document.querySelectorAll('[data-mes]').forEach(b => b.addEventListener('click', () => { X.mes = b.dataset.mes; X.aj = {}; X.sel = null; const p = scrollY; rendre(); scrollTo(0, p); }));
    document.querySelectorAll('[data-unite]').forEach(b => b.addEventListener('click', () => { X.unite = b.dataset.unite; document.querySelectorAll('[data-unite]').forEach(x => x.setAttribute('aria-pressed', x === b)); dessinerFl(); }));
    $('#fl-impr').addEventListener('click', () => syImprimer('<div class="pg fl-pg">' + affiche().svg + '</div>')); $('#fl-img').addEventListener('click', imageFl); $('#fl-conseil').addEventListener('click', () => conseil());
    let w = $('#fl-dessin').clientWidth; const re = () => { const z = $('#fl-dessin'); if (!z) { removeEventListener('resize', re); return; } if (Math.abs(z.clientWidth - w) > 6) { w = z.clientWidth; dessinerFl(false); } }; addEventListener('resize', re);
  }

  /* ---------- le mode conseil : plein écran, une phrase par scène ---------- */
  const DIT_R = { '731': 'viennent des impôts locaux', '73': 'viennent des impôts et taxes', '74': 'viennent des dotations et des aides', '70': 'viennent des ventes et des services', '75': 'viennent des loyers et autres recettes', '002': 'viennent de l’excédent reporté' };
  const DIT_D = { '012': 'paient le personnel', '011': 'paient l’énergie, les achats et les services', '65': 'vont aux subventions et aux contributions', '014': 'sont reversés à d’autres collectivités', '66': 'paient les intérêts des emprunts' };
  const resteAFinancer = B => { const g = B.tID + Math.max(0, -B.reserves) - B.disponible, pris = B.clos ? g : Math.min(g, Math.max(0, B.reserves + Math.min(0, B.epargne))); return g <= 100 ? '' : (pris > 100 ? ' Le reste, ' + Mf(pris) + ', est pris sur les réserves des années d’avant.' : '') + (g - pris > 100 ? ' Il manque encore ' + Mf(g - pris) + '.' : ''); };
  function scenesConseil(B) {
    const X = etatFl(), an = B.mes === 'es' ? Np() : B.mes === 'r1' ? N1() : Nn(), R = [], liste = (L, b) => L.map(c => minus(c.nom) + ' ' + sur100(c.v, b)).join(', '), minus = t => t[0] === 'T' && t[1] === 'V' ? t : t[0].toLowerCase() + t.slice(1), det = B.ID.find(c => c.code === '16');
    R.push({ t: 'Ouverture', cam: 'descente', html: true, h: (EX.collectivite ? esc(EX.collectivite) + '<br>' : '') + titreFl(B.mes), p: (B.mes === 're' ? 'Au ' + jour(EX.dateArrete) + ' : ' : '') + Mf(B.tFD + B.tID) + (B.mes === 're' ? ' payés' : '') + ' : ' + Mf(B.tFD) + ' pour faire vivre les services, ' + Mf(B.tID) + ' pour investir.' });
    if (B.FR.length) { const c = B.FR[0]; R.push({ t: 'D’où vient l’argent', cam: 'sources', h: 'Sur 100 € reçus, ' + sur100(c.v, B.tFR) + ' ' + (DIT_R[c.code] || 'viennent de « ' + c.nom + ' »') + '.', p: B.FR.length > 1 ? 'Ensuite : ' + liste(B.FR.slice(1, 4), B.tFR) + '.' : '' }); }
    if (B.FD.length) { const c = B.FD[0], b = B.tFR ? Math.max(B.tFR, B.tFD) : B.tFD; R.push({ t: 'Où il va', cam: 'usages', h: 'Sur 100 €, ' + sur100(c.v, b) + ' ' + (DIT_D[c.code] || 'vont à « ' + c.nom + ' »') + '.', p: B.FD.length > 1 ? 'Ensuite : ' + liste(B.FD.slice(1, 4), b) + '.' : '' }); }
    if (B.recettes) R.push({ t: 'Ce qui reste', cam: 'reste', h: B.epargne > 0 ? 'Il reste ' + Mf(B.epargne) + ' pour investir.' : 'Il ne reste rien pour investir.', p: B.epargne <= 0 ? (B.epargne < 0 ? 'Il manque ' + Mf(-B.epargne) + ' pour payer les dépenses courantes.' : '') : det ? (B.epargne >= det.v ? 'La dette à rembourser en prend ' + Mf(det.v) + '. ' + Mf(B.epargne - det.v) + ' vont aux projets.' : 'C’est moins que la dette à rembourser : ' + Mf(det.v) + '.') : 'Aucune dette à rembourser : tout va aux projets.' });
    if (B.recettes && B.IR.length) R.push({ t: 'Ce qui s’y ajoute', cam: 'ajouts', h: (B.epargne > 0 ? 'S’y ajoutent ' : 'Pour investir, il y a ') + Mf(B.tIR) + '.', p: 'D’abord : ' + B.IR.slice(0, 3).map(c => minus(c.nom) + ' (' + Mf(c.v) + ')').join(', ') + '.' + resteAFinancer(B) });
    if (B.ID.length) { const lv = l => { const s = C.saisieLigne(l, entries); return B.mes === 'es' ? (s.ed != null ? s.ed : l.m.D.vo) : l.m.D[B.mes]; }, G = LIG.filter(l => l.sec === 'investissement' && l.pol !== '16' && lv(l) > 0).sort((a, b) => lv(b) - lv(a)).slice(0, 3);
      R.push({ t: 'Ce que cela paie', cam: 'investir', h: Mf(B.tID) + (B.mes === 're' || B.mes === 'r1' ? ' investis' : ' à investir') + ' en ' + an + '.', p: G.length ? 'D’abord : ' + G.map(l => K.nom(l) + ' (' + Mf(lv(l)) + ')').join(', ') + '.' : '' }); }
    if (B.mes === 'vo' && LIG.some(l => l.m.D.en || l.m.D.re)) { const [h, p] = reponsePoint(K.point(LIG, AV())); R.push({ t: 'Où en est-on ?', vases: true, h, p, html: true }); }
    if (B.mes === 'es') { const A = donneesFl('vo'), mv = []; for (const [g, nom] of [['FD', ''], ['ID', ''], ['FR', ' (recette)'], ['IR', ' (recette)']]) { const ks = new Set(); LIG.forEach(l => { if (l.sec[0].toUpperCase() === g[0]) ks.add(l.pol); }); ks.forEach(k => { let d = 0, n = ''; LIG.forEach(l => { if (l.pol === k && l.sec[0].toUpperCase() === g[0]) { const s = C.saisieLigne(l, entries), v = g[1] === 'D' ? s.ed : s.er; if (v != null) d += v - l.m[g[1]].vo; n = FL.NOMS[g][k] || l.polL; } }); if (Math.abs(d) >= 100) mv.push({ n: n + nom, d }); }); }
      mv.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)); if (mv.length) R.push({ t: 'Ce qui change', bouge: mv.slice(0, 6), h: 'Ce qui change le plus : ' + minus(mv[0].n) + ', ' + (mv[0].d > 0 ? '+' : '−') + Mf(Math.abs(mv[0].d)) + '.', p: 'Budget ' + Np() + ' proposé, comparé au voté ' + Nn() + '.' }); }
    { const Z = hzResultat(); if (Z) R.push({ t: 'Jusqu’en ' + CJ.jusquen, horizon: Z, html: true, h: Z.ph.dit, p: Z.ph.sous }); }
    if (B.recettes && B.FD.length) R.push({ t: 'Et si… ?', cam: 'etsi', si: true, h: '', p: '' });
    return R;
  }
  function conseil() {
    if (!donneesFl(etatFl().mes).recettes) { toast('La présentation a besoin des recettes : ouvrir un fichier qui les contient.'); return; }
    const X = etatFl(), retour = document.activeElement, unite = X.unite; X.unite = 'euros'; let B = donneesFl(X.mes, X.aj = {}), R = scenesConseil(B), i = 0, vb = null, anim = 0, P = null; const calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
    const z = document.createElement('div'); z.id = 'conseil'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-modal', 'true'); z.setAttribute('aria-label', 'Présentation au conseil'); z.dataset.novocab = '';
    z.innerHTML = '<div class="cs-t"><p class="cs-q"></p><h2 aria-live="polite"></h2><p class="cs-p"></p></div><div class="cs-s"><div class="cs-f"></div><div class="cs-x"></div></div><nav class="cs-n" aria-label="Scènes"><button type="button" class="cs-b" id="cs-av">Précédent</button><ol>' + R.map((r, k) => '<li><button type="button" data-sc="' + k + '">' + esc(r.t) + '</button></li>').join('') + '</ol><button type="button" class="cs-b" id="cs-ap">Suivant</button><button type="button" class="cs-b" id="cs-fin">Quitter</button></nav>';   // nosec : esc()
    document.body.append(z); [...document.body.children].forEach(e => { if (e !== z && !e.inert) { e.inert = true; e.dataset.cs = '1'; } }); document.documentElement.classList.add('en-conseil');
    const q = s => z.querySelector(s), W = () => innerWidth < 640 ? 400 : 1000;
    function dessiner() { const s = svgFl(B, W(), { nuit: true, muet: true, titres: false, id: 'cs' }); P = s.P; q('.cs-f').innerHTML = s.svg; const v = q('svg'); v.removeAttribute('width'); v.removeAttribute('height'); if (vb) v.setAttribute('viewBox', vb.join(' ')); }
    function cadrer(cle, vite) {
      const H = P.phases, S_ = q('.cs-f'), A = (S_.clientWidth || 1) / (S_.clientHeight || 1), z0 = cle === 'tout' ? [0, P.H] : cle === 'etsi' ? [H.usages[0], (H.reste || H.usages)[1]] : H[cle] || [0, P.H];
      const h = Math.max(z0[1] - z0[0] + 30, P.W / A), w = h * A, c = [(P.W - w) / 2, (z0[0] + z0[1]) / 2 - h / 2, w, h], d = vb, v = q('svg'); cancelAnimationFrame(anim);
      if (cle === 'descente') {                                                    // ouverture : le regard descend le fleuve, le titre reste à gauche
        const h = calme ? P.H + 40 : P.W < 600 ? 620 : 640, w = h * A, x = P.W / 2 - w * (P.W < 600 ? .5 : .7), t0 = performance.now(), fin = Math.max(0, P.H - h + 60), pas = t => { const k = Math.min(1, (t - t0) / 16000), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; vb = [x, -30 + (calme ? 0 : fin * e), w, h]; const s = q('.cs-f svg'); if (s) s.setAttribute('viewBox', vb.map(n => n.toFixed(2)).join(' ')); if (k < 1 && !calme) anim = requestAnimationFrame(pas); };
        pas(t0); return;
      }
      if (!d || vite || calme) { vb = c; v.setAttribute('viewBox', c.join(' ')); return; }
      const t0 = performance.now(), pas = t => { const k = Math.min(1, (t - t0) / 1500), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; vb = d.map((x, j) => x + (c[j] - x) * e); q('svg').setAttribute('viewBox', vb.map(x => x.toFixed(2)).join(' ')); if (k < 1) anim = requestAnimationFrame(pas); }; anim = requestAnimationFrame(pas);
    }
    function dire(r) { const L = r.si ? phraseFl(B, donneesFl(X.mes)) : null, h = r.si ? (Object.keys(X.aj).length ? L[1] : 'Et si une dépense augmentait ? Bouger un curseur.') : r.html ? r.h : esc(r.h), p = r.si ? '' : r.html ? r.p : esc(r.p); q('.cs-q').textContent = r.t; q('h2').innerHTML = insecables(h); q('.cs-p').innerHTML = insecables(p || ''); }   // nosec : esc()
    function montrer(k, vite) {
      const r = R[i = Math.max(0, Math.min(R.length - 1, k))]; if (!r.si && Object.keys(X.aj).length) { X.aj = {}; B = donneesFl(X.mes); dessiner(); }
      z.classList.toggle('jour', !!(r.vases || r.bouge || r.horizon)); z.classList.toggle('avec-si', !!r.si); z.classList.toggle('ouverture', i === 0); dire(r); const x = q('.cs-x'); x.innerHTML = '';
      if (r.vases) { const av = AV(), pt = K.point(LIG, av), Fo = chapUtiles(pt.chapF); x.innerHTML = '<p class="cs-l">L’eau, c’est ce qui reste dans chaque chapitre.' + (av < .995 ? ' Le trait, la part de l’année qui reste.' : '') + '</p>' + vasesHTML('v-cs', Fo, av, 'fonctionnement'); x.querySelectorAll('button').forEach(b => { b.tabIndex = -1; }); dessinerVases('v-cs', Fo, av); }   // nosec : esc()
      if (r.horizon) x.innerHTML = '<div class="rives cs-hz">' + hzDessin(r.horizon.B, r.horizon.P) + '</div>';   // nosec : montants calculés
      if (r.bouge) { const m = Math.max(...r.bouge.map(b => Math.abs(b.d))); x.innerHTML = '<ul class="cs-m">' + r.bouge.map(b => '<li><span>' + esc(b.n) + '</span><i class="' + (b.d < 0 ? 'moins' : 'plus') + '" style="--l:' + (Math.abs(b.d) / m * 100).toFixed(1) + '%"></i><b>' + (b.d > 0 ? '+' : '−') + Mf(Math.abs(b.d)) + '</b></li>').join('') + '</ul>'; }   // nosec : esc()
      if (r.si) { x.innerHTML = [B.FD[0], B.FD[1], B.FR[0]].filter(Boolean).map(curseurFl).join('') + '<button type="button" class="cs-b" id="cs-raz">Revenir au budget</button>'; const maj = () => { B = donneesFl(X.mes, X.aj); dessiner(); cadrer('etsi', true); dire(r); }; brancherCurseurs(x, maj); q('#cs-raz').addEventListener('click', () => { X.aj = {}; x.querySelectorAll('input').forEach(n => { n.value = 0; n.closest('label').querySelector('output').textContent = '0\u00a0%'; }); maj(); }); }   // nosec : esc()
      if (r.cam) cadrer(r.cam, vite);
      z.querySelectorAll('[data-sc]').forEach(b => { if (+b.dataset.sc === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); q('#cs-av').disabled = i === 0; q('#cs-ap').disabled = i === R.length - 1; if (document.activeElement === document.body || document.activeElement.disabled) z.focus({ preventScroll: true });
    }
    const touche = e => { const c = e.target, cur = c.matches && c.matches('input[type=range]'); if (e.key === 'Escape') { e.preventDefault(); quitter(); return; } if (cur && !/^Page/.test(e.key)) return; if ((e.key === ' ' || e.key === 'Enter') && c.closest && c.closest('button')) return;
      const n = { ArrowRight: i + 1, PageDown: i + 1, ' ': i + 1, Enter: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, PageUp: i - 1, ArrowUp: i - 1, Home: 0, End: R.length - 1 }[e.key]; if (n != null) { e.preventDefault(); montrer(n); } };
    const taille = () => { dessiner(); if (R[i].cam) cadrer(R[i].cam, true); else if (R[i].vases) montrer(i); }; let plein = false; const plE = () => { if (document.fullscreenElement === z) plein = true; else if (plein) quitter(); };
    function quitter() { removeEventListener('resize', taille); document.removeEventListener('keydown', touche, true); document.removeEventListener('fullscreenchange', plE); cancelAnimationFrame(anim); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); z.remove(); document.querySelectorAll('[data-cs]').forEach(e => { e.inert = false; delete e.dataset.cs; }); document.documentElement.classList.remove('en-conseil'); X.aj = {}; X.unite = unite; dessinerFl(); const b = $('#fl-conseil'); if (b) b.focus(); else if (retour) retour.focus(); }
    addEventListener('resize', taille); document.addEventListener('keydown', touche, true); document.addEventListener('fullscreenchange', plE);
    q('#cs-av').addEventListener('click', () => montrer(i - 1)); q('#cs-ap').addEventListener('click', () => montrer(i + 1)); q('#cs-fin').addEventListener('click', quitter); z.querySelectorAll('[data-sc]').forEach(b => b.addEventListener('click', () => montrer(+b.dataset.sc)));
    dessiner(); montrer(0, true); z.tabIndex = -1; z.focus({ preventScroll: true }); try { if (z.requestFullscreen) z.requestFullscreen().catch(() => { /* refusé : la présentation occupe la fenêtre */ }); } catch (e) { /* idem */ }
  }
