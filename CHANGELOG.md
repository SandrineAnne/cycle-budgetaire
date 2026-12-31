# Journal des versions

## [2.2.6] — 2026-12-31
**Nouveau**
- **Mettre à jour sans crainte** : un lien en bas de l'outil dit si le fichier téléchargé est à jour, et une page explique comment le remplacer, pas à pas, sans perdre son travail. Rien ne part tout seul : il faut cliquer.

**Inchangé**
- Aucun calcul. Un budget enregistré avant s'ouvre sans rien faire.

## [2.2.5] — 2026-12-31
L'outil est passé au contrôle : maquettes officielles 2026, avis de chambres régionales des comptes, vrais budgets votés.

**Corrigé**
- **« Le capital de la dette est-il couvert ? »** (fichier de la préfecture) : le calcul suit maintenant, ligne à ligne, l'annexe C1 du budget M57. Il oubliait les remboursements de prêts (27), les attributions de compensation d'investissement (13146 et voisins) et les reprises de subventions (139). Il comptait aussi des réserves déjà promises aux restes à réaliser. Sur 57 budgets votés, l'ancien calcul donnait cinq fausses alertes ; le nouveau n'en donne aucune.

**Vérifié**
- **Le fleuve du budget** : hors provisions, son solde retombe sur la variation du fonds de roulement publiée pour 39 813 communes, intercommunalités et syndicats sur 42 385. Avec l'ancien calcul, 12 727. L'écran dit maintenant quand des provisions expliquent l'écart.
- **De vrais budgets font partie des essais** : Autun, Rodez Agglomération, Dordogne, Normandie. Épargne et recettes par habitant d'Autun : les mêmes que les ratios publiés par la ville.

**Inchangé**
- Un budget enregistré avant s'ouvre sans rien faire.

## [2.2.4] — 2026-12-31
**Corrigé**
- **« Jusqu'en 2029 », droits de mutation** : l'outil comptait + 3 % en 2027, la prévision de l'État en octobre. L'État l'a abaissée en décembre, à 17 Md€. L'outil compte maintenant − 5,5 %. Un scénario moins favorable n'est jamais meilleur que le scénario central.

**Nouveau**
- En bas de l'outil : trois précautions avant de s'en servir au travail, et les mentions légales. Demandé par un utilisateur.

## [2.2.3] — 2026-12-31
Un professionnel des finances locales a écrit à l'atelier. Ses deux remarques étaient justes. Les autres fiches ont été relues dans la foulée, article par article.

**Corrigé après son message**
- **« Une grosse dépense imprévue tombe »** : le virement entre chapitres passe en premier. L'autorisation « dépenses imprévues » vient après, et ne le remplace pas : elle ne contient pas de crédits (CGCT, R1612-61).
- **Le fleuve du budget ne compte plus les réserves comme une recette.** Les résultats reportés (001, 002) et l'excédent capitalisé (compte 1068) sont un stock. Ce qui est pris dessus est dessiné à part, en violet. Le solde du dessin est maintenant la variation du fonds de roulement, et l'écran l'écrit. Sur la commune d'exemple, « ce qui reste pour investir » passe de 83 500 € à 51 500 €.

**Corrigé en relisant le reste**
- « Une facture est due, mais il n'y a pas de crédits » : le virement passe aussi avant la décision modificative.
- « Une facture de décembre arrive en janvier » : le rattachement à l'année qui finit manquait.
- « Que faire du résultat ? » : l'ordre d'affectation est écrit. D'abord le besoin de l'investissement (R1612-53).
- « Il faut investir avant le vote » : le cas des autorisations de programme déjà ouvertes, un tiers par chapitre (L1612-1).
- « Jusqu'en 2029 » : la loi ne retire la hausse des prix de la part de TVA que pour 2027. L'outil garde cette règle après, par prudence. Il le dit maintenant.

**Inchangé**
- Aucun autre calcul. Un budget enregistré avant s'ouvre sans rien faire.

