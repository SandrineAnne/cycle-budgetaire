  /* ==========================================================================
     VÉRIFIER L'IMPORT (RG-86) : d'abord la preuve, ensuite les réglages.
     Les totaux sont montrés avant d'importer ; les lignes écartées restent consultables ; tout réglage est modifiable.
     ========================================================================== */
  const TAB = window.Tableur;
  /* direct : ouvrir sans rien demander quand tout est prouvé (RG-120) */
  function verifierImport(feuilles, nomFichier, direct, reprise) {
    const L0 = feuilles, SP = feuilles.filter(F => F.source).map(F => F.source), V = SP.map(s => s.preuve), som = k => V.reduce((n, p) => n + p[k], 0);
    // RG-117 : la preuve des PDF lus ; il suffit d'un PDF sans preuve pour que l'ensemble n'en ait pas
    const infos = SP.length ? { nom: (SP.find(s => s.nom) || {}).nom, siren: new Set(SP.map(s => s.siren)).size === 1 ? SP[0].siren : null, vote: SP.some(s => s.vote === false) ? false : true, tous: SP.length === feuilles.length, preuve: V.every(Boolean) ? { chapitres: som('chapitres'), justes: som('justes'), totaux: som('totaux'), totauxJustes: som('totauxJustes'), ecarts: [].concat(...V.map(p => p.ecarts)) } : null } : null;
    const partage = feuilles.find(F => F.nom === 'Lignes') && feuilles.some(F => /^Clés d.imputation$/.test(F.nom)); if (partage) feuilles = feuilles.filter(F => F.nom === 'Lignes');   // classeur « à partager » : ses feuilles répètent les mêmes montants
    const A = TAB.preparer(feuilles, C, { fichier: nomFichier }), modeles = lire('modeles', {}); let modele = null;
    A.forEach(a => a.blocs.forEach(b => { b.sig = TAB.sig(b); const m = modeles[b.sig]; if (m && m.v === 2 && m.n === b.titres.length) { if (m.main) { b.map = Object.assign({}, m.map2); b.manuel = true; } if (m.facteur) b.facteur = m.facteur; modele = modele || m; } }));
    // le nom : d'abord ce que dit le fichier, rapproché de ce qui est connu ; « sur » autorise l'ouverture directe
    const lu = TAB.nomPropre((infos && infos.nom) || TAB.nommer(A)) || TAB.nommerDessus(feuilles), ici = EX && !EX.demo && EX.collectivite, pareilNom = (a, b) => !!a && !!b && DOS.nomNet(a) === DOS.nomNet(b);
    const [nom0, nomSur] = lu && modele && modele.lu === lu ? [modele.nom, true] : pareilNom(lu, ici) ? [ici, true] : pareilNom(lu, OFF && OFF.nom) ? [OFF.nom, true] : lu ? [lu, !OFF || !!ici] : ici ? [ici, !!modele && modele.nom === ici] : OFF ? [OFF.nom, true] : [(modele && modele.nom) || '', false];
    const choix = { nom: nom0, annee: null, date: null, reg: modele && modele.reg };
    const t = tiroir('Ce que contient le fichier', '<div data-novocab><div id="g-verdict" role="status"></div><div id="g-choix"></div>' +
      '<div class="gimp-grille" id="g-qui"><div><label for="g-nom">Nom de la collectivité ou du budget</label>' + champColl('g-nom', 'ex. Commune de …') + '</div><label>Année du budget<input type="number" id="g-annee" min="2000" max="2100"></label></div><div id="g-preuve"></div>' +
      '<div class="gimp-grille"><label>Date des chiffres<input type="date" id="g-date"></label></div>' +
      '<p class="cell-small" id="g-dit-date"></p>' + (EX && !EX.demo ? '<p class="cell-small">À l’écran : <b>' + esc(quelBudget(EX)) + '</b>. Même nom et même année : il est mis à jour, ses saisies restent. Sinon, un autre budget s’ouvre à part.</p>' : '') +
      '<p class="g-actions"><button class="btn pri" id="g-go">Ouvrir ce budget</button> <button class="btn" id="g-plus">Ajouter un autre fichier</button> <button class="btn" id="g-aide">Ce n’est pas ça</button></p><p class="cell-small">Le fichier d’origine ne change pas, et rien ne part sur internet. Une erreur se corrige : rouvrir un fichier garde les saisies.</p>' +
      (feuilles.length > 1 ? '<details class="g-det" id="g-feuilles"><summary>Feuilles du classeur</summary><div id="g-lf"></div></details>' : '') +
      '<details class="g-det" id="g-colonnes"><summary>Colonnes reconnues</summary><div id="g-lc"></div></details>' +
      '<details class="g-det"><summary>Premières lignes, comme elles seront importées</summary><div id="g-apercu"></div></details>' +
      '<details class="g-det" id="g-ecartees"><summary id="g-tec">Lignes écartées</summary><div id="g-lec"></div></details>' +
      '<details class="g-det"><summary>Regroupement à l’écran</summary><fieldset class="gimp"><legend>Les filtres au-dessus des tableaux</legend><label><input type="radio" name="g-reg" value="fonction"> un par <b>fonction</b> (enseignement, voirie…)</label><label><input type="radio" name="g-reg" value="service"> un par <b>service ou opération</b></label><label><input type="radio" name="g-reg" value="aucun"> <b>aucun</b> : tout le budget</label></fieldset></details></div>');
    const q = s => t.querySelector(s), euros = v => E(Math.round(v * 100));
    const LAB = { compte: 'Compte', chapitre: 'Chapitre', libelle: 'Libellé', fonction: 'Fonction', section: 'Section', sens: 'Dépense ou recette', ordre: 'Réel ou ordre', service: 'Service ou opération', bp: 'Budget voté au départ (BP)', dm: 'Décisions modificatives', rp: 'Restes à réaliser repris', vo: 'Total voté', en: 'Engagé', re: 'Payé ou encaissé (réalisé)', pr: 'Proposition pour l’année suivante', r1: 'Réalisé de l’année précédente' };
    const pris = () => [].concat(...A.filter(a => a.prendre).map(a => a.blocs)), groupes = () => { const G = new Map(); pris().forEach(b => { if (!G.has(b.sig)) G.set(b.sig, []); G.get(b.sig).push(b); }); return [...G.values()]; };
    let dernier = null; q('#g-nom').value = choix.nom; q('#g-nom').required = true; brancherColl('g-nom', c => { choix.coll = c; q('#g-nom').value = c.nom; q('#g-nom').removeAttribute('aria-invalid'); calculer(); }, null, true);
    const siren = nom => choix.coll && choix.coll.nom === nom ? choix.coll.siren : infos && infos.siren;
    function colonnes() {
      const G = groupes();
      q('#g-lc').innerHTML = G.map((g, k) => { const b = g[0]; return '<fieldset class="gimp"><legend>' + (G.length > 1 || b.part ? esc([g.map(x => x.feuille).filter((x, i, l) => x && l.indexOf(x) === i).join(', '), b.part].filter(Boolean).join(', ') || 'Tableau ' + (k + 1)) : 'Titres lus ' + (b.entete < 0 ? 'nulle part : à désigner' : 'à la ligne ' + (b.entete + 1))) + '</legend><div class="gimp-grille">' +   // nosec : textes échappés par esc()
        Object.keys(LAB).map(c => '<label>' + LAB[c] + '<select data-g="' + k + '" data-ch="' + c + '"><option value="">aucune</option>' + b.titres.map((h, j) => h || b.map[c] === j ? '<option value="' + j + '"' + (b.map[c] === j ? ' selected' : '') + '>' + esc((h || 'Colonne ' + TAB.lettre(j)).slice(0, 44)) + '</option>' : '').join('') + '</select></label>').join('') +
        '<label>Unité des montants<select data-g="' + k + '" data-u="1">' + [[1, 'euros'], [1000, 'milliers d’euros'], [1000000, 'millions d’euros']].map(u => '<option value="' + u[0] + '"' + (b.facteur === u[0] ? ' selected' : '') + '>' + u[1] + '</option>').join('') + '</select></label></div></fieldset>'; }).join('');
      q('#g-lc').querySelectorAll('select').forEach(sl => sl.addEventListener('change', () => { groupes()[+sl.dataset.g].forEach(b => { b.manuel = true; if (sl.dataset.u) { b.facteur = +sl.value; b.lu = null; } else { b.map = Object.assign({}, b.map); if (sl.value === '') delete b.map[sl.dataset.ch]; else { Object.keys(b.map).forEach(c => { if (c[0] !== '$' && b.map[c] === +sl.value) delete b.map[c]; }); b.map[sl.dataset.ch] = +sl.value; } } }); colonnes(); calculer(); }));
    }
    function listeFeuilles() {
      const z = q('#g-lf'); if (!z) return;
      z.innerHTML = A.map((a, k) => '<label class="g-feuille"><input type="checkbox" value="' + k + '"' + (a.prendre ? ' checked' : '') + (a.blocs.length ? '' : ' disabled') + '> <b>' + esc(a.nom || 'Feuille ' + (k + 1)) + '</b> <span class="cell-small">' + (a.prendre ? a.nb + ' lignes' : esc(a.raison || 'non prise')) + '</span></label>').join('');   // nosec : textes échappés par esc()
      z.querySelectorAll('input').forEach(c => c.addEventListener('change', () => { const a = A[+c.value]; a.prendre = c.checked; if (!c.checked) a.raison = 'retirée'; listeFeuilles(); colonnes(); calculer(); }));
    }
    /* plusieurs budgets, années ou documents dans le fichier : le choix vient en premier (RG-99) */
    const DIT = { an: ['Année', 'années'], budget: ['Budget', 'budgets'], doc: ['Document', 'documents'] };
    function choisir() {
      const X = TAB.choixDe(A), z = q('#g-choix'); if (!X) { z.innerHTML = ''; return; }
      z.innerHTML = '<div class="g-choix"><p><b>Ce fichier contient ' + X.map(x => x.options.length + ' ' + DIT[x.id][1]).join(' et ') + '.</b> Choisir ce qui s’ouvre :</p><div class="gimp-grille">' + X.map(x => '<label>' + DIT[x.id][0] + '<select data-id="' + x.id + '">' + x.options.sort((a, b) => a.v < b.v ? 1 : -1).sort((a, b) => x.id === 'an' ? 0 : a.v < b.v ? -1 : 1).map(o => '<option value="' + esc(o.v) + '"' + (o.v === x.choisi ? ' selected' : '') + '>' + esc(o.v.slice(0, 60)) + ' (' + o.n + ' lignes)</option>').join('') + '</select></label>').join('') + '</div></div>';   // nosec : textes échappés par esc()
      z.querySelectorAll('select').forEach(s => s.addEventListener('change', () => { const avant = TAB.nomPropre(TAB.nommer(A)), n = q('#g-nom'); TAB.choisir(A, s.dataset.id, s.value); choix.annee = null; if (n.value.trim() === avant) n.value = TAB.nomPropre(TAB.nommer(A)); const id = s.dataset.id; choisir(); colonnes(); calculer(); const f = q('#g-choix select[data-id="' + id + '"]'); if (f) f.focus(); }));
    }
    function calculer() {
      const z = q('#g-preuve'), go = q('#g-go');
      try {
        const reg = (q('input[name="g-reg"]:checked') || {}).value || 'aucun', ex = TAB.importer(A, C, { plan: PLAN, annee: choix.annee, regroupement: reg, nom: q('#g-nom').value.trim(), fichier: nomFichier, date: choix.date || undefined });
        if (!ex.lignes.length) throw new Error('Aucune ligne de budget reconnue. Vérifier les colonnes ci-dessous.');
        dernier = { ex, reg }; if (!choix.annee) q('#g-annee').value = ex.N; if (!choix.date) q('#g-date').value = ex.dateDevinee ? '' : ex.dateArrete;
        q('#g-dit-date').textContent = (ex.anneeSupposee && !choix.annee ? 'Le fichier ne dit pas son année : ' + ex.N + ' est supposée, à vérifier. ' : '') + (ex.dateDevinee && !choix.date ? 'Le fichier ne dit pas de quand datent les chiffres. L’indiquer : l’estimation de fin d’année en dépend.' : '');
        const b = pris(), a = k => b.some(x => x.map[k] != null), col = [[a('vo') || a('bp') ? 'vo' : null, 'Voté'], [a('en') ? 'en' : null, 'Engagé'], [a('re') ? 're' : null, 'Réalisé'], [!a('vo') && !a('bp') && a('pr') ? 'pr' : null, 'Proposé']].filter(c => c[0]), som = (s, e, k) => ex.lignes.reduce((n, l) => n + (l.sens === s && l.sec === e ? l[k] || 0 : 0), 0);
        const R = [['D', 'fonctionnement', 'Dépenses de fonctionnement'], ['R', 'fonctionnement', 'Recettes de fonctionnement'], ['D', 'investissement', 'Dépenses d’investissement'], ['R', 'investissement', 'Recettes d’investissement']].filter(([s, e]) => ex.lignes.some(l => l.sens === s && l.sec === e));
        // PDF : la maquette imprimée porte sa preuve, chapitre par chapitre et total par total
        const Pv = infos && infos.preuve, bon = Pv && infos.tous && Pv.chapitres > 0 && Pv.justes === Pv.chapitres && Pv.totaux > 0 && Pv.totauxJustes === Pv.totaux && !b_manuel();
        let av = ex.avertissements || []; if (bon) av = av.filter(x => !/^Le voté ne s’équilibre pas/.test(x));
        const eq = ex.equilibre && (ex.equilibre.length === 1 ? euros(ex.equilibre[0]) + ' au total' : euros(ex.equilibre[0]) + ' en fonctionnement' + (ex.equilibre[1] ? ', ' + euros(ex.equilibre[1]) + ' en investissement' : ''));
        const manque = av.find(x => /^Aucune (?:recette|dépense)/.test(x)), seul = av.some(x => /^Aucune (?:recette|dépense)/.test(x)) && !partage;
        z.innerHTML = '<p class="g-titre"><b>' + ex.lignes.length + ' lignes</b> reconnues dans « ' + esc(nomFichier) + ' »</p>' +   // nosec : nombres, et textes échappés par esc()
          (partage ? '<div class="warnbox"><b>Ce classeur a été fait pour être lu.</b> Les propositions, les ajustements et les dépenses notées n’en reviendront pas. Pour tout reprendre, ouvrir le classeur fait avec « Enregistrer ».</div>' : '') +
          (av.length ? '<div class="warnbox" role="alert"><b>À savoir avant d’ouvrir</b><ul>' + av.map(x => '<li>' + esc(x) + '.</li>').join('') + '</ul></div>' : '') +
          (bon ? '<div class="ok"><b>Le PDF est relu en entier.</b> ' + Pv.justes + ' sommes de chapitres et ' + Pv.totaux + ' totaux imprimés sont retrouvés au centime.' + (ex.equilibre ? '' : ' Le budget imprimé n’a pas le même total en dépenses et en recettes : c’est lui qui le dit.') + '</div>' : Pv && Pv.ecarts.length ? '<div class="warnbox" role="alert"><b>Le PDF n’est pas relu en entier.</b><ul>' + Pv.ecarts.slice(0, 6).map(e => '<li>' + (e.S === 'D' ? 'Dépenses' : 'Recettes') + (e.sec[0] === 'f' ? ' de fonctionnement' : ' d’investissement') + (e.ch ? ', chapitre ' + esc(e.ch) : '') + ' : ' + euros(e.articles) + ' lus, ' + euros(e.chapitre) + ' imprimés.</li>').join('') + '</ul></div>' : infos && !Pv ? '<div class="warnbox" role="alert"><b>Ce PDF n’est pas la maquette officielle.</b> Ses colonnes sont lues d’après leur place dans la page. Comparer les totaux ci-dessous à ceux du document.</div>' : '') +
          (infos && infos.vote === false ? '<p class="cell-small">La colonne « Vote » du PDF est vide : ce sont les propositions qui sont reprises.</p>' : '') +
          (eq ? '<div class="ok"><b>Dépenses et recettes votées sont égales' + (ex.equilibreEcart > .01 ? ', à ' + euros(Math.max(1, ex.equilibreEcart)) + ' près' : '') + '</b> : ' + eq + ', opérations d’ordre et reports compris. Un budget se vote ainsi : c’est le signe que toutes ses lignes sont lues, une seule fois.</div>' : '') +
          (ex.controle ? '<div class="ok"><b>' + esc(ex.controle) + '.</b> ' + (ex.complet ? 'Chaque ligne importée est comprise dans l’un d’eux.' : 'Ils ne couvrent pas toutes les lignes : comparer aussi les montants ci-dessous.') + '</div>' : ex.totauxVus || eq || infos ? '' : '<div class="g-compare">Ce fichier n’a pas de total. <b>Comparer ces montants</b> à ceux du budget voté ou du logiciel :</div>') +
          '<table class="simple g-totaux"><thead><tr><th scope="col">Opérations réelles</th>' + col.map(c => '<th scope="col">' + c[1] + '</th>').join('') + '</tr></thead><tbody>' + R.map(([s, e, lib]) => '<tr><th scope="row">' + lib + '</th>' + col.map(c => '<td>' + euros(som(s, e, c[0])) + '</td>').join('') + '</tr>').join('') + '</tbody></table>' +
          (ex.notes && ex.notes.length ? '<p class="cell-small">' + esc(ex.notes.join('. ')) + '.</p>' : '');
        const X = TAB.choixDe(A), nomOk = !!q('#g-nom').value.trim(), prouve = bon || (!infos || Pv && Pv.justes === Pv.chapitres && Pv.totauxJustes === Pv.totaux) && (!!eq || !!ex.controle && !!ex.complet), dit = X ? ['Une question d’abord.', 'Le fichier contient plusieurs choses : dire laquelle ouvrir.'] : av.length && manque ? [/recette/.test(manque) ? 'Il manque les recettes.' : 'Il manque les dépenses.', 'Ajouter l’autre fichier, ou ouvrir quand même : il pourra s’ajouter plus tard.'] : av.length ? ['Presque.', 'Un point est à regarder avant d’ouvrir.'] : !nomOk ? [(prouve ? 'Tout est lu. ' : '') + 'À qui est ce budget ?', prouve ? 'Écrire le nom de la collectivité, puis ouvrir.' : 'Écrire le nom de la collectivité. Puis vérifier les totaux ci-dessous.'] : prouve ? ['Tout est lu.', 'Rien d’autre à faire : ouvrir.'] : ['Est-ce bien ce budget ?', 'Si ces totaux sont ceux du document, tout est lu.'];
        q('#g-verdict').innerHTML = '<h3>' + dit[0] + '</h3><p>' + dit[1] + '</p>'; dernier.sur = prouve && !X && !av.length && nomOk && nomSur && !(ex.anneeSupposee && !choix.annee) && !partage && ex.lignes.length > 2;   // nosec : textes fixes
        const M = {}; ex.ecartees.forEach(e => { M[e.motif] = (M[e.motif] || 0) + 1; });
        q('#g-tec').textContent = ex.ecartees.length ? 'Lignes écartées des tableaux : ' + Object.entries(M).map(([k, v]) => v + ' ' + (/^opération d’ordre/.test(k) ? 'd’ordre ou de report, gardée' + (v > 1 ? 's' : '') + ' pour l’équilibre' : k)).join(', ') : 'Aucune ligne écartée';
        const mt = e => { const v = e.v || [], x = v[2] != null ? v[2] : v[0] != null ? (v[0] || 0) + (v[1] || 0) : v[4] != null ? v[4] : v[3]; return x == null ? '' : euros(x); };
        q('#g-lec').innerHTML = ex.ecartees.length ? '<div class="wrap g-defile"><table class="t"><thead><tr><th class="l">Ligne</th><th class="l">Texte</th><th class="l">Pourquoi</th><th>Montant</th></tr></thead><tbody>' + ex.ecartees.slice(0, 300).map(e => '<tr><td class="l">' + esc((e.feuille && feuilles.length > 1 ? e.feuille + ', ' : '') + e.rang) + '</td><td class="l">' + esc(String(e.texte || '').slice(0, 60)) + '</td><td class="l">' + esc(e.motif) + '</td><td class="num">' + mt(e) + '</td></tr>').join('') + '</tbody></table></div>' : '<p>Toutes les lignes chiffrées sont reprises.</p>';   // nosec : textes échappés par esc()
        q('#g-apercu').innerHTML = '<div class="wrap g-defile"><table class="t"><thead><tr><th class="l">Sens</th><th class="l">Chapitre</th><th class="l">Compte</th><th class="l">Libellé</th>' + col.map(c => '<th>' + c[1] + '</th>').join('') + '</tr></thead><tbody>' + ex.lignes.slice(0, 40).map(l => '<tr><td class="l">' + (l.sens === 'D' ? 'Dépense' : 'Recette') + (l.sec[0] === 'f' ? ', fonct.' : ', invest.') + '</td><td class="l">' + esc(l.pol) + '</td><td class="l">' + esc(l.nat) + '</td><td class="l">' + esc(l.acL.slice(0, 50)) + '</td>' + col.map(c => '<td class="num">' + euros(l[c[0]] || 0) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';   // nosec : textes échappés par esc()
        go.disabled = false; go.textContent = av.length ? 'Ouvrir quand même' : 'Ouvrir ce budget'; go.classList.toggle('pri', !manque); q('#g-plus').classList.toggle('pri', !!manque);
      } catch (e) { dernier = null; q('#g-verdict').innerHTML = '<h3>Le tableau est lu, pas ses colonnes.</h3><p>Dire laquelle contient les comptes et laquelle contient les montants. Ou choisir « Ce n’est pas ça » : d’autres façons de faire sont proposées.</p>'; z.innerHTML = '<div class="err" role="alert"><b>' + esc(e.message) + '</b></div>'; go.disabled = true; q('#g-colonnes').open = true; }   // nosec : message échappé
    }
    const regDef = choix.reg || (pris().some(b => b.map.fonction != null) ? 'fonction' : pris().some(b => b.map.service != null) ? 'service' : 'aucun'); q('input[name="g-reg"][value="' + regDef + '"]').checked = true;
    t.querySelectorAll('input[name="g-reg"]').forEach(x => x.addEventListener('change', calculer));
    q('#g-annee').addEventListener('change', () => { const v = +q('#g-annee').value; choix.annee = v >= 2000 && v <= 2100 ? v : null; calculer(); }); q('#g-date').addEventListener('change', () => { choix.date = q('#g-date').value || null; calculer(); });
    q('#g-aide').addEventListener('click', () => aiderFichier(null, nomFichier));
    q('#g-plus').addEventListener('click', () => choisirFichiers(async L => { const G = await lireTout(L); if (!G) return; const nomme = (F, n) => F.map(x => Object.assign({}, x, { nom: [n.replace(/\.\w+$/, ''), x.nom].filter(Boolean).join(', ') })); verifierImport(nomme(feuilles, feuilles.length > 1 ? '' : nomFichier).concat(...G.map(g => nomme(g.feuilles, g.nom))), [nomFichier].concat(G.map(g => g.nom)).join(' et ')); }));
    q('#g-go').addEventListener('click', () => {
      calculer(); if (!dernier) return; const nom = q('#g-nom').value.trim(), champ = q('#g-nom');
      if (!nom) { champ.setAttribute('aria-invalid', 'true'); champ.focus(); toast('Donner un nom à ce budget : il évite de mélanger deux collectivités.'); return; }
      apprendre(nom); dernier.ex.collectivite = nom; dernier.ex.siren = siren(nom) || undefined; ouvrirLu(dernier.ex, dernier.reg, nom, nomFichier, L0, false, reprise);
    });
    function apprendre(nom) { const md = lire('modeles', {}); pris().forEach(b => { md[b.sig] = { v: 2, main: !!b.manuel, map2: b.map, n: b.titres.length, facteur: b.facteur, reg: dernier.reg, nom, lu, le: new Date().toLocaleDateString('fr-FR') }; }); ecrire('modeles', md); }
    function b_manuel() { return pris().some(b => b.manuel); }
    choisir(); listeFeuilles(); colonnes(); calculer(); { let vide = !q('#g-nom').value.trim(); q('#g-nom').addEventListener('input', () => { const v = !q('#g-nom').value.trim(); if (v !== vide) { vide = v; calculer(); } }); }   // pendant la frappe, jamais au moment du clic : le bouton ne doit pas bouger sous la souris
    if (!q('#g-nom').value && !TAB.choixDe(A)) q('#g-nom').focus();
    // tout est prouvé : le budget s'ouvre seul, et l'écran le dit
    if (direct && dernier && dernier.sur) { const nom = q('#g-nom').value.trim(); dernier.ex.collectivite = nom; dernier.ex.siren = siren(nom) || undefined; apprendre(nom); fermer(); ouvrirLu(dernier.ex, dernier.reg, nom, nomFichier, L0, true); }
  }

  /* ==========================================================================
     LE GESTE (RG-120 à RG-123) : déposer n'importe où, coller, plusieurs fichiers à la fois ; et toujours une suite possible
     ========================================================================== */
  function choisirFichiers(suite) { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.onchange = () => { const L = [...i.files]; if (L.length) suite(L); }; i.click(); }
  let ATT = 0; const attendre = txt => { ATT = 1; setTimeout(() => { if (!ATT) return; let z = $('#lecture'); if (!z) { z = document.createElement('div'); z.id = 'lecture'; z.setAttribute('role', 'status'); document.body.append(z); } z.textContent = txt; }, 250); }, finAttente = () => { ATT = 0; const z = $('#lecture'); if (z) z.remove(); };
  /* lit chaque fichier ; ce qui ne se lit pas est dit, le reste continue */
  async function lireTout(fichiers) {
    const G = [], KO = [];
    for (const f of fichiers) { try {
      if (f.size > 60 * 1024 * 1024) throw new Error('Fichier trop volumineux (plus de 60 Mo).'); attendre('Lecture de « ' + f.name + ' »…');
      const F = await TAB.lireClasseur(await f.arrayBuffer(), f.name, C, false, (n, m) => attendre('Lecture de « ' + f.name + ' » : page ' + n + ' sur ' + m)); G.push({ nom: f.name, feuilles: F }); } catch (e) { KO.push([f.name, e]); } }
    finAttente(); if (!G.length) { aiderFichier(KO[0][1], KO[0][0]); return null; } if (KO.length) toast('« ' + KO[0][0] + ' » n’a pas été lu : ' + KO[0][1].message); return G;
  }
  async function importerFichiers(L) {
    L = [...L].filter(f => f && (f.size || f.type)); if (!L.length) return;
    if (L.length === 1) { importer(L[0]); return; } const saut = L.find(f => /\.json$/i.test(f.name)); if (saut) { importer(saut); return; }
    const G = await lireTout(L); if (!G) return; if (G.length === 1) { ouvrirFeuilles(G[0].feuilles, G[0].nom); return; }
    const rep = G.find(g => DOS.lireReprise(g.feuilles)); if (rep) { ouvrirFeuilles(rep.feuilles, rep.nom); toast('Un classeur enregistré était dans la sélection : il est rouvert seul.'); return; }
    const bal = G.filter(g => C.estBalanceDGFiP(g.feuilles[0].lignes[0])), au = G.filter(g => !bal.includes(g)); if (!au.length) { ouvrirFeuilles(G[0].feuilles, G[0].nom); return; }
    verifierImport([].concat(...au.map(g => g.feuilles.map(F => Object.assign({}, F, { nom: [g.nom.replace(/\.\w+$/, ''), F.nom].filter(Boolean).join(', ') })))), au.map(g => g.nom).join(' et '), !bal.length); if (bal.length) toast('La balance s’ajoutera une fois ce budget ouvert : la déposer à ce moment-là.');
  }
  /* après lecture : ouvrir, dire ce qui a été fait, permettre de revenir en arrière */
  function ouvrirLu(ex, reg, nom, fichier, feuilles, seul, reprise) {
    const D0 = dossiers(), avant = { o: EX && !EX.demo ? JSON.stringify(objetSauvegarde()) : null, off: OFF, D0, garde: D0.map(d => [d.id, lire('d:' + d.id, null)]), d: lire('derniereSauvegarde', null), m: lire('modifie', false) };
    const finir = (x, plus) => { try { finirImport(x, reg, nom, fichier, () => bandeau(x, fichier, feuilles, avant, seul, plus)); } catch (e) { toast(e.message); } };
    // la suite d'un budget déjà ouvert : les recettes après les dépenses, ou l'exécution après le voté
    if (reprise && EX) { DEMANDE = 'meme'; finir(ex); return; }                 // « Voir ce qui est lu », puis un nom ou une colonne corrigés : c'est le même budget
    const st = EX && !EX.demo && !EX.sansBudget ? lire('extraction', null) : null; if (!st || !st.lignes || st.N !== ex.N || DOS.relation(EX, ex) !== 'meme') { finir(ex); return; }
    const cotes = x => new Set(x.lignes.map(l => l.sens + l.sec[0])), vote = x => x.lignes.some(l => l.vo || l.bp), exec = x => x.lignes.some(l => l.en || l.re), COTE = { Df: 'dépenses de fonctionnement', Di: 'dépenses d’investissement', Rf: 'recettes de fonctionnement', Ri: 'recettes d’investissement' };
    const autre = ![...cotes(ex)].some(c => cotes(st).has(c)), suite = !autre && vote(st) && !vote(ex) && exec(ex); if (!autre && !suite) { finir(ex); return; }
    const dit = s => { const L = ['Df', 'Rf', 'Di', 'Ri'].filter(c => s.has(c)).map(c => COTE[c]); return L.length > 1 ? L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1] : L[0]; };
    const t = tiroir('Ce fichier complète le budget ouvert', '<p>À l’écran : ' + (suite ? 'les montants votés' : dit(cotes(st))) + '.<br>Dans le fichier : ' + (suite ? 'ce qui est engagé, payé ou encaissé, sans les montants votés' : dit(cotes(ex))) + '.</p><p class="actes"><button type="button" class="btn pri" id="cp-oui">Les réunir</button> <button type="button" class="btn" id="cp-non">Remplacer par ce fichier</button></p><p class="cell-small">Les saisies déjà faites restent dans les deux cas.</p>');
    t.querySelector('#cp-oui').addEventListener('click', () => {
      let plus, lignes; if (suite) { const m = C.verserExecution(st, ex); lignes = m.lignes; plus = m.servies + ' ligne(s) complétée(s)' + (m.seules ? ', ' + m.seules + ' sans montant voté en face' : '') + '.'; } else { lignes = st.lignes.concat(ex.lignes); plus = 'Les deux fichiers sont réunis.'; }
      const x = Object.assign({}, ex, { lignes, avertissements: (st.avertissements || []).concat(ex.avertissements || []).filter(a => !/^Aucune /.test(a) && !/ne s’équilibre pas/.test(a)), equilibre: null, tete: ex.tete, entete: st.entete, siren: st.siren || ex.siren, nomFichier: [st.nomFichier, ex.nomFichier].filter(Boolean).join(' et ') }); if (!suite && ex.dateDevinee && st.dateArrete) Object.assign(x, { dateArrete: st.dateArrete, dateDevinee: st.dateDevinee, dateSource: st.dateSource });
      DEMANDE = true; finir(x, plus); });
    t.querySelector('#cp-non').addEventListener('click', () => { DEMANDE = true; finir(ex); });
  }
  function annulerOuverture(a) {
    const vus = new Set(a.D0.map(d => d.id)); dossiers().forEach(d => { if (!vus.has(d.id)) oublier('d:' + d.id); }); a.garde.forEach(([id, o]) => { if (o && !lire('d:' + id, null)) ecrire('d:' + id, o); }); ecrire('dossiers', a.D0);
    DEMANDE = null; viderActif(); MIS = null; if (a.o) { restaurer(a.o); ecrire('derniereSauvegarde', a.d); ecrire('modifie', a.m); majEtatSauvegarde(); } else if (a.off) { retenir(a.off); aller('reperes'); } else ecranPlongee(); toast('Ouverture annulée. Rien n’a changé.');
  }
  function bandeau(ex, fichier, feuilles, avant, seul, plus) {
    const cotes = new Set(ex.lignes.map(l => l.sens)), manque = !cotes.has('R') ? 'les recettes' : !cotes.has('D') ? 'les dépenses' : '', exec = ex.lignes.some(l => l.re || l.en);
    const z = document.createElement('div'); z.id = 'bande'; z.setAttribute('role', 'status'); z.dataset.novocab = '';
    z.innerHTML = '<div><p><b>C’est ouvert : ' + esc(quelBudget(EX)) + '.</b> ' + nf0.format(ex.lignes.length) + ' lignes' + (seul ? ', et les totaux sont retrouvés' : '') + '. ' + esc(plus || '') + '</p>' + (manque ? '<p>Il manque ' + manque + '. Déposer le fichier ici, il s’ajoutera.</p>' : !exec ? '<p>Ce fichier dit ce qui est voté. Pour savoir ce qui reste, déposer ici l’export avec l’engagé ou le payé : il s’ajoutera.</p>' : '') + (MISB ? '<p>« ' + esc(MISB) + ' » reste gardé sur ce poste.</p>' : '') + '<p id="bd-qui" hidden></p></div><div class="bd-b"><button type="button" class="btn" id="bd-voir">Voir ce qui est lu</button><button type="button" class="btn" id="bd-non">Annuler</button><button type="button" class="btn" id="bd-ok">Fermer</button></div>';   // nosec : nombres, et textes échappés par esc()
    const v = $('#bande'); if (v) v.remove(); document.body.append(z); $('#toast').classList.remove('on'); const N = EX.N, nom = EX.collectivite, ici = () => EX && EX.N === N && EX.collectivite === nom;
    z.querySelector('#bd-ok').addEventListener('click', () => z.remove()); z.querySelector('#bd-voir').addEventListener('click', () => { z.remove(); verifierImport(feuilles, fichier, false, true); });
    z.querySelector('#bd-non').addEventListener('click', () => { z.remove(); annulerOuverture(avant); });
    // la bande s'efface d'elle-même quand le travail commence
    const fin = e => { if (!z.isConnected) document.removeEventListener('change', fin, true); else if (!z.contains(e.target) && !e.target.closest('.tiroir')) { z.remove(); document.removeEventListener('change', fin, true); } }; document.addEventListener('change', fin, true);
    reconnaitre(ex, z.querySelector('#bd-qui'), ici);
  }
  /* RG-122 : la collectivité se reconnaît à son numéro SIREN, ou à son nom s'il est unique ; ses comptes officiels s'ajoutent.
     Un budget annexe porte le même SIREN que la commune : le nom, l'en-tête et l'ordre de grandeur doivent aussi concorder. */
  async function reconnaitre(ex, zone, ici) {
    if (OFF || ex.demo || ex.sansBudget) return; const T = ex.entete || {}, siren = String(ex.siren || T.siret || '').replace(/\D/g, '').slice(0, 9);
    if (T.annexe || T.siretBudget && T.siret && T.siretBudget !== T.siret || /annexe|\beaux?\b|assainiss|spanc|lotissement|transport|camping|cuisine|parking|pompes|cimeti|chaufferie|ccas|\bcias\b|caisse des|[eé]cole|r[eé]gie|zone|\bza\b|\bzac?\b|ordures|d[eé]chets|port\b|tourisme|immobilier|photovolt/i.test(ex.collectivite || '')) return;
    try {
      await ouvrirIndex(); let c = siren.length === 9 ? INDEX.liste.find(x => x.siren === siren) : null;
      if (!c) { const n = DOS.nomNet((ex.collectivite || '').replace(/\s*[-–,(].*$/, '')), M = n.length > 2 ? INDEX.liste.filter(x => DOS.nomNet(x.nom) === n) : []; if (M.length === 1) c = M[0]; }
      if (!c || OFF || !ici()) return; const o = await comptesDe(c); if (OFF || !ici()) return;
      const som = (L, k) => ['D', 'R'].map(s => L.reduce((t, l) => t + (l.sens === s && l.sec[0] === 'f' ? k(l) || 0 : 0), 0)), a = som(ex.lignes, l => l.vo || l.re), b = som(OF.enExtraction(o, C, PLAN).lignes, l => l.re), k = a[0] && b[0] ? a[0] / b[0] : a[1] && b[1] ? a[1] / b[1] : 0; if (!(k > .5 && k < 2)) return;
      retenir(o); const n = joindreOfficiel(EX); if (n) { stocker(EX); charger(EX, REG); } else enteteClair();
      if (zone.isConnected) { zone.hidden = false; zone.textContent = c.nom + ' (' + nomDep(c.dep) + ') est reconnue : ses comptes officiels ' + OFF.an + ' sont là' + (n ? ', en face de chaque ligne' : '') + '.'; }
    } catch (e) { /* hors ligne ou absente de l'index : le budget reste ouvert, simplement sans comptes officiels */ }
  }
  /* RG-123 : un fichier qui ne se lit pas n'est jamais une impasse */
  const MESSAGE = N => 'Bonjour,\n\nPour suivre notre budget, nous avons besoin d’un export en Excel ou en CSV, avec une ligne par article.\n\nLes colonnes utiles :\n- le chapitre et l’article (le compte) ;\n- le libellé ;\n- le voté ' + N + ' (budget et décisions modificatives) ;\n- l’engagé ;\n- le mandaté et le titré.\n\nDépenses et recettes, fonctionnement et investissement, si possible dans le même fichier.\n\nOù se trouve cet export dans le logiciel ? Merci d’avance.';
  function aiderFichier(e, nom, coll) {
    const N = EX ? EX.N : new Date().getFullYear(), A = { image: 'S’il s’agit d’un tableau imprimé, demander le fichier d’origine à la personne qui l’a fait.', 'pdf-image': 'Demander le PDF d’origine à la personne qui a imprimé le budget. Ou l’export du logiciel.', 'pdf-verrou': 'L’ouvrir, choisir « Imprimer », puis « Enregistrer au format PDF ». Déposer ce nouveau fichier.' };
    const t = tiroir(e ? 'Ce fichier ne s’ouvre pas, mais il y a d’autres chemins' : coll ? 'Coller un tableau' : 'D’autres façons de faire', (e ? '<p><b>' + esc(e.message) + '</b>' + (e.aide && A[e.aide] ? ' ' + A[e.aide] : '') + '</p><p class="cell-small">Fichier : ' + esc(nom || '') + '</p>' : '') +
      '<div class="aide-f"><section><h3>Coller le tableau</h3><p>Le sélectionner dans Excel ou dans le document, titres compris, puis Ctrl + C. Ici : Ctrl + V. Sur un téléphone : appui long, puis « Coller ».</p><textarea id="af-t" rows="3" aria-label="Coller le tableau ici" placeholder="Coller ici"></textarea></section>' +
      '<section><h3>Choisir un autre fichier</h3><p>Excel, PDF du budget voté, CSV, Word, archive .zip : l’outil essaie tout.</p><p><button type="button" class="btn" id="af-f">Choisir un fichier</button></p></section>' +
      '<section><h3>Demander le bon fichier</h3><p>Un message prêt à envoyer au support du logiciel financier.</p><pre id="af-m">' + esc(MESSAGE(N)) + '</pre><p><button type="button" class="btn" id="af-c">Copier le message</button></p></section>' +
      '<section><h3>Commencer sans fichier</h3><p>Les comptes officiels de la collectivité sont déjà là. Ils suffisent pour préparer le budget suivant.</p><p><button type="button" class="btn" id="af-o">Chercher la collectivité</button></p></section></div>');   // nosec : esc()
    if (coll) setTimeout(() => t.querySelector('#af-t').focus(), 30); t.querySelector('#af-t').addEventListener('paste', ev => { ev.preventDefault(); if (!coller(ev.clipboardData)) toast('Rien à lire. Copier tout le tableau, titres compris.'); });
    t.querySelector('#af-t').addEventListener('change', ev => { const v = ev.target.value; if (v.trim()) importerFichiers([new File(['\ufeff' + v], 'Tableau collé.txt')]); });
    t.querySelector('#af-f').addEventListener('click', () => choisirFichiers(importerFichiers)); t.querySelector('#af-o').addEventListener('click', () => { fermer(); if (EX) { if (EX.demo) quitterBudget(); else tiroirBudgets(); } else { VUEX = null; ecranPlongee(); const c = $('#c-coll'); if (c) c.focus(); } });
    t.querySelector('#af-c').addEventListener('click', () => { const m = t.querySelector('#af-m').textContent, ok = () => toast('Message copié.'), sec = () => { const r = document.createRange(); r.selectNodeContents(t.querySelector('#af-m')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Message sélectionné : Ctrl + C pour le copier.'); }; try { navigator.clipboard.writeText(m).then(ok, sec); } catch (x) { sec(); } });
  }
  /* un tableau copié ailleurs : Excel, LibreOffice, page web, courriel. Vrai s'il est pris en charge. */
  function coller(d) {
    if (!d) return false; if (d.files && d.files.length) { importerFichiers(d.files); return true; }
    const h = d.getData('text/html'), x = d.getData('text/plain'), lignes = x.split(/\r?\n/).filter(l => l.trim()), large = lignes.filter(l => /\t|;/.test(l)).length;
    if (/<table\b/i.test(h) && (h.match(/<tr\b/gi) || []).length > 2) { importerFichiers([new File(['\ufeff' + h.replace(/^[\s\S]*?(?=<html|<table)/i, '')], 'Tableau collé.html')]); return true; }
    if (lignes.length > 2 && large >= lignes.length * .5) { importerFichiers([new File(['\ufeff' + x], 'Tableau collé.txt')]); return true; }
    return false;
  }
  const dansChamp = e => e && (e.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(e.tagName));
  document.addEventListener('paste', e => { if (!GEN || $('#conseil') || e.target && (e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) || dansChamp(e.target) && !/\t.*\n.*\t/s.test(e.clipboardData ? e.clipboardData.getData('text/plain') : '')) return; if (coller(e.clipboardData)) e.preventDefault(); else if (!dansChamp(e.target) && !EX) toast('Rien à lire dans ce qui est collé. Copier tout le tableau, titres compris.'); });
  { let n = 0; const avecFichier = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'), voile = on => { let z = $('#voile'); if (on && !z) { z = document.createElement('div'); z.id = 'voile'; z.innerHTML = '<p><b>Lâcher ici</b><span>Un ou plusieurs fichiers. L’outil s’occupe du reste.</span></p>'; document.body.append(z); } if (!on && z) z.remove(); };
    if (GEN) { document.addEventListener('dragenter', e => { if (!avecFichier(e) || $('#conseil')) return; e.preventDefault(); n++; voile(true); }); document.addEventListener('dragover', e => { if (avecFichier(e)) e.preventDefault(); }); document.addEventListener('dragleave', e => { if (!avecFichier(e)) return; n = Math.max(0, n - 1); if (!n) voile(false); }); document.addEventListener('drop', e => { if (!avecFichier(e)) return; e.preventDefault(); n = 0; voile(false); importerFichiers(e.dataTransfer.files); }); } }
