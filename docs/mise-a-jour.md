# Mettre à jour les données

À faire deux fois par an : quand la DGFiP publie les balances de l'année précédente, et quand les dotations de l'année sont notifiées.

1. Vérifier que les adresses répondent encore : `python3 outils/telecharger_donnees.py /tmp/budget --essai`.
2. Changer l'année (`AN`) dans `outils/telecharger_donnees.py` et `outils/donnees_officielles.js`.
3. Télécharger (une demi-heure, 2 Go) : `python3 outils/telecharger_donnees.py /tmp/budget`.
4. Fabriquer : `node --max-old-space-size=6000 outils/donnees_officielles.js /tmp/budget/csv AAAA-MM-JJ`.
5. Lire le recoupement dans `src/officiel/bilan.json` : les frais de personnel doivent tous concorder.
6. Remplacer « 2025 » dans les phrases de l'entrée (`src/app/clair.js`), puis `python3 build/assembler.py` et les tests.

## Vérifier l'import après une modification

`node --test tests/tableur.test.js`, puis `node tests/tableurs_au_hasard.js 5000 <un nombre>`. Un fichier réel mal lu devient un exemple inventé de même forme dans `tests/donnees/tableurs/`, avec ses totaux dans `attendus.json`.

## Changer de plan de comptes

Les plans officiels sont sur [odm-budgetaire.org](http://odm-budgetaire.org/composants/normes/). Dans un même dossier :

1. `plan_<année>_M57_<A|D|P>.xml` : les `planDeCompte.xml`, de 2024 au nouvel exercice ;
2. `libelles_M57_<A|D>.xml` : les `libellePlanCompte.xml` du nouvel exercice, dans l'archive « print » du même plan.

Puis `python3 outils/fabriquer_chapitres_m57.py <dossier>`, `python3 outils/fabriquer_plan_prefecture.py <dossier>`, et les tests.

## Ce qui périme

| Élément | Lu ou publié | À revoir |
|---|---|---|
| Plan de comptes M57 2026 et 2027 | 17 décembre 2026 | dès la publication du plan 2028 (voir ci-dessous) ; l'outil prévient à partir du 1er janvier 2028 |
| Schéma XML 118 des documents budgétaires | valable pour 2026 et 2027 | à la publication d'un nouveau schéma (`SCHEMA` dans `src/coeur/prefecture.js`) |
| Articles du CGCT et du code de la commande publique (`src/clair/textes.json`) | 23 décembre 2026 | chaque année, et à chaque ordonnance ou loi de finances |
| Articles cités dans les documents Word (CGCT L1612-1 à L1612-40, R1612-52 à R1612-64, L2121-12, L2121-14, L5211-1 ; CGI 1636 B sexies et 1639 A) | 23 décembre 2026 | en même temps. Ils sont écrits dans `src/coeur/coeur.js` et `src/app/app.js` |
| Balances comptables DGFiP | exercice 2025 | à la publication des balances 2026 |
| Dotations notifiées | 2026 | à la notification 2027 |
| Année de renouvellement des conseils (RG-69) | 2026, 2032 | si le calendrier électoral change |

## Sources

- DGFiP, balances comptables : [communes](https://data.economie.gouv.fr/explore/dataset/balances-comptables-des-communes-en-2025/), [groupements](https://data.economie.gouv.fr/explore/dataset/balances-comptables-des-groupements-a-fiscalite-propre-depuis-2010/), [syndicats](https://data.economie.gouv.fr/explore/dataset/balances-comptables-des-syndicats-depuis-2010/).
- OFGL : [comptes, dotations et fiscalité](https://data.ofgl.fr/).
- DGCL, [plans de comptes et schémas de TotEM](http://odm-budgetaire.org/composants/).
- [geo.api.gouv.fr](https://geo.api.gouv.fr/) : communes, intercommunalités, départements.

Licence ouverte 2.0. Seule la source officielle fait foi : ici, les montants sont arrondis à l'euro.
