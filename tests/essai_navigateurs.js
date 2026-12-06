/* Essai sur les trois moteurs de navigateur (RG-33) : Chromium (Chrome, Edge), Firefox (Gecko), WebKit (Safari).
   Pour chaque outil : ouverture sans erreur, réouverture avec les données mémorisées. Sur la démo en plus : assistant,
   export Excel (téléchargement) et synthèse élus en média impression (capture dans /tmp/nav_<moteur>.png).
   Lancer : NODE_PATH=$(npm root -g) node tests/essai_navigateurs.js dist/*.html */
'use strict';
const path = require('node:path');
const pw = require('playwright');
(async () => {
  let ko = 0;
  for (const nom of ['chromium', 'firefox', 'webkit']) {
    const b = await pw[nom].launch();
    for (const f of process.argv.slice(2)) {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = [];
      p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept());
      await p.addInitScript(() => { window.print = () => { }; });
      await p.goto('file://' + path.resolve(f)); await p.waitForTimeout(2500);
      const t1 = await p.$eval('#app', e => e.innerText.trim().length).catch(() => 0);   // nosec : $eval de Playwright, pas un eval()
      await p.reload(); await p.waitForTimeout(2500);
      const t2 = await p.$eval('#app', e => e.innerText.trim().length).catch(() => 0);   // nosec : $eval de Playwright, pas un eval()
      const det = { t1, t2 };
      const demoPub = await p.$('#b-voir-demo');   // RG-34 : version publique, démo chargée sur demande
      if (demoPub) { await p.keyboard.press('Escape'); await demoPub.click(); await p.waitForTimeout(1500); }
      const estDemo = /DEMO/.test(f) || !!demoPub;
      if (estDemo) {
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        await p.click('#asst-bouton'); await p.fill('#asst-q', 'quelles sont les plus fortes hausses ?'); await p.press('#asst-q', 'Enter'); await p.waitForTimeout(600);
        det.assistant = await p.$eval('#asst', e => /€/.test(e.innerText)).catch(() => false);   // nosec : $eval de Playwright
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null);
        await p.click('#b-xlsx').catch(() => { }); const d = await dl; det.excel = !!d && /\.xlsx$/.test(d.suggestedFilename());
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        await p.click(demoPub ? '.coms .com[data-com="4"]' : '.coms .com[data-com="C"]'); await p.waitForTimeout(400); await p.click('#b-synth'); await p.waitForTimeout(1200);
        await p.evaluate(() => document.body.classList.add('impr')); await p.emulateMedia({ media: 'print' });   // nosec : evaluate de Playwright (classe d'impression), pas un eval()
        det.pages = await p.$$eval('#synth .pg', l => l.length);   // nosec : $$eval de Playwright (compte des pages), pas un eval()
        det.debord = await p.$$eval('#synth .pg', l => l.some(e => e.scrollHeight > e.clientHeight + 2));   // nosec : $$eval de Playwright (débordement), pas un eval()
        await p.setViewportSize({ width: 1123, height: 794 });
        await p.screenshot({ path: require('node:os').tmpdir() + '/nav_' + nom + (demoPub ? '_public' : '') + '.png', fullPage: true });
      }
      const ok = !errs.length && t1 > 50 && t2 > 50 && (!estDemo || (det.assistant && det.excel && det.pages === 2 && !det.debord));
      if (!ok) ko++;
      console.log(ok ? '✓' : '✗', nom.padEnd(9), path.basename(f), JSON.stringify(det), errs.slice(0, 2).join(' | '));
      await ctx.close();
    }
    await b.close();
  }
  process.exit(ko ? 1 : 0);
})();
