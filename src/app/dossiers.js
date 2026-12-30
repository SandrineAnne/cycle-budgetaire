  /* ==========================================================================
     BUDGETS SÉPARÉS, FICHIER À GARDER, RAPPEL (RG-77 à RG-80)
     Un budget = une collectivité et une année. Un seul est à l'écran ; les autres sont mis de côté sur le poste, entiers.
     ========================================================================== */
  const DOS = window.Dossiers;
  const CLES_ACTIF = ['extraction', 'reference', 'reglages', 'saisie', 'versions', 'prefs', 'rapports', 'modifie', 'derniereSauvegarde'];
  const dossiers = () => lire('dossiers', []);
  let DEMANDE = null, MIS = null, MISB = null;                                          // réponse déjà donnée ; dernier budget mis de côté
  const quelBudget = x => (x.collectivite || 'Budget sans nom') + ' ' + x.N;
  function viderActif() {
    CLES_ACTIF.concat(CLES_CLAIR).forEach(oublier); entries = {}; versions = []; EX = null; REF = null; OFF = null; LIG = []; VUEX = null;
    Object.assign(S, { com: 'all', svc: 'all', dir: 'all', sec: 'all', sens: 'D', ids: null, dep: null, q: '', alertes: false, plies: [] }); RAP = { n: 0, depuis: 0, tu: 0 }; majRappel();
  }
  function mettreDeCote() {                                                // vrai si le budget à l'écran est en sûreté sur le poste
    if (!EX || EX.demo) return true;
    const o = Object.assign(objetSauvegarde(), { cote: { d: lire('derniereSauvegarde', null), m: lire('modifie', false) } }), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    if (!ecrire('d:' + id, o) || !ecrire('dossiers', [{ id, nom: EX.collectivite || '', N: EX.N, maj: o.enregistre, saisies: Object.keys(entries).length + lire('notees', []).length, d: o.cote.d, m: o.cote.m }].concat(dossiers()))) {
      oublier('d:' + id);
      const t = tiroir('Ce navigateur est plein', '<p>Le budget « ' + esc(quelBudget(EX)) + ' » ne peut pas être gardé sur ce poste en plus des autres.</p><p>L’enregistrer dans un fichier, puis retirer un budget de la liste.</p><p><button class="btn pri" type="button" id="pl-s">Enregistrer</button> <button class="btn" type="button" id="pl-l">Voir les budgets</button></p>');
      t.querySelector('#pl-s').addEventListener('click', sauvegarder); t.querySelector('#pl-l').addEventListener('click', tiroirBudgets); return false;
    }
    MIS = quelBudget(EX); return true;
  }
  /* la mémoire du navigateur refuse d'écrire : le dire tout de suite, le travail à l'écran n'est plus gardé */
  let PLEIN = 0;
  function navigateurPlein() {
    if (Date.now() - PLEIN < 6e4) return; PLEIN = Date.now();
    setTimeout(() => { const t = tiroir('Ce navigateur ne garde plus le travail', '<p>Sa mémoire est pleine, ou bloquée par un réglage. Le travail reste à l’écran, mais il sera perdu en fermant la page.</p><p><button class="btn pri" type="button" id="np-s">Enregistrer dans un fichier</button> <button class="btn" type="button" id="np-l">Retirer un ancien budget</button></p>');
      t.querySelector('#np-s').addEventListener('click', sauvegarder); t.querySelector('#np-l').addEventListener('click', tiroirBudgets); }, 400);
  }
  const annonceDossier = () => { const m = MIS; MIS = null; MISB = m; return m ? ' « ' + m + ' » reste gardé sur ce poste.' : ''; };
  function retirerDossier(id) { oublier('d:' + id); ecrire('dossiers', dossiers().filter(d => d.id !== id)); }
  /* le contenu d'un budget mis de côté redevient le budget à l'écran */
  function reprendreDossier(id) {
    const o = lire('d:' + id, null); if (!o) { retirerDossier(id); toast('Ce budget n’est plus sur ce poste.'); return false; }
    if (EX && !EX.demo && !mettreDeCote()) return false;
    viderActif(); restaurer(JSON.stringify(o)); if (o.cote) { ecrire('derniereSauvegarde', o.cote.d); ecrire('modifie', o.cote.m); majEtatSauvegarde(); }
    retirerDossier(id); MIS = null; return true;
  }
  const jumeau = x => dossiers().find(d => DOS.relation({ collectivite: d.nom, N: d.N }, x) === 'meme');
  /* avant de rouvrir un fichier enregistré */
  function avantOuverture(x) {
    if (!EX) return true; if (EX.demo) { viderActif(); return true; }
    if (DOS.relation(EX, x) === 'meme') return true;
    if (!mettreDeCote()) return false; viderActif(); return true;
  }
  /* le budget voté au départ ne change pas dans l'année : un total très différent signale un autre budget sous le même nom */
  function ressemble(a, b) {
    const t = x => x.lignes.reduce((s, l) => s + (l.sens === 'D' ? Math.abs(l.bp || l.vo || 0) : 0), 0), x = t(a), y = t(b);
    return !x || !y || a.sansBudget || b.sansBudget || Math.abs(x - y) <= .25 * Math.max(x, y);
  }
  function aiguiller(ex, relance) {
    if (DEMANDE) { DEMANDE = null; return true; }
    if (ex.demo) { if (EX && !EX.demo && !mettreDeCote()) return false; if (EX) viderActif(); return true; }
    const garder = OFF && DOS.nomNet(OFF.nom) === DOS.nomNet(ex.collectivite) ? OFF : null, ouvrir = () => {
      if (EX && !mettreDeCote()) return false;
      const vue = S.vue; viderActif(); S.vue = vue; const j = jumeau(ex);
      if (j && ex.sansBudget) { reprendreDossier(j.id); toast('« ' + quelBudget(ex) + ' » était déjà gardé sur ce poste : le voici.'); return false; }
      if (j) { const mis = MIS; if (!reprendreDossier(j.id)) return false; MIS = mis; }                                 // le nouvel export met à jour ce budget-là
      else if (garder) retenir(garder);
      return true;
    };
    if (!EX || EX.demo) return ouvrir();
    const r = DOS.relation(EX, ex), pareil = r === 'meme' && ressemble(EX, ex);
    if (pareil && !(ex.sansBudget && !EX.sansBudget)) return true;
    if (pareil) return false;
    if (r === 'annee' || r === 'autre' && jumeau(ex)) return ouvrir();       // déjà connu sur ce poste : pas de question
    const t = tiroir('Est-ce le même budget ?', '<p>À l’écran : <b>' + esc(quelBudget(EX)) + '</b>.<br>Fichier ouvert : <b>' + esc(quelBudget(ex)) + '</b>.</p>' +
      (r === 'meme' ? '<p>Le nom est le même, mais le total voté est très différent.</p><p><label for="q-nom">Nom de l’autre budget</label><br><input id="q-nom" type="text" style="width:100%" value="' + esc(ex.collectivite) + ', "></p>' : '') +
      '<p class="q-choix"><button class="btn pri" type="button" id="q-autre">C’est un autre budget</button> <span class="cell-small">Il s’ouvre à part. L’autre reste gardé, avec ses saisies.</span></p>' +
      '<p class="q-choix"><button class="btn" type="button" id="q-meme">C’est le même, à mettre à jour</button> <span class="cell-small">Les saisies restent. Les chiffres viennent du nouveau fichier.</span></p>');
    t.querySelector('#q-autre').addEventListener('click', () => {
      const n = t.querySelector('#q-nom'); if (n) { const v = n.value.replace(/[\s,]+$/, '').trim(); if (!v || DOS.relation(EX, { collectivite: v, N: ex.N }) === 'meme') { n.focus(); toast('Donner un nom différent, par exemple « ' + ex.collectivite + ', eau ».'); return; } ex.collectivite = v; }
      fermer(); if (ouvrir()) { DEMANDE = 'autre'; relance(); }
    });
    t.querySelector('#q-meme').addEventListener('click', () => { ex.collectivite = EX.collectivite; ex.N = EX.N; fermer(); DEMANDE = 'meme'; relance(); });
    return false;
  }

  /* ---------- le classeur « Enregistrer » : lisible dans Excel, rechargeable dans l'outil ---------- */
  const deuxCh = n => String(n).padStart(2, '0');
  function nomClasseur() { const h = new Date(); return 'Budget_' + (EX.collectivite || 'collectivite').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 50) + '_' + EX.N + '_' + h.getFullYear() + '-' + deuxCh(h.getMonth() + 1) + '-' + deuxCh(h.getDate()) + '_' + deuxCh(h.getHours()) + 'h' + deuxCh(h.getMinutes()) + '.xlsx'; }
  function colonnesJaunes(tete) { return [[libBP(), 'p'], ['Ajustement ' + Nn(), 'a'], ['Commentaire', 'n', 1], ['Justification de l’ajustement', 'dmn', 1]].map(([t, champ, texte]) => ({ col: tete.indexOf(t), champ, texte: !!texte })).filter(c => c.col >= 0); }
  const lisezReprise = () => [['Reprendre', 'ouvrir ce classeur dans l’outil : lignes, saisies, dépenses notées et versions reviennent'], ['À modifier', 'dans la feuille « Lignes », seulement les colonnes jaunes ; l’outil montre les changements et demande avant de les reprendre'],
    ['À ranger', 'dans le dossier partagé de la collectivité, celui qui est sauvegardé'], ['Attention', 'classeur non chiffré ; une feuille masquée, « Reprise », contient le travail complet. Pour diffuser des chiffres, utiliser « Documents », « Toutes les lignes dans Excel »']];
  function enregistrerClasseur() {
    if (!EX) { toast('Rien à enregistrer pour l’instant.'); return; }
    exporterXlsx(true); ecrire('derniereSauvegarde', new Date().toISOString()); ecrire('modifie', false); RAP = { n: 0, depuis: 0, tu: 0 }; majRappel(); majEtatSauvegarde();
  }
  const estExportCSV = F => { const h = (F && F.lignes[0] || []).map(x => String(x || '').replace(/^\ufeff/, '')); return h[0] === 'Carte' && h.includes('Clés') && h.includes('Engagé dép.'); };
  /* des montants ont été changés dans Excel : les montrer, puis demander */
  function relireExcel(feuilles) {
    const F = feuilles.find(f => f.nom === 'Lignes'); if (!F || !EX) return;
    const attendu = detailExcel(LIG), J = colonnesJaunes(attendu[0]), R = DOS.comparer(attendu, F.lignes, J, v => /^-?\d+(\.\d+)?(e[-+]?\d+)?$/i.test(v) ? Number(v) : C.nombre(v));
    const reste = (R.ignores ? '<p class="cell-small">' + R.ignores + ' autre(s) case(s) changée(s) hors des colonnes jaunes : non reprises. Le voté, l’engagé et le réalisé viennent de l’export du logiciel financier.</p>' : '') + (R.inconnues ? '<p class="cell-small">' + R.inconnues + ' ligne(s) ajoutée(s) dans Excel : non reprises.</p>' : '');
    if (!R.changes.length) { if (reste) tiroir('Classeur modifié dans Excel', '<p>Le travail est rouvert tel qu’il a été enregistré.</p>' + reste); return; }
    const v = (c, x) => x == null || x === '' ? 'vide' : typeof x === 'number' ? E(Math.round(x * 100)) : '« ' + esc(String(x).slice(0, 60)) + ' »';
    const t = tiroir('Changements faits dans Excel', '<p><b>' + R.changes.length + ' case(s)</b> modifiée(s) depuis l’enregistrement.</p><table class="simple"><thead><tr><th scope="col">Ligne</th><th scope="col">Avant</th><th scope="col">Dans Excel</th></tr></thead><tbody>' +
      R.changes.slice(0, 40).map(c => '<tr><th scope="row">' + esc(c.ligne) + '<br><span class="cell-small">' + esc(c.titre) + '</span></th><td>' + v(c, c.avant) + '</td><td><b>' + v(c, c.apres) + '</b></td></tr>').join('') + '</tbody></table>' + (R.changes.length > 40 ? '<p class="cell-small">et ' + (R.changes.length - 40) + ' autre(s)</p>' : '') + reste +
      '<p><button class="btn pri" type="button" id="x-oui">Reprendre ces changements</button> <button class="btn" type="button" id="x-non">Garder les valeurs d’avant</button></p>');
    t.querySelector('#x-non').addEventListener('click', fermer);
    t.querySelector('#x-oui').addEventListener('click', () => {
      versions.unshift({ id: 'auto-' + Date.now(), label: 'Avant reprise des changements faits dans Excel', kind: 'auto', author: '', createdAt: new Date().toISOString(), entries: JSON.parse(JSON.stringify(entries)) });
      let n = 0, non = 0;
      for (const c of R.changes) {
        const l = LIG.find(x => x.cles.join(' ') === c.cles); if (!l || (l.details && l.details.length && (c.champ === 'p' || c.champ === 'a'))) { non++; continue; }
        const k = c.champ === 'p' ? (c.sens === 'D' ? 'd' : 'r') : c.champ === 'a' ? (c.sens === 'D' ? 'dmd' : 'dmr') : c.champ, e = Object.assign({}, entries[l.id]);
        if (c.apres == null || c.apres === '') delete e[k]; else e[k] = typeof c.apres === 'string' ? c.apres.slice(0, 2000) : c.apres;
        if (Object.keys(e).length) entries[l.id] = e; else delete entries[l.id]; n++;
      }
      enregistrer(); fermer(); charger(EX, REG); toast(n + ' changement(s) repris' + (non ? ', ' + non + ' à refaire à la main (lignes regroupées)' : '') + '. Le travail d’avant est dans « Versions gardées ».');
    });
  }

  /* ---------- RG-79 : rappel discret quand le travail n'est que dans le navigateur ---------- */
  let RAP = { n: 0, depuis: 0, tu: 0 };
  function rappelGeste() { if (!EX || EX.demo) return; RAP.n++; RAP.depuis = RAP.depuis || Date.now(); majRappel(); }
  function majRappel() {
    let z = document.getElementById('rappel'); const oui = EX && !EX.demo && lire('modifie', false) && DOS.doitRappeler(RAP, Date.now());
    if (!oui) { if (z) z.remove(); return; } if (z) return;
    z = document.createElement('div'); z.id = 'rappel'; z.setAttribute('role', 'status'); z.setAttribute('data-novocab', '');
    z.innerHTML = '<p><b>Le travail n’est que dans ce navigateur.</b> Un fichier le met à l’abri.</p><button class="btn pri" type="button">Enregistrer</button> <button class="btn" type="button">Plus tard</button>';   // nosec : texte fixe
    document.body.appendChild(z); const [a, b] = z.querySelectorAll('button'); a.addEventListener('click', sauvegarder); b.addEventListener('click', () => { RAP.tu = Date.now() + DOS.RAPPEL.repos * 6e4; majRappel(); });
  }
  if (GEN) setInterval(majRappel, 6e4);

  /* ---------- les budgets gardés, et où sont les données ---------- */
  const quand = d => d ? new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
  const etatFichier = (d, m) => !d ? '<b class="a-faire">jamais enregistré dans un fichier</b>' : m ? '<b class="a-faire">modifié depuis le fichier du ' + quand(d) + '</b>' : 'fichier du ' + quand(d);
  function listeBudgets(retirer) {
    const D = dossiers(), ici = EX && !EX.demo ? '<li class="ici"><div><b>' + esc(quelBudget(EX)) + '</b><span>À l’écran, ' + etatFichier(lire('derniereSauvegarde', null), lire('modifie', false)) + '</span></div></li>' : '';
    return !ici && !D.length ? '<p>Aucun budget gardé sur ce poste.</p>' : '<ul class="budgets">' + ici + D.map(d => '<li><div><b>' + esc((d.nom || 'Budget sans nom') + ' ' + d.N) + '</b><span>' + (d.saisies ? d.saisies + ' saisie(s), ' : '') + etatFichier(d.d, d.m) + '</span></div><button class="btn" type="button" data-ouvre="' + esc(d.id) + '">Ouvrir</button>' + (retirer ? '<button class="btn" type="button" data-retire="' + esc(d.id) + '" aria-label="Retirer ' + esc(d.nom + ' ' + d.N) + ' de ce poste">Retirer</button>' : '') + '</li>').join('') + '</ul>';
  }
  function brancherBudgets(t, refaire) {
    t.querySelectorAll('[data-ouvre]').forEach(b => b.addEventListener('click', () => { fermer(); reprendreDossier(b.dataset.ouvre); }));
    t.querySelectorAll('[data-retire]').forEach(b => b.addEventListener('click', () => { const d = dossiers().find(x => x.id === b.dataset.retire); if (d && confirm('Retirer « ' + (d.nom || 'Budget') + ' ' + d.N + ' » de ce poste ?' + (!d.d || d.m ? '\nAttention : son travail n’est pas entièrement enregistré dans un fichier. Il sera perdu.' : ''))) { retirerDossier(d.id); refaire(); } }));
  }
  function tiroirBudgets() {
    const t = tiroir('Les budgets de ce poste', '<p>Un budget, c’est une collectivité et une année. Chacun garde ses saisies à part.</p>' + listeBudgets(true) + '<p><button class="btn pri" type="button" id="bu-autre">Ouvrir un autre budget</button></p>');
    brancherBudgets(t, tiroirBudgets); t.querySelector('#bu-autre').addEventListener('click', quitterBudget);
  }
  function quitterBudget() { if (EX && !EX.demo && !mettreDeCote()) return; fermer(); viderActif(); MIS = null; ecranPlongee(); window.scrollTo(0, 0); }
  function tiroirDonnees() {
    const t = tiroir('Où sont les données ?', '<h3>Dans ce navigateur : un brouillon</h3><p>Il permet de fermer la page et de revenir. Il disparaît si l’historique est effacé ou si le poste est changé.</p>' + listeBudgets(true) +
      '<h3>Dans le fichier « Enregistrer » : l’original</h3><p>Un classeur Excel. Il se lit sans l’outil et se rouvre dans l’outil. Le ranger dans le dossier partagé de la collectivité, celui qui est sauvegardé chaque jour.</p>' +
      '<h3>Nulle part ailleurs</h3><p>Rien n’est envoyé. En contrepartie, personne ne peut retrouver un travail perdu.</p>' +
      '<h3>À surveiller</h3><ul><li>Le classeur n’est pas chiffré. Un libellé peut contenir le nom d’une personne : le retirer avant de partager.</li><li>Sur un poste partagé, les budgets de ce navigateur sont visibles par ceux qui utilisent la même session.</li></ul>' +
      '<h3>Une fois par an</h3><p>Archiver ensemble le dernier classeur et une copie de l’outil. Les deux s’ouvriront encore, même si ce site change.</p>' +
      '<p>' + (EX && !EX.demo ? '<button class="btn pri" type="button" id="do-s">Enregistrer maintenant</button> ' : '') + '<button class="btn" type="button" id="do-x">Tout effacer de ce poste</button></p>');
    brancherBudgets(t, tiroirDonnees); const s = t.querySelector('#do-s'); if (s) s.addEventListener('click', sauvegarder);
    t.querySelector('#do-x').addEventListener('click', () => { if (confirm('Effacer tous les budgets gardés dans ce navigateur ? Les fichiers déjà enregistrés ne sont pas touchés.')) toutEffacer(); });
  }
