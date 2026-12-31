# Cycle budgétaire : règles de la version 2.2.5

**Besoin.** Une petite collectivité doit savoir, en cours d'année, si elle peut encore dépenser et si son budget tiendra.
**Pour qui.** Secrétaires généraux de mairie, élus, agents des finances. Communes, intercommunalités, syndicats, en M57.
**Entrées.** Un fichier de budget au choix ; comptes officiels publics embarqués. **Sorties.** Une réponse à l'écran, des documents Word, Excel, CSV, un agenda.
**Format.** Une page HTML, sans serveur, sans compte. **Hors périmètre.** Comptabilité, mandatement, saisie à plusieurs, suivi bancaire jour par jour.
**Réussite.** Un débutant obtient une réponse juste à « peut-on dépenser ? » en moins d'une minute.

Les règles RG-01 à RG-42 (import, préparation du budget, documents, contrôles, budgets de référence) sont inchangées ; elles sont décrites dans `CHANGELOG.md` et portées par `tests/generique.test.js` et `tests/reference/`.

## Le budget en clair (`src/coeur/clair.js`)

| Règle | Énoncé | Fondement |
|---|---|---|
| RG-60 | Utilisé = le plus grand de l'engagé et du réalisé. Reste = voté − utilisé | Prudence |
| RG-61 | Fin d'année : les comptes payés au fil de l'année sont prolongés au rythme constaté ; les autres comptent en entier. Avant fin mars, rien n'est prolongé. Un chantier n'est jamais prolongé | Estimation, affichée comme telle |
| RG-62 | Le budget tient ou non **au chapitre**, pas à la ligne | CGCT, L1612-28 |
| RG-63 | Réponses possibles : tient, tient avec un chapitre à surveiller, ne tient pas, chapitre dépassé, pas encore d'exécution. Un écart sous 500 € ou 1 % ne déclenche rien | Choix de l'outil |
| RG-64 | À regarder, du plus grave au moins grave : chapitres dépassés ou tendus, recettes en retard de 30 points, projets sans engagement après la mi-année, lignes dépassées dans un chapitre qui suffit | Choix de l'outil |
| RG-65 | Une dépense écrite en mots ordinaires donne un montant et cinq lignes au plus, par mots-clés. L'agent peut toujours changer | Aucune IA |
| RG-66 | Ordre des solutions, dans l'outil et dans les fiches : ligne, chapitre, virement, décision modificative. Une autorisation « dépenses imprévues » ne contient pas de crédits (R1612-61) : elle vient après le virement et ne le remplace pas. Virement : 7,5 % au plus des dépenses réelles de la section, seulement si le conseil l'a délégué, jamais pour le personnel | CGCT, L1612-28 |
| RG-67 | Avant le vote : le quart des crédits d'investissement ouverts l'année d'avant, hors dette. Les restes à réaliser repris sont exclus et les décisions modificatives incluses, selon les fiches de préfectures. Arrondi à l'euro inférieur | CGCT, L1612-1 |
| RG-68 | Restes à réaliser : dépenses engagées non mandatées. Les recettes sont proposées, l'agent coche celles qui sont certaines | CGCT, R1612-52 et R1612-64 |
| RG-69 | Dates : 31 décembre, 21 et 31 janvier, 15 avril (30 avril l'année d'un renouvellement), 30 juin ; dix semaines et douze jours avant le vote | CGCT, L1612-2, L1612-11, L1612-12, L1612-26 |

## Les comptes officiels (`src/coeur/officiel.js`)

| Règle | Énoncé |
|---|---|
| RG-70 | Recherche par nom, code postal ou code Insee. À égalité, ordre alphabétique : jamais la taille |
| RG-71 | Un paquet par département, lu à la demande, sans appel réseau de données (`connect-src 'none'`) |
| RG-72 | La balance officielle passe par le même code que l'import d'un fichier DGFiP |
| RG-73 | Repères : épargne, désendettement, médiane des communes de même taille. Ni note, ni rang |
| RG-74 | Vraisemblance : dotation notifiée différente, compte oublié, écart de 25 % et d'au moins 1 000 €. L'outil signale, il ne corrige pas |
| RG-75 | Les données portent leur date de lecture, leurs effectifs et le résultat du recoupement (`src/officiel/bilan.json`) |
| RG-76 | Aucune donnée ne quitte la page |

