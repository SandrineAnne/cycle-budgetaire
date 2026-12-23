/* RG-39 — Parcours complet, comme un nouvel utilisateur (Playwright) : recherche d'une collectivité et comptes officiels,
   exemple inventé, dépense en mots ordinaires, avant le vote, documents Word, Excel, CSV, agenda, sauvegarde et reprise,
   import de tableaux, XML et modèle, copie hors ligne, situations, assistant, contrôle, versions, visite guidée, téléphone.
   Lancer : NODE_PATH=$(npm root -g) node tests/essai_parcours.js <outil.html> [chromium|firefox|webkit] */
'use strict';
const path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const pw = require('playwright');
const [, , html, moteur = 'chromium'] = process.argv;
if (!html) { console.log('usage : node tests/essai_parcours.js <outil.html> [chromium|firefox|webkit]'); process.exit(0); }   // lancé sans argument (contrôle de fabrication) : rien à faire
const D = path.join(__dirname, 'donnees', 'collectivite'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'parcours-'));
const res = []; const ok = (nom, cond, det) => { res.push([cond ? '✓' : '✗', nom, cond ? '' : det || '']); };
const xmlWord = f => { const z = fs.readFileSync(f), i = z.indexOf('<w:document'); return z.toString('utf8', i, z.indexOf('</w:document>', i)); };
(async () => {
  const b = await pw[moteur].launch(process.env.NAVIGATEUR ? { executablePath: process.env.NAVIGATEUR } : {});
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true, locale: 'fr-FR' });
  let p = await ctx.newPage(); const errs = [];
  const suivre = q => { q.on('pageerror', e => errs.push(String(e))); q.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); q.on('dialog', d => d.accept()); q.on('request', r => { if (/^https?:/.test(r.url())) errs.push('appel réseau : ' + r.url()); }); return q; };
  suivre(p); await ctx.addInitScript(() => { window.print = () => { }; });
  const esc = async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100); };
  const prendre = async (sel, nom) => { const w = p.waitForEvent('download', { timeout: 10000 }).catch(() => null); await p.click(sel); const d = await w; if (!d) return null; const f = path.join(T, nom || d.suggestedFilename()); await d.saveAs(f); return f; };
  const texte = async sel => p.$eval(sel, e => e.innerText).catch(() => '');   // nosec : $eval de Playwright, pas un eval()
  const aller = async v => { if (!(await p.$('.head [data-v="' + v + '"]'))) await p.click('.questions [data-v="dm"]'); await p.click('.head [data-v="' + v + '"]'); await p.waitForTimeout(450); };
  const plus = async id => { await p.evaluate(() => window.scrollTo(0, 0)); await p.click('.menu summary'); await p.click(id); };
  const vider = async () => { await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } }); await p.reload(); await p.waitForTimeout(1200); };
  try {
    await p.goto('file://' + path.resolve(html)); await p.waitForTimeout(1500);
    ok('entrée : la question, la recherche, quatre gestes', /tient-il/.test(await texte('#t-acc')) && (await p.$$('.mer-b')).length === 4);
    // comptes officiels
    await p.fill('#c-coll', 'tigy'); await p.waitForTimeout(600); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForSelector('.head .coll-n', { timeout: 9000 }); await p.waitForTimeout(400);
    ok('comptes officiels de Tigy', /Tigy/.test(await texte('#app')) && /308/.test(await texte('#app')), (await texte('#app')).slice(0, 200));
    const copie = await (async () => { await p.click('.menu summary'); return prendre('#b-copie', 'copie.html'); })(); ok('copie hors ligne', copie && fs.statSync(copie).size > 2e6);
    await p.click('#r-preparer'); await p.waitForTimeout(700); ok('préparer le budget sans fichier', (await p.$$('input.e')).length > 20, (await texte('#app')).slice(0, 150));
    const [fcT] = await Promise.all([p.waitForEvent('filechooser'), plus('#b-nouv')]); await fcT.setFiles(path.join(D, 'suivi_commune_A.xlsx')); await p.waitForSelector('#g-go', { timeout: 15000 }).catch(() => { }); ok('fichier ouvert après la collectivité', !!(await p.$('#g-go'))); await esc();
    if (copie) { const p1 = p; p = suivre(await ctx.newPage()); await p.goto('file://' + copie); await p.waitForTimeout(1500); if (await p.$('#c-coll')) { await p.fill('#c-coll', 'tigy'); await p.waitForTimeout(600); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500); } ok('la copie hors ligne contient les comptes', /Tigy/.test(await texte('body')) && !/introuvable|en ligne/.test(await texte('#import-msg'))); await p.close(); p = p1; }
    await vider();
    // exemple inventé
    await p.click('#b-voir-demo'); await p.waitForTimeout(900);
    ok('exemple : une réponse en une phrase', /le budget/i.test(await texte('#app h2')) && /Exemple inventé/.test(await texte('#head')), await texte('#app h2'));
    await aller('depenser'); await p.fill('#d-t', 'réparer la chaudière de l’école, 4 500 €'); await p.press('#d-t', 'Enter'); await p.waitForTimeout(500);
    ok('dépense : ligne trouvée, réponse par le chapitre', /grâce au chapitre/.test(await texte('#app')), (await texte('#app')).slice(0, 200));
    await p.click('#d-noter'); await p.waitForTimeout(500); ok('dépense notée', /4\s?500/.test(await texte('#app')));
    await p.fill('#d-t', 'un camion à 900 000 €'); await p.press('#d-t', 'Enter'); await p.waitForTimeout(500); ok('dépense impossible : décision modificative', /modificative|ajust/i.test(await texte('#app')));
    for (const v of ['fleuve', 'suivi', 'dm', 'bp', 'avant', 'graph', 'documents']) { await aller(v); ok('écran ' + v, (await texte('#app')).length > 300 && !/undefined|NaN/.test(await texte('#app')), 'texte court, « undefined » ou « NaN »'); }
    // le fleuve du budget et le mode conseil
    await aller('fleuve'); const fl = await texte('#app'); ok('fleuve : la phrase et les cinq étapes', /Sur 100 € reçus/.test(fl.replace(/\u00a0/g, ' ')) && (await p.$$('.titre-fl')).length === 5 && (await p.$$('.courant')).length > 12, fl.slice(0, 160));
    const largeurs = () => p.evaluate(() => [...document.querySelectorAll('.courant')].map(g => g.dataset.k + g.querySelector('text:last-of-type').textContent).join('|')), av1 = await largeurs();
    await p.focus('[data-k="FD|012"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); ok('fleuve : un courant s’ouvre au clavier', /Personnel titulaire/.test(await texte('#fl-cote')));
    await p.focus('#fl-cote input[type=range]'); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); ok('fleuve : « et si » répond', /de moins/.test(await texte('#fl-dit')) && await largeurs() !== av1, await texte('#fl-dit')); await p.click('#fl-raz'); await p.waitForTimeout(200); ok('fleuve : retour au budget', await largeurs() === av1);
    for (const m of ['es', 're', 'r1']) { await p.click('[data-mes=' + m + ']'); await p.waitForTimeout(200); const x = await texte('#app'); ok('fleuve : ' + m, (await p.$$('.courant')).length > 8 && !/undefined|NaN/.test(x)); } await p.click('[data-unite=cent]'); await p.click('[data-mes=vo]'); await p.waitForTimeout(200);
    const img = await prendre('#fl-img', 'fleuve.png'); ok('fleuve : image', img && fs.statSync(img).size > 60000, img && fs.statSync(img).size + ' octets');
    await p.click('#fl-conseil'); await p.waitForTimeout(500); const nS = (await p.$$('[data-sc]')).length, vus = []; for (let i = 0; i < nS; i++) { vus.push(await texte('#conseil h2')); if (i < nS - 1) await p.keyboard.press(i % 2 ? 'PageDown' : 'ArrowRight'); await p.waitForTimeout(150); }
    ok('mode conseil : une phrase différente par scène', nS >= 7 && new Set(vus).size === nS && !/undefined|NaN/.test(vus.join()), vus.join(' / ').slice(0, 300)); await p.focus('#conseil input[type=range]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150); ok('mode conseil : le curseur répond, la scène reste', /Il resterait/.test(await texte('#conseil h2')), await texte('#conseil h2'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(400); if (await p.$('#conseil')) await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('mode conseil : Échap rend la main', !(await p.$('#conseil')) && !(await p.$('[inert]')));
    // un dossier par conseil
    for (const [k, m] of [['ajuster', /Rapport au conseil[\s\S]*Décision modificative/], ['orienter', /PREND ACTE/], ['quart', /Autorisation d’engager/], ['voter', /Le budget primitif[\s\S]*Taux des impôts[\s\S]*Mouvements de crédits/], ['comptes', /Compte financier unique[\s\S]*Affectation du résultat[\s\S]*restes à réaliser/]]) {
      await aller('documents'); await p.click('[data-dossier=' + k + ']'); await p.waitForTimeout(200); if (k === 'comptes') { await p.fill('#dr-resF', '61 250,40'); await p.fill('#dr-soldeI', '-10 000'); await p.waitForTimeout(100); ok('affectation proposée à l’écran', /93\s?250/.test(await texte('#dr-dit')) && /3\s?850/.test(await texte('#dr-dit')) || /1068/.test(await texte('#dr-dit')), await texte('#dr-dit')); }
      const f = await prendre('#dc-go', k + '.docx'), x = f && xmlWord(f).replace(/<[^>]+>/g, ''); ok('dossier ' + k, f && m.test(x) && !/undefined|NaN/.test(x)); await esc(); }
    await aller('avant'); const q = await prendre('#a-quart', 'quart.docx'); ok('délibération du quart', q && /L1612-1|L\. ?1612-1/.test(xmlWord(q)) && /69\s?125/.test(xmlWord(q)));
    const r = await prendre('#a-rar', 'rar.docx'); ok('état des restes à réaliser', r && /87\s?100/.test(xmlWord(r)));
    await p.fill('#a-vote', '2028-03-20'); await p.press('#a-vote', 'Tab'); await p.waitForTimeout(400); const ics = await prendre('#a-ics', 'dates.ics'); ok('agenda', ics && /20280320/.test(fs.readFileSync(ics, 'utf8')) && /20280415/.test(fs.readFileSync(ics, 'utf8')));
    // saisies
    await aller('bp'); await p.click('.titre [data-sens="D"], [data-sens="D"]'); await p.waitForTimeout(200); const c0 = await p.$$('input.e[data-f="d"]'); await c0[0].fill('123456'); await c0[0].press('Tab'); await p.waitForTimeout(300);
    const garde = v => p.evaluate(x => Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith('saisie'))) || '{}')).some(e => e.d === x), v);   // nosec : evaluate de Playwright
    ok('saisie du budget suivant gardée', await garde(123456));
    await aller('dm'); const dm = await p.$$('input.e[data-f="dmd"]'); await dm[0].fill('5000'); await dm[0].press('Tab'); await p.waitForTimeout(300); ok('ajustement saisi', /5\s?000/.test(await texte('.kpis')));
    await aller('suivi'); await p.fill('#q', 'école'); await p.waitForTimeout(500); ok('recherche « école »', /école/i.test(await texte('main'))); await p.fill('#q', ''); await p.click('[data-sens="R"]'); await p.waitForTimeout(300); ok('recettes', /Recettes/.test(await texte('main'))); await p.click('[data-sens="D"]');
    // documents
    await aller('documents'); await p.click('#b-synth'); await p.waitForTimeout(900);
    const pages = await p.$$eval('#synth .pg', l => l.map(pg => [...pg.querySelectorAll('*')].filter(e => e.getBoundingClientRect().bottom > pg.getBoundingClientRect().bottom + 1).length));   // nosec : $$eval de Playwright
    ok('synthèse : 2 pages sans débordement', pages.length === 2 && pages.every(x => x === 0), JSON.stringify(pages)); await p.waitForTimeout(700);
    for (const [type, modif, attendu] of [['commune', 'dm', 'Le Conseil municipal'], ['cc', 'dm', 'Le Conseil communautaire'], ['syndicat', 'dm', 'Le Comité syndical'], ['cc', 'bs', 'Budget supplémentaire']]) {
      await p.click('#b-rapports'); await p.waitForTimeout(400); await p.selectOption('#dc-type', type); await p.fill('#dc-seance', '10 février 2027'); await p.check('input[name="dc-modif"][value="' + modif + '"]'); await p.check('.dc-doc[value="dm"]');
      const f = await prendre('#dc-go', 'rapports-' + type + '-' + modif + '.docx'); await esc(); const t = f ? xmlWord(f) : '';
      ok('rapports Word ' + type + ' ' + modif, t.includes(attendu) && !/undefined|NaN|[Cc]ommission intérieure|auditions/.test(t));
    }
    const x = await prendre('#b-xlsx'); ok('Excel', x && /\.xlsx$/.test(x) && fs.readFileSync(x).includes('xl/workbook.xml'));
    const c = await prendre('#b-csv'); ok('CSV', c && fs.readFileSync(c, 'utf8').split('\n').length > 5 && !/commission|audition|requête/i.test(fs.readFileSync(c, 'utf8')));
    // la préfecture : vérifier, corriger, télécharger le fichier, le relire
    const mettre = async (s, v) => { await p.fill(s, v); await p.press(s, 'Tab'); await p.waitForTimeout(180); }, verdict = () => texte('.pf-verdict'), points = () => p.$$eval('.pf-points>li:not(.pf-ok) b', l => l.map(e => e.textContent).join(' | '));   // nosec : $$eval de Playwright
    await p.click('#b-pref'); await p.waitForSelector('#pf'); await p.click('[name=pf-doc][value=dm]'); await p.waitForTimeout(200); ok('préfecture : un ajustement sans recette est refusé', /à corriger/.test(await verdict()) && /fonctionnement n’est pas en équilibre/.test(await points()) && await p.isDisabled('#pf-go'), await points());
    await p.click('[name=pf-doc][value=courant]'); await p.waitForTimeout(200); ok('préfecture : le budget voté de l’exemple passe', /Rien ne bloque/.test(await verdict()), await points()); ok('préfecture : les codes manquants sont dits', /SIRET/.test(await texte('#pf-manque')) && await p.isDisabled('#pf-go'));
    await mettre('[data-h="siret"]', '214 500 123 00010'); await mettre('[data-h="nomPoste"]', 'SGC de Test'); await mettre('[data-h="poste"]', '045012'); await mettre('[data-h="codColl"]', '201'); await p.fill('#pf-vote', '2027-03-30'); await p.dispatchEvent('#pf-vote', 'change'); await p.waitForTimeout(200);
    const xb = await prendre('#pf-go', 'bp.xml'), tx = xb ? fs.readFileSync(xb, 'utf8') : ''; ok('préfecture : fichier XML du budget', /<NatDec V="01"\/><Exer V="20\d\d"\/><ProjetBudget V="false"\/>/.test(tx) && (tx.match(/<LigneBudget>/g) || []).length > 50 && !/undefined|NaN|\[object/.test(tx), await texte('#pf-manque'));
    const lx = await prendre('#pf-tab', 'verif.xlsx'); ok('préfecture : la liste vérifiée dans Excel', lx && fs.readFileSync(lx).includes('xl/worksheets/sheet2.xml'));
    await p.click('[name=pf-doc][value=bp]'); await p.waitForTimeout(200); const avantP = await points(); await p.evaluate(() => { document.querySelector('#pf-ord').open = true; }); await mettre('#pf-dep', '6811'); await mettre('#pf-rec', '281831'); await p.fill('#pf-mt', '1 000,50'); await p.click('#pf-add'); await p.waitForTimeout(250);
    ok('préfecture : une opération d’ordre s’inscrit des deux côtés', /1\s?000,50/.test(await texte('.pf-ajout')) && /investissement n’est pas en équilibre/.test(avantP), avantP); await esc();
    // situations
    await p.click('#b-si-t'); await p.waitForTimeout(300); ok('que faire si : 14 situations', (await p.$$('[data-si]')).length === 14); await p.click('[data-si="rar"]'); await p.waitForTimeout(200); await p.click('[data-art]'); await p.waitForTimeout(300); ok('texte officiel, passage surligné', !!(await p.$('.tiroir mark'))); await esc();
    // assistant
    await p.click('#asst-bouton'); await p.waitForTimeout(300);
    const poser = async qu => { await p.fill('#asst-q', qu); await p.press('#asst-q', 'Enter'); await p.waitForTimeout(500); const t = await texte('#asst'); return t.slice(t.lastIndexOf(qu)); };
    ok('assistant : chiffres', /€/.test(await poser('plus fortes hausses'))); ok('assistant : par où commencer', /Trois gestes/.test(await poser('par où commencer ?'))); ok('assistant : hors sujet', /pas trouvé|ne réponds|hors/i.test(await poser('recette pizza'))); await esc();
    // contrôle, versions, sauvegarde, reprise
    await plus('#b-ctrl'); await p.waitForTimeout(400); ok('contrôle', /contrôles/i.test(await texte('.tiroir'))); await esc(); await plus('#b-vers'); await p.waitForTimeout(300); ok('versions', (await texte('.tiroir')).length > 50); await esc();
    await plus('#b-verif'); await p.waitForTimeout(900); ok('vérifier l’outil : budgets réels sans écart', /aucun écart/.test(await texte('.tiroir'))); await esc();
    const s = await prendre('#b-sauv'); await esc(); ok('enregistrer : un classeur Excel rechargeable', s && /Budget_Valmorin_sur_Test_\d{4}_.*\.xlsx$/.test(s) && fs.readFileSync(s).includes('cycle-budgetaire-reprise'), s || '');
    await plus('#b-demo-raz'); await p.waitForTimeout(1500); ok('quitter l’exemple', !!(await p.$('#c-coll')));
    const [fr] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-charg-acc')]); await fr.setFiles(s); await p.waitForSelector('.head .coll-n', { timeout: 15000 }); await p.waitForTimeout(500); await esc();
    ok('reprise : saisies retrouvées', /Valmorin/.test(await texte('#head')) && await garde(123456)); await aller('depenser'); ok('reprise : dépense notée retrouvée', /4\s?500/.test(await texte('#app')));
    await aller('documents'); await p.click('#b-pref'); await p.waitForSelector('#pf'); await p.click('[name=pf-doc][value=courant]'); await p.waitForTimeout(200); ok('reprise : les codes de la préfecture sont gardés', await p.inputValue('[data-h="codColl"]') === '201' && /Rien ne bloque/.test(await verdict()) && !await p.isDisabled('#pf-go'), await points()); await esc();
    // imports
    const deposer = async f => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), (await p.$('#depot')) ? p.click('#depot') : plus('#b-nouv')]); await fc.setFiles(f); await p.waitForTimeout(1500); };
    await vider(); await deposer(path.join(D, 'suivi_commune_A.xlsx')); ok('import : colonnes proposées', !!(await p.$('#g-go'))); await p.fill('#g-nom', ''); await p.click('#g-go'); ok('import : le nom est demandé', !!(await p.$('#g-nom[aria-invalid]'))); await p.fill('#g-nom', 'Commune d’essai'); await p.click('#g-go'); await p.waitForTimeout(1200); await esc();
    ok('import d’un classeur : 105 lignes', /105 lignes/.test(await p.$eval('#head', e => e.textContent))); for (const v of ['point', 'suivi', 'avant', 'documents']) { await aller(v); ok('  écran ' + v, !/undefined|NaN/.test(await texte('#app'))); }   // nosec : $eval de Playwright
    // plusieurs budgets (RG-77) : un autre nom ouvre un budget à part, l'année suivante aussi, et rien ne se mélange
    const etat = () => p.evaluate(() => { const v = k => { const x = Object.keys(localStorage).find(y => y.endsWith('-' + k)); return x ? JSON.parse(localStorage[x]) : null; }; const e = v('extraction'); return { b: e && e.collectivite + ' ' + e.N, s: Object.keys(v('saisie') || {}).length, g: (v('dossiers') || []).map(d => d.nom + ' ' + d.N) }; });   // nosec : evaluate de Playwright
    const petit = (nom, an, k) => { const f = path.join(T, nom); fs.writeFileSync(f, 'Compte;Libellé;BP ' + an + ';Réalisé ' + an + '\n60612;Électricité;' + 1000 * k + ';400\n6064;Fournitures;' + 500 * k + ';100\n'); return f; };
    const importer = async (f, nom) => { await deposer(f); await p.waitForSelector('#g-go', { timeout: 15000 }); if (nom) await p.fill('#g-nom', nom); await p.click('#g-go'); await p.waitForTimeout(900); };
    await aller('bp'); const c1 = await p.$$('input.e[data-f="d"]'); await c1[0].fill('777'); await c1[0].press('Tab'); await p.waitForTimeout(300);
    await importer(petit('b.csv', 2026, 1), 'Commune B'); ok('autre commune : la question est posée', !!(await p.$('#q-autre'))); await p.click('#q-autre'); await p.waitForTimeout(900);
    let z = await etat(); ok('autre commune : aucune saisie mélangée, la première reste gardée', z.b === 'Commune B 2026' && z.s === 0 && z.g.includes('Commune d’essai 2026'), JSON.stringify(z));
    await aller('bp'); const c2 = await p.$$('input.e[data-f="d"]'); await c2[0].fill('888'); await c2[0].press('Tab'); await p.waitForTimeout(300);
    await importer(petit('b2.csv', 2026, 1)); z = await etat(); ok('nouvel export du même budget : saisies gardées', z.b === 'Commune B 2026' && z.s === 1, JSON.stringify(z));
    await importer(petit('b27.csv', 2027, 1)); z = await etat(); ok('année suivante : budget neuf', z.b === 'Commune B 2027' && z.s === 0 && z.g.length === 2, JSON.stringify(z)); await p.click('.questions [data-v="dm"]'); await p.waitForTimeout(300); ok('fichier 2027 : ajuster 2027, budget 2028', /Ajuster 2027[\s\S]*Budget 2028/.test(await texte('.sous')));
    await importer(petit('b28.csv', 2027, 9)); ok('même nom, total très différent : la question est posée', !!(await p.$('#q-nom'))); await esc();
    await p.click('#b-budgets'); await p.waitForTimeout(300); ok('liste des budgets', (await p.$$('.budgets li')).length === 3); await p.click('[data-ouvre]'); await p.waitForTimeout(900); z = await etat(); ok('passer d’un budget à l’autre', z.b === 'Commune B 2026' && z.s === 1, JSON.stringify(z));
    await plus('#b-donnees'); await p.waitForTimeout(300); ok('où sont les données ?', /brouillon[\s\S]*original/.test(await texte('.tiroir'))); await esc();
    await aller('bp'); for (let i = 0; i < 9; i++) { const c3 = await p.$$('input.e[data-f="d"]'); await c3[0].fill(String(900 + i)); await c3[0].press('Tab'); await p.waitForTimeout(60); } await p.waitForTimeout(200); ok('rappel d’enregistrer après plusieurs saisies', !!(await p.$('#rappel'))); await p.click('#rappel .btn:not(.pri)'); ok('rappel : plus tard', !(await p.$('#rappel')));
    await p.click('#b-budgets'); await p.click('#bu-autre'); await p.waitForTimeout(900); ok('entrée : budgets à reprendre', (await p.$$('.mer-gardes [data-ouvre]')).length === 3);
    await vider(); await importer(path.join(D, 'budget_primitif_2026.xml')); await esc(); ok('import XML', /lignes retenues/.test(await p.$eval('#head', e => e.textContent)));
    await vider(); await deposer(path.join(D, '..', 'formes', '04-annees-et-budgets.csv')); await p.waitForSelector('#g-choix select'); ok('plusieurs budgets : le choix vient en premier', (await p.$$('#g-choix select')).length === 2);
    await p.selectOption('#g-choix select[data-id="budget"]', 'Valmorin-sur-Ourse budget annexe eau'); await p.waitForTimeout(200); ok('changer de budget recalcule', /17 136|17\s136/.test(await p.$eval('#g-preuve', e => e.textContent)), (await p.$eval('#g-preuve', e => e.textContent)).slice(0, 200)); await esc();   // nosec : $eval de Playwright
    await vider(); const m = await prendre('#b-modele'); ok('modèle à remplir', m && /Compte/.test(fs.readFileSync(m, 'utf8')));
    if (m) { await deposer(m); ok('le modèle se rouvre', !!(await p.$('#g-go')) || !!(await p.$('.err')), 'rien'); await esc(); await vider(); }
    await p.click('#b-voir-demo-cc'); await p.waitForTimeout(1200); ok('exemple d’une communauté de communes', /Exemple inventé/.test(await texte('#head')) && !/undefined|NaN/.test(await texte('#app')));
    // visite guidée
    await p.click('#aide-zone button'); await p.waitForTimeout(400); await p.click('#pem-go-visite'); await p.waitForTimeout(400); let n = 0; while (n < 12 && await p.$('#pem-visite')) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(250); n++; if (await p.evaluate(() => !document.querySelector('#pem-visite'))) break; } ok('visite guidée', n >= 6, n + ' étapes'); await esc();
    // le fichier fait pour la préfecture se rouvre dans l'outil, équilibré, avec ses codes
    if (xb) { await vider(); await p.setInputFiles('#f-csv', xb); await p.waitForSelector('#g-go', { timeout: 20000 }); ok('préfecture : le fichier relu est en équilibre', /section|équilibr|égales/.test(await texte('.tiroir')) && /660\s?400|963\s?|302\s?500/.test(await texte('.tiroir')), (await texte('.tiroir')).slice(0, 300)); await p.click('#g-go'); await p.waitForTimeout(900);
      await aller('documents'); await p.click('#b-pref'); await p.waitForSelector('#pf'); await p.click('[name=pf-doc][value=courant]'); await p.waitForTimeout(200); ok('préfecture : relu, il passe encore les vérifications', /Rien ne bloque/.test(await verdict()) && await p.inputValue('[data-h="poste"]') === '045012', await points()); await esc(); }
    // téléphone
    await vider(); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500);
    const large = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok('téléphone : entrée sans débord', await large() <= 1, await large() + ' px'); await p.click('#b-voir-demo'); await p.waitForTimeout(900);
    for (const v of ['point', 'depenser', 'fleuve', 'avant', 'documents']) { await p.evaluate(z => { const e = document.querySelector('.head [data-v="' + z + '"]') || document.querySelector('.questions [data-v="dm"]'); e.click(); const f = document.querySelector('.head [data-v="' + z + '"]'); f.click(); }, v); await p.waitForTimeout(400); ok('téléphone : ' + v, await large() <= 1, await large() + ' px'); }
  } catch (e) { ok('parcours interrompu', false, String(e).split('\n').slice(0, 3).join(' ')); await p.screenshot({ path: path.join(T, 'interruption.png') }).catch(() => { }); console.log('capture', path.join(T, 'interruption.png')); }
  ok('aucune erreur JavaScript, aucun appel réseau', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  for (const r of res) console.log(r[0], r[1], r[2]);
  const ko = res.filter(r => r[0] === '✗').length; console.log(ko ? ko + ' point(s) à revoir (' + moteur + ')' : 'Parcours complet conforme (' + moteur + ', ' + res.length + ' vérifications)');
  process.exit(ko ? 1 : 0);
})();
