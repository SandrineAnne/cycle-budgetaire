#!/usr/bin/env python3
"""Fabrique tests/reference/attendus.json : les résultats attendus de chaque balance de référence.

1. Oracle indépendant de l'outil (calculer_attendus.py) : réalisé réel par chapitre, depuis la balance DGFiP et le plan
   de comptes officiel M57 de l'exercice (fichiers TotEM).
2. Recoupement bloquant avec l'OFGL (même source DGFiP, traitement indépendant) :
   - chaque agrégat OFGL à formule simple, recalculé sur la balance, doit tomber au centime ;
   - les quatre totaux de l'oracle (fonctionnement et investissement, dépenses et recettes) doivent se réconcilier
     au centime avec les agrégats OFGL correspondants, une fois appliquées les différences de définition.
   Si un seul contrôle échoue, rien n'est écrit.

Usage : fabriquer_attendus.py DOSSIER_PLANS DOSSIER_OFGL
  DOSSIER_PLANS : plan_<année>_M57_<A|D|P>.xml (odm-budgetaire.org/composants/normes/<année>/M57/<déclinaison>/planDeCompte.xml)
  DOSSIER_OFGL  : <cas>.json (agrégats OFGL du budget) et formules_<communes|gfp|synd>_<année>.json (data.ofgl.fr)"""
import csv, hashlib, json, pathlib, re, subprocess, sys
from decimal import Decimal as D

ICI = pathlib.Path(__file__).resolve().parent; REF = ICI.parent
PLANS, OFGL = sys.argv[1], pathlib.Path(sys.argv[2])
# millésime : version de la publication DGFiP servie par l'API au téléchargement (balances définitives, bal = DEF)
MILLESIME = {
    'balances-comptables-des-communes-en-2024': 'balance définitive 2024 (DEF), jeu DGFiP mis à jour le 08/12/2025, téléchargée le 06/12/2026',
    'balances-comptables-des-groupements-a-fiscalite-propre-depuis-2010': 'balance définitive 2024 (DEF), jeu DGFiP mis à jour le 13/07/2026, téléchargée le 06/12/2026',
    'balances-comptables-des-syndicats-depuis-2010': 'balance définitive 2024 (DEF), jeu DGFiP mis à jour le 13/07/2026, téléchargée le 06/12/2026',
}
empreinte = lambda f: hashlib.sha256(pathlib.Path(f).read_bytes()).hexdigest()
CAS = [
    ('commune_paimpont_2024', 'Commune (M57 abrégée)', 'balances-comptables-des-communes-en-2024', 'formules_communes_2024.json', 'paimpont.json'),
    ('commune_villefranche-de-rouergue_2024', 'Commune (M57 développée)', 'balances-comptables-des-communes-en-2024', 'formules_communes_2024.json', 'villefranche.json'),
    ('interco_cc-broceliande_2024', 'Communauté de communes', 'balances-comptables-des-groupements-a-fiscalite-propre-depuis-2010', 'formules_gfp_2024.json', 'cc_broceliande.json'),
    ('syndicat_smictom-centre-ouest-35_2024', 'Syndicat mixte', 'balances-comptables-des-syndicats-depuis-2010', 'formules_synd_2024.json', 'smictom_bp.json'),
]
X = lambda r, k: D(r[k] or '0')
sortie, erreurs = [], []
for cas, type_, jeu, formules, ofgl in CAS:
    fichier = REF / 'balances' / (cas + '.csv')
    A = json.loads(subprocess.run([sys.executable, str(ICI / 'calculer_attendus.py'), str(fichier), PLANS], capture_output=True, text=True, check=True).stdout)
    if A['comptes_hors_plan'] or A['comptes_sans_chapitre_reel_mouvementes']:
        erreurs.append(f"{cas} : comptes hors plan ou sans chapitre réel mouvementés {A['comptes_hors_plan']} {A['comptes_sans_chapitre_reel_mouvementes']}")
    # recoupement 1 : agrégats OFGL à formule simple
    r = subprocess.run([sys.executable, str(ICI / 'recouper_ofgl.py'), str(fichier), str(OFGL / ofgl), str(OFGL / formules)], capture_output=True, text=True, check=True).stdout
    m = re.search(r'(\d+) agrégats recoupés au centime, (\d+) écart', r)
    if not m or m.group(2) != '0' or int(m.group(1)) < 10: erreurs.append(f'{cas} : recoupement OFGL des agrégats\n{r}')
    # recoupement 2 : les quatre totaux de l'oracle face aux agrégats OFGL
    rows = list(csv.DictReader(open(fichier, encoding='utf-8'), delimiter=';'))
    O = {x['agregat']: D(str(x['montant'])) for x in json.load(open(OFGL / ofgl))}
    P = {k: D(v) for k, v in A['par_chapitre'].items()}; T = {k: D(v) for k, v in A['totaux'].items()}
    som = lambda f, p: sum((f(r) for r in rows if r['compte'].startswith(p)), D(0))
    dn = lambda p: som(lambda r: X(r, 'obnetdeb') - X(r, 'obnetcre'), p)
    cr = lambda p: som(lambda r: X(r, 'obnetcre') - X(r, 'oobcre'), p)
    oob6 = sum((X(r, 'oobdeb') - X(r, 'oobcre') for r in rows if r['compte'].startswith('6') and not r['compte'].startswith(('675', '676', '68'))), D(0))
    reconcil = {
        # OFGL : DN6 − 675 − 676 − 68 (− 65561) ; oracle : chapitres réels de dépense (68 réel, 014 et recettes 013 à part)
        'Dépenses de fonctionnement': [T['fonctionnement|D'] - P.get('D|68', 0) - P.get('D|014', 0) - P.get('R|013', 0) + oob6 - k * dn('65561') for k in (0, 1)],
        # OFGL : CN7 − 775 − 776 − 777 − 78 ; oracle : 013 et 78 en recettes, 014 en dépenses, cessions 775 au chapitre 77
        'Recettes de fonctionnement': [T['fonctionnement|R'] - P.get('R|013', 0) - P.get('R|78', 0) + dn('775') - P.get('D|014', 0) + k * dn('75882') for k in (0, 1)],
        "Dépenses d'investissement": [T['investissement|D']],
        # OFGL : hors 1068 et reprises, emprunts hors GAD, cessions 775 comprises
        "Recettes d'investissement": [T['investissement|R'] - cr('1068') - P.get('R|16', 0) - dn('775') - sum(cr(p) for p in ['1027', '10229', '139', '269', '279', '2768']) + O.get('Emprunts hors GAD', D(0))],
    }
    for ag, vals in reconcil.items():
        if not any(abs(v - O[ag]) < D('0.005') for v in vals): erreurs.append(f'{cas} : {ag} oracle réconcilié {vals} ≠ OFGL {O[ag]}')
    if {r['bal'] for r in rows} != {'DEF'}: erreurs.append(f'{cas} : balance non définitive ({ {r["bal"] for r in rows} })')
    sortie.append({'id': cas, 'type': type_, 'fichier': 'balances/' + cas + '.csv', 'sha256': empreinte(fichier), 'millesime': MILLESIME[jeu],
                   'collectivite': A['collectivite'], 'exercice': A['exercice'],
                   'nomenclature': A['nomenclature'], 'lignes_balance': A['lignes_balance'],
                   'source': f'DGFiP, jeu « {jeu} » (data.economie.gouv.fr), budget principal, identifiant {rows[0]["ident"]}, licence ouverte Etalab 2.0',
                   'par_chapitre': A['par_chapitre'], 'totaux': A['totaux'],
                   'recoupement_ofgl': {'agregats_identiques_au_centime': int(m.group(1)) if m else 0, 'totaux_reconcilies': sorted(reconcil)}})
