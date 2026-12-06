#!/usr/bin/env python3
"""Table officielle « compte → chapitre réel » de la M57, écrite dans src/coeur/coeur.js (entre deux repères).

Source : plans de comptes M57 publiés pour TotEM (odm-budgetaire.org/composants/normes/<année>/M57/<déclinaison>/planDeCompte.xml),
attributs DR (chapitre réel en dépense) et RR (chapitre réel en recette) de chaque compte. Les comptes sans DR ni RR
n'ont pas d'exécution réelle (opérations d'ordre seulement).

Usage : python3 outils_reglages/fabriquer_chapitres_m57.py DOSSIER_DES_XML
  Le dossier contient plan_<année>_M57_<A|D|P>.xml (téléchargés tels quels). La plus récente année l'emporte.
"""
import json, pathlib, re, sys
import xml.etree.ElementTree as ET

R = pathlib.Path(__file__).resolve().parents[1]
D = pathlib.Path(sys.argv[1])
fichiers = sorted(D.glob('plan_*_M57_*.xml'), key=lambda p: (p.name.split('_')[1], {'A': 0, 'P': 1, 'D': 2}[p.stem[-1]]), reverse=True)
table, chapitres, sources = {}, {}, []
for f in fichiers:
    try: r = ET.parse(f).getroot()
    except ET.ParseError: continue                        # fichier absent côté serveur (page d'erreur)
    sources.append(f.stem.replace('plan_', ''))
    comptes = [c.get('Code') for c in r.iter('Compte')]
    parents = {c[:i] for c in comptes for i in range(1, len(c))}
    for c in r.iter('Compte'):
        code = c.get('Code')
        if not code or code[0] in '09' or code in parents: continue
        val = (c.get('DR', '') or '', c.get('RR', '') or '')
        # la plus récente l'emporte ; mais un chapitre réel prévu par une déclinaison (ex. M57 abrégée) n'est jamais effacé
        # par une autre qui n'en prévoit pas : la balance sépare déjà l'ordre (colonnes oob), le réel restant est bien réel
        if code in table and (any(table[code]) or not any(val)): continue
        table[code] = val
    for ch in r.iter('Chapitre'):
        k = ch.get('Code')
        if k and k[0] != '9' and k not in chapitres: chapitres[k] = (ch.get('Libelle', '').strip(), ch.get('Section', ''))
# seule divergence relevée entre déclinaisons : 73228 est une recette (RR) dans M57_A 2026, une dépense (DR) dans M57_D 2026
if '73228' in table and table['73228'] == ('73', ''): table['73228'] = ('', '73')
utiles = {ch for v in table.values() for ch in v if ch}
inv = sorted(k for k, (lib, s) in chapitres.items() if s == 'I' and k in utiles)
lib = {k: chapitres[k][0] for k in sorted(utiles) if k in chapitres}
code = ';'.join(f'{k}:{d}:{rr}' for k, (d, rr) in sorted(table.items()))
bloc = ('/* CHAPITRES_OFFICIELS_DEBUT — généré par outils_reglages/fabriquer_chapitres_m57.py, ne pas modifier à la main.\n'
        f'     Plans de comptes M57 TotEM ({", ".join(sources)}) : compte:chapitre réel en dépense:chapitre réel en recette. */\n'
        f"  const CHAP_OFFICIELS_TXT = '{code}';\n"
        f"  const CHAP_SECTION_INV = new Set({json.dumps(inv)});\n"
        f"  const CHAP_LIBELLES_OFFICIELS = {json.dumps(lib, ensure_ascii=False)};\n"
        '  /* CHAPITRES_OFFICIELS_FIN */')
p = R / 'src/coeur/coeur.js'; t = p.read_text(encoding='utf-8')
if '/* CHAPITRES_OFFICIELS_DEBUT' in t:
    t = re.sub(r'/\* CHAPITRES_OFFICIELS_DEBUT.*?/\* CHAPITRES_OFFICIELS_FIN \*/', lambda m: bloc, t, flags=re.S)
else:
    t = t.replace('  const CHAP_ORDRE = new Set(', bloc + '\n  const CHAP_ORDRE = new Set(', 1)
p.write_text(t, encoding='utf-8')
print(f'{len(table)} comptes, {len(utiles)} chapitres utilisés, sources : {", ".join(sources)}')
