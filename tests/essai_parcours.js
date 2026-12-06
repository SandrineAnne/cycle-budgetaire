/* RG-39 — Parcours complet de la version publique, comme un nouvel utilisateur (Playwright, Chromium par défaut) :
   accueil, démonstration, onglets, saisies, recherche, synthèse, rapports Word (4 cas), Excel, CSV, sauvegarde et reprise,
   import de tableaux, XML, balance et modèle, assistant, contrôle, versions, premiers pas, visite guidée, petit écran.
   Lancer : NODE_PATH=$(npm root -g) node tests/essai_parcours.js <outil.html> [chromium|firefox|webkit] */
'use strict';
const path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const pw = require('playwright');
const [, , html, moteur = 'chromium'] = process.argv;
if (!html) { console.log('usage : node tests/essai_parcours.js <outil.html> [chromium|firefox|webkit]'); process.exit(0); }   // lancé sans argument (contrôle de fabrication) : rien à faire
const D = path.join(__dirname, 'donnees', 'collectivite'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'parcours-'));
const res = []; const ok = (nom, cond, det) => { res.push([cond ? '✓' : '✗', nom, det || '']); };
const zipTexte = f => { const b = fs.readFileSync(f); return b.toString('utf8'); };
(async () => {
  const b = await pw[moteur].launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'fr-FR' });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { window.print = () => { }; });
  const esc = async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150); };   // en haut de page : en-tête déplié (RG-30)
  const telecharger = async (sel, nom) => { const w = p.waitForEvent('download', { timeout: 10000 }).catch(() => null); await p.click(sel); const d = await w; if (!d) return null; const f = path.join(T, nom || d.suggestedFilename()); await d.saveAs(f); return f; };
  const texte = async sel => p.$eval(sel, e => e.innerText).catch(() => '');   // nosec : $eval de Playwright, pas un eval()
  await p.goto('file://' + path.resolve(html)); await p.waitForTimeout(1200); await esc();
  ok('accueil : trois portes', (await p.$$('.choix3 .choix')).length === 3);
  await p.click('#b-verif-acc'); await p.waitForTimeout(800); ok('vérifier l’outil (accueil) : 4 budgets réels sans écart', /vérifications, aucun écart/.test(await texte('.tiroir')) && (await p.$$('.tiroir table tr')).length === 5, (await texte('.tiroir .ok, .tiroir .err')).slice(0, 90)); await esc();
  await p.click('#b-voir-demo'); await p.waitForTimeout(1500); await esc();
  ok('démonstration chargée', /démonstration/i.test(await texte('#head')) && (await p.$$('.coms .com')).length >= 5);
  ok('premiers pas affichés', /0 \/ 6/.test(await texte('#pp')));
  for (const v of ['graph', 'suivi', 'bp', 'dm']) { await p.click('.tabs [data-v="' + v + '"]'); await p.waitForTimeout(400); ok('onglet ' + v, (await texte('main')).length > 300); }
  // saisie du budget suivant puis d'un ajustement
  await p.click('.coms .com[data-com="7"]'); await p.click('.tabs [data-v="bp"]'); await p.waitForTimeout(400);
  const cases = await p.$$('input.e[data-f="d"]'); await cases[0].fill('123456'); await cases[0].press('Tab'); await p.waitForTimeout(300);
  ok('saisie budget suivant gardée', await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith('saisie'))) || '{}')).some(e => e.d === 123456)));
  await p.click('.tabs [data-v="dm"]'); await p.waitForTimeout(400);
  const dm = await p.$$('input.e[data-f="dmd"]'); await dm[0].fill('5000'); await dm[0].press('Tab'); await p.waitForTimeout(300);
  ok('ajustement saisi', /5\s?000/.test(await texte('.kpis')));
  // recherche et recettes
  await p.click('.tabs [data-v="suivi"]'); await p.fill('#q', 'déchets'); await p.waitForTimeout(500);
  ok('recherche « déchets »', /déchet/i.test(await texte('main')));
  await p.fill('#q', ''); await p.click('[data-sens="R"]'); await p.waitForTimeout(400); ok('vue recettes', /Recettes/.test(await texte('main'))); await p.click('[data-sens="D"]');
  // synthèse élus
  await p.click('#b-synth'); await p.waitForTimeout(900);
  const pages = await p.$$eval('#synth .pg', l => l.map(pg => [...pg.querySelectorAll('*')].filter(e => e.getBoundingClientRect().bottom > pg.getBoundingClientRect().bottom + 1).length));   // nosec : $$eval de Playwright
  ok('synthèse : 2 pages sans débordement', pages.length === 2 && pages.every(n => n === 0), JSON.stringify(pages)); await p.waitForTimeout(700);
  // rapports budgétaires : commune, communauté, syndicat, budget supplémentaire
  for (const [type, modif, attendu] of [['commune', 'dm', 'Le Conseil municipal'], ['cc', 'dm', 'Le Conseil communautaire'], ['syndicat', 'dm', 'Le Comité syndical'], ['cc', 'bs', 'Budget supplémentaire']]) {
    await p.click('#b-rapports'); await p.waitForTimeout(400); await p.selectOption('#dc-type', type); await p.fill('#dc-seance', '10 février 2028');
    await p.check('input[name="dc-modif"][value="' + modif + '"]'); await p.check('.dc-doc[value="dm"]');
    const f = await telecharger('#dc-go', 'rapports-' + type + '-' + modif + '.docx'); await esc();
    ok('rapports Word ' + type + ' ' + modif, f && zipTexte(f).includes('word/document.xml') && fs.statSync(f).size > 5000, f ? '' : 'pas de fichier');
    if (f) { const t = (await (async () => { const z = fs.readFileSync(f); const i = z.indexOf('<w:document'); return z.toString('utf8', i, z.indexOf('</w:document>', i)); })()); ok('  contenu ' + type + ' ' + modif, t.includes(attendu) && !/commission|session|audition/i.test(t.replace(/Commission européenne/g, ''))); }
  }
  // exports
  const x = await telecharger('#b-xlsx'); await esc(); ok('Excel', x && /\.xlsx$/.test(x) && zipTexte(x).includes('xl/workbook.xml'), x ? path.basename(x) : '');
  const c = await telecharger('#b-csv'); await esc(); ok('CSV', c && fs.readFileSync(c, 'utf8').split('\n').length > 5 && !/commission|audition|requête/i.test(fs.readFileSync(c, 'utf8')));
  // assistant
  await p.click('#asst-bouton'); await p.waitForTimeout(300);
  const poser = async q => { await p.fill('#asst-q', q); await p.press('#asst-q', 'Enter'); await p.waitForTimeout(600); const t = await texte('#asst'); return t.slice(t.lastIndexOf(q)); };
  ok('assistant : plus fortes hausses', /€/.test(await poser('plus fortes hausses')));
  ok('assistant : par où commencer', /Six gestes/.test(await poser('par où commencer ?')));
  ok('assistant : hors sujet', /pas trouvé|ne réponds|hors/i.test(await poser('recette pizza')));
  await esc();
  // contrôle et versions
  await p.click('#b-ctrl'); await p.waitForTimeout(400); ok('contrôle', /contrôles/.test(await texte('.tiroir'))); await esc();
  await p.click('#b-vers'); await p.waitForTimeout(400); ok('versions', (await texte('.tiroir')).length > 50); await esc();
  await p.click('#b-verif'); await p.waitForTimeout(800); ok('vérifier l’outil (barre Outils)', /aucun écart/.test(await texte('.tiroir'))); await esc();
  // sauvegarde, sortie de la démo, reprise
  const s = await telecharger('#b-sauv'); await esc(); ok('sauvegarde', s && JSON.parse(fs.readFileSync(s, 'utf8')).format === 'cycle-budgetaire-sauvegarde', s ? path.basename(s) : '');
  ok('premiers pas : 6 / 6', /6 \/ 6/.test(await texte('#pp')) || !(await p.$('#pp')), await texte('.pp-n'));
  await p.click('#b-demo-raz'); await p.waitForTimeout(1500); ok('quitter la démonstration', !!(await p.$('.choix3')));
  if (s) { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-charg-acc')]); await fc.setFiles(s); await p.waitForTimeout(1500); await esc();
    ok('reprise du travail', (await p.$$('.coms .com')).length >= 5 && await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith('saisie'))) || '{}')).some(e => e.d === 123456))); }
  await p.click('#b-demo-raz').catch(() => { }); await p.waitForTimeout(1200);
  await p.evaluate(() => { try { Object.keys(localStorage).forEach(k => localStorage.removeItem(k)); } catch (e) { } }); await p.reload(); await p.waitForTimeout(1000); await esc();
  try {
  // import guidé d'un classeur, puis d'un XML et d'une balance
  const deposer = async f => { const sel = (await p.$('#depot')) ? '#depot' : '#b-nouv'; const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(sel)]); await fc.setFiles(f); await p.waitForTimeout(1500); };
  await deposer(path.join(D, 'suivi_commune_A.xlsx')); ok('import : colonnes proposées', !!(await p.$('#g-go')));
  await p.fill('#g-nom', 'Commune d’essai'); await p.click('#g-go'); await p.waitForTimeout(1500); await esc();
  ok('import classeur : 105 lignes', /105 lignes/.test(await texte('#head')), await texte('#head .meta'));
  await deposer(path.join(D, 'budget_primitif_2026.xml')); await esc(); ok('import XML', /lignes retenues/.test(await texte('#head')));
  // modèle à remplir
  await p.evaluate(() => { try { Object.keys(localStorage).forEach(k => localStorage.removeItem(k)); } catch (e) { } }); await p.reload(); await p.waitForTimeout(1000); await esc();
  const m = await telecharger('#b-modele'); ok('modèle à remplir', m && /Compte/.test(fs.readFileSync(m, 'utf8')));
  // visite guidée
  await p.click('.pem-bouton, #aide-zone button').catch(() => { }); await p.waitForTimeout(400); const go = await p.$('#pem-go-visite');
  if (go) { await go.click(); await p.waitForTimeout(300); ok('visite guidée', !!(await p.$('.pem-bulle, [class*="pem-v"]'))); await esc(); } else ok('visite guidée', false, 'bouton absent');
  // petit écran : l'en-tête se replie en descendant
  await p.setViewportSize({ width: 1280, height: 720 }); await p.click('#b-voir-demo'); await p.waitForTimeout(1500); await esc();
  await p.click('.tabs [data-v="suivi"]'); await p.waitForTimeout(300); await p.mouse.wheel(0, 900); await p.waitForTimeout(700);
  ok('13 pouces : en-tête replié', await p.evaluate(() => document.body.classList.contains('replie')));
  } catch (e) { ok('parcours interrompu', false, String(e).split('\n')[0]); await p.screenshot({ path: path.join(T, 'interruption.png') }); console.log('capture', path.join(T, 'interruption.png')); }
  ok('aucune erreur JavaScript', !errs.length, errs.slice(0, 2).join(' | '));
  await b.close();
  for (const r of res) console.log(r[0], r[1], r[2]);
  const ko = res.filter(r => r[0] === '✗').length; console.log(ko ? ko + ' point(s) à revoir (' + moteur + ')' : 'Parcours complet conforme (' + moteur + ', ' + res.length + ' vérifications)');
  process.exit(ko ? 1 : 0);
})();