## [2.2.2] — 2026-12-31
La loi de finances 2027 est publiée au Journal officiel (n° 2026-1330). « Jusqu'en 2029 » compte deux choses de plus.

**Nouveau**
- **Quand la TVA d'un projet revient** : la même année, l'année suivante ou deux ans après. La règle dépend de la collectivité, l'outil comptait toujours un an. Chaque projet dit l'année du remboursement.
- **Les prélèvements de 2025 et 2026 (Dilico)** : écrire le montant prélevé, l'outil compte ce que l'État rend chaque année. La loi de finances 2027 étale ce retour jusqu'en 2031.

**Précisé**
- Le taux de 16,404 % du FCTVA : écologie, voirie, bâtiments scolaires, secours. Un arrêté doit fixer les comptes concernés.
- Les sources citent la loi publiée, la décision du Conseil constitutionnel et l'article du code, avec leurs liens.

**Inchangé**
- Sans nouveau choix, tous les montants sont ceux de la version 2.2.1. Un budget enregistré avant s'ouvre sans rien faire.

## [2.2.1] — 2026-12-30
Le Conseil constitutionnel s'est prononcé sur la loi de finances 2027 le 30 décembre 2026. Les mesures qui touchent les collectivités sont maintenues.

- **Aucun calcul ne change** : FCTVA à 11,404 % sauf exceptions, contribution de 2027 rendue à 90 % en 2028, cotisation de retraite (CNRACL) à 40,65 % en 2027.
- **« Jusqu'en 2029 »** : les phrases qui annonçaient un changement possible sont remplacées. L'écran rappelle qu'une loi suivante peut encore modifier le retour de la contribution.
- La loi de finances 2027 est ajoutée aux sources de l'estimation.
- Un budget enregistré avec la version 2.2.0 s'ouvre sans rien faire.

## [2.2.0] — 2026-12-30
Ouvrir un fichier devient un geste. L'outil regarde aussi plus loin : l'argent sur le compte, les années 2027 à 2029, les communes d'une intercommunalité.

**Nouveau : ouvrir un fichier**
- **Le PDF du budget voté se lit.** Chaque chapitre est recalculé et comparé au total imprimé. 33 vrais PDF, publiés par dix collectivités et longs de 600 pages au plus, sont relus au centime.
- **Déposer ou coller n'importe où**, plusieurs fichiers à la fois. Les tableaux des documents Word se lisent aussi.
- **Quand tout est prouvé, le budget s'ouvre seul.** Un bandeau dit ce qui a été lu. « Annuler » remet tout comme avant.
- **Un second fichier complète le premier** : les recettes après les dépenses, l'engagé et le payé après le voté.
- **La collectivité est reconnue**, et ses comptes officiels s'ajoutent.
- **Un fichier refusé n'est plus une impasse** : la raison, puis quatre autres chemins, dont un message prêt pour le support du logiciel.
- Un budget ouvert sans l'engagé montre ce qui est voté, chapitre par chapitre.

**Nouveau : voir plus loin**
- **« Jusqu'en 2029 »** : l'épargne année par année, trois scénarios de prix, projets, impôts, emprunt. Une page pour les élus, un tableau pour Excel, la section du rapport d'orientation.
- **« Aura-t-on assez d'argent sur le compte ? »** : douze mois, le mois le plus bas, que faire, et le courrier pour demander une avance.
- **« Les communes, côte à côte »** : carte et tableau des comptes de toutes les communes d'une intercommunalité, et une page pour la conférence des maires.
- **Le cahier de relais** : un Word pour une absence, un départ ou des congés.
- **Un point de départ pour le budget suivant** : les hausses attendues, poste par poste, au lieu d'un seul pourcentage.
- Deux situations de plus dans « Que faire si… ? » : le compte vide, la personne absente.

**Corrigé**
- Restes à réaliser peu nombreux dans un fichier au schéma national : ils étaient ignorés.
- FCTVA d'un projet d'intercommunalité : versé l'année suivante depuis la loi de finances 2026, et non plus la même année.

