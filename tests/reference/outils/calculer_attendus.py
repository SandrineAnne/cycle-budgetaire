#!/usr/bin/env python3
"""Oracle indépendant de l'outil : réalisé réel par chapitre, calculé directement depuis une balance DGFiP et le plan
de comptes officiel de son exercice et de sa déclinaison (M57 abrégée → M57_A, M57 développée → M57_P puis M57_D).

Règles (instruction M57, colonnes DGFiP) :
- réel d'un compte = opérations budgétaires nettes − opérations d'ordre budgétaires, au débit et au crédit ;
- un montant au débit va au chapitre réel de dépense du compte (DR) ; au crédit, au chapitre réel de recette (RR) ;
- si le côté mouvementé n'a pas de chapitre réel, c'est une annulation ou une réduction : en moins sur l'autre côté ;
- un compte sans aucun chapitre réel ne porte pas d'exécution réelle (il est signalé s'il en porte).
Usage : calculer_attendus.py BALANCE.csv PLANS_DIR → JSON sur la sortie standard."""
import csv, json, sys, collections
import xml.etree.ElementTree as ET
from decimal import Decimal

bal, plans = sys.argv[1], sys.argv[2]
rows = list(csv.DictReader(open(bal, encoding='utf-8'), delimiter=';'))
exer, nomen = rows[0]['exer'][:4], rows[0]['nomen']
decl = ['A'] if nomen.upper().startswith('M57A') else ['P', 'D']
plan = {}
for d in reversed(decl):
    try:
        for c in ET.parse(f'{plans}/plan_{exer}_M57_{d}.xml').getroot().iter('Compte'):
            plan[c.get('Code')] = (c.get('DR', '') or '', c.get('RR', '') or '')
    except (FileNotFoundError, ET.ParseError): pass
SECTION = {}
for d in decl:
    try:
        for ch in ET.parse(f'{plans}/plan_{exer}_M57_{d}.xml').getroot().iter('Chapitre'): SECTION.setdefault(ch.get('Code'), ch.get('Section'))
    except (FileNotFoundError, ET.ParseError): pass
D = lambda x: Decimal(x or '0')
par = collections.defaultdict(Decimal); detail = collections.defaultdict(Decimal); hors_plan, ordre_mouvemente, ordre_total = [], [], Decimal(0)
for r in rows:
    c = r['compte'].strip()
    ordre_total += D(r['oobdeb']) + D(r['oobcre'])
    if c not in plan:
        if D(r['obnetdeb']) - D(r['oobdeb']) or D(r['obnetcre']) - D(r['oobcre']): hors_plan.append(c)
        continue
    dr, rr = plan[c]
    for cote, m in (('D', D(r['obnetdeb']) - D(r['oobdeb'])), ('C', D(r['obnetcre']) - D(r['oobcre']))):
        if not m: continue
        ch, autre = (dr, rr) if cote == 'D' else (rr, dr)
        if ch: par[('D' if cote == 'D' else 'R', ch)] += m; detail[('D' if cote == 'D' else 'R', ch, c)] += m
        elif autre: par[('R' if cote == 'D' else 'D', autre)] -= m; detail[('R' if cote == 'D' else 'D', autre, c)] -= m
        else: ordre_mouvemente.append(c)
chap = {f'{s}|{ch}': str(v) for (s, ch), v in sorted(par.items()) if v}
tot = collections.defaultdict(Decimal)
for (s, ch), v in par.items(): tot[('investissement' if SECTION.get(ch) == 'I' else 'fonctionnement') + '|' + s] += v
print(json.dumps({'collectivite': rows[0]['lbudg'], 'exercice': int(exer), 'nomenclature': nomen, 'lignes_balance': len(rows),
                  'par_chapitre': chap, 'par_compte': {f'{s}|{ch}|{c}': str(v) for (s, ch, c), v in sorted(detail.items()) if v}, 'totaux': {k: str(v) for k, v in sorted(tot.items())},
                  'comptes_hors_plan': sorted(set(hors_plan)), 'comptes_sans_chapitre_reel_mouvementes': sorted(set(ordre_mouvemente)),
                  'operations_ordre_ecartees': str(ordre_total)}, ensure_ascii=False, indent=1))
