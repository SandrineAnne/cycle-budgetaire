# -*- coding: utf-8 -*-
"""Démo de la version publique (RG-34) : budget FICTIF d'une « Communauté de communes de démonstration »,
exercice 2027 arrêté au 30/11/2027, au format du modèle à remplir (compte, fonction, service, BP, DM, engagé,
réalisé, proposition 2028, réalisé 2026). Montants tirés au hasard autour d'ordres de grandeur plausibles.
Lancer : python3 outils/fabriquer_demo_collectivite.py"""
import random, pathlib
random.seed(2027)
R = pathlib.Path(__file__).resolve().parent.parent
# (section, sens, compte, libellé, fonction, service, BP 2027 en euros, taux de consommation au 30/11, évolution 2028)
L = [
 ('F','D','60611','Eau et assainissement','020','Administration générale',18000,.82,.03),
 ('F','D','60612','Énergie, électricité','020','Administration générale',96000,1.06,.12),
 ('F','D','60612','Énergie, électricité','325','Culture et sport',142000,1.04,.10),
 ('F','D','6064','Fournitures administratives','020','Administration générale',22000,.71,0),
 ('F','D','611','Contrats de prestations de services (collecte des déchets)','721','Déchets',2350000,.88,.04),
 ('F','D','611','Contrats de prestations de services (accueil de loisirs)','421','Petite enfance et jeunesse',410000,.86,.02),
 ('F','D','6156','Maintenance','020','Administration générale',64000,.79,.05),
 ('F','D','615231','Entretien et réparations de voiries','844','Voirie',380000,.62,-.05),
 ('F','D','6232','Fêtes et cérémonies','33','Culture et sport',28000,.93,-.10),
 ('F','D','6245','Transport à la demande','815','Mobilités',190000,.81,.06),
 ('F','D','6283','Frais de nettoyage des locaux','020','Administration générale',75000,.84,.03),
 ('F','D','6288','Autres services extérieurs (tourisme)','63','Économie et tourisme',56000,.58,0),
 ('F','D','64111','Personnel titulaire','020','Ressources humaines',2480000,.89,.035),
 ('F','D','64131','Personnel non titulaire','421','Ressources humaines',620000,.93,.02),
 ('F','D','6451','Cotisations à l’URSSAF','020','Ressources humaines',690000,.90,.03),
 ('F','D','6453','Cotisations aux caisses de retraite','020','Ressources humaines',760000,.90,.04),
 ('F','D','65311','Indemnités des élus','021','Administration générale',142000,.91,0),
 ('F','D','6561','Contribution au syndicat de traitement des déchets','721','Déchets',1180000,.75,.06),
 ('F','D','6561','Contribution au syndicat de rivières (GEMAPI)','734','Environnement',210000,1.0,.08),
 ('F','D','65748','Subventions aux associations','40','Culture et sport',185000,.80,-.03),
 ('F','D','65748','Subventions aux associations (économie, emploi)','62','Économie et tourisme',95000,.64,0),
 ('F','D','657363','Subvention au CIAS','40','Action sociale',320000,.75,.05),
 ('F','D','739211','Attributions de compensation','01','Finances',3150000,.83,0),
 ('F','D','7392221','Fonds de péréquation (FPIC)','01','Finances',165000,1.0,.04),
 ('F','D','66111','Intérêts des emprunts','01','Finances',212000,.87,-.06),
 ('F','R','73111','Impôts directs locaux (taxes foncières, CFE)','01','Finances',4650000,.71,.025),
 ('F','R','7351','Fraction de TVA (ancienne taxe d’habitation)','01','Finances',3350000,.72,.03),
 ('F','R','73133','Taxe d’enlèvement des ordures ménagères','721','Déchets',3420000,.70,.04),
 ('F','R','73136','Taxe GEMAPI','734','Environnement',205000,.70,.05),
 ('F','R','741124','Dotation d’intercommunalité','01','Finances',980000,.92,-.02),
 ('F','R','741126','Dotation de compensation','01','Finances',1310000,.92,-.03),
 ('F','R','747818','Participations d’autres organismes (CAF)','421','Petite enfance et jeunesse',540000,.48,.03),
 ('F','R','7066','Redevances des services à caractère social','421','Petite enfance et jeunesse',395000,.83,.02),
 ('F','R','706888','Autres prestations de services (déchèteries)','721','Déchets',165000,.88,.05),
 ('F','R','752','Revenus des immeubles (pépinière d’entreprises)','632','Économie et tourisme',118000,.85,.02),
 ('I','D','2031','Frais d’études (schéma de mobilité)','815','Mobilités',120000,.30,-.40),
 ('I','D','2041412','Fonds de concours aux communes (bâtiments)','01','Finances',450000,.40,.10),
 ('I','D','20422','Subventions habitat privé (OPAH)','552','Habitat',260000,.35,.15),
 ('I','D','2128','Aménagements de terrains (déchèterie)','721','Déchets',380000,.55,.30),
 ('I','D','21351','Installations générales (gymnase intercommunal)','325','Culture et sport',520000,.66,-.20),
 ('I','D','21828','Matériel de transport (bennes)','721','Déchets',310000,.97,-.50),
 ('I','D','21838','Matériel informatique','020','Administration générale',85000,.72,.10),
 ('I','D','2313','Constructions en cours (pôle petite enfance)','421','Petite enfance et jeunesse',1650000,.28,.45),
 ('I','D','2315','Travaux de voirie (zone d’activités)','632','Économie et tourisme',940000,.52,-.15),
 ('I','D','2315','Travaux de voirie communautaire','844','Voirie',720000,.61,.05),
 ('I','D','1641','Remboursement du capital des emprunts','01','Finances',690000,.88,.03),
 ('I','R','10222','FCTVA','01','Finances',480000,.62,.10),
 ('I','R','1321','Subventions de l’État (DETR, pôle petite enfance)','421','Petite enfance et jeunesse',620000,.20,.30),
 ('I','R','1322','Subventions de la Région (zone d’activités)','632','Économie et tourisme',310000,.45,-.20),
 ('I','R','1323','Subventions du Département (gymnase)','325','Culture et sport',180000,.50,-.30),
 ('I','R','1641','Emprunts en euros','01','Finances',1500000,0.0,.20),
]
DM = {('60612','020'):18000,('60612','325'):22000,('2031','815'):-40000,('2313','421'):-300000,('6561','734'):12000}
def arr(x, p=100): return int(round(x / p) * p)
H = ['Section','Sens','Chapitre','Compte','Libellé','Fonction','Service','BP 2027','DM 2027','Engagé 2027','Réalisé 2027','Proposition 2028','Réalisé 2026']
rows = [H]
for sec, sens, cpt, lib, fct, svc, bp, taux, ev in L:
    bp = arr(bp * random.uniform(.96, 1.04))
    dm = DM.get((cpt, fct), 0)
    vo = bp + dm
    re = arr(vo * taux * random.uniform(.97, 1.03)) if taux else 0
    en = max(re, arr(vo * min(1.08, taux + random.uniform(.02, .12)))) if sens == 'D' else ''
    pr = arr(vo * (1 + ev) * random.uniform(.98, 1.02))
    r1 = arr(bp * random.uniform(.86, 1.02))
    rows.append(['Fonctionnement' if sec == 'F' else 'Investissement', 'Dépense' if sens == 'D' else 'Recette', '', cpt, lib, fct, svc,
                 bp, dm or '', en, re, pr, r1])
out = R / 'demo/collectivite/budget_cc_demonstration_2027-11-30.csv'
out.write_text('﻿' + '\r\n'.join(';'.join(str(c) for c in r) for r in rows), encoding='utf-8')
print(out, len(rows) - 1, 'lignes')
