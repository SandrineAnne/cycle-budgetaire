/* ==========================================================================
   Un budget = une collectivité et une année. Règles RG-77 à RG-80 de SPEC.md : reconnaître le budget d'un fichier,
   garder le travail complet dans une feuille du classeur Excel, relire ce qui a été changé dans Excel, choisir l'année.
   Sans interface, sans réseau, sans stockage.
   ========================================================================== */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Dossiers = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /* ---------- RG-77 : le même budget, l'année d'après, ou un autre ---------- */
  function nomNet(t) {
    return (' ' + String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ')
      .replace(/ communaute de communes /, ' cc ').replace(/ communaute d agglo(?:meration)? /, ' ca ').replace(/ communaute urbaine /, ' cu ')
      .replace(/ budget (?:principal|general) /, ' ').replace(/ bp /, ' ').replace(/ (?:19|20)\d\d /g, ' ').replace(/ st /g, ' saint ').replace(/ ste /g, ' sainte ')
      .replace(/^ (?:commune|mairie|ville) (?:de la |de l |des |du |de |d )/, ' ').trim();
  }
  /* « meme » : même nom, même année ; « annee » : même nom, autre année ; « autre » : le reste (un budget annexe est un autre budget) */
  function relation(a, b) {
    const x = nomNet(a.collectivite), y = nomNet(b.collectivite);
    if (x !== y) return 'autre';
    return Number(a.N) === Number(b.N) ? 'meme' : 'annee';
  }

  /* ---------- RG-78 : le travail complet dans une feuille du classeur ---------- */
  const FEUILLE = 'Reprise', ENTETE = 'Ne pas modifier : cette feuille permet à l’outil de rouvrir le travail complet.', PAS = 30000;   // une cellule Excel s'arrête à 32 767 caractères
  const empreinte = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
  const versB64 = t => { const u = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const deB64 = b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new TextDecoder().decode(u); };
  function ecrireReprise(texte) {
    const b = versB64(texte), L = [[ENTETE], ['cycle-budgetaire-reprise', 'l' + b.length, 'e' + empreinte(b)]];
    for (let i = 0; i < b.length; i += PAS) L.push([b.slice(i, i + PAS)]);
    return L;
  }
  function lireReprise(feuilles) {
    const F = (feuilles || []).find(f => f.nom === FEUILLE && f.lignes.some(l => l && l[0] === 'cycle-budgetaire-reprise')); if (!F) return null;
    const i = F.lignes.findIndex(l => l && l[0] === 'cycle-budgetaire-reprise'), b = F.lignes.slice(i + 1).map(l => String(l && l[0] || '').trim()).join('');
    if ('l' + b.length !== F.lignes[i][1] || 'e' + empreinte(b) !== F.lignes[i][2]) throw new Error('La feuille « Reprise » de ce classeur a été modifiée : le travail ne peut pas être rouvert. Ouvrir une copie plus ancienne.');
    return deB64(b);
  }

  /* RG-78 : ce qui a été changé dans Excel. On compare la feuille « Lignes » du classeur à celle que l'outil écrirait
     aujourd'hui avec le même travail. Seules les colonnes jaunes sont reprises ; le reste est signalé. */
  const net = v => String(v == null ? '' : v).replace(/^'(?=[=+\-@])/, '').replace(/\r\n?/g, '\n').trim();
  function comparer(attendu, lu, jaunes, nombre) {
    const T = attendu[0].map(net), R = { changes: [], ignores: 0, inconnues: 0 }; if (!lu || !lu.length) return R;
    const E = (lu[0] || []).map(net), col = T.map(t => E.indexOf(t)), kC = T.indexOf('Clés'), kS = T.indexOf('Ligne');
    if (col[kC] < 0 || col[kS] < 0) return R;
    const cle = (l, c, s) => net(l[c]) + '|' + (/ \(recette\)$/.test(net(l[s])) ? 'R' : 'D');
    const M = new Map(attendu.slice(1).map(l => [cle(l, kC, kS), l]));
    for (const l of lu.slice(1)) {
      if (!l || !l.some(v => net(v) !== '')) continue;
      const a = M.get(cle(l, col[kC], col[kS])); if (!a) { R.inconnues++; continue; }
      T.forEach((t, j) => {
        if (col[j] < 0 || j === kC || j === kS) return;
        const j0 = jaunes.find(x => x.col === j), av = net(a[j]), ap = net(l[col[j]]);
        const num = v => { if (v === '') return null; const x = nombre(v); return isFinite(x) ? Math.round(x * 100) / 100 : NaN; };
        if (j0 && j0.texte) { if (av !== ap) R.changes.push({ cles: net(a[kC]), sens: cle(a, kC, kS).slice(-1), ligne: net(a[kS]), champ: j0.champ, titre: t, avant: av, apres: ap }); return; }
        if (typeof a[j] !== 'number' && !j0) return;                     // colonnes de texte : simple mise en forme, sans effet
        const x = num(av), y = num(ap); if (x === y || (x == null && y === 0) || (y == null && x === 0)) return;
        if (!j0) { R.ignores++; return; }
        if (Number.isNaN(y)) { R.ignores++; return; }
        R.changes.push({ cles: net(a[kC]), sens: cle(a, kC, kS).slice(-1), ligne: net(a[kS]), champ: j0.champ, titre: t, avant: x, apres: y });
      });
    }
    return R;
  }

  /* ---------- RG-80 : quel budget préparer aujourd'hui ? ----------
     Jusqu'à la date limite de vote, celui de l'année ; ensuite, celui de l'année d'après. */
  function anneeAPreparer(aujourdhui, limite) { const a = Number(aujourdhui.slice(0, 4)); return aujourdhui <= limite(a) ? a : a + 1; }

  /* ---------- RG-79 : rappeler d'enregistrer, sans harceler ---------- */
  const RAPPEL = { gestes: 8, minutes: 10, repos: 20 };
  function doitRappeler(e, t) {
    if (!e.n || !e.depuis) return false;
    if (e.tu && t < e.tu) return false;
    return e.n >= RAPPEL.gestes || t - e.depuis >= RAPPEL.minutes * 6e4;
  }
  return { nomNet, relation, FEUILLE, ecrireReprise, lireReprise, comparer, anneeAPreparer, doitRappeler, RAPPEL };
});
