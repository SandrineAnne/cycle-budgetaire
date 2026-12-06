/* ==========================================================================
   ASSISTANT LOCAL — module générique CD45
   Version du module : 1.0.0

   Un « chatbot » qui répond aux questions sur l'outil, entièrement hors ligne :
   il cherche la fiche la plus proche de la question dans une base de fiches
   écrites à la main (le guide de l'outil), et peut montrer l'endroit à l'écran
   (visite guidée à la bonne étape) ou ouvrir le bon bouton.

   Ce n'est pas une intelligence artificielle générative : aucun appel réseau,
   aucune donnée envoyée. La conversation disparaît à la fermeture de l'onglet ;
   seules les questions restées sans réponse et les avis 👍/👎 sont gardés sur
   le poste (pour améliorer les fiches), et peuvent être exportés ou effacés.
   Si l'application fournit conf.chiffres(question), l'assistant répond aussi
   sur les chiffres chargés (calcul fait par l'application, sur le poste).

   L'application fournit ses fiches : Assistant.init({ appli, nom, fiches, suggestions }).
   Fiche : { id, q: 'question type', mots: 'autres façons de le dire', r: 'réponse (HTML)',
             montrer: 'cible de la visite' | ouvrir: '#bouton' | guide: n° de chapitre }
   ========================================================================== */
