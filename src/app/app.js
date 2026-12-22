/* ==========================================================================
   Cycle budgétaire — interface (affichage seulement : tous les calculs sont dans Coeur)
   ========================================================================== */
(function () {
  'use strict';
  const C = window.Coeur;
  const APP_VERSION = '1.13.3';
  // Deux outils fabriqués à partir des mêmes sources (RG-23) : « Suivi 2026 et BP 2027 » (requête de l'année N, BP N+1 en
  // préparation) et « Suivi 2027 et BP 2028 » (même outil, une année plus tard : suivi 2027, DM 2027, préparation du BP 2028).
  const PROFIL = window.CB_PROFIL || { id: 'cycle-budgetaire', nom: 'Cycle budgétaire', ns: 'cb-' };
  const ANNEE = PROFIL.annee || null;
  const APP = { id: PROFIL.id, nom: PROFIL.nom, version: APP_VERSION };
  const REG_DEFAUT = window.CB_REGLAGES || { commissions: [], regles: [], lignes: [], themes: {} };

  /* ---------- stockage du poste (confort ; la vraie sauvegarde est le journal en fichier) ---------- */
  const NS = PROFIL.ns || 'cb-';
  const ORGA = PROFIL.organisation || 'Collectivité';
  const GEN = !!PROFIL.generique;                                    // RG-32 : version « collectivité » (tout fichier, toute collectivité)
  const LIBPJ = GEN ? 'propositions' : 'auditions budgétaires';   // origine du projet de BP N+1 affichée dans les libellés
  const lire = (k, d) => { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem(NS + k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  let EX = null, REG = null, REF = lire('reference', null), LIG = [], SIG = [], CTRL = null;
  if (REF && !C.lectureAJour(REF)) REF = null;                              // référence lue par une version précédente (RG-03)
  let entries = lire('saisie', {}), versions = lire('versions', []);
  const S = Object.assign({ ouv: [], com: 'D', vue: 'graph', sec: 'all', sens: 'D', svc: 'all', dir: 'all', alertes: false, seuil: 30, plies: [] }, lire('prefs', {}));

  /* ---------- outils ---------- */
  const $ = s => document.querySelector(s);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const nfM = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const E = c => (c == null ? '—' : nf0.format(Math.round(c / 100)) + ' €');            // centimes → « 1 234 € »
  const M = c => { const v = c / 100, a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e6) return s + nfM.format(Math.round(a / 1e5) / 10) + ' M€';      // arrondi au dixième (et non tronqué)
    if (a >= 1e4) return s + nf0.format(Math.round(a / 1e3)) + ' k€';
    return s + nf0.format(Math.round(a)) + ' €'; };
  const Ms = c => (c > 0 ? '+' : '') + M(c);
  const pct = (a, b) => b ? (a / b * 100 > 0 ? '+' : '') + nf1.format(a / b * 100) + ' %' : '';
  const cls = (d, sens) => !d ? 'flat' : ((sens === 'R' ? d < 0 : d > 0) ? 'up' : 'down');
  const fleche = d => !d ? '=' : (d > 0 ? '▲' : '▼');
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); }
  function saisieNombre(txt) {
    const t = String(txt).trim();
    if (t === '') return null;
    const n = C.nombre(t.replace(/€/g, ''));
    return Math.round(n * 100) / 100;
  }
  function enregistrer() { ecrire('saisie', entries); ecrire('versions', versions); marquerModifie(); }
  /* RG-11 (sauvegarde) : sauvegarde de travail dans un fichier, pour ne pas dépendre de la mémoire du navigateur. Le fichier contient tout :
     requête lue, référence N−1, réglages, saisies, versions, préférences et choix des rapports. Il reste sur le poste. */
  const FORMAT_SAUV = 'cycle-budgetaire-sauvegarde';
  function marquerModifie() { ecrire('modifie', true); majEtatSauvegarde(); }
  function etatSauvegarde() { const d = lire('derniereSauvegarde', null), m = lire('modifie', false); return { d, m }; }
  function majEtatSauvegarde() {
    const z = document.getElementById('etat-sauv'); if (!z) return;
    const { d, m } = etatSauvegarde();
    z.className = 'etat-sauv' + (m || !d ? ' a-faire' : '');
    z.textContent = !d ? 'Données jamais enregistrées dans un fichier' : (m ? 'Modifications non enregistrées depuis le ' : 'Enregistré le ') + new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(' ', ' à ');
  }
  function sauvegarder() {
    const obj = { format: FORMAT_SAUV, version: 1, outil: APP.id, nom: APP.nom, appli: APP.version, enregistre: new Date().toISOString(),
      extraction: lire('extraction', null), reference: lire('reference', null), reglages: lire('reglages', null), saisie: entries, versions,
      prefs: lire('prefs', null), rapports: lire('rapports', null), modeles: lire('modeles', null) };
    if (!obj.extraction) { toast('Rien à enregistrer : déposez d\'abord la requête.'); return; }
    const h = new Date(), nom = 'Mes_donnees_' + APP.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + h.toISOString().slice(0, 10) + '_' + String(h.getHours()).padStart(2, '0') + 'h' + String(h.getMinutes()).padStart(2, '0') + '.json';
    telecharger(nom, JSON.stringify(obj), 'application/json;charset=utf-8');
    ecrire('derniereSauvegarde', h.toISOString()); ecrire('modifie', false); majEtatSauvegarde();
  }
  function restaurer(texte) {
    let o; try { o = JSON.parse(texte); } catch (e) { throw new Error('Ce fichier n\'est pas une sauvegarde de l\'outil.'); }
    if (!o || o.format !== FORMAT_SAUV) throw new Error('Ce fichier n\'est pas une sauvegarde de l\'outil (« Mes_donnees_… .json »).');
    if (o.outil && o.outil !== APP.id) throw new Error('Cette sauvegarde vient de l\'outil « ' + (o.nom || o.outil) + ' » : ouvrez-la avec celui-ci.');
    if (!o.extraction || !o.extraction.lignes) throw new Error('Sauvegarde incomplète : la requête n\'y figure pas.');
    if (Object.keys(entries).length || versions.length) {
      versions.unshift({ id: 'auto-' + Date.now(), label: 'Avant chargement de la sauvegarde du ' + new Date(o.enregistre).toLocaleString('fr-FR'), kind: 'auto', author: '', createdAt: new Date().toISOString(), entries: JSON.parse(JSON.stringify(entries)) });
    }
    entries = o.saisie || {}; versions = (o.versions || []).concat(versions.filter(v => v.kind === 'auto' && /^Avant chargement/.test(v.label)).slice(0, 1));
    ecrire('saisie', entries); ecrire('versions', versions);
    ecrire('extraction', o.extraction); if (o.reference) { REF = o.reference; ecrire('reference', REF); }
    if (o.reglages) ecrire('reglages', o.reglages); if (o.rapports) ecrire('rapports', o.rapports); if (o.modeles) ecrire('modeles', o.modeles);
    if (o.prefs) { ecrire('prefs', o.prefs); Object.assign(S, o.prefs); }
    ecrire('derniereSauvegarde', o.enregistre); ecrire('modifie', false);
    if (!C.lectureAJour(o.extraction)) { ecranAccueil(); $('#import-msg').innerHTML = '<div class="err" role="alert"><b>Saisies et versions rechargées.</b> La requête de cette sauvegarde a été lue par une version plus ancienne de l\'outil : déposez-la à nouveau.</div>'; return; } // nosec : texte fixe
    charger(o.extraction, o.reglages || undefined);
    toast('Données du ' + new Date(o.enregistre).toLocaleString('fr-FR') + ' rechargées : requête du ' + jour(o.extraction.dateArrete) + ', ' + Object.keys(entries).length + ' saisie(s), ' + versions.length + ' version(s).');
  }
  /* « Charger mes données » : le fichier « Mes données » (.json) ou directement la requête (CSV, Excel) — même chemin que la zone de dépôt
     (retour d'usage du 03/12/2026 : le CSV était grisé dans la fenêtre de choix) */
  function choisirSauvegarde() {
    const fi = document.createElement('input'); fi.type = 'file';
    fi.accept = '.json,.csv,.txt,.xlsx,.xls,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    fi.onchange = async () => { const f = fi.files[0]; if (!f) return; try { await importer(f); } catch (e) { toast(e.message); } };
    fi.click();
  }
  // avant de fermer l'onglet : prévenir si des saisies n'ont pas été enregistrées dans un fichier
  window.addEventListener('beforeunload', e => { if (EX && lire('modifie', false)) { e.preventDefault(); e.returnValue = ''; } });
  function prefs() { ecrire('prefs', { com: S.com, vue: S.vue, sec: S.sec, sens: S.sens, svc: S.svc, dir: S.dir, alertes: S.alertes, seuil: S.seuil, plies: S.plies }); }

  /* ---------- données ---------- */
  function charger(ex, reg) {
    EX = ex; REG = C.migrerReglages(reg || lire('reglages', null) || REG_DEFAUT, REG_DEFAUT);
    C.appliquerAuditions(EX, window.CB_AUDITIONS);                         // RG-21 : auditions figées dans l'outil
    const r = C.construire(EX, REG, REF); LIG = r.lignes; SIG = r.signal;
    const avant = JSON.parse(JSON.stringify(entries)), dep = C.regrouperSaisies(entries, LIG);   // RG-15
    if (dep) { versions.unshift({ id: 'auto-' + Date.now(), label: 'Avant regroupement des saisies par ligne', kind: 'auto', author: '', createdAt: new Date().toISOString(), entries: avant }); enregistrer(); }
    CTRL = C.controler(EX, LIG, REG);
    if (!REG.commissions.some(c => c.code === S.com) && S.com !== 'all') S.com = REG.commissions[0] ? REG.commissions[0].code : 'all';
    document.body.classList.add('pret');
    rendre();
  }
  const lignesCom = () => LIG.filter(l => (S.com === 'all' || l.com === S.com || (S.com === '?' && !l.com)) && (S.svc === 'all' || l.svc === S.svc) && (S.dir === 'all' || l.dir === S.dir));
  const lignesVue = () => lignesCom().filter(l => S.sec === 'all' || l.sec === S.sec);
  const perim = (code, court) => code === 'all' ? (GEN ? 'Tout le budget' : 'Tout le Département') : code === '?' ? 'Lignes sans commission' : GEN ? comNom(code) : 'Commission ' + code + (court ? '' : ' — ' + comNom(code));
  const comNom = code => { const c = REG.commissions.find(x => x.code === code); return c ? c.nom : (code === 'all' ? (GEN ? 'Tout le budget' : 'Tout le Département') : 'Lignes sans commission'); };
  const Nn = () => EX.N, N1 = () => EX.N - 1, Np = () => EX.N + 1;
  // avancement de l'année : nul tant que l'année N n'a pas sa propre requête (ouverture, RG-23)
  const AV = () => EX.ouverture ? 0 : C.avancementAnnee(EX.dateArrete, Nn());
  const libR1 = () => 'Réalisé ' + N1() + (EX.ouverture ? ' à date' : '');
  const bandeauOuverture = quoi => EX.ouverture ? '<div class="note-ref" role="note"><span><b>Budget ' + Nn() + ' ouvert avant sa première requête.</b> ' + quoi + ' BP ' + Nn() + ' = auditions budgétaires ; réalisé ' + N1() + ' au ' + jour(EX.ouverture.dateArrete) + ' (provisoire). Dès que la requête « détail crédits annuels » ' + Nn() + ' existe, déposez-la (Nouvelle extraction) : BP, voté et consommé ' + Nn() + ' prendront le relais, les DM saisies restent.</span></div>' : '';

  /* ==========================================================================
     IMPORT
     ========================================================================== */
  function lireFichier(f) {
    return new Promise((ok, ko) => {
      if (!f) return ko(new Error('Aucun fichier.'));
      if (f.size > 30 * 1024 * 1024) return ko(new Error('Fichier trop volumineux (plus de 30 Mo).'));
      const r = new FileReader();
      r.onerror = () => ko(new Error('Lecture du fichier impossible.'));
      r.onload = () => {
        let t = r.result;
        if ((t.match(/�/g) || []).length > 3) {          // pas en UTF-8 : relecture en Windows-1252
          const r2 = new FileReader(); r2.onload = () => ok(r2.result); r2.onerror = () => ko(new Error('Lecture impossible.'));
          r2.readAsText(f, 'windows-1252'); return;
        }
        ok(t);
      };
      r.readAsText(f, 'utf-8');
    });
  }
  async function importer(f) {
    if (GEN) return importerGenerique(f);
    const zone = $('#import-msg');
    try {
      let ex;
      if (/\.xls$/i.test(f.name)) throw new Error('Ancien format Excel (.xls) : enregistrez le fichier au format .xlsx (Fichier → Enregistrer sous → Classeur Excel) ou en CSV, puis déposez-le à nouveau.');
      if (/\.xlsx$/i.test(f.name)) {                                // RG-01 : classeur Excel
        if (f.size > 30 * 1024 * 1024) throw new Error('Fichier trop volumineux (plus de 30 Mo).');
        if (typeof DecompressionStream === 'undefined') throw new Error('Ce navigateur ne sait pas ouvrir un classeur Excel : utilisez Edge, Chrome ou Firefox à jour, ou déposez l\'extraction en CSV.');
        const x = await C.lireXlsx(await f.arrayBuffer());
        ex = C.lireExtraction(x.lignes, f.name);
        if (!ex.dateArrete && x.date) { ex.dateArrete = x.date; ex.dateSource = 'date du classeur (dernière modification)'; }
      } else if (/\.json$/i.test(f.name)) {                       // RG-11 : sauvegarde de travail déposée dans la zone
        restaurer(await lireFichier(f)); return;
      } else if (/\.(csv|txt)$/i.test(f.name)) {
        ex = C.lireExtraction(await lireFichier(f), f.name);
      } else throw new Error('Il faut l\'extraction BI « détail crédits annuels », en CSV ou en classeur Excel (.xlsx).');
      if (!ex.dateArrete) { ex.dateArrete = new Date().toISOString().slice(0, 10); ex.dateDevinee = true; }      // RG-02 : à confirmer
      let ouvre = false;
      if (ANNEE) {                                                       // RG-23 : outil « Suivi du budget N »
        if (ex.N < ANNEE - 1) throw new Error('Cet outil suit le budget ' + ANNEE + ' : il lui faut la requête « détail crédits annuels » de ' + ANNEE + ', ou celle de ' + (ANNEE - 1) + ' en attendant.');
        if (ex.N === ANNEE - 1) {
          C.appliquerAuditions(ex, window.CB_AUDITIONS);
          REF = C.reference(ex); ecrire('reference', REF);
          const anc = lire('extraction', null);
          if (anc && anc.N === ANNEE && !anc.ouverture) {               // la requête de l'année est déjà là : celle-ci sert de référence
            charger(anc); toast('Requête ' + ex.N + ' gardée comme référence (BP et voté ' + ex.N + ') : la requête ' + ANNEE + ' reste celle de l\'année.'); return;
          }
          ex = C.ouvrirAnnee(ex); ouvre = true;
        }
      }
      const ancienne = lire('extraction', null);
      if (ancienne && ancienne.N && ex.N < ancienne.N) {                 // RG-16 : extraction de l'année précédente = référence N−1
        if (ex.N !== ancienne.N - 1) throw new Error('Cette extraction porte sur ' + ex.N + ' : seule celle de ' + (ancienne.N - 1) + ' peut servir de référence à l\'année ' + ancienne.N + '.');
        REF = C.reference(ex); ecrire('reference', REF); charger(ancienne);
        toast('Référence ' + ex.N + ' chargée (BP et voté ' + ex.N + ', extraction du ' + jour(ex.dateArrete) + ').');
        return;
      }
      if (ancienne && ancienne.N && ex.N === ancienne.N + 1) {          // passage à l'année suivante : l'ancienne devient la référence
        REF = C.reference(ancienne); ecrire('reference', REF);
        // RG-02ter : la saisie de l'année écoulée (BP N+1 préparé, DM N) est archivée en version, puis l'année repart à vide
        if (Object.keys(entries).length) {
          versions.unshift({ id: 'auto-' + Date.now(), label: 'Saisie du cycle ' + ancienne.N + ' (BP ' + ex.N + ' avant son vote, DM ' + ancienne.N + ')', kind: 'auto', author: '', createdAt: new Date().toISOString(), entries: JSON.parse(JSON.stringify(entries)) });
          entries = {}; enregistrer();
        }
        setTimeout(() => toast('Nouvelle année ' + ex.N + ' : le BP ' + ex.N + ' voté fait foi ; proposé et arbitré retirés, saisie ' + ancienne.N + ' archivée dans Versions, extraction ' + ancienne.N + ' gardée comme référence.'), 3400);
      }
      if (ancienne && Object.keys(entries).length) {                 // RG-11 : une version avant toute nouvelle extraction
        versions.unshift({ id: 'auto-' + Date.now(), label: 'Avant la nouvelle extraction du ' + jour(ex.dateArrete), kind: 'auto', author: '', createdAt: new Date().toISOString(), entries: JSON.parse(JSON.stringify(entries)) });
        enregistrer();
      }
      const stocke = ecrire('extraction', { lecture: ex.lecture || C.LECTURE, ouverture: ex.ouverture || null, N: ex.N, annees: ex.annees, format: ex.format || 'BI', dateArrete: ex.dateArrete, dateDevinee: !!ex.dateDevinee, dateSource: ex.dateSource || '', nomFichier: ex.nomFichier, projet: ex.projet || '', lignes: ex.lignes, ecartees: resumeEcartees(ex.ecartees), ignorees: ex.ignorees });
      charger(Object.assign({}, ex, { ecartees: resumeEcartees(ex.ecartees) }));
      marquerModifie();
      const orph = C.saisiesOrphelines(entries, LIG);
      toast((EX && EX.auditions && EX.auditions.applique && ex.format !== 'finances' ? 'Auditions ' + EX.auditions.annee + ' appliquées · ' : '') + (ex.format === 'finances' ? 'Base de données BP des Finances chargée : ' : 'Extraction chargée : ') + nf0.format(ex.lignes.filter(l => !l.aud).length) + ' lignes, budget ' + ex.N + '.' + (stocke ? '' : ' (non mémorisée sur ce poste : à recharger à la prochaine ouverture)'));
      if (ouvre) setTimeout(() => toast('Budget ' + ex.N + ' ouvert à partir de la requête ' + (ex.N - 1) + ' : BP ' + ex.N + ' = auditions budgétaires, réalisé ' + (ex.N - 1) + ' au ' + jour(ex.dateArrete) + '. Les DM ' + ex.N + ' saisies resteront quand la requête ' + ex.N + ' arrivera.'), 3400);
      else if (ANNEE && ancienne && ancienne.ouverture && ex.N === ancienne.N) setTimeout(() => toast('Première requête ' + ex.N + ' : le BP et le voté ' + ex.N + ' font foi, vos DM ' + ex.N + ' sont conservées.'), 3400);
      if (orph.length) setTimeout(() => toast(orph.length + ' saisie(s) portent sur des lignes absentes de cette extraction : voir Contrôle.'), 3400);
    } catch (e) {
      if (zone) zone.innerHTML = '<div class="err" role="alert"><b>Import impossible.</b> ' + esc(e.message) + '</div>'; // nosec : message échappé par esc()
      else toast(e.message);
    }
  }

  /* =================== RG-32 : version « collectivité » — accueil, import guidé de tout fichier, modèle à remplir ================== */
  const PLAN = window.CB_PLAN_M57 || {};
  /* RG-38 : vocabulaire de la version publique. Le code est commun avec les outils du Département ; dans la version
     « collectivités », tout texte affiché (y compris bulles et libellés lus par les lecteurs d'écran) passe par ces
     remplacements : commission → carte, requête/extraction → fichier, auditions → propositions, politique → chapitre.
     Les données de l'utilisateur (libellés des lignes, saisies) ne sont pas touchées. */
  const MOT = (m, f) => new RegExp('(?<![\\p{L}\\d])' + m + '(?![\\p{L}\\d])', 'gu');
  const VOCAB = [
    [/Commission [0-9A-Z?]+ — /g, ''], [MOT('Lignes sans commission'), 'Lignes sans carte'],
    [MOT('du Département'), 'de la collectivité'], [MOT('le Département'), 'la collectivité'], [MOT('Tout le Département'), 'Tout le budget'], [MOT('Département'), 'collectivité'],
    [/la requête « détail crédits annuels »/g, 'votre fichier de budget'], [/« détail crédits annuels »/g, 'de budget'], [/extraction BI/g, 'fichier importé'],
    [MOT('de la requête'), 'du fichier'], [MOT('à la requête'), 'au fichier'], [MOT('la requête'), 'le fichier'], [MOT('La requête'), 'Le fichier'], [MOT('une requête'), 'un fichier'], [MOT('cette requête'), 'ce fichier'],
    [MOT('première requête'), 'premier fichier'], [MOT('requêtes'), 'fichiers'], [MOT('requête'), 'fichier'], [MOT('Requête'), 'Fichier'],
    [MOT("de l'extraction"), 'du fichier importé'], [MOT("à l'extraction"), 'au fichier importé'], [MOT("l'extraction"), 'le fichier importé'], [MOT("L'extraction"), 'Le fichier importé'],
    [MOT('(une|la) nouvelle extraction'), (m, a) => (a === 'une' ? 'un' : 'le') + ' nouveau fichier'], [MOT('Nouvelle extraction'), 'Nouveau fichier'], [MOT('(une|la) extraction'), (m, a) => (a === 'une' ? 'un' : 'le') + ' fichier'],
    [MOT('extractions'), 'fichiers'], [MOT('extraction'), 'fichier'], [MOT("DE L'EXTRACTION"), 'DU FICHIER'], [MOT('EXTRACTION'), 'FICHIER'],
    [MOT('auditions budgétaires'), 'propositions'], [MOT("à l'issue des auditions"), 'dans le fichier'], [MOT('auditions'), 'propositions'], [MOT('Auditions'), 'Propositions'],
    [MOT('commissions'), 'cartes'], [MOT('Commissions'), 'Cartes'], [MOT('commission'), 'carte'], [MOT('Commission'), 'Carte'], [MOT('COMMISSIONS'), 'CARTES'], [MOT('COMMISSION'), 'CARTE'],
    [MOT('(la|cette|une|chaque) politique'), (m, a) => ({ la: 'le', cette: 'ce', une: 'un', chaque: 'chaque' }[a]) + ' chapitre'], [MOT('politiques'), 'chapitres'], [MOT('politique'), 'chapitre'], [MOT('Politiques'), 'Chapitres'], [MOT('Politique'), 'Chapitre'],
    [/une DM s'équilibre au niveau du budget, la direction des finances arbitre/g, 'un ajustement doit être équilibré au niveau du budget avant son vote'],
    [MOT('SOLDE DE LA DM'), 'SOLDE DE L’AJUSTEMENT'], [MOT('BESOIN DM'), 'BESOIN D’AJUSTEMENT'], [MOT('VOTÉ APRÈS DM'), 'VOTÉ APRÈS AJUSTEMENT'], [MOT('DM EN (DÉPENSES|RECETTES)'), (m, a) => 'AJUSTEMENT EN ' + a],
    [MOT('de la DM'), 'de l’ajustement'], [MOT('la DM'), 'l’ajustement'], [MOT('une DM'), 'un ajustement'], [MOT('les DM'), 'les ajustements'], [MOT('des DM'), 'des ajustements'], [MOT('Besoin DM'), 'Besoin d’ajustement'], [MOT('après DM'), 'après ajustement'], [MOT('DM'), 'ajustement'],
    [/, direction,/g, ','], [/directions et textes inventés/g, 'textes inventés'], [MOT('Commission intérieure'), 'Commission']
  ];
  const vocab = t => { if (!t || !/[CcRrEeAaPpDd]/.test(t)) return t; let r = t; for (const [re, by] of VOCAB) r = r.replace(re, by); return r; };
  function vocabNoeud(n) {
    if (n.nodeType === 3) { const p = n.parentNode; if (p && p.closest && p.closest('td.l, .coll-n, textarea, script, style, [data-novocab]')) return; const v = vocab(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || n.matches('script, style, textarea, [data-novocab]')) return;
    for (const k of ['title', 'aria-label', 'placeholder']) { const a = n.getAttribute(k); if (a) { const v = vocab(a); if (v !== a) n.setAttribute(k, v); } }
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    while (w.nextNode()) { const c = w.currentNode; if (c.nodeType === 3) vocabNoeud(c); else for (const k of ['title', 'aria-label', 'placeholder']) { const a = c.getAttribute(k); if (a) { const v = vocab(a); if (v !== a) c.setAttribute(k, v); } } }
  }
  if (GEN && typeof MutationObserver !== 'undefined') {
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') vocabNoeud(m.target); else if (m.type === 'attributes') vocabNoeud(m.target); else m.addedNodes.forEach(vocabNoeud); } })
      .observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder'] });
    document.addEventListener('DOMContentLoaded', () => vocabNoeud(document.body));
  }
  const slug = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50);

  /* RG-37 : accueil de la version publique pensé pour un premier contact — trois portes (démonstration, mon fichier,
     modèle vierge), « reprendre mon travail » en lien discret, les garanties en une ligne, les détails repliés */
  const ICO = {
    jouer: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4l13 8-13 8z"/></svg>',
    fichier: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>',
    modele: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/></svg>',
    ok: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L19 7"/></svg>'
  };
  function ecranAccueilGenerique() {
    $('#app').innerHTML = // nosec : texte fixe
      '<section class="accueil acc-gen" aria-labelledby="t-acc">' +
      '<h2 id="t-acc">Votre budget, suivi et préparé en quelques clics</h2>' +
      '<p class="acc-sous">Commune, intercommunalité, syndicat : suivez l’exécution, préparez le budget suivant et sortez les documents pour les élus.</p>' +
      (C.avisPlan(new Date().getFullYear()) ? '<div class="note-ref" role="note"><span>' + esc(C.avisPlan(new Date().getFullYear())) + '</span></div>' : '') +
      '<div class="choix3">' +
        (window.CB_DEMO ? '<button type="button" class="choix prim" id="b-voir-demo"><span class="choix-i">' + ICO.jouer + '</span><span class="choix-n">1</span><b>Découvrir en un clic</b><span>Une communauté de communes fictive, prête à explorer. Rien à préparer.</span><em>Voir la démonstration</em></button>' : '') +
        '<div class="choix depot" id="depot" data-tuto="import" tabindex="0" role="button" aria-label="Importer mon fichier : cliquer pour le choisir, ou le glisser ici"><span class="choix-i">' + ICO.fichier + '</span><span class="choix-n">2</span><b>Importer mon fichier</b><span>Excel, CSV, budget XML ou balance DGFiP, tel qu’il est. L’outil reconnaît les colonnes, vous vérifiez.</span><em>Choisir ou glisser ici</em></div>' +
        '<button type="button" class="choix" id="b-modele"><span class="choix-i">' + ICO.modele + '</span><span class="choix-n">3</span><b>Partir d’un modèle</b><span>Pas de fichier ? Un tableau prêt à remplir dans Excel, puis à déposer ici.</span><em>Télécharger le modèle</em></button>' +
      '</div>' +
      '<input type="file" id="f-csv" accept=".csv,.txt,.xlsx,.xls,.xml,.json,text/csv,text/xml,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/json" hidden>' +
      '<div id="import-msg" aria-live="polite"></div>' +
      '<p class="acc-repr">Vous avez déjà travaillé avec l’outil ? <button class="lien" type="button" id="b-charg-acc">Reprendre mon travail</button> <span>(fichier « Mes_donnees_… .json » enregistré la dernière fois)</span></p>' +
      '<ul class="acc-gar">' + ['Rien à installer', 'Aucune donnée envoyée : tout reste sur ce poste', 'Gratuit, code ouvert', 'Edge, Chrome, Firefox, Safari'].map(t => '<li>' + ICO.ok + t + '</li>').join('') + '</ul>' +
      (window.CB_REFERENCE ? '<p class="acc-repr">Les calculs sont-ils justes ? <button class="lien" type="button" id="b-verif-acc">Vérifier l’outil sur 4 budgets réels</button> <span>(balances publiques de la DGFiP, résultat en une seconde)</span></p>' : '') +
      '<details class="acc-det"><summary>Quels fichiers puis-je importer ?</summary>' +
        '<ul><li><b>Un tableau Excel ou CSV</b> : celui que vous tenez déjà, ou l’export de votre logiciel financier (chapitres, articles, prévu, voté, mandaté… dans l’ordre que vous voulez).</li>' +
        '<li><b>Le budget en XML</b> : le document budgétaire transmis à la préfecture (TotEM ou logiciel), lu sans aucun réglage.</li>' +
        '<li><b>La balance comptable de la DGFiP</b> (data.economie.gouv.fr, « Balances comptables des communes », filtrée sur votre collectivité) : déposée après le budget, elle ajoute le réalisé de l’année précédente.</li>' +
        '<li>Nomenclature M57 (abrégée ou développée) : chapitres et sections se déduisent des comptes.</li></ul></details>' +
      '</section>';
    const dp = $('#depot'), fi = $('#f-csv');
    $('#b-charg-acc').addEventListener('click', choisirSauvegarde);
    if ($('#b-voir-demo')) $('#b-voir-demo').addEventListener('click', chargerDemoCollectivite);
    if ($('#b-verif-acc')) $('#b-verif-acc').addEventListener('click', tiroirVerifier);
    $('#b-modele').addEventListener('click', () => telecharger('Modele_budget_a_remplir.csv', C.modeleSaisieCSV(new Date().getFullYear()), 'text/csv;charset=utf-8'));
    dp.addEventListener('click', () => fi.click());
    dp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } });
    fi.addEventListener('change', () => { if (fi.files[0]) importer(fi.files[0]); fi.value = ''; });
    dp.addEventListener('dragover', e => { e.preventDefault(); dp.classList.add('on'); });
    dp.addEventListener('dragleave', () => dp.classList.remove('on'));
    dp.addEventListener('drop', e => { e.preventDefault(); dp.classList.remove('on'); const f = e.dataTransfer.files[0]; if (f) importer(f); });
  }
  async function importerGenerique(f) {
    const zone = $('#import-msg');
    const erreur = e => { if (zone) zone.innerHTML = '<div class="err" role="alert"><b>Import impossible.</b> ' + esc(e.message) + '</div>'; else toast(e.message); };   // nosec : message échappé par esc()
    try {
      if (/\.json$/i.test(f.name)) { restaurer(await lireFichier(f)); return; }
      if (/\.xls$/i.test(f.name)) throw new Error('Ancien format Excel (.xls) : enregistrez le fichier au format .xlsx ou en CSV, puis déposez-le à nouveau.');
      if (f.size > 30 * 1024 * 1024) throw new Error('Fichier trop volumineux (plus de 30 Mo).');
      if (/\.xml$/i.test(f.name)) { const ex = C.importerBudgetXML(await lireFichier(f), { plan: PLAN, regroupement: 'fonction', fichier: f.name }); finirImport(ex, ex.lignes.some(l => l.comF) ? 'fonction' : 'aucun', ex.collectivite, 'document budgétaire XML'); return; }
      let feuilles;
      if (/\.xlsx$/i.test(f.name)) {
        if (typeof DecompressionStream === 'undefined') throw new Error('Ce navigateur ne sait pas ouvrir un classeur Excel : utilisez Edge, Chrome ou Firefox à jour, ou un fichier CSV.');
        feuilles = (await C.lireXlsx(await f.arrayBuffer(), true)).filter(F => F.lignes.length);
      } else feuilles = [{ nom: '', lignes: C.lireCSV(await lireFichier(f)) }];
      if (!feuilles.length) throw new Error('Le fichier est vide.');
      // balance DGFiP : reconnue d'elle-même ; versée en réalisé N−1 si un budget N est déjà chargé
      if (C.estBalanceDGFiP(feuilles[0].lignes[0])) {
        const b = C.importerBalance(feuilles[0].lignes, { plan: PLAN, fichier: f.name });
        if (EX && EX.generique && EX.N === b.N + 1) {
          const n = C.verserRealiseN1(EX, b);
          if (b.avertissements) EX.avertissements = (EX.avertissements || []).concat(b.avertissements);
          stocker(EX); charger(EX);
          toast('Réalisé ' + b.N + ' de la balance DGFiP versé sur ' + n + ' compte(s) du budget ' + EX.N + '.' + (b.avertissements ? ' Attention : ' + b.avertissements[0] : '')); return;
        }
        finirImport(b, 'aucun', b.collectivite, 'balance DGFiP ' + b.N + ' (réalisé)'); return;
      }
      assistantImport(feuilles, f.name);
    } catch (e) { erreur(e); }
  }
  /* RG-34 : démonstration de la version publique — budget FICTIF d'une communauté de communes (2027 au 30/11/2027),
     importé comme un fichier de l'utilisateur, puis quelques saisies d'exemple (DM proposées, corrections du BP suivant) */
  const NOM_DEMO = 'Communauté de communes de démonstration';
  function chargerDemoCollectivite() {
    try {
      const rows = C.lireCSV(CB_DEMO.csv), map = C.proposerCorrespondance(rows[0]);
      const ex = C.importerTableau([{ nom: '', lignes: rows, entete: 0 }], map, { plan: PLAN, regroupement: 'fonction', nom: NOM_DEMO, date: '2027-11-30', annee: 2027, fichier: CB_DEMO.nom });
      ex.demo = true; ex.typeColl = 'cc';
      entries = {}; versions = [];
      finirImport(ex, 'fonction', NOM_DEMO, 'démonstration, données fictives');
      const trouver = (cpt, f) => LIG.find(l => l.ac === cpt && String(l.id).split('|')[4] === f) || LIG.find(l => l.ac === cpt);
      const poser = (cpt, f, v) => { const l = trouver(cpt, f); if (l) entries[l.id] = Object.assign(entries[l.id] || {}, v); };
      poser('60612', '325', { dmd: 15000, dmn: 'Hausse du prix de l’électricité au 2e semestre' });
      poser('6413', '421', { dmd: 24000, dmn: 'Renforts d’animateurs pendant l’été' });
      poser('2031', '815', { dmd: -30000, dmn: 'Étude décalée en 2028' });
      poser('2313', '421', { dmd: -250000, dmn: 'Retard du chantier : crédits reportés sur 2028', d: 2600000, n: 'Phase 2 du pôle petite enfance' });
      poser('6574', '40', { d: 175000, n: 'Enveloppe stabilisée, appel à projets associatif' });
      enregistrer(); charger(EX, REG);
      toast('Démonstration chargée : données fictives. « Quitter la démonstration » pour revenir à l’accueil et importer votre fichier.');
    } catch (e) { toast('Démonstration indisponible : ' + e.message); }
  }
  function stocker(ex) { ecrire('extraction', Object.assign({}, ex, { ecartees: resumeEcartees(ex.ecartees) })); }
  function finirImport(ex, mode, nom, quoi) {
    if (!ex.lignes.length) throw new Error('Aucune ligne de budget reconnue dans ce fichier (' + ex.ecartees.length + ' ligne(s) écartée(s)).');
    const reg = C.reglagesGeneriques(ex, mode, nom || ex.collectivite);
    if (nom) ex.collectivite = nom;
    if (EX && EX.demo && !ex.demo) { entries = {}; versions = []; }   // RG-34 : un vrai fichier remplace la démonstration et ses saisies d'exemple
    if (Object.keys(entries).length) { versions.unshift({ id: 'auto-' + Date.now(), label: 'Avant import de ' + (ex.nomFichier || quoi), kind: 'auto', author: '', createdAt: new Date().toISOString(), entries: JSON.parse(JSON.stringify(entries)) }); enregistrer(); }
    ecrire('reglages', reg); stocker(ex); marquerModifie();
    fermer(); charger(ex, reg);
    toast(ex.lignes.length + ' lignes importées (' + quoi + ', exercice ' + ex.N + ')' + (ex.ecartees.length ? ' · ' + ex.ecartees.length + ' écartée(s) : totaux, ordre, titres' : '') + '.' + (ex.avertissements && ex.avertissements.length ? ' Attention : ' + ex.avertissements[0] : ''));
  }
  /* assistant d'import : feuilles retenues, ligne d'en-tête, colonne de chaque champ (proposées, à vérifier), exercice,
     regroupement des cartes ; aperçu et totaux recalculés à chaque choix ; correspondance gardée comme modèle */
  function assistantImport(feuilles, nomFichier) {
    const sig = F => F.lignes[C.detecterEntete(F.lignes)] ? F.lignes[C.detecterEntete(F.lignes)].map(h => String(h).trim().toLowerCase()).join('|') : '';
    const F0 = feuilles.find(F => C.detecterEntete(F.lignes) >= 0) || feuilles[0];
    const h0 = Math.max(0, C.detecterEntete(F0.lignes));
    const entete = F0.lignes[h0] || [];
    const modeles = lire('modeles', {}), cle = sig(F0), modele = modeles[cle];
    const map = Object.assign({}, C.proposerCorrespondance(entete), modele ? modele.map : {});
    const opts = j => '<option value="">— aucune —</option>' + entete.map((h, k) => '<option value="' + k + '"' + (j === k ? ' selected' : '') + '>' + esc(String(h || '(colonne ' + (k + 1) + ')').slice(0, 40)) + '</option>').join('');
    const t = tiroir('Importer : vérifier les colonnes',
      (modele ? '<div class="ok"><b>Modèle reconnu</b> (' + esc(modele.nom || nomFichier) + ', ' + esc(modele.le || '') + ') : les colonnes sont réglées comme la dernière fois.</div>' : '<p>L’outil a reconnu les colonnes de <b>' + esc(nomFichier) + '</b>. Vérifiez chaque choix (ligne d’en-tête : n° ' + (h0 + 1) + (F0.nom ? ', feuille « ' + esc(F0.nom) + ' »' : '') + ').</p>') +
      (feuilles.length > 1 ? '<fieldset class="gimp"><legend>Feuilles à importer</legend>' + feuilles.map((F, k) => '<label><input type="checkbox" class="g-f" value="' + k + '"' + (C.detecterEntete(F.lignes) >= 0 ? ' checked' : '') + '> ' + esc(F.nom || 'Feuille ' + (k + 1)) + ' <span class="cell-small">(' + F.lignes.length + ' lignes)</span></label>').join('') + '</fieldset>' : '') +
      '<div class="gimp-grille">' + C.CHAMPS_IMPORT.map(ch => '<label>' + esc(GEN && ch.id === 'dm' ? 'Décision modificative ou budget supplémentaire' : ch.lab) + '<select data-ch="' + ch.id + '">' + opts(map[ch.id]) + '</select></label>').join('') + '</div>' +
      '<div class="gimp-grille"><label>Exercice (année du budget)<input type="number" id="g-annee" min="2000" max="2100" value="' + esc(map.$annee || new Date().getFullYear()) + '"></label>' +
      '<label>Nom de la collectivité ou du budget<input type="text" id="g-nom" value="' + esc((modele && modele.nom) || '') + '" placeholder="ex. Commune de …, budget principal"></label></div>' +
      '<fieldset class="gimp"><legend>Cartes en haut de l’écran</legend>' +
        '<label><input type="radio" name="g-reg" value="fonction"> une par <b>fonction</b> (enseignement, voirie…)</label>' +
        '<label><input type="radio" name="g-reg" value="service"> une par <b>service ou opération</b></label>' +
        '<label><input type="radio" name="g-reg" value="aucun"> une seule : <b>tout le budget</b></label></fieldset>' +
      '<div id="g-apercu" aria-live="polite"></div>' +
      '<p style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn pri" id="g-go">Importer</button><button class="btn" id="g-annuler">Annuler</button></p>');
    const regDef = (modele && modele.reg) || (map.fonction != null ? 'fonction' : map.service != null ? 'service' : 'aucun');
    (t.querySelector('input[name="g-reg"][value="' + regDef + '"]') || t.querySelector('input[name="g-reg"]')).checked = true;
    const lireChoix = () => {
      const m = {}; t.querySelectorAll('select[data-ch]').forEach(sl => { if (sl.value !== '') m[sl.dataset.ch] = +sl.value; });
      const ks = [...t.querySelectorAll('.g-f')]; const fs = ks.length ? ks.filter(c => c.checked).map(c => feuilles[+c.value]) : feuilles;
      return { m, fs, annee: +t.querySelector('#g-annee').value, nom: t.querySelector('#g-nom').value.trim(), reg: (t.querySelector('input[name="g-reg"]:checked') || {}).value || 'aucun' };
    };
    let dernier = null;
    const apercu = () => {
      const c = lireChoix(), z = t.querySelector('#g-apercu');
      try {
        if (c.m.compte == null && c.m.libelle == null) throw new Error('Choisissez au moins la colonne du compte ou celle du libellé.');
        if (!['bp', 'vo', 're', 'pr', 'en', 'dm', 'r1'].some(k => c.m[k] != null)) throw new Error('Choisissez au moins une colonne de montant (prévu, voté, réalisé…).');
        const ex = C.importerTableau(c.fs.map(F => ({ nom: F.nom, lignes: F.lignes })), Object.assign({ $annee: c.annee }, c.m), { plan: PLAN, annee: c.annee, regroupement: c.reg, nom: c.nom, fichier: nomFichier });
        dernier = { ex, c };
        const tot = (sens, k) => ex.lignes.filter(l => l.sens === sens).reduce((a, l) => a + (l[k] || 0), 0);
        const k1 = c.m.vo != null || c.m.bp != null ? 'vo' : c.m.re != null ? 're' : 'pr';
        const libk = { vo: 'voté', re: 'réalisé', pr: 'proposé' }[k1];
        const ecs = {}; ex.ecartees.forEach(e => { ecs[e.motif] = (ecs[e.motif] || 0) + 1; });
        z.innerHTML = '<div class="ok"><b>' + ex.lignes.length + ' lignes reconnues</b> · dépenses ' + libk + ' ' + E(Math.round(tot('D', k1) * 100)) + ' · recettes ' + libk + ' ' + E(Math.round(tot('R', k1) * 100)) + // nosec : nombres et textes échappés
          (ex.ecartees.length ? ' · écartées : ' + Object.entries(ecs).map(([k, v]) => v + ' ' + esc(k)).join(', ') : '') + '</div>' +
          '<div class="wrap" style="overflow:auto;max-height:240px"><table class="t"><thead><tr><th class="l">Sens</th><th class="l">Chapitre</th><th class="l">Compte</th><th class="l">Libellé</th><th>Voté</th><th>Réalisé</th></tr></thead><tbody>' +
          ex.lignes.slice(0, 8).map(l => '<tr><td class="l">' + (l.sens === 'D' ? 'Dépense' : 'Recette') + ' ' + (l.sec === 'fonctionnement' ? 'F' : 'I') + '</td><td class="l">' + esc(l.pol) + '</td><td class="l">' + esc(l.nat) + '</td><td class="l">' + esc(l.acL.slice(0, 50)) + '</td><td class="num">' + E(Math.round(l.vo * 100)) + '</td><td class="num">' + E(Math.round(l.re * 100)) + '</td></tr>').join('') +
          '</tbody></table></div><p class="cell-small">Les 8 premières lignes. Chapitre, section et sens complétés d’après le compte M57 quand le fichier ne les donne pas.</p>';
        t.querySelector('#g-go').disabled = false;
      } catch (e) { dernier = null; z.innerHTML = '<div class="err" role="alert">' + esc(e.message) + '</div>'; t.querySelector('#g-go').disabled = true; }   // nosec : message échappé
    };
    t.querySelectorAll('select,input').forEach(x => x.addEventListener('change', apercu));
    t.querySelector('#g-annee').addEventListener('input', apercu);
    t.querySelector('#g-annuler').addEventListener('click', fermer);
    t.querySelector('#g-go').addEventListener('click', () => {
      if (!dernier) return;
      const { ex, c } = dernier;
      const md = lire('modeles', {}); md[cle] = { map: c.m, reg: c.reg, nom: c.nom, le: new Date().toLocaleDateString('fr-FR') }; ecrire('modeles', md);
      try { finirImport(ex, c.reg, c.nom, nomFichier); } catch (e) { toast(e.message); }
    });
    apercu();
  }
  function resumeEcartees(L) {
    if (!Array.isArray(L) || (L[0] && L[0].n != null && !L[0].cle)) return L;
    const m = {}; for (const l of L) { const k = l.motif || '?'; m[k] = m[k] || { n: 0, bp: 0 }; m[k].n++; m[k].bp += C.cts(l.bp); }
    return Object.entries(m).map(([motif, v]) => ({ motif, n: v.n, bp: v.bp }));
  }
  const lisib = t => { t = String(t || '').toLowerCase(); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
  const jour = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '?';

  function ecranAccueil() {
    if (GEN) { ecranAccueilGenerique(); return; }
    $('#app').innerHTML = // nosec : texte fixe
      '<section class="accueil" aria-labelledby="t-acc">' +
      (ANNEE ? '<h2 id="t-acc">Suivre le budget ' + ANNEE + ', préparer ses décisions modificatives et le BP ' + (ANNEE + 1) + '</h2>' +
        '<p>Glissez ici la requête BI « détail crédits annuels » de ' + ANNEE + ' (CSV ou Excel .xlsx). <b>En attendant qu\'elle existe</b>, celle de ' + (ANNEE - 1) + ' suffit : le budget ' + ANNEE + ' s\'ouvre avec le BP ' + ANNEE + ' des auditions budgétaires et le réalisé ' + (ANNEE - 1) + ' à date. Tout s\'affiche seul, pour chaque commission. <b>Rien ne quitte ce poste.</b></p>'
        : '<h2 id="t-acc">Suivre le budget de l\'année et préparer le BP suivant, à partir de la requête du logiciel financier</h2>' +
        '<p>Glissez ici l\'extraction BI « détail crédits annuels » (CSV ou Excel .xlsx), ou la base de données BP des Finances (.xlsx). L\'outil refait seul les graphiques, les tableaux, la synthèse élus et le contrôle, pour chaque commission. <b>Rien ne quitte ce poste.</b></p>') +
      '<div class="depot" id="depot" data-tuto="import" tabindex="0" role="button" aria-describedby="t-acc"><b>Déposer la requête « détail crédits annuels » (CSV ou Excel .xlsx)</b>ou cliquer pour la choisir</div>' +
      '<input type="file" id="f-csv" accept=".csv,.txt,.xlsx,.xls,.json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/json" hidden>' +
      '<p class="charg-acc"><button class="btn pri" type="button" id="b-charg-acc">Charger mes dernières données</button> <span class="cell-small" style="display:inline">le fichier « Mes_donnees_… .json » enregistré en fin de séance (requête, saisies, versions et réglages reviennent d\'un coup), ou la requête CSV / Excel</span></p>' +
      '<div id="import-msg" aria-live="polite"></div>' +
      (ANNEE ? '<div class="etapes"><div><b>1. Comprendre</b><br>Graphiques par commission et thématique : du réalisé ' + (ANNEE - 1) + ' au voté ' + ANNEE + ', puis aux DM.</div>' +
        '<div><b>2. Suivre</b><br>BP, voté et consommé ' + ANNEE + ' à date, avec le curseur de consommation, à côté du réalisé ' + (ANNEE - 1) + ' ; les lignes en dépassement ou en retard ressortent.</div>' +
        '<div><b>3. Préparer les DM</b><br>Besoins en plus ou en moins par ligne, justifiés, et équilibre de chaque décision modificative ' + ANNEE + '.</div></div>'
        : '<div class="etapes"><div><b>1. Préparer le BP</b><br>Le projet arbitré (ou proposé) de l\'extraction pré-remplit l\'année suivante ; on le corrige dans les cases jaunes, on commente, on garde des versions.</div>' +
        '<div><b>2. Suivre</b><br>BP, voté et réalisé à date de l\'année, avec le curseur de consommation, à côté de l\'année précédente ; les lignes en dépassement ou en retard ressortent.</div>' +
        '<div><b>3. Préparer une DM</b><br>Besoins en plus ou en moins par ligne, justifiés, et équilibre de la décision modificative.</div></div>') +
      '<p style="margin-top:18px;color:var(--muted);font-size:12.5px">Commissions, lignes et intitulés sont fournis' + (PROFIL.demo ? '' : ' (ceux des fichiers « Esquisse BP 2027 »)') + ' ; une clé nouvelle se range d\'elle-même dans sa thématique. La saisie s\'échange par le journal (.json).</p></section>';
    const dp = $('#depot'), fi = $('#f-csv');
    const bca = $('#b-charg-acc'); if (bca) bca.addEventListener('click', choisirSauvegarde);
    dp.addEventListener('click', () => fi.click());
    dp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } });
    fi.addEventListener('change', () => { if (fi.files[0]) importer(fi.files[0]); fi.value = ''; });
    ['dragenter', 'dragover'].forEach(t => dp.addEventListener(t, e => { e.preventDefault(); dp.classList.add('on'); }));
    ['dragleave', 'drop'].forEach(t => dp.addEventListener(t, e => { e.preventDefault(); dp.classList.remove('on'); }));
    dp.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) importer(f); });
  }

  /* ==========================================================================
     EN-TÊTE
     ========================================================================== */
  function entete() {
    const svcs = [...new Set(LIG.filter(l => S.com === 'all' || l.com === S.com).map(l => l.svc))].sort();
    const noms = (REG.services || {});
    // direction gestionnaire : portée par le fichier des Finances, plus parlante que le code du service
    const dirs = [...new Set(LIG.filter(l => (S.com === 'all' || l.com === S.com) && l.dir).map(l => l.dir))].sort((a, b) => a.localeCompare(b, 'fr'));
    if (S.dir !== 'all' && !dirs.includes(S.dir)) S.dir = 'all';
    // ruban des commissions : une carte par commission, lisible d'emblée (lettre, intitulé, BP N+1 et évolution des dépenses)
    const carteCom = (code, lettre, nom, titre, L, k) => {
      const a = C.agreger(L, entries).D, on = S.com === code;
      let ev, montant;
      if (ANNEE && !PJ()) {                                                   // année suivie : voté N, consommé ou évolution du BP
        montant = M(a.vo);
        const d = a.bp - a.bp1;
        ev = a.re ? '<span>' + nf0.format(a.vo ? a.re / a.vo * 100 : 0) + ' % consommé</span>'
          : a.lref ? '<span class="' + cls(d, 'D') + '">' + fleche(d) + ' ' + pct(d, a.bp1) + ' / BP ' + N1() + '</span>' : '<span class="flat">voté ' + Nn() + '</span>';
      } else {
        montant = a.n ? M(a.es) : M(a.bp);
        ev = a.ecart == null ? '<span class="flat">à renseigner</span>' : '<span class="' + cls(a.ecart, 'D') + '">' + fleche(a.ecart) + ' ' + pct(a.ecart, a.base) + '</span>';
      }
      return '<button class="com" role="radio" aria-checked="' + on + '" data-com="' + esc(code) + '" title="' + esc(titre) + '" style="--c:var(--c' + k + ')">' +
        '<span class="com-h"><span class="com-l" aria-hidden="true">' + esc(lettre) + '</span><span class="com-m"><b>' + montant + '</b>' + ev + '</span></span>' +
        '<span class="com-n">' + esc(nom) + '</span></button>';
    };
    const ruban = '<nav class="coms" role="radiogroup" aria-label="Commission" data-tuto="commission">' +
      carteCom('all', GEN ? 'Σ' : '45', GEN ? 'Tout le budget' : 'Tout le Département', (GEN ? 'Tout le budget' : 'Tout le Département') + ' : ' + (ANNEE && !PJ() ? 'dépenses votées ' + Nn() + ' et consommation' : 'dépenses du ' + libBP(true) + ', évolution par rapport au BP ' + Nn()), LIG, 0) +
      REG.commissions.map((c, i) => carteCom(c.code, c.code, c.court || ((REG_DEFAUT.commissions || []).find(d => d.code === c.code) || {}).court || c.nom, 'Commission ' + c.code + ' — ' + c.nom + (c.presidence ? ' (présidence : ' + c.presidence + ')' : '') + ' : ' + (ANNEE && !PJ() ? 'dépenses votées ' + Nn() + ' et consommation' : 'dépenses du ' + libBP(true) + ', évolution par rapport au BP ' + Nn()), LIG.filter(l => l.com === c.code), i % 7 + 1)).join('') +
      (LIG.some(l => !l.com) ? carteCom('?', '?', 'Lignes sans commission', 'Lignes à rattacher dans les réglages', LIG.filter(l => !l.com), 0) : '') + '</nav>';
    const tab = (v, t, tuto, titre) => '<button role="tab" data-v="' + v + '" aria-selected="' + (S.vue === v) + '" data-tuto="' + tuto + '"' + (titre ? ' title="' + esc(titre) + '"' : '') + '>' + t + '</button>';
    $('#head').innerHTML = // nosec : texte fixe, données échappées par esc()
      '<div class="l1">' + (window.CB_LOGO ? '<img alt="' + esc(ORGA) + '" src="' + window.CB_LOGO + '">' : '') + '<span class="h1" aria-hidden="true">' + APP.nom + '</span>' +
      (GEN && EX.collectivite ? '<span class="coll-n">' + esc(EX.collectivite) + '</span>' : '') +
      '<span class="meta"><label>Données au <input type="date" id="i-date" title="' + esc(EX.dateSource || 'date des données') + '" value="' + esc(EX.dateArrete) + '" aria-describedby="d-aide"' + (EX.dateDevinee ? ' style="border:2px solid var(--jaune)"' : '') + '></label>' + (EX.dateDevinee ? ' <b id="d-aide" style="color:var(--warn)">date non lue dans le nom du fichier : à confirmer</b>' : EX.dateSource ? '<span id="d-aide" class="sr">' + esc(EX.dateSource) + '</span>' : '<span id="d-aide" class="sr">date d\'arrêté de l\'extraction</span>') + ' · budget <b>' + EX.N + '</b> · ' + nf0.format(EX.lignes.filter(l => !l.aud).length) + ' lignes retenues</span>' +
      '<span class="loc">Version locale — vos chiffres ne quittent pas ce poste</span>' +
      (PROFIL.demo || (EX && EX.demo) ? '<span class="demo-b" title="Politiques, montants, directions et textes inventés : aucun budget réel">Démonstration · données fictives</span>' + (GEN ? '<button class="btn" id="b-demo-raz" title="Effacer la démonstration et revenir à l’accueil pour importer votre fichier">Quitter la démonstration</button>' : '<button class="btn" id="b-demo-raz" title="Effacer les saisies et recharger les données de démonstration">Remettre la démo à zéro</button>') : '') +
      (EX.ouverture ? '<span class="ouv-b" title="Dès la première requête ' + Nn() + ', déposez-la : BP, voté et consommé ' + Nn() + ' prendront le relais ; les DM saisies restent.">En attendant la requête ' + Nn() + ' : BP ' + Nn() + ' = auditions budgétaires · réalisé ' + N1() + ' au ' + jour(EX.ouverture.dateArrete) + '</span>' : '') +
      '<button class="com-puce" id="b-com-puce" type="button" title="Afficher les commissions" style="--c:var(--c' + Math.max(0, S.com === 'all' ? 0 : REG.commissions.findIndex(c => c.code === S.com) + 1) + ')"><i aria-hidden="true"></i>' + esc(perim(S.com, true)) + '&nbsp;▴</button>' +
      '<span class="sp"></span>' +
      '<span class="sauv" data-tuto="sauvegarde"><span id="etat-sauv" class="etat-sauv"></span><button class="btn pri" id="b-sauv" title="Enregistrer dans un fichier toutes vos données : requête, saisies, versions, réglages. À faire en fin de séance.">Enregistrer mes données</button>' +
      '<button class="btn" id="b-charg" title="Recharger le fichier « Mes_donnees_… .json » enregistré la dernière fois, ou la requête « détail crédits annuels » (CSV, Excel)">Charger mes données</button></span>' +
      (GEN ? '<button class="btn" id="b-nouv" title="Importer un autre fichier : budget, suivi Excel, document XML ou balance DGFiP (réalisé de l\'année précédente)">Importer un fichier</button>' : '') + (GEN ? '' : '<button class="btn" id="b-nouv" title="Charger une extraction plus récente (la saisie est conservée) ou celle de l\'année précédente comme référence">Nouvelle extraction</button>') + '</div>' +
      ruban +
      '<div class="bar">' +
      '<div class="tabs" role="tablist" aria-label="Temps de l\'année">' + (GEN ? tab('graph', 'Vue d’ensemble', 'onglet-graph', 'Graphiques : du réalisé ' + N1() + ' au budget ' + Np()) + tab('suivi', 'Exécution ' + Nn(), 'onglet-suivi', 'Où en est le budget ' + Nn() + ' : voté, engagé, mandaté, disponible') + tab('bp', 'Budget ' + Np(), 'onglet-bp', 'Préparer le budget primitif ' + Np() + ' ligne par ligne') + tab('dm', 'Ajustements ' + Nn(), 'onglet-dm', 'Décision modificative ou budget supplémentaire ' + Nn() + ' : besoins en plus ou en moins')
        : tab('graph', 'Graphiques', 'onglet-graph') + tab('bp', 'BP ' + Np(), 'onglet-bp') + tab('suivi', 'Suivi ' + Nn(), 'onglet-suivi') + tab('dm', 'DM ' + Nn(), 'onglet-dm')) + '</div>' +
      (dirs.length ? '<label class="sel">Direction <select id="s-dir"><option value="all">Toutes</option>' + dirs.map(d => '<option value="' + esc(d) + '"' + (S.dir === d ? ' selected' : '') + '>' + esc(d) + '</option>').join('') + '</select></label>' : '') +
      '<label class="sel">Service gestionnaire <select id="s-svc"><option value="all">Tous</option>' + svcs.map(s => '<option value="' + esc(s) + '"' + (S.svc === s ? ' selected' : '') + '>' + esc(noms[s] ? s + ' — ' + noms[s] : s) + '</option>').join('') + '</select></label>' +
      '<span class="sp"></span>' +
      '<span class="grp" data-tuto="documents"><span>Documents</span><button class="btn pri" id="b-synth">Synthèse élus</button><button class="btn" id="b-xlsx">Excel</button>' + (GEN ? '<button class="btn" id="b-rapports" title="Projets de documents budgétaires en Word : présentation synthétique, rapport d’orientation, délibérations">Rapports budgétaires</button>' : '<button class="btn clignote" id="b-rapports" title="Projets de rapports du BP ' + Np() + ' en Word">Rapports budgétaires ' + Np() + '</button>') + '<button class="btn" id="b-csv" title="Fichier texte, pour un autre logiciel">CSV</button></span>' +
      '<span class="grp" data-tuto="suivi-outils"><span>' + (GEN ? 'Outils' : 'Suivi') + '</span><button class="btn" id="b-ctrl">Contrôle' + (CTRL.ecarts.length || CTRL.doublons.length || (EX.avertissements || []).length ? ' ⚠' : ' ✓') + '</button><button class="btn pri" id="b-vers">Versions</button>' + (GEN ? (window.CB_REFERENCE ? '<button class="btn" id="b-verif" title="Rejoue l’import de 4 budgets réels publics et compare le résultat, au centime, aux chiffres attendus">Vérifier l’outil</button>' : '') : '<button class="btn" id="b-reg">Réglages</button>') + '</span>' +
      '</div>';
    if ($('#b-demo-raz')) $('#b-demo-raz').addEventListener('click', () => {
      if (!confirm(GEN ? 'Effacer la démonstration et revenir à l’accueil ?' : 'Effacer vos essais et recharger les données de démonstration ?')) return;
      try { Object.keys(localStorage).filter(k => k.startsWith(NS)).forEach(k => localStorage.removeItem(k)); } catch (e) { /* stockage indisponible */ }
      location.reload(); });
    $('#b-com-puce').addEventListener('click', () => { document.body.classList.remove('replie'); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    $('#i-date').addEventListener('change', e => { const v = e.target.value; if (!/^\d{4}-\d\d-\d\d$/.test(v)) return; EX.dateArrete = v; EX.dateDevinee = false; EX.dateSource = 'saisie';
      const st = lire('extraction', null); if (st) { st.dateArrete = v; st.dateDevinee = false; st.dateSource = 'saisie'; ecrire('extraction', st); } rendre(); toast('Date de l\'extraction : ' + jour(v) + '.'); });
    const coms_ = [...document.querySelectorAll('.coms .com')];
    coms_.forEach((b, i) => {
      b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
      b.addEventListener('click', () => { if (S.com === b.dataset.com) return; S.com = b.dataset.com; S.svc = 'all'; S.dir = 'all'; prefs(); rendre();
        const n = document.querySelector('.coms .com[aria-checked="true"]'); if (n) n.focus({ preventScroll: true }); });
      b.addEventListener('keydown', e => {                                    // flèches : commission précédente ou suivante
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
        e.preventDefault(); const c = coms_[(i + d + coms_.length) % coms_.length]; c.click();
      });
    });
    if (!coms_.some(b => b.tabIndex === 0) && coms_[0]) coms_[0].tabIndex = 0;
    const act = document.querySelector('.coms .com[aria-checked="true"]'); if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const sd = $('#s-dir'); if (sd) sd.addEventListener('change', e => { S.dir = e.target.value; prefs(); rendre(); });
    $('#s-svc').addEventListener('change', e => { S.svc = e.target.value; prefs(); rendre(); });
    document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { S.vue = b.dataset.v; prefs(); rendre(); }));
    $('#b-sauv').addEventListener('click', sauvegarder);
    $('#b-charg').addEventListener('click', choisirSauvegarde);
    majEtatSauvegarde();
    $('#b-nouv').addEventListener('click', () => { const fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.csv,.txt,.xlsx,.xls' + (GEN ? ',.xml' : ''); fi.onchange = () => fi.files[0] && importer(fi.files[0]); fi.click(); });
    $('#b-synth').addEventListener('click', imprimerSynthese);
    $('#b-csv').addEventListener('click', exporterCSV);
    $('#b-xlsx').addEventListener('click', exporterXlsx);
    if ($('#b-rapports')) $('#b-rapports').addEventListener('click', GEN ? tiroirDocsCollectivite : tiroirRapports);
    $('#b-ctrl').addEventListener('click', tiroirControle);
    if ($('#b-verif')) $('#b-verif').addEventListener('click', tiroirVerifier);
    $('#b-vers').addEventListener('click', tiroirVersions);
    if ($('#b-reg')) $('#b-reg').addEventListener('click', tiroirReglages);
  }

  /* ==========================================================================
     VUES
     ========================================================================== */
  function rendre() {
    if (!EX) return ecranAccueil();
    entete();
    const v = S.vue === 'graph' ? vueGraph() : S.vue === 'suivi' ? vueSuivi() : S.vue === 'dm' ? vueDM() : vueBP();
    const pp = GEN ? premiersPas() : '';
    $('#app').innerHTML = '<main>' + (pp || filSeance()) + v + '</main>'; // nosec : vues construites avec esc()
    brancher(); if (pp) brancherPremiersPas();
  }
  /* RG-37 : « Premiers pas » de la version publique — six gestes, cochés tout seuls quand on les fait ; chaque étape
     est aussi un bouton qui y mène ; masquable ; le fil « En séance » reprend sa place ensuite */
  const PP = () => [['carte', 'Choisir une carte', 'en haut : une fonction ou tout le budget'], ['suivi', 'Voir l’exécution ' + Nn(), 'voté, engagé, mandaté, disponible'],
    ['bp', 'Préparer le budget ' + Np(), 'une case par ligne'], ['question', 'Poser une question', 'à l’assistant, en bas à droite'],
    ['doc', 'Sortir un document', 'synthèse élus ou rapports budgétaires'], ['sauv', 'Enregistrer mon travail', 'un fichier à recharger la prochaine fois']];
  function premiersPas() {
    const st = lire('premiersPas', { fait: [], masque: false }); if (st.masque) return '';
    const L = PP(), n = L.filter(x => st.fait.includes(x[0])).length, fini = n === L.length;
    return '<section class="pp" id="pp" aria-label="Premiers pas">' +
      '<div class="pp-t"><b>' + (fini ? 'Bravo, vous avez fait le tour !' : 'Premiers pas') + '</b><span class="pp-n">' + n + ' / ' + L.length + '</span><span class="pp-barre" aria-hidden="true"><i style="width:' + Math.round(n / L.length * 100) + '%"></i></span>' +
      '<button class="lien" type="button" id="pp-x">' + (fini ? 'Fermer' : 'Masquer') + '</button></div>' +
      '<ol class="pp-l">' + L.map((x, k) => { const f = st.fait.includes(x[0]); return '<li><button type="button" class="pp-e' + (f ? ' fait' : '') + '" data-pp="' + x[0] + '"><span class="pp-c" aria-hidden="true">' + (f ? ICO.ok : k + 1) + '</span><span><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></span>' + (f ? '<span class="sr"> (fait)</span>' : '') + '</button></li>'; }).join('') + '</ol></section>';
  }
  function marquerPas(k) {
    if (!GEN) return;
    const st = lire('premiersPas', { fait: [], masque: false }); if (st.fait.includes(k)) return;
    st.fait.push(k); ecrire('premiersPas', st);
    const el = $('#pp'); if (el) { const h = premiersPas(); if (h) { el.outerHTML = h; brancherPremiersPas(); } } // nosec : texte fixe, libellés échappés
  }
  function eclairer(sel) { const e = $(sel); if (!e) return; document.body.classList.remove('replie'); window.scrollTo({ top: 0, behavior: 'smooth' }); e.classList.remove('eclair'); void e.offsetWidth; e.classList.add('eclair'); setTimeout(() => e.classList.remove('eclair'), 2200); }
  function brancherPremiersPas() {
    const x = $('#pp-x'); if (x) x.addEventListener('click', () => { const st = lire('premiersPas', { fait: [], masque: false }); st.masque = true; ecrire('premiersPas', st); rendre(); toast('« Premiers pas » masqués : l’assistant (« Par où commencer ? ») les retrouve.'); });
    document.querySelectorAll('[data-pp]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.pp;
      if (k === 'suivi' || k === 'bp') { S.vue = k; prefs(); marquerPas(k); rendre(); window.scrollTo(0, 0); }
      else if (k === 'question') { const a = $('#asst-bouton'); if (a) a.click(); }
      else if (k === 'carte') eclairer('.coms');
      else if (k === 'doc') eclairer('[data-tuto="documents"]');
      else if (k === 'sauv') eclairer('[data-tuto="sauvegarde"]');
    }));
  }
  /* les gestes sont reconnus où qu'ils soient faits (phase de capture : avant que la vue ne se redessine) */
  if (GEN) document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('.coms .com, .tabs [data-v], [data-fil], #asst-bouton, #b-synth, #b-rapports, #b-sauv'); if (!t) return;
    if (t.matches('.coms .com')) marquerPas('carte');
    else if (t.matches('#asst-bouton')) marquerPas('question');
    else if (t.matches('#b-synth, #b-rapports')) marquerPas('doc');
    else if (t.matches('#b-sauv')) marquerPas('sauv');
    else { const v = t.dataset.v || t.dataset.fil; if (v === 'suivi' || v === 'bp') marquerPas(v); }
  }, true);

  /* RG-22 : fil « En séance » (repère des fichiers « Esquisse ») et bouton « i » : d'où viennent les chiffres */
  function filSeance() {
    const et = (n, t, s, on, act) => '<button class="fil-e' + (on ? ' on' : '') + '" data-fil="' + act + '"><b>' + n + '</b><span>' + t + '<small>' + s + '</small></span></button>';
    return '<nav class="fil" aria-label="En séance"><span class="fil-t">En séance</span>' +
      et(1, 'Comprendre', 'graphiques', S.vue === 'graph', 'graph') + '<i aria-hidden="true">›</i>' +
      // même fil dans les deux outils ; hors préparation du BP N+1, l'étape 2 mène aux tableaux du suivi de l'année
      (PJ() || !ANNEE ? et(2, 'Détailler et ajuster', 'tableaux du BP ' + Np(), S.vue === 'bp', 'bp') : et(2, 'Détailler et ajuster', 'tableaux du suivi ' + Nn(), S.vue === 'suivi', 'suivi')) + '<i aria-hidden="true">›</i>' +
      et(3, 'Diffuser', 'synthèse élus, Excel', false, 'synth') +
      '<span class="sp"></span><button class="btn info" id="b-info" title="D\'où viennent ces chiffres ?" aria-label="Informations sur les chiffres">i</button></nav>';
  }
  // validation des chiffres par la direction des Finances (portée par les auditions figées, lue en direct)
  function VALID() { const A = window.CB_AUDITIONS || {}, v = A.validation; return v && v.texte && (!EX || !A.annee || A.annee === Np()) ? v : null; }
  function validDD() { const v = VALID(); return v ? '<dt>Validation</dt><dd><b>✓ ' + esc(v.texte) + '</b></dd>' : ''; }
  function tiroirInfo() {
    const au = EX.auditions, av = AV();
    if (ANNEE && !PJ()) {
      const o = EX.ouverture;
      tiroir('D\'où viennent ces chiffres', '<dl class="fiche-dl">' +
        '<dt>Requête</dt><dd>' + (o ? 'requête BI « détail crédits annuels » de ' + o.depuis + ', données au ' + jour(o.dateArrete) + ' : le budget ' + Nn() + ' est ouvert en attendant sa première requête' : 'requête BI « détail crédits annuels » ' + Nn() + ', données au ' + jour(EX.dateArrete) + (av != null ? ' (' + nf0.format(av * 100) + ' % de l\'année écoulée)' : '')) + '</dd>' +
        '<dt>Réalisé ' + N1() + '</dt><dd>' + (o ? 'mandats et titres ' + N1() + ' émis au ' + jour(o.dateArrete) + ' : provisoire, jusqu\'à la clôture de l\'exercice' : 'compte administratif ' + N1() + ' (colonne de la requête)') + '</dd>' +
        '<dt>BP ' + Nn() + '</dt><dd>' + (o ? 'montant ' + o.source + ' à l\'issue des auditions budgétaires (' + esc((window.CB_AUDITIONS || {}).source || 'fichier des Finances') + ')' : 'budget primitif voté, colonne « BP N » de la requête') + '</dd>' +
        '<dt>Voté ' + Nn() + '</dt><dd>' + (o ? 'égal au BP ' + Nn() + ' tant qu\'aucune décision modificative n\'est votée' : 'BP + décisions modificatives votées, colonne « Voté N »') + '</dd>' +
        '<dt>Consommé ' + Nn() + '</dt><dd>' + (o ? 'à zéro jusqu\'à la première requête ' + Nn() : 'mandats ou titres émis depuis le 1er janvier ; la barre le rapporte au voté') + '</dd>' +
        (o ? '' : '<dt>Engagé et disponible</dt><dd>colonne « Engagé N » de la requête : engagements pris sur l\'année, réalisé compris ; disponible = voté − engagé, comme la colonne « Disponible » de la requête</dd>') +
        '<dt>BP et voté ' + N1() + '</dt><dd>' + (REF && REF.N === N1() ? 'requête ' + N1() + ' du ' + jour(REF.dateArrete) + ', gardée en référence' : 'déposez une requête ' + N1() + ' pour les afficher') + '</dd>' +
        '<dt>DM ' + Nn() + '</dt><dd>besoins en plus ou en moins saisis dans l\'outil, par ligne, avec leur justification ; ils restent quand une nouvelle requête est déposée</dd>' +
        '<dt>Commissions et lignes</dt><dd>celles de l\'outil « Suivi ' + N1() + ' et BP ' + Nn() + ' » : commission des Finances sauf choix arrêtés, lignes et intitulés des fichiers « Esquisse BP ' + Nn() + ' » ; une clé nouvelle se range d\'elle-même dans « Autres crédits » de sa thématique</dd>' +
        validDD() + '<dt>Contrôle</dt><dd>' + (CTRL.ecarts.length ? CTRL.ecarts.length + ' écart(s) : voir Contrôle' : 'totaux égaux à la requête au centime') + '</dd></dl>' +
        '<p class="cell-small" style="margin-top:14px">Fichier local : aucune donnée ne quitte ce poste. ' + esc(APP.nom) + ' v' + esc(APP.version) + '.</p>');
      return;
    }
    tiroir('D\'où viennent ces chiffres', '<dl class="fiche-dl">' +
      '<dt>Extraction</dt><dd>' + esc(EX.format === 'finances' ? 'base de données BP des Finances' : 'requête BI « détail crédits annuels »') + ', données au ' + jour(EX.dateArrete) + (av != null ? ' (' + nf0.format(av * 100) + ' % de l\'année écoulée)' : '') + '</dd>' +
      '<dt>Réalisé ' + N1() + '</dt><dd>compte administratif ' + N1() + ' (colonne de l\'extraction)</dd>' +
      '<dt>BP et voté ' + Nn() + '</dt><dd>budget primitif, puis BP + décisions modificatives, colonnes de l\'extraction</dd>' +
      '<dt>Réalisé ' + Nn() + ' à date</dt><dd>mandats ou titres émis depuis le 1er janvier ; la barre le rapporte au voté</dd>' +
      '<dt>Engagé et disponible</dt><dd>colonne « Engagé N » de la requête : engagements pris sur l\'année, réalisé compris ; disponible = voté − engagé, comme la colonne « Disponible » de la requête</dd>' +
      '<dt>BP ' + Np() + '</dt><dd>' + (PJ() ? (ARB() ? 'montant arbitré' : 'montant proposé à l\'issue des auditions budgétaires') + (au && au.applique ? ' — ' + esc(au.source) : '') + ' ; une correction saisie dans l\'outil le remplace et reste signalée ✎' : 'à saisir dans l\'outil') + '</dd>' +
      '<dt>Évolution</dt><dd>du BP ' + Nn() + ' au BP ' + Np() + ', sur les lignes renseignées</dd>' +
      '<dt>Commissions</dt><dd>commission des Finances, sauf choix arrêtés (informatique et fibre en B, canal d\'Orléans et véloroutes en B, canal de la Sauldre en D, lignes des fichiers « Esquisse », DIH, PAD)</dd>' +
      '<dt>Lignes et intitulés</dt><dd>' + (PROFIL.demo ? 'définis pour la démonstration' : 'repris des fichiers « Esquisse BP 2027 » des commissions A à F et du fichier DS2I') + ' ; à défaut, descriptif des Finances ou libellés de l\'action et de la nature</dd>' +
      validDD() + '<dt>Contrôle</dt><dd>' + (CTRL.ecarts.length ? CTRL.ecarts.length + ' écart(s) : voir Contrôle' : 'totaux égaux à l\'extraction au centime') + '</dd></dl>' +
      '<p class="cell-small" style="margin-top:14px">Fichier local : aucune donnée ne quitte ce poste. ' + esc(APP.nom) + ' v' + esc(APP.version) + '.</p>');
  }
  // hauteurs de l'en-tête et du bandeau de titre figés, pour placer le bandeau et les tableaux juste en dessous
  (function hauteursFigees() {
    const maj = () => {
      const h = document.getElementById('head'), t = document.querySelector('main .titre');
      document.documentElement.style.setProperty('--h-head', (h ? h.offsetHeight : 0) + 'px');
      document.documentElement.style.setProperty('--h-titre', (t ? t.offsetHeight : 0) + 'px');
      const th = document.querySelector('main .t thead');
      document.documentElement.style.setProperty('--h-thead', (th ? th.offsetHeight : 0) + 'px');
    };
    try { const ro = new ResizeObserver(maj); const h = document.getElementById('head'), m = document.getElementById('app'); if (h) ro.observe(h); if (m) ro.observe(m); } catch (e) { /* navigateur ancien : valeurs par défaut du CSS */ }
    window.addEventListener('resize', maj); setTimeout(maj, 0);
  })();

  /* RG-29 : réponses de l'assistant sur les chiffres chargés — calcul local (C.interrogerChiffres), rien ne sort du poste */
  function repondreChiffres(question, opt) {
    opt = opt || {};
    if (!EX) return opt.force ? null : C.interrogerChiffres(question, [], {}, {}) ? { html: '<p>Je peux répondre sur les chiffres une fois la requête chargée : déposez la requête « détail crédits annuels » ou chargez vos données.</p>' } : null;
    const r = C.interrogerChiffres(question, LIG, entries, { N: Nn(), com: S.com, av: AV(), seuil: S.seuil, elargir: GEN, force: !!opt.force });
    if (!r) return null;
    const portee = perim(r.com) + ' · ' + (r.sens === 'D' ? 'dépenses' : 'recettes') +
      (r.sec === 'investissement' ? ' d’investissement' : r.sec === 'fonctionnement' ? ' de fonctionnement' : '') + (r.comptes && r.comptes.length ? ' · compte' + (r.comptes.length > 1 ? 's ' : ' ') + r.comptes.join(', ') : '') + (r.sujet.length ? ' · lignes contenant « ' + r.sujet.join(' ') + ' »' + (r.approche ? ' (au moins un des mots)' : '') : '');
    let h = '<p class="asst-portee">' + esc(portee) + '</p>' + (r.elargi ? '<p class="asst-pied">Rien sur la carte affichée : réponse cherchée dans tout le budget.</p>' : '');
    if (r.vide) return { faible: true, sujet: r.sujet, html: h + '<p>Aucune ligne ne correspond. ' + (r.comptes && r.comptes.length && !LIG.some(l => r.comptes.some(n => String(l.ac || '').startsWith(n))) ? 'Ce compte n’est pas dans le fichier chargé.' : GEN ? 'Essayez un autre mot, ou choisissez une autre carte en haut de l’écran.' : 'Essayez un autre mot, ou une autre commission (« … en commission D »).') + '</p>' };
    const t = r.total, kv = (l, v, sub) => '<div class="asst-kv"><span>' + esc(l) + '</span><b>' + v + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
    const li = (v, droite) => '<li><span>' + esc(v.nl) + (r.com === 'all' && v.com ? ' <small>(' + esc(v.com) + ')</small>' : '') + '</span><b>' + droite + '</b></li>';
    const liste = (titre, f) => r.lignes.length ? '<p class="asst-st">' + titre + '</p><ol class="asst-liste">' + r.lignes.map(v => li(v, f(v))).join('') + '</ol>' + (r.nLignes > r.lignes.length ? '<p class="asst-pied">… et ' + (r.nLignes - r.lignes.length) + ' autre(s) ligne(s).</p>' : '') : '';
    if (r.type === 'alertes') {
      h += '<p><b>' + r.nAlertes + ' ligne' + (r.nAlertes > 1 ? 's' : '') + ' à surveiller</b> sur ' + r.n + ' (dépassement du voté, ou consommation en retard de plus de ' + S.seuil + ' points sur l\'année écoulée).</p>' +
        liste('Les plus importantes', v => esc(v.al) + ' · ' + M(v.re) + ' / ' + M(v.vo));
    } else if (r.type === 'dispo') {
      h += '<div class="asst-kvs">' + kv('Voté ' + r.N, M(t.vo)) + kv('Engagé ' + r.N, M(t.en)) + kv('Disponible', M(t.dispo), 'voté − engagé') + '</div>' + liste('Plus gros disponibles', v => M(v.dispo));
    } else if (r.type === 'conso') {
      h += '<div class="asst-kvs">' + kv('Réalisé ' + r.N, M(t.re), t.vo ? nf0.format(t.re / t.vo * 100) + ' % du voté' : '') + kv('Engagé ' + r.N, M(t.en), t.vo ? nf0.format(t.en / t.vo * 100) + ' % du voté' : '') + kv('Voté ' + r.N, M(t.vo)) + '</div>' +
        liste('Plus gros réalisés', v => M(v.re) + (v.vo ? ' · ' + nf0.format(v.re / v.vo * 100) + ' %' : ''));
    } else if (!PJ() && !t.es) {
      h += '<div class="asst-kvs">' + kv('Voté ' + r.N, M(t.vo)) + kv('BP ' + r.N, M(t.bp)) + kv('Réalisé ' + r.N, M(t.re), t.vo ? nf0.format(t.re / t.vo * 100) + ' % du voté' : '') + kv('Réalisé ' + (r.N - 1), M(t.r1)) + '</div>' +
        liste('Principales lignes (voté ' + r.N + ')', v => M(v.vo) + (v.vo ? ' <small>' + nf0.format(v.re / v.vo * 100) + ' % réalisé</small>' : ''));
    } else {
      h += '<div class="asst-kvs">' + kv('BP ' + r.Np + ' retenu', M(t.es)) + kv('BP ' + r.N, M(t.bp)) + kv('Évolution', Ms(t.es - t.base), pct(t.es - t.base, t.base)) + kv('Réalisé ' + (r.N - 1), M(t.r1)) + '</div>';
      if (r.type === 'hausses') h += liste('Plus fortes hausses BP ' + r.N + ' → BP ' + r.Np, v => Ms(v.ev));
      else if (r.type === 'baisses') h += liste('Plus fortes baisses BP ' + r.N + ' → BP ' + r.Np, v => Ms(v.ev));
      else h += liste('Principales lignes (BP ' + r.Np + ' retenu)', v => M(v.es || 0) + (v.ev ? ' <small>' + Ms(v.ev) + '</small>' : ''));
    }
    h += '<p class="asst-pied">Calculé sur ce poste à partir des chiffres chargés (' + (GEN ? 'données au ' : 'requête au ') + esc(jour(EX.dateArrete)) + ') et de vos saisies.</p>';
    return { faible: r.approche, sujet: r.sujet, html: h, actions: [{ libelle: 'Afficher ces lignes dans le tableau', fn: () => {
      S.com = r.filtre.com; S.sec = r.filtre.sec; S.sens = r.filtre.sens; S.vue = r.filtre.vue; S.q = r.approche ? '' : r.filtre.q;
      if (r.type === 'alertes') S.alertes = true;
      prefs(); rendre(); allerAuxLignes(); } }] };
  }
  /* RG-30 : en-tête replié quand on descend dans la page, déplié quand on revient tout en haut. Seuils écartés
     (déplier seulement près du haut) pour que le changement de hauteur de l'en-tête ne le fasse pas clignoter. */
  (function repliAuto() {
    let attente = false;
    const maj = () => {
      attente = false;
      const y = window.scrollY || document.documentElement.scrollTop || 0, b = document.body;
      if (!b.classList.contains('pret')) return;
      if (b.classList.contains('pem-visite')) { b.classList.remove('replie'); return; }   // visite guidée : tout montrer
      if (!b.classList.contains('replie') && y > 160) b.classList.add('replie');
      else if (b.classList.contains('replie') && y < 8) b.classList.remove('replie');
    };
    window.addEventListener('scroll', () => { if (!attente) { attente = true; requestAnimationFrame(maj); } }, { passive: true });
    try { new MutationObserver(() => { if (document.body.classList.contains('pem-visite') && document.body.classList.contains('replie')) maj(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* navigateur ancien */ }
  })();
  /* aller aux lignes trouvées : en-tête replié, puis bandeau de recherche (ou tableau) juste sous l'en-tête */
  function allerAuxLignes() {
    document.body.classList.add('replie');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const cible = document.querySelector('.rech-res') || document.querySelector('.wrap') || document.querySelector('.titre');
      if (!cible) return;
      // juste sous l'en-tête et le titre figés, mesurés après le repli (les variables CSS ne sont pas encore à jour)
      const h = (document.getElementById('head') || { offsetHeight: 0 }).offsetHeight, t = (document.querySelector('.titre') || { offsetHeight: 0 }).offsetHeight;
      window.scrollTo({ top: Math.max(170, cible.getBoundingClientRect().top + window.scrollY - h - t - 8) });
    }));
  }
  /* recherche dans les tableaux (BP, Suivi, DM) : tous les mots, sans tenir compte des accents ni des majuscules, dans
     l'intitulé de la ligne et de ses sous-lignes, la thématique, l'action, la politique, la direction, le service, les clés
     et le commentaire ; « tourisme » ne garde que les lignes du tourisme */
  const sansAccent = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const motsRecherche = () => sansAccent(S.q).split(/\s+/).filter(Boolean);
  function trouve(l) {
    const mots = motsRecherche(); if (!mots.length) return true;
    const e = entries[l.id] || {};
    const txt = sansAccent([l.nl, l.theme && l.theme.lab, l.acL, l.ac, l.pol, l.polL, l.dir, l.svc, l.cles.join(' '), e.n, e.dmn].concat(l.details.map(d => d.nl)).join(' '));
    return mots.every(m => txt.includes(m));
  }
  const recherche = () => '<label class="rech" data-tuto="recherche" title="Rechercher dans les lignes du tableau (intitulé, thématique, action, clé, direction, commentaire)"><span aria-hidden="true">⌕</span>' +
    '<input type="search" id="q" placeholder="Rechercher une ligne… (ex. ' + (GEN ? 'déchets' : 'tourisme') + ')" aria-label="Rechercher une ligne" value="' + esc(S.q || '') + '" autocomplete="off"></label>';
  const segSec = () => '<span class="tabs" role="group" aria-label="Section">' +
    [['all', 'Total'], ['fonctionnement', 'Fonctionnement'], ['investissement', 'Investissement']].map(([v, t]) => '<button data-sec="' + v + '" aria-selected="' + (S.sec === v) + '">' + t + '</button>').join('') + '</span>';
  const segSens = () => '<span class="tabs" role="group" aria-label="Sens">' +
    [['D', 'Dépenses'], ['R', 'Recettes']].map(([v, t]) => '<button data-sens="' + v + '" aria-selected="' + (S.sens === v) + '">' + t + '</button>').join('') + '</span>';
  const kpi = (l, v, s, col) => '<div class="kpi" style="--k:' + col + '"><div class="l">' + l + '</div><div class="v">' + v + '</div><div class="s">' + s + '</div></div>';

  function parTheme(L) {
    const m = new Map();
    for (const l of L) { const k = l.theme.id; if (!m.has(k)) m.set(k, { t: l.theme, L: [] }); m.get(k).L.push(l); }
    return [...m.values()];
  }
  // une ligne s'affiche si elle porte un montant ; dans les vues de préparation (BP, graphiques, export), un proposé
  // ou un arbitré suffit : les clés nouvelles de N+1 (sans BP N) doivent apparaître
  const actif = (l, sens) => { const m = l.m[sens]; const s = C.saisieLigne(l, entries);
    return m.r1 || m.bp || m.vo || m.re || m.en || ((S.vue === 'bp' || S.vue === 'graph') && (m.pj || m.pr)) || (sens === 'D' ? s.d != null || s.dmd != null : s.r != null || s.dmr != null); };

  /* ---------------- Graphiques (RG-18) ----------------
     Trajectoires réalisé N−1 → BP N → voté N → BP N+1 retenu, total puis fonctionnement et investissement, puis une
     petite courbe par thématique ; l'échelle part du plus bas des quatre points pour que l'évolution se voie, et
     l'évolution chiffrée va du BP N au BP N+1 retenu (RG-07). Un clic sur une thématique ouvre son détail. */
  function courbe(P, o) {
    const W = o.mini ? 300 : 460, H = o.mini ? 120 : 210, g = o.mini ? 26 : 40, d = o.mini ? 14 : 22, hb = o.mini ? 22 : 30;
    const vs = P.filter(p => p.v != null).map(p => p.v);
    if (!vs.length) return '<p class="cell-small">Aucun montant.</p>';
    let lo = Math.min(...vs), hi = Math.max(...vs); const ec = (hi - lo) || Math.abs(hi) || 1;
    lo = Math.max(lo < 0 ? lo - ec * .25 : 0, lo - ec * .6); hi = hi + ec * .25;
    const x = i => g + i * (W - 2 * g) / (P.length - 1), y = v => d + (H - d - hb) * (1 - (v - lo) / (hi - lo));
    const pts = P.map((p, i) => p.v == null ? null : [x(i), y(p.v)]);
    const seg = (a, b, st) => a && b ? '<line x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '" style="stroke:' + st + ';stroke-width:' + (o.mini ? 2.5 : 3.5) + ';stroke-linecap:round"' + (st.includes('turq') ? ' stroke-dasharray="' + (o.mini ? '5 4' : '7 5') + '"' : '') + '/>' : '';
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(P.map(p => p.lab + ' : ' + (p.v == null ? 'sans montant' : M(p.v))).join(' ; ')) + '" style="width:100%;height:auto;display:block">';
    s += '<line x1="' + g + '" x2="' + (W - g) + '" y1="' + (H - hb) + '" y2="' + (H - hb) + '" style="stroke:var(--line-2);stroke-width:1"/>';
    for (let i = 0; i < P.length - 1; i++) s += seg(pts[i], pts[i + 1], i === P.length - 2 ? 'var(--turq)' : 'var(--bleu)');
    P.forEach((p, i) => {
      const f = i === P.length - 1;
      const an = i === 0 ? 'start' : f ? 'end' : 'middle', xl = i === 0 ? x(i) - (o.mini ? 12 : 16) : f ? x(i) + (o.mini ? 12 : 16) : x(i);
      s += '<text x="' + xl.toFixed(1) + '" y="' + (H - hb + (o.mini ? 15 : 20)) + '" text-anchor="' + an + '" style="font-size:' + (o.mini ? 10 : 12) + 'px;fill:var(--muted);font-weight:' + (f ? 700 : 400) + '">' + esc(p.lab) + '</text>';
      if (!pts[i]) return;
      s += '<circle cx="' + pts[i][0].toFixed(1) + '" cy="' + pts[i][1].toFixed(1) + '" r="' + (f ? (o.mini ? 5 : 7) : (o.mini ? 3.5 : 5)) + '" style="fill:' + (f ? 'var(--turq)' : '#fff') + ';stroke:' + (f ? 'var(--turq)' : 'var(--bleu)') + ';stroke-width:2.5"/>';
      s += '<text x="' + pts[i][0].toFixed(1) + '" y="' + (pts[i][1] - (o.mini ? 8 : 12)).toFixed(1) + '" text-anchor="middle" style="font-size:' + (o.mini ? 10.5 : 13) + 'px;font-weight:' + (f ? 700 : 600) + ';fill:' + (f ? 'var(--bleu)' : 'var(--ink-2)') + '">' + M(p.v) + '</text>';
    });
    return s + '</svg>';
  }
  const ANNEE_SUIVIE = () => ANNEE && !PJ();
  // outil de l'année : du réalisé N−1 au voté N, puis au voté après les DM saisies ; évolution du BP N au BP N−1
  const points = a => ANNEE_SUIVIE() ? (EX.ouverture && a.lref
      ? [{ lab: 'BP ' + N1(), v: a.bp1 }, { lab: 'Voté ' + N1(), v: a.vo1 }, { lab: 'BP ' + Nn(), v: a.bp }, { lab: 'Après DM', v: a.dm ? a.vo + a.dm : null }]
      : [{ lab: 'Réalisé ' + N1(), v: a.r1 }, { lab: 'BP ' + Nn(), v: a.bp }, { lab: 'Voté ' + Nn(), v: a.vo }, { lab: 'Après DM', v: a.dm ? a.vo + a.dm : null }])
    : [{ lab: 'Réalisé ' + N1(), v: a.r1 }, { lab: 'BP ' + Nn(), v: a.bp }, { lab: 'Voté ' + Nn(), v: a.vo }, { lab: 'BP ' + Np(), v: a.n ? a.es : null }];
  const evol = (a, sens) => ANNEE_SUIVIE() ? (a.lref && a.bp1 ? '<span class="' + cls(a.bp - a.bp1, sens) + '"><b>' + fleche(a.bp - a.bp1) + ' ' + Ms(a.bp - a.bp1) + '</b> ' + pct(a.bp - a.bp1, a.bp1) + ' <small>/ BP ' + N1() + '</small></span>' : '<span class="flat">BP ' + Nn() + '</span>') : a.ecart == null ? '<span class="flat">BP ' + Np() + ' à renseigner</span>' : '<span class="' + cls(a.ecart, sens) + '"><b>' + fleche(a.ecart) + ' ' + Ms(a.ecart) + '</b> ' + pct(a.ecart, a.base) + '</span>';
  function vueGraph() {
    const L = lignesCom(), sens = S.sens, A = C.agreger(L, entries)[sens];
    const parSec = sec => C.agreger(L.filter(l => l.sec === sec), entries)[sens];
    let h = '<div class="titre"><h2>' + esc(perim(S.com)) + '</h2>' +
      '<span class="s">' + (sens === 'D' ? 'Dépenses' : 'Recettes') + (ANNEE_SUIVIE() ? (EX.ouverture ? ' · du BP et du voté ' + N1() + ' au BP ' + Nn() + ' et aux DM' : ' · du réalisé ' + N1() + ' au voté ' + Nn() + ' et aux DM') + ' · évolutions du BP ' + N1() + ' au BP ' + Nn() : ' · du réalisé ' + N1() + ' au BP ' + Np() + ' · évolutions du BP ' + Nn() + ' au BP ' + Np()) + '</span><span class="sp"></span>' + recherche() + segSens() +
      '<button class="btn" id="b-ecran" aria-pressed="' + document.body.classList.contains('seance') + '" title="Masquer les menus et passer en plein écran, pour projeter (Échap pour revenir)">Plein écran</button></div>';
    const carteT = (t, a, sec) => '<div class="carte gt"' + (sec ? ' data-sec-go="' + sec + '" tabindex="0" role="button" title="Voir le tableau"' : '') + '><div class="gt-h"><h3>' + t + '</h3><span class="gt-e">' + evol(a, sens) + '</span></div>' + courbe(points(a), {}) +
      (ANNEE_SUIVIE() ? '<p class="cell-small">Voté ' + Nn() + ' : <b>' + M(a.vo) + '</b>' + (a.dm ? ' · DM saisies ' + Ms(a.dm) : '') + ' · ' + (EX.ouverture ? 'consommé ' + Nn() + ' : dès la première requête ' + Nn() : 'engagé <b>' + M(a.en) + '</b>' + (a.vo ? ' (' + nf0.format(a.en / a.vo * 100) + ' %)' : '') + ' · consommé au ' + jour(EX.dateArrete) + ' : <b>' + M(a.re) + '</b>' + (a.vo ? ' (' + nf0.format(a.re / a.vo * 100) + ' % du voté)' : '')) + '</p></div>'
        : '<p class="cell-small">' + libBP() + ' : <b>' + (a.n ? M(a.es) : '—') + '</b> · engagé ' + Nn() + ' : ' + M(a.en) + (a.vo ? ' (' + nf0.format(a.en / a.vo * 100) + ' %)' : '') + ' · réalisé au ' + jour(EX.dateArrete) + ' : ' + M(a.re) + (a.vo ? ' (' + nf0.format(a.re / a.vo * 100) + ' % du voté)' : '') + '</p></div>');
    h += '<div class="gtrois" data-tuto="chiffres">' + carteT('Total', A) + carteT('Fonctionnement', parSec('fonctionnement'), 'fonctionnement') + carteT('Investissement', parSec('investissement'), 'investissement') + '</div>';
    const TH = parTheme(L).map(x => ({ x, a: C.agreger(x.L, entries)[sens] })).filter(o => o.a.bp || o.a.r1 || o.a.es || o.a.vo).sort((p, q) => ANNEE_SUIVIE() ? q.a.vo - p.a.vo : (q.a.n ? q.a.es : q.a.bp) - (p.a.n ? p.a.es : p.a.bp));
    h += '<div class="tsec"><h3 style="margin:0">Par thématique</h3><span class="cell-small" style="display:inline">— cliquer pour voir les lignes</span></div><div class="gmini" data-tuto="thematiques">' +
      TH.map(o => '<div class="carte gm" data-goto-bp="' + esc(o.x.t.id) + '" tabindex="0" role="button" title="Voir les lignes de « ' + esc(o.x.t.lab) + ' »"><div class="gt-h"><h3 title="' + esc(o.x.t.lab) + '">' + esc(o.x.t.lab) + '</h3><span class="gt-e">' + evol(o.a, sens) + '</span></div>' + courbe(points(o.a), { mini: true }) + '</div>').join('') + '</div>';
    if (!TH.length) h += '<div class="warnbox">Aucun montant sur ce périmètre.</div>';
    h += '<p class="cell-small" style="margin-top:10px">' + (ANNEE_SUIVIE() ? (EX.ouverture ? 'Trait plein : BP et voté ' + N1() + ', puis BP ' + Nn() + ' des auditions ; le réalisé ' + N1() + ' n\'est pas tracé tant qu\'il n\'est connu qu\'à date (' + jour(EX.ouverture.dateArrete) + ', sans le mois de décembre). ' : 'Trait plein : réalisé ' + N1() + ', BP et voté ' + Nn() + '. ') + 'Pointillé turquoise : vers le voté après les DM saisies dans l\'outil.' : 'Trait plein : réalisé, BP et voté ; pointillé turquoise : vers le ' + libBP() + (PJ() ? ' (corrigé dans l\'outil le cas échéant)' : '') + '.') + ' L\'échelle ne part pas de zéro, pour que l\'évolution se voie.</p>';
    return h;
  }
  function seance(on) {
    document.body.classList.toggle('seance', on);
    try { if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* plein écran refusé : les menus restent masqués */ }
  }

  /* ---------------- BP ----------------
     Lecture d'emblée : le BP N+1 (auditions budgétaires, ou arbitré) face au BP N, puis la répartition fonctionnement /
     investissement et le réalisé de l'année ; « d'où vient l'évolution » par thématique ; le détail ligne par ligne ;
     un clic sur une ligne ouvre sa fiche complète (codes, historique, commission, saisie). */
  const libBP = court => 'BP ' + Np() + (PJ() ? (ARB() ? ' arbitré' : (court ? '' : ' · ' + LIBPJ)) : (court ? '' : ' · à saisir'));
  const chip = (d, base, sens) => d == null ? '<span class="chip flat">à renseigner</span>'
    : '<span class="chip ' + cls(d, sens) + '">' + fleche(d) + ' ' + Ms(d) + (base ? ' <i>' + pct(d, base) + '</i>' : '') + '</span>';
  function blocSection(lab, sec, a, sens) {
    const mx = Math.max(1, a.bp, a.n ? a.es : 0), w = v => Math.max(0, v / mx * 100).toFixed(1) + '%';
    return '<button class="hsec" data-sec="' + sec + '" aria-pressed="' + (S.sec === sec) + '" title="Afficher seulement le ' + lab.toLowerCase() + '">' +
      '<span class="hsec-l">' + lab + '</span><span class="hsec-v">' + (a.n ? M(a.es) : '—') + '</span>' + chip(a.ecart, a.base, sens) +
      '<span class="duo"><i class="d1" style="width:' + w(a.bp) + '"></i><i class="d2" style="width:' + w(a.n ? a.es : 0) + '"></i></span>' +
      '<span class="hsec-s">BP ' + Nn() + ' : ' + M(a.bp) + '</span></button>';
  }
  function vueBP() {
    const L = lignesVue(), sens = S.sens, t = C.agreger(L, entries)[sens];
    const Lc = lignesCom(), sec = s => C.agreger(Lc.filter(l => l.sec === s), entries)[sens];
    const av = AV(), p = t.vo ? t.re / t.vo : 0;
    let h = '<div class="titre"><h2>' + esc(perim(S.com)) + '</h2>' +
      '<span class="s">' + (sens === 'D' ? 'Dépenses' : 'Recettes') + ' · ' + (S.sec === 'all' ? 'fonctionnement et investissement' : S.sec) + ' · préparation du BP ' + Np() + '</span><span class="sp"></span>' + recherche() + segSens() + segSec() + '</div>';
    h += '<section class="hero" data-tuto="chiffres"><div class="hero-main">' +
      '<div class="hero-l"' + (EX.auditions && EX.auditions.applique ? ' title="' + esc('Chiffres des auditions figés dans l\'outil : ' + EX.auditions.source + (VALID() ? ' — ' + VALID().texte : '')) + '"' : '') + '>' + libBP() + '</div>' +
      '<div class="hero-v">' + (t.n ? M(t.es) : '—') + '</div>' + chip(t.ecart, t.base, sens) +
      '<div class="hero-s">contre <b>' + M(t.bp) + '</b> au BP ' + Nn() + ' · voté ' + Nn() + ' <b>' + M(t.vo) + '</b>' + (t.vo !== t.bp ? ' (DM ' + Ms(t.vo - t.bp) + ')' : '') + ' · réalisé ' + N1() + ' <b>' + M(t.r1) + '</b></div>' +
      (t.ns ? '<div class="hero-n">✎ ' + t.ns + ' montant' + (t.ns > 1 ? 's' : '') + ' corrigé' + (t.ns > 1 ? 's' : '') + ' dans l\'outil par rapport ' + (PJ() ? (ARB() ? 'à l\'arbitrage' : 'aux auditions') : 'au BP') + '</div>' : '') +
      (!t.n ? '<div class="hero-n">Aucun montant ' + Np() + ' : saisissez-le dans le tableau ou utilisez « Initialiser ».</div>' : '') +
      '</div><div class="hero-secs">' + blocSection('Fonctionnement', 'fonctionnement', sec('fonctionnement'), sens) + blocSection('Investissement', 'investissement', sec('investissement'), sens) +
      '<div class="hsec hcons"><span class="hsec-l">Réalisé ' + Nn() + ' au ' + jour(EX.dateArrete) + '</span><span class="hsec-v">' + M(t.re) + '</span>' +
      '<span class="cbar" style="position:relative;height:8px;margin:8px 0 4px"><i style="width:' + Math.min(100, p * 100).toFixed(1) + '%"></i>' + (av != null ? '<b class="repere" style="left:' + (av * 100).toFixed(1) + '%" title="part de l\'année écoulée"></b>' : '') + '</span>' +
      '<span class="hsec-s">' + nf0.format(p * 100) + ' % du voté ' + Nn() + (av != null ? ' · ' + nf0.format(av * 100) + ' % de l\'année écoulée' : '') + '</span>' +
      '<span class="hsec-s">engagé <b>' + M(t.en) + '</b>' + (t.vo ? ' (' + nf0.format(t.en / t.vo * 100) + ' % du voté)' : '') + ' · disponible <b>' + M(C.disponible(t)) + '</b></span></div></div></section>';
    // d'où vient l'évolution
    const TH = parTheme(L.filter(l => actif(l, sens))).map(x => ({ x, a: C.agreger(x.L, entries)[sens] })).filter(o => o.a.bp || o.a.es || o.a.r1).sort((p, q) => (q.a.n ? q.a.es : q.a.bp) - (p.a.n ? p.a.es : p.a.bp));
    const mxd = Math.max(1, ...TH.map(o => Math.abs(o.a.ecart || 0)));
    h += '<section class="carte evo" data-tuto="thematiques"><div class="gt-h"><h3>D\'où vient l\'évolution, par thématique</h3><span class="cell-small" style="display:inline">du BP ' + Nn() + ' au ' + libBP(true) + ' · cliquer pour voir les lignes</span></div>' +
      '<div class="evo-t"><span></span><span class="num">BP ' + Nn() + '</span><span class="num">' + libBP(true) + '</span><span class="evo-axe"><em>baisse</em><em>hausse</em></span><span class="num">Évolution</span></div>' +
      TH.map(o => { const d = o.a.ecart || 0, w = (Math.abs(d) / mxd * 50).toFixed(1);
        return '<div class="evo-r" data-goto="' + esc(o.x.t.id) + '" tabindex="0" role="button" title="Voir les lignes de « ' + esc(o.x.t.lab) + ' »"><span class="evo-n">' + esc(o.x.t.lab) + '</span>' +
          '<span class="num evo-a">' + M(o.a.bp) + '</span><span class="num evo-b">' + (o.a.n ? M(o.a.es) : '—') + '</span>' +
          '<span class="evo-bar"><i class="' + cls(d, sens) + '" style="' + (d >= 0 ? 'left:50%' : 'right:50%') + ';width:' + w + '%"></i></span>' +
          '<span class="num">' + chip(o.a.ecart, o.a.base, sens) + '</span></div>'; }).join('') +
      (TH.length ? '' : '<p class="cell-small">Aucune thématique avec un montant.</p>') + '</section>';
    h += '<div class="tsec"><h3 style="margin:0">Détail ligne par ligne</h3><span class="cell-small" style="display:inline">— cliquer sur une ligne pour sa fiche complète</span><span class="sp"></span>' +
      '<button class="btn" id="b-init" data-tuto="initialiser" title="Remplir les cases vides, ou reprendre les auditions partout">Initialiser ' + Np() + '</button>' +
      '<button class="btn" id="b-plier">Tout replier / déplier</button></div>';
    h += tableau(L, sens, 'bp');
    return h;
  }

  /* ---------------- fiche d'une ligne : les précisions derrière (RG-20) ---------------- */
  function ficheLigne(id) {
    const l = LIG.find(x => x.id === id); if (!l) return;
    const src = EX.lignes.filter(x => l.cles.includes(x.cle)), sensUtiles = ['D', 'R'].filter(s => actif(l, s) || l.m[s].pj || l.m[s].pr);
    const s = C.saisieLigne(l, entries), en = entries[l.id] || {};
    const ans = (EX.annees || []).slice(-5);
    let h = '<div class="fiche-chips"><span class="bdg sc">' + esc(l.com ? 'Commission ' + l.com : 'Sans commission') + '</span><span class="bdg det">' + esc(l.theme.lab) + '</span><span class="bdg sc">' + esc(l.sec) + '</span>' + (l.dir ? '<span class="bdg sc">' + esc(l.dir) + '</span>' : '') + '</div>';
    for (const sn of sensUtiles) {
      const m = l.m[sn], e = sn === 'D' ? s.ed : s.er, saisi = sn === 'D' ? s.d : s.r;
      const hist = ans.map(a => ({ lab: 'CA ' + String(a).slice(2), v: src.filter(x => x.sens === sn).reduce((t, x) => t + C.cts(x.rea[a]), 0) }));
      if (ANNEE_SUIVIE()) {                                                   // outil de l'année : voté, consommé, DM
        const dm = sn === 'D' ? s.dmd : s.dmr, p = m.vo ? m.re / m.vo : null;
        h += '<h3>' + (sn === 'D' ? 'Dépenses' : 'Recettes') + '</h3><div class="fiche-top"><div><span class="hsec-l">Voté ' + Nn() + '</span><span class="hero-v" style="font-size:30px">' + E(m.vo) + '</span>' +
          (m.vo !== m.bp ? '<div class="hero-n">BP ' + E(m.bp) + ' · DM votées ' + Ms(m.vo - m.bp) + '</div>' : '<div class="hero-n">égal au BP ' + Nn() + '</div>') +
          (EX.ouverture ? '' : '<div class="hero-n">consommé au ' + jour(EX.dateArrete) + ' : <b>' + E(m.re) + '</b>' + (p != null ? ' (' + nf0.format(p * 100) + ' %)' : '') + ' · engagé ' + E(m.en) + '</div>') +
          (dm ? '<div class="hero-n">DM saisie : <b>' + Ms(dm) + '</b> → voté après DM ' + E(m.vo + dm) + '</div>' : '') + '</div>' +
          '<div class="fiche-g">' + courbe((EX.ouverture ? hist.slice(0, -1) : hist).concat([{ lab: 'BP ' + String(Nn()).slice(2), v: m.bp }, { lab: 'Voté ' + String(Nn()).slice(2), v: m.vo }, { lab: 'Ap. DM', v: dm ? m.vo + dm : null }]), {}) + '</div></div>' +
          '<table class="fiche-t"><tr>' + ans.map(a => '<th>CA ' + a + (EX.ouverture && a === N1() ? ' à date' : '') + '</th>').join('') + '<th>BP ' + Nn() + '</th><th>Voté ' + Nn() + '</th><th>Engagé</th><th>Consommé</th><th>Disponible</th><th>DM saisie</th></tr><tr>' +
          hist.map(x => '<td class="num">' + E(x.v) + '</td>').join('') + '<td class="num">' + E(m.bp) + '</td><td class="num"><b>' + E(m.vo) + '</b></td><td class="num">' + engC(m) + '</td><td class="num">' + E(m.re) + '</td><td class="num">' + dispo(m) + '</td><td class="num">' + (dm ? Ms(dm) : '—') + '</td></tr></table>';
        continue;
      }
      h += '<h3>' + (sn === 'D' ? 'Dépenses' : 'Recettes') + '</h3><div class="fiche-top"><div><span class="hsec-l">' + libBP() + '</span><span class="hero-v" style="font-size:30px">' + (e == null ? '—' : E(e)) + '</span>' + chip(e == null ? null : e - m.bp, m.bp, sn) +
        (saisi != null && m.npj ? '<div class="hero-n">✎ corrigé dans l\'outil : ' + (m.nar ? 'arbitré' : 'auditions') + ' ' + E(m.pj) + '</div>' : '') + '</div>' +
        '<div class="fiche-g">' + courbe(hist.concat([{ lab: 'BP ' + String(Nn()).slice(2), v: m.bp }, { lab: 'Voté ' + String(Nn()).slice(2), v: m.vo }, { lab: 'BP ' + String(Np()).slice(2), v: e }]), {}) + '</div></div>' +
        '<table class="fiche-t"><tr>' + ans.map(a => '<th>CA ' + a + '</th>').join('') + '<th>BP ' + Nn() + '</th><th>Voté ' + Nn() + '</th><th>Engagé</th><th>Réalisé à date</th><th>Disponible</th>' + (PJ() ? '<th>Auditions ' + Np() + '</th>' : '') + (ARB() ? '<th>Arbitré</th>' : '') + '</tr><tr>' +
        hist.map(x => '<td class="num">' + E(x.v) + '</td>').join('') + '<td class="num">' + E(m.bp) + '</td><td class="num">' + E(m.vo) + '</td><td class="num">' + E(m.en) + '</td><td class="num">' + E(m.re) + '</td><td class="num">' + dispo(m) + '</td>' + (PJ() ? '<td class="num"><b>' + (m.npr ? E(m.pr) : '—') + '</b></td>' : '') + (ARB() ? '<td class="num">' + (m.nar ? E(m.ar) : '—') + '</td>' : '') + '</tr></table>';
    }
    // clés d'imputation : toutes, avec leurs montants, pour les gestionnaires (recherche dans le logiciel financier)
    const parNat = new Map(); for (const x of src) { const k = (x.natL || x.nat) + '|' + x.sens; const v = parNat.get(k) || { nat: x.natL || x.nat, sens: x.sens, n: 0, vo: 0, en: 0, re: 0, pr: 0, npr: 0 }; v.n++; v.vo += C.cts(x.vo); v.en += C.cts(x.en); v.re += C.cts(x.re); if (x.pr != null) { v.pr += C.cts(x.pr); v.npr++; } parNat.set(k, v); }
    if (src.length > 12) h += '<h3>Par nature (' + src.length + ' clés d\'imputation)</h3><table class="fiche-t"><tr><th class="l">Nature</th><th class="l">Sens</th><th>Clés</th><th>Voté ' + Nn() + '</th><th>Engagé</th><th>' + (ANNEE_SUIVIE() ? 'Consommé' : 'Réalisé à date') + '</th>' + (PJ() ? '<th>Auditions ' + Np() + '</th>' : '') + '</tr>' +
      [...parNat.values()].sort((a, b) => b.vo - a.vo).map(v => '<tr><td class="l">' + esc(v.nat) + '</td><td class="l">' + (v.sens === 'D' ? 'dépense' : 'recette') + '</td><td class="num">' + v.n + '</td><td class="num">' + E(v.vo) + '</td><td class="num">' + engC(v) + '</td><td class="num">' + E(v.re) + '</td>' + (PJ() ? '<td class="num">' + (v.npr ? E(v.pr) : '—') + '</td>' : '') + '</tr>').join('') + '</table>';
    const tri = src.slice().sort((a, b) => (a.sens + a.nat + a.cle).localeCompare(b.sens + b.nat + b.cle, 'fr'));
    const tot = f => tri.reduce((t, x) => t + (x.sens === 'D' ? 1 : -1) * C.cts(f(x)), 0);
    const r1 = x => x.rea ? x.rea[N1()] : null;
    h += '<details class="cles"' + (src.length <= 40 ? ' open' : '') + '><summary><b>Les ' + src.length + ' clé' + (src.length > 1 ? 's' : '') + ' d\'imputation, une par une</b></summary>' +
      '<p class="cles-a"><button class="btn" id="b-copier-cles" type="button">Copier les clés</button><span class="cell-small" style="display:inline">pour les retrouver dans le logiciel financier, ou les coller dans un tableur</span></p>' +
      '<div class="wrap-cles"><table class="fiche-t"><tr><th class="l">Clé</th><th class="l">Nature</th><th class="l">Sens</th><th class="l">Service</th><th class="l">Cat.</th><th>' + libR1() + '</th><th>BP ' + Nn() + '</th><th>Voté ' + Nn() + '</th><th>Engagé</th><th>' + (ANNEE_SUIVIE() ? 'Consommé' : 'Réalisé ' + Nn()) + '</th>' + (PJ() ? '<th>Auditions ' + Np() + '</th>' : '') + '</tr>' +
      tri.map(x => '<tr><td class="l"><code>' + esc(x.cle) + '</code></td><td class="l">' + esc(x.natL || x.nat) + '</td><td class="l">' + (x.sens === 'D' ? 'dépense' : 'recette') + '</td><td class="l">' + esc(x.svc || '') + '</td><td class="l">' + esc(x.div || '') + '</td>' +
        '<td class="num">' + E(C.cts(r1(x))) + '</td><td class="num">' + E(C.cts(x.bp)) + '</td><td class="num">' + E(C.cts(x.vo)) + '</td><td class="num">' + E(C.cts(x.en)) + '</td><td class="num">' + E(C.cts(x.re)) + '</td>' + (PJ() ? '<td class="num">' + (x.pr == null ? '—' : E(C.cts(x.pr))) + '</td>' : '') + '</tr>').join('') +
      (tri.length > 1 && tri.every(x => x.sens === tri[0].sens) ? '<tr class="tot"><td class="l" colspan="5"><b>Total</b></td><td class="num">' + E(Math.abs(tot(r1))) + '</td><td class="num">' + E(Math.abs(tot(x => x.bp))) + '</td><td class="num">' + E(Math.abs(tot(x => x.vo))) + '</td><td class="num">' + E(Math.abs(tot(x => x.en))) + '</td><td class="num">' + E(Math.abs(tot(x => x.re))) + '</td>' + (PJ() ? '<td class="num">' + E(Math.abs(tot(x => x.pr))) + '</td>' : '') + '</tr>' : '') +
      '</table></div></details>' +
      '<h3>Codes et rattachement</h3><dl class="fiche-dl"><dt>Politique</dt><dd>' + esc(l.pol + ' — ' + lisib(l.polL)) + '</dd><dt>Action</dt><dd>' + esc(l.ac + ' — ' + lisib(l.acL)) + '</dd>' +
      '<dt>Service gestionnaire</dt><dd>' + esc(l.svc) + '</dd>' + (l.dir ? '<dt>Direction</dt><dd>' + esc(l.dir) + '</dd>' : '') +
      '<dt>Commission</dt><dd>' + esc(l.com || '—') + (l.regle ? ' <span class="cell-small" style="display:inline">(' + esc(l.regle.source || 'règle') + ')</span>' : '') + (l.comF && l.comF !== l.com ? ' · <b>Finances : ' + esc(l.comF) + '</b>' : '') + '</dd></dl>' +
      ((en.n || en.dmn) ? '<h3>Notes</h3>' + (en.n ? '<p><b>Commentaire :</b> ' + esc(en.n) + '</p>' : '') + (en.dmn ? '<p><b>Justification DM :</b> ' + esc(en.dmn) + '</p>' : '') : '');
    tiroir(l.nl, h);
    const bc = $('#b-copier-cles');
    if (bc) bc.addEventListener('click', () => {
      const txt = tri.map(x => [x.cle, x.natL || x.nat, x.sens === 'D' ? 'dépense' : 'recette', x.svc || ''].join('\t')).join('\n');
      const ok = () => toast(tri.length + ' clé(s) copiée(s) : à coller dans un tableur ou une recherche.');
      try { navigator.clipboard.writeText(txt).then(ok, () => secours()); } catch (e) { secours(); }
      function secours() { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (e2) { toast('Copie impossible : sélectionnez le tableau à la main.'); } t.remove(); }
    });
  }

  /* ---------------- Suivi ---------------- */
  function vueSuivi() {
    const L = lignesVue(), sens = S.sens, t = C.agreger(L, entries)[sens];
    const av = AV();
    const al = L.filter(l => actif(l, sens) && C.alerteSuivi(l.m[sens], av, S.seuil));
    let h = '<div class="titre"><h2>' + (GEN ? 'Exécution ' : 'Suivi ') + Nn() + ' — ' + esc(perim(S.com, true)) + '</h2><span class="s">' + (EX.ouverture ? 'en attendant la première requête ' + Nn() : 'au ' + jour(EX.dateArrete) + (av != null ? ' · ' + nf0.format(av * 100) + ' % de l\'année écoulée' : '')) + '</span><span class="sp"></span>' + recherche() + segSens() + segSec() + '</div>';
    const aRef = REF && REF.N === Nn() - 1;
    h += bandeauOuverture('Le consommé ' + Nn() + ' démarrera avec elle.');
    if (!aRef && GEN) { if (!LIG.some(l => l.m.D.r1 || l.m.R.r1)) h += '<div class="note-ref" role="note"><b>Pour comparer avec ' + N1() + '</b>, ajoutez le réalisé ' + N1() + ' : déposez la balance comptable DGFiP de ' + N1() + ' (bouton « Importer un fichier »).</div>'; }
    else if (!aRef) h += '<div class="note-ref" role="note"><b>BP et voté ' + N1() + ' absents.</b> Déposez aussi l\'extraction ' + N1() + ' (bouton « Nouvelle extraction ») : elle sera gardée comme référence, sans remplacer celle de ' + Nn() + '. Le réalisé ' + N1() + ' est déjà là.</div>';
    h += '<div class="kpis" data-tuto="chiffres">' +
      kpi(libR1(), M(t.r1) + (EX.ouverture && aRef && t.vo1 ? '<small style="font-size:14px;color:var(--muted)"> · ' + nf0.format(t.r1 / t.vo1 * 100) + ' % du voté</small>' : ''), aRef ? 'BP ' + M(t.bp1) + ' · voté ' + M(t.vo1) : 'BP et voté ' + N1() + ' : extraction à déposer', '#c9cfdc') +
      kpi('Voté ' + Nn(), M(t.vo), 'BP ' + M(t.bp) + ' + DM ' + Ms(t.vo - t.bp), 'var(--bleu)') +
      kpiEng(t) +
      kpiConso(t) +
      kpi('Reste à réaliser', M(t.vo - t.re), 'voté moins consommé', '#c9cfdc') +
      kpi('Lignes à surveiller', String(al.length), 'dépassement ou retard de plus de ' + S.seuil + ' points', 'var(--saumon)') + '</div>';
    const TH = parTheme(L).map(x => ({ x, a: C.agreger(x.L, entries)[sens] })).filter(o => o.a.vo || o.a.re).sort((p, q) => q.a.vo - p.a.vo);
    h += '<div class="carte" data-tuto="thematiques"><h3>Consommation par thématique (100 % = crédits inscrits au voté ' + Nn() + ')' + (av != null ? ' — repère : ' + nf0.format(av * 100) + ' % de l\'année' : '') + '</h3>' +
      (ENG() ? '<p class="leg-eng" aria-hidden="true"><span><i class="lr"></i>réalisé</span><span><i class="le"></i>engagé</span></p>' : '') + '<div class="tb">' +
      TH.slice(0, 16).map(o => { const p = o.a.vo ? o.a.re / o.a.vo : 0, pe = o.a.vo ? o.a.en / o.a.vo : 0;
        return '<span class="n" data-goto="' + esc(o.x.t.id) + '" tabindex="0" role="button">' + esc(o.x.t.lab) + '</span>' +
          '<span class="cbar dbl' + (p > 1.001 ? ' hi' : '') + '" style="position:relative" title="' + esc('réalisé ' + M(o.a.re) + (ENG() ? ', engagé ' + M(o.a.en) : '') + ' sur ' + M(o.a.vo) + ' votés') + '">' +
          (ENG() ? '<i class="eg" style="width:' + Math.min(100, pe * 100).toFixed(1) + '%"></i>' : '') + '<i style="width:' + Math.min(100, p * 100).toFixed(1) + '%"></i>' +
          (av != null ? '<b style="position:absolute;top:-3px;bottom:-3px;left:' + (av * 100).toFixed(1) + '%;width:2px;background:var(--saumon)" aria-hidden="true"></b>' : '') + '</span>' +
          '<span class="v"><b>' + nf0.format(p * 100) + ' %</b><small>' + M(o.a.re) + ' / ' + M(o.a.vo) + '</small>' + (ENG() ? '<small>engagé ' + nf0.format(pe * 100) + ' %</small>' : '') + '</span>'; }).join('') + '</div></div>';
    h += '<div class="tsec"><h3 style="margin:0">Détail ligne par ligne</h3><span class="sp"></span>' +
      '<label class="sel">Écart toléré sur le rythme de l\'année <input id="i-seuil" type="number" min="5" max="90" step="5" value="' + S.seuil + '" style="width:64px"> points</label>' +
      '<button class="btn" id="b-alertes" aria-pressed="' + S.alertes + '" data-tuto="alertes">Seulement les lignes à surveiller</button><button class="btn" id="b-plier">Tout replier / déplier</button></div>';
    h += tableau(S.alertes ? al : L, sens, 'suivi', av);
    return h;
  }

  /* ---------------- DM ---------------- */
  function vueDM() {
    const L = lignesVue(), A = C.agreger(lignesCom(), entries), sens = S.sens, t = C.agreger(L, entries)[sens];
    const parSec = sec => C.agreger(lignesCom().filter(l => l.sec === sec), entries);
    const sf = parSec('fonctionnement'), si = parSec('investissement');
    let h = '<div class="titre"><h2>' + (GEN ? 'Ajustements ' : 'Décision modificative ') + Nn() + ' — ' + esc(perim(S.com, true)) + '</h2><span class="s">' + (GEN ? 'décision modificative ou budget supplémentaire : ' : '') + 'besoins en plus ou en moins par rapport au voté, justifiés</span><span class="sp"></span>' + recherche() + segSens() + segSec() + '</div>';
    const solde = A.soldeDM;
    h += '<div class="kpis" data-tuto="chiffres">' +
      kpi('DM en dépenses', '<span class="' + cls(A.D.dm, 'D') + '">' + Ms(A.D.dm) + '</span>', 'voté après DM : ' + M(A.D.apresDM), 'var(--saumon)') +
      kpi('DM en recettes', '<span class="' + cls(A.R.dm, 'R') + '">' + Ms(A.R.dm) + '</span>', 'voté après DM : ' + M(A.R.apresDM), 'var(--turq)') +
      kpi('Solde de la DM', Ms(solde), solde ? (solde > 0 ? 'dépenses nouvelles à financer' : 'économies nettes') : 'DM équilibrée', solde ? 'var(--jaune)' : '#1b7a43') +
      kpi('Fonctionnement', Ms(sf.soldeDM), 'dépenses ' + Ms(sf.D.dm) + ' · recettes ' + Ms(sf.R.dm), '#8a94ad') +
      kpi('Investissement', Ms(si.soldeDM), 'dépenses ' + Ms(si.D.dm) + ' · recettes ' + Ms(si.R.dm), '#8a94ad') + '</div>';
    h += bandeauOuverture('Les DM se préparent dès maintenant sur le voté ' + Nn() + ', égal au BP ' + Nn() + ' en attendant.');
    h += '<p class="phrase"><b>Lecture.</b> Saisissez dans la case jaune le besoin à ajouter (montant positif) ou à retirer (montant négatif) du voté ' + Nn() + ', avec sa justification. Le solde compare les dépenses ajoutées aux recettes ajoutées : une DM s\'équilibre au niveau du budget, la direction des finances arbitre.</p>';
    h += '<div class="tsec"><h3 style="margin:0">Détail ligne par ligne</h3><span class="sp"></span><button class="btn" id="b-alertes" aria-pressed="' + S.alertes + '" title="Lignes en dépassement ou très en retard : candidates à une DM">Seulement les lignes à surveiller</button><button class="btn" id="b-plier">Tout replier / déplier</button></div>';
    const av = AV();
    h += tableau(S.alertes ? L.filter(l => C.alerteSuivi(l.m[sens], av, S.seuil)) : L, sens, 'dm', av);
    return h;
  }

  /* ---------------- tableau commun ---------------- */
  function tableau(L, sens, mode, av) {
    const Lq = L.filter(l => actif(l, sens) && trouve(l));
    const TH = parTheme(Lq);
    TH.sort((p, q) => C.agreger(q.L, entries)[sens].bp - C.agreger(p.L, entries)[sens].bp);
    const col = mode === 'bp' ? ['Réalisé ' + N1(), 'BP ' + Nn(), 'Voté ' + Nn(), 'Engagé ' + Nn(), 'Réalisé ' + Nn() + ' à date', 'BP ' + Np() + (PJ() ? ' <small>' + (ARB() ? 'arbitré' : LIBPJ) + '</small>' : ' <small>à saisir</small>'), 'Écart', 'Commentaire']
      : mode === 'suivi' ? ['BP ' + N1(), 'Voté ' + N1(), libR1(), 'BP ' + Nn(), 'Voté ' + Nn(), 'Engagé ' + Nn(), 'Réalisé ' + Nn() + ' à date', 'Disponible <small>voté − engagé</small>', 'Reste à réaliser', 'Alerte']
        : ['Voté ' + Nn(), 'Engagé', 'Consommé', 'Disponible <small>voté − engagé</small>', 'Reste', 'Besoin DM', 'Voté après DM', 'Justification'];
    const grp = mode === 'suivi' ? '<tr><th class="l"></th><th colspan="3" style="text-align:center;border-right:2px solid var(--line-2)">' + N1() + '</th><th colspan="7" style="text-align:center">' + Nn() + '</th></tr>' : '';
    const aENG = 'Engagements pris sur l\'année ' + Nn() + ' (bons de commande, marchés, arrêtés…), réalisé compris ; la barre compare au voté', aDISPO = 'Voté moins engagé : les crédits encore libres, comme la colonne « Disponible » de la requête ; en rouge si l\'engagé dépasse le voté';
    const aide = mode === 'bp' ? ['Compte administratif ' + N1() + ' : ce qui a été réellement dépensé ou encaissé', 'Budget primitif ' + Nn() + ', voté en début d\'année', 'BP ' + Nn() + ' + décisions modificatives : les crédits ouverts aujourd\'hui', aENG, 'Mandats ou titres émis depuis le 1er janvier ; la barre compare au voté', PJ() ? 'Montant ' + (ARB() ? 'arbitré' : 'proposé à l\'issue des auditions budgétaires') + ', repris de l\'extraction ; tapez un montant pour le corriger' : 'Montant à saisir', 'Du BP ' + Nn() + ' au BP ' + Np(), 'Arbitrage demandé, remarque, point de vigilance']
      : mode === 'suivi' ? ['', '', '', '', '', aENG, 'Mandats ou titres émis ; la barre compare au voté', aDISPO, 'Voté moins réalisé', 'Dépassement du voté, ou retard sur le rythme de l\'année']
        : ['', aENG, '', aDISPO + ' : ce qui peut être rendu sans revenir sur un engagement', 'Voté moins consommé', 'En plus ou en moins par rapport au voté', '', ''];
    let bandeauQ = '';
    if (motsRecherche().length) {
      const aq = C.agreger(Lq, entries)[sens];
      bandeauQ = '<div class="rech-res" role="status"><b>' + Lq.length + ' ligne' + (Lq.length > 1 ? 's' : '') + '</b> pour « ' + esc(S.q.trim()) + ' »' +
        (Lq.length ? ' · voté ' + Nn() + ' <b>' + M(aq.vo) + '</b>' + (mode === 'bp' ? ' · BP ' + Np() + ' <b>' + (aq.n ? M(aq.es) : '—') + '</b>' : ' · réalisé à date <b>' + M(aq.re) + '</b>') : ' — essayez un autre mot (sans accent ni majuscule, peu importe)') +
        ' <button class="btn" type="button" id="q-eff">Effacer la recherche</button></div>';
    }
    let h = bandeauQ + '<div class="wrap" data-tuto="tableau"><table class="t"><thead>' + grp + '<tr><th class="l">Ligne</th>' + col.map((c, i) => '<th' + (i === col.length - 1 && mode !== 'suivi' ? ' class="l"' : '') + (aide[i] ? ' title="' + esc(aide[i]) + '"' : '') + (mode === 'suivi' && i === 2 ? ' style="border-right:2px solid var(--line-2)"' : '') + '>' + c + '</th>').join('') + '</tr></thead><tbody>';
    const f = sens === 'D' ? 'd' : 'r', fdm = sens === 'D' ? 'dmd' : 'dmr';
    for (const x of TH) {
      const a = C.agreger(x.L, entries)[sens];
      const plie = S.plies.includes(x.t.id) && !motsRecherche().length;    // pendant une recherche, tout est déplié
      h += '<tr class="th" id="th-' + esc(x.t.id) + '"><td class="l"><button class="tw" data-plier="' + esc(x.t.id) + '" aria-expanded="' + !plie + '" aria-label="Plier ou déplier ' + esc(x.t.lab) + '">' + (plie ? '▸' : '▾') + '</button>' + esc(x.t.lab) + ' <span class="cell-small" style="display:inline">· ' + x.L.length + ' ligne(s)</span></td>' + cellsAgg(a, mode, sens, av) + '</tr>';
      if (plie) continue;
      for (const l of x.L) {
        const m = l.m[sens], s = C.saisieLigne(l, entries), en = entries[l.id] || {};
        const det = l.details.length > 0;
        const lib = '<td class="l"><button class="lb" data-fiche="' + esc(l.id) + '" title="Fiche complète de la ligne">' + esc(l.nl) + '</button>' + (det ? (l.autres ? '<button class="bdg det ouv" data-ouv="' + esc(l.id) + '" aria-expanded="' + S.ouv.includes(l.id) + '">' + (S.ouv.includes(l.id) ? '▾ ' : '▸ ') + l.details.length + ' actions</button>' : '<span class="bdg det">' + l.details.length + ' sous-lignes</span>') : '') +
          '<span class="ls">' + (l.autres ? 'crédits hors lignes de l\'esquisse · ' + l.cles.length + ' clés' : esc(l.ac) + ' · ' + (l.cles.length === 1 ? '<code>' + esc(l.cles[0]) + '</code>' + (l.defaut && !l.groupe ? ' · ' + esc(l.nat || '') : '') : l.cles.length + ' clés, détail dans la fiche')) + '</span></td>';
        if (mode === 'bp') {
          const e = sens === 'D' ? s.ed : s.er, src = sens === 'D' ? s.sd : s.sr, saisi = sens === 'D' ? s.d : s.r;
          const ec = e == null ? null : e - m.bp;
          h += '<tr>' + lib + '<td class="num">' + E(m.r1) + '</td><td class="num">' + E(m.bp) + '</td><td class="num">' + E(m.vo) + (m.vo !== m.bp ? '<span class="cell-small">DM ' + Ms(m.vo - m.bp) + '</span>' : '') + '</td>' +
            '<td class="num">' + engage(m) + '</td><td class="num">' + conso(m) + '</td>' +
            '<td class="num">' + (det ? '<b>' + (e == null ? '—' : E(e)) + '</b><span class="cell-small">somme des sous-lignes</span>' : champ(l.id, f, saisi, 'BP ' + Np() + ' — ' + l.nl, m.npj ? m.pj : null) + (m.npj && saisi != null && saisi !== m.pj ? '<span class="cell-small modif" title="Montant corrigé dans l\'outil">✎ ' + (m.nar ? 'arbitré' : 'auditions') + ' ' + E(m.pj) + '</span>' : '')) + '</td>' +
            '<td class="num ' + cls(ec, sens) + '">' + (ec == null ? '—' : Ms(ec) + '<span class="cell-small">' + pct(ec, m.bp) + '</span>') + '</td>' +
            '<td class="l"><input class="c" data-k="' + esc(l.id) + '" data-f="n" value="' + esc(en.n || '') + '" aria-label="Commentaire — ' + esc(l.nl) + '" placeholder="arbitrage, remarque…"></td></tr>';
          if (det && (!l.autres || S.ouv.includes(l.id))) for (const d of l.details) {
            const ed = (entries[d.id] || {})[f];
            h += '<tr class="det"><td class="l">↳ ' + esc(d.nl) + '</td><td></td><td class="num cell-small">' + (sens === 'D' ? (d.bpD ? 'part BP ' + E(d.bpD) : '') : (d.bpR ? 'part BP ' + E(d.bpR) : '')) + '</td><td></td><td></td><td></td><td class="num">' + champ(d.id, f, ed == null ? null : C.cts(ed), 'BP ' + Np() + ' — ' + d.nl, f === 'd' ? d.pjD : d.pjR) + '</td><td></td>' +
              '<td class="l"><input class="c" data-k="' + esc(d.id) + '" data-f="n" value="' + esc((entries[d.id] || {}).n || '') + '" aria-label="Commentaire — ' + esc(d.nl) + '"></td></tr>';
          }
        } else if (mode === 'suivi') {
          const p = m.vo ? m.re / m.vo : 0, alr = C.alerteSuivi(m, av, S.seuil);
          h += '<tr>' + lib + '<td class="num">' + (l.ref ? E(m.bp1) : '—') + '</td><td class="num">' + (l.ref ? E(m.vo1) : '—') + '</td><td class="num" style="border-right:2px solid var(--line-2)">' + E(m.r1) + '</td>' +
            '<td class="num">' + E(m.bp) + '</td><td class="num">' + E(m.vo) + '</td>' +
            '<td class="num" style="min-width:120px">' + engage(m) + '</td>' +
            '<td class="num" style="min-width:120px">' + conso(m) + '</td>' +
            '<td class="num">' + dispo(m) + '</td><td class="num">' + E(m.vo - m.re) + '</td><td class="num">' + (alr ? '<span class="bdg ' + (alr === 'dépassement' ? 'dep' : alr === 'en retard' ? 'ret' : 'sc') + '">' + alr + '</span>' : '') + '</td></tr>';
        } else {
          const dm = sens === 'D' ? s.dmd : s.dmr, alr = C.alerteSuivi(m, av, S.seuil);
          h += '<tr>' + lib + '<td class="num">' + E(m.vo) + '</td><td class="num">' + engC(m) + '</td><td class="num">' + E(m.re) + (alr ? '<span class="bdg ' + (alr === 'dépassement' ? 'dep' : 'ret') + '">' + alr + '</span>' : '') + '</td><td class="num">' + dispo(m) + '</td><td class="num">' + E(m.vo - m.re) + '</td>' +
            '<td class="num">' + (det ? '<b>' + (dm == null ? '—' : Ms(dm)) + '</b>' : champ(l.id, fdm, dm, 'Besoin DM — ' + l.nl)) + badgeDispo(m, dm) + '</td><td class="num"><b>' + E(m.vo + (dm || 0)) + '</b></td>' +
            '<td class="l"><input class="c" data-k="' + esc(l.id) + '" data-f="dmn" value="' + esc(en.dmn || '') + '" aria-label="Justification de la DM — ' + esc(l.nl) + '" placeholder="justification…"></td></tr>';
          if (det && (!l.autres || S.ouv.includes(l.id))) for (const d of l.details) {
            const ed = (entries[d.id] || {})[fdm];
            h += '<tr class="det"><td class="l">↳ ' + esc(d.nl) + '</td><td></td><td></td><td></td><td></td><td></td><td class="num">' + champ(d.id, fdm, ed == null ? null : C.cts(ed), 'Besoin DM — ' + d.nl) + '</td><td></td><td class="l"><input class="c" data-k="' + esc(d.id) + '" data-f="dmn" value="' + esc((entries[d.id] || {}).dmn || '') + '" aria-label="Justification — ' + esc(d.nl) + '"></td></tr>';
          }
        }
      }
    }
    const a = C.agreger(L.filter(l => actif(l, sens)), entries)[sens];
    h += '<tr class="tot"><td class="l">Total ' + (sens === 'D' ? 'dépenses' : 'recettes') + '</td>' + cellsAgg(a, mode, sens, av) + '</tr></tbody></table></div>';
    if (!TH.length) h = '<div class="warnbox">Aucune ligne avec un montant en ' + (sens === 'D' ? 'dépenses' : 'recettes') + ' sur ce périmètre.</div>';
    return h;
  }
  function champ(id, f, c, label, projet) {
    const ph = projet != null ? nf2.format(projet / 100) : '—';
    return '<input class="e' + (c != null ? ' f' : (projet != null ? ' pj' : '')) + '" data-k="' + esc(id) + '" data-f="' + f + '" inputmode="decimal" value="' + (c == null ? '' : nf2.format(c / 100)) + '" placeholder="' + ph + '" aria-label="' + esc(label + (projet != null && c == null ? ' (projet de l\'extraction : ' + ph + ' €, tapez un montant pour le remplacer)' : '')) + '">';
  }
  /* RG-02bis : projet du BP N+1 lu dans l'extraction (auditions budgétaires) : proposé, et arbitré dès que l'arbitrage a commencé */
  const PJ = () => !!(EX && C.projetActif(EX, REG));                     // RG-02ter : projet affiché pendant la préparation seulement
  const ARB = () => PJ() && C.arbitrageCommence(EX);
  /* RG-08 : réalisé à date et son curseur (100 % = voté N) ; RG-17 : affiché dans BP et Suivi, à côté de N−1 */
  function conso(m) {
    const p = m.vo ? m.re / m.vo : null;
    return E(m.re) + (p != null ? '<span class="cbar' + (p > 1.001 ? ' hi' : '') + '" title="' + esc(M(m.re) + ' réalisés sur ' + M(m.vo) + ' votés') + '"><i style="width:' + Math.min(100, p * 100).toFixed(1) + '%"></i></span><span class="cell-small">' + nf0.format(p * 100) + ' % du voté</span>' : '');
  }
  /* RG-24 : crédits engagés (colonne « Engagé N » de la requête) et disponible = voté − engagé ; sans objet tant que
     l'année N n'a pas sa propre requête (RG-23 : engagé N à zéro) */
  const ENG = () => !EX.ouverture;
  function engage(m) {
    if (!ENG()) return '—';
    const p = m.vo ? m.en / m.vo : null;
    return E(m.en) + (p != null ? '<span class="cbar eng' + (p > 1.001 ? ' hi' : '') + '" title="' + esc(M(m.en) + ' engagés sur ' + M(m.vo) + ' votés') + '"><i style="width:' + Math.min(100, p * 100).toFixed(1) + '%"></i></span><span class="cell-small">' + nf0.format(p * 100) + ' % du voté</span>' : '');
  }
  const engC = m => ENG() ? E(m.en) : '—';
  function dispo(m) {
    if (!ENG()) return '—';
    const d = C.disponible(m);
    return d < -50 ? '<span class="neg" title="Engagé supérieur au voté">' + E(d) + '</span>' : E(d);
  }
  function kpiEng(t) {
    const p = t.vo ? t.en / t.vo : 0;
    return '<div class="kpi" style="--k:#8a94ad"><div class="l">Engagé ' + Nn() + '</div><div class="v">' + (ENG() ? M(t.en) : '—') + '</div>' +
      (ENG() ? '<span class="cbar eng' + (p > 1.001 ? ' hi' : '') + '" style="margin:4px 0"><i style="width:' + Math.min(100, p * 100).toFixed(1) + '%"></i></span>' +
        '<div class="s">' + nf0.format(p * 100) + ' % du voté · disponible <b>' + M(C.disponible(t)) + '</b></div>' : '<div class="s">dès la première requête ' + Nn() + '</div>') + '</div>';
  }
  const badgeDispo = (m, dm) => C.dmAuDelaDuDisponible(m, dm) ? '<span class="bdg dep" title="Les crédits rendus dépassent le disponible (voté moins engagé) : ils reviennent sur des crédits déjà engagés">au-delà du disponible</span>' : '';
  function kpiConso(t) {
    const p = t.vo ? t.re / t.vo : 0, av = AV();
    return '<div class="kpi" style="--k:var(--turq)"><div class="l">Réalisé ' + Nn() + ' au ' + jour(EX.dateArrete) + '</div><div class="v">' + M(t.re) + '</div>' +
      '<span class="cbar" style="position:relative;margin:4px 0"><i style="width:' + Math.min(100, p * 100).toFixed(1) + '%"></i>' + (av != null ? '<b style="position:absolute;top:-3px;bottom:-3px;left:' + (av * 100).toFixed(1) + '%;width:2px;background:var(--saumon)" aria-hidden="true"></b>' : '') + '</span>' +
      '<div class="s">' + nf0.format(p * 100) + ' % du voté' + (av != null ? ' · ' + nf0.format(av * 100) + ' % de l\'année écoulée' : '') + '</div></div>';
  }
  function cellsAgg(a, mode, sens, av) {
    if (mode === 'bp') return '<td class="num">' + E(a.r1) + '</td><td class="num">' + E(a.bp) + '</td><td class="num">' + E(a.vo) + '</td><td class="num">' + engage(a) + '</td><td class="num">' + conso(a) + '</td><td class="num"><b>' + (a.n ? E(a.es) : '—') + '</b></td><td class="num ' + cls(a.ecart, sens) + '">' + (a.ecart == null ? '' : Ms(a.ecart)) + '</td><td></td>';
    if (mode === 'suivi') return '<td class="num">' + (a.lref ? E(a.bp1) : '—') + '</td><td class="num">' + (a.lref ? E(a.vo1) : '—') + '</td><td class="num" style="border-right:2px solid var(--line-2)">' + E(a.r1) + '</td><td class="num">' + E(a.bp) + '</td><td class="num">' + E(a.vo) + '</td><td class="num">' + engage(a) + '</td><td class="num">' + conso(a) + '</td><td class="num">' + dispo(a) + '</td><td class="num">' + E(a.vo - a.re) + '</td><td></td>';
    return '<td class="num">' + E(a.vo) + '</td><td class="num">' + engC(a) + '</td><td class="num">' + E(a.re) + '</td><td class="num">' + dispo(a) + '</td><td class="num">' + E(a.vo - a.re) + '</td><td class="num">' + (a.dm ? Ms(a.dm) : '') + '</td><td class="num">' + E(a.apresDM) + '</td><td></td>';
  }

  function brancher() {
    // recherche : filtre au fil de la frappe, le curseur reste dans le champ, les résultats restent visibles sous le bandeau figé
    const q = $('#q');
    if (q) {
      const appliquer = v => {
        if (v.trim() && S.vue === 'graph') { S.vue = ANNEE && !PJ() ? 'suivi' : 'bp'; prefs(); }   // depuis les graphiques, la recherche ouvre le tableau
        S.q = v; rendre();
        const q2 = $('#q'); if (q2) { q2.focus(); const n = q2.value.length; try { q2.setSelectionRange(n, n); } catch (e) { /* champ sans sélection */ } }
        // les résultats (bandeau jaune puis tableau) sont amenés juste sous le bandeau figé s'ils sont hors de vue
        const r = document.querySelector('main .rech-res') || document.querySelector('main .wrap'), t = document.querySelector('main .titre');
        if (r && t) { const y = r.getBoundingClientRect().top; if (y < t.getBoundingClientRect().bottom || y > window.innerHeight * 0.55) r.scrollIntoView({ block: 'start' }); }
      };
      q.addEventListener('input', () => { clearTimeout(brancher.tq); brancher.tq = setTimeout(() => appliquer(q.value), 250); });
      q.addEventListener('keydown', e => { if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; appliquer(''); } });
    }
    const qe = $('#q-eff'); if (qe) qe.addEventListener('click', () => { S.q = ''; rendre(); const q2 = $('#q'); if (q2) q2.focus(); });
    document.querySelectorAll('[data-sec]').forEach(b => b.addEventListener('click', () => { S.sec = b.dataset.sec; prefs(); rendre(); }));
    document.querySelectorAll('[data-sens]').forEach(b => b.addEventListener('click', () => { S.sens = b.dataset.sens; prefs(); rendre(); }));
    document.querySelectorAll('[data-plier]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.plier; S.plies = S.plies.includes(id) ? S.plies.filter(x => x !== id) : S.plies.concat(id); prefs(); rendre(); }));
    const bp = $('#b-plier'); if (bp) bp.addEventListener('click', () => { const ids = [...document.querySelectorAll('[data-plier]')].map(b => b.dataset.plier); S.plies = S.plies.length ? [] : ids; prefs(); rendre(); });
    document.querySelectorAll('[data-goto]').forEach(el => { const go = () => { S.plies = S.plies.filter(x => x !== el.dataset.goto); rendre(); const tr = document.getElementById('th-' + el.dataset.goto); if (tr) tr.scrollIntoView({ block: 'start' }); };
      el.addEventListener('click', go); el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
    const ba = $('#b-alertes'); if (ba) ba.addEventListener('click', () => { S.alertes = !S.alertes; prefs(); rendre(); });
    const is = $('#i-seuil'); if (is) is.addEventListener('change', () => { S.seuil = Math.max(5, Math.min(90, Number(is.value) || 30)); prefs(); rendre(); });
    const bi = $('#b-init'); if (bi) bi.addEventListener('click', initialiser);
    document.querySelectorAll('[data-fil]').forEach(b => b.addEventListener('click', () => { const a = b.dataset.fil; if (a === 'synth') { imprimerSynthese(); return; } S.vue = a; prefs(); rendre(); window.scrollTo(0, 0); }));
    const bin = $('#b-info'); if (bin) bin.addEventListener('click', tiroirInfo);
    document.querySelectorAll('[data-fiche]').forEach(b => b.addEventListener('click', () => ficheLigne(b.dataset.fiche)));
    document.querySelectorAll('[data-ouv]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.ouv; S.ouv = S.ouv.includes(id) ? S.ouv.filter(x => x !== id) : S.ouv.concat(id); const y = window.scrollY; rendre(); window.scrollTo(0, y); }));
    const be = $('#b-ecran'); if (be) be.addEventListener('click', () => { seance(!document.body.classList.contains('seance')); rendre(); });
    const cle = (el, f) => { el.addEventListener('click', f); el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }); };
    document.querySelectorAll('[data-goto-bp]').forEach(el => cle(el, () => { const id = el.dataset.gotoBp; seance(false); S.vue = 'bp'; S.sec = 'all'; S.plies = S.plies.filter(x => x !== id); prefs(); rendre(); const tr = document.getElementById('th-' + id); if (tr) tr.scrollIntoView({ block: 'start' }); }));
    document.querySelectorAll('[data-sec-go]').forEach(el => cle(el, () => { seance(false); S.vue = 'bp'; S.sec = el.dataset.secGo; prefs(); rendre(); window.scrollTo(0, 0); }));
    document.querySelectorAll('input.e').forEach(inp => {
      inp.addEventListener('change', () => {
        let v;
        try { v = saisieNombre(inp.value); } catch (e) { toast('Montant illisible : tapez par exemple 12500 ou 12 500,50'); inp.focus(); return; }
        const k = inp.dataset.k, f = inp.dataset.f, e = Object.assign({}, entries[k]);
        if (v == null) delete e[f]; else e[f] = v;
        if (Object.keys(e).length) entries[k] = e; else delete entries[k];
        enregistrer(); const y = window.scrollY; const id = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k + '|' + document.activeElement.dataset.f : null;
        rendre(); window.scrollTo(0, y);
        if (id) { const n = document.querySelector('input[data-k="' + CSS.escape(id.split('|')[0]) + '"][data-f="' + id.split('|')[1] + '"]'); if (n) n.focus(); }
      });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
    });
    document.querySelectorAll('input.c').forEach(inp => inp.addEventListener('change', () => {
      const k = inp.dataset.k, f = inp.dataset.f, e = Object.assign({}, entries[k]), v = inp.value.trim().slice(0, 1000);
      if (v) e[f] = v; else delete e[f];
      if (Object.keys(e).length) entries[k] = e; else delete entries[k];
      enregistrer();
    }));
  }

  function initialiser() {
    const src = prompt('Remplir les cases vides du BP ' + Np() + ' qui n\'ont pas de projet dans l\'extraction, à partir de :\n1 = BP ' + Nn() + '\n2 = voté ' + Nn() + '\n\nou bien :\n3 = reprendre le ' + (ARB() ? 'projet arbitré' : 'proposé') + ' de l\'extraction partout où il existe (les montants saisis sur ces lignes sont effacés, les commentaires gardés)\n\nTapez 1, 2 ou 3. Une version de sauvegarde est enregistrée avant.', '1');
    if (src !== '1' && src !== '2' && src !== '3') return;
    if (src === '3' && !PJ()) { toast('Aucun proposé à reprendre : le BP ' + Nn() + ' est voté et la préparation du BP ' + Np() + ' n\'est pas ouverte.'); return; }
    versions.unshift({ id: 'auto-' + Date.now(), label: 'Avant initialisation du BP ' + Np(), kind: 'auto', author: '', createdAt: new Date().toISOString(), entries: JSON.parse(JSON.stringify(entries)) });
    let n = 0;
    if (src === '3') {                                                       // RG-02bis : le projet de l'extraction reprend la main
      for (const l of lignesVue()) for (const [S_, f] of [['D', 'd'], ['R', 'r']]) {
        if (!l.m[S_].npj) continue;
        for (const id of [l.id, ...l.details.map(d => d.id)]) { const e = entries[id]; if (e && e[f] != null) { delete e[f]; n++; } }
      }
      enregistrer(); rendre(); toast(n + ' saisie(s) effacée(s) : le ' + (ARB() ? 'projet arbitré' : 'proposé') + ' s\'applique. Version de sauvegarde enregistrée avant.');
      return;
    }
    for (const l of lignesVue()) {
      if (l.details.length) continue;
      for (const [S_, f] of [['D', 'd'], ['R', 'r']]) {
        const m = l.m[S_], v = src === '1' ? m.bp : m.vo;
        const e = entries[l.id] || {};
        if (e[f] == null && !m.npj && v) { entries[l.id] = Object.assign({}, e, { [f]: v / 100 }); n++; }
      }
    }
    enregistrer(); rendre(); toast(n + ' case(s) remplie(s). Version de sauvegarde enregistrée avant.');
  }

  /* ==========================================================================
     TIROIRS : contrôle, versions, réglages
     ========================================================================== */
  function tiroir(titre, html) {
    fermer();
    const sc = document.createElement('div'); sc.className = 'scrim'; sc.addEventListener('click', fermer);
    const t = document.createElement('aside'); t.className = 'tiroir'; t.setAttribute('role', 'dialog'); t.setAttribute('aria-modal', 'true'); t.setAttribute('aria-label', titre);
    t.innerHTML = '<button class="x" aria-label="Fermer">×</button><h2>' + esc(titre) + '</h2>' + html; // nosec : titre échappé, contenu construit avec esc()
    t.querySelector('.x').addEventListener('click', fermer);
    document.body.append(sc, t); t.querySelector('.x').focus();
    document.addEventListener('keydown', echap);
    return t;
  }
  function echap(e) { if (e.key === 'Escape') fermer(); }
  function fermer() { document.querySelectorAll('.scrim,.tiroir').forEach(e => e.remove()); document.removeEventListener('keydown', echap); }

  function tiroirControle() {
    const k = CTRL;
    const orph = C.saisiesOrphelines(entries, LIG);
    const parCom = {}; LIG.forEach(l => { const c = l.com || '?'; parCom[c] = parCom[c] || { n: 0, bp: 0 }; parCom[c].n++; parCom[c].bp += l.m.D.bp; });
    const ec = resumeEcartees(Array.isArray(EX.ecartees) ? EX.ecartees : []);   // détail brut juste après un import : regroupé par motif
    let h = (k.ecarts.length || k.doublons.length ? '<div class="err"><b>' + k.ecarts.length + ' écart(s) avec l\'extraction.</b></div>' :
      '<div class="ok"><b>✓ ' + nf0.format(k.n) + ' contrôles, aucun écart.</b> Les totaux de l\'outil égalent ceux de l\'extraction au centime, par section, sens et politique, sur le réalisé ' + N1() + ', le BP, le voté, l\'engagé et le consommé ' + Nn() + '. Aucune clé n\'est perdue ni comptée deux fois.</div>');
    if (k.ecarts.length) h += '<table><tr><th>Groupe</th><th>Colonne</th><th>Extraction</th><th>Outil</th></tr>' + k.ecarts.slice(0, 50).map(e => '<tr><td>' + esc(e.groupe) + '</td><td>' + esc(e.colonne) + '</td><td>' + E(e.attendu) + '</td><td>' + E(e.obtenu) + '</td></tr>').join('') + '</table>';
    if (GEN && C.avisPlan(EX.N)) h = '<div class="note-ref" role="note"><span>' + esc(C.avisPlan(EX.N)) + '</span></div>' + h;
    (EX.avertissements || []).forEach(a => { h = '<div class="warnbox" role="alert"><b>À vérifier.</b> ' + esc(a) + '</div>' + h; });
    h += '<h3>Lignes de l\'extraction écartées (mouvements d\'ordre)</h3><table><tr><th>Motif</th><th>Lignes</th><th>BP ' + Nn() + '</th></tr>' + ec.map(e => '<tr><td>' + esc(e.motif) + '</td><td>' + e.n + '</td><td>' + E(e.bp) + '</td></tr>').join('') + '</table>';
    if (EX.projet !== false && !PJ()) h += '<p class="cell-small">Colonnes « proposé » et « arbitré » retirées : le BP ' + Nn() + ' est voté et la préparation du BP ' + Np() + ' n\'est pas ouverte (extraction antérieure au ' + (REG.debutPreparation || '09-01').split('-').reverse().join('/') + '/' + Nn() + '). BP et voté ' + Nn() + ' font foi.</p>';
    const au = EX.auditions;                                                 // RG-21
    if (au && au.applique) h += '<h3>Auditions budgétaires ' + au.annee + ' intégrées à l\'outil</h3>' + (VALID() ? '<div class="ok"><b>✓ ' + esc(VALID().texte.charAt(0).toUpperCase() + VALID().texte.slice(1)) + '.</b></div>' : '') + '<p>Source : ' + esc(au.source) + '. ' + nf0.format(au.cles) + ' clés ; ' +
      (au.recente ? 'extraction du ' + esc(String(EX.dateArrete || '').split('-').reverse().join('/')) + ' : sa colonne « Montant Proposé » fait foi' + (au.gardes ? ' (' + nf0.format(au.gardes) + ' montant(s) différent(s) des chiffres figés)' : ', identique aux chiffres figés') + ' ; '
        : au.remplaces ? nf0.format(au.remplaces) + ' montant(s) proposé(s) de l\'extraction remplacé(s) par celui des auditions ; ' : 'montants proposés de l\'extraction identiques ; ') +
      (au.ajoutees ? nf0.format(au.ajoutees) + ' clé(s) des auditions absente(s) de l\'extraction ajoutée(s) (' + E(au.ajoutD) + ' en dépenses, ' + E(au.ajoutR) + ' en recettes).' : 'aucune clé ajoutée.') +
      ' Une correction saisie dans la colonne BP ' + au.annee + ' reste possible ligne par ligne.</p>';
    const dc = C.ecartsCommission(LIG);                                      // RG-04bis
    if (EX.format === 'finances') h += '<h3>Commissions : différences avec le fichier des Finances</h3>' + (!dc.length ? '<p>Aucune : chaque ligne est dans la commission indiquée par les Finances.</p>'
      : '<p class="cell-small">La commission des Finances s\'applique, sauf là où vous avez arrêté un autre choix (informatique et numérique en B, canal d\'Orléans et véloroutes en B, canal de la Sauldre en D, lignes reprises des fichiers D, E, F, de la DIH et du PAD, règles ajoutées sur ce poste). Ces lignes-là :</p><table><tr><th>Outil</th><th>Finances</th><th>Politique</th><th>Lignes</th><th>BP ' + Nn() + '</th><th>Proposé ' + Np() + '</th></tr>' +
        dc.map(g => '<tr><td>' + esc(g.outil) + '</td><td>' + esc(g.finances) + '</td><td>' + esc(g.pol + ' ' + lisib(g.polL)) + '</td><td>' + g.n + '</td><td class="num">' + E(g.bp) + '</td><td class="num">' + E(g.pj) + '</td></tr>').join('') + '</table>');
    if (EX.ignorees && EX.ignorees.length) h += '<p class="cell-small">Colonnes présentes mais ignorées, comme convenu : ' + esc(EX.ignorees.join(', ')) + '.</p>';
    h += '<h3>Répartition par commission</h3><table><tr><th>Commission</th><th>Lignes</th><th>BP ' + Nn() + ' dépenses</th></tr>' + Object.keys(parCom).sort().map(c => '<tr><td>' + esc(c === '?' ? 'Sans commission' : c + ' — ' + comNom(c)) + '</td><td>' + parCom[c].n + '</td><td>' + E(parCom[c].bp) + '</td></tr>').join('') + '</table>';
    if (k.sansCommission.length) h += '<div class="warnbox">' + k.sansCommission.length + ' ligne(s) sans commission : à rattacher dans les réglages (règle par politique, action ou clé).</div>';
    const rat = SIG.filter(x => x.type === 'clé nouvelle rattachée'), autresSig = SIG.filter(x => x.type !== 'clé nouvelle rattachée');
    if (rat.length) h += '<h3>Clés nouvelles rattachées à leur ligne</h3><p class="cell-small">Crédits passés d\'une ancienne clé sur une nouvelle, de même action et même nature : la nouvelle clé rejoint la ligne.</p><ul>' + rat.map(x => { const l = LIG.find(y => y.id === x.id); return '<li><code>' + esc(x.cle) + '</code> → ' + esc(l ? l.nl : x.id) + '</li>'; }).join('') + '</ul>';
    if (autresSig.length) h += '<h3>Réglages à revoir</h3><ul>' + autresSig.slice(0, 40).map(s => '<li>' + esc(s.type) + ' : ' + esc(s.id) + (s.cle ? ' (' + esc(s.cle) + ')' : '') + '</li>').join('') + '</ul>';
    if (orph.length) h += '<div class="warnbox"><b>' + orph.length + ' saisie(s) sur des lignes absentes de l\'extraction</b> : ' + esc(orph.slice(0, 20).join(', ')) + '. Elles sont conservées dans le journal.</div>';
    const det = LIG.filter(l => l.details.length).map(l => ({ l, e: C.ecartDetails(l) })).filter(x => x.e.D || x.e.R);
    if (det.length) h += '<h3>Sous-lignes dont les parts indicatives diffèrent du BP de la clé</h3><table><tr><th>Ligne</th><th>Écart dépenses</th><th>Écart recettes</th></tr>' + det.map(x => '<tr><td>' + esc(x.l.nl) + '</td><td>' + E(x.e.D) + '</td><td>' + E(x.e.R) + '</td></tr>').join('') + '</table>';
    tiroir('Contrôle', h);
  }

  /* RG-40 : vérification de l'outil sur des budgets réels (balances DGFiP publiques, tests/reference) — résultats attendus
     calculés hors de l'outil et recoupés avec l'OFGL ; ici, seul le code de calcul de CE fichier produit les chiffres comparés */
  function verifierReference() {
    return window.CB_REFERENCE.cas.map(cas => {
      const ecarts = []; let n = 0, ex = null, erreur = '';
      try { ex = C.importerBalance(C.lireCSV(cas.csv), {}); } catch (e) { erreur = e.message; }
      const par = {}, tot = {};
      (ex ? ex.lignes : []).forEach(l => { par[l.sens + '|' + l.pol] = (par[l.sens + '|' + l.pol] || 0) + l.re; tot[l.sec + '|' + l.sens] = (tot[l.sec + '|' + l.sens] || 0) + l.re; });
      const cmp = (q, o, a) => { n++; if (typeof a === 'number' ? !(Math.abs((o || 0) - a) <= 0.005) : o !== a) ecarts.push({ q, o: typeof a === 'number' ? (o || 0) : o, a }); };
      cmp('exercice', ex && ex.N, cas.exercice);
      cmp('nomenclature', ex && ex.balance && ex.balance.nomenclature, cas.nomenclature);
      new Set([...Object.keys(par), ...Object.keys(cas.par_chapitre)]).forEach(k => { const [s, ch] = k.split('|'); cmp((s === 'D' ? 'Dépenses' : 'Recettes') + ', chapitre ' + ch, par[k], +(cas.par_chapitre[k] || 0)); });
      Object.keys(cas.totaux).forEach(k => { const [sec, s] = k.split('|'); cmp('Total ' + sec + ', ' + (s === 'D' ? 'dépenses' : 'recettes'), tot[k], +cas.totaux[k]); });
      if (erreur) ecarts.unshift({ q: 'import', o: erreur, a: 'sans erreur' });
      return { cas, ecarts, n, lignes: cas.csv.split('\n').length - 1 };
    });
  }
  // règles de calcul nommées (tests/reference/regles.json) : chaque correction passée, rejouée sur une mini-balance
  function verifierRegles() {
    return (window.CB_REFERENCE.regles || []).map(r => {
      const pb = []; let ex = null, n = 0;
      try { ex = C.importerBalance(r.balance, {}); } catch (e) { pb.push('import impossible : ' + e.message); }
      if (ex) {
        const A = r.attendu, o = {}, m2 = v => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v) + ' €';
        ex.lignes.forEach(l => { const k = l.sens + '|' + l.pol + '|' + l.sec; o[k] = (o[k] || 0) + l.re; });
        if (A.lignes) new Set([...Object.keys(o), ...Object.keys(A.lignes)]).forEach(k => { n++; const [s, ch, sec] = k.split('|');
          if (!(Math.abs((o[k] || 0) - +(A.lignes[k] || 0)) <= 0.005)) pb.push((s === 'D' ? 'Dépense' : 'Recette') + ' ' + sec + ', chapitre ' + ch + ' : ' + m2(o[k] || 0) + ' au lieu de ' + m2(+(A.lignes[k] || 0))); });
        if (A.exercice != null) { n++; if (ex.N !== A.exercice) pb.push('Exercice lu : ' + ex.N + ' au lieu de ' + A.exercice); }
        if (A.nomenclature != null) { n++; const v = ex.balance && ex.balance.nomenclature; if (v !== A.nomenclature) pb.push('Nomenclature lue : ' + (v || 'aucune') + ' au lieu de ' + A.nomenclature); }
        if (A.hors_m57 != null) { n++; const h = !!(ex.balance && ex.balance.horsM57 && (ex.avertissements || []).length); if (h !== A.hors_m57) pb.push(A.hors_m57 ? 'Aucun avertissement pour une balance hors M57' : 'Avertissement « hors M57 » à tort'); }
      }
      return { r, pb, n };
    });
  }
  function tiroirVerifier() {
    const t0 = Date.now(), res = verifierReference(), rg = verifierRegles(), ms = Date.now() - t0;
    const ko = res.reduce((s, r) => s + r.ecarts.length, 0) + rg.reduce((s, x) => s + x.pb.length, 0), n = res.reduce((s, r) => s + r.n, 0) + rg.reduce((s, x) => s + x.n, 0);
    const m2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), V = v => typeof v === 'number' ? m2.format(v) + ' €' : esc(String(v == null ? '—' : v));
    let h = ko ? '<div class="err" role="alert"><b>' + ko + ' écart(s) sur ' + n + ' vérifications.</b> Les calculs de ce fichier ne donnent plus les résultats attendus : ne l’utilisez pas pour un document officiel avant d’avoir trouvé la cause (fichier modifié ou abîmé ?).</div>'
      : '<div class="ok"><b>✓ ' + nf0.format(n) + ' vérifications, aucun écart</b> (' + ms + ' ms). Sur 4 budgets réels, les chiffres calculés par ce fichier sont identiques, au centime, aux résultats attendus.</div>';
    h += '<table><tr><th>Budget réel 2024</th><th>Nature</th><th>Lignes de la balance</th><th>Résultat</th></tr>' + res.map(r => '<tr><td>' + esc(r.cas.collectivite) + '</td><td>' + esc(r.cas.type) + '<br><span class="cell-small">' + esc(r.cas.nomenclature + ', exercice ' + r.cas.exercice) + '</span></td><td class="num">' + r.lignes + '</td><td>' + (r.ecarts.length ? '✗ ' + r.ecarts.length + ' écart(s)' : '✓ ' + Object.keys(r.cas.par_chapitre).length + ' chapitres et 4 totaux identiques') + '</td></tr>').join('') + '</table>';
    h += '<h3>Règles de calcul vérifiées</h3><ul class="regles">' + rg.map(x => '<li>' + (x.pb.length ? '<b>✗ ' + esc(x.r.id) + ' ' + esc(x.r.titre) + '</b><br>' + esc(x.r.pourquoi) + '<br><span class="cell-small">Exemple : ' + esc(x.r.source) + '</span>' + x.pb.map(p => '<br>→ ' + esc(p)).join('') : '✓ ' + esc(x.r.id) + ' ' + esc(x.r.titre)) + '</li>').join('') + '</ul>';
    res.filter(r => r.ecarts.length).forEach(r => { h += '<h3>' + esc(r.cas.collectivite) + '</h3><table><tr><th>Contrôle</th><th>Obtenu</th><th>Attendu</th></tr>' + r.ecarts.slice(0, 30).map(e => '<tr><td>' + esc(e.q) + '</td><td class="num">' + V(e.o) + '</td><td class="num">' + V(e.a) + '</td></tr>').join('') + '</table>'; });
    h += '<h3>Ce qui est vérifié</h3><ul>' +
      '<li>Quatre budgets principaux réels de 2024, publiés par la DGFiP (balances comptables, licence ouverte) : une petite commune en M57 abrégée, une commune moyenne en M57 développée, une communauté de communes et un syndicat mixte.</li>' +
      '<li>Le fichier importe chaque balance avec son propre code de calcul, puis compare le réalisé obtenu, chapitre par chapitre et par section, aux résultats attendus.</li>' +
      '<li>Les résultats attendus ont été calculés en dehors de l’outil, à partir du plan de comptes M57 officiel, puis recoupés au centime avec les agrégats publiés par l’Observatoire des finances et de la gestion publique locales (OFGL).</li>' +
      '<li>Les règles de calcul reprennent chacune une correction passée : si l’une casse, son nom et son explication s’affichent.</li>' +
      '<li>À refaire après toute modification du fichier. Les développeurs peuvent rejouer le même contrôle en ligne de commande : <code>node tests/reference/verifier.js</code>.</li></ul>';
    tiroir('Vérifier l’outil', h);
  }

  function journalObjet() { return { format: 'cycle-budgetaire-journal', appli: APP.version, exporte: new Date().toISOString(), extraction: EX ? jour(EX.dateArrete) : '', courant: entries, versions }; }
  function telecharger(nom, texte, type) {
    const blob = new Blob([texte], { type: type || 'application/json;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast('Fichier enregistré dans vos téléchargements : ' + nom);
  }
  function choisirFichier(accept, f) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => i.files[0] && f(i.files[0]); i.click(); }

  function tiroirVersions() {
    const t = tiroir('Versions et journal',
      '<div class="warnbox">La saisie est gardée par ce navigateur. <b>Enregistrez le journal dans un fichier</b> après chaque séance : c\'est votre vraie sauvegarde, et c\'est lui qu\'on transmet aux collègues (messagerie interne ou partage du Département).</div>' +
      '<p><button class="btn pri" id="v-dl">Enregistrer le journal (.json)</button> <button class="btn" id="v-imp">Importer un journal…</button></p>' +
      '<h3>Enregistrer une version</h3><p><input id="v-lab" class="c" style="max-width:420px" placeholder="ex. Arbitrages du 12 décembre" aria-label="Nom de la version"> <input id="v-aut" class="c" style="max-width:200px;min-width:120px" placeholder="auteur (fonction)" aria-label="Auteur"> <button class="btn pri" id="v-save">Enregistrer</button></p>' +
      '<h3>' + versions.length + ' version(s)</h3><div id="v-liste">' + versions.map(v => '<div class="vcard"><div class="g"><b>' + esc(v.label || 'sans nom') + '</b><br><small>' + esc(new Date(v.createdAt).toLocaleString('fr-FR')) + (v.author ? ' · ' + esc(v.author) : '') + (v.kind === 'auto' ? ' · automatique' : '') + ' · ' + Object.keys(v.entries || {}).length + ' ligne(s)</small></div>' +
        '<button class="btn" data-rest="' + esc(v.id) + '">Restaurer</button><button class="btn" data-del="' + esc(v.id) + '" aria-label="Supprimer la version">×</button></div>').join('') + '</div>');
    t.querySelector('#v-dl').addEventListener('click', () => telecharger('journal-cycle-budgetaire-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(journalObjet(), null, 1)));
    t.querySelector('#v-imp').addEventListener('click', () => choisirFichier('.json,application/json', async f => {
      try {
        if (f.size > 20 * 1024 * 1024) throw new Error('Fichier trop volumineux.');
        const j = JSON.parse(await lireFichier(f));
        const r = C.importerJournal(entries, versions, j, Date.now());
        const ancien = j.format !== 'cycle-budgetaire-journal';
        const mode = prompt('Importer ce journal' + (ancien ? ' (fichier « Esquisse » d\'avant les auditions)' : '') + ' :\n1 = tout reprendre : montants et commentaires (la saisie de ce poste est d\'abord gardée comme version)\n2 = commentaires seulement : les montants restent ceux de ce poste et des auditions\n\nTapez 1 ou 2.', ancien ? '2' : '1');
        if (mode === '2') {                                                   // RG-11 : commentaires seulement
          versions.unshift({ id: 'auto-' + Date.now(), label: 'Avant import des commentaires d\'un journal', kind: 'auto', author: '', createdAt: new Date().toISOString(), entries: JSON.parse(JSON.stringify(entries)) });
          const c = C.commentairesSeuls(entries, j); entries = c.courant; enregistrer(); fermer(); rendre(); toast(c.n + ' commentaire(s) repris ; aucun montant modifié.'); return;
        }
        if (mode !== '1') return;
        entries = r.courant; versions = r.versions; enregistrer(); fermer(); rendre(); toast('Journal importé : ' + Object.keys(entries).length + ' ligne(s) saisies, ' + versions.length + ' version(s).');
      } catch (e) { toast('Import impossible : ' + e.message); }
    }));
    t.querySelector('#v-save').addEventListener('click', () => {
      versions.unshift({ id: 'v-' + Date.now(), label: t.querySelector('#v-lab').value.trim().slice(0, 120) || 'Version du ' + new Date().toLocaleDateString('fr-FR'), author: t.querySelector('#v-aut').value.trim().slice(0, 60), kind: 'manuelle', createdAt: new Date().toISOString(), entries: JSON.parse(JSON.stringify(entries)) });
      enregistrer(); tiroirVersions(); toast('Version enregistrée.');
    });
    t.querySelectorAll('[data-rest]').forEach(b => b.addEventListener('click', () => {
      const v = versions.find(x => x.id === b.dataset.rest); if (!v || !confirm('Restaurer « ' + v.label + ' » ? La saisie actuelle est d\'abord gardée comme version.')) return;
      versions.unshift({ id: 'auto-' + Date.now(), label: 'Avant restauration de « ' + v.label + ' »', kind: 'auto', author: '', createdAt: new Date().toISOString(), entries: JSON.parse(JSON.stringify(entries)) });
      entries = JSON.parse(JSON.stringify(v.entries)); enregistrer(); fermer(); rendre(); toast('Version restaurée.');
    }));
    t.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { if (!confirm('Supprimer cette version ?')) return; versions = versions.filter(x => x.id !== b.dataset.del); enregistrer(); tiroirVersions(); }));
  }

  function tiroirReglages() {
    const perso = !!lire('reglages', null);
    const t = tiroir('Réglages',
      '<p>Les réglages disent à quelle commission va chaque ligne, avec quel intitulé et dans quelle thématique. Ils sont ' + (perso ? '<b>personnalisés sur ce poste</b>' : 'ceux livrés avec l\'outil') + ' : ' + REG.regles.length + ' règles de rattachement, ' + REG.lignes.length + ' intitulés de lignes, ' + REG.commissions.length + ' commissions.</p>' +
      '<p><button class="btn pri" id="r-dl">Enregistrer les réglages (.json)</button> <button class="btn" id="r-imp">Importer des réglages…</button>' + (perso ? ' <button class="btn" id="r-def">Revenir aux réglages livrés</button>' : '') + '</p>' +
      '<h3>Rattacher une ligne sans commission ou modifier un rattachement</h3>' +
      '<p><label class="sel">Par <select id="r-type"><option value="pol">politique</option><option value="ac">action</option><option value="cle">clé</option><option value="svc">service gestionnaire</option></select></label> ' +
      '<input id="r-val" class="c" style="max-width:160px;min-width:100px" placeholder="ex. A06" aria-label="Code"> → <select id="r-com" aria-label="Commission">' + REG.commissions.map(c => '<option value="' + esc(c.code) + '">' + esc(c.code) + '</option>').join('') + '</select> <button class="btn pri" id="r-add">Ajouter la règle</button></p>' +
      '<p class="cell-small">La règle la plus précise l\'emporte : clé, puis service et politique, puis service, puis action, puis politique.</p>' +
      '<h3>Commissions</h3><table>' + REG.commissions.map(c => '<tr><td><b>' + esc(c.code) + '</b></td><td>' + esc(c.nom) + '</td><td>' + esc(c.presidence || '') + '</td></tr>').join('') + '</table>');
    t.querySelector('#r-dl').addEventListener('click', () => telecharger('reglages-cycle-budgetaire-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(REG, null, 1)));
    t.querySelector('#r-imp').addEventListener('click', () => choisirFichier('.json,application/json', async f => {
      try {
        const r = JSON.parse(await lireFichier(f));
        if (r.format !== 'cycle-budgetaire-reglages' || !Array.isArray(r.regles) || !Array.isArray(r.commissions)) throw new Error('ce n\'est pas un fichier de réglages de l\'outil.');
        ecrire('reglages', r); fermer(); charger(EX, r); toast('Réglages importés.');
      } catch (e) { toast('Import impossible : ' + e.message); }
    }));
    const d = t.querySelector('#r-def'); if (d) d.addEventListener('click', () => { if (!confirm('Revenir aux réglages livrés avec l\'outil ?')) return; try { localStorage.removeItem(NS + 'reglages'); } catch (e) { } fermer(); charger(EX, REG_DEFAUT); });
    t.querySelector('#r-add').addEventListener('click', () => {
      const ty = t.querySelector('#r-type').value, v = t.querySelector('#r-val').value.trim().toUpperCase(), com = t.querySelector('#r-com').value;
      if (!/^[A-Z0-9]{1,12}$/.test(v)) { toast('Code non valable.'); return; }
      const r = JSON.parse(JSON.stringify(REG)); r.regles.unshift({ [ty]: v, com, ferme: true, source: 'ajoutée sur ce poste le ' + new Date().toLocaleDateString('fr-FR') });
      ecrire('reglages', r); fermer(); charger(EX, r); toast('Règle ajoutée : ' + v + ' → commission ' + com + '.');
    });
  }

  /* ==========================================================================
     EXPORT ET SYNTHÈSE
     ========================================================================== */
  function exporterCSV() {
    const neutre = v => { const s = String(v == null ? '' : v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };      // règle 10 : formules neutralisées
    const q = v => { const s = neutre(v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const n = c => c == null ? '' : String((c / 100).toFixed(2)).replace('.', ',');
    const L = lignesCom();
    const tete = [GEN ? 'Carte' : 'Commission', 'Section', 'Thématique', 'Ligne', 'Clés', GEN ? 'Chapitre' : 'Politique', GEN ? 'Compte' : 'Action', 'Service',
      'BP ' + N1() + ' dép.', 'Voté ' + N1() + ' dép.', 'Proposé ' + Np() + ' dép.', 'Arbitré ' + Np() + ' dép.', 'BP ' + N1() + ' rec.', 'Voté ' + N1() + ' rec.', 'Proposé ' + Np() + ' rec.', 'Arbitré ' + Np() + ' rec.',
      'Réalisé ' + N1() + ' dép.', 'BP ' + Nn() + ' dép.', 'Voté ' + Nn() + ' dép.', 'Engagé dép.', 'Consommé dép.', 'BP ' + Np() + (GEN ? ' proposé dép.' : ' auditions dép.'), GEN ? 'Ajustement dép.' : 'DM dép.',
      'Réalisé ' + N1() + ' rec.', 'BP ' + Nn() + ' rec.', 'Voté ' + Nn() + ' rec.', 'Engagé rec.', 'Consommé rec.', 'BP ' + Np() + (GEN ? ' proposé rec.' : ' auditions rec.'), GEN ? 'Ajustement rec.' : 'DM rec.', 'Commentaire', GEN ? 'Justification de l’ajustement' : 'Justification DM'];
    const rows = [tete.map(q).join(';')];
    for (const l of L) {
      const s = C.saisieLigne(l, entries), e = entries[l.id] || {}, D = l.m.D, R = l.m.R;
      rows.push([l.com || '', l.sec, l.theme.lab, l.nl, l.cles.join(' '), l.pol, l.ac, l.svc,
        l.ref ? n(D.bp1) : '', l.ref ? n(D.vo1) : '', D.npr ? n(D.pr) : '', D.nar ? n(D.ar) : '', l.ref ? n(R.bp1) : '', l.ref ? n(R.vo1) : '', R.npr ? n(R.pr) : '', R.nar ? n(R.ar) : '',
        n(D.r1), n(D.bp), n(D.vo), n(D.en), n(D.re), n(s.ed), n(s.dmd), n(R.r1), n(R.bp), n(R.vo), n(R.en), n(R.re), n(s.er), n(s.dmr), e.n || '', e.dmn || ''].map(q).join(';'));
    }
    rows.push(q('Produit avec ' + APP.nom + ' v' + APP.version + (GEN ? ', données au ' : ', extraction du ') + jour(EX.dateArrete) + ', le ' + new Date().toLocaleDateString('fr-FR') + (VALID() ? ' ; ' + VALID().texte : '')));
    telecharger((GEN ? 'budget-' + (slug(EX.collectivite) || 'collectivite') + '-' + (S.com === 'all' ? 'tout-le-budget' : slug(comNom(S.com))) : 'cycle-budgetaire-' + (S.com === 'all' ? 'departement' : 'commission-' + S.com)) + '-' + new Date().toISOString().slice(0, 10) + '.csv', '﻿' + rows.join('\r\n'), 'text/csv;charset=utf-8');
  }

  /* RG-19 : export Excel (.xlsx) — synthèse par thématique, détail par ligne, mention de traçabilité ; nombres en vrais nombres */
  /* RG-25 : projets de rapports budgétaires du BP N+1 (Word), chiffres des auditions. Aucun numéro de rapport : le
     service des Assemblées les attribue. Regroupements par politique (« Avec D01 ») ; une action peut partir dans un autre
     rapport ou seule. RG-26 : regroupements de la session précédente proposés d'office. */
  /* RG-35 : version publique — documents budgétaires d'une collectivité (projets Word pré-remplis, à relire) */
  function tiroirDocsCollectivite() {
    const pref = lire('docs', {}), nom = EX.collectivite || '';
    const devine = /communaut[eé] de communes/i.test(nom) ? 'cc' : /agglom/i.test(nom) ? 'ca' : /syndicat|sivom|sivu|smictom|smict/i.test(nom) ? 'syndicat' : (EX.typeColl || 'commune');
    const type = pref.type || devine, D = C.donneesDocsCollectivite(LIG, entries, EX);
    const DOCS = [['presentation', 'Présentation brève et synthétique du budget ' + Np(), 'jointe au budget primitif, mise en ligne après son adoption (CGCT, art. L1612-35 IV)'],
      ['rob', 'Rapport d’orientation budgétaire ' + Np(), 'présenté dans les dix semaines avant l’examen du budget (art. L1612-26)'],
      ['dob', 'Délibération : prise d’acte du débat d’orientation budgétaire', 'délibération spécifique prévue à l’art. L1612-26'],
      ['bp', 'Délibération : adoption du budget primitif ' + Np(), 'à voter avant le 15 avril (30 avril l’année du renouvellement), art. L1612-2'],
      ['dm', 'Délibération : décision modificative ou budget supplémentaire ' + Nn(), (D.dm.length ? D.dm.length + ' ligne(s) saisie(s) dans l’onglet « Ajustements »' : 'aucun ajustement saisi : tableau à compléter') + ' · type ci-dessous']];
    const coches = pref.docs || DOCS.map(d => d[0]).filter(k => k !== 'dm' || D.dm.length);
    const t = tiroir('Rapports budgétaires', '<p>Projets en Word, <b>pré-remplis avec les chiffres de l’outil</b> : ce qui reste à écrire ou à vérifier est surligné en jaune. Aucune IA : des modèles, à relire et faire valider.</p>' +
      '<p class="cell-small">Budget ' + Np() + ' : propositions saisies ou importées ; à défaut, voté ' + Nn() + ' reconduit. Mouvements réels seulement (sans opérations d’ordre).</p>' +
      '<label style="display:block;margin:8px 0">Type de collectivité <select id="dc-type" style="width:100%">' + Object.entries({ commune: 'Commune', cc: 'Communauté de communes', ca: 'Communauté d’agglomération', syndicat: 'Syndicat' }).map(([k, v]) => '<option value="' + k + '"' + (k === type ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
      '<p class="cell-small" id="dc-dob"></p>' +
      '<label style="display:block;margin:8px 0">Nom <input id="dc-nom" type="text" style="width:100%" value="' + esc(pref.nom || nom) + '"></label>' +
      '<label style="display:block;margin:8px 0">Date de la séance <input id="dc-seance" type="text" style="width:100%" placeholder="ex. 12 février ' + Np() + '" value="' + esc(pref.seance || '') + '"></label>' +
      '<label style="display:block;margin:8px 0">Signataire <input id="dc-sign" type="text" style="width:100%" placeholder="Prénom NOM" value="' + esc(pref.signataire || '') + '"></label>' +
      '<fieldset style="border:1px solid var(--line,#e3e7ef);border-radius:8px;margin:10px 0;padding:6px 12px"><legend>Documents</legend>' +
        DOCS.map(d => '<label style="display:flex;gap:8px;align-items:baseline;margin:6px 0"><input type="checkbox" class="dc-doc" value="' + d[0] + '"' + (coches.includes(d[0]) ? ' checked' : '') + '> <span><b>' + esc(d[1]) + '</b><br><span class="cell-small" style="display:inline">' + esc(d[2]) + '</span></span></label>').join('') + '</fieldset>' +
      '<fieldset style="border:1px solid var(--line,#e3e7ef);border-radius:8px;margin:10px 0;padding:6px 12px"><legend>Ajustement en cours d’année</legend>' +
        '<label style="display:flex;gap:8px;align-items:baseline;margin:6px 0"><input type="radio" name="dc-modif" value="dm"' + (pref.modif === 'bs' ? '' : ' checked') + '> <span><b>Décision modificative</b> n° <input id="dc-num" type="number" min="1" max="20" value="' + esc(pref.numDM || 1) + '" style="width:4em"><br><span class="cell-small" style="display:inline">ajustement des crédits, autant de fois que nécessaire dans l’année</span></span></label>' +
        '<label style="display:flex;gap:8px;align-items:baseline;margin:6px 0"><input type="radio" name="dc-modif" value="bs"' + (pref.modif === 'bs' ? ' checked' : '') + '> <span><b>Budget supplémentaire</b><br><span class="cell-small" style="display:inline">facultatif, une fois par an : reprend les résultats de l’année précédente après le compte financier unique</span></span></label></fieldset>' +
      '<p><button class="btn pri" type="button" id="dc-go">Télécharger le Word</button></p>');
    const majDob = () => { const T = C.TYPES_COLL[t.querySelector('#dc-type').value]; t.querySelector('#dc-dob').textContent = 'Rapport d’orientation : ' + T.dob; };
    t.querySelector('#dc-type').addEventListener('change', majDob); majDob();
    t.querySelector('#dc-go').addEventListener('click', () => {
      const M = { type: t.querySelector('#dc-type').value, nom: t.querySelector('#dc-nom').value.trim(), seance: t.querySelector('#dc-seance').value.trim(), signataire: t.querySelector('#dc-sign').value.trim(),
        docs: [...t.querySelectorAll('.dc-doc:checked')].map(c => c.value),
        modif: (t.querySelector('input[name="dc-modif"]:checked') || {}).value || 'dm', numDM: Math.max(1, +t.querySelector('#dc-num').value || 1) };
      if (!M.docs.length) { toast('Cochez au moins un document.'); return; }
      ecrire('docs', M);
      const u = C.ecrireDocsCollectivite(C.donneesDocsCollectivite(LIG, entries, EX), M);
      telecharger('Documents_budgetaires_' + Np() + '_' + (M.nom || 'collectivite').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40) + '.docx', u, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      toast(M.docs.length + ' document(s) dans le Word : relisez les passages surlignés.');
    });
  }
  function tiroirRapports() {
    if (S.com === 'all' || S.com === '?') { toast('Choisissez d\'abord une commission (cartes en haut) : les rapports se préparent par commission.'); return; }
    const L = LIG.filter(l => l.com === S.com);
    const AUD = window.CB_AUDITIONS || {};
    const APAE = AUD.annee === Np() ? AUD.apae || null : null;            // AP/AE du BP N+1 (fichier des Finances), seulement pour ce BP
    const base = C.rapportsBudgetaires(L, entries, EX, { arb: ARB(), apae: APAE });
    if (!base.length) { toast('Aucune politique avec des crédits dans ce périmètre.'); return; }
    const pref = lire('rapports', {}), v = VALID(), cg = 'grp-' + S.com;
    const groupes = Object.assign({}, (pref.regroupements || {})[cg] || {});
    const PREC = window.CB_RAPPORTS_PREC || null;
    const AP = C.affectationPrecedente(PREC, S.com, base.map(r => r.pol));
    const polsBase = base.map(r => r.pol), libPol = new Map(base.map(r => [r.pol, r.polL]));
    // politique « chef de file » de chaque rapport de la session précédente : la première de ses politiques
    const chef = new Map();
    for (const p of polsBase) { const n = AP.pol.get(p); if (n && !chef.has(n)) chef.set(n, p); }
    const defP = p => (AP.pol.has(p) ? chef.get(AP.pol.get(p)) : p);
    const defA = ac => (AP.act.has(ac) ? (chef.get(AP.act.get(ac)) || 'own') : '');
    const resoudre = (p, vus) => {                                        // suit « avec … » jusqu'à la politique qui porte le rapport
      const x = groupes['P:' + p] != null ? groupes['P:' + p] : defP(p);
      if (x === 'x') return null;
      if (x === p || !polsBase.includes(x) || (vus = vus || new Set()).has(p)) return p;
      vus.add(p); return resoudre(x, vus);
    };
    const ordre = p => AP.pol.get(p) || String(90 + polsBase.indexOf(p)).padStart(3, '0');
    const cle = p => (p == null ? null : ordre(p) + '|' + p);
    const affectation = (pol, ac) => {
      const a = groupes['A:' + ac] != null ? groupes['A:' + ac] : defA(ac);
      if (a === 'x') return null;
      if (a === 'own') return (AP.act.get(ac) || '099') + '|A:' + ac;
      if (a && a !== 'p' && polsBase.includes(a)) return cle(resoudre(a));
      return cle(resoudre(pol));
    };
    const perim = 'la commission ' + S.com + ' — ' + comNom(S.com);
    const tot = r => r.t.fonctionnement.D.es + r.t.investissement.D.es;
    const court = p => esc(p + ' ' + (libPol.get(p) || '').slice(0, 38));
    const optsPol = (p, val) => '<option value="' + esc(p) + '"' + (val === p ? ' selected' : '') + '>Son propre rapport</option>' +
      polsBase.filter(q => q !== p).map(q => '<option value="' + esc(q) + '"' + (val === q ? ' selected' : '') + '>Avec ' + court(q) + '</option>').join('') +
      '<option value="x"' + (val === 'x' ? ' selected' : '') + '>Ne pas faire de rapport</option>';
    const optsAct = (p, val) => '<option value="p"' + (val === 'p' ? ' selected' : '') + '>Avec sa politique</option>' +
      '<option value="own"' + (val === 'own' ? ' selected' : '') + '>Dans un rapport à part</option>' +
      polsBase.filter(q => q !== p).map(q => '<option value="' + esc(q) + '"' + (val === q ? ' selected' : '') + '>Avec ' + court(q) + '</option>').join('') +
      '<option value="x"' + (val === 'x' ? ' selected' : '') + '>Ne pas faire de rapport</option>';
    const valP = p => (groupes['P:' + p] != null ? groupes['P:' + p] : defP(p));
    const valA = ac => (groupes['A:' + ac] != null ? groupes['A:' + ac] : (defA(ac) || 'p'));
    const lignesPol = () => base.map(r => '<div class="rp-pol"><div class="rp-l"><b>' + esc(r.pol) + '</b> ' + esc(r.polL) + '<span class="cell-small" style="display:block">' + E(tot(r)) + ' de dépenses au BP ' + Np() + '</span></div>' +
        '<select class="rp-s" data-k="P:' + esc(r.pol) + '" aria-label="Rapport de la politique ' + esc(r.pol) + '">' + optsPol(r.pol, valP(r.pol)) + '</select>' +
        (r.actions.length > 1 ? '<details class="rp-act"' + (r.actions.some(A => valA(A.ac) !== 'p') ? ' open' : '') + '><summary>Envoyer une action dans un autre rapport (' + r.actions.length + ' actions)</summary>' +
          r.actions.map(A => '<div class="rp-pol rp-a"><div class="rp-l"><b>' + esc(A.ac) + '</b> ' + esc(A.intitule || A.acL) + '</div><select class="rp-s" data-k="A:' + esc(A.ac) + '" aria-label="Rapport de l\'action ' + esc(A.ac) + '">' + optsAct(r.pol, valA(A.ac)) + '</select></div>').join('') + '</details>' : '') + '</div>').join('');
    const t = tiroir('Projets de rapports du BP ' + Np(),
      '<style>.rp-pol{display:grid;grid-template-columns:1fr 240px;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line,#e3e7ef)}.rp-pol select{width:100%;padding:5px}.rp-act{grid-column:1/-1;margin:2px 0 0 14px}.rp-act summary{cursor:pointer;font-size:12.5px;color:var(--bleu,#283583)}.rp-a{border-top:1px dashed var(--line,#e3e7ef);font-size:13px}.rp-res{background:#f4f6fb;border-radius:10px;padding:10px 14px;margin:12px 0}.rp-res ul{margin:6px 0 0 18px;padding:0}.rp-res li{margin:3px 0}</style>' +
      (PJ() ? '<div class="ok"><b>Projet de BP ' + Np() + ' = chiffres des auditions budgétaires</b>' + (v ? ' (' + esc(v.texte) + ')' : '') + '. CFU ' + N1() + ' et voté ' + Nn() + ' : requête du ' + jour(EX.dateArrete) + '.' + (APAE ? ' Crédits pluriannuels : ' + APAE.length + ' AP et AE du BP ' + Np() + ' (fichier des Finances, feuille « ajustements apae »).' : '') + '</div>'
        : '<div class="err" style="background:#fff8e1;border-color:#f2d27a;color:var(--ink)"><b>Pas encore de projet de BP ' + Np() + ' dans la requête</b> (il arrive avec la préparation du budget, à partir du ' + (REG.debutPreparation || '09-01').split('-').reverse().join('/') + '/' + Nn() + '). Le Word reprend les montants saisis dans l\'onglet BP ' + Np() + ' ; sans saisie, la colonne « Projet de BP » est à 0. CFU ' + N1() + ' et voté ' + Nn() + ' : requête du ' + jour(EX.dateArrete) + '.</div>') +
      (PREC ? '<p class="cell-small">Base de rédaction : les ' + PREC.rapports.length + ' rapports du BP ' + PREC.annee + ' (objet, présentation, texte de chaque action), repris à actualiser.</p>' : '') +
      '<p><b>1. Vérifiez les regroupements</b> de ' + esc(perim) + '. ' + (PREC ? 'Ceux du BP ' + PREC.annee + ' sont proposés.' : 'Par défaut, une politique = un rapport.') + ' Pour réunir deux politiques, choisissez « Avec … » ; une action peut aussi partir dans un autre rapport. Les numéros des rapports sont attribués par le service des Assemblées.</p>' +
      '<div id="rp-liste">' + lignesPol() + '</div>' +
      '<p><button class="btn" type="button" id="rp-reset">' + (PREC ? 'Revenir aux regroupements du BP ' + PREC.annee : 'Revenir à un rapport par politique') + '</button></p>' +
      '<div class="rp-res" id="rp-res" aria-live="polite"></div>' +
      '<p><b>2. Complétez si vous le souhaitez</b></p>' +
      '<fieldset style="border:1px solid var(--line,#e3e7ef);border-radius:8px;margin:8px 0;padding:6px 12px"><legend>Rapport pour</legend>' +
        '<label style="display:flex;gap:8px;align-items:baseline;margin:4px 0"><input type="radio" name="r-type" value="commission"' + (pref.type === 'commission' ? ' checked' : '') + '> <span>la <b>Commission intérieure</b> de janvier (« Pour avis avant présentation en Session », partie III « Avis sollicités »)</span></label>' +
        '<label style="display:flex;gap:8px;align-items:baseline;margin:4px 0"><input type="radio" name="r-type" value="session"' + (pref.type === 'commission' ? '' : ' checked') + '> <span>la <b>Session</b> (« Pour décision », partie III « Décisions proposées »)</span></label></fieldset>' +
      '<label style="display:block;margin:8px 0">Session <input id="r-session" type="text" style="width:100%" placeholder="des … ' + Np() + '" value="' + esc(pref.session != null && pref.session !== '' ? pref.session : (PROFIL.session || '')) + '"></label>' +   // date de session proposée : réglage du profil (fictive dans la démo)
      '<label style="display:block;margin:8px 0" id="r-ci-l">Commission intérieure (date) <input id="r-ci" type="text" style="width:100%" placeholder="du … janvier ' + Np() + '" value="' + esc(pref.commissionDate || '') + '"></label>' +
      '<label style="display:block;margin:8px 0">Signataire <input id="r-pres" type="text" style="width:100%" value="' + esc(pref.president == null ? (PROFIL.signataire || '') : pref.president) + '"></label>' +
      '<label style="display:flex;gap:8px;align-items:baseline;margin:10px 0"><input type="checkbox" id="r-saisies"' + (pref.saisies || !PJ() ? ' checked' : '') + (PJ() ? '' : ' disabled') + '> <span>Intégrer les corrections saisies dans l\'outil (sinon : chiffres des auditions seuls)</span></label>' +
      '<label style="display:flex;gap:8px;align-items:baseline;margin:10px 0"><input type="checkbox" id="r-delib"' + (pref.deliberation === false ? '' : ' checked') + '> <span>Ajouter le projet de délibération à la fin de chaque rapport (articles 1 et 2 imposés)</span></label>' +
      '<p><b>3. Téléchargez</b> les rapports cochés plus haut : <button class="btn pri" type="button" id="r-go">Télécharger le Word</button></p>' +
      '<p class="cell-small">Dans le Word, le surlignage jaune signale ce qu\'il faut compléter ou vérifier : numéro (service des Assemblées), textes repris à actualiser (années et chiffres surlignés), références de séance, intitulés à accentuer, autres décisions éventuelles, annexes. Les rapports suivent les consignes du service des Assemblées (session budgétaire ' + Np() + ') : programmes, propositions comparées à ' + Nn() + ', recettes toujours renseignées, jamais « ratifier ».</p>');
    const calcul = () => C.enrichirRapports(C.rapportsBudgetaires(L, entries, EX, { arb: ARB(), saisies: t.querySelector('#r-saisies').checked, affectation, apae: APAE }), PREC, S.com);
    const nomPartie = q => q.entiere ? q.pol + ' ' + q.polL : q.majoritaire ? q.pol + ' ' + q.polL + ' (sans ' + (q.hors.length > 1 ? 'les actions ' : 'l\'action ') + q.hors.join(', ') + ')' : q.actions.map(a => 'action ' + a.ac + ' ' + a.lib).join(', ');
    // rapports à sortir : cochés par défaut ; on peut n'en sortir qu'un ou quelques-uns
    const exclus = new Set();
    const resume = () => {
      const R = calcul(), n = R.filter(r => !exclus.has(r.cle)).length;
      t.querySelector('#rp-res').innerHTML = '<b>' + R.length + ' rapport' + (R.length > 1 ? 's' : '') + ' — cochez ceux à sortir en Word (' + n + ' coché' + (n > 1 ? 's' : '') + ')</b> <button class="btn" type="button" id="rp-tous">Tout cocher / décocher</button>' + // nosec : contenu construit avec esc()
        '<div style="margin-top:6px">' + R.map(r => '<label style="display:flex;gap:8px;align-items:baseline;margin:5px 0"><input type="checkbox" class="rp-sortir" value="' + esc(r.cle) + '"' + (exclus.has(r.cle) ? '' : ' checked') + '> <span>' + r.parties.map(q => esc(nomPartie(q))).join(' <b>+</b> ') + ' <span class="cell-small" style="display:inline">· ' + E(tot(r)) + (r.prec ? ' · textes du rapport ' + esc(r.prec.com + ' ' + r.prec.num) + ' du BP ' + r.prec.annee + (r.prec.meme ? '' : ' (actions seulement)') : ' · pas de texte ' + (PREC ? PREC.annee : '') + ', à rédiger') + '</span></span></label>').join('') + '</div>';
      t.querySelectorAll('.rp-sortir').forEach(c => c.addEventListener('change', () => { if (c.checked) exclus.delete(c.value); else exclus.add(c.value); resume(); }));
      t.querySelector('#rp-tous').addEventListener('click', () => { const tous = R.every(r => !exclus.has(r.cle)); R.forEach(r => (tous ? exclus.add(r.cle) : exclus.delete(r.cle))); resume(); });
      const go = t.querySelector('#r-go'); if (go) go.textContent = n > 1 ? 'Télécharger les ' + n + ' rapports cochés (Word)' : n === 1 ? 'Télécharger le rapport coché (Word)' : 'Cochez au moins un rapport';
    };
    const garder = () => { const g = Object.assign({}, pref.regroupements || {}); g[cg] = groupes; pref.regroupements = g; ecrire('rapports', Object.assign(pref, { regroupements: g })); };
    const brancher = () => t.querySelectorAll('.rp-s').forEach(sel => sel.addEventListener('change', () => {
      const k = sel.dataset.k, code = k.slice(2);
      const def = k.startsWith('P:') ? defP(code) : (defA(code) || 'p');
      if (sel.value === def) delete groupes[k]; else groupes[k] = sel.value;
      garder();
      const ouv = [...t.querySelectorAll('.rp-act')].map(d => d.open);
      t.querySelector('#rp-liste').innerHTML = lignesPol(); t.querySelectorAll('.rp-act').forEach((d, i) => { d.open = ouv[i]; }); brancher(); // nosec : vues construites avec esc()
      resume();
    }));
    brancher(); resume();
    t.querySelector('#r-saisies').addEventListener('change', resume);
    const majType = () => { t.querySelector('#r-ci-l').style.display = (t.querySelector('input[name="r-type"]:checked') || {}).value === 'commission' ? 'block' : 'none'; };
    t.querySelectorAll('input[name="r-type"]').forEach(r => r.addEventListener('change', majType)); majType();
    t.querySelector('#rp-reset').addEventListener('click', () => { Object.keys(groupes).forEach(k => delete groupes[k]); garder(); t.querySelector('#rp-liste').innerHTML = lignesPol(); brancher(); resume(); }); // nosec : vues construites avec esc()
    t.querySelector('#r-go').addEventListener('click', () => {
      const session = t.querySelector('#r-session').value.trim(), president = t.querySelector('#r-pres').value.trim(), saisies = t.querySelector('#r-saisies').checked;
      const type = (t.querySelector('input[name="r-type"]:checked') || {}).value || 'session', commissionDate = t.querySelector('#r-ci').value.trim(), deliberation = t.querySelector('#r-delib').checked;
      ecrire('rapports', Object.assign(pref, { session, president, saisies, type, commissionDate, deliberation }));
      const rap = calcul().filter(r => !exclus.has(r.cle));
      if (!rap.length) { toast('Cochez au moins un rapport à sortir.'); return; }
      const u = C.ecrireDocx(rap, { conseil: PROFIL.conseil, departement: PROFIL.departement, region: PROFIL.region, session, president, type, commissionDate, deliberation, commission: S.com && S.com.length === 1 ? S.com : '', apaeInconnues: !APAE, titre: 'Projets de rapports du BP ' + Np(), auteur: APP.nom + ' v' + APP.version });
      const nom = 'Projet' + (rap.length > 1 ? 's' : '') + '_rapport' + (rap.length > 1 ? 's' : '') + (type === 'commission' ? '_CI' : '_Session') + '_BP' + Np() + '_' + (rap.length === 1 ? rap[0].parties.map(q => q.pol).join('_') : 'Commission_' + S.com) + '.docx';
      telecharger(nom, u, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    });
  }

  function exporterXlsx() {
    const L = lignesCom(), eu = c => c == null ? null : Math.round(c) / 100, perim = (S.com === 'all' ? (GEN ? 'Tout le budget' : 'Tout le Département') : S.com === '?' ? 'Lignes sans commission' : GEN ? comNom(S.com) : 'Commission ' + S.com + ' — ' + comNom(S.com));
    const filtres = [S.dir !== 'all' ? 'direction : ' + S.dir : '', S.svc !== 'all' ? 'service : ' + S.svc : ''].filter(Boolean).join(', ');
    const tete = [GEN ? 'Carte' : 'Commission', 'Section', 'Thématique', 'Ligne', 'Clés', GEN ? 'Chapitre' : 'Politique', GEN ? 'Compte' : 'Action', 'Service', GEN ? 'Fonction' : 'Direction',
      'Réalisé ' + N1(), 'BP ' + N1(), 'Voté ' + N1(), 'BP ' + Nn(), 'Voté ' + Nn(), 'Engagé ' + Nn(), '% du voté engagé', 'Disponible (voté − engagé)', 'Réalisé ' + Nn() + ' à date', '% du voté consommé'];
    const AN = ANNEE_SUIVIE();
    if (AN) tete.push('Besoin DM ' + Nn(), 'Voté après DM', 'Commentaire', 'Justification DM');
    else if (GEN) tete.push(libBP(), 'dont correction dans l\'outil', 'Écart au BP ' + Nn(), 'Ajustement ' + Nn(), 'Commentaire', 'Justification de l’ajustement');
    else tete.push(libBP(), 'dont correction dans l\'outil', 'Écart au BP ' + Nn(), 'Besoin DM', 'Commentaire', 'Justification DM');
    const synth = [AN ? ['Sens', 'Section', 'Thématique', 'Lignes', libR1(), 'BP ' + Nn(), 'Voté ' + Nn(), 'Engagé ' + Nn(), 'Disponible (voté − engagé)', 'Consommé ' + Nn(), '% du voté', 'DM ' + Nn() + ' saisies', 'Voté après DM']
      : ['Sens', 'Section', 'Thématique', 'Lignes', 'Réalisé ' + N1(), 'BP ' + Nn(), 'Voté ' + Nn(), 'Engagé ' + Nn(), 'Disponible (voté − engagé)', 'Réalisé ' + Nn() + ' à date', libBP(), 'Écart au BP ' + Nn(), 'Évolution en %']];
    const gras = [];
    for (const [sens, lab] of [['D', 'Dépenses'], ['R', 'Recettes']]) for (const sec of ['fonctionnement', 'investissement']) {
      const Ls = L.filter(l => l.sec === sec && (actif(l, sens) || l.m[sens].pj || l.m[sens].pr)); if (!Ls.length) continue;
      const ligne = (t, a, n) => AN ? [lab, sec === 'fonctionnement' ? 'Fonctionnement' : 'Investissement', t, n, eu(a.r1), eu(a.bp), eu(a.vo), eu(a.en), eu(C.disponible(a)), eu(a.re), a.vo ? Math.round(a.re / a.vo * 1000) / 10 : null, eu(a.dm), eu(a.vo + a.dm)] : [lab, sec === 'fonctionnement' ? 'Fonctionnement' : 'Investissement', t, n, eu(a.r1), eu(a.bp), eu(a.vo), eu(a.en), eu(C.disponible(a)), eu(a.re)].concat([a.n ? eu(a.es) : null, a.ecart == null ? null : eu(a.ecart), a.ecart == null || !a.base ? null : Math.round(a.ecart / a.base * 1000) / 10]);
      for (const x of parTheme(Ls).sort((p, q) => p.t.lab.localeCompare(q.t.lab, 'fr'))) synth.push(ligne(x.t.lab, C.agreger(x.L, entries)[sens], x.L.length));
      gras.push(synth.length); synth.push(ligne('Total', C.agreger(Ls, entries)[sens], Ls.length));
    }
    const det = [tete];
    for (const l of L) for (const sens of ['D', 'R']) {
      if (!actif(l, sens) && !l.m[sens].pj && !l.m[sens].pr) continue;
      const m = l.m[sens], s = C.saisieLigne(l, entries), e = entries[l.id] || {}, es = sens === 'D' ? s.ed : s.er, dm = sens === 'D' ? s.dmd : s.dmr;
      const r = [GEN ? comNom(l.com) : (l.com || ''), l.sec, l.theme.lab, l.nl + (sens === 'R' ? ' (recette)' : ''), l.cles.join(' '), l.pol, l.ac, l.svc, GEN ? (String(l.id).split('|')[4] || '') : (l.dir || ''),
        eu(m.r1), l.ref ? eu(m.bp1) : null, l.ref ? eu(m.vo1) : null, eu(m.bp), eu(m.vo), eu(m.en), m.vo ? Math.round(m.en / m.vo * 1000) / 10 : null, eu(C.disponible(m)), eu(m.re), m.vo ? Math.round(m.re / m.vo * 1000) / 10 : null];
      const sa = sens === 'D' ? s.d : s.r;
      if (AN) r.push(eu(dm), eu(m.vo + (dm || 0)), e.n || '', e.dmn || '');
      else r.push(eu(es), sa != null && m.npj && sa !== m.pj ? eu(sa - m.pj) : null, es == null ? null : eu(es - m.bp), eu(dm), e.n || '', e.dmn || '');
      det.push(r);
    }
    const parCle = new Map(EX.lignes.map(x => [x.cle, x]));
    const cles = [['Clé', GEN ? 'Carte' : 'Commission', 'Thématique', 'Ligne de l\'outil', 'Section', 'Sens', GEN ? 'Chapitre' : 'Politique', GEN ? 'Compte' : 'Action', GEN ? 'Libellé du compte' : 'Libellé de l\'action', 'Nature', 'Libellé de la nature', 'Service', GEN ? 'Fonction' : 'Catégorie',
      libR1(), 'BP ' + Nn(), 'Voté ' + Nn(), 'Engagé ' + Nn(), 'Disponible (voté − engagé)', (AN ? 'Consommé ' : 'Réalisé ') + Nn()].concat(PJ() ? [(GEN ? 'Proposé ' : 'Auditions ') + Np()] : [])];
    for (const l of L) for (const k of l.cles) {
      const x = parCle.get(k); if (!x) continue;
      cles.push([k, GEN ? comNom(l.com) : (l.com || ''), l.theme.lab, l.nl, l.sec, x.sens === 'D' ? 'dépense' : 'recette', x.pol, x.ac, x.acL || '', x.nat, x.natL || '', x.svc || '', x.div || '',
        x.rea ? x.rea[N1()] : null, x.bp, x.vo, x.en, x.vo == null && x.en == null ? null : Math.round(((x.vo || 0) - (x.en || 0)) * 100) / 100, x.re].concat(PJ() ? [x.pr] : []));
    }
    const lisez = [[APP.nom + ' — export Excel'], ['Périmètre', perim + (filtres ? ' (' + filtres + ')' : '')], ['Données', (GEN ? 'fichier importé' + (EX.nomFichier ? ' « ' + EX.nomFichier + ' »' : '') + ', données au' : EX.format === 'finances' ? 'base de données BP des Finances du' : 'extraction BI « détail crédits annuels » du') + ' ' + jour(EX.dateArrete)],
      ['Montants', 'en euros ; « ' + libBP() + ' » = ' + (PJ() ? (GEN ? 'montant proposé dans le fichier importé,' : (ARB() ? 'montant arbitré' : 'montant proposé à l\'issue des auditions') + ' de l\'extraction,') + ' sauf correction dans l\'outil (colonne « dont correction »)' : 'montants saisis dans l\'outil')], ['Écart', 'du BP ' + Nn() + ' au BP ' + Np() + ', sur les lignes renseignées'], ['Engagé', (GEN ? 'colonne « Engagé » du fichier importé' : 'colonne « Engagé N » de la requête') + ' : engagements pris sur l\'année ' + Nn() + ', réalisé compris' + (EX.ouverture ? ' (à zéro jusqu\'à la première requête ' + Nn() + ')' : '') + ' ; disponible = voté − engagé' + (GEN ? '' : ', comme la colonne « Disponible » de la requête')],
      ].concat(VALID() ? [['Validation', VALID().texte.charAt(0).toUpperCase() + VALID().texte.slice(1)]] : []).concat([['Traçabilité', 'Produit avec ' + APP.nom + ' v' + APP.version + ' le ' + new Date().toLocaleDateString('fr-FR') + ' ; fichier local, aucune donnée transmise']]);
    const u = C.ecrireXlsx([
      { nom: 'Synthèse', lignes: synth, gras, largeurs: [11, 15, 40, 8, 14, 14, 14, 14, 16, 16, 14, 16, 14] },
      { nom: 'Lignes', lignes: det, largeurs: [6, 14, 30, 60, 22, 8, 11, 8, 30].concat(Array(tete.length - 11).fill(14), [40, 40]) },
      { nom: 'Clés d\'imputation', lignes: cles, largeurs: [10, 6, 30, 50, 14, 9, 8, 11, 34, 9, 34, 8, 8].concat(Array(cles[0].length - 13).fill(14)) },
      { nom: 'Lisez-moi', lignes: lisez, largeurs: [16, 110] }], { titre: APP.nom + ' — ' + perim, auteur: APP.nom + ' v' + APP.version });
    const nom = (GEN ? 'budget-' + (slug(EX.collectivite) || 'collectivite') + '-' + (S.com === 'all' ? 'tout-le-budget' : slug(comNom(S.com))) : APP.id + '-' + (S.com === 'all' ? 'departement' : 'commission-' + S.com)) + '-' + new Date().toISOString().slice(0, 10) + '.xlsx';
    const blob = new Blob([u], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast('Fichier Excel enregistré dans vos téléchargements : ' + nom);
  }

  /* =====================================================================================================================
     RG-13 (refonte 1.9.0) : synthèse élus — une feuille A4 paysage recto verso par commission (ou carte), visuelle :
     un chiffre héros, la trajectoire, 3 messages à retenir, les thématiques en barres ; au verso ce qui bouge en barres
     divergentes. Peu de texte (« nos élus ne lisent plus »), lisible aussi en noir et blanc (valeurs écrites partout).
     ===================================================================================================================== */
  const SYF = (a, b) => b ? (a / b * 100) : null;
  const syPct = (a, b) => b ? (a / b * 100 > 0 ? '+' : '') + nf1.format(a / b * 100) + ' %' : '';
  const syChip = (d, base, sens) => !d ? '<span class="sy-chip flat">=</span>' : '<span class="sy-chip ' + ((sens === 'R' ? d < 0 : d > 0) ? 'up' : 'down') + '">' + (d > 0 ? '▲ ' : '▼ ') + Ms(d) + (base ? ' · ' + syPct(d, base) : '') + '</span>';
  function syCouleur() { const k = S.com === 'all' ? 0 : REG.commissions.findIndex(c => c.code === S.com) + 1; return 'var(--c' + Math.max(0, k) + ')'; }
  /* trajectoire : quatre points, échelle partant du plus bas, valeurs écrites au-dessus des points */
  function syTrajectoire(P) {
    const W = 470, H = 150, g = 34, d = 34, hb = 34, ht = 26;
    const proj = P.length && P[P.length - 1].v != null;   // le dernier point est une proposition (BP N+1, après DM) : segment en pointillé
    P = P.filter(p => p.v != null && p.v !== 0); if (P.length < 2) return '';   // un total nul (année non chargée) n'est pas un point
    const vs = P.map(p => p.v);
    const mn = Math.min(...vs), mx = Math.max(...vs), et = (mx - mn) || Math.abs(mx) * 0.1 || 1, bas = mn - et * 0.35;
    const x = i => g + i * (W - g - d) / (P.length - 1), y = v => ht + (H - ht - hb) * (1 - (v - bas) / (mx - bas || 1));
    let s = '<svg class="sy-traj" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Trajectoire"><line x1="' + g + '" x2="' + (W - d) + '" y1="' + (H - hb + 6) + '" y2="' + (H - hb + 6) + '" stroke="#d5dbe8"/>';
    const pts = P.map((p, i) => p.v == null ? null : [x(i), y(p.v)]);
    const pl = pts.filter(Boolean);
    for (let i = 0; i < pl.length - 1; i++) s += '<line x1="' + pl[i][0] + '" y1="' + pl[i][1] + '" x2="' + pl[i + 1][0] + '" y2="' + pl[i + 1][1] + '" stroke="var(--sy)" stroke-width="3"' + (proj && i === pl.length - 2 ? ' stroke-dasharray="6 5"' : '') + '/>';
    P.forEach((p, i) => {
      if (p.v == null) return;
      const der = proj && i === P.length - 1;
      s += '<circle cx="' + x(i) + '" cy="' + y(p.v) + '" r="' + (der ? 7 : 5) + '" fill="' + (der ? 'var(--sy)' : '#fff') + '" stroke="var(--sy)" stroke-width="3"/>' +
        '<text x="' + x(i) + '" y="' + (y(p.v) - 12) + '" text-anchor="middle" font-size="' + (der ? 15 : 13) + '" font-weight="700" fill="#15192b">' + esc(M(p.v)) + '</text>' +
        '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="12" fill="' + (der ? '#15192b' : '#5f6783') + '"' + (der ? ' font-weight="700"' : '') + '>' + esc(p.l) + '</text>';
    });
    return s + '</svg>';
  }
  /* barres horizontales des thématiques : barre = montant principal, trait = repère (année précédente), puce = évolution */
  function syBarres(T, maxi) {
    return '<div class="sy-bars' + (T.length <= 5 ? ' peu' : '') + '">' + T.map(t => {
      const w = maxi ? Math.max(1.5, t.v / maxi * 100) : 0, r = t.ref != null && maxi ? Math.min(100, t.ref / maxi * 100) : null, f = t.fill != null && t.v ? Math.min(100, t.fill / t.v * 100) : null;
      return '<div class="sy-bar"><div class="sy-bl">' + esc(t.l) + '</div><div class="sy-bt"><div class="sy-bv" style="width:' + w.toFixed(1) + '%">' + (f != null ? '<i style="width:' + f.toFixed(1) + '%"></i>' : '') + '</div>' + (r != null ? '<span class="sy-ref" style="left:' + r.toFixed(1) + '%"></span>' : '') + '</div>' +
        '<div class="sy-bn"><b>' + esc(M(t.v)) + '</b>' + (t.note || '') + '</div></div>';
    }).join('') + '</div>';
  }
  /* barres divergentes : baisses à gauche, hausses à droite, même échelle */
  function syDivergent(H, B, lib) {
    if (!H.length && !B.length) return '<p class="sy-rien">' + esc(lib[2]) + '</p>';
    const mx = Math.max(1, ...H.map(x => x.d), ...B.map(x => -x.d));
    const ligne = (x, cote) => '<div class="sy-dv ' + cote + '"><div class="sy-dl">' + esc(x.l) + (x.j ? '<small>' + esc(x.j) + '</small>' : '') + '</div><div class="sy-dt"><div class="sy-db" style="width:' + (Math.abs(x.d) / mx * 100).toFixed(1) + '%"></div></div><div class="sy-dn">' + esc(Ms(x.d)) + '</div></div>';
    return '<div class="sy-div"><div><h3 class="sy-h3 down">▼ ' + esc(lib[1]) + '</h3>' + (B.length ? B.map(x => ligne(x, 'g')).join('') : '<p class="sy-vide">aucune</p>') + '</div>' +
      '<div><h3 class="sy-h3 up">▲ ' + esc(lib[0]) + '</h3>' + (H.length ? H.map(x => ligne(x, 'd')).join('') : '<p class="sy-vide">aucune</p>') + '</div></div>';
  }
  /* annexe de l'année suivie quand il n'y a pas de DM : le détail par thématique (voté, engagé, consommé, disponible) */
  function syDetailTh(TH) {
    if (!TH.length) return '';
    const o = EX.ouverture, T = TH.slice(0, 9);
    return '<section class="sy-sec"><h2 class="sy-h2">Détail par thématique</h2><table class="sy-t"><thead><tr><th class="l"></th><th>Voté ' + Nn() + '</th>' + (o ? '' : '<th>Engagé</th><th>Consommé</th><th>Disponible</th><th>Consommé / voté</th>') + '</tr></thead><tbody>' +
      T.map(x => '<tr><td class="l">' + esc(x.x.t.lab) + '</td><td><b>' + E(x.a.vo) + '</b></td>' + (o ? '' : '<td>' + E(x.a.en) + '</td><td>' + E(x.a.re) + '</td><td>' + E(x.a.vo - x.a.en) + '</td><td>' + (x.a.vo ? nf0.format(x.a.re / x.a.vo * 100) + ' %' : '—') + '</td>') + '</tr>').join('') +
      (TH.length > 9 ? '<tr><td class="l" colspan="' + (o ? 2 : 6) + '"><small>+ ' + (TH.length - 9) + ' autre(s) thématique(s)</small></td></tr>' : '') + '</tbody></table></section>';
  }
  function syEntete(sur, titre, droite) {
    return '<header class="sy-hd"><div><div class="sy-sur">' + sur + '</div><h1>' + esc(titre) + '</h1></div><div class="sy-hr">' + droite + '</div></header>';
  }
  function syPied(txt, p) { return '<footer class="sy-pp"><span>' + txt + '</span><span>' + esc(GEN && EX.collectivite ? EX.collectivite : ORGA) + ' · ' + new Date().toLocaleDateString('fr-FR') + ' · ' + p + '/2</span></footer>'; }
  function syImprimer(html) {
    $('#synth').innerHTML = html; // nosec : synthèse construite avec esc()
    $('#synth').style.setProperty('--sy', syCouleur());
    document.body.classList.add('impr');
    const fin = () => { document.body.classList.remove('impr'); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    setTimeout(() => { try { window.print(); } catch (e) { } setTimeout(fin, 500); }, 50);
  }
  const syTitreCom = () => GEN ? comNom(S.com) : (REG.commissions.find(x => x.code === S.com) || {}).nom || '';
  const sySurCom = () => GEN ? 'Synthèse pour les élus' : 'Commission ' + esc(S.com);
  const syMax = arr => Math.max(0, ...arr);
  const AARB = GEN ? 'à saisir' : 'à arbitrer';

  /* préparation du BP N+1 */
  function imprimerSynthese() {
    if (S.com === 'all' || S.com === '?') { toast('Choisissez d\'abord une commission : la synthèse élus se fait par commission.'); return; }
    if (ANNEE_SUIVIE()) return imprimerSyntheseAnnee();
    const L = lignesCom(), A = C.agreger(L, entries), D = A.D, c = REG.commissions.find(x => x.code === S.com) || {};
    const sec = s => C.agreger(L.filter(l => l.sec === s), entries);
    const F = sec('fonctionnement'), I = sec('investissement');
    const TH = parTheme(L).map(x => ({ x, a: C.agreger(x.L, entries).D })).filter(o => o.a.bp || o.a.es || o.a.r1).sort((p, q) => (q.a.n ? q.a.es : q.a.bp) - (p.a.n ? p.a.es : p.a.bp));
    const mouv = L.map(l => { const s = C.saisieLigne(l, entries); return { l: l.nl, d: s.ed == null ? null : s.ed - l.m.D.bp }; }).filter(x => x.d);
    const H = mouv.filter(x => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 7), B = mouv.filter(x => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 7);
    const es = D.n ? D.es : null;
    const msg = [];
    if (es != null) msg.push('<b>' + M(es) + '</b> proposés au BP ' + Np() + (D.ecart != null ? ', soit <b>' + Ms(D.ecart) + '</b> (' + syPct(D.ecart, D.base) + ') par rapport au BP ' + Nn() : ''));
    if (es == null) msg.push('BP ' + Np() + ' : ' + AARB + ' dans l\'outil, ligne par ligne');
    if (H[0]) msg.push('Plus forte hausse : <b>' + esc(H[0].l) + '</b> (' + Ms(H[0].d) + ')');
    if (B[0]) msg.push('Plus forte baisse : <b>' + esc(B[0].l) + '</b> (' + Ms(B[0].d) + ')');
    if (I.D.n || I.D.bp) msg.push('Investissement : <b>' + M(I.D.n ? I.D.es : I.D.bp) + '</b>' + (I.D.ecart != null ? ' (' + syPct(I.D.ecart, I.D.base) + ')' : '') + ' · fonctionnement : <b>' + M(F.D.n ? F.D.es : F.D.bp) + '</b>');
    const T8 = TH.slice(0, 9), maxT = syMax(T8.map(o => Math.max(o.a.n ? o.a.es : 0, o.a.bp)));
    const parts = es ? [['Fonctionnement', F.D.n ? F.D.es : F.D.bp], ['Investissement', I.D.n ? I.D.es : I.D.bp]] : [];
    const tot = parts.reduce((a, p) => a + p[1], 0) || 1;
    const recto = '<div class="pg sy">' + syEntete(sySurCom() + ' · préparation du BP ' + Np(), syTitreCom(), '<span>Dépenses</span><span>données au ' + jour(EX.dateArrete) + '</span>') +
      '<section class="sy-hero"><div class="sy-big"><div class="sy-lab">' + (es != null ? 'BP ' + Np() + ' proposé' : 'BP ' + Nn()) + '</div><div class="sy-num">' + esc(M(es != null ? es : D.bp)) + '</div>' +
        (D.ecart != null ? syChip(D.ecart, D.base, 'D') : '<span class="sy-chip flat">BP ' + Np() + ' ' + AARB + '</span>') + '<div class="sy-ctx">' + (es != null ? 'contre ' + esc(M(D.bp)) + ' au BP ' + Nn() : 'voté ' + Nn() + ' : ' + esc(M(D.vo))) + '</div>' +
        (parts.length ? '<div class="sy-split">' + parts.map((p, i) => '<div style="flex:' + Math.max(1, p[1]) + '" class="' + (i ? 'inv' : 'fon') + '"></div>').join('') + '</div><div class="sy-splitl">' + parts.map(p => '<span>' + esc(p[0]) + ' <b>' + esc(M(p[1])) + '</b> · ' + nf0.format(p[1] / tot * 100) + ' %</span>').join('') + '</div>' : '') + '</div>' +
        '<div class="sy-trajw"><div class="sy-lab">Trajectoire des dépenses</div>' + syTrajectoire([{ l: 'Réalisé ' + N1(), v: D.r1 }, { l: 'BP ' + Nn(), v: D.bp }, { l: 'Voté ' + Nn(), v: D.vo }, { l: 'BP ' + Np(), v: es }]) + '</div>' +
        '<div class="sy-msg"><div class="sy-lab">À retenir</div><ul>' + msg.slice(0, 4).map(m => '<li>' + m + '</li>').join('') + '</ul></div></section>' +
      '<section class="sy-th"><h2 class="sy-h2">Par thématique <small>' + (es != null ? 'BP ' + Np() + ' proposé · trait : BP ' + Nn() : 'BP ' + Nn()) + '</small></h2>' +
        syBarres(T8.map(o => ({ l: o.x.t.lab, v: o.a.n ? o.a.es : o.a.bp, ref: o.a.bp, note: o.a.ecart != null ? syChip(o.a.ecart, o.a.base, 'D') : '<span class="sy-chip flat">' + AARB + '</span>' })), maxT) +
        (TH.length > 9 ? '<p class="sy-plus">+ ' + (TH.length - 9) + ' autre(s) thématique(s) : ' + esc(M(TH.slice(9).reduce((a, o) => a + (o.a.n ? o.a.es : o.a.bp), 0))) + '</p>' : '') + '</section>' +
      syPied('Produit avec ' + esc(APP.nom) + ' v' + esc(APP.version) + ' · évolutions du BP ' + Nn() + ' au BP ' + Np() + ' proposé, sur les lignes renseignées' + (VALID() ? ' · ' + esc(VALID().texte) : ''), 1) + '</div>';
    const ligneSec = (lib, a) => '<tr><td class="l">' + lib + '</td><td>' + E(a.D.bp) + '</td><td><b>' + (a.D.n ? E(a.D.es) : '—') + '</b></td><td>' + (a.D.ecart != null ? syChip(a.D.ecart, a.D.base, 'D') : '') + '</td><td>' + E(a.R.bp) + '</td><td><b>' + (a.R.n ? E(a.R.es) : '—') + '</b></td></tr>';
    const verso = '<div class="pg sy">' + syEntete(sySurCom() + ' · BP ' + Np(), 'Ce qui bouge', '<span>du BP ' + Nn() + ' au BP ' + Np() + ' proposé</span><span>ligne par ligne</span>') +
      syDivergent(H, B, ['Principales hausses', 'Principales baisses', 'Aucune évolution saisie ligne par ligne à ce jour.']) +
      '<section class="sy-sec"><h2 class="sy-h2">Par section</h2><table class="sy-t"><thead><tr><th class="l"></th><th>BP ' + Nn() + ' dépenses</th><th>BP ' + Np() + ' proposé</th><th>Évolution</th><th>BP ' + Nn() + ' recettes</th><th>BP ' + Np() + ' proposé</th></tr></thead><tbody>' +
        ligneSec('Fonctionnement', F) + ligneSec('Investissement', I) + ligneSec('<b>Total</b>', A) + '</tbody></table></section>' +
      syPied('Montants en euros · hausses et baisses : BP ' + Np() + ' proposé (avec les corrections saisies dans l\'outil) comparé au BP ' + Nn(), 2) + '</div>';
    syImprimer(recto + verso);
  }

  /* année suivie : exécution N et DM N */
  function imprimerSyntheseAnnee() {
    const L = lignesCom(), A = C.agreger(L, entries), D = A.D, av = AV(), o = EX.ouverture;
    const sec = s => C.agreger(L.filter(l => l.sec === s), entries);
    const F = sec('fonctionnement'), I = sec('investissement');
    const TH = parTheme(L).map(x => ({ x, a: C.agreger(x.L, entries).D })).filter(o2 => o2.a.vo || o2.a.r1 || o2.a.dm).sort((p, q) => q.a.vo - p.a.vo);
    const dms = L.map(l => ({ l: l.nl, d: C.saisieLigne(l, entries).dmd, j: (entries[l.id] || {}).dmn || '' })).filter(x => x.d);
    const H = dms.filter(x => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 6), B = dms.filter(x => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 6);
    const surv = o ? [] : L.filter(l => C.alerteSuivi(l.m.D, av, S.seuil)).sort((a, b) => (b.m.D.re - b.m.D.vo) - (a.m.D.re - a.m.D.vo));
    const tc = SYF(D.re, D.vo), te = SYF(D.en, D.vo);
    const msg = [];
    if (!o && tc != null) msg.push('<b>' + nf0.format(tc) + ' %</b> du voté consommé au ' + jour(EX.dateArrete) + (av != null ? ', pour <b>' + nf0.format(av * 100) + ' %</b> de l\'année écoulée' : ''));
    if (!o && te != null) msg.push('<b>' + nf0.format(te) + ' %</b> engagé · disponible <b>' + M(D.vo - D.en) + '</b>');
    msg.push(D.dm ? 'DM ' + Nn() + ' proposées : <b>' + Ms(D.dm) + '</b>' : 'Aucune DM ' + Nn() + ' saisie à ce jour');
    if (!o) msg.push(surv.length ? '<b>' + surv.length + ' ligne(s) à surveiller</b> (dépassement ou retard)' : 'Aucune ligne en dépassement ni en retard marqué');
    const T8 = TH.slice(0, 9), maxT = syMax(T8.map(x => Math.max(x.a.vo, x.a.re)));
    const jauge = o || tc == null ? '' : '<div class="sy-jauge"><div class="sy-jt"><div class="sy-jf" style="width:' + Math.min(100, tc).toFixed(1) + '%"></div>' + (av != null ? '<span class="sy-jm" style="left:' + Math.min(100, av * 100).toFixed(1) + '%"><em>année écoulée ' + nf0.format(av * 100) + ' %</em></span>' : '') + '</div><div class="sy-jl"><span>consommé <b>' + esc(M(D.re)) + '</b> · ' + nf0.format(tc) + ' %</span><span>engagé <b>' + esc(M(D.en)) + '</b></span></div></div>';
    const recto = '<div class="pg sy">' + syEntete(sySurCom() + ' · budget ' + Nn(), syTitreCom(), '<span>Dépenses</span><span>' + (o ? 'ouverture du budget' : 'exécution au ' + jour(EX.dateArrete)) + '</span>') +
      '<section class="sy-hero"><div class="sy-big"><div class="sy-lab">Voté ' + Nn() + '</div><div class="sy-num">' + esc(M(D.vo)) + '</div>' + (D.dm ? syChip(D.dm, D.vo, 'D').replace('</span>', ' de DM</span>') : '') +
        '<div class="sy-ctx">BP ' + Nn() + ' ' + esc(M(D.bp)) + ' · ' + esc(libR1()) + ' ' + esc(M(o ? D.vo1 : D.r1)) + '</div>' + jauge + '</div>' +
        '<div class="sy-trajw"><div class="sy-lab">Trajectoire des dépenses</div>' + syTrajectoire([{ l: o ? 'Voté ' + N1() : 'Réalisé ' + N1(), v: o ? D.vo1 : D.r1 }, { l: 'BP ' + Nn(), v: D.bp }, { l: 'Voté ' + Nn(), v: D.vo }, { l: 'Après DM', v: D.dm ? D.vo + D.dm : null }]) + '</div>' +
        '<div class="sy-msg"><div class="sy-lab">À retenir</div><ul>' + msg.slice(0, 4).map(m => '<li>' + m + '</li>').join('') + '</ul></div></section>' +
      '<section class="sy-th"><h2 class="sy-h2">Par thématique <small>barre : voté ' + Nn() + (o ? '' : ' · partie foncée : consommé') + '</small></h2>' +
        syBarres(T8.map(x => ({ l: x.x.t.lab, v: x.a.vo, fill: o ? null : x.a.re, note: o ? (x.a.dm ? syChip(x.a.dm, x.a.vo, 'D') : '') : '<span class="sy-chip flat">' + (x.a.vo ? nf0.format(x.a.re / x.a.vo * 100) + ' %' : '—') + '</span>' + (x.a.dm ? syChip(x.a.dm, 0, 'D') : '') })), maxT) +
        (TH.length > 9 ? '<p class="sy-plus">+ ' + (TH.length - 9) + ' autre(s) thématique(s)</p>' : '') + '</section>' +
      syPied('Produit avec ' + esc(APP.nom) + ' v' + esc(APP.version) + ' · ' + (o ? 'budget ouvert avant sa première requête' : (GEN ? 'données au ' : 'requête du ') + jour(EX.dateArrete)) + ' · DM : propositions saisies dans l\'outil', 1) + '</div>';
    const ligneSec = (lib, a) => '<tr><td class="l">' + lib + '</td><td>' + E(a.D.vo) + '</td><td>' + (o ? '—' : E(a.D.re)) + '</td><td>' + (a.D.dm ? syChip(a.D.dm, 0, 'D') : '—') + '</td><td>' + E(a.R.vo) + '</td><td>' + (a.R.dm ? syChip(a.R.dm, 0, 'R') : '—') + '</td></tr>';
    const verso = '<div class="pg sy">' + syEntete(sySurCom() + ' · budget ' + Nn(), 'Décisions modificatives et points d\'attention', '<span>besoins en plus ou en moins</span><span>par rapport au voté ' + Nn() + '</span>') +
      syDivergent(H, B, ['Besoins en plus', 'Crédits rendus', 'Aucune décision modificative ' + Nn() + ' saisie à ce jour.']) + (dms.length ? '' : syDetailTh(TH)) +
      '<div class="sy-bas">' + (surv.length ? '<section><h2 class="sy-h2">À surveiller</h2><ul class="sy-surv">' + surv.slice(0, 6).map(l => { const al = C.alerteSuivi(l.m.D, av, S.seuil); return '<li><span class="sy-tag ' + (al === 'dépassement' ? 'up' : 'flat') + '">' + esc(al) + '</span>' + esc(l.nl) + '<b>' + (l.m.D.vo ? nf0.format(l.m.D.re / l.m.D.vo * 100) + ' %' : esc(M(l.m.D.re))) + '</b></li>'; }).join('') + '</ul></section>' : '') +
        '<section class="sy-sec"><h2 class="sy-h2">Par section</h2><table class="sy-t"><thead><tr><th class="l"></th><th>Voté dép.</th><th>Consommé</th><th>DM dép.</th><th>Voté rec.</th><th>DM rec.</th></tr></thead><tbody>' + ligneSec('Fonctionnement', F) + ligneSec('Investissement', I) + ligneSec('<b>Total</b>', A) + '</tbody></table></section></div>' +
      syPied('Montants en euros · « à surveiller » : consommé au-delà du voté, ou en retard de plus de ' + S.seuil + ' points sur l\'année écoulée', 2) + '</div>';
    syImprimer(recto + verso);
  }

  /* ==========================================================================
     DÉMARRAGE
     ========================================================================== */
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('seance') && !document.querySelector('.tiroir')) { seance(false); rendre(); } });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('seance')) { document.body.classList.remove('seance'); if (EX) rendre(); } });
  function demarrer() {
    const ex = lire('extraction', null);
    // RG-31 : version de démonstration — la requête fictive est chargée d'office à la première ouverture
    if (PROFIL.demo && window.CB_DEMO && !(ex && ex.lignes && C.lectureAJour(ex))) { setTimeout(() => window.CB.importerTexte(CB_DEMO.csv, CB_DEMO.nom), 0); ecranAccueil(); finDemarrer(); return; }
    if (ex && ex.lignes && C.lectureAJour(ex)) charger(ex);
    else {
      ecranAccueil();
      if (ex && ex.lignes) $('#import-msg').innerHTML = '<div class="err" role="alert"><b>Déposez à nouveau votre requête' + (ex.dateArrete ? ' (données au ' + jour(ex.dateArrete) + ')' : '') + '.</b> Celle qui est mémorisée sur ce poste a été lue par une version précédente de l\'outil, qui écartait la catégorie « NR » : routes, collèges, fibre, électrification… Ses montants 2026 seraient incomplets face au BP 2027. Vos saisies et vos versions sont conservées.</div>'; // nosec : texte fixe, date formatée
    }
    finDemarrer();
  }
  function finDemarrer() {
    if (window.PriseEnMain) PriseEnMain.init(window.CB_TUTO ? window.CB_TUTO(APP) : {});
    // assistant local (questions sur l'outil, hors ligne) : fiches de l'année de l'outil
    if (window.Assistant && window.CB_FICHES) Assistant.init({ appli: APP.id, nom: APP.nom, fiches: CB_FICHES(PROFIL.annee || (EX && EX.N) || 2026, { generique: GEN }), chiffres: repondreChiffres, ns: NS,
      suggestions: GEN ? ['g-import', 'chiffres', 'g-xml', 'g-balance', 'sauver', 'recherche'] : ['chiffres', 'depot', 'sauver', 'rapports', 'rp-type', 'recherche'], contact: 'le référent de l\'outil (voir « ? Prise en main »)' });
  }
  window.CB = { rendre, etat: () => ({ S, n: LIG.length, ctrl: CTRL }), importerTexte: (t, nom) => { const ex = C.lireExtraction(t, nom); /* lecture : marquée par lireExtraction */ if (!ex.dateArrete) ex.dateArrete = new Date().toISOString().slice(0, 10); ecrire('extraction', Object.assign({}, ex, { ecartees: resumeEcartees(ex.ecartees) })); charger(Object.assign({}, ex, { ecartees: resumeEcartees(ex.ecartees) })); } };
  document.addEventListener('DOMContentLoaded', demarrer);
})();
