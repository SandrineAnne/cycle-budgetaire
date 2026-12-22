# Journal des versions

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