(function (global) {
  'use strict';
  const MODULE = '2.1.0';

  /* ---------- moteur de recherche (pur, testé sous Node) ---------- */
  const VIDES = new Set(('a au aux avec ce ces cet cette comment dans de des du elle en est et etre faire fait il ils je j la le les leur lui ma me mes moi mon ne ni nous on ou où par pas peut peux plus pour puis qu que quel quelle quels quoi qui sa se ses si son sur ta te tes toi ton tu un une vos votre vous y c d l m n s t ca cela ici faut veux voudrais aimerais besoin savoir dois doit est-ce svp merci bonjour stp ai as avons avez ont suis es sont etait voir').split(' '));
  /* familles de mots : tout mot de la famille compte comme le premier */
  const FAMILLES = [
    'sauvegard enregistr garder conserv perdu perdre perte sauver backup',
    'charg recharg restaur recuper import reprendr',
    'chois chang pass aller selectionn bascul',
    'rapport word docx assemble',
    'recherch trouv cherch filtr mot',
    'commission comm',
    'requet extraction csv fichier bi',
    'graphiqu courb graph',
    'synthes elu impression imprim',
    'excel xlsx tableur',
    'consomm realis engag disponibl mandat',
    'dm modificativ ajust',
    'bp primitif prepar audition',
    'subvention adhesion convention avenant',
    'ap ae pluriannuel autoris engagement',
    'navigateur memoir localstorage cache',
    'poste ordinateur pc collegu transmettr envoyer partag',
    'jaune surlign stabilo',
    'fig bandeau entete defil scroll',
    'erreur bug marche plant probleme blanc',
    'version histori journal annul',
    'reglag regle parametr',
    'control verif ecart concordanc'
  ].map(f => f.split(' '));
  /* mots du domaine trop généraux pour suffire seuls à choisir une réponse (après racine et famille) */
  const GENERAUX = new Set(['recett', 'depens', 'budget', 'rapport', 'commission', 'fich', 'fiche', 'fichi', 'lign', 'chiffr', 'montant', 'document', 'travail', 'outil', 'question', 'aid', 'aide', 'pag', 'requet']);
  function sansAccent(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function racine(m) {
    if (m.length > 5) m = m.replace(/(ements|ement|ations|ation|ables|able|ions|eurs|euse|ees|ez|er|es|e|s)$/, '');
    else if (m.length > 3) m = m.replace(/(s|x)$/, '');
    return m;
  }
  // familles comparées aux racines des mots (« fichier » → « fichi ») ; tolérance d'une faute sur les mots longs
  let FAM = null;
  function famille(m) {
    if (!FAM) FAM = FAMILLES.map(f => ({ tete: f[0], cles: [...new Set(f.concat(f.map(racine)))] }));
    for (const f of FAM) for (const k of f.cles) if (m === k || (k.length >= 4 && m.startsWith(k))) return f.tete;
    if (m.length >= 7) for (const f of FAM) for (const k of f.cles) if (k.length >= 6 && distance(m, k, 1) <= 1) return f.tete;
    return m;
  }
  function mots(t) {
    return sansAccent(t).replace(/<[^>]+>/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ')
      .filter(m => m && !VIDES.has(m) && (m.length > 1 || /\d/.test(m))).map(m => famille(racine(m)));
  }
  /* distance d'édition avec inversion de deux lettres (fautes de frappe : « sauvgarder », « rapprots », « sauvegrader ») */
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let mini = Infinity;
      for (let j = 1; j <= b.length; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        mini = Math.min(mini, d[i][j]);
      }
      if (mini > max) return max + 1;
    }
    return d[a.length][b.length];
  }
  /* index : poids 3 pour la question type, 2 pour les autres façons de le dire, 1 pour la réponse */
  function indexer(fiches) {
    const df = new Map();
    const docs = fiches.map(f => {
      const p = new Map();
      const ajoute = (t, w) => mots(t).forEach(m => p.set(m, Math.max(p.get(m) || 0, w)));
      ajoute(f.r, 1); ajoute(f.mots, 2); ajoute(f.q, 3);
      for (const m of p.keys()) df.set(m, (df.get(m) || 0) + 1);
      return p;
    });
    const n = fiches.length;
    return { fiches, docs, vocab: [...df.keys()], idf: m => Math.log(1 + n / (df.get(m) || n)) };
  }
  /* meilleures fiches pour une question : [{ fiche, score }] triées ; vide si rien d'assez proche */
  /* un mot est « connu » s'il apparaît (tel quel, tronqué ou à une faute près) dans au moins une fiche */
  function connu(index, m) {
    if (index.idf && index.vocab.includes(m)) return true;
    return index.vocab.some(k => (m.length >= 4 && k.length >= 4 && (k.startsWith(m) || m.startsWith(k))) || (m.length >= 5 && k.length >= 5 && distance(m, k, m.length >= 10 ? 2 : 1) <= 1));
  }
  function chercher(index, question, seuil) {
    const qm = [...new Set(mots(question))];
    if (!qm.length) return [];
    /* question hors du domaine : « recette pizza », « rapport de stage », « budget vacances » — un mot inconnu de toutes
       les fiches, et pour le reste seulement des mots trop généraux pour décider seuls : on ne répond pas plutôt que de
       répondre à côté (les verbes courants inconnus, « voir », « revenir en arrière », ne gênent pas) */
    const inconnus = qm.filter(m => m.length >= 4 && !connu(index, m));
    if (inconnus.length && qm.filter(m => !inconnus.includes(m)).every(m => GENERAUX.has(m))) return [];
    const res = index.docs.map((p, i) => {
      let s = 0;
      for (const m of qm) {
        let w = (p.get(m) || 0) * index.idf(m);
        // mot tronqué (« tuto », « délib ») : on prend le mot de la fiche qui commence pareil, avec sa rareté à lui
        if (!w && m.length >= 4) for (const [k, v] of p) if (k.length >= 4 && (k.startsWith(m) || m.startsWith(k))) w = Math.max(w, v * 0.6 * index.idf(k));
        // faute de frappe : un caractère d'écart (deux à partir de 10 lettres), sur les mots d'au moins 5 lettres
        if (!w && m.length >= 5) { const mx = m.length >= 10 ? 2 : 1; for (const [k, v] of p) if (k.length >= 5 && distance(m, k, mx) <= mx) w = Math.max(w, v * 0.7 * index.idf(k)); }
        s += w;
      }
      return { fiche: index.fiches[i], score: s / Math.sqrt(qm.length) };
    }).filter(r => r.score >= (seuil == null ? 1.6 : seuil)).sort((a, b) => b.score - a.score);
    return res;
  }

  /* ---------- interface ---------- */
  let C = null, IDX = null, ouvert = false, histo = [], iHisto = -1;
  /* questions sans réponse et avis, gardés sur ce poste seulement (pour enrichir les fiches) */
  const CLE = () => (C.ns || '') + 'assistant-retours';
  function retours() { try { return JSON.parse(localStorage.getItem(CLE()) || '[]'); } catch (e) { return []; } }
  function noter(type, question, fiche) {
    try { const r = retours(); r.push({ type, q: String(question).slice(0, 200), fiche: fiche || '', le: new Date().toISOString().slice(0, 16) }); localStorage.setItem(CLE(), JSON.stringify(r.slice(-200))); } catch (e) { /* stockage indisponible : sans conséquence */ }
    majRetours();
  }
  function majRetours() {
    const z = document.getElementById('asst-ret'); if (!z) return;
    const n = retours().length; z.hidden = !n;
    z.querySelector('b').textContent = n;
  }
  function exporterRetours() {
    const r = retours(); if (!r.length) return;
    const lib = { sans: 'SANS RÉPONSE', non: 'RÉPONSE PAS UTILE', oui: 'utile' };
    const txt = 'Assistant de l\'outil « ' + (C.nom || '') + ' » — retours enregistrés sur ce poste\r\nÀ transmettre au référent pour compléter les fiches (src/assistant/fiches.js).\r\n\r\n' +
      r.map(x => x.le.replace('T', ' ') + '\t' + lib[x.type] + '\t' + x.q + (x.fiche ? '\t(fiche ' + x.fiche + ')' : '')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + txt], { type: 'text/plain;charset=utf-8' }));
    a.download = 'Questions_assistant_' + new Date().toISOString().slice(0, 10) + '.txt'; document.body.appendChild(a); a.click(); a.remove();
  }
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };   // nosec : texte fixe — appelé avec esc() ou les réponses des fiches écrites par le développeur, jamais une saisie brute

  function init(conf) {
    C = conf || {}; IDX = indexer(C.fiches || []);
    if (typeof document === 'undefined' || document.getElementById('asst-bouton')) return;
    const b = el('button', 'asst-bouton', '<span aria-hidden="true">💬</span><em>Une question ?</em>');
    b.id = 'asst-bouton'; b.type = 'button'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'asst');
    b.addEventListener('click', () => (ouvert ? fermer() : ouvrir()));
    b.title = 'Une question ? L\'assistant de l\'outil';
    document.body.appendChild(b);
    /* bouton grand en haut de page ; dès qu'on descend dans la page (on travaille dans les tableaux), pastille ronde
       discrète qui ne cache plus les colonnes ; même nom pour les lecteurs d'écran */
    b.setAttribute('aria-label', 'Une question ? Ouvrir l\'assistant');
    let att = false;
    const discret = () => { att = false; b.classList.toggle('discret', (window.scrollY || 0) > 120 && !ouvert); };
    window.addEventListener('scroll', () => { if (!att) { att = true; requestAnimationFrame(discret); } }, { passive: true });
  }
  function ouvrir() {
    let P = document.getElementById('asst');
    if (!P) {
      P = el('section', 'asst');
      P.id = 'asst'; P.setAttribute('role', 'dialog'); P.setAttribute('aria-label', 'Assistant de l\'outil');   // RG-28 : assistant local
      P.innerHTML = '<div class="asst-tete"><b>Assistant de l\'outil</b><button type="button" class="asst-x" aria-label="Fermer l\'assistant">×</button>' + // nosec : texte fixe
        '<div class="asst-sous">Répond à partir du guide et des chiffres chargés, sans connexion : rien ne quitte ce poste. Ce n\'est pas une IA générative.</div></div>' +
        '<div class="asst-fil" id="asst-fil" role="log" aria-live="polite"></div>' +
        '<div class="asst-sugg" id="asst-sugg" role="listbox" aria-label="Questions proches" hidden></div>' +
        '<form class="asst-saisie" id="asst-form"><label class="sr" for="asst-q">Votre question</label><input id="asst-q" type="text" autocomplete="off" aria-autocomplete="list" aria-controls="asst-sugg" placeholder="Ex. combien pour le tourisme ? · rapports en Word ?"><button type="submit" class="asst-env">Envoyer</button></form>' +
        '<div class="asst-ret" id="asst-ret" hidden><b>0</b> retour(s) gardé(s) sur ce poste · <button type="button" id="asst-ret-x">exporter</button> · <button type="button" id="asst-ret-e">effacer</button></div>';
      document.body.appendChild(P);
      P.querySelector('.asst-x').addEventListener('click', fermer);
      const inp = P.querySelector('#asst-q'), sg = P.querySelector('#asst-sugg');
      P.querySelector('#asst-form').addEventListener('submit', e => { e.preventDefault(); const t = inp.value.trim(); if (t) { inp.value = ''; sg.hidden = true; histo.push(t); iHisto = histo.length; poser(t); } });
      // suggestions pendant la frappe (3 fiches les plus proches) ; flèches haut/bas : questions déjà posées
      inp.addEventListener('input', () => {
        const t = inp.value.trim(); sg.innerHTML = ''; // nosec : vidage
        const r = t.length >= 3 ? chercher(IDX, t, 1).slice(0, 3) : [];
        r.forEach(x => { const b = el('button', 'asst-puce', esc(x.fiche.q)); b.type = 'button'; b.setAttribute('role', 'option'); b.addEventListener('click', () => { inp.value = ''; sg.hidden = true; poser(x.fiche.q, x.fiche); inp.focus(); }); sg.appendChild(b); });
        sg.hidden = !r.length;
      });
      inp.addEventListener('keydown', e => {
        if (e.key === 'ArrowUp' && histo.length && iHisto > 0) { e.preventDefault(); inp.value = histo[--iHisto]; }
        else if (e.key === 'ArrowDown' && iHisto < histo.length) { e.preventDefault(); iHisto++; inp.value = histo[iHisto] || ''; }
      });
      P.querySelector('#asst-ret-x').addEventListener('click', exporterRetours);
      P.querySelector('#asst-ret-e').addEventListener('click', () => { try { localStorage.removeItem(CLE()); } catch (e) { /* rien */ } majRetours(); });
      majRetours();
      P.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); fermer(); } });
      dire('Bonjour ! Posez votre question sur l\'outil avec vos mots, ou choisissez un sujet :', (C.suggestions || []).map(id => IDX.fiches.find(f => f.id === id)).filter(Boolean));
    }
    P.hidden = false; ouvert = true;
    document.getElementById('asst-bouton').setAttribute('aria-expanded', 'true');
    P.querySelector('#asst-q').focus();
  }
  function fermer() {
    const P = document.getElementById('asst'); if (P) P.hidden = true; ouvert = false;
    const b = document.getElementById('asst-bouton'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); }
  }
  function bulle(cls, html) {
    const fil = document.getElementById('asst-fil'), m = el('div', 'asst-m ' + cls, html);
    fil.appendChild(m); fil.scrollTop = fil.scrollHeight; return m;
  }
  function puces(m, fiches, titre) {
    if (!fiches.length) return;
    const z = el('div', 'asst-puces', titre ? '<span>' + esc(titre) + '</span>' : '');
    fiches.forEach(f => { const b = el('button', 'asst-puce', esc(f.q)); b.type = 'button'; b.addEventListener('click', () => poser(f.q, f)); z.appendChild(b); });
    m.appendChild(z);
  }
  function dire(texte, sugg) { const m = bulle('asst-bot', '<p>' + esc(texte) + '</p>'); puces(m, sugg || []); }
  function poser(question, fiche) {
    bulle('asst-moi', esc(question));
    if (!fiche && !mots(question).length) { dire('Posez-moi une question sur l\'outil, avec vos mots, ou choisissez un sujet :', (C.suggestions || []).map(id => IDX.fiches.find(f => f.id === id)).filter(Boolean)); return; }
    // questions sur les chiffres : calculées par l'application sur les données chargées
    if (!fiche && typeof C.chiffres === 'function') {
      let rc = null; try { rc = C.chiffres(question); } catch (e) { rc = { html: '<p>Je n\'ai pas pu faire ce calcul.</p>' }; }
      // réponse chiffrée « faible » (aucune ligne trouvée pour les mots) : une fiche d'aide qui colle passe avant
      // … sauf si aucun des mots cherchés n'est connu des fiches non plus (« combien de recettes pizza ») : on dit qu'aucune ligne ne correspond
      if (rc && rc.faible && (rc.sujet || []).some(w => mots(w).some(m => connu(IDX, m))) && chercher(IDX, question).length) rc = null;
      if (rc) {
        const m = bulle('asst-bot asst-chiffres', rc.html);   // nosec : HTML construit par l'application avec esc()
        (rc.actions || []).forEach(a => action(m, a.libelle, () => { fermer(); a.fn(); }));
        avis(m, question, 'chiffres');
        return;
      }
    }
    const res = fiche ? [{ fiche }] : chercher(IDX, question);
    // aucune fiche : la question nomme peut-être une ligne du budget (« électricité », « piscine »)
    if (!res.length && !fiche && typeof C.chiffres === 'function') {
      let rf = null; try { rf = C.chiffres(question, { force: true }); } catch (e) { rf = null; }
      if (rf && !rf.faible) {
        const m = bulle('asst-bot asst-chiffres', rf.html);   // nosec : HTML construit par l'application avec esc()
        (rf.actions || []).forEach(x => action(m, x.libelle, () => { fermer(); x.fn(); }));
        avis(m, question, 'chiffres');
        return;
      }
    }
    if (!res.length) {
      noter('sans', question);
      const m = bulle('asst-bot', '<p>Je n\'ai pas trouvé de réponse à cette question dans le guide. Essayez avec d\'autres mots (par exemple « sauvegarder », « rapport », « commission »), ou :</p>');
      puces(m, (C.suggestions || []).slice(0, 4).map(id => IDX.fiches.find(f => f.id === id)).filter(Boolean));
      if (global.PriseEnMain) action(m, 'Ouvrir le guide complet', () => global.PriseEnMain.ouvrirGuide(0));
      if (C.contact) m.appendChild(el('p', 'asst-pied', 'Sinon : ' + esc(C.contact) + '.'));
      return;
    }
    const f = res[0].fiche, m = bulle('asst-bot', '<div class="asst-r">' + f.r + '</div>');   // nosec : réponses écrites par le développeur
    if (f.montrer && global.PriseEnMain) action(m, 'Me montrer à l\'écran', () => { fermer(); global.PriseEnMain.lancerVisite(f.montrer); });
    if (f.ouvrir && document.querySelector(f.ouvrir)) action(m, f.libelleOuvrir || 'Ouvrir', () => { fermer(); document.querySelector(f.ouvrir).click(); });
    if (f.guide != null && global.PriseEnMain) action(m, 'Lire le chapitre du guide', () => { fermer(); global.PriseEnMain.ouvrirGuide(f.guide); });
    if (!fiche) avis(m, question, f.id);
    const aussi = res.slice(1, 3).filter(r => r.score >= res[0].score * 0.6).map(r => r.fiche);
    puces(m, aussi.length ? aussi : (f.voir || []).map(id => IDX.fiches.find(x => x.id === id)).filter(Boolean), 'Voir aussi :');
  }
  /* « Cette réponse vous aide ? » : un clic, gardé sur le poste pour améliorer les fiches */
  function avis(m, question, id) {
    const z = el('div', 'asst-avis', '<span>Utile ?</span>');
    [['oui', '👍', 'Réponse utile'], ['non', '👎', 'Réponse pas utile']].forEach(([t, ic, lab]) => {
      const b = el('button', '', ic); b.type = 'button'; b.setAttribute('aria-label', lab);
      b.addEventListener('click', () => { noter(t, question, id); z.innerHTML = t === 'oui' ? '<span>Merci !</span>' : '<span>Merci, la question est notée pour améliorer les réponses. Essayez d\'autres mots, ou le guide.</span>'; });   // nosec : texte fixe
      z.appendChild(b);
    });
    m.appendChild(z);
  }
  function action(m, libelle, fn) { const b = el('button', 'asst-act', esc(libelle)); b.type = 'button'; b.addEventListener('click', fn); m.appendChild(b); }

  const API = { init, ouvrir, fermer, chercher, indexer, mots, module: MODULE };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (global) global.Assistant = API;
})(typeof window !== 'undefined' ? window : globalThis);
