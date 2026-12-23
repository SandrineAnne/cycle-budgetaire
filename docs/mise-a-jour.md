# Mettre à jour les données

À faire deux fois par an : quand la DGFiP publie les balances de l'année précédente, et quand les dotations de l'année sont notifiées.

1. Vérifier que les adresses répondent encore : `python3 outils/telecharger_donnees.py /tmp/budget --essai`.
2. Changer l'année (`AN`) dans `outils/telecharger_donnees.py` et `outils/donnees_officielles.js`.
3. Télécharger (une demi-heure, 2 Go) : `python3 outils/telecharger_donnees.py /tmp/budget`.
4. Fabriquer : `node --max-old-space-size=6000 outils/donnees_officielles.js /tmp/budget/csv AAAA-MM-JJ`.
5. Lire le recoupement dans `src/officiel/bilan.json` : les frais de personnel doivent tous concorder.
6. Remplacer « 2025 » dans les phrases de l'entrée (`src/app/clair.js`), puis `python3 build/assembler.py` et les tests.

## Ce qui périme

| Élément | Lu ou publié | À revoir |
|---|---|---|
| Plan de comptes M57 2026 | décembre 2025 | dès la publication du plan 2027. Aucun trouvé au 23 décembre 2026 ; l'outil prévient à partir du 1er janvier 2027 |
| Articles du CGCT et du code de la commande publique (`src/clair/textes.json`) | 23 décembre 2026 | chaque année, et à chaque ordonnance ou loi de finances |
| Balances comptables DGFiP | exercice 2025 | à la publication des balances 2026 |
| Dotations notifiées | 2026 | à la notification 2027 |
| Année de renouvellement des conseils (RG-69) | 2026, 2032 | si le calendrier électoral change |

## Sources

- DGFiP, balances comptables : [communes](https://data.economie.gouv.fr/explore/dataset/balances-comptables-des-communes-en-2025/), [groupements](https://data.economie.gouv.fr/explore/dataset/balances-comptables-des-groupements-a-fiscalite-propre-depuis-2010/), [syndicats](https://data.economie.gouv.fr/explore/dataset/balances-comptables-des-syndicats-depuis-2010/).
- OFGL : [comptes, dotations et fiscalité](https://data.ofgl.fr/).
- [geo.api.gouv.fr](https://geo.api.gouv.fr/) : communes, intercommunalités, départements.

Licence ouverte 2.0. Seule la source officielle fait foi : ici, les montants sont arrondis à l'euro.
