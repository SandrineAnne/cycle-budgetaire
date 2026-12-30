# -*- coding: utf-8 -*-
"""Assemble la version « Budget et exécution — collectivités » en un seul fichier HTML autonome (dist/), copié en index.html.
Usage : python3 build/assembler.py [AAAA-MM-JJ]
Aucune ressource externe : la balise de sécurité (CSP) interdit tout appel réseau."""
import base64, hashlib, datetime
import json
import pathlib
import re
import sys

R = pathlib.Path(__file__).resolve().parent.parent
lire = lambda p: (R / p).read_text(encoding='utf-8')
version = lire('VERSION').strip()
reg = json.loads(lire('src/reglages/reglages-collectivite.json'))
CSP = ('<meta http-equiv="Content-Security-Policy" content="default-src \'self\' \'unsafe-inline\' data: blob:; '
       'connect-src \'none\'; form-action \'self\'; base-uri \'self\'">')
logo = (R / 'src/app/logo.txt').read_text(encoding='utf-8').strip() if (R / 'src/app/logo.txt').exists() else ''
assert logo.startswith('data:image/') or not logo, 'le logo doit être une image en data-URI'
date = sys.argv[1] if len(sys.argv) > 1 else datetime.date.today().isoformat()
PROFILS = [
    {'id': 'budget-collectivite', 'nom': 'Cycle budgétaire', 'ns': 'cbcol-', 'generique': True, 'fichier': 'Cycle_budgetaire',
     'organisation': 'Collectivité', 'conseil': 'Conseil', 'departement': '', 'sansLogo': True, 'signataire': '',
     'description': 'où en est le budget, peut-on encore dépenser, que préparer pour le conseil. Pour les communes, les intercommunalités et les syndicats, avec leurs comptes officiels.',
     'sources': {'reglages': 'src/reglages/reglages-collectivite.json', 'csv': 'demo/collectivite/budget_cc_demonstration_2027-11-30.csv'}},   # RG-34 : démo fictive, chargée seulement sur demande,
]
def police(f, nom):   # polices libres (licence OFL, src/polices), incluses pour fonctionner sans internet
    return "@font-face{font-family:'%s';src:url(data:font/woff2;base64,%s) format('woff2');font-weight:300 900;font-display:swap}\n" % (nom, base64.b64encode((R / ('src/polices/%s.woff2' % f)).read_bytes()).decode())
