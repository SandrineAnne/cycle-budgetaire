/* ==========================================================================
   Le budget en clair — règles de calcul des écrans « Où en est-on ? », « Peut-on dépenser ? », « Avant le vote »
   Sans interface, sans réseau, sans stockage. Montants en centimes entiers. Règles RG-60 à RG-69 de SPEC.md.
   ========================================================================== */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Clair = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const sa = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase().replace(/[’']/g, ' ');
  const F = 'fonctionnement', I = 'investissement';
  const CENT = 100;

  /* RG-60 : utilisé = le plus grand de l'engagé et du réalisé. Un fichier sans colonne « Engagé » ne fait donc pas croire
     que tout est disponible, et un mandat sans engagement préalable compte quand même. */
  const utilise = m => Math.max(m.en || 0, m.re || 0);
  const reste = m => (m.vo || 0) - utilise(m);

  /* RG-61 : fin d'année probable, en dépense de fonctionnement.
     Les comptes payés au fil de l'année (énergie, fournitures, entretien, salaires…) sont prolongés au rythme constaté.
     Les autres (subventions, contributions, assurances, taxes, intérêts…) tombent en une ou deux fois : on les suppose
     dépensés en entier, par prudence. Avant la fin mars, aucun rythme n'est prolongé : tout le voté est supposé dépensé. */
  const AU_FIL = /^(604|606|611|613|614|615|6156|62[2568]|633|64)/;
  const RYTHME_MIN = 0.24;
  const auFil = l => AU_FIL.test(String(l.ac || ''));
  function probable(l, av) {
    const m = l.m.D, u = utilise(m);
    if (av == null) return null;
    if (l.sec === I) return u;
    if (av >= RYTHME_MIN && auFil(l)) return Math.max(u, Math.round((m.re || 0) / av));
    return Math.max(u, m.vo || 0);
  }

  const nom = (l, s) => s === 'R' && l.nlR || l.acL || l.nl;                                      // libellé du fichier, sans le libellé du compte ajouté derrière

  /* RG-62 : les crédits se votent par chapitre (CGCT, art. L1612-28) : c'est donc au chapitre que le budget tient ou non. */
  function chapitres(lignes, sec, sens, av) {
    const S = sens || 'D', T = new Map();
    for (const l of lignes) {
      if (l.sec !== sec) continue;
      const m = l.m[S]; if (!m.vo && !m.en && !m.re && !m.bp) continue;
      const k = l.pol || '?';
      if (!T.has(k)) T.set(k, { code: k, nom: l.polL || 'Chapitre ' + k, sec, vo: 0, en: 0, re: 0, u: 0, pb: av == null ? null : 0, lignes: [] });
      const c = T.get(k); c.vo += m.vo; c.en += m.en; c.re += m.re; c.u += utilise(m); c.lignes.push(l);
      if (av != null) c.pb += S === 'D' ? probable(l, av) : utilise(m);
    }
    for (const c of T.values()) { c.reste = c.vo - c.u; c.part = c.vo ? c.reste / c.vo : (c.u ? -1 : 0); c.marge = c.pb == null ? null : c.vo - c.pb; }
    return [...T.values()].sort((a, b) => b.vo - a.vo);
  }
  const SEUIL_TENSION = 500 * CENT;                                   // en dessous de 500 €, un écart de projection ne dit rien
  function etatChapitre(c) {
    if (c.u > c.vo + 50) return 'depasse';
    if (c.marge != null && c.marge < -Math.max(SEUIL_TENSION, c.vo * 0.01)) return 'tension';
    return 'ok';
  }

  /* RG-63 : le point à date */
  function point(lignes, av) {
    const som = (L, S, f) => L.reduce((a, l) => a + f(l.m[S], l), 0);
    const fo = lignes.filter(l => l.sec === F), inv = lignes.filter(l => l.sec === I);
    const bloc = L => { const vo = som(L, 'D', m => m.vo), en = som(L, 'D', m => m.en), re = som(L, 'D', m => m.re), u = som(L, 'D', m => utilise(m));
      return { vo, en, re, u, reste: vo - u, pb: av == null ? null : som(L, 'D', (m, l) => (m.vo || m.en || m.re) ? probable(l, av) : 0) }; };
    const P = { av, F: bloc(fo), I: bloc(inv) };
    P.F.marge = P.F.pb == null ? null : P.F.vo - P.F.pb;
    P.FR = { vo: som(fo, 'R', m => m.vo), re: som(fo, 'R', m => utilise(m)) };
    P.IR = { vo: som(inv, 'R', m => m.vo), re: som(inv, 'R', m => utilise(m)) };
    P.chapF = chapitres(lignes, F, 'D', av); P.chapI = chapitres(lignes, I, 'D', av);
    P.execution = P.F.u > 0 || P.I.u > 0 || P.FR.re > 0;
    P.budget = P.F.vo > 0 || P.I.vo > 0 || P.FR.vo > 0;
    P.depasses = P.chapF.concat(P.chapI).filter(c => etatChapitre(c) === 'depasse');
    P.tensions = P.chapF.filter(c => etatChapitre(c) === 'tension');
    P.reponse = !P.budget ? 'vide' : !P.execution || av == null ? 'sans-execution' : P.depasses.length ? 'depasse' : P.F.marge < -Math.max(SEUIL_TENSION, P.F.vo * 0.01) ? 'non' : P.tensions.length ? 'tension' : 'oui';
    return P;
  }

  /* RG-64 : ce qui demande attention, du plus grave au moins grave */
  function attention(lignes, av) {
    const A = [], P = point(lignes, av); if (!P.execution || av == null) return A;
    for (const c of P.depasses) A.push({ g: 3, type: 'chapitre-depasse', sec: c.sec, chap: c.code, nom: c.nom, montant: c.u - c.vo, lignes: c.lignes.map(l => l.id) });
    for (const c of P.tensions) A.push({ g: 2, type: 'chapitre-tension', sec: c.sec, chap: c.code, nom: c.nom, montant: -c.marge, pb: c.pb, vo: c.vo, lignes: c.lignes.map(l => l.id) });
    const dep = new Set(P.depasses.map(c => c.sec + c.code));
    const Ld = lignes.filter(l => utilise(l.m.D) > l.m.D.vo + 50 && !dep.has(l.sec + l.pol)).sort((a, b) => reste(a.m.D) - reste(b.m.D));
    if (Ld.length) A.push({ g: 1, type: 'lignes-depassees', n: Ld.length, montant: Ld.reduce((a, l) => a - reste(l.m.D), 0), exemples: Ld.slice(0, 3).map(nom), lignes: Ld.map(l => l.id) });
    // recettes : 30 points de retard sur le calendrier, et au moins 2 % des recettes de la section
    for (const sec of [F, I]) {
      const L = lignes.filter(l => l.sec === sec && l.m.R.vo > 0), tot = L.reduce((a, l) => a + l.m.R.vo, 0);
      const R = L.filter(l => utilise(l.m.R) < l.m.R.vo * (av - 0.3) && l.m.R.vo >= tot * 0.02 && !/^16/.test(l.ac)).sort((a, b) => (b.m.R.vo - b.m.R.re) - (a.m.R.vo - a.m.R.re));
      if (R.length) A.push({ g: sec === F ? 2 : 1, type: 'recettes-retard', sec, n: R.length, montant: R.reduce((a, l) => a + l.m.R.vo - utilise(l.m.R), 0), exemples: R.slice(0, 3).map(l => nom(l, 'R')), lignes: R.map(l => l.id) });
    }
    if (av > 0.5) {
      const D = lignes.filter(l => l.sec === I && l.m.D.vo >= 1000 * CENT && !utilise(l.m.D) && !/^(16|020)/.test(l.pol)).sort((a, b) => b.m.D.vo - a.m.D.vo);
      if (D.length) A.push({ g: 1, type: 'projets-dormants', n: D.length, montant: D.reduce((a, l) => a + l.m.D.vo, 0), exemples: D.slice(0, 3).map(nom), lignes: D.map(l => l.id) });
    }
    return A.sort((a, b) => b.g - a.g || b.montant - a.montant);
  }

  /* RG-65 : comprendre une dépense écrite avec des mots ordinaires. Aucune IA : un montant, des mots, des comptes M57. */
  const NB = '\\d{1,3}(?:[ .\\u00a0\\u202f]\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?';
  const val = s => { const t = String(s).replace(/[ \u00a0\u202f]/g, ''); return Number(/\.\d{3}(\D|$)/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(',', '.')); };
  const ECHELLE = u => /^m(?:€|eur|illion)/.test(u) ? 1e6 : /^(?:k|mill?e|millier)/.test(u) ? 1e3 : 1;
  function lireMontant(phrase) {
    const t = ' ' + String(phrase || '').toLowerCase().replace(/[\u00a0\u202f]/g, ' ') + ' ';
    const prix = new RegExp('(' + NB + ')\\s*(k ?€|k ?euros?|m ?€|millions?(?: d.euros?)?|milliers?(?: d.euros?)?|mille(?: euros?)?|€|euros?|eur\\b)', 'g');
    const L = [...t.matchAll(prix)].map(m => ({ v: val(m[1]) * ECHELLE(m[2].replace(/ /g, '')), i: m.index }));
    if (L.length) {
      const p = L[L.length - 1], q = /(?:^|\D)(\d{1,3})\s+[a-zà-ÿ][^\d€]{1,40}?\s(?:à|a)\s*$/.exec(t.slice(0, p.i));   // « 3 ordinateurs à 800 € »
      if (q && +q[1] > 1) return { montant: Math.round(+q[1] * p.v * CENT), quantite: +q[1], unitaire: Math.round(p.v * CENT) };
      return { montant: Math.round(L.reduce((a, x) => Math.max(a, x.v), 0) * CENT) };
    }
    // sans unité : le plus grand nombre d'au moins 50, s'il ne compte pas autre chose que des euros ni ne désigne une année
    const N = [...t.matchAll(new RegExp('(?<![\\d.,])(' + NB + ')(?!\\s*(?:%|m2|m²|m\\b|km|ans?\\b|mois|jours?|heures?|h\\b|kg|litres?|personnes?|enfants?|places?|habitants?|\\d))', 'g'))].map(m => val(m[1])).filter(v => v >= 50 && !(v >= 1990 && v <= 2050));
    return N.length ? { montant: Math.round(Math.max(...N) * CENT) } : { montant: null };
  }
  /* mots → comptes probables : [mots], comptes de fonctionnement, comptes d'investissement. Libellés vérifiés dans le plan M57. */
  const LEXIQUE = [
    [['chaudiere', 'chauffage', 'radiateur', 'pompe a chaleur', 'climatisation', 'ventilation'], ['615221', '61558', '6156'], ['2135', '2131', '2313']],
    [['fioul', 'granule', 'pellet', 'combustible', 'bois de chauffage', 'gaz'], ['60621', '60612'], []],
    [['electricite', 'courant', 'edf', 'energie'], ['60612'], ['21534']],
    [['eau', 'assainissement'], ['60611'], ['21531', '21532']],
    [['essence', 'gazole', 'gasoil', 'diesel', 'carburant'], ['60622'], []],
    [['toit', 'toiture', 'couverture', 'charpente', 'gouttiere', 'fuite', 'facade', 'fenetre', 'menuiserie', 'isolation', 'porte', 'peinture', 'plomberie', 'electricien', 'plombier'], ['615221', '61522'], ['2131', '2135', '2313']],
    [['voirie', 'route', 'chaussee', 'trottoir', 'nid de poule', 'enrobe', 'goudron', 'rue', 'chemin', 'bitume', 'fosse'], ['615231', '60633'], ['2151', '2152', '2315']],
    [['panneau', 'signalisation', 'marquage'], ['60633', '615231'], ['2152']],
    [['lampadaire', 'eclairage', 'ampoule', 'luminaire'], ['615232', '61523', '60612', '60632'], ['21534', '21538', '2315']],
    [['ordinateur', 'informatique', 'imprimante', 'ecran', 'tablette', 'serveur', 'portable'], ['6156', '60632'], ['2183']],
    [['logiciel', 'licence', 'abonnement', 'site internet'], ['6156', '651', '65811', '65818'], ['2051']],
    [['photocopieur', 'copieur', 'location'], ['6135', '6156'], ['2183', '2188']],
    [['mobilier', 'bureau', 'chaise', 'table', 'armoire', 'meuble'], ['60632'], ['2184']],
    [['papier', 'cartouche', 'fourniture de bureau', 'enveloppe', 'stylo'], ['6064'], []],
    [['cahier', 'scolaire', 'classe'], ['6067'], ['21841', '21831']],
    [['livre', 'bibliotheque', 'mediatheque', 'dvd'], ['6065'], ['2188']],
    [['repas', 'cantine', 'traiteur', 'alimentation', 'denree', 'gouter'], ['60623', '611', '6042'], ['2188']],
    [['menage', 'nettoyage', 'produit d entretien', 'desinfectant'], ['60631', '6283'], ['2188']],
    [['tondeuse', 'debroussailleuse', 'outil', 'outillage', 'perceuse', 'echelle'], ['60632', '61558'], ['2158', '21578']],
    [['camion', 'voiture', 'vehicule', 'tracteur', 'utilitaire', 'fourgon', 'pneu', 'garage', 'vidange', 'embrayage'], ['61551', '60632'], ['2182', '21571']],
    [['arbre', 'elagage', 'fleur', 'plantation', 'espace vert', 'pelouse', 'haie'], ['61521', '6068', '60632'], ['2121', '2128']],
    [['aire de jeux', 'jeu', 'balancoire', 'city stade', 'terrain de sport'], ['61558', '61521'], ['2128', '2188', '2312']],
    [['cimetiere', 'columbarium', 'caveau', 'tombe'], ['61521', '615221'], ['2116', '21316']],
    [['etude', 'diagnostic', 'maitrise d oeuvre', 'architecte', 'geometre'], ['617', '6226', '622'], ['2031']],
    [['avocat', 'notaire', 'huissier', 'contentieux', 'proces'], ['6227', '6226'], []],
    [['formation', 'stage'], ['6184'], []],
    [['assurance', 'sinistre'], ['616'], []],
    [['timbre', 'courrier', 'affranchissement', 'poste'], ['6261'], []],
    [['telephone', 'telephonie', 'internet', 'fibre', 'mobile'], ['6262'], ['2185']],
    [['fete', 'feu d artifice', 'ceremonie', 'voeux', 'gerbe', 'noel', 'bal', 'concert', 'spectacle'], ['6232', '611', '6234'], []],
    [['bulletin', 'affiche', 'impression', 'imprimeur', 'plaquette'], ['6236', '6237'], []],
    [['annonce', 'publicite', 'avis de marche'], ['6231'], ['2033']],
    [['subvention', 'association', 'club'], ['6574', '65748', '657'], ['204']],
    [['deplacement', 'train', 'mission', 'hotel'], ['6251', '625'], []],
    [['car', 'bus', 'transport'], ['6245', '6247', '624'], []],
    [['remplacement', 'saisonnier', 'renfort', 'agent', 'vacataire', 'interim', 'salaire'], ['6413', '6411', '621', '64'], []],
    [['vetement', 'chaussure', 'gant', 'epi', 'casque'], ['60636'], []],
    [['extincteur', 'incendie', 'defibrillateur', 'alarme'], ['6156', '61558', '60632'], ['21568', '2188']],
    [['terrain', 'parcelle', 'acquisition'], [], ['211']],
    [['emprunt', 'pret', 'interet'], ['66111', '661'], ['1641', '16']]
  ];
  const LIEUX = [[['ecole', 'maternelle', 'primaire', 'classe', 'instituteur'], ['21', '20', '28']], [['cantine', 'periscolaire', 'garderie'], ['28']], [['mairie', 'secretariat'], ['02', '03']],
    [['eglise', 'patrimoine', 'monument'], ['31', '30']], [['gymnase', 'stade', 'piscine', 'vestiaire', 'sport'], ['32']], [['bibliotheque', 'mediatheque', 'musee'], ['31']], [['creche', 'enfance'], ['42']],
    [['route', 'voirie', 'rue', 'trottoir', 'chemin'], ['84']], [['eclairage', 'lampadaire', 'espace vert'], ['51']], [['cimetiere'], ['025']], [['salle des fetes', 'fete', 'ceremonie'], ['023', '33', '31']], [['dechet', 'poubelle'], ['72']]];
  const ENTRETIEN = ['repar', 'entret', 'nettoy', 'debouch', 'depann', 'elag', 'mainten', 'revision', 'vidang', 'louer', 'location', 'fuite', 'reboucher', 'controle'];
  const ACHAT = ['achet', 'achat', 'rempla', 'refaire', 'refection', 'renov', 'construi', 'construction', 'install', 'amenag', 'neuf', 'neuve', 'nouveau', 'nouvelle', 'creer', 'creation', 'acquer', 'changer'];
  const contient = (t, mot) => new RegExp('(^|[^a-z])' + mot.replace(/ /g, '\\s+(?:de\\s+|a\\s+|d\\s+)?') + '(?:s|x|es)?([^a-z]|$)').test(t);
  const VIDES = new Set('pour dans avec sans une des les aux sur par son ses est qui que nous faut faire faut-il avant apres cette notre votre euros environ ttc'.split(' '));
  function comprendre(phrase, lignes) {
    const t = sa(phrase), M = lireMontant(phrase), mots = [], fo = [], inv = [], lieux = [];
    for (const [m, a, b] of LEXIQUE) { const w = m.find(x => contient(t, x)); if (w) { mots.push(w); fo.push(...a); inv.push(...b); } }
    for (const [m, f] of LIEUX) { const w = m.find(x => contient(t, x)); if (w) lieux.push([w, f]); }
    const ent = ENTRETIEN.some(r => new RegExp('(^|[^a-z])' + r).test(t)), ach = ACHAT.some(r => new RegExp('(^|[^a-z])' + r).test(t));
    const nature = ent && !ach ? 'entretien' : ach && !ent ? 'achat' : null;
    const libres = t.replace(/[^a-z ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !VIDES.has(w)).map(w => w.length > 4 ? w.replace(/(es|s|x)$/, '') : w);
    const N = [];
    for (const l of lignes || []) {
      const m = l.m.D; if (!m.vo && !m.en && !m.re) continue;
      const cpt = String(l.ac || ''), fct = String((l.cles && l.cles[0] || '').split('|')[4] || ''), txt = sa([l.nl, l.acL, l.svc, l.nat].join(' '));
      let s = 0, lien = false;
      const rang = L => { const i = L.findIndex(c => cpt.startsWith(c) || (c.length > cpt.length && c.startsWith(cpt) && cpt.length >= 3)); return i < 0 ? 0 : 6 - Math.min(3, i); };
      const rf = rang(fo), ri = rang(inv);
      if (rf || ri) { s += Math.max(rf, ri); lien = true; }
      const nb = libres.filter(w => txt.includes(w)).length; if (nb) { s += nb * 3; lien = true; }
      if (!lien) continue;
      if (lieux.length) s += lieux.some(([, f]) => f.some(p => fct.startsWith(p))) ? 4 : 0;
      if (nature === 'entretien') s += l.sec === F ? 3 : -3; if (nature === 'achat') s += l.sec === I ? 3 : -1;
      N.push({ id: l.id, s });
    }
    N.sort((a, b) => b.s - a.s);
    return { montant: M.montant, quantite: M.quantite, unitaire: M.unitaire, mots: [...new Set(mots.concat(lieux.map(x => x[0])))], nature, lignes: N.filter(x => x.s >= Math.max(3, N[0].s - 6)).slice(0, 5) };
  }

  /* RG-66 : peut-on dépenser ? Les dépenses déjà notées dans l'outil (pas encore dans le fichier) comptent.
     Ordre des solutions : la ligne, puis son chapitre, puis un virement entre chapitres (si le conseil l'a délégué,
     au plus 7,5 % des dépenses réelles de la section, jamais les dépenses de personnel), puis une décision modificative. */
  function peutOnDepenser(montant, id, lignes, o) {
    o = o || {};
    const l = lignes.find(x => x.id === id); if (!l || !(montant > 0)) return null;
    const notees = o.notees || [], surLigne = x => notees.filter(n => n.id === x.id).reduce((a, n) => a + n.montant, 0);
    const R = x => reste(x.m.D) - surLigne(x);
    const memeChap = lignes.filter(x => x.sec === l.sec && x.pol === l.pol), section = lignes.filter(x => x.sec === l.sec);
    const dl = R(l), dc = memeChap.reduce((a, x) => a + R(x), 0);
    const parChap = new Map(); for (const x of section) parChap.set(x.pol, (parChap.get(x.pol) || 0) + R(x));
    const PERSO = '012', DETTE = '16';
    const autres = [...parChap].filter(([k, v]) => k !== l.pol && k !== PERSO && k !== DETTE && v > 0).reduce((a, [, v]) => a + v, 0);
    const plafond = Math.floor(section.reduce((a, x) => a + (x.m.D.vo || 0), 0) * 0.075);
    const manqueC = Math.max(0, montant - Math.max(0, dc));
    const mc = memeChap.reduce((a, x) => a + (o.av == null ? 0 : probable(x, o.av) - utilise(x.m.D)), 0);   // ce que la fin d'année devrait encore prendre
    const r = { ligne: l.id, chap: l.pol, chapNom: l.polL, sec: l.sec, montant, resteLigne: dl, resteChapitre: dc, resteAutres: autres, plafondVirement: plafond, manqueChapitre: dc >= montant ? 0 : montant - dc, noteLigne: surLigne(l), avenir: Math.max(0, mc) };
    if (dl >= montant) r.reponse = 'ligne';
    else if (dc >= montant) r.reponse = 'chapitre';
    else if (l.pol !== PERSO && r.manqueChapitre <= plafond && r.manqueChapitre <= autres && o.virements !== 'non') r.reponse = 'virement';
    else r.reponse = 'ajustement';
    r.aPrevoir = (r.reponse === 'ligne' || r.reponse === 'chapitre') && l.sec === F && r.avenir > 0 && dc - montant < r.avenir ? r.avenir - (dc - montant) : 0;
    r.manque = manqueC;
    return r;
  }

  /* RG-67 : avant le vote du budget (CGCT, art. L1612-1) — investissement : au plus le quart des crédits ouverts l'année
     d'avant, hors remboursement de la dette (16) et hors restes à réaliser repris ; arrondi à l'euro inférieur. */
  function avantVote(lignes, rar) {
    rar = rar || {};
    const C = chapitres(lignes, I, 'D', null).filter(c => c.vo > 0 && !/^(16|001|040|041|020)$/.test(c.code)).map(c => {
      const r = Math.min(c.vo, Math.max(0, Math.round(rar[c.code] || 0))), base = c.vo - r;
      return { code: c.code, nom: c.nom, vo: c.vo, rar: r, base, quart: Math.floor(base / 400) * 100 };
    });
    const T = k => C.reduce((a, c) => a + c[k], 0);
    return { chapitres: C, total: { vo: T('vo'), rar: T('rar'), base: T('base'), quart: T('quart') },
      dette: lignes.filter(l => l.sec === I && /^16/.test(l.pol)).reduce((a, l) => a + l.m.D.vo, 0), fonctionnement: lignes.filter(l => l.sec === F).reduce((a, l) => a + l.m.D.vo, 0) };
  }

  /* RG-68 : restes à réaliser d'investissement (CGCT, art. R1612-52) : dépenses engagées non mandatées ; pour les
     recettes, l'outil ne sait pas si elles sont certaines : il propose, la personne coche. */
  function restesARealiser(lignes) {
    const L = lignes.filter(l => l.sec === I);
    return { depenses: L.map(l => ({ id: l.id, nl: nom(l), ac: l.ac, chap: l.pol, montant: l.m.D.en - l.m.D.re })).filter(x => x.montant > 50).sort((a, b) => b.montant - a.montant),
      recettes: L.map(l => ({ id: l.id, nl: nom(l, 'R'), ac: l.ac, chap: l.pol, montant: l.m.R.vo - l.m.R.re })).filter(x => x.montant > 50).sort((a, b) => b.montant - a.montant) };
  }

  /* RG-69 : les dates du budget de l'exercice N. Calcul en jours entiers (UTC) : aucun effet du changement d'heure. */
  const J = 864e5, iso = d => new Date(d).toISOString().slice(0, 10), utc = s => { const [a, m, j] = s.split('-').map(Number); return Date.UTC(a, m - 1, j); };
  const RENOUVELLEMENT = n => (n - 2026) % 6 === 0;                   // conseils municipaux et communautaires : 2026, 2032…
  const limiteVote = N => N + (RENOUVELLEMENT(N) ? '-04-30' : '-04-15');
  function dates(N, o) {
    o = o || {}; const lim = limiteVote(N), D = [];
    const p = (d, quoi, ref, plus) => D.push(Object.assign({ date: d, quoi, ref }, plus || {}));
    p((N - 1) + '-12-31', 'Dernier jour pour modifier le budget ' + (N - 1), 'L1612-11');
    p(N + '-01-21', 'Dernier jour pour ajuster les crédits de fonctionnement ' + (N - 1) + ' et régler ce qui était engagé au 31 décembre', 'L1612-11');
    p(N + '-01-31', 'Fin des mandats liés à cet ajustement', 'L1612-11');
    if (o.vote && /^\d{4}-\d\d-\d\d$/.test(o.vote)) {
      const v = utc(o.vote);
      if (o.dob) p(iso(v - 70 * J), 'Le débat d’orientation peut se tenir à partir de ce jour (dix semaines avant le vote)', 'L1612-26', { calcule: true });
      p(iso(v - 12 * J), 'Le projet de budget est envoyé aux élus, au plus tard', 'L1612-26', { calcule: true });
      p(o.vote, 'Vote du budget ' + N, 'L1612-2', { vote: true });
    }
    p(lim, 'Le budget ' + N + ' doit être adopté avant cette date', 'L1612-2', { limite: true });
    p(N + '-06-30', 'Dernier jour pour voter le compte financier unique ' + (N - 1), 'L1612-12');
    return D.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }
  function agenda(D, nom) {
    const e = t => String(t).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cycle budgetaire//FR'].concat(D.flatMap(d => ['BEGIN:VEVENT', 'UID:' + d.date + '-' + sa(d.quoi).replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '@cycle-budgetaire', 'DTSTAMP:' + d.date.replace(/-/g, '') + 'T000000Z',
      'DTSTART;VALUE=DATE:' + d.date.replace(/-/g, ''), 'SUMMARY:' + e(d.quoi) + (nom ? ' (' + e(nom) + ')' : ''), 'DESCRIPTION:' + e('CGCT, art. ' + d.ref), 'END:VEVENT'])).concat('END:VCALENDAR').join('\r\n');
  }

  return { utilise, reste, auFil, probable, chapitres, etatChapitre, point, attention, lireMontant, comprendre, peutOnDepenser, avantVote, restesARealiser, dates, limiteVote, agenda, nom, LEXIQUE, sa };
});
