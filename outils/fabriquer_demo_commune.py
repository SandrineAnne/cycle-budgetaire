# -*- coding: utf-8 -*-
"""Exemple « Valmorin-sur-Test », commune INVENTÉE de 940 habitants, chiffres au 30 novembre. {N} est remplacé par l'outil :
l'exemple montre toujours la dernière année arrêtée fin novembre. Montants écrits à la main, sans lien avec une commune réelle.
Lancer : python3 outils/fabriquer_demo_commune.py"""
import pathlib
R = pathlib.Path(__file__).resolve().parent.parent
# section, sens, compte, libellé, fonction, service, BP, DM, engagé, réalisé, proposition N+1, réalisé N-1
L = [
('F','D','60611','Eau de la mairie et de l’école','020','Mairie',3200,0,2900,2800,3300,3050),
('F','D','60612','Électricité de l’école','212','École',14000,0,16100,14900,15800,13900),
('F','D','60612','Électricité de l’éclairage public','512','Voirie et espaces verts',16000,0,18200,17100,14500,15700),
('F','D','60612','Électricité de la mairie','020','Mairie',6000,0,5700,5400,6100,5600),
('F','D','60621','Fioul de l’école','212','École',9000,0,8600,8200,9200,8800),
('F','D','60622','Carburant','845','Voirie et espaces verts',4200,0,4100,3900,4300,4050),
('F','D','60623','Repas de la cantine','281','Cantine',31000,1500,30600,28900,33500,30200),
('F','D','60631','Produits d’entretien','020','Mairie',2800,0,2600,2500,2800,2700),
('F','D','60632','Petit outillage','845','Voirie et espaces verts',5200,0,4900,4700,5000,4600),
('F','D','60633','Fournitures de voirie','845','Voirie et espaces verts',6000,0,4100,4100,6000,5200),
('F','D','6064','Fournitures de bureau','020','Mairie',1500,0,1350,1300,1500,1450),
('F','D','6067','Fournitures scolaires','212','École',4200,0,4150,4150,4300,4100),
('F','D','61358','Location du photocopieur','020','Mairie',2400,0,2200,2200,2400,2400),
('F','D','61521','Entretien des espaces verts','511','Voirie et espaces verts',7500,0,6300,6300,7500,7100),
('F','D','615221','Entretien de l’école','212','École',6000,0,2100,2100,6500,5400),
('F','D','615221','Entretien de la mairie et des salles','020','Mairie',5000,0,4400,4100,5000,4700),
('F','D','615231','Entretien des rues','845','Voirie et espaces verts',24000,-1500,21900,19800,25000,22600),
('F','D','61551','Entretien du camion','845','Voirie et espaces verts',3500,0,3300,3300,3000,2900),
('F','D','6156','Maintenance (chauffage, logiciels, extincteurs)','020','Mairie',6800,0,6700,6500,7100,6600),
('F','D','6161','Assurances','020','Mairie',8200,0,8350,8350,8700,7900),
('F','D','62268','Honoraires','020','Mairie',2500,0,900,900,2500,1800),
('F','D','6232','Fêtes et cérémonies','023','Vie locale',5500,0,5200,5200,5500,5100),
('F','D','6236','Bulletin municipal','022','Vie locale',1800,0,1600,900,1800,1700),
('F','D','6261','Affranchissement','020','Mairie',1200,0,1050,1000,1100,1150),
('F','D','6262','Téléphone et internet','020','Mairie',4200,0,4000,3800,4200,4100),
('F','D','63512','Taxes foncières','020','Mairie',2600,0,2590,2590,2700,2550),
('F','D','64111','Personnel titulaire','020','Personnel',168000,0,152900,152900,172000,163400),
('F','D','64131','Personnel contractuel de la cantine','281','Personnel',42000,0,38200,38200,43500,40100),
('F','D','6451','Cotisations à l’URSSAF','020','Personnel',52000,0,47200,47200,53400,50300),
('F','D','6453','Cotisations aux caisses de retraite','020','Personnel',38000,0,34500,34500,40600,36000),
('F','D','6455','Assurance du personnel','020','Personnel',9000,0,8900,8900,9200,8700),
('F','D','65311','Indemnités du maire et des adjoints','031','Mairie',34000,0,31100,31100,34200,33900),
('F','D','65315','Formation des élus','031','Mairie',700,0,0,0,700,0),
('F','D','65568','Participation au syndicat scolaire','213','École',28000,0,28000,21000,29000,27500),
('F','D','65748','Subventions aux associations','024','Vie locale',9500,0,8200,8200,9500,9100),
('F','D','657363','Subvention au CCAS','420','Vie locale',4000,0,4000,4000,4000,4000),
('F','D','66111','Intérêts des emprunts','01','Finances',7400,0,7200,6900,9100,7900),
('F','R','73111','Impôts locaux','01','Finances',341000,0,'',298000,347000,336500),
('F','R','73211','Attribution de compensation','01','Finances',62000,0,'',56800,62000,62000),
('F','R','73123','Taxe sur les ventes immobilières','01','Finances',22000,0,'',9400,15000,21300),
('F','R','74111','Dotation forfaitaire','01','Finances',98000,0,'',89800,97000,98700),
('F','R','741121','Dotation de solidarité rurale','01','Finances',41000,0,'',41000,42000,39800),
('F','R','741127','Dotation nationale de péréquation','01','Finances',12000,0,'',12000,12000,12100),
('F','R','7067','Repas de cantine payés par les familles','281','Cantine',27000,0,'',23900,28500,26200),
('F','R','752','Loyers','518','Finances',19500,0,'',17800,19800,19300),
('F','R','70311','Concessions du cimetière','025','Mairie',900,0,'',800,900,750),
('F','R','6419','Remboursements de l’assurance du personnel','020','Personnel',5000,0,'',4600,4000,5200),
('I','D','2031','Étude pour le toit de l’école','212','École',9000,0,8600,8600,0,0),
('I','D','21312','Toit de l’école','212','École',160000,0,148300,61200,0,0),
('I','D','2151','Réfection de la rue du Lavoir','845','Voirie et espaces verts',45000,0,43800,43800,38000,41200),
('I','D','2158','Tondeuse et débroussailleuse','845','Voirie et espaces verts',7000,0,6200,6200,3000,2400),
('I','D','21828','Remplacement du camion','845','Voirie et espaces verts',28000,0,0,0,30000,0),
('I','D','21838','Ordinateurs de la mairie','020','Mairie',6000,0,2400,2400,3000,1900),
('I','D','21841','Mobilier de l’école','212','École',3500,0,3350,3350,3500,2800),
('I','D','2188','Aire de jeux','511','Voirie et espaces verts',18000,0,0,0,18000,0),
('I','D','1641','Remboursement du capital des emprunts','01','Finances',26000,0,23700,23700,31000,25100),
('I','R','10222','FCTVA','01','Finances',21000,0,'',20800,30000,15600),
('I','R','10226','Taxe d’aménagement','01','Finances',4000,0,'',3100,4000,3900),
('I','R','13461','Subvention de l’État (DETR) pour le toit','212','École',56000,0,'',0,0,0),
('I','R','1323','Subvention du Département pour le toit','212','École',30000,0,'',15000,0,0),
('I','R','1641','Emprunt pour le toit de l’école','01','Finances',90000,0,'',90000,0,0),
('F','R','002','Excédent de fonctionnement reporté','01','Finances',32000,0,'','','',''),
('I','R','001','Excédent d’investissement reporté','01','Finances',18000,0,'','','',''),
]
H = ['Section','Sens','Chapitre','Compte','Libellé','Fonction','Service','BP {N}','DM {N}','Engagé {N}','Réalisé {N}','Proposition {N+1}','Réalisé {N-1}']
rows = [H] + [['Fonctionnement' if l[0]=='F' else 'Investissement','Dépense' if l[1]=='D' else 'Recette','',*l[2:6],l[6],l[7] or '',l[8],l[9],l[10],l[11]] for l in L]
(R/'demo/commune/budget_commune_inventee.csv').write_text('\ufeff'+'\r\n'.join(';'.join(map(str,r)) for r in rows),encoding='utf-8')
s=lambda a,b,i:sum((x[i] or 0) for x in L if x[0]==a and x[1]==b)
print('F D',s('F','D',6),'F R',s('F','R',6),'I D',s('I','D',6),'I R',s('I','R',6))
c=[x for x in L if x[1]=='D' and x[2].startswith(('60','61','62','635'))and x[0]=='F']; print('011 voté',sum(x[6]+x[7] for x in c),'engagé',sum(x[8] for x in c))
