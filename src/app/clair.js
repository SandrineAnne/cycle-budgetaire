  /* ==========================================================================
     LE BUDGET EN CLAIR (version 2) — entrée par la carte, écrans « Où en est-on ? », « Peut-on dépenser ? », « Avant le
     vote », « Documents », « Repères », « Que faire si… ? ». Inséré par build/assembler.py dans app.js : partage son état.
     Les calculs sont dans src/coeur/clair.js et src/coeur/officiel.js ; ici, seulement l'affichage.
     ========================================================================== */
  const K = window.Clair, OF = window.Officiel, SIT = window.CB_SITUATIONS || [], TXT = window.CB_TEXTES || {};
  let INDEX = null, OFF = lire('officiel', null), SCENE = [], VUEX = null;   // VUEX : écran ouvert sans budget chargé
  /* montants lisibles sans jargon : « 308 000 € » et non « 308 k€ » ; à l'unité sous 10 000 €, arrondis au-delà */
  const Mc = c => { const v = Math.abs(c / 100), s = c < 0 ? '−' : ''; return s + (v >= 1e6 ? nfM.format(Math.round(v / 1e5) / 10) + ' M€' : nf0.format(v >= 1e5 ? Math.round(v / 1e3) * 1e3 : v >= 1e4 ? Math.round(v / 100) * 100 : Math.round(v)) + ' €'); };
  const Env = c => Mc(Math.round(c / 10000) * 10000);                        // estimation : à la centaine d'euros
  const eu = v => v == null ? '—' : Mc(Math.round(v * 100));                  // euros (comptes officiels) → affichage
  const LIEN_ACHAT = 'https://sandrineanne.github.io/achat-juste-et-dans-les-regles/', LIEN_PLF = 'https://sandrineanne.github.io/Du-PLF-2027-au-BP-2027/', LIEN_EN_LIGNE = 'https://sandrineanne.github.io/cycle-budgetaire/';
  const moisDe = d => { const [a, m, j] = String(d).split('-').map(Number); return (j === 1 ? '1er' : j) + ' ' + ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][m - 1] + ' ' + a; };
  const scene = f => { SCENE.push(f); }, finScene = () => { SCENE.forEach(s => { try { s.stop(); } catch (e) { /* dessin déjà arrêté */ } }); SCENE = []; };
  const contexte = () => Object.assign({ vote: 'chapitre', virements: 'inconnu' }, lire('contexte', {}));
  const notees = () => lire('notees', []);
  const TYPES = { C: 'commune', G: 'intercommunalité', S: 'syndicat' };
  const nomDep = d => (INDEX && INDEX.deps[d] || [d])[0];
  const aller = v => { if (EX) { S.vue = v; prefs(); } else VUEX = v; rendre(); window.scrollTo(0, 0); const t = $('#app h2'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } };

  /* ---------- l'index des collectivités, puis les comptes d'un département ---------- */
  async function ouvrirIndex() {
    if (INDEX) return INDEX;
    if (!window.CB_INDEX || typeof DecompressionStream === 'undefined') throw new Error('Ce navigateur ne peut pas lire la liste des collectivités. Une version à jour d’Edge, de Chrome, de Firefox ou de Safari est nécessaire.');
    const I = await OF.ouvrirPaquet(window.CB_INDEX), L = [];
    for (const [dep, [, txt]] of Object.entries(I.deps)) for (const r of txt.split('|')) { const [nom, t, ins, siren, pop, lon, lat, cp] = r.split(';'); L.push({ nom, t, insee: ins ? dep + ins : '', siren, pop: +pop, lon: lon / 500, lat: lat / 500, cp: cp ? cp.split(',') : [], dep }); }
    I.liste = L; INDEX = I; return I;
  }
  function chargerScript(src) { return new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); ko(new Error('absent')); }; document.head.appendChild(s); }); }
  async function comptesDe(c) {
    window.CB_PAQUETS = window.CB_PAQUETS || {};
    if (!window.CB_PAQUETS[c.dep]) { try { await chargerScript('donnees/' + c.dep + '.js'); } catch (e) { const x = new Error('Les comptes officiels du département ' + nomDep(c.dep) + ' ne sont pas dans cette copie de l’outil.'); x.horsLigne = true; throw x; } }
    const P = await OF.ouvrirPaquet(window.CB_PAQUETS[c.dep]), o = OF.deplier(P, c.siren); if (!o) throw new Error('Aucun compte publié pour ' + c.nom + '.');
    o.cp = c.cp; o.lu = P.lu; return o;
  }
  function retenir(o) { OFF = o; ecrire('officiel', o); }

  /* ---------- champ de recherche d'une collectivité (liste au clavier, lecteurs d'écran compris) ---------- */
  const champColl = (id, ph) => '<div class="chercher" role="search"><input id="' + id + '" type="text" role="combobox" aria-expanded="false" aria-controls="' + id + '-l" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="' + ph + '"><ul id="' + id + '-l" role="listbox" hidden></ul></div>';
  function brancherColl(id, choisi, survol, libre) {                      // libre : un autre nom que ceux de la liste convient aussi
    const i = $('#' + id), ul = $('#' + id + '-l'); if (!i) return; let L = [], k = -1;
    const fermerL = () => { ul.hidden = true; i.setAttribute('aria-expanded', 'false'); i.removeAttribute('aria-activedescendant'); k = -1; };
    const marquer = n => { k = n; [...ul.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === k))); if (k >= 0) { i.setAttribute('aria-activedescendant', id + '-' + k); ul.children[k].scrollIntoView({ block: 'nearest' }); if (survol) survol(L[k]); } };
    const maj = async () => {
      try { await ouvrirIndex(); } catch (e) { toast(e.message); return; }
      const cherche = libre ? i.value.replace(/^\s*(?:commune|mairie|ville)\s+(?:de\s+la\s+|de\s+l[’']|des\s+|du\s+|de\s+|d[’'])?/i, '').split(',')[0] : i.value; L = libre && cherche.trim().length < 3 ? [] : OF.chercher(INDEX.liste, cherche, libre ? 4 : 8);
      ul.innerHTML = L.map((c, j) => '<li role="option" id="' + id + '-' + j + '" aria-selected="false"><b>' + esc(c.nom) + '</b><span>' + (c.t === 'C' ? nf0.format(c.pop) + ' hab., ' : TYPES[c.t] + ', ') + esc(nomDep(c.dep)) + '</span></li>').join('') || (i.value.trim().length > 1 && !libre ? '<li class="vide">Aucune collectivité trouvée. Essayer le code postal.</li>' : '');   // nosec : esc()
      ul.hidden = !ul.children.length; i.setAttribute('aria-expanded', String(!ul.hidden)); k = -1;
      if (survol) survol(L.length && i.value.trim().length > 2 ? L[0] : null);
      [...ul.querySelectorAll('[role=option]')].forEach((li, j) => { li.addEventListener('mousedown', e => { e.preventDefault(); fermerL(); choisi(L[j]); }); li.addEventListener('mouseenter', () => marquer(j)); });
    };
    i.addEventListener('input', maj); i.addEventListener('focus', () => { if (i.value.trim().length > 1) maj(); else ouvrirIndex().catch(() => {}); }); i.addEventListener('blur', () => setTimeout(fermerL, 120));
    i.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); if (ul.hidden) maj(); else marquer(Math.min(L.length - 1, k + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); marquer(Math.max(0, k - 1)); } else if (e.key === 'Escape') { if (!ul.hidden) { e.stopPropagation(); fermerL(); } } else if (e.key === 'Enter') { const c = L[k < 0 && !libre ? 0 : k]; if (libre && k < 0) fermerL(); if (c && !ul.hidden) { e.preventDefault(); fermerL(); i.value = c.nom; choisi(c); } } });
  }

  /* ==========================================================================
     L'ENTRÉE : la surface, et toutes les communes de France en dessous
     ========================================================================== */
  function ecranPlongee() {
    finScene(); document.body.classList.remove('pret'); document.body.classList.add('au-bord');
    $('#head').innerHTML = '';
    $('#app').innerHTML = // nosec : texte fixe
      '<section class="mer" aria-labelledby="t-acc" data-novocab><canvas id="mer" aria-hidden="true"></canvas><div class="mer-bulle" id="mer-bulle" aria-hidden="true" hidden></div>' +
      '<div class="mer-haut"><h2 id="t-acc">Le budget <span class="ins">tient-il</span> jusqu’en décembre&nbsp;?</h2>' +
        '<div class="mer-cherche"><label for="c-coll">Commune, intercommunalité ou syndicat</label>' + champColl('c-coll', 'Nom ou code postal') + (dossiers().length ? '<p class="mer-gardes"><span>Reprendre</span> ' + dossiers().slice(0, 3).map(d => '<button type="button" data-ouvre="' + esc(d.id) + '">' + esc((d.nom || 'Budget') + ' ' + d.N) + '</button>').join(' ') + (dossiers().length > 3 ? ' <button type="button" id="b-tous">Tous</button>' : '') + '</p>' : '') + '</div></div>' +
      '<p class="mer-dit" id="mer-dit"><b>Chaque point est une commune.</b> Ses comptes 2025 sont déjà là.</p>' +
      '<div class="mer-bas"><button type="button" class="mer-b fort" id="b-voir-demo"><b>Essayer avec une commune inventée</b><span>Rien à préparer</span></button>' +
        '<div class="mer-b" id="depot" data-tuto="import" tabindex="0" role="button" aria-label="Ouvrir un fichier de budget : cliquer pour le choisir, ou le glisser ici"><b>Ouvrir un fichier de budget</b><span>Excel, PDF, CSV… à glisser ou à coller, n’importe où</span></div>' +
        '<button type="button" class="mer-b" id="b-charg-acc"><b>Reprendre un travail</b><span>Le fichier enregistré la dernière fois</span></button>' +
        '<button type="button" class="mer-b" id="b-si"><b>Que faire si… ?</b><span>' + SIT.length + ' situations, avec le texte officiel</span></button></div>' +
      '<div id="import-msg" aria-live="polite"></div></section>' +
      '<input type="file" id="f-csv" multiple hidden>' +
      '<section class="rive" data-novocab><div class="rive-g">' +
        (C.avisPlan(new Date().getFullYear()) ? '<p class="rive-avis" role="note">' + esc(C.avisPlan(new Date().getFullYear())) + '</p>' : '') +
        '<h3>Gratuit, sans compte, et rien ne part</h3><p>L’outil fonctionne dans la page. Les fichiers ouverts et les montants saisis restent sur ce poste. <button class="lien" type="button" id="b-donnees-acc">Où sont les données ?</button></p>' +
        '<h3>Quel fichier ouvrir ?</h3><p>Celui qui existe déjà. L’outil regarde ce qu’il contient, et le dit avant d’ouvrir s’il a un doute.</p><ul><li><b>Pour savoir ce qui reste</b> : l’export du logiciel financier, avec l’engagé et le payé. Il s’appelle souvent « situation budgétaire » ou « consommation des crédits ». Excel, CSV ou PDF.</li>' +
        '<li><b>Pour partir du budget voté</b> : son PDF officiel, celui remis au conseil, ou le fichier XML envoyé à la préfecture.</li><li><b>Un tableau fait à la main</b>, dans Excel, Word ou une page web : l’ouvrir, ou <button class="lien" type="button" id="b-coller">coller ses lignes</button>.</li></ul>' +
        '<p>Dépenses et recettes dans deux fichiers ? Les ouvrir ensemble.</p>' +
        '<p>Aucun fichier ? Choisir la collectivité : ses comptes officiels sont déjà là. Il y a aussi <button class="lien" type="button" id="b-modele">un modèle à remplir</button> et <button class="lien" type="button" id="b-autres">un message prêt pour le support du logiciel</button>.</p></div>' +
        '<div class="rive-d"><h3>Les calculs sont vérifiés</h3><p>' + (window.CB_BILAN ? nf0.format(window.CB_BILAN.recoupement['Frais de personnel'].compares) + ' budgets recoupés avec l’Observatoire des finances locales. ' : '') + 'Un contrôle au centime se relance d’un clic.</p><p><button class="lien" type="button" id="b-verif-acc">Vérifier l’outil</button></p>' +
        '<h3>D’autres essais</h3><p><button class="lien" type="button" id="b-voir-demo-cc">Une communauté de communes inventée</button></p></div></section>';
    const dp = $('#depot'), fi = $('#f-csv'); let carte = null;
    brancherBudgets($('.mer'), ecranPlongee); $('#b-donnees-acc').addEventListener('click', tiroirDonnees); if ($('#b-tous')) $('#b-tous').addEventListener('click', tiroirBudgets);
    $('#b-voir-demo').addEventListener('click', chargerDemoCommune); $('#b-voir-demo-cc').addEventListener('click', chargerDemoCollectivite);
    $('#b-charg-acc').addEventListener('click', choisirSauvegarde); $('#b-verif-acc').addEventListener('click', tiroirVerifier); $('#b-si').addEventListener('click', () => aller('si'));
    $('#b-modele').addEventListener('click', () => telecharger('Modele_budget_a_remplir.csv', C.modeleSaisieCSV(new Date().getFullYear()), 'text/csv;charset=utf-8'));
    dp.addEventListener('click', () => fi.click()); dp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } });
    fi.addEventListener('change', () => { const L = [...fi.files]; fi.value = ''; importerFichiers(L); }); $('#b-coller').addEventListener('click', () => aiderFichier(null, '', 1)); $('#b-autres').addEventListener('click', () => aiderFichier(null, ''));
    const choisir = async c => {
      const dit = $('#mer-dit'); if (dit) dit.innerHTML = '<b>' + esc(c.nom) + '</b> ' + esc(nomDep(c.dep));   // nosec : esc()
      document.body.classList.add('plonge');
      const lecture = comptesDe(c), chute = new Promise(ok => { if (carte && c.t === 'C') carte.plonger(c, ok); else ok(); });
      try { const [o] = await Promise.all([lecture, chute]); document.body.classList.remove('plonge'); retenir(o); aller('reperes'); }
      catch (e) { await chute; document.body.classList.remove('plonge'); ecranPlongee(); $('#import-msg').innerHTML = '<div class="err" role="alert"><b>' + esc(e.message) + '</b>' + (e.horsLigne ? ' <a href="' + LIEN_EN_LIGNE + '">Ouvrir la version en ligne</a>, qui les contient toutes.' : '') + '</div>'; }   // nosec : esc()
    };
    brancherColl('c-coll', choisir, c => { if (carte) carte.eclairer(c && c.t === 'C' ? c : null); });
    ouvrirIndex().then(I => { const cv = $('#mer'); if (!cv || !cv.isConnected) return; const b = $('#mer-bulle');
      const pts = I.liste.filter(c => c.t === 'C' && c.lon).map(c => { const [x, y] = Eau.projeter(c.lon, c.lat, c.dep); return { x, y, pop: c.pop, c }; });
      const cadreMer = () => { const z = $('.mer'), a = z.getBoundingClientRect(), q = $('.mer-cherche').getBoundingClientRect(), bb = $('.mer-bas').getBoundingClientRect(); return { surface: (q.top - a.top + 8) / a.height, bas: bb.height, centreX: innerWidth < 900 ? .5 : .67 }; };
      carte = Eau.carte(cv, pts, { cadre: cadreMer, choix: choisir, survol: (c, e) => { if (!c) { b.hidden = true; return; } b.hidden = false; b.innerHTML = '<b>' + esc(c.nom) + '</b> ' + nf0.format(c.pop) + ' hab.'; if (e) { const r = cv.getBoundingClientRect(); b.style.left = Math.min(r.width - 190, e.clientX - r.left + 14) + 'px'; b.style.top = (e.clientY - r.top - 34) + 'px'; } } });   // nosec : esc()
      scene(carte);
    }).catch(e => { $('#mer-dit').textContent = e.message; });
  }

  /* ==========================================================================
     L'EN-TÊTE : une ligne pour savoir où l'on est, une ligne de questions
     ========================================================================== */
  const NAV = () => [['point', 'Où en est-on ?', ['point']], ['depenser', 'Peut-on dépenser ?', ['depenser']], ['fleuve', 'D’où vient l’argent ?', ['fleuve']], ['suivi', 'Toutes les lignes', ['suivi']], ['dm', 'Préparer la suite', ['dm', 'bp', 'caisse', 'horizon', 'avant', 'graph']], ['documents', 'Documents', ['documents']], ['reperes', 'Comptes officiels', ['reperes', 'communes']]];
  const SOUS = () => (EX.sansBudget ? [] : [['dm', 'Ajuster ' + Nn(), 'onglet-dm']]).concat([ ['bp', 'Budget ' + Np(), 'onglet-bp'], ['caisse', 'Sur le compte', 'onglet-caisse'], ['horizon', 'Jusqu’en ' + CJ.jusquen, 'onglet-horizon'], ['avant', 'Avant le vote', 'onglet-avant'], ['graph', 'En graphiques', 'onglet-graph']]);
  function enteteClair() {
    const nv = (v, t, on, tuto) => '<button type="button" data-v="' + v + '"' + (on ? ' aria-current="page"' : '') + ' data-tuto="' + (tuto || 'onglet-' + v) + '">' + t + '</button>';
    const nom = EX ? EX.collectivite || 'Budget' : OFF ? OFF.nom : 'Cycle budgétaire';
    const alerte = EX && CTRL && (CTRL.ecarts.length || CTRL.doublons.length || (EX.avertissements || []).length);
    $('#head').innerHTML = '<div class="l1"><button type="button" class="logo" id="b-accueil" title="Changer de collectivité" aria-label="Changer de collectivité">' + LOGO + '</button><div class="qui">' + (EX && !EX.demo ? '<button type="button" class="coll-n" id="b-budgets" title="Changer de budget">' + esc(nom) + '</button>' : '<span class="coll-n">' + esc(nom) + '</span>') +   // nosec : esc()
      (EX && !EX.sansBudget ? '<span class="meta"><label>Budget <b>' + EX.N + '</b>, chiffres au <input type="date" id="i-date" value="' + esc(EX.dateArrete) + '"' + (EX.dateDevinee && EX.lignes.some(l => l.en || l.re) ? ' class="a-voir" aria-describedby="d-aide"' : '') + '></label>' + (EX.dateDevinee && EX.lignes.some(l => l.en || l.re) ? ' <b id="d-aide">date à confirmer</b>' : '') + '<span class="sr">' + EX.lignes.length + ' lignes retenues</span></span>' : EX ? '<span class="meta">Budget ' + Np() + ' à préparer, d’après les comptes ' + (EX.annees[0]) + '</span>' : '<span class="meta">Comptes officiels</span>') +
      (EX && EX.demo ? '<span class="demo-b">Exemple inventé</span>' : '') + '</div><span class="sp"></span>' +
      '<button class="btn" type="button" id="b-si-t"' + (S.vue === 'si' && EX || !EX && VUEX === 'si' ? ' aria-current="page"' : '') + ' data-tuto="si">Que faire si… ?</button>' +
      (EX ? '<span class="sauv" data-tuto="sauvegarde"><button class="btn pri" id="b-sauv">Enregistrer</button><span id="etat-sauv" class="etat-sauv"></span></span>' : '') +
      '<details class="menu" data-tuto="menu"><summary class="btn" aria-label="Autres actions">Plus' + (alerte ? ' <i class="pt" title="Un point à contrôler"></i>' : '') + '</summary><div class="menu-l">' +
        '<button type="button" id="b-nouv">Ouvrir un autre fichier</button><button type="button" id="b-charg">Reprendre un travail enregistré</button>' + (EX && EX.demo ? '<button type="button" id="b-demo-raz">Quitter l’exemple</button>' : EX ? '<button type="button" id="b-changer">Changer de budget</button>' : '') + '<button type="button" id="b-donnees">Où sont les données ?</button>' +
        (EX ? '<hr><button type="button" id="b-ctrl">Contrôler le fichier' + (alerte ? ' : à voir' : '') + '</button><button type="button" id="b-vers">Versions gardées</button>' : '') + '<button type="button" id="b-verif">Vérifier l’outil</button>' + (OFF && window.CB_PAQUETS && window.CB_PAQUETS[OFF.dep] && window.CB_SOURCE ? '<button type="button" id="b-copie">Garder une copie hors ligne</button>' : '') + '</div></details></div>' +
      (EX ? '<nav class="questions tabs" aria-label="Écrans">' + NAV().filter(x => x[0] !== 'reperes' || OFF).map(([v, t, dans]) => nv(v, t, dans.includes(S.vue), v === 'dm' ? 'onglet-preparer' : null)).join('') + '</nav>' : '') +
      (EX && NAV().find(x => x[0] === 'dm')[2].includes(S.vue) ? '<nav class="sous tabs" aria-label="Préparer la suite">' + SOUS().map(([v, t, tu]) => nv(v, t, S.vue === v, tu)).join('') + '</nav>' : '');
    document.querySelectorAll('.head nav').forEach(n => { const a = n.querySelector('[aria-current]'); if (a && n.scrollWidth > n.clientWidth) n.scrollLeft = a.offsetLeft - n.offsetLeft - 24; });   // téléphone : l'onglet ouvert reste visible
    const cl = (id, f) => { const b = $(id); if (b) b.addEventListener('click', () => { const d = b.closest('details'); if (d) d.open = false; f(); }); };
    document.querySelectorAll('.head [data-v]').forEach(b => b.addEventListener('click', () => { S.q = ''; aller(b.dataset.v === 'dm' && EX.sansBudget ? 'bp' : b.dataset.v); }));
    cl('#b-accueil', () => { if (!EX) { VUEX = null; ecranPlongee(); return; } if (EX.demo) quitterBudget(); else tiroirBudgets(); }); cl('#b-si-t', () => aller('si'));
    cl('#b-sauv', sauvegarder); cl('#b-charg', choisirSauvegarde); cl('#b-ctrl', tiroirControle); cl('#b-vers', tiroirVersions); cl('#b-verif', tiroirVerifier); cl('#b-copie', copieHorsLigne);
    cl('#b-nouv', () => { choisirFichiers(importerFichiers); });
    cl('#b-demo-raz', () => { if (!confirm('Quitter l’exemple ? Les essais seront effacés.')) return; quitterBudget(); }); cl('#b-changer', tiroirBudgets); cl('#b-budgets', tiroirBudgets); cl('#b-donnees', tiroirDonnees);
    const d = $('#i-date'); if (d) d.addEventListener('change', e => { const v = e.target.value; if (!/^\d{4}-\d\d-\d\d$/.test(v)) return; EX.dateArrete = v; EX.dateDevinee = false; EX.dateSource = 'saisie'; const st = lire('extraction', null); if (st) { st.dateArrete = v; st.dateDevinee = false; st.dateSource = 'saisie'; ecrire('extraction', st); } marquerModifie(); rendre(); toast('Chiffres au ' + jour(v) + '.'); });
    majEtatSauvegarde();
  }
  document.addEventListener('click', e => { const m = $('.menu[open]'); if (m && !m.contains(e.target)) m.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = $('.menu[open]'); if (m) { m.open = false; m.querySelector('summary').focus(); } } });
  const LOGO = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 5v21a9 9 0 0 0 9 9h6a9 9 0 0 0 9-9V5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M10 20q5-4 10 0t10 0v6a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7z" fill="#2f9cbe"/></svg>';
  function toutEffacer() { try { Object.keys(localStorage).filter(k => k.startsWith(NS)).forEach(k => localStorage.removeItem(k)); } catch (e) { /* stockage indisponible */ } location.reload(); }
  /* la page en un seul fichier, avec les comptes du département : pour travailler sans internet */
  function copieHorsLigne() {
    const p = window.CB_PAQUETS[OFF.dep], src = window.CB_SOURCE; if (!p || !src) { toast('Copie impossible depuis cette page.'); return; }
    const bloc = '<script>(window.CB_PAQUETS=window.CB_PAQUETS||{})["' + OFF.dep + '"]="' + p + '";<\/script>';
    telecharger('Cycle_budgetaire_' + OFF.dep + '.html', src.replace('</head>', () => bloc + '</head>'), 'text/html;charset=utf-8'); toast('Copie enregistrée, avec les comptes du département ' + nomDep(OFF.dep) + '. Elle s’ouvre d’un double-clic, sans internet.');
  }

  /* ==========================================================================
     COMPTES OFFICIELS : le portrait financier, sans aucun fichier à fournir
     ========================================================================== */
  function vueReperes() {
    const o = OFF; if (!o) return '<main class="page"><h2>Comptes officiels</h2><p>Aucune collectivité choisie.</p></main>';
    const r = OF.reperes(o), k = o.type === 'C' ? 'C' + OF.strate(o.pop) : null, md = k && INDEX && INDEX.med[k], T = k ? OF.STRATES[OF.strate(o.pop)] : null, an = r.an;
    const taille = T ? (T[1] >= 1e9 ? 'plus de ' + nf0.format(T[0]) : nf0.format(T[0]) + ' à ' + nf0.format(T[1] - 1)) + ' habitants' : '';
    const phrase = r.rf == null ? 'Les comptes ' + an + ' détaillés sont disponibles, sans les agrégats de l’Observatoire.' : r.eb > 0 ? 'En ' + an + ', il est resté <b>' + eu(r.eb) + '</b> une fois le fonctionnement payé.' : 'En ' + an + ', le fonctionnement a coûté <b>' + eu(-r.eb) + '</b> de plus que les recettes.';
    const des = r.desendettement, detteT = r.dette == null ? '' : r.dette <= 0 ? 'Aucune dette.' : des === Infinity ? 'L’épargne ne permet pas de rembourser la dette.' : 'Il faudrait <b>' + (des < 1 ? 'moins d’un an' : nf1.format(des) + ' an' + (des >= 2 ? 's' : '')) + '</b> d’épargne pour rembourser toute la dette.';
    const COMP = [['Dépenses de fonctionnement', 'Fonctionnement'], ['Frais de personnel', 'Personnel'], ['Epargne brute', 'Épargne'], ['Dépenses d\'équipement', 'Investissement'], ['Impôts locaux', 'Impôts locaux'], ['Dotation globale de fonctionnement', 'Dotation de l’État'], ['Encours de dette', 'Dette']];
    const bandes = md && o.pop ? COMP.map(([a, nom]) => { const v = o.agregats[a] && o.agregats[a][an], m = md[a]; if (v == null || m == null) return ''; const h = v / o.pop, mx = Math.max(Math.abs(m) * 2, Math.abs(h) * 1.08, 1), pos = x => Math.max(0, Math.min(100, x / mx * 100)).toFixed(1);
      return '<li><span class="bd-n">' + nom + '</span><span class="bd" aria-hidden="true"><i class="med" style="left:' + pos(m) + '%"></i><i class="moi" style="left:' + pos(h) + '%"></i></span><span class="bd-v"><b>' + nf0.format(h) + ' €</b> <small>contre ' + nf0.format(m) + ' €</small></span></li>'; }).join('') : '';
    const DOT = o.type === 'C' ? [['Montant Dotation forfaitaire', 'Dotation forfaitaire'], ['Montant Dotation DSR', 'Solidarité rurale'], ['Montant Dotation DSU', 'Solidarité urbaine'], ['Montant Dotation DNP', 'Péréquation'], ['Dotation DPEL', 'Élu local'], ['Montant dotation biodiversité et aménités rurales', 'Biodiversité et aménités rurales']] : [['Montant Dotation intercommunalité', 'Dotation d’intercommunalité'], ['Montant de la CPS après écrêtement des EPCI', 'Dotation de compensation'], ['Montant du prélèvement DILICO', 'Prélèvement DILICO']];
    const dots = DOT.map(([c, n]) => [n, o.dotations[c]]).filter(x => x[1] && Object.values(x[1]).some(Boolean));
    const fi = o.fiscalite, FI = { TFPB: 'Foncier bâti', TFPNB: 'Foncier non bâti', CFE: 'Cotisation foncière des entreprises' };
    return '<main class="page reperes" data-novocab><div class="rep-t"><h2>' + esc(o.nom) + '</h2><p class="rep-s">' + (o.pop ? nf0.format(o.pop) + ' habitants, ' : TYPES[o.type] + ', ') + esc(nomDep(o.dep)) + '</p></div><p class="grande">' + phrase + '</p>' +
      (EX ? '' : '<div class="suite"><h3>Et maintenant ?</h3><div class="suite-l"><button type="button" class="gros" id="r-fichier"><b>Suivre le budget en cours</b><span>Ouvrir l’export du logiciel financier. Le réalisé ' + an + ' s’ajoute tout seul.</span></button><button type="button" class="gros" id="r-preparer"><b>Préparer le budget ' + (anneeSuivante()) + '</b><span>Sans fichier : les lignes viennent des comptes ' + an + '.</span></button></div><p class="lg">Budget ' + anneeSuivante() + ' déjà voté ? Ouvrir son fichier pour l’ajuster, ou <button type="button" class="lien" id="r-preparer2">préparer le budget ' + (anneeSuivante() + 1) + '</button>.</p></div>') +
      (r.serie.length > 1 ? '<section class="rives"><h3>Ce qui entre, ce qui sort, ce qui reste</h3><p class="lg">Fonctionnement, en euros. L’eau entre les deux rives, c’est l’épargne : de quoi rembourser la dette et investir.</p>' + rives(r.serie) + (OFF.an < CJ.jusquen ? '<p class="actes"><button type="button" class="btn pri" id="r-horizon">Et jusqu’en ' + CJ.jusquen + ' ?</button> <button type="button" class="btn" data-va="caisse">Et sur le compte en banque ?</button></p>' : '') + '</section>' : '') +
      (o.type === 'G' || o.type === 'C' && o.epci ? '<section class="cm-inv"><h3>' + (o.type === 'G' ? 'Les communes, côte à côte' : 'Les communes de la même intercommunalité') + '</h3><p>' + (o.type === 'G' ? 'Leurs comptes ' + an + ' sur une carte et dans un tableau : épargne, dette, investissement.' : 'Leurs comptes ' + an + ' côte à côte, pour préparer une conférence des maires ou un projet commun.') + '</p><p class="actes"><button type="button" class="btn' + (o.type === 'G' ? ' pri' : '') + '" data-va="communes">Voir les communes</button></p></section>' : '') +
      '<div class="deux">' + (bandes ? '<section><h3>Par habitant, face aux communes de même taille</h3><p class="lg"><i class="med"></i> médiane des ' + nf0.format(md.n) + ' communes de ' + taille + '. <i class="moi"></i> ' + esc(o.nom) + '.</p><ul class="bandes">' + bandes + '</ul></section>' : '') +
      '<section>' + (r.dette != null ? '<h3>La dette</h3><p>' + (r.dette > 0 ? eu(r.dette) + ' à rembourser fin ' + an + '. ' : '') + detteT + '</p>' : '') +
        (dots.length ? '<h3>Les dotations notifiées</h3><table class="simple"><thead><tr><th scope="col"></th><th scope="col">2024</th><th scope="col">2025</th><th scope="col">2026</th></tr></thead><tbody>' + dots.map(([n, d]) => '<tr><th scope="row">' + n + '</th>' + [2024, 2025, 2026].map(a => '<td>' + (d[a] == null ? '—' : nf0.format(d[a]) + ' €') + '</td>').join('') + '</tr>').join('') + '</tbody></table><p class="lg"><a href="' + LIEN_PLF + '" target="_blank" rel="noopener">Ce que change la loi de finances 2027</a></p>' : '') +
        (fi ? '<h3>Les impôts votés en 2025</h3><table class="simple"><thead><tr><th scope="col"></th><th scope="col">Taux</th><th scope="col">Produit</th></tr></thead><tbody>' + Object.entries(FI).filter(([c]) => fi[c]).map(([c, n]) => '<tr><th scope="row">' + n + '</th><td>' + nf2.format(fi[c][1]) + ' %</td><td>' + nf0.format(fi[c][2]) + ' €</td></tr>').join('') + '</tbody></table>' : '') + '</section></div>' +
      '<details class="detail"><summary>Les ' + o.lignes.length + ' comptes de ' + an + ', un par un</summary>' + tableComptes(o) + '</details>' +
      '<p class="src">Sources : balances comptables ' + an + ' de la DGFiP (budget principal, opérations réelles) ; comptes, dotations et fiscalité de l’Observatoire des finances et de la gestion publique locales (OFGL). Licence ouverte 2.0. Données lues le ' + jour(o.lu) + ', arrondies à l’euro.' + (/^M57/.test(o.nomen || '') ? '' : ' Comptes tenus en ' + esc(o.nomen || 'nomenclature inconnue') + ' : chapitres rangés par approximation selon la M57.') + '</p></main>';
  }
  const anneeSuivante = () => DOS.anneeAPreparer(new Date().toLocaleDateString('sv-SE'), K.limiteVote);   // RG-80 : jusqu'à la date limite, le budget de l'année ; ensuite, celui d'après
  function tableComptes(o) {
    let h = ''; for (const [S, sec, t] of [['D', 'fonctionnement', 'Dépenses de fonctionnement'], ['R', 'fonctionnement', 'Recettes de fonctionnement'], ['D', 'investissement', 'Dépenses d’investissement'], ['R', 'investissement', 'Recettes d’investissement']]) {
      const L = o.lignes.filter(l => l.sens === S && l.sec === sec).sort((a, b) => b.re - a.re); if (!L.length) continue;
      h += '<h4>' + t + '</h4><table class="simple"><tbody>' + L.map(l => '<tr><th scope="row"><code>' + l.compte + '</code> ' + esc(PLAN[l.compte] || 'Compte ' + l.compte) + '</th><td>' + nf0.format(l.re) + ' €</td></tr>').join('') + '<tr class="tot"><th scope="row">Total</th><td>' + nf0.format(L.reduce((a, l) => a + l.re, 0)) + ' €</td></tr></tbody></table>'; }
    return h;
  }
  /* recettes au-dessus, dépenses en dessous : l'épargne est l'eau entre les deux rives */
  function rives(s) {
    const W = 1040, H = 330, g = 74, d = 74, h = 30, b = 44, vs = s.flatMap(x => [x.rf, x.df]), mx = Math.max(...vs), mn = Math.min(...vs), e = (mx - mn) || mx || 1, lo = Math.max(0, mn - e * .35), hi = mx + e * .18;
    const x = i => g + i * (W - g - d) / (s.length - 1), y = v => h + (H - h - b) * (1 - (v - lo) / (hi - lo)), P = f => s.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[f]).toFixed(1)).join(' ');
    const eau = s.slice(0, -1).map((p, i) => { const q = s[i + 1], pos = p.rf >= p.df && q.rf >= q.df; return '<path d="M' + x(i) + ' ' + y(p.rf) + 'L' + x(i + 1) + ' ' + y(q.rf) + 'L' + x(i + 1) + ' ' + y(q.df) + 'L' + x(i) + ' ' + y(p.df) + 'Z" class="' + (pos ? 'eau' : 'sec') + '"/>'; }).join('');
    return '<div class="rives-d"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(s.map(p => p.an + ' : recettes ' + eu(p.rf) + ', dépenses ' + eu(p.df) + ', épargne ' + eu(p.eb)).join(' ; ')) + '">' + eau +
      '<path d="' + P('rf') + '" class="rv r1"/><path d="' + P('df') + '" class="rv r2"/>' + s.map((p, i) => '<g class="an"><text x="' + x(i) + '" y="' + (H - 14) + '" text-anchor="middle">' + p.an + '</text><circle cx="' + x(i) + '" cy="' + y(p.rf) + '" r="4.5" class="c1"/><circle cx="' + x(i) + '" cy="' + y(p.df) + '" r="4.5" class="c2"/>' + (Math.abs(y(p.rf) - y(p.df)) > 26 ? '<text class="ep" x="' + x(i) + '" y="' + ((y(p.rf) + y(p.df)) / 2 + 5) + '" text-anchor="middle">' + eu(p.eb) + '</text>' : '') + '</g>').join('') +
      '<text class="nr" x="' + g + '" y="' + (Math.min(y(s[0].rf), y(s[1].rf)) - 16) + '">Recettes ' + eu(s[0].rf) + '</text><text class="nr" x="' + g + '" y="' + (Math.max(y(s[0].df), y(s[1].df)) + 28) + '">Dépenses ' + eu(s[0].df) + '</text><text class="nr" x="' + (W - d) + '" y="' + (y(s[s.length - 1].rf) - 14) + '" text-anchor="end">' + eu(s[s.length - 1].rf) + '</text><text class="nr" x="' + (W - d) + '" y="' + (y(s[s.length - 1].df) + 24) + '" text-anchor="end">' + eu(s[s.length - 1].df) + '</text></svg></div>';
  }
  function brancherReperes() {
    const f = $('#r-fichier'), p = $('#r-preparer'), hz = $('#r-horizon'); if (hz) hz.addEventListener('click', () => aller('horizon'));
    if (f) f.addEventListener('click', () => { choisirFichiers(importerFichiers); });
    const preparer = N => { const ex = OF.pourPreparer(OFF, C, PLAN, N); if (N <= OFF.an) { toast('Les comptes ' + OFF.an + ' ne précèdent pas le budget à préparer.'); return; }
      ex.typeColl = OFF.type === 'C' ? 'commune' : OFF.type === 'S' ? 'syndicat' : /agglom/i.test(OFF.nom) ? 'ca' : 'cc'; finirImport(ex, 'aucun', OFF.nom, 'comptes officiels ' + OFF.an, () => { S.vue = 'bp'; prefs(); rendre(); }); };
    if (p) { p.addEventListener('click', () => preparer(anneeSuivante() - 1)); $('#r-preparer2').addEventListener('click', () => preparer(anneeSuivante())); }
  }
  /* un fichier est ouvert et la collectivité est connue : le réalisé officiel de l'année d'avant s'ajoute */
  function joindreOfficiel(ex) {
    if (!OFF || ex.demo || ex.N !== OFF.an + 1) return 0;
    if (ex.lignes.some(l => l.rea && l.rea[OFF.an])) return 0;               // le fichier l'apporte déjà : il fait foi
    return C.verserRealiseN1(ex, OF.enExtraction(OFF, C, PLAN));
  }

  /* ==========================================================================
     OÙ EN EST-ON ?
     ========================================================================== */
  const NOMC = { '011': 'Achats et services', '012': 'Personnel', '014': 'Reversements', '65': 'Subventions et contributions', '66': 'Intérêts', '67': 'Exceptionnel', '68': 'Provisions', '16': 'Dette', '20': 'Études et logiciels', '204': 'Subventions d’équipement', '21': 'Achats durables', '23': 'Travaux' };
  const nomChap = c => NOMC[c.code] || c.nom;
  function vasesHTML(id, L, av, sec) {
    return '<div class="vases" id="' + id + '"><canvas aria-hidden="true"></canvas><ul>' + L.map((c, i) => { const e = K.etatChapitre(c);
      return '<li class="v-' + e + '" data-i="' + i + '"><button type="button" data-chap="' + esc(c.code) + '" data-secv="' + sec + '" title="' + esc(c.nom) + ' (chapitre ' + esc(c.code) + ')"><b>' + esc(nomChap(c)) + '</b><span>' + (c.reste < -50 ? 'dépassé de ' + Mc(-c.reste) : 'reste ' + Mc(c.reste)) + '</span></button></li>'; }).join('') + '</ul></div>';
  }
  /* en fin d'année il reste peu : l'échelle s'agrandit pour rester lisible, et l'écran le dit */
  const echelle = (L, av) => { if (av == null) return 1; const m = Math.max((1 - av) * 2, ...L.map(c => c.part)) * 1.15; return m > .8 ? 1 : Math.max(.1, Math.ceil(m * 20) / 20); };
  function dessinerVases(id, L, av) {
    const Z = echelle(L, av);
    const z = $('#' + id); if (!z) return; const cv = z.querySelector('canvas'), ul = z.querySelector('ul'); let B = null;
    const poser = () => { const W = z.clientWidth; if (!W) return; const etroit = W < 620, n = L.length, P = Eau.disposer(L.map(c => c.vo || c.u || 1), etroit ? Math.max(W, n * 104) : W, etroit ? 88 : 92, 26); const tot = P[n - 1].x + P[n - 1].w + 2; cv.style.width = Math.max(W, tot) + 'px'; [...ul.children].forEach((li, i) => { li.style.left = P[i].x - 8 + 'px'; li.style.width = P[i].w + 16 + 'px'; });
      if (B) B.stop(); B = Eau.vases(cv, L.map((c, i) => ({ x: P[i].x, w: P[i].w, part: c.part / Z, etat: K.etatChapitre(c), vanne: 'fermee' })), { repere: av == null ? null : (1 - av) / Z, }); scene(B); };
    poser(); let w0 = z.clientWidth; const re = () => { if (!z.isConnected) { window.removeEventListener('resize', re); return; } if (Math.abs(z.clientWidth - w0) > 4) { w0 = z.clientWidth; poser(); } }; window.addEventListener('resize', re);
  }
  const chapUtiles = L => { const t = L.reduce((a, c) => a + c.vo, 0); return L.filter(c => c.vo > t * .004 || c.reste < -50); };
  function reponsePoint(P) {
    const f = P.F, an = Nn();
    if (P.reponse === 'vide') return ['Le budget ' + an + ' n’est pas encore ici.', 'Ouvrir l’export du logiciel financier pour savoir ce qui reste.'];
    if (P.reponse === 'sans-execution') return ['Le budget voté est là.', Mc(P.F.vo) + ' en fonctionnement' + (P.I && P.I.vo ? ', ' + Mc(P.I.vo) + ' en investissement' : '') + '. Pour savoir ce qui reste, il faut aussi l’engagé et le payé.'];
    const fini = P.av > .995, R = [];
    if (P.reponse === 'oui') return [fini ? 'Oui, le budget a tenu.' : 'Oui, le budget tient.', fini ? 'Il reste ' + Mc(f.reste) + ' en fonctionnement.' : 'À ce rythme, il resterait environ <b>' + Env(f.marge) + '</b> en fonctionnement au 31 décembre.'];
    if (P.reponse === 'tension') return ['Oui, mais un chapitre fatigue.'.replace('un chapitre fatigue', P.tensions.length > 1 ? P.tensions.length + ' chapitres sont tendus' : 'un chapitre est tendu'), '« ' + esc(nomChap(P.tensions[0])) + ' » pourrait manquer de <b>' + Env(-P.tensions[0].marge) + '</b> avant le 31 décembre.'];
    if (P.reponse === 'depasse') { const c = P.depasses[0]; return [P.depasses.length > 1 ? 'Non, ' + P.depasses.length + ' chapitres sont dépassés.' : 'Non, un chapitre est dépassé.', (P.depasses.length > 1 ? 'Il manque <b>' + Mc(P.depasses.reduce((t, x) => t + x.u - x.vo, 0)) + '</b> au total : ' + P.depasses.map(x => esc(nomChap(x))).join(', ') + '.' : '« ' + esc(nomChap(c)) + ' » : il manque <b>' + Mc(c.u - c.vo) + '</b>.') + ' Un ajustement est à prévoir.']; }
    return ['Non, pas à ce rythme.', 'Il manquerait environ <b>' + Env(-f.marge) + '</b> en fonctionnement au 31 décembre.'];
  }
  const ALERTE = {
    'chapitre-depasse': a => ['« ' + esc(nomChap({ code: a.chap, nom: a.nom })) + ' » est dépassé de ' + Mc(a.montant), 'Le budget est voté par chapitre : sans virement ni décision modificative, les paiements peuvent être bloqués.', [['dm', 'Préparer l’ajustement', a], ['si:chapitre', 'Que faire ?']]],
    'chapitre-tension': a => ['« ' + esc(nomChap({ code: a.chap, nom: a.nom })) + ' » pourrait manquer de ' + Env(a.montant), 'Au rythme actuel, l’année finirait vers ' + Env(a.pb) + ' pour ' + Mc(a.vo) + ' votés.', [['suivi', 'Voir les lignes', a], ['si:chapitre', 'Que faire ?']]],
    'lignes-depassees': a => [a.n > 1 ? a.n + ' lignes dépassées, mais leur chapitre suffit' : 'Une ligne dépassée, mais son chapitre suffit', a.exemples.map(esc).join(', ') + '.', [['suivi', 'Voir les lignes', a], ['si:ligne', 'Est-ce grave ?']]],
    'recettes-retard': a => [Mc(a.montant) + ' de recettes ' + (a.sec === 'investissement' ? 'd’investissement ' : '') + 'se font attendre', a.exemples.map(esc).join(', ') + '.', [['suivi', 'Voir les recettes', a, 'R'], ['si:recette', 'Que faire ?']]],
    'projets-dormants': a => [a.n > 1 ? a.n + ' projets votés, rien d’engagé' : 'Un projet voté, rien d’engagé', a.exemples.map(esc).join(', ') + ' : ' + Mc(a.montant) + '. À relancer, ou à reporter.', [['suivi', 'Voir les lignes', a]]]
  };
  function vuePoint() {
    const av = AV(), P = K.point(LIG, av), [titre, suite] = reponsePoint(P), A = K.attention(LIG, av), Fo = chapUtiles(P.chapF), In = chapUtiles(P.chapI).filter(c => c.code !== '16');
    const V = OFF && !EX.demo ? OF.controles(OFF, LIG, Nn()) : null, nV = V ? V.notifie.filter(x => Math.abs(x.ecart) > 100).length + V.oubliees.length + V.ecarts.length : 0;
    const maint = new Date().toISOString().slice(0, 10), D = K.dates(Np(), {}).filter(d => d.date >= maint).slice(0, 3);
    let h = '<main class="page point" data-novocab><section class="rep"><h2>' + titre + '</h2><p class="grande">' + suite + '</p>' + (EX.dateDevinee && P.reponse !== 'sans-execution' ? '<p class="date-c"><b>De quand datent ces chiffres ?</b> Le fichier ne le dit pas. L’outil suppose ' + jour(EX.dateArrete) + ' : une autre date change l’estimation. <button type="button" class="lien" id="p-date">Indiquer la date</button></p>' : '') + '</section>';
    if (P.reponse === 'vide') return h + '<p><button type="button" class="btn pri" id="p-ouvrir">Ouvrir un fichier</button> <button type="button" class="btn" data-va="bp">Préparer le budget ' + Np() + '</button></p></main>';
    if (P.reponse === 'sans-execution') return h + '<p class="actes"><button type="button" class="btn pri" id="p-ouvrir">Ajouter l’export du logiciel</button> <button type="button" class="btn" data-va="fleuve">D’où vient l’argent ?</button> <button type="button" class="btn" data-va="bp">Préparer le budget ' + Np() + '</button></p>' +
      [['fonctionnement', P.chapF], ['investissement', P.chapI]].map(([s, L]) => { const T = L.filter(c => c.vo).sort((a, b) => b.vo - a.vo), m = Math.max(1, ...T.map(c => c.vo)); return T.length ? '<section class="votes"><h3>Ce qui est voté en ' + s + '</h3><ul>' + T.map(c => '<li><b title="' + esc(c.nom) + ' (chapitre ' + esc(c.code) + ')">' + esc(nomChap(c)) + '</b><i aria-hidden="true"><u style="width:' + (c.vo / m * 100).toFixed(1) + '%"></u></i><span>' + E(c.vo) + '</span></li>').join('') + '</ul></section>' : ''; }).join('') + '</main>';   // nosec : esc()
    h += '<section class="bassin" data-tuto="vases"><h3>Ce qui reste dans chaque chapitre de fonctionnement</h3><p class="lg">L’eau, c’est ce qui n’est ni payé ni commandé. ' + (av < .995 ? 'Le trait, c’est la part de l’année qui reste : ' + nf0.format((1 - av) * 100) + ' %. ' : '') + 'Entre deux chapitres, la vanne est fermée : seul le conseil peut l’ouvrir.' + (P.chapF.length > Fo.length ? ' ' + (P.chapF.length - Fo.length > 1 ? 'Les ' + (P.chapF.length - Fo.length) + ' plus petits chapitres sont' : 'Le plus petit chapitre est') + ' seulement dans le tableau, en bas.' : '') + (echelle(Fo, av) < 1 ? ' Le haut des vases vaut ' + nf0.format(echelle(Fo, av) * 100) + ' % du voté.' : '') + '</p>' + vasesHTML('v-f', Fo, av, 'fonctionnement') +
      '<p class="methode">Utilisé : ' + Mc(P.F.u) + ' sur ' + Mc(P.F.vo) + ' votés (' + nf0.format(P.F.u / (P.F.vo || 1) * 100) + ' %). <button type="button" class="lien" id="p-methode">Comment la fin d’année est estimée</button> <button type="button" class="lien" data-va="caisse">Et sur le compte en banque ?</button></p></section>';
    h += '<div class="deux"><section data-tuto="attention"><h3>' + (A.length ? 'À regarder' : 'Rien à signaler') + '</h3>' + (A.length ? '<ul class="alertes">' + A.slice(0, 5).map((a, i) => { const [t, s, b] = ALERTE[a.type](a); return '<li class="g' + a.g + '"><b>' + t + '</b><p>' + s + '</p><p>' + b.map(([v, l, , sens]) => '<button type="button" class="btn" data-al="' + i + '" data-va="' + v + '"' + (sens ? ' data-s="' + sens + '"' : '') + '>' + l + '</button>').join(' ') + '</p></li>'; }).join('') + '</ul>' : '<p>Aucun chapitre dépassé, aucune recette en retard.</p>') +
        (!OFF && !EX.demo ? '<div class="rattache"><b>Ajouter les comptes officiels</b><p class="lg">Le réalisé de l’année d’avant, les dotations notifiées et la comparaison avec les communes de même taille.</p>' + champColl('c-ratt', 'Nom ou code postal') + '</div>' : '') +
        (nV ? '<p class="verif-o"><button type="button" class="lien" id="p-vrai">Comparer ce budget aux comptes officiels : ' + nV + ' point' + (nV > 1 ? 's' : '') + ' à vérifier</button></p>' : '') + '</section>' +
      '<section><h3>Les recettes</h3><p>' + Mc(P.FR.re) + ' encaissés sur ' + Mc(P.FR.vo) + ' attendus en fonctionnement.</p><span class="fil-r" aria-hidden="true"><i style="width:' + Math.min(100, P.FR.re / (P.FR.vo || 1) * 100).toFixed(1) + '%"></i><b style="left:' + (av * 100).toFixed(1) + '%"></b></span>' +
        '<h3>Les prochaines dates</h3><ul class="dates">' + D.map(d => '<li><b>' + moisDe(d.date) + '</b> ' + esc(d.quoi) + ' ' + refT(d.ref) + '</li>').join('') + '</ul><p><button type="button" class="lien" data-va="avant">Toutes les dates</button></p></section></div>';
    if (In.length) h += '<section class="bassin petit"><h3>Investissement</h3><p class="lg">' + Mc(P.I.u) + ' engagés sur ' + Mc(P.I.vo) + ' votés, dont ' + Mc(P.I.re) + ' déjà payés. Un chantier avance par à-coups : aucun rythme n’est calculé.</p>' + vasesHTML('v-i', In, null, 'investissement') + '</section>';
    h += '<details class="detail"><summary>Les chapitres en chiffres</summary><table class="simple"><thead><tr><th scope="col">Chapitre</th><th scope="col">Voté</th><th scope="col">Engagé</th><th scope="col">Réalisé</th><th scope="col">Reste</th><th scope="col">Fin d’année estimée</th></tr></thead><tbody>' + P.chapF.concat(P.chapI).map(c => '<tr><th scope="row">' + esc(c.code + ' ' + c.nom) + '</th><td>' + E(c.vo) + '</td><td>' + E(c.en) + '</td><td>' + E(c.re) + '</td><td>' + E(c.reste) + '</td><td>' + (c.sec === 'investissement' ? '—' : E(c.pb)) + '</td></tr>').join('') + '</tbody></table></details>';
    return h + '</main>';
  }
  function brancherPoint() {
    const pd = $('#p-date'); if (pd) pd.addEventListener('click', () => { const i = $('#i-date'); i.scrollIntoView({ block: 'center' }); i.focus(); try { i.showPicker(); } catch (e) { /* la saisie au clavier suffit */ } });
    const av = AV(), P = K.point(LIG, av), A = K.attention(LIG, av); dessinerVases('v-f', chapUtiles(P.chapF), av); dessinerVases('v-i', chapUtiles(P.chapI).filter(c => c.code !== '16'), null);
    document.querySelectorAll('[data-chap]').forEach(b => b.addEventListener('click', () => { S.q = ''; S.com = 'all'; S.svc = 'all'; S.sens = 'D'; S.sec = b.dataset.secv; S.alertes = false; montrerLignes(LIG.filter(l => l.pol === b.dataset.chap && l.sec === b.dataset.secv).map(l => l.id)); }));
    document.querySelectorAll('[data-al]').forEach(b => b.addEventListener('click', () => { const a = A[+b.dataset.al], v = b.dataset.va; if (v.startsWith('si:')) { S.si = v.slice(3); aller('si'); return; } S.com = 'all'; S.svc = 'all'; S.q = ''; S.sec = a.sec || 'all'; S.sens = b.dataset.s || 'D'; if (v === 'suivi') montrerLignes(a.lignes); else { S.alertes = false; S.plies = []; aller(v); } }));
    if ($('#p-ouvrir')) $('#p-ouvrir').addEventListener('click', () => $('#b-nouv').click());
    if ($('#p-methode')) $('#p-methode').addEventListener('click', () => tiroir('Comment la fin d’année est estimée', '<p><b>Les comptes payés au fil de l’année</b> (énergie, fournitures, entretien, salaires…) sont prolongés au rythme constaté depuis janvier.</p><p><b>Les autres</b> (subventions, contributions, assurances, taxes, intérêts…) tombent en une ou deux fois. Par prudence, ils sont comptés comme dépensés en entier.</p><p>Une dépense déjà engagée compte toujours. Avant la fin mars, aucun rythme n’est prolongé.</p><p>C’est une estimation : elle ignore les saisons. Un hiver froid, une facture en retard ou un départ d’agent la font bouger.</p>'));
    if ($('#c-ratt')) brancherColl('c-ratt', async c => { try { const o = await comptesDe(c); retenir(o); const n = joindreOfficiel(EX); stocker(EX); marquerModifie(); charger(EX); toast('Comptes officiels de ' + c.nom + ' ajoutés' + (n ? ', avec le réalisé ' + o.an + ' sur ' + n + ' ligne' + (n > 1 ? 's' : '') : '') + '.'); } catch (e) { toast(e.message); } });
    if ($('#p-vrai')) $('#p-vrai').addEventListener('click', tiroirVraisemblance);
  }
  function montrerLignes(ids) { S.ids = ids && ids.length ? ids : null; S.plies = []; S.alertes = false; aller('suivi'); }
  function tiroirVraisemblance() {
    const V = OF.controles(OFF, LIG, Nn()), n = V.notifie.filter(x => Math.abs(x.ecart) > 100), S_ = s => s === 'D' ? 'dépense' : 'recette';
    tiroir('Ce budget face aux comptes officiels', '<p>L’outil compare le voté ' + Nn() + ' aux dotations notifiées et aux comptes ' + OFF.an + '. Il signale, il ne corrige rien : un écart peut être voulu.</p>' +
      (n.length ? '<h4>Dotations notifiées en ' + Nn() + '</h4><table class="simple"><thead><tr><th scope="col"></th><th scope="col">Notifié</th><th scope="col">Au budget</th></tr></thead><tbody>' + n.map(x => '<tr><th scope="row">' + esc(x.nom) + '</th><td>' + E(x.notifie) + '</td><td>' + (x.absent ? 'compte ' + x.compte + ' absent' : E(x.budget)) + '</td></tr>').join('') + '</tbody></table>' : '') +
      (V.oubliees.length ? '<h4>Présent en ' + OFF.an + ', absent du budget</h4><table class="simple"><tbody>' + V.oubliees.slice(0, 15).map(x => '<tr><th scope="row"><code>' + x.compte + '</code> ' + esc(PLAN[x.compte] || '') + ' (' + S_(x.sens) + ')</th><td>' + E(x.realise) + '</td></tr>').join('') + '</tbody></table>' : '') +
      (V.ecarts.length ? '<h4>Très loin de ' + OFF.an + '</h4><table class="simple"><thead><tr><th scope="col"></th><th scope="col">Réalisé ' + OFF.an + '</th><th scope="col">Voté ' + Nn() + '</th></tr></thead><tbody>' + V.ecarts.slice(0, 15).map(x => '<tr><th scope="row">' + esc(x.nl) + ' (' + S_(x.sens) + ')</th><td>' + E(x.realise) + '</td><td>' + E(x.budget) + '</td></tr>').join('') + '</tbody></table>' : '') + '<p class="src">Écarts signalés : au moins 25 %, 1 000 € et 0,3 % de la section.</p>');
  }

  /* ==========================================================================
     PEUT-ON DÉPENSER ?
     ========================================================================== */
  const IDEES = ['Réparer la chaudière de l’école, 4 500 €', '3 ordinateurs à 800 €', 'Élagage devant la mairie, 2 300 €', 'Remplacer le camion, 28 000 €'];
  function vueDepenser() {
    const D = S.dep || (S.dep = { t: '', m: null, id: null }), av = AV(), N = notees(), ctx = contexte();
    let h = '<main class="page depenser" data-novocab><h2>Peut-on dépenser ?</h2><form class="phrase-d" id="d-f"><label for="d-t">Écrire la dépense avec son montant, avec des mots ordinaires</label><div><input id="d-t" type="text" autocomplete="off" value="' + esc(D.t) + '" placeholder="Réparer la chaudière de l’école, 4 500 €" data-tuto="phrase"><button class="btn pri" type="submit">Répondre</button></div></form>';
    if (!D.t) h += '<p class="idees">Pour essayer : ' + IDEES.map(x => '<button type="button" class="lien" data-idee="' + esc(x) + '">' + x + '</button>').join('<span aria-hidden="true">, </span>') + '</p>';
    else {
      const c = K.comprendre(D.t, LIG), mt = D.m != null ? D.m : c.montant, id = D.id || (c.lignes[0] && c.lignes[0].id), r = mt && id ? K.peutOnDepenser(mt, id, LIG, { notees: N, av, virements: ctx.virements }) : null;
      const prop = c.lignes.map(x => LIG.find(l => l.id === x.id)), autres = LIG.filter(l => l.m.D.vo || l.m.D.en || l.m.D.re).filter(l => !prop.includes(l)).sort((a, b) => K.nom(a).localeCompare(K.nom(b), 'fr')), opt = l => '<option value="' + esc(l.id) + '"' + (l.id === id ? ' selected' : '') + '>' + esc(K.nom(l) + (l.svc ? ', ' + l.svc : '') + ' (' + l.ac + (l.sec === 'investissement' ? ', investissement' : '') + ')') + '</option>';
      h += '<div class="compris"><label>Montant <input id="d-m" inputmode="decimal" value="' + (mt ? nf2.format(mt / 100) : '') + '"' + (mt ? '' : ' class="manque" placeholder="à indiquer"') + '> €</label>' + (c.quantite && D.m == null ? '<span>' + c.quantite + ' × ' + E(c.unitaire) + '</span>' : '') +
        '<label>Sur la ligne <select id="d-l">' + (id ? '' : '<option value="">à choisir</option>') + (prop.length ? '<optgroup label="Lignes qui correspondent">' + prop.map(opt).join('') + '</optgroup>' : '') + '<optgroup label="Toutes les lignes">' + autres.map(opt).join('') + '</optgroup></select></label></div>' +
        (!c.lignes.length && !D.id ? '<p class="doute">Aucune ligne ne ressemble à ces mots. Choisir la bonne dans la liste.</p>' : c.nature === null && !D.id ? '<p class="doute">Réparer se paie en fonctionnement, acheter ou refaire à neuf en investissement. Vérifier la ligne.</p>' : '');
      if (r) h += reponseDepense(r, mt, D, ctx);
      else if (!mt) h += '<p class="doute">Il manque le montant.</p>';
    }
    if (N.length) h += '<section class="notees"><h3>Dépenses notées, pas encore dans le fichier</h3><p class="lg">Elles sont déjà retirées de ce qui reste. Quand le prochain export les contient, les cocher comme comptées.</p><table class="simple"><tbody>' + N.map((n, i) => { const l = LIG.find(x => x.id === n.id); return '<tr><th scope="row">' + esc(n.quoi) + '<small>' + esc(l ? K.nom(l) : 'ligne absente du fichier') + ', le ' + jour(n.date) + '</small></th><td>' + E(n.montant) + '</td><td><button type="button" class="btn" data-not="' + i + '">Comptée dans le fichier</button></td></tr>'; }).join('') + '<tr class="tot"><th scope="row">Total</th><td>' + E(N.reduce((a, n) => a + n.montant, 0)) + '</td><td></td></tr></tbody></table></section>';
    return h + '</main>';
  }
  function reponseDepense(r, mt, D, ctx) {
    const l = LIG.find(x => x.id === r.ligne), ch = nomChap({ code: r.chap, nom: r.chapNom }), art = ctx.vote === 'article';
    const T = { ligne: ['Oui.', 'Il reste ' + E(r.resteLigne) + ' sur « ' + esc(K.nom(l)) + ' ». Après cette dépense : <b>' + E(r.resteLigne - mt) + '</b>.'],
      chapitre: [art ? 'Oui, après une décision de virement.' : 'Oui, grâce au chapitre.', 'La ligne ne suffit pas : ' + (r.resteLigne > 0 ? 'il n’y reste que ' + E(r.resteLigne) : 'elle est épuisée') + '. Mais le chapitre « ' + esc(ch) + ' » garde ' + E(r.resteChapitre) + '. ' + (art ? 'Le budget est voté par article : le maire ou le président signe d’abord un virement dans le chapitre. ' : 'Le budget se vote par chapitre, la dépense passe. ') + refT('L1612-28')],
      virement: [ctx.virements === 'oui' ? 'Oui, avec un virement entre chapitres.' : 'Peut-être, avec un virement entre chapitres.', 'Il manque <b>' + E(r.manqueChapitre) + '</b> au chapitre « ' + esc(ch) + ' ». Le maire ou le président peut les prendre sur un autre chapitre, ' + (ctx.virements === 'oui' ? 'comme le conseil l’a autorisé' : 'si le conseil l’a autorisé en votant le budget') + '. Au plus 7,5 % des dépenses réelles de la section, soit ' + E(r.plafondVirement) + ' sur l’année, virements déjà faits compris. ' + refT('L1612-28')],
      ajustement: ['Pas encore.', 'Il manque <b>' + E(r.manqueChapitre) + '</b> au chapitre « ' + esc(ch) + ' »' + (r.chap === '012' ? ', et les crédits de personnel ne se virent pas' : '') + '. Le conseil doit d’abord voter une décision modificative. ' + refT('L1612-26')] };
    const [t, s] = T[r.reponse], act = '<button type="button" class="btn pri" id="d-noter">Noter cette dépense</button>', aj = '<button type="button" class="btn' + (r.reponse === 'ajustement' ? ' pri' : '') + '" id="d-ajuster">Préparer l’ajustement</button>';
    return '<section class="rep-d r-' + r.reponse + '" aria-live="polite"><div class="rep-dt"><p class="oui">' + t + '</p><p>' + s + '</p>' + (r.aPrevoir ? '<p class="prudence">Attention : d’ici le 31 décembre, ce chapitre devrait encore dépenser environ ' + Env(r.avenir) + '. Il manquerait alors ' + Env(r.aPrevoir) + '.</p>' : '') +
      '<p class="actes">' + (r.reponse === 'ajustement' ? aj + ' ' + act.replace(' pri', '') : act + (r.reponse === 'virement' ? ' ' + aj : '')) + ' <a class="btn" href="' + LIEN_ACHAT + '" target="_blank" rel="noopener">Comment acheter ?</a></p>' +
      '<details class="regle"><summary>Les règles de vote de ce budget</summary><p>Elles sont écrites dans la délibération du budget.</p><label>Voté par <select id="d-vote"><option value="chapitre">chapitre (le cas général)</option><option value="article"' + (art ? ' selected' : '') + '>article</option></select></label><label>Virements entre chapitres autorisés <select id="d-vir">' + [['inconnu', 'je ne sais pas'], ['oui', 'oui'], ['non', 'non']].map(([v, x]) => '<option value="' + v + '"' + (ctx.virements === v ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label></details></div>' +
      '<div class="vases trois" id="v-d"><canvas aria-hidden="true"></canvas><ul>' + [['La ligne', r.resteLigne], ['Le reste du chapitre', r.resteChapitre - r.resteLigne], ['Les autres chapitres', r.resteAutres]].map(([n, v]) => '<li><b>' + n + '</b><span>' + (v < 0 ? 'manque ' + Mc(-v) : Mc(v)) + '</span></li>').join('') + '</ul></div></section>';
  }
  function dessinerDepense() {
    const z = $('#v-d'); if (!z) return; const D = S.dep, c = K.comprendre(D.t, LIG), mt = D.m != null ? D.m : c.montant, id = D.id || c.lignes[0].id, ctx = contexte(), r = K.peutOnDepenser(mt, id, LIG, { notees: notees(), av: AV(), virements: ctx.virements });
    const a = [Math.max(0, r.resteLigne), Math.max(0, r.resteChapitre - Math.max(0, r.resteLigne)), Math.max(0, r.resteAutres)], b = a.slice(); let m = mt;
    for (let i = 0; i < 3 && m > 0; i++) { if (i === 2 && r.reponse !== 'virement') break; const p = Math.min(b[i], m); b[i] -= p; m -= p; }
    // chaque vase a son échelle : la ligne et le chapitre se comparent à la dépense, les autres chapitres à eux-mêmes
    const ech = [Math.max(a[0], mt) * 1.15, Math.max(a[1], mt) * 1.15, Math.max(a[2], mt) * 1.15], cv = z.querySelector('canvas'), ul = z.querySelector('ul'), W = z.clientWidth, w = (W - 2 * 44 - 4) / 3; let x = 2;
    const V = a.map((v, i) => { const o = { x, w, part: b[i] / ech[i], etat: i === 0 && m > 0 ? 'depasse' : 'ok', vanne: i === 0 ? (ctx.vote === 'article' && r.reponse !== 'chapitre' ? 'fermee' : 'ouverte') : i === 1 ? (r.reponse === 'virement' ? 'ouverte' : 'fermee') : null, fort: i === 0 }; ul.children[i].style.left = x + 'px'; ul.children[i].style.width = w + 'px'; x += w + 44; return o; });
    scene(Eau.vases(cv, V, { depart: a.map((v, i) => v / ech[i]), goutte: S.goutte === false ? null : { vers: 0, taille: Math.min(1, mt / ech[0]) }, haut: 46 })); S.goutte = false;
  }
  function brancherDepenser() {
    const D = S.dep, re = (g) => { S.goutte = g !== false; rendre(); }, poser = t => { S.dep = { t: t.trim(), m: null, id: null }; re(); const i = $('#d-t'); if (i) i.focus({ preventScroll: true }); };
    $('#d-f').addEventListener('submit', e => { e.preventDefault(); poser($('#d-t').value); }); document.querySelectorAll('[data-idee]').forEach(b => b.addEventListener('click', () => poser(b.dataset.idee)));
    const m = $('#d-m'); if (m) m.addEventListener('change', () => { try { const v = saisieNombre(m.value); D.m = v > 0 ? Math.round(v * 100) : null; } catch (e) { toast('Montant illisible. Exemple : 4 500'); return; } re(); });
    const s = $('#d-l'); if (s) s.addEventListener('change', () => { D.id = s.value || null; re(); });
    for (const [q, k] of [['#d-vote', 'vote'], ['#d-vir', 'virements']]) { const x = $(q); if (x) x.addEventListener('change', () => { ecrire('contexte', Object.assign(contexte(), { [k]: x.value })); marquerModifie(); re(false); }); }
    const cur = () => { const c = K.comprendre(D.t, LIG); return { mt: D.m != null ? D.m : c.montant, id: D.id || c.lignes[0].id }; };
    const n = $('#d-noter'); if (n) n.addEventListener('click', () => { const { mt, id } = cur(); ecrire('notees', notees().concat({ id, montant: mt, quoi: D.t.slice(0, 200), date: new Date().toISOString().slice(0, 10) })); marquerModifie(); S.dep = { t: '', m: null, id: null }; rendre(); toast('Dépense notée. Elle est retirée de ce qui reste.'); });
    const a = $('#d-ajuster'); if (a) a.addEventListener('click', () => { const { mt, id } = cur(), r = K.peutOnDepenser(mt, id, LIG, { notees: notees(), av: AV(), virements: contexte().virements }), e = Object.assign({}, entries[id]); e.dmd = Math.round(((e.dmd || 0) + (r.manqueChapitre || mt) / 100) * 100) / 100; e.dmn = [e.dmn, D.t].filter(Boolean).join(' ; ').slice(0, 1000); entries[id] = e; enregistrer(); S.com = 'all'; S.svc = 'all'; S.sens = 'D'; S.sec = 'all'; S.q = ''; S.plies = []; S.ids = [id]; aller('dm'); toast('Besoin de ' + E(r.manqueChapitre || mt) + ' ajouté. Reste à trouver la recette ou l’économie en face.'); });
    document.querySelectorAll('[data-not]').forEach(b => b.addEventListener('click', () => { const N = notees(); N.splice(+b.dataset.not, 1); ecrire('notees', N); marquerModifie(); rendre(); }));
    dessinerDepense();
  }

  /* ==========================================================================
     AVANT LE VOTE : le quart d'investissement, les restes à réaliser, les dates
     ========================================================================== */
  const typeColl = () => (lire('docs', {}).type || EX.typeColl || (OFF ? (OFF.type === 'C' ? 'commune' : OFF.type === 'S' ? 'syndicat' : 'cc') : 'commune'));
  /* restes à réaliser de l'année d'avant compris dans le voté : ceux du fichier s'il les distingue, sinon la case jaune */
  function rarRepris() { const s = lire('rar', null); if (s) return s; const R = {}; for (const l of EX.lignes) if (l.rp && l.sens === 'D' && l.sec === 'investissement') R[l.pol] = (R[l.pol] || 0) + Math.round(l.rp * 100); return R; }
  function vueAvant() {
    const Q = K.avantVote(LIG, rarRepris()), R = K.restesARealiser(LIG), hors = lire('rarHors', []), pris = lire('rarRec', []), vote = lire('dateVote', ''), dob = lire('dob', null), tc = typeColl(), avecDob = dob != null ? dob : tc !== 'commune' || !!(OFF && OFF.pop >= 3500);
    const D = K.dates(Np(), { vote, dob: avecDob }), sd = R.depenses.filter(x => !hors.includes(x.id)).reduce((a, x) => a + x.montant, 0), sr = R.recettes.filter(x => pris.includes(x.id)).reduce((a, x) => a + x.montant, 0);
    const eng = LIG.some(l => l.m.D.en);
    return '<main class="page avant" data-novocab><h2>Avant le vote du budget ' + Np() + '</h2><p class="grande">' + (Q.total.quart ? 'Dès janvier, le conseil peut autoriser jusqu’à <b>' + E(Q.total.quart) + '</b> d’investissement.' : 'Aucun crédit d’investissement ' + Nn() + ' dans le fichier.') + '</p>' +
      (Q.chapitres.length ? '<section><h3>Le quart de l’investissement ' + Nn() + '</h3><p class="lg">Budget et décisions modificatives comptent. Le remboursement de la dette est exclu. Les restes à réaliser repris de ' + N1() + ' aussi : les indiquer dans la case jaune. ' + refT('L1612-1') + '</p><div class="defile"><table class="simple"><thead><tr><th scope="col">Chapitre</th><th scope="col">Crédits ' + Nn() + '</th><th scope="col">dont restes de ' + N1() + '</th><th scope="col">Base</th><th scope="col">Quart</th></tr></thead><tbody>' +
        Q.chapitres.map(c => '<tr><th scope="row">' + esc(c.code + ' ' + c.nom) + '</th><td>' + E(c.vo) + '</td><td><input class="e" inputmode="decimal" data-rar="' + esc(c.code) + '" value="' + (c.rar ? nf2.format(c.rar / 100) : '') + '" placeholder="0" aria-label="Restes à réaliser ' + N1() + ' compris dans le chapitre ' + esc(c.code) + '"></td><td>' + E(c.base) + '</td><td><b>' + E(c.quart) + '</b></td></tr>').join('') +
        '<tr class="tot"><th scope="row">Total</th><td>' + E(Q.total.vo) + '</td><td>' + E(Q.total.rar) + '</td><td>' + E(Q.total.base) + '</td><td>' + E(Q.total.quart) + '</td></tr></tbody></table></div><p class="actes"><button type="button" class="btn pri" id="a-quart">Délibération en Word</button></p>' +
        '<p class="lg">Sans délibération, la collectivité peut déjà payer le fonctionnement, dans la limite de ' + E(Q.fonctionnement) + ', et les échéances d’emprunt en capital. L’autorisation s’arrête au vote du budget, ou au 15 avril.</p></section>' : '') +
      '<section><h3>Les restes à réaliser de ' + Nn() + '</h3><p class="lg">Ce qui est commandé et pas encore payé au 31 décembre, en investissement. ' + refT('R1612-52') + ' ' + (eng ? 'Chiffres au ' + jour(EX.dateArrete) + ' : à refaire avec un export du 31 décembre.' : '<b>Le fichier ne contient pas de colonne « Engagé » : la liste ne peut pas être établie.</b>') + '</p>' +
        (R.depenses.length ? '<div class="deux"><div><h4>Dépenses</h4><ul class="coches">' + R.depenses.map(x => '<li><label><input type="checkbox" data-hors="' + esc(x.id) + '"' + (hors.includes(x.id) ? '' : ' checked') + '> <span>' + esc(x.nl) + '</span> <b>' + E(x.montant) + '</b></label></li>').join('') + '</ul></div>' +
          '<div><h4>Recettes, seulement si elles sont certaines</h4>' + (R.recettes.length ? '<ul class="coches">' + R.recettes.map(x => '<li><label><input type="checkbox" data-pris="' + esc(x.id) + '"' + (pris.includes(x.id) ? ' checked' : '') + '> <span>' + esc(x.nl) + '</span> <b>' + E(x.montant) + '</b></label></li>').join('') + '</ul>' : '<p>Aucune.</p>') + '</div></div><p class="solde-r">Dépenses ' + E(sd) + ', recettes ' + E(sr) + '. ' + (sd > sr ? 'Il faudra <b>' + E(sd - sr) + '</b> pour les couvrir.' : 'Les recettes les couvrent.') + '</p><p class="actes"><button type="button" class="btn pri" id="a-rar">État à signer en Word</button></p>' : eng ? '<p>Rien d’engagé et non payé.</p>' : '') + '</section>' +
      '<section><h3>Les dates à tenir</h3><p class="regl"><label>Date du vote envisagée <input type="date" id="a-vote" value="' + esc(vote) + '" min="' + Np() + '-01-01" max="' + Np() + '-12-31"></label><label><input type="checkbox" id="a-dob"' + (avecDob ? ' checked' : '') + '> Débat d’orientation obligatoire</label></p><p class="lg">' + esc(C.TYPES_COLL[tc] ? C.TYPES_COLL[tc].dob : '') + '</p><ol class="frise">' + D.map(d => '<li class="' + (d.limite ? 'limite' : d.vote ? 'vote' : '') + '"><b>' + moisDe(d.date) + '</b><span>' + esc(d.quoi) + ' ' + refT(d.ref) + '</span></li>').join('') + '</ol><p class="actes"><button type="button" class="btn" id="a-ics">Ajouter à l’agenda</button></p></section></main>';
  }
  function brancherAvant() {
    document.querySelectorAll('[data-rar]').forEach(i => i.addEventListener('change', () => { const r = rarRepris(); try { const v = saisieNombre(i.value); if (v > 0) r[i.dataset.rar] = Math.round(v * 100); else delete r[i.dataset.rar]; } catch (e) { toast('Montant illisible. Exemple : 12 500'); return; } ecrire('rar', r); marquerModifie(); const y = scrollY; rendre(); scrollTo(0, y); }));
    const bas = (sel, cle, k) => document.querySelectorAll(sel).forEach(i => i.addEventListener('change', () => { let L = lire(cle, []); const id = i.dataset[k], dedans = k === 'hors' ? !i.checked : i.checked; L = L.filter(x => x !== id).concat(dedans ? [id] : []); ecrire(cle, L); marquerModifie(); const y = scrollY; rendre(); scrollTo(0, y); }));
    bas('[data-hors]', 'rarHors', 'hors'); bas('[data-pris]', 'rarRec', 'pris');
    $('#a-vote').addEventListener('change', e => { if (e.target.value && e.target.value.slice(0, 4) !== String(Np())) return; ecrire('dateVote', e.target.value); marquerModifie(); const y = scrollY; rendre(); scrollTo(0, y); });
    $('#a-dob').addEventListener('change', e => { ecrire('dob', e.target.checked); marquerModifie(); const y = scrollY; rendre(); scrollTo(0, y); });
    $('#a-ics').addEventListener('click', () => { const dob = $('#a-dob').checked; telecharger('Dates_budget_' + Np() + '.ics', K.agenda(K.dates(Np(), { vote: lire('dateVote', ''), dob }), EX.collectivite), 'text/calendar;charset=utf-8'); toast('Fichier téléchargé : l’ouvrir pour ajouter les dates à l’agenda.'); });
    if ($('#a-quart')) $('#a-quart').addEventListener('click', () => wordAvant('quart')); if ($('#a-rar')) $('#a-rar').addEventListener('click', () => wordAvant('rar'));
  }
  function wordAvant(quoi) {
    const Q = K.avantVote(LIG, rarRepris()), R = K.restesARealiser(LIG), hors = lire('rarHors', []), pris = lire('rarRec', []), pref = lire('docs', {});
    const Mx = { type: typeColl(), nom: pref.nom || EX.collectivite || '', seance: '', signataire: pref.signataire || '', docs: [quoi], quart: Q, rar: { depenses: R.depenses.filter(x => !hors.includes(x.id)), recettes: R.recettes.filter(x => pris.includes(x.id)) } };
    telecharger((quoi === 'quart' ? 'Deliberation_investir_avant_le_vote_' + Np() : 'Etat_des_restes_a_realiser_' + Nn()) + '.docx', C.ecrireDocsCollectivite(C.donneesDocsCollectivite(LIG, entries, EX), Mx), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); toast('Document téléchargé. Ce qui reste à écrire est surligné en jaune.');
  }

  /* ==========================================================================
     DOCUMENTS
     ========================================================================== */
  function vueDocuments() {
    const g = (id, t, s, bt) => '<li><div><b>' + t + '</b><p>' + s + '</p></div><button type="button" class="btn' + (bt && bt[1] ? ' pri' : '') + '" id="' + id + '">' + (bt ? bt[0] : 'Télécharger') + '</button></li>';
    const D = DOSSIERS(), liste = { rapdm: 'rapport au conseil', dm: 'délibération', rob: 'rapport d’orientation' + (OFF && !EX.demo ? ' avec les comptes officiels' : ''), dob: 'délibération', quart: 'délibération, avec le calcul du quart par chapitre', rapbp: 'rapport au conseil', presentation: 'présentation brève à mettre en ligne', bp: 'délibération du budget', taux: 'taux d’imposition', virements: 'mouvements entre chapitres', rapcfu: 'rapport au conseil', cfu: 'compte financier unique', affectation: 'affectation du résultat', rar: 'restes à réaliser' };
    const dl = K.limiteVote(Np()), quand = { ajuster: 'Jusqu’au 31 décembre ' + Nn(), orienter: 'Dans les dix semaines avant le vote', quart: 'Avant le vote, pour investir dès janvier', voter: 'Avant le ' + moisDe(dl), comptes: 'Au plus tard le 30 juin ' + Np() };
    const ds = Object.entries(D).filter(([k]) => !EX.sansBudget || k === 'voter' || k === 'orienter').map(([k, [t, L]]) => '<li><div><b>' + esc(t) + '</b><p>' + L.map(x => liste[x]).join(', ').replace(/^./, c => c.toUpperCase()) + '.</p><p class="quand">' + quand[k] + '</p></div><button type="button" class="btn" data-dossier="' + k + '">Préparer le dossier</button></li>').join('');
    return '<main class="page documents" data-novocab data-tuto="documents"><h2>Documents</h2><p class="grande">Les chiffres sont déjà dedans. Ce qui reste à écrire est surligné en jaune.</p><h3>Pour les élus</h3><ul class="docs">' +
      g('b-conseil', 'La présentation au conseil', 'Plein écran, une phrase par scène, avec le fleuve du budget.', ['Présenter', 1]) + (EX.sansBudget ? '' : g('b-point', 'Le point budget', 'Une page : où en est le budget ' + Nn() + ', ce qui demande attention, les prochaines dates.', ['Imprimer'])) + g('b-synth', 'La synthèse pour les élus', 'Recto verso : l’évolution jusqu’au budget ' + Np() + ', trois messages, ce qui bouge.', ['Imprimer']) + g('b-fleuve', 'Le fleuve du budget', 'Une affiche : d’où vient l’argent, où il va. Aussi en image, pour le bulletin ou le site.', ['Voir']) +
      '</ul><h3>Un dossier par conseil</h3><p class="lg">Rapport et délibérations dans un seul Word, prêts à relire.</p><ul class="docs">' + ds + '</ul><p><button type="button" class="lien" id="b-rapports">Choisir les documents un par un</button></p><h3>Pour la préfecture</h3><ul class="docs">' + g('b-pref', 'La vérification avant l’envoi', 'Équilibre, écritures d’ordre, comptes du plan M57 : ce que la préfecture regarde d’abord. Puis le fichier XML à ouvrir dans TotEM.', ['Vérifier']) + '</ul>'+'<h3>Pour continuer ailleurs</h3><ul class="docs">' + g('b-relais', 'Le cahier de relais', 'Pour une absence, un départ ou des congés : où en est le budget, les prochaines dates, qui appeler.', ['Préparer']) +
      g('b-xlsx', 'Toutes les lignes dans Excel', 'Le voté, l’engagé, le réalisé et les propositions.') + g('b-csv', 'Fichier CSV', 'Pour un autre logiciel.') + '</ul></main>';
  }
  function brancherDocuments() {
    const cl = (s, f) => { const b = $(s); if (b) b.addEventListener('click', f); };
    cl('#b-conseil', () => { const M_ = mesuresFl(), X = etatFl(); if (!M_.length) { toast('Aucun montant à présenter.'); return; } if (!M_.some(m => m[0] === X.mes)) X.mes = M_[0][0]; conseil(); }); cl('#b-fleuve', () => aller('fleuve')); cl('#b-point', imprimerPoint); cl('#b-synth', imprimerSynthese); cl('#b-rapports', () => tiroirDocsCollectivite()); cl('#b-xlsx', exporterXlsx); cl('#b-csv', exporterCSV); cl('#b-pref', () => tiroirPrefecture()); cl('#b-relais', tiroirRelais);
    document.querySelectorAll('[data-dossier]').forEach(b => b.addEventListener('click', () => tiroirDocsCollectivite(b.dataset.dossier)));
  }
  function imprimerPoint() {
    const av = AV(), P = K.point(LIG, av), A = K.attention(LIG, av), [t, s] = reponsePoint(P), Fo = chapUtiles(P.chapF), D = K.dates(Np(), { vote: lire('dateVote', '') }).filter(d => d.date >= (EX.dateArrete || '')).slice(0, 4);
    const barre = c => { const u = Math.min(100, c.u / (c.vo || 1) * 100); return '<tr><th scope="row">' + esc(nomChap(c)) + '</th><td class="pb"><i style="width:' + u.toFixed(1) + '%"' + (c.reste < -50 ? ' class="d"' : '') + '></i>' + (av != null && c.sec !== 'investissement' ? '<b style="left:' + (av * 100).toFixed(1) + '%"></b>' : '') + '</td><td>' + Mc(c.vo) + '</td><td>' + (c.reste < -50 ? '−' + Mc(-c.reste) : Mc(c.reste)) + '</td></tr>'; };
    syImprimer('<article class="pg point-p" data-novocab><header><b>' + esc(EX.collectivite || '') + '</b><span>Budget ' + Nn() + ', chiffres au ' + jour(EX.dateArrete) + '</span></header>' + (EX.demo ? '<p class="ex">Exemple inventé</p>' : '') + '<h2>' + t + '</h2><p class="gd">' + s + '</p><h3>Fonctionnement : ce qui est utilisé, ce qui reste</h3><table><thead><tr><th></th><th>Le trait marque la part de l’année écoulée</th><th>Voté</th><th>Reste</th></tr></thead><tbody>' + Fo.map(barre).join('') + '</tbody></table>' +
      '<h3>Investissement</h3><p>' + Mc(P.I.vo) + ' votés, ' + Mc(P.I.u) + ' engagés, ' + Mc(P.I.re) + ' payés.</p><h3>' + (A.length ? 'À regarder' : 'Rien à signaler') + '</h3><ul>' + A.slice(0, 4).map(a => { const x = ALERTE[a.type](a); return '<li><b>' + x[0] + '.</b> ' + x[1] + '</li>'; }).join('') + '</ul><h3>Les prochaines dates</h3><ul>' + D.map(d => '<li><b>' + moisDe(d.date) + '</b> : ' + esc(d.quoi) + '</li>').join('') + '</ul><footer>Produit avec Cycle budgétaire v' + APP_VERSION + '. La fin d’année est une estimation : elle prolonge le rythme des dépenses courantes.</footer></article>');
  }

  /* ==========================================================================
     QUE FAIRE SI… ?
     ========================================================================== */
  const refT = r => '<button type="button" class="art" data-art="' + r + '" title="Lire le texte officiel">art. ' + r.replace(/^([LR])/, '$1. ') + '</button>';
  function lireArticle(r, passage) {
    const x = TXT[r]; if (!x) return; let c = esc(x.texte).split('\n').map(p => '<p>' + p + '</p>').join(''); if (passage) c = c.replace(esc(passage), '<mark>' + esc(passage) + '</mark>');
    const t = tiroir('Article ' + r.replace(/^([LR])/, '$1. '), '<p class="src">' + x.code.replace(/^c/, 'C') + ', version en vigueur depuis le ' + moisDe(x.depuis) + ', lue le ' + jour(x.lu) + '.</p><div class="loi">' + c + '</div><p><a href="' + x.lien + '" target="_blank" rel="noopener">Vérifier sur Légifrance</a></p>'); const m = t.querySelector('mark'); if (m) m.scrollIntoView({ block: 'center' });
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-art]'); if (b) { e.preventDefault(); lireArticle(b.dataset.art, b.dataset.p); } });
  function vueSi() {
    const q = K.sa(S.siq || '').split(/[^a-z0-9%]+/).filter(m => m.length > 2).map(m => m.length > 4 ? m.replace(/(ees|ee|es|s|e)$/, '') : m), L = SIT.map(s => ({ s, n: q.length ? q.filter(m => K.sa(s.q + ' ' + s.mots + ' ' + s.resume).includes(m)).length : 1 })).filter(x => x.n).sort((a, b) => b.n - a.n).map(x => x.s), ouv = SIT.find(s => s.id === S.si);
    let h = '<main class="page si" data-novocab><h2>Que faire si… ?</h2>';
    if (ouv) h += '<article class="cas"><button type="button" class="lien" id="si-r">Toutes les situations</button><h3>' + ouv.q + '</h3><p class="grande">' + ouv.resume + '</p><ol>' + ouv.faire.map(f => '<li>' + f.t + ' ' + (f.ref ? '<button type="button" class="art" data-art="' + f.ref + '" data-p="' + esc(f.p) + '">art. ' + f.ref.replace(/^([LR])/, '$1. ') + '</button>' : '<span class="conseil">conseil pratique</span>') + '</li>').join('') + '</ol>' + (ouv.eviter ? '<p class="eviter"><b>À éviter.</b> ' + ouv.eviter + '</p>' : '') + (ouv.aller && EX ? '<p class="actes"><button type="button" class="btn pri" id="si-go">' + ouv.aller[1] + '</button></p>' : '') + '<p class="src">Un doute ? Le conseiller aux décideurs locaux de la DGFiP et le contrôle de légalité de la préfecture répondent gratuitement. Ces fiches ne remplacent pas leur avis.</p></article>';
    else h += '<p class="grande">Choisir ce qui se passe, ou l’écrire.</p><label class="sr" for="si-q">Décrire la situation</label><input id="si-q" class="si-q" type="search" placeholder="facture de décembre, chapitre vide…" value="' + esc(S.siq || '') + '" autocomplete="off"><ul class="situations">' + (L.length ? L : SIT).map(s => '<li><button type="button" data-si="' + s.id + '"><b>' + s.q + '</b><span>' + s.resume + '</span></button></li>').join('') + '</ul>' + (L.length ? '' : '<p class="doute" role="status">Aucune situation ne correspond : voici la liste complète.</p>');
    return h + '</main>';
  }
  function brancherSi() {
    const q = $('#si-q'); if (q) q.addEventListener('input', () => { clearTimeout(brancherSi.t); brancherSi.t = setTimeout(() => { S.siq = q.value; rendre(); const n = $('#si-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 220); });
    document.querySelectorAll('[data-si]').forEach(b => b.addEventListener('click', () => { S.si = b.dataset.si; rendre(); scrollTo(0, 0); }));
    if ($('#si-r')) $('#si-r').addEventListener('click', () => { S.si = null; rendre(); });
    if ($('#si-go')) $('#si-go').addEventListener('click', () => { const s = SIT.find(x => x.id === S.si); S.si = null; if (s.aller[2]) S.sens = s.aller[2]; aller(s.aller[0]); });
  }

  /* ---------- exemple : une petite commune inventée, toujours à la dernière fin novembre passée ---------- */
  const NOM_COMMUNE = 'Valmorin-sur-Test';
  function chargerDemoCommune() {
    try {
      const d = new Date(), N = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear(), txt = window.CB_DEMO_COMMUNE.csv.replace(/\{N([+-]\d)?\}/g, (m, k) => N + (+k || 0));
      const rows = C.lireCSV(txt), ex = C.importerTableau([{ nom: '', lignes: rows, entete: 0 }], C.proposerCorrespondance(rows[0]), { plan: PLAN, regroupement: 'fonction', nom: NOM_COMMUNE, date: N + '-11-30', annee: N, fichier: 'exemple' });
      ex.demo = true; ex.typeColl = 'commune'; entries = {}; versions = []; OFF = null; CLES_CLAIR.forEach(oublier); S.vue = 'point'; S.com = 'all'; S.sens = 'D'; S.sec = 'all'; S.dep = null; prefs();
      finirImport(ex, 'fonction', NOM_COMMUNE, 'commune inventée'); $('#toast').classList.remove('on'); ecrire('modifie', false); majEtatSauvegarde();
    } catch (e) { toast('Exemple indisponible : ' + e.message); }
  }

  /* ---------- aiguillage ---------- */
  const VUES = { point: [vuePoint, brancherPoint], depenser: [vueDepenser, brancherDepenser], fleuve: [vueFleuve, brancherFleuve], avant: [vueAvant, brancherAvant], horizon: [vueHorizon, brancherHorizon], caisse: [vueCaisse, brancherCaisse], communes: [vueCommunes, brancherCommunes], documents: [vueDocuments, brancherDocuments], reperes: [vueReperes, brancherReperes], si: [vueSi, brancherSi] };
  /* jamais de « % », « € », « : » ou « ? » seul en début de ligne */
  const insecables = t => t.replace(/ ([%€:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
  function rendreClair() {                                                   // vrai si l'écran est pris en charge ici
    finScene(); document.body.classList.remove('au-bord', 'plonge'); document.body.classList.add('pret');
    const v = EX ? S.vue : VUEX; enteteClair(); if (!VUES[v]) return false;
    if (v === 'reperes' && !INDEX && OFF) ouvrirIndex().then(() => { if ((EX ? S.vue : VUEX) === 'reperes') rendre(); }).catch(() => {});
    document.body.classList.remove('replie'); $('#app').innerHTML = VUES[v][0]().replace(/>[^<]+/g, insecables);   // nosec : vues construites avec esc()
    document.querySelectorAll('#app [data-va]:not([data-al])').forEach(b => b.addEventListener('click', () => aller(b.dataset.va)));
    VUES[v][1](); return true;
  }
