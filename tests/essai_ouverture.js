/* Essai navigateur minimal, à lancer sur CHAQUE outil fabriqué avant toute livraison : la page s'ouvre, l'écran
   s'affiche, aucune erreur JavaScript (première ouverture et réouverture avec les données mémorisées).
   Leçon de la 1.8.0 : une erreur au chargement donne une page blanche que les tests du cœur ne voient pas.
   Lancer : NODE_PATH=$(npm root -g) node tests/essai_ouverture.js dist/*.html */
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ko = 0;
  for (const f of process.argv.slice(2)) {
    const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept());
    await p.goto('file://' + path.resolve(f)); await p.waitForTimeout(2500);
    const t1 = await p.$eval('#app', e => e.innerText.trim().length).catch(() => 0);   // nosec : $eval de Playwright (lecture du texte de la page), pas un eval()
    await p.reload(); await p.waitForTimeout(2500);
    const t2 = await p.$eval('#app', e => e.innerText.trim().length).catch(() => 0);   // nosec : $eval de Playwright, pas un eval()
    const ok = !errs.length && t1 > 50 && t2 > 50; if (!ok) ko++;
    console.log(ok ? '✓' : '✗', path.basename(f), ok ? '' : JSON.stringify({ t1, t2, errs: errs.slice(0, 2) }));
    await ctx.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
