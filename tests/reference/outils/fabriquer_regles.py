#!/usr/bin/env python3
"""Règles de calcul nommées (tests/reference/regles.json) : chaque correction devient un cas de non-régression qui dit,
s'il casse, quelle règle est en cause et pourquoi.

Chaque règle porte une mini-balance : de préférence une ligne RÉELLE, recopiée depuis un budget de référence dont
l'empreinte est contrôlée ; sinon une ligne fictive signalée comme telle. Le résultat attendu est calculé hors de
l'outil par l'oracle (calculer_attendus.oracle), avec le plan de comptes officiel.
Usage : fabriquer_regles.py DOSSIER_PLANS"""
import csv, json, pathlib, sys
from calculer_attendus import oracle

ICI = pathlib.Path(__file__).resolve().parent; REF = ICI.parent; PLANS = sys.argv[1]
COLS = ['exer', 'compte', 'lbudg', 'nomen', 'obnetdeb', 'obnetcre', 'oobdeb', 'oobcre']
ATT = {c['id']: c for c in json.load(open(REF / 'attendus.json', encoding='utf-8'))['cas']}


def reelles(cas, *comptes):
    rows = list(csv.DictReader(open(REF / ATT[cas]['fichier'], encoding='utf-8'), delimiter=';'))
    out = [{k: r[k] for k in COLS} for r in rows if r['compte'] in comptes]
    assert len(out) == len(comptes), (cas, comptes)
    return out, f"{ATT[cas]['collectivite']} (budget réel {ATT[cas]['exercice']}), compte{'s' if len(comptes) > 1 else ''} {', '.join(comptes)}"


def fictive(nomen, *lignes):
    return [dict(zip(COLS, ['2024', c, 'EXEMPLE FICTIF', nomen, d, cr, od, oc])) for c, d, cr, od, oc in lignes], 'exemple fictif (aucun budget de référence ne porte ce cas)'


R = [
    ('R01', 'Un crédit sur une immobilisation est une recette d’investissement',
     'Au crédit, le compte d’immobilisation a son propre chapitre de recette réelle (RR) : ce n’est pas une dépense en moins.', *reelles('commune_paimpont_2024', '2152')),
    ('R02', 'Un remboursement de subvention reçue est une dépense d’investissement (chapitre 13)',
     'Au débit, le compte de subvention a son propre chapitre de dépense réelle (DR) : ce n’est pas une recette en moins.', *fictive('M57', ('13151', '1500', '0', '0', '0'))),
    ('R03', 'Une atténuation de charges (variation de stocks, rabais, remises) est une recette au chapitre 013',
     'Au crédit, ces comptes de charges ont le chapitre de recette 013 : avant la 1.13.0, ils étaient déduits du chapitre 011.', *reelles('syndicat_smictom-centre-ouest-35_2024', '6037')),
    ('R04', 'Les remboursements sur rémunérations (6419) sont une recette au chapitre 013',
     'Le compte 6419 n’a qu’un chapitre de recette réelle (013).', *reelles('commune_villefranche-de-rouergue_2024', '6419')),
    ('R05', 'Les opérations sous mandat (458) sont lues, en investissement',
     'Les comptes 458x sont budgétaires (chapitres 4581 et 4582) : avant la 1.13.0, ils étaient ignorés.', *reelles('commune_villefranche-de-rouergue_2024', '4581')),
    ('R06', 'Les travaux d’office et opérations pour compte de tiers (454) sont lus, en investissement',
     'Les comptes 454x ont leur chapitre réel : avant la 1.13.0, ils étaient ignorés.', *reelles('commune_villefranche-de-rouergue_2024', '45411')),
    ('R07', 'Une provision semi-budgétaire (6817) est une dépense réelle au chapitre 68',
     'En M57, les provisions de droit commun sont semi-budgétaires : dépense réelle, sans recette d’ordre. Avant la 1.13.0, elles étaient écartées.', *reelles('commune_villefranche-de-rouergue_2024', '6817')),
    ('R08', 'Les opérations d’ordre sont retirées : seul le réel est compté',
     'Réel = opérations budgétaires nettes − opérations d’ordre (colonnes oob) ; un amortissement (6811) n’a que de l’ordre.', *reelles('commune_villefranche-de-rouergue_2024', '2111', '6811')),
    ('R09', 'Une annulation de mandat vient en moins sur la dépense',
     'Au crédit d’un compte de charge sans chapitre de recette, le montant réduit la dépense de son chapitre.', *fictive('M57', ('60611', '1000.00', '120.00', '0', '0'))),
    ('R10', 'Les reversements de fiscalité (739) sont une dépense au chapitre 014',
     'Attributions de compensation, FNGIR, FPIC… : chapitre 014 « atténuations de produits », en dépense.', *reelles('interco_cc-broceliande_2024', '739211')),
    ('R11', 'Les frais des groupes d’élus relèvent du chapitre 6586',
     'Le chapitre 656 n’existe pas en M57 : avant la 1.13.0, ces comptes y étaient rangés à tort.', *fictive('M57', ('65861', '500.00', '0', '0', '0'))),
    ('R12', 'L’ordre est retiré aussi au débit (travaux : part d’ordre des intégrations)',
     'Un compte de travaux porte du réel et de l’ordre au débit : seul le réel (opérations nettes − ordre) est une dépense.', *reelles('commune_villefranche-de-rouergue_2024', '2313')),
    ('R13', 'Les subventions d’équipement versées (204) sont des dépenses d’investissement',
     'Le chapitre 204 relève de la section d’investissement.', *reelles('commune_villefranche-de-rouergue_2024', '20422')),
    ('R14', 'Les montants de moins d’un euro sont comptés, au centime',
     'Aucun seuil : seuls les montants nuls (moins d’un demi-centime) sont ignorés.', *fictive('M57', ('60611', '0.42', '0', '0', '0'))),
]
regles = []
for rid, titre, pourquoi, lignes, source in R:
    o = oracle(lignes, PLANS)
    if o['comptes_hors_plan'] or o['comptes_sans_chapitre_reel_mouvementes']: raise SystemExit(f'{rid} : compte hors plan')
    regles.append({'id': rid, 'titre': titre, 'pourquoi': pourquoi, 'source': source, 'balance': [COLS] + [[l[k] for k in COLS] for l in lignes],
                   'attendu': {'lignes': o['par_ligne']}})