**Revérifié le 30 décembre 2026**
- Les comptes officiels ont été téléchargés à nouveau : aucune différence pour les 44 702 collectivités.
- Les 444 budgets réels se lisent comme dans la version précédente. Les projections de 980 collectivités ont été recalculées par un autre programme : aucun écart.

## [2.1.1] — 2026-12-27
**Nouveau**
- **« Un mot pour l’atelier ? »**, en bas de l’outil : une carte postale pour dire un défaut ou une idée, sans compte. Rien de ce qui est saisi ne part avec.

## [2.1.0] — 2026-12-23
L'import a été essayé sur **444 vrais budgets**, et corrigé partout où il se trompait. L'outil vérifie maintenant un budget avant son envoi en préfecture.

**Nouveau**
- **« La vérification avant l'envoi »** (écran « Documents ») : équilibre de chaque section, opérations d'ordre, comptes du plan M57 2027, fonctions, couverture de la dette. Un compte supprimé ou à préciser se remplace dans la fenêtre.
- **Fichier XML pour TotEM** : budget primitif, décision modificative ou budget supplémentaire, au schéma officiel 118. Les annexes et le scellement restent à TotEM.
- **Plan de comptes 2027** : 26 comptes créés, 24 supprimés, vérifiés pour le plan abrégé et le plan développé.
- **Un fichier, plusieurs budgets** : l'outil demande lequel ouvrir, et quelle année.
- **La preuve par l'équilibre** : dépenses et recettes votées égales, c'est que tout est lu.
- Archives .zip, budgets publiés au schéma national, fichiers DOS. Bouton « Ajouter l'autre fichier » quand un export est incomplet.

**Corrigé**
- **Import** : numéro de budget ou type de ligne pris pour un montant, colonnes « dépense/recette » et « section » ignorées, plusieurs budgets ou années additionnés sans le dire, sous-totaux vus par coïncidence, restes à réaliser oubliés du voté.
- **Budget XML** : les crédits ouverts de l'année d'avant s'affichaient comme votés ; un compte financier unique était compté deux fois.
- **Colonne « Proposition »** : elle était ignorée quand les chiffres dataient d'avant septembre.
- **Délibérations** : les montants étaient arrondis à l'euro. Affectation du résultat, décision modificative, budget, compte financier unique et restes à réaliser s'écrivent au centime.
- « Avant le vote » reprend seul les restes à réaliser que le fichier distingue.
- Les exemples inventés sont en équilibre et suivent le plan 2027.

## [2.0.0] — 2026-12-23
L'outil répond d'abord à deux questions : le budget tient-il jusqu'en décembre, et peut-on encore dépenser ? **Les calculs existants ne changent pas** : les budgets de référence restent identiques au centime.