## Les données dans la durée (`src/coeur/dossiers.js`)

| Règle | Énoncé |
|---|---|
| RG-77 | Un budget = une collectivité et une année. Même nom et même année : mise à jour, les saisies restent. Autre année : budget neuf, l'ancien est mis de côté entier. Autre nom, ou même nom avec un total voté différent de plus de 25 % : l'outil demande. Rien n'est effacé sans accord |
| RG-78 | « Enregistrer » fait un classeur Excel. Une feuille masquée porte le travail complet, avec une empreinte : une feuille abîmée est refusée. Les changements faits dans les colonnes jaunes sont montrés, puis repris sur accord. L'Excel « à partager » ne contient pas cette feuille |
| RG-79 | Rappel d'enregistrer après huit saisies ou dix minutes ; « Plus tard » le fait taire vingt minutes. Mémoire du navigateur pleine : l'écran le dit aussitôt |
| RG-80 | Budget à préparer sans fichier : celui de l'année jusqu'à la date limite de vote, puis celui de l'année d'après. L'autre année reste proposée |

## Lire n'importe quel tableur (`src/coeur/tableur.js`)

| Règle | Énoncé |
|---|---|
| RG-81 | Le format se reconnaît au contenu, jamais au nom : xlsx, xlsm, xls (97-2003 et 5.0), ods, HTML, XML 2003, CSV et texte (UTF-8, UTF-16, Windows). PDF : voir RG-117. Word : les tableaux du document. Fichier protégé, xlsb, image, courriel, raccourci : un message dit quoi faire (RG-123) |
| RG-82 | Les titres peuvent tenir sur une à trois lignes, après un en-tête, ou manquer. Dépenses et recettes : côte à côte, en feuilles séparées ou en colonnes. Montants en euros, milliers ou millions |
| RG-83 | Les sous-totaux se reconnaissent par le calcul (une ligne égale à la somme des précédentes), pas seulement par le mot « total » |
| RG-84 | Feuilles récapitulatives, doublons, autres années et budgets annexes : écartés, avec la raison à l'écran, et réintégrables |
| RG-85 | Les totaux écrits dans le fichier servent de preuve : l'outil les compare à ce qu'il a lu. Un écart est annoncé avant d'importer |
| RG-86 | Une lecture incertaine est montrée avant d'entrer : totaux d'abord, puis feuilles, colonnes, premières lignes et lignes écartées. Une lecture prouvée entre seule (RG-120) |

| RG-99 | Une colonne se comprend à son contenu autant qu'à son titre : compte, fonction, sens, section, ordre ou réel, année, budget, document. Un code n'est jamais un montant. Plusieurs budgets, années ou documents dans un fichier : un seul s'ouvre, au choix |
| RG-100 | Schéma national des budgets (colonnes `BGT_…`) : la colonne de montant dépend du document. Budget primitif : propositions ou voté. Compte administratif : crédits ouverts et réalisé. Restes à réaliser repris : ajoutés au voté |
| RG-101 | Budget XML : même lecture que le schéma national. Les lignes calculées par TotEM sont ignorées. Une décision modificative seule est annoncée comme telle, avec le bouton « Ajouter l'autre fichier » |
| RG-102 | Preuve par l'équilibre : dépenses et recettes votées égales, section par section, ordre et reports compris. Sinon, l'outil dit l'écart. Il avertit aussi d'un virement écrit plusieurs fois, d'une absence de recettes, d'une année contredite par le nom du fichier |

Résultats reportés (001, 002) et virements (021, 023) : hors des tableaux, même écrits dans la colonne « Compte » ou sans leur zéro de tête.

## Lire un PDF (`src/coeur/pdf.js`)