gabarit = lire('src/app/index.html')
for P in PROFILS:
    html = gabarit
    profil = {k: P[k] for k in ('id', 'nom', 'ns', 'annee', 'demo', 'signataire', 'session', 'organisation', 'conseil', 'departement', 'region', 'generique') if k in P}
    S = P.get('sources', {})
    if S: assert all((R / f).exists() for f in S.values()), 'données de démonstration absentes : python3 outils/fabriquer_demo.py'
    regP = json.loads(lire(S['reglages'])) if S else reg
    js = lambda t: t.strip().replace('</', '<\\/')
    def reference():
        # balances de référence (tests/reference) réduites aux colonnes lues par l'import, et résultats attendus
        ref = json.loads(lire('tests/reference/attendus.json'))
        for c in ref['cas']:   # budgets de référence intacts (empreinte SHA-256), sinon on ne fabrique pas
            if hashlib.sha256((R / 'tests/reference' / c['fichier']).read_bytes()).hexdigest() != c['sha256']:
                raise SystemExit('Budget de référence modifié : ' + c['fichier'] + ' (empreinte ≠ attendus.json). Régénérez les résultats attendus si c’est voulu.')
        ref['regles'] = json.loads(lire('tests/reference/regles.json'))['regles']
        garder = ['exer', 'compte', 'lbudg', 'nomen', 'obnetdeb', 'obnetcre', 'oobdeb', 'oobcre']
        ref['cas'] = [c for c in ref['cas'] if not c.get('synthetique')]   # dans la page : les budgets réels ; les balances d'essai restent pour verifier.js
        for c in ref['cas']:
            lignes = [l.split(';') for l in lire('tests/reference/' + c['fichier']).splitlines() if l.strip()]
            ix = [lignes[0].index(k) for k in garder]
            c['csv'] = '\n'.join(';'.join(l[i] for i in ix) for l in lignes)
        return json.dumps(ref, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    demo = json.dumps({'nom': pathlib.Path(S['csv']).name, 'csv': lire(S['csv'])}, ensure_ascii=False).replace('</', '<\\/') if S.get('csv') else 'null'
    for cle, val in [
        ('__PEM_CSS__', lire('src/prise-en-main/prise-en-main.css')), ('__ASST_CSS__', lire('src/assistant/assistant.css')),
        ('__ASST_JS__', lire('src/assistant/assistant.js')), ('__FICHES_JS__', lire('src/assistant/fiches.js')), ('__CSS__', lire('src/app/app.css')),
        ('__REGLAGES__', json.dumps(regP, ensure_ascii=False).replace('</', '<\\/')),
        ('__AUDITIONS__', js(lire(S['auditions'])) if S.get('auditions') else 'null' if S else (js(lire('src/reglages/auditions.json')) if (R / 'src/reglages/auditions.json').exists() else 'null')),
        ('__RAPPORTS__', js(lire(S['rapports'])) if S.get('rapports') else 'null' if S else (js(lire('src/reglages/rapports-precedents.json')) if (R / 'src/reglages/rapports-precedents.json').exists() else 'null')),
        ('__REFERENCE__', reference() if P.get('generique') else 'null'),
        ('__DEMO__', demo), ('__PLAN__', js(lire('src/reglages/plan-m57.json')) if P.get('generique') else 'null'),
        ('__PROFIL__', json.dumps(profil, ensure_ascii=False)), ('__NOM__', P['nom']), ('__DESCRIPTION__', P['description']),
        ('__CLAIR_CSS__', police('figtree', 'Figtree') + police('literata', 'Literata') + lire('src/app/clair.css')),
        ('__CLAIR_COEUR__', js(lire('src/coeur/clair.js'))), ('__OFFICIEL__', js(lire('src/coeur/officiel.js')) + '\n</script>\n<script>\n' + js(lire('src/coeur/dossiers.js')) + '\n</script>\n<script>\n' + js(lire('src/coeur/tableur.js')) + '\n</script>\n<script>\n' + js(lire('src/coeur/pdf.js')) + '\n</script>\n<script>\n' + js(lire('src/coeur/fleuve.js')) + '\n</script>\n<script>\nwindow.CB_PLAN_PREF = ' + js(lire('src/reglages/plan-prefecture.json')) + ';\n' + js(lire('src/coeur/prefecture.js')) + '\n</script>\n<script>\nwindow.CB_CONJ = ' + json.dumps(json.loads(lire('src/reglages/conjoncture.json')), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + ';\n' + js(lire('src/coeur/horizon.js')) + '\n</script>\n<script>\nwindow.CB_EPCI_DEP = ' + js(lire('src/officiel/epci-departements.json')) + ';\n' + js(lire('src/coeur/caisse.js'))), ('__SITUATIONS__', js(lire('src/clair/situations.js'))), ('__EAU__', js(lire('src/app/eau.js'))),
        ('__DEMO_COMMUNE__', json.dumps({'csv': lire('demo/commune/budget_commune_inventee.csv')}, ensure_ascii=False).replace('</', '<\\/')),
        ('__BILAN__', js(lire('src/officiel/bilan.json'))), ('__TEXTES__', js(lire('src/clair/textes.json'))), ('__INDEX__', lire('src/officiel/index.b64').strip()),
        ('__COEUR__', lire('src/coeur/coeur.js')), ('__PEM_JS__', lire('src/prise-en-main/prise-en-main.js')),
        ('__APP_JS__', lire('src/app/app.js').replace('/*__CLAIR__*/', lire('src/app/clair.js') + '\n' + lire('src/app/dossiers.js') + '\n' + lire('src/app/importer.js') + '\n' + lire('src/app/fleuve.js') + '\n' + lire('src/app/prefecture.js') + '\n' + lire('src/app/horizon.js') + '\n' + lire('src/app/caisse.js'))), ('__LOGO__', '' if P.get('sansLogo') else logo), ('__ORGANISATION__', P.get('organisation', 'Collectivité')), ('__VERSION__', version),
        ('__DATE__', date), ('__REGSOURCE__', regP.get('source', ''))]:
        assert cle in html, cle
        html = html.replace(cle, val)
    assert not re.search(r'__[A-Z_]+__', html.replace('__proto__', '')), 'marqueur non remplacé'
    assert CSP in html, 'balise CSP absente'
    out = R / 'dist' / ('%s_v%s.html' % (P['fichier'], version))
    out.parent.mkdir(exist_ok=True)
    out.write_text(html, encoding='utf-8')
    print('écrit', out, '·', len(html), 'octets')
    (R / 'index.html').write_text(html, encoding='utf-8')   # page servie par GitHub Pages
