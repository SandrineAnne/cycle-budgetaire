#!/usr/bin/env python3
"""Balances d'essai FICTIVES couvrant tout le plan de comptes M57 (une par déclinaison : développée, abrégée).

Chaque compte feuille du plan officiel de l'exercice reçoit une ligne, aux montants déterministes :
- compte avec chapitre réel : mouvements au débit ET au crédit (le côté sans chapitre réel exerce la règle des annulations),
  une part d'ordre là où le plan prévoit un chapitre d'ordre de ce côté, des centimes, et parfois moins d'un euro ;
- compte sans chapitre réel : mouvements d'ordre seulement (le réel est nul).
Ces balances complètent les budgets réels : elles éprouvent la règle sur chacun des ~2 000 comptes, des deux côtés.
Usage : fabriquer_balances_essai.py DOSSIER_PLANS"""
import pathlib, sys
import xml.etree.ElementTree as ET

REF = pathlib.Path(__file__).resolve().parents[1]; PLANS = sys.argv[1]
H = ['exer', 'ident', 'ndept', 'lbudg', 'insee', 'cbudg', 'ctype', 'cstyp', 'nomen', 'siren', 'cregi', 'cacti', 'secteur', 'finess', 'codbud1',
     'categ', 'bal', 'compte', 'bedeb', 'becre', 'obnetdeb', 'obnetcre', 'onbdeb', 'onbcre', 'oobdeb', 'oobcre', 'sd', 'sc']
for nomen, decl in (('M57', ['D', 'P']), ('M57A', ['A'])):
    plan = {}
    for d in decl:
        for c in ET.parse(f'{PLANS}/plan_2024_M57_{d}.xml').getroot().iter('Compte'): plan.setdefault(c.get('Code'), c.attrib)
    parents = {k[:i] for k in plan for i in range(1, len(k))}
    lignes = []
    for i, code in enumerate(sorted(k for k in plan if k not in parents and k[0] not in '09')):
        a = plan[code]; reel = a.get('DR') or a.get('RR')
        deb = round(100 + (i * 7919 % 100000) / 100, 2); cre = round((i * 104729 % 50000) / 100, 2)
        if i % 13 == 0: cre = 0.37                                     # montants de moins d'un euro
        if i % 17 == 0: deb = 0.42
        if reel:
            od = round(deb * 0.25, 2) if (a.get('DOES') or a.get('DOIS')) else 0.0
            oc = round(cre * 0.25, 2) if (a.get('ROES') or a.get('ROIS')) else 0.0
            obd, obc = round(deb + od, 2), round(cre + oc, 2)
        else:
            od, oc = deb, cre; obd, obc = deb, cre                      # ordre seulement : réel nul
        v = {k: '' for k in H}
        v.update(exer='2024', ident='00000000000000', ndept='000', lbudg=f'BALANCE D ESSAI FICTIVE - TOUS LES COMPTES {nomen}', insee='000', cbudg='1',
                 ctype='101', cstyp='00', nomen=nomen, siren='000000000', cregi='000', cacti='40', categ='Commune', bal='DEF', compte=code,
                 bedeb='0.0', becre='0.0', obnetdeb=f'{obd}', obnetcre=f'{obc}', onbdeb='0.0', onbcre='0.0', oobdeb=f'{od}', oobcre=f'{oc}', sd='0.0', sc='0.0')
        lignes.append(';'.join(v[k] for k in H))
    f = REF / 'balances' / f'essai_tous-comptes-{nomen.lower()}_2024.csv'
    f.write_text(';'.join(H) + '\n' + '\n'.join(lignes) + '\n', encoding='utf-8')
    print(f.name, len(lignes), 'comptes')
