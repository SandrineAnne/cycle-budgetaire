  /* ==========================================================================
     VÉRIFIER L'IMPORT (RG-86) : d'abord la preuve, ensuite les réglages.
     Les totaux sont montrés avant d'importer ; les lignes écartées restent consultables ; tout réglage est modifiable.
     ========================================================================== */
  const TAB = window.Tableur;
  function verifierImport(feuilles, nomFichier) {
    const partage = feuilles.find(F => F.nom === 'Lignes') && feuilles.some(F => /^Clés d.imputation$/.test(F.nom)); if (partage) feuilles = feuilles.filter(F => F.nom === 'Lignes');   // classeur « à partager » : ses feuilles répètent les mêmes montants
    const A = TAB.preparer(feuilles, C, { fichier: nomFichier }), modeles = lire('modeles', {}); let modele = null;
    A.forEach(a => a.blocs.forEach(b => { b.sig = TAB.sig(b); const m = modeles[b.sig]; if (m && m.v === 2 && m.n === b.titres.length) { if (m.main) { b.map = Object.assign({}, m.map2); b.manuel = true; } if (m.facteur) b.facteur = m.facteur; modele = modele || m; } }));
    const choix = { nom: (EX && !EX.demo && EX.collectivite) || (OFF && OFF.nom) || (modele && modele.nom) || TAB.nommer(A), annee: null, date: null, reg: modele && modele.reg };
    const t = tiroir('Vérifier avant d’importer', '<div data-novocab><div id="g-choix"></div><div id="g-preuve" aria-live="polite"></div>' +
      '<div class="gimp-grille"><label>Nom de la collectivité ou du budget<input type="text" id="g-nom" required value="' + esc(choix.nom) + '" placeholder="ex. Commune de …, budget principal"></label><label>Année du budget<input type="number" id="g-annee" min="2000" max="2100"></label><label>Date des chiffres<input type="date" id="g-date"></label></div>' +
      '<p class="cell-small" id="g-dit-date"></p>' + (EX && !EX.demo ? '<p class="cell-small">À l’écran : <b>' + esc(quelBudget(EX)) + '</b>. Même nom et même année : il est mis à jour, ses saisies restent. Sinon, un autre budget s’ouvre à part.</p>' : '') +
      '<p class="g-actions"><button class="btn pri" id="g-go">Importer</button> <button class="btn" id="g-annuler">Annuler</button></p>' +
      (feuilles.length > 1 ? '<details class="g-det" id="g-feuilles"><summary>Feuilles du classeur</summary><div id="g-lf"></div></details>' : '') +
      '<details class="g-det" id="g-colonnes"><summary>Colonnes reconnues</summary><div id="g-lc"></div></details>' +
      '<details class="g-det"><summary>Premières lignes, comme elles seront importées</summary><div id="g-apercu"></div></details>' +
      '<details class="g-det" id="g-ecartees"><summary id="g-tec">Lignes écartées</summary><div id="g-lec"></div></details>' +
      '<details class="g-det"><summary>Regroupement à l’écran</summary><fieldset class="gimp"><legend>Les filtres au-dessus des tableaux</legend><label><input type="radio" name="g-reg" value="fonction"> un par <b>fonction</b> (enseignement, voirie…)</label><label><input type="radio" name="g-reg" value="service"> un par <b>service ou opération</b></label><label><input type="radio" name="g-reg" value="aucun"> <b>aucun</b> : tout le budget</label></fieldset></details></div>');
    const q = s => t.querySelector(s), euros = v => E(Math.round(v * 100));
    const LAB = { compte: 'Compte', chapitre: 'Chapitre', libelle: 'Libellé', fonction: 'Fonction', section: 'Section', sens: 'Dépense ou recette', ordre: 'Réel ou ordre', service: 'Service ou opération', bp: 'Budget voté au départ (BP)', dm: 'Décisions modificatives', rp: 'Restes à réaliser repris', vo: 'Total voté', en: 'Engagé', re: 'Payé ou encaissé (réalisé)', pr: 'Proposition pour l’année suivante', r1: 'Réalisé de l’année précédente' };
    const pris = () => [].concat(...A.filter(a => a.prendre).map(a => a.blocs)), groupes = () => { const G = new Map(); pris().forEach(b => { if (!G.has(b.sig)) G.set(b.sig, []); G.get(b.sig).push(b); }); return [...G.values()]; };
    let dernier = null;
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
      z.querySelectorAll('select').forEach(s => s.addEventListener('change', () => { const avant = TAB.nommer(A), n = q('#g-nom'); TAB.choisir(A, s.dataset.id, s.value); choix.annee = null; if (n.value.trim() === avant) n.value = TAB.nommer(A); const id = s.dataset.id; choisir(); colonnes(); calculer(); const f = q('#g-choix select[data-id="' + id + '"]'); if (f) f.focus(); }));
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
        const av = ex.avertissements || [], eq = ex.equilibre && (ex.equilibre.length === 1 ? euros(ex.equilibre[0]) + ' au total' : euros(ex.equilibre[0]) + ' en fonctionnement' + (ex.equilibre[1] ? ', ' + euros(ex.equilibre[1]) + ' en investissement' : ''));
        const seul = av.some(x => /^Aucune (?:recette|dépense)/.test(x)) && !partage;
        z.innerHTML = '<p class="g-titre"><b>' + ex.lignes.length + ' lignes</b> reconnues dans « ' + esc(nomFichier) + ' »</p>' +   // nosec : nombres, et textes échappés par esc()
          (partage ? '<div class="warnbox"><b>Ce classeur a été fait pour être lu.</b> Les propositions, les ajustements et les dépenses notées n’en reviendront pas. Pour tout reprendre, ouvrir le classeur fait avec « Enregistrer ».</div>' : '') +
          (av.length ? '<div class="warnbox" role="alert"><b>À vérifier avant d’importer</b><ul>' + av.map(x => '<li>' + esc(x) + '.</li>').join('') + '</ul>' + (seul ? '<p><button type="button" class="btn" id="g-plus">Ajouter l’autre fichier</button></p>' : '') + '</div>' : '') +
          (eq ? '<div class="ok"><b>Dépenses et recettes votées sont égales' + (ex.equilibreEcart > .01 ? ', à ' + euros(Math.max(1, ex.equilibreEcart)) + ' près' : '') + '</b> : ' + eq + ', opérations d’ordre et reports compris. Un budget se vote ainsi : c’est le signe que toutes ses lignes sont lues, une seule fois.</div>' : '') +
          (ex.controle ? '<div class="ok"><b>' + esc(ex.controle) + '.</b> ' + (ex.complet ? 'Chaque ligne importée est comprise dans l’un d’eux.' : 'Ils ne couvrent pas toutes les lignes : comparer aussi les montants ci-dessous.') + '</div>' : ex.totauxVus || eq ? '' : '<div class="g-compare">Ce fichier n’a pas de total. <b>Comparer ces montants</b> à ceux du budget voté ou du logiciel :</div>') +
          '<table class="simple g-totaux"><thead><tr><th scope="col">Opérations réelles</th>' + col.map(c => '<th scope="col">' + c[1] + '</th>').join('') + '</tr></thead><tbody>' + R.map(([s, e, lib]) => '<tr><th scope="row">' + lib + '</th>' + col.map(c => '<td>' + euros(som(s, e, c[0])) + '</td>').join('') + '</tr>').join('') + '</tbody></table>' +
          (ex.notes && ex.notes.length ? '<p class="cell-small">' + esc(ex.notes.join('. ')) + '.</p>' : '');
        const plus = q('#g-plus'); if (plus) plus.addEventListener('click', () => { const fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.csv,.txt,.tsv,.xlsx,.xlsm,.xls,.ods,.xml,.zip'; fi.onchange = async () => { const f = fi.files[0]; if (!f) return; try { const G = await TAB.lireClasseur(await f.arrayBuffer(), f.name, C), nomme = (L, n) => L.map(F => Object.assign({}, F, { nom: [n.replace(/\.\w+$/, ''), F.nom].filter(Boolean).join(', ') })); verifierImport(nomme(feuilles, feuilles.length > 1 ? '' : nomFichier).concat(nomme(G, f.name)), nomFichier + ' et ' + f.name); } catch (e) { toast(e.message); } }; fi.click(); });
        const M = {}; ex.ecartees.forEach(e => { M[e.motif] = (M[e.motif] || 0) + 1; });
        q('#g-tec').textContent = ex.ecartees.length ? 'Lignes écartées des tableaux : ' + Object.entries(M).map(([k, v]) => v + ' ' + (/^opération d’ordre/.test(k) ? 'd’ordre ou de report, gardée' + (v > 1 ? 's' : '') + ' pour l’équilibre' : k)).join(', ') : 'Aucune ligne écartée';
        const mt = e => { const v = e.v || [], x = v[2] != null ? v[2] : v[0] != null ? (v[0] || 0) + (v[1] || 0) : v[4] != null ? v[4] : v[3]; return x == null ? '' : euros(x); };
        q('#g-lec').innerHTML = ex.ecartees.length ? '<div class="wrap g-defile"><table class="t"><thead><tr><th class="l">Ligne</th><th class="l">Texte</th><th class="l">Pourquoi</th><th>Montant</th></tr></thead><tbody>' + ex.ecartees.slice(0, 300).map(e => '<tr><td class="l">' + esc((e.feuille && feuilles.length > 1 ? e.feuille + ', ' : '') + e.rang) + '</td><td class="l">' + esc(String(e.texte || '').slice(0, 60)) + '</td><td class="l">' + esc(e.motif) + '</td><td class="num">' + mt(e) + '</td></tr>').join('') + '</tbody></table></div>' : '<p>Toutes les lignes chiffrées sont reprises.</p>';   // nosec : textes échappés par esc()
        q('#g-apercu').innerHTML = '<div class="wrap g-defile"><table class="t"><thead><tr><th class="l">Sens</th><th class="l">Chapitre</th><th class="l">Compte</th><th class="l">Libellé</th>' + col.map(c => '<th>' + c[1] + '</th>').join('') + '</tr></thead><tbody>' + ex.lignes.slice(0, 40).map(l => '<tr><td class="l">' + (l.sens === 'D' ? 'Dépense' : 'Recette') + (l.sec[0] === 'f' ? ', fonct.' : ', invest.') + '</td><td class="l">' + esc(l.pol) + '</td><td class="l">' + esc(l.nat) + '</td><td class="l">' + esc(l.acL.slice(0, 50)) + '</td>' + col.map(c => '<td class="num">' + euros(l[c[0]] || 0) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';   // nosec : textes échappés par esc()
        go.disabled = false; go.textContent = av.length ? 'Importer quand même' : 'Importer';
      } catch (e) { dernier = null; z.innerHTML = '<div class="err" role="alert"><b>' + esc(e.message) + '</b></div>'; go.disabled = true; q('#g-colonnes').open = true; }   // nosec : message échappé
    }
    const regDef = choix.reg || (pris().some(b => b.map.fonction != null) ? 'fonction' : pris().some(b => b.map.service != null) ? 'service' : 'aucun'); q('input[name="g-reg"][value="' + regDef + '"]').checked = true;
    t.querySelectorAll('input[name="g-reg"]').forEach(x => x.addEventListener('change', calculer));
    q('#g-annee').addEventListener('change', () => { const v = +q('#g-annee').value; choix.annee = v >= 2000 && v <= 2100 ? v : null; calculer(); }); q('#g-date').addEventListener('change', () => { choix.date = q('#g-date').value || null; calculer(); });
    q('#g-annuler').addEventListener('click', fermer);
    q('#g-go').addEventListener('click', () => {
      calculer(); if (!dernier) return; const nom = q('#g-nom').value.trim(), champ = q('#g-nom');
      if (!nom) { champ.setAttribute('aria-invalid', 'true'); champ.focus(); toast('Donner un nom à ce budget : il évite de mélanger deux collectivités.'); return; }
      const md = lire('modeles', {}); pris().forEach(b => { md[b.sig] = { v: 2, main: !!b.manuel, map2: b.map, n: b.titres.length, facteur: b.facteur, reg: dernier.reg, nom, le: new Date().toLocaleDateString('fr-FR') }; }); ecrire('modeles', md);
      dernier.ex.collectivite = nom; try { finirImport(dernier.ex, dernier.reg, nom, nomFichier); } catch (e) { toast(e.message); }
    });
    choisir(); listeFeuilles(); colonnes(); calculer();
  }
