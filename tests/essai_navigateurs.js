/* RG-33 — le parcours complet sous les trois moteurs : Chromium (Edge, Chrome), Firefox, WebKit (Safari).
   Lancer : NODE_PATH=$(npm root -g) node tests/essai_navigateurs.js index.html */
'use strict';
const { spawnSync } = require('node:child_process'), path = require('node:path');
if (!process.argv[2]) { console.log('usage : node tests/essai_navigateurs.js <outil.html>'); process.exit(0); }
let ko = 0;
for (const m of ['chromium', 'firefox', 'webkit']) { const r = spawnSync(process.execPath, [path.join(__dirname, 'essai_parcours.js'), process.argv[2], m], { encoding: 'utf8' }); console.log(r.stdout.trim().split('\n').filter(l => !l.startsWith('✓')).join('\n') || r.stderr); if (r.status) ko++; }   // nosec : commande fixe
process.exit(ko ? 1 : 0);