# lecture du fichier : exercice publié en date, nomenclature, balance hors M57
smictom, src = reelles('syndicat_smictom-centre-ouest-35_2024', '6817')
smictom[0]['exer'] = '2024-01-01'                                    # tel que publié par le jeu des syndicats (colonne de type date)
regles.append({'id': 'R15', 'titre': 'L’exercice publié en date (« 2024-01-01 ») est bien lu', 'pourquoi': 'Le jeu DGFiP des syndicats publie l’exercice comme une date : avant la 1.13.0, l’outil ne le reconnaissait pas.',
               'source': src + ', exercice tel que publié', 'balance': [COLS] + [[smictom[0][k] for k in COLS]], 'attendu': {'exercice': 2024}})
paimpont, src = reelles('commune_paimpont_2024', '6419')
regles.append({'id': 'R16', 'titre': 'La nomenclature de la balance est lue (ici M57 abrégée)', 'pourquoi': 'L’instruction budgétaire change les chapitres : l’outil doit savoir laquelle s’applique.',
               'source': src, 'balance': [COLS] + [[paimpont[0][k] for k in COLS]], 'attendu': {'nomenclature': 'M57A', 'hors_m57': False}})
m14 = dict(paimpont[0], nomen='M14')
regles.append({'id': 'R17', 'titre': 'Une balance hors M57 (ici M14) est signalée', 'pourquoi': 'L’outil range les comptes selon la M57 : pour une autre instruction, les chapitres sont approximatifs et l’utilisateur doit être prévenu.',
               'source': src + ', nomenclature remplacée par M14', 'balance': [COLS] + [[m14[k] for k in COLS]], 'attendu': {'nomenclature': 'M14', 'hors_m57': True}})
json.dump({'format': 'cycle-budgetaire-regles', 'version': 1, 'regles': regles}, open(REF / 'regles.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'regles.json : {len(regles)} règles nommées')
for r in regles: print(' ', r['id'], r['titre'], '→', r['attendu'])
