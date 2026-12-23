# Cycle budgétaire : règles de la version 2.0.0

**Besoin.** Une petite collectivité doit savoir, en cours d'année, si elle peut encore dépenser et si son budget tiendra.
**Pour qui.** Secrétaires généraux de mairie, élus, agents des finances. Communes, intercommunalités, syndicats, en M57.
**Entrées.** Un fichier de budget au choix ; comptes officiels publics embarqués. **Sorties.** Une réponse à l'écran, des documents Word, Excel, CSV, un agenda.
**Format.** Une page HTML, sans serveur, sans compte. **Hors périmètre.** Comptabilité, mandatement, prospective sur plusieurs années, saisie à plusieurs.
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
| RG-66 | Ordre des solutions : ligne, chapitre, virement, décision modificative. Virement : 7,5 % au plus des dépenses réelles de la section, seulement si le conseil l'a délégué, jamais pour le personnel | CGCT, L1612-28 |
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

Chaque règle a son test dans `tests/clair.test.js`.

## Décisions

- **Accueil par une question** plutôt que trois portes : le nom de la collectivité suffit pour voir quelque chose d'utile.
- **L'eau** : un chapitre est un vase, une vanne fermée les sépare, parce que seul le conseil déplace des crédits d'un chapitre à l'autre. L'image porte la règle.
- **Un classeur plutôt qu'un fichier propre à l'outil** : la collectivité doit pouvoir lire ses chiffres même si l'outil disparaît.
- **Données dans le dépôt** plutôt qu'interrogées en direct : l'outil n'appelle personne et reste utilisable si un site change.
- **Écarté** : pas de comparaison des dépenses d'investissement avec l'an dernier, les projets changent chaque année.