**Nouveau**
- **Comptes officiels embarqués** : 34 875 communes, 1 266 intercommunalités, 8 561 syndicats. Balances 2025, comptes 2018-2025, dotations 2024-2026, impôts des communes 2025. On cherche un nom, tout s'affiche.
- **« Où en est-on ? »** : une phrase, un vase par chapitre, ce qui demande attention, les prochaines dates.
- **« Peut-on dépenser ? »** : une dépense écrite avec des mots ordinaires, une réponse, la solution s'il manque des crédits. La dépense peut être notée en attendant le prochain export.
- **« Avant le vote »** : quart d'investissement, restes à réaliser, dates, avec la délibération et l'état à signer en Word, et un fichier d'agenda.
- **« Que faire si… ? »** : 14 situations, 17 articles lus sur Légifrance, passage surligné.
- **« Le point budget »** : une page à imprimer pour le conseil.
- **« D'où vient l'argent ? », le fleuve du budget** : chaque recette et chaque dépense est un courant, large comme son montant. En doré, ce qui reste pour investir. Un curseur montre l'effet d'une hausse ou d'une baisse. À imprimer, ou en image pour le bulletin.
- **Mode conseil** : le budget présenté en plein écran, une phrase par scène.
- **Un dossier par conseil**, en un seul Word : ajuster le budget, débattre des orientations, investir avant le vote, voter le budget, approuver les comptes. Nouveaux documents : rapports au conseil, taux d'imposition, mouvements entre chapitres, compte financier unique, affectation du résultat avec son calcul.
- **Import refait** : ancien Excel (.xls), LibreOffice, pages HTML, titres sur plusieurs lignes, dépenses et recettes côte à côte, montants en milliers. L'outil compare ce qu'il a lu aux totaux du fichier et le montre avant d'importer.
- Comparaison du budget aux comptes officiels : dotation notifiée, compte oublié, écart important.
- Préparer un budget sans aucun fichier, à partir des comptes 2025. Copie hors ligne avec les comptes du département.
- Exemple d'une petite commune inventée. La synthèse pour les élus s'imprime aussi pour tout le budget.
- **Budgets séparés** : plusieurs collectivités, budgets annexes ou années sur le même poste, sans mélange. Un clic sur le nom du budget passe de l'un à l'autre.
- **« Enregistrer » fait un classeur Excel** qui se lit sans l'outil et se rouvre dedans avec toutes les saisies. Les colonnes jaunes peuvent être complétées dans Excel.
- Rappel d'enregistrer, et fenêtre « Où sont les données ? ».
- Sans fichier, l'outil propose le budget de l'année jusqu'à la date limite de vote, puis le suivant.
- Affichage sur téléphone. Nouvelle identité graphique, animations coupées si le poste le demande.

**Modifié**
- Nom : « Cycle budgétaire » (auparavant « Budget et exécution — collectivités »). Le fichier autonome s'appelle `Cycle_budgetaire_vX.Y.Z.html`, la sauvegarde `Budget_<collectivité>_<année>_….xlsx`. Les sauvegardes `.json` de la version 1 se rouvrent.
- Écrans : Exécution devient « Toutes les lignes » ; Ajustements, Budget et Vue d'ensemble sont dans « Préparer la suite » ; les boutons Documents et Outils passent dans l'écran « Documents » et le menu « Plus ».
- Montants en euros entiers sous un million (plus de « k€ »). Textes neutres, sans « mon » ni « votre ». Assistant et visite guidée réécrits.
- Dans les tableaux, « Reste à réaliser » (voté moins payé) s'appelle « Pas encore payé » : le premier terme a un sens légal précis.