| Règle | Contenu |
|---|---|
| RG-117 | Un PDF se lit sans bibliothèque : texte et position de chaque mot. S'il n'est pas à la maquette officielle, les colonnes se reconnaissent à leur bord ; l'outil dit alors de comparer les totaux, et n'ouvre jamais seul. Deux nombres dans une case : illisible, donc signalé |
| RG-118 | Maquette officielle (« III. Vote du budget », détail par article) : budget primitif, supplémentaire ou compte administratif, en M14 ou M57. Le résultat reporté, les restes à réaliser et les opérations sont repris où ils sont imprimés |
| RG-119 | Preuve : la somme des articles fait le chapitre, la somme des chapitres fait le total imprimé, au centime. Un seul écart et le budget ne s'ouvre pas seul ; l'écran dit le chapitre et les deux montants |

## Ouvrir sans effort (`src/app/importer.js`)

| Règle | Contenu |
|---|---|
| RG-120 | Déposer ou coller n'importe où dans la page, un ou plusieurs fichiers. Si tout est prouvé (équilibre, totaux ou maquette), si le nom et l'année sont sûrs et si rien n'est à choisir, le budget s'ouvre seul. Un bandeau dit ce qui a été lu. « Annuler » rend l'état d'avant, budgets mis de côté compris |
| RG-121 | Un fichier qui apporte l'autre moitié (recettes après dépenses, exécution après voté) complète le budget ouvert, après une question. Une ligne d'exécution sans correspondance unique reste à part, jamais répartie au jugé |
| RG-122 | La collectivité se reconnaît à son SIREN, sinon à son nom s'il est unique en France. Ses comptes officiels ne s'ajoutent que si le fichier n'est pas un budget annexe et si les montants sont du même ordre (de la moitié au double) |
| RG-123 | Un fichier illisible n'est pas une impasse : la raison, puis quatre suites (coller, autre fichier, message prêt pour le support, comptes officiels) |

## Le fleuve du budget et le mode conseil (`src/coeur/fleuve.js`)

| Règle | Énoncé |
|---|---|
| RG-87 | Un courant par chapitre, le reste dans « Autres ». La somme des courants est la somme des lignes |
| RG-88 | Ce qui reste pour investir = recettes moins dépenses de fonctionnement de l'année, opérations réelles |
| RG-140 | Les réserves sont un stock, pas une recette : résultats reportés (001, 002) et compte 1068 n'entrent dans aucun total. Le solde du schéma est la variation du fonds de roulement. Négatif, il est pris sur les réserves reprises au budget, dessinées à part ; au-delà, il manque. Des comptes clos : tout le prélèvement est pris sur les réserves. Contrôle du 31/12/2026 sur les comptes 2025 de toute la France : hors provisions, le solde égale la variation publiée par l'Observatoire des finances et de la gestion publique locales pour 39 813 communes, intercommunalités et syndicats sur 42 385 (93,9 %) ; avec les réserves en recettes, 12 727 (30 %) |
| RG-89 | Ce qui manque ou reste sans emploi est un courant à part, jamais caché |
| RG-90 | La largeur est proportionnelle au montant, à la même échelle du haut en bas |
| RG-91 | « Et si… ? » : de −30 à +30 % sur un courant. Rien n'est enregistré |
| RG-92 | Mode conseil : une phrase par scène, au clavier ou à la télécommande. Chaque chiffre dessiné existe aussi en texte |

## Les dossiers du conseil (`ecrireDocsCollectivite` dans `src/coeur/coeur.js`)

| Règle | Énoncé |
|---|---|
| RG-93 | Un dossier par séance, un seul Word : ajuster, débattre, investir avant le vote, voter, approuver les comptes. Le rapport vaut note de synthèse (L2121-12, L5211-1) |
| RG-94 | Taux d'imposition : aucun taux proposé, seulement le rappel publié et la valeur d'un point (CGI, 1636 B sexies et 1639 A) |
| RG-95 | Mouvements entre chapitres : 7,5 % au plus des dépenses réelles de chaque section, hors personnel (L1612-28) |
| RG-96 | Compte financier unique : l'exécution par chapitre vient du fichier ; les résultats sont repris du compte, car l'outil ne lit pas les opérations d'ordre (L1612-12, L2121-14) |
| RG-97 | Affectation : l'excédent couvre d'abord le besoin de financement de l'investissement, restes à réaliser compris ; le solde est libre (L1612-32, R1612-52, R1612-53) |
| RG-98 | Budget suivant incomplet, équilibre non atteint, date avant le 31 décembre : le document le dit en jaune. Un total partiel n'est jamais présenté comme le budget |

