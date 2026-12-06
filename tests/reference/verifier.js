#!/usr/bin/env node
/* Test de non-régression sur des budgets réels (balances DGFiP publiques), à rejouer en une minute.

   node tests/reference/verifier.js                  vérifie le fichier de l'outil (index.html, à défaut src/coeur/coeur.js)
   node tests/reference/verifier.js mon-outil.html   vérifie VOTRE fichier, même modifié

   Chaque balance de tests/reference/balances est importée par le code de calcul du fichier vérifié ; le réalisé obtenu,
   chapitre par chapitre et par section, doit être identique au centime aux résultats attendus (attendus.json), calculés
   hors de l'outil et recoupés avec les agrégats publiés par l'OFGL (voir README.md). Ce script ne dépend d'aucun paquet. */
'use strict';
const fs = require('fs'), path = require('path');
const ICI = __dirname, RACINE = path.resolve(ICI, '..', '..');

function chargerCoeur(f) {
  const txt = fs.readFileSync(f, 'utf8');
  if (/\.js$/i.test(f)) { const m = { exports: {} }; new Function('module', 'exports', 'self', txt)(m, m.exports, undefined); return m.exports; }   // nosec : exécute le code de calcul de l'outil à vérifier, lu sur ce poste (c'est l'objet du test)
  const i = txt.indexOf('/* COEUR-DEBUT'), j = txt.indexOf('/* COEUR-FIN */');
  if (i < 0 || j < 0) throw new Error('Repères COEUR-DEBUT / COEUR-FIN introuvables dans ' + f + ' : ce fichier ne contient pas le code de calcul attendu.');
  const m = { exports: {} }; new Function('module', 'exports', 'self', txt.slice(i, j))(m, m.exports, undefined);   // nosec : idem, le cœur extrait du fichier HTML vérifié
  return m.exports;
}
const cible = process.argv[2] ? path.resolve(process.argv[2])
  : [path.join(RACINE, 'index.html'), path.join(RACINE, 'src/coeur/coeur.js')].find(f => fs.existsSync(f));
let C; try { C = chargerCoeur(cible); } catch (e) { console.error('Impossible de vérifier : ' + e.message); process.exit(2); }
const REF = JSON.parse(fs.readFileSync(path.join(ICI, 'attendus.json'), 'utf8'));
const t0 = Date.now(), e2 = v => (Math.round(v * 100) / 100).toFixed(2);
let ko = 0, verifs = 0;
console.log('Fichier vérifié : ' + path.relative(process.cwd(), cible) + '\n');
for (const cas of REF.cas) {
  const ex = C.importerBalance(C.lireCSV(fs.readFileSync(path.join(ICI, cas.fichier), 'utf8')), {});
  const par = {}, tot = {}, cpt = {};
  for (const l of ex.lignes) {
    cpt[l.sens + '|' + l.pol + '|' + l.ac] = (cpt[l.sens + '|' + l.pol + '|' + l.ac] || 0) + l.re;
    par[l.sens + '|' + l.pol] = (par[l.sens + '|' + l.pol] || 0) + l.re;
    tot[l.sec + '|' + l.sens] = (tot[l.sec + '|' + l.sens] || 0) + l.re;
  }
  const ecarts = [];
  const comparer = (quoi, obtenu, attendu) => { verifs++; if (Math.abs((obtenu || 0) - attendu) > 0.005) ecarts.push(quoi + ' : obtenu ' + e2(obtenu || 0) + ', attendu ' + e2(attendu)); };
  comparer('exercice', ex.N, cas.exercice);
  verifs++; const nomen = ex.balance && ex.balance.nomenclature;   // l'instruction (M14, M57, M57A…) change les chapitres : elle doit être lue
  if (nomen !== cas.nomenclature) ecarts.push('nomenclature : lue ' + (nomen || 'aucune') + ', attendue ' + cas.nomenclature);
  for (const k of new Set([...Object.keys(par), ...Object.keys(cas.par_chapitre)])) {
    const [s, ch] = k.split('|'); comparer((s === 'D' ? 'dépenses' : 'recettes') + ', chapitre ' + ch, par[k], +(cas.par_chapitre[k] || 0));
  }
  if (cas.par_compte) for (const k of new Set([...Object.keys(cpt), ...Object.keys(cas.par_compte)])) {   // balances d'essai : chaque compte, chaque côté
    const [s, ch, c] = k.split('|'); comparer('compte ' + c + ' (' + (s === 'D' ? 'dépense' : 'recette') + ', chapitre ' + ch + ')', cpt[k], +(cas.par_compte[k] || 0));
  }
  for (const k of Object.keys(cas.totaux)) { const [sec, s] = k.split('|'); comparer('total ' + sec + ' ' + (s === 'D' ? 'dépenses' : 'recettes'), tot[k], +cas.totaux[k]); }
  ko += ecarts.length;
  console.log((ecarts.length ? '✗ ' : '✓ ') + cas.collectivite + ' (' + cas.type + ' — ' + cas.nomenclature + ', exercice ' + cas.exercice + ') : '
    + Object.keys(cas.par_chapitre).length + ' chapitres' + (cas.par_compte ? ', ' + Object.keys(cas.par_compte).length + ' comptes' : '') + ' et 4 totaux ' + (ecarts.length ? '— ' + ecarts.length + ' écart(s)' : 'identiques au centime'));
  ecarts.slice(0, 10).forEach(e => console.log('    ' + e));
}
console.log('\n' + (ko ? 'ÉCHEC : ' + ko + ' écart(s) sur ' + verifs + ' vérifications.' : 'CONFORME : ' + verifs + ' vérifications, aucun écart') + ' (' + (Date.now() - t0) + ' ms)');
process.exit(ko ? 1 : 0);
