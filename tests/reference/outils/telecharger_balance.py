#!/usr/bin/env python3
"""Télécharge la balance comptable DGFiP d'une entité (open data, data.economie.gouv.fr) par l'API « records »,
page par page, avec reprises, et l'écrit au format des fichiers DGFiP (CSV « ; », colonnes d'origine).

Usage : telecharger_balance.py JEU WHERE SORTIE.csv
  JEU   : identifiant du jeu (ex. balances-comptables-des-communes-en-2024)
  WHERE : filtre ODSQL (ex. 'ident="21350211500016"')
Contrôles : nombre de lignes = total annoncé par l'API ; sommes par colonne = agrégat calculé par l'API elle-même."""
import csv, json, sys, time, urllib.parse, urllib.request

JEU, WHERE, SORTIE = sys.argv[1], sys.argv[2], sys.argv[3]
BASE = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/' + JEU + '/records'
COLS = ['exer', 'ident', 'ndept', 'lbudg', 'insee', 'cbudg', 'ctype', 'cstyp', 'nomen', 'siren', 'cregi', 'cacti', 'secteur',
        'finess', 'codbud1', 'categ', 'bal', 'compte', 'bedeb', 'becre', 'obnetdeb', 'obnetcre', 'onbdeb', 'onbcre', 'oobdeb', 'oobcre', 'sd', 'sc']
NUM = ['bedeb', 'becre', 'obnetdeb', 'obnetcre', 'onbdeb', 'onbcre', 'oobdeb', 'oobcre', 'sd', 'sc']


def appel(params):
    url = BASE + '?' + urllib.parse.urlencode(params)
    for essai in range(8):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                return json.load(r)
        except Exception as e:  # coupure du proxy ou du serveur : on reprend
            time.sleep(2 + 3 * essai)
            err = e
    raise SystemExit('échec : ' + str(err))


lignes, off = [], 0
total = appel({'where': WHERE, 'limit': 0})['total_count']
while off < total:
    page = appel({'where': WHERE, 'limit': 100, 'offset': off, 'order_by': 'compte,cbudg,ident'})['results']
    if not page: break
    lignes += page; off += len(page)
if len(lignes) != total: raise SystemExit(f'lignes {len(lignes)} ≠ total annoncé {total}')
# doublons exacts (pagination instable) : interdits
cles = [tuple(str(l.get(c)) for c in COLS) for l in lignes]
if len(set(cles)) != len(cles): raise SystemExit('doublons dans la pagination')
# recoupement : sommes calculées par le serveur
agg = appel({'where': WHERE, 'select': ','.join(f'sum({c}) as {c}' for c in NUM)})['results'][0]
for c in NUM:
    loc = round(sum(float(l.get(c) or 0) for l in lignes), 2); srv = round(float(agg[c] or 0), 2)
    if abs(loc - srv) > 0.005: raise SystemExit(f'somme {c} : {loc} ≠ serveur {srv}')
with open(SORTIE, 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f, delimiter=';', lineterminator='\n')
    w.writerow(COLS)
    for l in sorted(lignes, key=lambda l: (str(l.get('cbudg')), str(l.get('compte')))):
        if l.get('exer') and len(str(l['exer'])) > 4: l['exer'] = str(l['exer'])[:4]   # jeu « syndicats » : exer est une date (2024-01-01…)
        w.writerow(['' if l.get(c) is None else l.get(c) for c in COLS])
print(f'{SORTIE} : {total} lignes, sommes recoupées avec le serveur ({", ".join(c + "=" + format(float(agg[c] or 0), ".2f") for c in ["obnetdeb", "obnetcre"])})')