# balances d'essai fictives (tout le plan de comptes) : oracle seul, pas d'OFGL
for cas, nomen in (('essai_tous-comptes-m57_2024', 'M57 développée'), ('essai_tous-comptes-m57a_2024', 'M57 abrégée')):
    fichier = REF / 'balances' / (cas + '.csv')
    A = json.loads(subprocess.run([sys.executable, str(ICI / 'calculer_attendus.py'), str(fichier), PLANS], capture_output=True, text=True, check=True).stdout)
    if A['comptes_hors_plan'] or A['comptes_sans_chapitre_reel_mouvementes']: erreurs.append(f'{cas} : comptes hors plan ou sans chapitre réel mouvementés')
    sortie.append({'id': cas, 'type': f'Balance d’essai fictive, tous les comptes ({nomen})', 'synthetique': True, 'fichier': 'balances/' + cas + '.csv', 'sha256': empreinte(fichier),
                   'collectivite': A['collectivite'], 'exercice': A['exercice'], 'nomenclature': A['nomenclature'], 'lignes_balance': A['lignes_balance'],
                   'source': 'fabriquer_balances_essai.py, à partir du plan de comptes M57 officiel 2024 (TotEM)', 'par_chapitre': A['par_chapitre'], 'totaux': A['totaux'], 'par_compte': A['par_compte']})
if erreurs: raise SystemExit('RIEN N’EST ÉCRIT :\n' + '\n'.join(erreurs))
json.dump({'format': 'cycle-budgetaire-reference', 'version': 1,
           'regle': 'réalisé réel = opérations budgétaires nettes − opérations d’ordre ; chapitre réel du compte selon le plan de comptes M57 officiel '
                    '(DR au débit, RR au crédit ; côté sans chapitre réel : en moins sur l’autre sens)',
           'plans_officiels': {f.name: empreinte(f) for f in sorted(pathlib.Path(PLANS).glob('plan_2024_M57_*.xml'))},
           'empreintes': 'SHA-256 de chaque fichier de balance : verifier.js et l’assemblage refusent un fichier modifié (régénérer si c’est voulu)',
           'cas': sortie}, open(REF / 'attendus.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"attendus.json écrit : {len(sortie)} balances, {sum(len(c['par_chapitre']) for c in sortie)} chapitres, "
      f"{sum(c['recoupement_ofgl']['agregats_identiques_au_centime'] for c in sortie if 'recoupement_ofgl' in c)} agrégats OFGL recoupés au centime, 16 totaux réconciliés")