**Corrigé**
- **Import** : sur 68 fichiers difficiles, l'ancienne lecture en acceptait 19 avec des montants faux, sans prévenir. Sous-totaux comptés, milliers pris pour des euros, mauvaise année.
- **Résultats reportés** (001, 002) écrits dans la colonne « Compte » : ils étaient comptés comme des recettes.
- **Budget suivant à moitié rempli** : la synthèse annonçait une forte baisse. Elle dit maintenant combien de lignes restent à remplir.
- Un compte qui sert en dépense et en recette (l'emprunt) garde ses deux libellés.
- **Disponible** : sans colonne « Engagé » dans le fichier, il ne tenait pas compte des dépenses payées. Une colonne absente s'affiche « — », plus jamais « 0 € ».
- **Mélange de budgets** : ouvrir le fichier d'une autre collectivité, ou de l'année suivante, gardait les saisies du budget précédent.
- **Date des chiffres** : un fichier qui n'indique pas sa date était supposé du jour, sans le dire. L'écran le signale maintenant et demande la date, car l'estimation en dépend.
- Fenêtre d'import : les titres de colonnes du fichier s'affichent tels quels (« DM » était réécrit « ajustement »).
- Exemple de la communauté de communes : onze comptes qui n'existaient pas en M57 2026, ou mal choisis, sont remplacés.
- Modèle à remplir : la dotation forfaitaire est au compte 74111.

**Retiré**
- L'accueil en trois portes et les « Premiers pas » cochés, remplacés par la recherche et l'exemple.

## [1.13.3] — 2026-12-22
- **Plan de comptes daté** : à partir du 1er janvier 2027, l'accueil rappelle que le plan de comptes M57 embarqué est celui de 2026. « Contrôle » le dit aussi quand l'exercice importé est postérieur. Aucun calcul ne change.

## [1.13.2] — 2026-12-06
- **Budgets de référence figés** : millésime DGFiP et empreinte SHA-256 de chaque balance inscrits dans `attendus.json` ; un fichier modifié est refusé par le test et par l'assemblage de l'outil.
- **17 règles de calcul nommées** (`tests/reference/regles.json`) : chaque correction passée devient un cas de non-régression avec son explication et un exemple réel ; une régression dit d'elle-même quelle règle est cassée, dans `verifier.js` comme dans « Vérifier l'outil ».

## [1.13.1] — 2026-12-06
- **Nomenclature contrôlée** : le test des budgets de référence vérifie que l'outil lit l'exercice ET la nomenclature de chaque balance (l'instruction budgétaire change les chapitres) ; les deux s'affichent dans « Vérifier l'outil ».
- **Balance hors M57** (M14 d'avant 2024, M4, M49…) : importée avec un avertissement clair, à l'import et dans « Contrôle », car ses comptes propres sont classés par approximation selon la M57.
- « Contrôle » : juste après un import, les lignes écartées sont regroupées par motif (elles s'affichaient une à une, sans nombre).

## [1.13.0] — 2026-12-06
- **Budgets de référence** : 4 budgets réels 2024 publiés par la DGFiP (commune en M57 abrégée, commune en M57 développée, communauté de communes, syndicat mixte) et 2 balances d'essai fictives couvrant tout le plan M57. Les résultats attendus sont calculés hors de l'outil et recoupés au centime avec l'OFGL. Test rejouable en une seconde : bouton « Vérifier l'outil » ou `node tests/reference/verifier.js` (aussi lancé par GitHub à chaque modification).
- **Chapitres conformes au plan de comptes M57 officiel** (TotEM 2024 à 2026), compte par compte et des deux côtés : un crédit sur une immobilisation est une recette d'investissement, un remboursement de subvention une dépense, un rabais une atténuation de charges (013). Les opérations sous mandat (458) et les travaux d'office (454) sont lus, les provisions semi-budgétaires (68) reprises. Le chapitre des groupes d'élus est 6586.
- **Balance des syndicats** : l'exercice publié en date (« 2024-01-01 ») est bien lu.

## [1.12.1] — 2026-12-06
- Assistant : un numéro de compte suffit (« 60612 », « compte 2313 ») ; « tout le budget » répond bien sur tout le budget ; un mot qui désigne une ligne (« électricité ») est cherché dans les chiffres, et dans tout le budget si la carte affichée n'a rien (l'assistant le signale).
- Libellés : titre « Exécution » dans l'onglet Exécution, « Ajustements » dans l'onglet Ajustements, champ d'import « Décision modificative ou budget supplémentaire ».

## [1.12.0] — 2026-12-06
Première publication de la version « collectivités ».
- Prise en main : accueil en trois portes, « Premiers pas » cochés automatiquement, onglets en langage simple (Vue d'ensemble, Exécution, Budget, Ajustements).
- Vocabulaire des collectivités sur tous les écrans, exports et documents.
- Parcours de recette automatique (38 vérifications) passé sous Chromium, Firefox et WebKit.
- Import guidé de tout tableau Excel ou CSV, du document budgétaire XML (TotEM) et de la balance DGFiP ; plan de comptes M57 2026.
- Suivi de l'exécution, préparation du budget suivant, décisions modificatives et budget supplémentaire, synthèse élus, assistant local, exports Excel et CSV.
- Démonstration : communauté de communes fictive (budget 2027 au 30/11/2027, propositions 2028).
- Rapports budgétaires : présentation brève et synthétique, rapport d'orientation budgétaire, délibérations (débat d'orientation, budget primitif, décision modificative ou budget supplémentaire).