| RG-107 | Une délibération s'écrit au centime. Un rapport s'arrondit à l'euro |

## Jusqu'en 2029 (`src/coeur/horizon.js`, `src/reglages/conjoncture.json`)

| Règle | Contenu |
|---|---|
| RG-108 | Chaque compte de fonctionnement va dans un poste, et chaque poste suit une règle simple, écrite à l'écran. Provisions exclues, reversements et remboursements déduits, ventes de biens en investissement, comme l'Observatoire |
| RG-109 | Le départ est la dernière année entière réalisée, jamais un budget voté. Dette et réserve : comptes officiels, prolongées d'un an si le fichier est plus récent, ou saisies |
| RG-110 | Neuf groupes comparables : sept tailles de communes, intercommunalités, syndicats |
| RG-111 | Taux d'une année : prix (trois scénarios de la Banque de France), hausse légale des bases, croissance, cotisation de retraite, et écart mesuré de 2018 à 2025 dans le groupe. Part de TVA : la hausse des prix en est retirée ; la loi ne le prévoit que pour 2027 (loi n° 2026-1330, art. 108), l'outil le prolonge par prudence et le dit. Tout taux se remplace |
| RG-112 | Investissement courant : moyenne des six dernières années, aux prix de chaque année. Une aide exceptionnelle y est comprise |
| RG-113 | Un projet se paie sur la réserve, sans descendre sous trois mois de dépenses, puis par l'emprunt. Le FCTVA d'un projet revient la même année, l'année suivante ou deux ans après, au choix de la collectivité, qui vaut pour tous ses projets (CGCT L1615-6, II). Sans réponse : l'année suivante, cas des communautés de communes et d'agglomération et des signataires des conventions de 2009 et 2010 ; pour les communautés de communes et d'agglomération, aucun FCTVA courant en 2026 |
| RG-114 | Fourchette : la moitié des collectivités du groupe est restée dedans quand la méthode a été rejouée sur le passé ([essai](docs/essai-sur-le-passe.md)) |
| RG-115 | Ce qui pèse : effet d'un point d'impôt, de prix, de point d'indice, de frein, en euros sur l'épargne de 2029 |
| RG-130 | Prélèvements de 2025 et 2026 (Dilico) : 90 % reviennent à la collectivité. Prélèvement de 2025 : 30 % en 2026, puis 12 % par an de 2027 à 2031. Prélèvement de 2026 : 18 % par an de 2027 à 2031 (loi n° 2026-1330, art. 174). Le montant de l'année de départ est déjà dans les comptes : chaque année compte l'écart avec lui |
| RG-116 | Un point de départ pour le budget suivant : hausse par poste, arrondie à la dizaine du côté prudent. Ne remplit que les cases vides |

## L'argent sur le compte (`src/coeur/caisse.js`)

