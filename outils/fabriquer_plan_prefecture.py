#!/usr/bin/env python3
"""Plan de comptes M57 des vérifications avant l'envoi en préfecture (RG-103), à partir des fichiers officiels de TotEM.

    python3 outils/fabriquer_plan_prefecture.py DOSSIER_DES_XML

Le dossier contient :
  plan_<année>_M57_<A|D|P>.xml   les « planDeCompte.xml » de http://odm-budgetaire.org/composants/normes/<année>/M57/<M57_A|M57_D|M57_P>/
  libelles_M57_<A|D>.xml         les « libellePlanCompte.xml » du dernier exercice, dans l'archive « print » de
                                 http://odm-budgetaire.org/composants/remat/<année>/M57/<M57_A|M57_D>/
Les deux exercices les plus récents sont gardés. Lancer d'abord outils/fabriquer_chapitres_m57.py sur le même dossier.

Écrit :
  src/reglages/plan-prefecture.json   comptes utilisables par sens (réel, ordre), par plan et par exercice ; fonctions
  src/reglages/plan-m57.json          libellés ajoutés pour les comptes nouveaux (rien n'est retiré)
  src/coeur/coeur.js                  exercice du plan (PLAN_M57_EXERCICE)
"""
import json, pathlib, re, sys
import xml.etree.ElementTree as ET

R = pathlib.Path(__file__).resolve().parent.parent
D = pathlib.Path(sys.argv[1])
SENS = ('DR', 'RR', 'DOES', 'ROES', 'DOIS', 'ROIS')   # dépense et recette réelles, d'ordre entre sections, d'ordre dans la section
ans = sorted({int(f.name[5:9]) for f in D.glob('plan_20??_M57_?.xml')})[-2:]


def lire(an, p):
    C, F = {}, []
    racine = ET.parse(D / ('plan_%d_M57_%s.xml' % (an, p))).getroot()
    for c in racine.iter('Compte'):
        C.setdefault(c.get('Code'), dict(c.attrib))
    return C


def masque(c):
    """0 : regroupement ; -1 : supprimé ; sinon un bit par usage permis"""
    if c is None: return None
    if c.get('Supprime') == '1': return -1
    return sum(1 << i for i, k in enumerate(SENS) if c.get(k))


P = {(an, p): lire(an, p) for an in ans for p in 'ADP'}
codes = sorted({k for C in P.values() for k in C if k[0] in '01234567' and k != '0'})
groupes = {}
for k in codes:
    s = ['' if m is None else 'x' if m < 0 else str(m) for m in (masque(P[(an, p)].get(k)) for an in ans for p in 'AD')]
    if not any(s) or all(x in ('', '0') for x in s): continue   # regroupements : déduits des comptes qu'ils contiennent
    groupes.setdefault(','.join(s), []).append(k)
fonctions = {}
ns = '{http://www.minefi.gouv.fr/cp/demat/docbudgetaire}'
for p in 'AD':
    f = D / ('libelles_M57_%s.xml' % p)
    if not f.exists(): raise SystemExit('Il manque ' + f.name + ' (libellePlanCompte.xml, dans l’archive print du même plan).')
    fonctions[p] = sorted({c.get('Code') for c in ET.parse(f).getroot().find(ns + 'CodeFonctionnel').iter(ns + 'Compte')})
sortie = {'exercices': ans, 'plans': ['A', 'D'], 'usages': list(SENS), 'groupes': {k: ' '.join(v) for k, v in groupes.items()}, 'fonctions': {k: ' '.join(v) for k, v in fonctions.items()}}
(R / 'src/reglages/plan-prefecture.json').write_text(json.dumps(sortie, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')

# libellés : seulement ceux qui manquent, avec le libellé du compte au-dessus quand celui du compte ne suffit pas
net = lambda t: re.sub(r'\s+', ' ', (t or '').replace('&#8211;', '–').replace("''", '’').replace("'", '’')).strip()
chemin = R / 'src/reglages/plan-m57.json'
plan = json.loads(chemin.read_text(encoding='utf-8'))
tous = {}
for an in ans:
    for p in 'PAD': tous.update({k: net(c.get('Libelle')) for k, c in P[(an, p)].items()})
ajouts = 0
for k in codes:
    if k in plan or k[0] not in '12467' or not tous.get(k): continue
    if not any((masque(P[(an, p)].get(k)) or 0) > 0 for an in ans for p in 'ADP'): continue
    t = tous[k]
    if len(t) < 45:
        haut = next((tous[k[:i]] for i in range(len(k) - 1, 1, -1) if k[:i] in tous and len(tous[k[:i]]) > 12 and tous[k[:i]] != t), '')
        if haut: t = haut + ' - ' + (t[0].lower() if t[1:2].islower() else t[0]) + t[1:]
    plan[k] = t; ajouts += 1
chemin.write_text(json.dumps(dict(sorted(plan.items())), ensure_ascii=False), encoding='utf-8')

c = (R / 'src/coeur/coeur.js').read_text(encoding='utf-8')
c = re.sub(r'const PLAN_M57_EXERCICE = \d+;', 'const PLAN_M57_EXERCICE = %d;' % ans[-1], c)
(R / 'src/coeur/coeur.js').write_text(c, encoding='utf-8')
print('exercices', ans, '·', sum(len(v) for v in groupes.values()), 'comptes utilisables en', len(groupes), 'groupes ·', {k: len(v) for k, v in fonctions.items()}, 'fonctions ·', ajouts, 'libellés ajoutés ·', (R / 'src/reglages/plan-prefecture.json').stat().st_size, 'octets')
