"""Recoupe la lecture d'une balance DGFiP avec les agrégats publiés par l'OFGL (même source, traitement indépendant).
Formules OFGL simples (sommes de DNxxx / CNxxx) évaluées sur la balance ; DN = débit net budgétaire, CN = crédit net."""
import csv, json, re, sys
from decimal import Decimal
bal, ofgl, formules = sys.argv[1], sys.argv[2], sys.argv[3]
rows = list(csv.DictReader(open(bal, encoding='utf-8'), delimiter=';')); nomen = rows[0]['nomen']
O = {x['agregat']: Decimal(str(x['montant'])) for x in json.load(open(ofgl))}
F = {}
for x in json.load(open(formules)):
    if x['type_calcul'] == 'Agrégat brut' and x['nomenclatures'] == nomen and re.fullmatch(r'[\sDCN0-9+\-]+', x['formule'] or ''):
        F.setdefault(x['agregat'], set()).add(x['formule'].strip())
# définitions vérifiées : DN/CN = solde net des opérations budgétaires (débit − crédit, ou l'inverse) ; D/C = réel (budgétaire − ordre)
X = lambda r, k: Decimal(r[k] or '0')
def valeur(r, typ):
    if typ == 'DN': return X(r, 'obnetdeb') - X(r, 'obnetcre')
    if typ == 'CN': return X(r, 'obnetcre') - X(r, 'obnetdeb')
    if typ == 'D': return X(r, 'obnetdeb') - X(r, 'oobdeb')
    return X(r, 'obnetcre') - X(r, 'oobcre')
def evaluer(f, _=None):
    tot = Decimal(0)
    for signe, typ, pref in re.findall(r'([+-]?)\s*(DN|CN|D|C)(\d+)', f):
        v = sum((valeur(r, typ) for r in rows if r['compte'].startswith(pref)), Decimal(0)); tot += -v if signe == '-' else v
    return tot
ok = ko = 0
for ag, fs in sorted(F.items()):
    if ag not in O: continue
    res = [(f, evaluer(f)) for f in sorted(fs)]
    bons = [(f, v) for f, v in res if abs(v - O[ag]) < Decimal('0.02')]
    f, v = (bons or res)[0]; m = 'OK' if bons else 'ÉCART'
    ok += bool(bons); ko += not bons
    print(f'{m:6} {ag:45} OFGL {O[ag]:>14} | balance {v:>14} | {f}')
print(f'{rows[0]["lbudg"]} : {ok} agrégats recoupés au centime, {ko} écart(s)')