| Règle | Contenu |
|---|---|
| RG-124 | Solde du compte 515 à la fin d'un mois, puis douze mois : un douzième des recettes, des dépenses courantes, de la dette et de l'investissement courant, plus les gros montants à leur mois. Trois réponses : il manque, de peu (moins d'un mois de dépenses), oui |
| RG-125 | Proposés d'après le budget ouvert, à placer d'un clic : travaux commandés non payés, subventions, FCTVA et emprunt non reçus |
| RG-126 | Suites si l'argent manque, avec le texte : douzièmes anticipés (L2332-2), ligne de trésorerie (L2122-22), délai de paiement (R2192-10). Le courrier au préfet est prêt à compléter |

## Les communes d'une intercommunalité (`src/coeur/caisse.js`)

| Règle | Contenu |
|---|---|
| RG-127 | Comptes officiels des communes membres, tous départements compris. Trois faits seulement : dépense plus qu'elle ne reçoit, épargne inférieure à la dette de l'année, plus de douze ans pour rembourser. Pas de note, pas de classement |
| RG-128 | L'estimation 2029 n'est donnée que pour l'ensemble : commune par commune, elle est trop incertaine pour être montrée devant les autres |

## Le cahier de relais (`src/app/caisse.js`)

| Règle | Contenu |
|---|---|
| RG-129 | Un Word : état du budget, dates, caisse, qui appeler, ce qu'il faut savoir. Rien n'est inventé : ce qui manque est surligné. L'écran demande de ne noter ni mot de passe ni information de santé |

## La préfecture (`src/coeur/prefecture.js`)

| Règle | Énoncé |
|---|---|
| RG-103 | Plan de comptes officiel des deux derniers exercices, abrégé et développé, avec l'usage permis de chaque compte : dépense ou recette, réel ou ordre. Un compte est juste, à préciser, supprimé, du mauvais côté ou absent ; l'outil propose les comptes possibles. Même table que les contrôles de TotEM |
| RG-104 | Trois documents : budget primitif N+1, décision modificative ou budget supplémentaire N, budget primitif N du fichier. Une proposition qui couvre plusieurs lignes se répartit selon le voté, au centime. Le virement proposé est celui qui équilibre le fonctionnement. Une opération d'ordre s'inscrit toujours des deux côtés |
| RG-105 | Bloquant : section en déficit, opération d'ordre sans pendant, compte fautif, fonction absente ou inconnue, montant négatif au budget primitif, vote par fonction. À regarder : excédent (permis, L1612-6 et L1612-7), capital de la dette au-dessus des ressources propres (L1612-4), lignes sans proposition, opérations pour un tiers sans numéro |
| RG-141 | Couverture de la dette, comme l'annexe C1 du budget M57 (maquettes 2026, C1.1 à C1.3). À couvrir : capital des emprunts (1631, 1641, 1643, 16441, 1671, 1672, 1678, 1681, 1682, 1687) plus reprises et reversements (10, 139, 198, stocks). Ressources propres de l'année : 021, 024, 10222, 10226 à 10228, attributions de compensation (13146, 13156, 13246, 13256), 138, 26, 27, amortissements, provisions budgétaires, 169, 481, stocks. Restes à réaliser exclus des deux côtés. Années d'avant : 1068 + résultat 001 + solde des restes à réaliser ; négatif, il ne se retire pas (instruction M57, tome II ; avis de chambres régionales des comptes : Notre-Dame-des-Landes, n° 2025-07, et SyMEG, 2026). Une alerte est « à regarder », jamais bloquante |
| RG-106 | Fichier au schéma 118 de la DGCL, nomenclature M57. Sans date de vote, c'est un projet. Pas de scellement : seul TotEM scelle. Un point bloquant ou un code manquant empêche le téléchargement. Les codes se reprennent d'un ancien fichier |

Chaque règle a son test dans `tests/` : `clair`, `tableur`, `formes`, `fleuve`, `documents` et `prefecture`.

## Décisions

- **Accueil par une question** plutôt que trois portes : le nom de la collectivité suffit pour voir quelque chose d'utile.
- **Le fleuve** : le budget se lit comme un cours d'eau, parce que la question des élus est « que reste-t-il pour investir ? ». Ce reste est le seul courant doré.
- **Des dossiers plutôt que des modèles** : une secrétaire de mairie prépare une séance, pas un document.
- **L'eau** : un chapitre est un vase, une vanne fermée les sépare, parce que seul le conseil déplace des crédits d'un chapitre à l'autre. L'image porte la règle.
- **Un classeur plutôt qu'un fichier propre à l'outil** : la collectivité doit pouvoir lire ses chiffres même si l'outil disparaît.
- **Données dans le dépôt** plutôt qu'interrogées en direct : l'outil n'appelle personne et reste utilisable si un site change.
- **La vérification avant le fichier** : la plupart des logiciels financiers produisent déjà le XML ; ce qui manque, c'est de savoir avant l'envoi ce qui sera refusé.
- **Pas de scellement ni d'envoi** : ils engagent la collectivité et restent à TotEM et au tiers de télétransmission.
- **Écarté** : pas de comparaison des dépenses d'investissement avec l'an dernier, les projets changent chaque année.
