#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Télécharge les données publiques embarquées dans l'outil (licence ouverte Etalab 2.0).
   python3 outils/telecharger_donnees.py <dossier> [--essai]
   puis   node --max-old-space-size=6000 outils/donnees_officielles.js <dossier>/csv <AAAA-MM-JJ>
   --essai : trois lignes par jeu, pour vérifier que les adresses et les colonnes n'ont pas changé.
   Un fichier déjà complet n'est pas repris. Compter environ une demi-heure et 2 Go de disque."""
import json, pathlib, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
AN = 2025                                                  # dernière année de balances publiée ; la changer aussi dans donnees_officielles.js
OFGL = 'https://data.ofgl.fr/api/explore/v2.1/catalog/datasets/'
DGFIP = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/'
GEO = 'https://geo.api.gouv.fr/'
if len(sys.argv) < 2: sys.exit(__doc__)
ESSAI = '--essai' in sys.argv
R = pathlib.Path(sys.argv[1]); S = R / 'csv'; S.mkdir(parents=True, exist_ok=True)

AGREGATS = ["Recettes de fonctionnement", "Dépenses de fonctionnement", "Frais de personnel", "Achats et charges externes", "Dépenses d'intervention", "Charges financières",
  "Impôts et taxes", "Impôts locaux", "Concours de l'Etat", "Dotation globale de fonctionnement", "Ventes de biens et services", "Epargne brute", "Epargne nette", "Dépenses d'équipement",
  "Recettes d'investissement hors emprunts", "Emprunts hors GAD", "Remboursements d'emprunts hors GAD", "Encours de dette", "Fonds de roulement", "FCTVA"]
liste = lambda L: '(' + ','.join('"%s"' % x for x in L) + ')'
AG = 'agregat in ' + liste(AGREGATS) + ' and type_de_budget="Budget principal"'
MVT = '(obnetdeb!=0 or obnetcre!=0 or oobdeb!=0 or oobcre!=0)'
DOT = ["Montant Dotation DGF", "Montant Dotation forfaitaire", "Montant Dotation DSR", "Montant Dotation DNP", "Montant Dotation DSU", "Population DGF", "Population INSEE",
  "Attribution de compensation de la commune", "Dotation DPEL", "Montant dotation biodiversité et aménités rurales", "Potentiel financier", "Effort fiscal"]
DOTG = ["Montant DGF", "Montant Dotation intercommunalité", "Montant de la CPS après écrêtement des EPCI", "Montant du prélèvement DILICO", "Montant de reversement DILICO N-1", "Population DGF", "Population Insee"]

def lire(url, **q):
    return urllib.request.urlopen(url + ('?' + urllib.parse.urlencode(q) if q else ''), timeout=900)

def csv(t):
    nom, base, select, where = t; f = S / nom; fini = S / (nom + '.ok')
    if fini.exists() and not ESSAI: return nom + ' : déjà là'
    q = dict(select=select, where=where, delimiter=';', with_bom='false')
    if ESSAI: q['limit'] = 3; f = S / ('essai_' + nom)
    for essai in range(3):
        try:
            with lire(base + '/exports/csv', **q) as r, open(f, 'wb') as o:
                while (b := r.read(1 << 20)): o.write(b)
            n = sum(1 for _ in open(f, 'rb')) - 1
            if n < 1: raise RuntimeError('aucune ligne')
            if not ESSAI: fini.write_text(str(n))
            return '%s : %d lignes' % (nom, n)
        except Exception as e:
            err = e; time.sleep(5 * (essai + 1))
    return 'ÉCHEC %s : %s' % (nom, err)

COL = 'exer,siren,nomen,lbudg,compte,obnetdeb,obnetcre,oobdeb,oobcre'
T = [('gfp_ag.csv', OFGL + 'ofgl-base-gfp', 'exer,siren,epci_name,nat_juridique,dep_code,ptot,agregat,montant', AG),
     ('syn_ag.csv', OFGL + 'ofgl-base-syndicats', 'exer,siren,synd_name,dep_current_code,agregat,montant', AG),
     ('dot_gfp.csv', OFGL + 'dotations-gfp', 'exercice,siren,nom_epci,variable,valeur', 'year(exercice)>=%d and variable in %s' % (AN - 1, liste(DOTG))),
     ('fisc.csv', OFGL + 'base-fiscale-simplifiee', 'exer,insee_n,dispositif_fiscal,destinataire,base,taux_net,taux_vote,produit', 'exer="%d" and destinataire="Commune"' % AN),
     ('bal_gfp.csv', DGFIP + 'balances-comptables-des-groupements-a-fiscalite-propre-depuis-2010', COL, 'exer="%d" and cbudg="1" and %s' % (AN, MVT)),
     ('bal_syn.csv', DGFIP + 'balances-comptables-des-syndicats-depuis-2010', COL, 'year(exer)=%d and cbudg="1" and %s' % (AN, MVT))]
T += [('dot_com_%d.csv' % y, OFGL + 'dotations-communes', 'exercice,code_insee,variable,valeur', 'year(exercice)=%d and variable in %s' % (y, liste(DOT))) for y in (AN - 1, AN, AN + 1)]
T += [('com_ag_%d.csv' % y, OFGL + 'ofgl-base-communes', 'exer,insee,siren,com_name,dep_code,epci_code,ptot,rural,touristique,agregat,montant', 'year(exer)=%d and %s' % (y, AG)) for y in range(2018, AN + 1)]
# la balance des communes est trop longue pour un seul export : seize lots de départements de taille voisine
bal = DGFIP + 'balances-comptables-des-communes-en-%d' % AN
with lire(bal + '/records', select='ndept,count(*) as n', group_by='ndept', limit=120) as r:
    deps = sorted(((x['n'], x['ndept']) for x in json.load(r)['results']), reverse=True)
lots = [[0, []] for _ in range(16)]
for n, d in deps: m = min(lots); m[0] += n; m[1].append(d)
T += [('bal_com_%d.csv' % (i + 1), bal, 'ndept,insee,siren,nomen,lbudg,compte,obnetdeb,obnetcre,oobdeb,oobcre', 'cbudg="1" and ndept in %s and %s' % (liste(l[1]), MVT)) for i, l in enumerate(lots)]
for nom, url in [('communes.json', 'communes?fields=nom,code,siren,codeEpci,codeDepartement,codesPostaux,centre,population&format=json'), ('epcis.json', 'epcis?fields=nom,code,codesDepartements,population,centre'), ('deps.json', 'departements?fields=nom,code')]:
    with lire(GEO + url) as r: d = json.load(r)
    if not ESSAI: (R / nom).write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8')
    print(nom, ':', len(d))
with ThreadPoolExecutor(4) as X:
    L = list(X.map(csv, T))
print('\n'.join(L)); sys.exit(any(x.startswith('ÉCHEC') for x in L))
