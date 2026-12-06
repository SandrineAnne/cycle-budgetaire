# Budgets de référence : un test de non-régression sur de vrais budgets

**À quoi ça sert ?** À vérifier en une minute que l'outil calcule toujours juste, en particulier après une modification du fichier. On importe de vrais budgets publics avec le code de calcul de l'outil, puis on compare le résultat, au centime, à des chiffres attendus calculés et vérifiés en dehors de l'outil.

## Rejouer le test

**Sans rien installer**, dans l'outil : bouton **« Vérifier l'outil »** (accueil ou groupe « Outils »). Il rejoue les 4 budgets réels avec le code de *ce* fichier.

**En ligne de commande** (Node.js 18 ou plus, aucun paquet à installer) :

```bash
node tests/reference/verifier.js                 # vérifie index.html
node tests/reference/verifier.js mon-outil.html  # vérifie VOTRE fichier, même modifié
```

Pour chaque budget, le test vérifie d'abord que l'outil a bien lu **l'exercice et la nomenclature** (M57 développée ou abrégée) : l'instruction budgétaire change les numéros de chapitre. Les deux sont indiqués pour chaque cas dans `attendus.json`, et les chiffres attendus sont calculés avec le plan de comptes officiel de cet exercice et de cette déclinaison.

Le résultat s'affiche en moins d'une seconde : `CONFORME : 2561 vérifications, aucun écart`, ou la liste des écarts (chapitre, montant obtenu, montant attendu). Le code de retour vaut 1 en cas d'écart : le test peut tourner dans une chaîne d'intégration continue (c'est le cas sur ce dépôt, à chaque modification).

## Les budgets

| Fichier | Budget principal 2024 | Nomenclature | Lignes |
|---|---|---|---|
| `balances/commune_paimpont_2024.csv` | Commune de Paimpont (35) | M57 abrégée | 237 |
| `balances/commune_villefranche-de-rouergue_2024.csv` | Commune de Villefranche-de-Rouergue (12) | M57 développée | 335 |
| `balances/interco_cc-broceliande_2024.csv` | Brocéliande Communauté (35) | M57 | 339 |
| `balances/syndicat_smictom-centre-ouest-35_2024.csv` | SMICTOM Centre Ouest Ille-et-Vilaine | M57 | 171 |
| `balances/essai_tous-comptes-m57_2024.csv` | Balance d'essai **fictive** : chaque compte du plan M57 développé | M57 | 1 893 |
| `balances/essai_tous-comptes-m57a_2024.csv` | Balance d'essai **fictive** : chaque compte du plan M57 abrégé | M57A | 1 144 |

**Source des budgets réels :** balances comptables publiées par la DGFiP sur data.economie.gouv.fr (jeux « Balances comptables des communes en 2024 », « des groupements à fiscalité propre », « des syndicats »), licence ouverte Etalab 2.0. Les fichiers sont tels que servis par l'API, filtrés sur l'identifiant du budget principal. Seule la colonne `exer` du jeu des syndicats, publiée en date (`2024-01-01`), est ramenée à l'année. L'outil lit d'ailleurs les deux formes.

**Les balances d'essai** donnent à chaque compte feuille du plan officiel des mouvements au débit et au crédit, avec une part d'ordre, des centimes et des montants de moins d'un euro. Elles éprouvent la règle sur environ 2 000 comptes, des deux côtés. Pour elles, le contrôle porte aussi compte par compte.

## Nomenclatures prises en charge

L'outil range les comptes selon la **M57** (développée et abrégée), généralisée aux communes, intercommunalités et syndicats depuis 2024. Une balance dans une autre instruction (M14 d'avant 2024, M4, M49…) est importée avec un **avertissement** : à l'écran au moment de l'import, puis dans « Contrôle ». Ses comptes propres sont en effet classés par approximation. Les budgets de référence sont donc tous en M57.

## Comment les résultats attendus sont calculés (`attendus.json`)

Le calcul est fait **hors de l'outil**, par `outils/calculer_attendus.py`, à partir de la balance et du **plan de comptes M57 officiel** de l'exercice (fichiers TotEM, odm-budgetaire.org) :

- **le réalisé réel d'un compte** = opérations budgétaires nettes − opérations d'ordre budgétaires (colonnes `obnet…` − `oob…`) ;
- **un montant au débit** va au chapitre réel de dépense du compte (attribut `DR`) ; **un montant au crédit**, au chapitre réel de recette (`RR`) ;
- **si le côté mouvementé n'a pas de chapitre réel**, c'est une annulation ou une réduction : elle vient en moins sur l'autre côté ;
- **un compte sans aucun chapitre réel** (amortissements, cessions, virements…) ne porte que de l'ordre.

**Recoupement avec une troisième source, bloquant.** Les résultats attendus ne sont écrits que si tout tombe au centime face aux agrégats publiés par l'Observatoire des finances et de la gestion publique locales (OFGL, data.ofgl.fr). L'OFGL traite les mêmes balances DGFiP de façon indépendante.

- **78 agrégats OFGL** à formule simple (frais de personnel, achats et charges externes, impôts locaux, DGF, FCTVA…), recalculés sur les balances, sont identiques au centime.
- **Les 16 totaux** (fonctionnement et investissement, dépenses et recettes, pour les 4 budgets) se réconcilient au centime avec les agrégats OFGL correspondants. Pour cela, on applique les différences de définition : l'OFGL exclut les provisions et les cessions, et range les atténuations autrement.

Une erreur d'un seul centime dans une balance suffit à bloquer l'écriture.

## Régénérer (mainteneurs)

```bash
python3 tests/reference/outils/telecharger_balance.py JEU 'ident="…"' balances/....csv   # balance DGFiP (sommes recoupées avec le serveur)
python3 tests/reference/outils/fabriquer_balances_essai.py DOSSIER_PLANS                 # balances d'essai fictives
python3 tests/reference/outils/fabriquer_attendus.py DOSSIER_PLANS DOSSIER_OFGL           # attendus.json, avec recoupement bloquant
```

- **DOSSIER_PLANS** contient `plan_<année>_M57_<A|D|P>.xml`, téléchargés depuis `odm-budgetaire.org/composants/normes/<année>/M57/<déclinaison>/planDeCompte.xml`.
- **DOSSIER_OFGL** contient les agrégats OFGL de chaque budget et les formules de l'année (data.ofgl.fr, jeux `ofgl-base-communes`, `ofgl-base-gfp`, `ofgl-base-syndicats-consolidee`, `methodologie-ofgl-formules-des-agregats-financiers`).

**Pour ajouter un budget de référence :** téléchargez sa balance, ajoutez-la à la liste `CAS` de `fabriquer_attendus.py`, régénérez, puis relancez `verifier.js`.
