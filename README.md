[![L'entrée de l'outil : la carte de France des communes, sous l'eau. On écrit « tigy », la carte plonge vers la commune et ses comptes de 2018 à 2025 apparaissent. Puis, sur une commune inventée : « Oui, le budget tient », et des vases plus ou moins remplis, un par chapitre. On écrit « réparer la chaudière de l'école, 4 500 € » : l'outil répond « Oui, grâce au chapitre ». Le budget devient ensuite un fleuve, puis une présentation plein écran : « Il reste 83 500 € pour investir ».](docs/captures/banniere-animee.webp)](https://sandrineanne.github.io/cycle-budgetaire/)

# Cycle budgétaire

**Novembre. La chaudière de l'école lâche. Reste-t-il de quoi la réparer ?** Dans une petite collectivité, la réponse est dans un tableau de deux cents lignes. Cet outil la donne en une phrase, puis aide à préparer le budget suivant et les documents du conseil.

[**Ouvrir l'outil**](https://sandrineanne.github.io/cycle-budgetaire/) · [Le télécharger](https://github.com/SandrineAnne/cycle-budgetaire/releases/latest) · [Ce qui a changé](CHANGELOG.md)

Gratuit. Sans compte. Rien n'est envoyé. Pour les communes, les intercommunalités et les syndicats, en nomenclature M57.

> 🟢 **Utilisable dès maintenant.** Il additionne sans soupirer, mais le logiciel financier garde le dernier mot : comparer les totaux affichés aux siens. Aucun comptable public n'a encore relu l'ensemble.
>
> Un défaut, une idée ? [Écrire une carte postale](https://sandrineanne.github.io/ecrire/?outil=cycle-budgetaire), sans compte, ou [ouvrir un ticket](https://github.com/SandrineAnne/cycle-budgetaire/issues) (compte GitHub gratuit nécessaire) : une correction peut arriver le jour même. [Ce que veut dire cet état](https://sandrineanne.github.io/#ou-en-sont-les-outils).
>
> **DSI, OPSN, intercommunalité ?** [L'installer chez soi, ou le refaire à son nom](https://sandrineanne.github.io/reprendre/#cycle-budgetaire).

<img alt="Version" src="https://img.shields.io/badge/version-2.1.0-1f7d9a"> <img alt="Licence EUPL 1.2" src="https://img.shields.io/badge/licence-EUPL%201.2-0b2f3d"> [![Tests](https://github.com/SandrineAnne/cycle-budgetaire/actions/workflows/tests.yml/badge.svg)](tests/reference/README.md)

---

## Essayer en une minute

1. [Ouvrir l'outil](https://sandrineanne.github.io/cycle-budgetaire/) et écrire le nom d'une commune. **Ses comptes officiels sont déjà là**, de 2018 à 2025.
2. Cliquer sur « Essayer avec une commune inventée ».
3. Dans « Peut-on dépenser ? », écrire une dépense avec des mots ordinaires.
4. Ouvrir « D'où vient l'argent ? », puis « Présenter au conseil ».

Pour travailler sur le vrai budget, il faut ouvrir un fichier : l'export du logiciel financier, tel qu'il est.

## Les sept questions

### 1. Où en est-on ?

Une phrase répond. Dessous, chaque vase est un chapitre, et l'eau, c'est ce qui reste.

![L'écran « Où en est-on ? » : « Oui, le budget tient. À ce rythme, il resterait environ 4 600 € », puis quatre vases : personnel, achats et services, subventions et contributions, intérêts.](docs/captures/point.jpg)

Le trait marque la part de l'année qui reste. Sous le trait, le chapitre se vide plus vite que l'année.

### 2. Peut-on dépenser ?

On écrit « réparer la chaudière de l'école, 4 500 € ». L'outil trouve la ligne et cherche la solution dans l'ordre :

| S'il reste assez… | La réponse |
|---|---|
| sur la ligne | Oui |
| dans le chapitre | Oui, grâce au chapitre : c'est lui que le conseil vote |
| dans un autre chapitre | Oui, avec un virement, si le conseil l'a permis |
| nulle part | Il faut une décision modificative |

![L'écran « Peut-on dépenser ? » : la phrase écrite, la ligne trouvée, la réponse « Oui, grâce au chapitre » et trois vases reliés.](docs/captures/depenser.jpg)

### 3. D'où vient l'argent ?

Le budget devient un fleuve. Chaque courant est large comme son montant. En doré : **ce qui reste pour investir**.

![Le fleuve du budget d'une commune inventée : les impôts, les dotations et les taxes entrent à gauche ; le personnel et les achats sortent à droite ; un courant doré continue vers l'investissement.](docs/captures/fleuve.jpg)

Un curseur répond aux « et si ? » : personnel à +3 %, impôts à −2 %. Le fleuve bouge, la phrase aussi. Il s'imprime, ou s'enregistre en image pour le bulletin municipal.

### 4. Que prévoir pour la suite ?

L'ajustement de l'année (les décisions modificatives), le budget suivant, et ce que le conseil peut autoriser **avant le vote** : le quart d'investissement, les restes à réaliser, les dates à tenir.

![L'écran « Avant le vote du budget 2028 » : le quart d'investissement par chapitre et le bouton « Délibération en Word ».](docs/captures/avant.jpg)

### 5. Que faire si… ?

Une ligne dépassée, une facture de décembre en janvier, un budget en déséquilibre : 14 situations, étape par étape. Chaque règle ouvre **le texte officiel, avec le passage surligné**.

![Une situation, « Des travaux commandés ne sont pas payés au 31 décembre », et l'article R. 1612-52 ouvert à droite.](docs/captures/que-faire-si.jpg)

### 6. Que donner au conseil ?

**À l'écran, le mode conseil** : une phrase par scène, en plein écran. Les flèches ou la télécommande suffisent.

![Le mode conseil : « Il reste 83 500 € pour investir », et le courant doré qui traverse l'écran.](docs/captures/conseil.jpg)

**Sur papier** : le point budget sur une page, la synthèse recto verso, le fleuve en affiche.

**Pour la séance, un dossier en un seul Word**, chiffres déjà remplis. Ce qui reste à écrire est surligné en jaune.

| La séance | Dans le dossier |
|---|---|
| Ajuster le budget | Rapport, délibération de la décision modificative |
| Débattre des orientations | Rapport d'orientation, délibération |
| Investir avant le vote | Délibération, avec le calcul du quart |
| Voter le budget | Rapport, présentation à mettre en ligne, budget, taux d'imposition, mouvements entre chapitres |
| Approuver les comptes | Rapport, compte financier unique, affectation du résultat calculée, restes à réaliser |

![Trois pages Word : rapport au conseil sur le budget, délibération des taux d'imposition, affectation du résultat.](docs/captures/documents-word.jpg)

Les délibérations s'écrivent au centime. Les rapports s'arrondissent à l'euro.

### 7. Est-ce prêt pour la préfecture ?

Depuis 2026, tous les documents budgétaires partent par voie numérique (CGCT, art. [L1612-40](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051731745) et [R1612-62](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053295418)). Un budget mal équilibré ou un compte supprimé, et il faut recommencer.

L'outil regarde **avant** : dans « Documents », « La vérification avant l'envoi ».

![La vérification avant l'envoi : « 1 point à corriger avant l'envoi : l'investissement n'est pas en équilibre, il manque 58 800 € de recettes », puis la liste des vérifications passées.](docs/captures/prefecture.jpg)

| Ce qui est vérifié | Exemple de réponse |
|---|---|
| L'équilibre de chaque section | « Il manque 58 800 € de recettes » |
| Les opérations d'ordre, écrites des deux côtés | « Chapitre 042 en dépense, chapitre 040 en recette » |
| Chaque compte, dans le plan M57 2027 | « 1316 supprimé en 2027. Comptes possibles : 13162, 13168 » |
| Les fonctions, à partir de 3 500 habitants | « 3 lignes sans fonction » |
| Le capital de la dette, couvert sans nouvel emprunt | « À vérifier » |

Un compte se remplace dans la fenêtre, sans toucher au fichier d'origine.

**Puis, si besoin, le fichier.** Le logiciel financier sait souvent le faire : dans ce cas, garder le sien. Sinon, l'outil écrit le document budgétaire en XML. [TotEM](http://odm-budgetaire.org/), le logiciel gratuit de l'État, l'ouvre, complète les annexes et scelle le budget voté. Le tiers de télétransmission l'envoie.

```mermaid
flowchart LR
  A[Budget préparé] --> B{Vérification}
  B -- à corriger --> A
  B -- rien ne bloque --> C[Fichier XML]
  C --> D[TotEM : annexes, scellement]
  D --> E[Tiers de télétransmission]
  E --> F[Préfecture]
```

---

## Les comptes officiels, déjà dedans

![La page de Tigy (Loiret) : recettes et dépenses de 2018 à 2025, comparaison avec les communes de même taille, dette, dotations et impôts.](docs/captures/comptes-officiels.jpg)

| Donnée | Années | Producteur |
|---|---|---|
| Comptes, un par un | 2025 | DGFiP, balances comptables |
| Recettes, dépenses, épargne, dette | 2018 à 2025 | OFGL |
| Dotations notifiées | 2024 à 2026 | OFGL |
| Taux et produits des impôts des communes | 2025 | OFGL |
| Noms, codes postaux, positions | 2026 | geo.api.gouv.fr |

Soit **34 875 communes, 1 266 intercommunalités et 8 561 syndicats**, budget principal seulement. À quoi cela sert :

- commencer sans aucun fichier : les lignes du budget suivant viennent des comptes 2025 ;
- ajouter seul le réalisé de l'année d'avant ;
- **repérer un oubli** : une dotation différente du montant notifié, un compte présent l'an dernier et absent du budget.

Pas de note, pas de classement. La comparaison se fait avec la médiane des communes de même taille.

## Quel fichier ouvrir ?

| Fichier | Ce que fait l'outil |
|---|---|
| Tableau, export du logiciel financier | Le lit tel qu'il est : Excel ancien ou récent, LibreOffice, CSV, texte, page HTML |
| Budget publié en données ouvertes, archive .zip | Le lit, et demande quel budget ou quelle année ouvrir |
| Budget XML transmis à la préfecture | Le lit sans réglage, avec ses codes (SIRET, comptable, budget) |
| Balance de la DGFiP | La reconnaît, et l'ajoute au budget déjà ouvert |
| Aucun | Part des comptes officiels, ou d'un modèle à remplir |

**Rien n'entre sans preuve.** Un budget se vote en équilibre : si les dépenses et les recettes lues sont égales, c'est le signe que tout a été lu, une seule fois. L'outil compare aussi aux totaux écrits dans le fichier. Un écart s'affiche en toutes lettres, avant d'importer. Les lignes écartées restent consultables.

Titres sur plusieurs lignes, dépenses et recettes côte à côte, montants en milliers d'euros, sous-totaux, feuilles en double, plusieurs budgets dans un fichier : c'est prévu. Plan de comptes M57 2027 intégré (2 170 comptes) : le chapitre, la section et le sens se déduisent du compte.

![La fenêtre « Vérifier avant d'importer » : « Ce fichier contient 2 budgets. Choisir ce qui s'ouvre », puis « Dépenses et recettes votées sont égales ».](docs/captures/import.jpg)

## Sa place parmi les autres outils

| Type d'outil | Ce qu'il fait bien | Ce que fait celui-ci |
|---|---|---|
| Logiciel financier | Tient la comptabilité, mandate, transmet | Ne le remplace pas : lit ce qu'il exporte |
| TotEM, gratuit, de l'État | Contrôle, complète les annexes, scelle pour la préfecture | Vérifie avant, et prépare le fichier à y ouvrir |
| Prospective financière | Projette les comptes sur plusieurs années | Regarde l'année en cours, chapitre par chapitre |
| Simulateur de loi de finances | Dit l'effet d'un texte national | Part du budget réel de la collectivité |
| Tableau de bord en ligne | Suit les chiffres à plusieurs, avec un compte | S'ouvre sans compte, et rien ne sort du poste |

---

## Des calculs vérifiés

**L'import, essayé sur 444 vrais budgets** de 78 collectivités, publiés en données ouvertes. Chacun a été calculé une seconde fois, par un autre programme.

| Résultat | Fichiers |
|---|---:|
| Identique au second calcul | 357 |
| Prouvé par le fichier lui-même : équilibre ou totaux retrouvés | 40 |
| Contrôlé à la main | 9 |
| Lu avec un avertissement : fichier incomplet ou sans numéro de compte | 14 |
| Refusé, avec la raison : page web, tableau de dette, reçu… | 24 |

Ces essais ont fait corriger beaucoup de lectures fausses. La mesure la plus honnête est donc celle-ci : sur les **85 derniers fichiers, jamais vus avant**, 78 étaient exacts du premier coup, 3 refusés, 3 faux mais signalés, et **1 faux sans avertissement**, de 403 € sur 85 millions. Il est corrigé. D'autres formes restent possibles.

- **Des tableaux tirés au hasard**, par dizaines de milliers, avec un résultat connu d'avance : aucun écart sur la version publiée.
- **Le fichier pour la préfecture** respecte le schéma officiel 118. Les contrôles de comptes de l'outil et ceux de TotEM donnent la même liste sur 10 vrais budgets M57. Le budget 2025 d'une ville de 14 000 habitants, relu puis réécrit, garde 754 lignes sur 760 à l'identique ; les 6 autres, des travaux pour des tiers, ont le bon montant mais perdent leur numéro d'opération.
- **Les montants des documents Word** ont été recalculés à part, sur trois budgets.
- **Quatre budgets réels** sont relus à chaque modification et comparés au centime. Le bouton « Vérifier l'outil » refait ce test sur place. [Méthode](tests/reference/README.md).
- **Les comptes embarqués sont recoupés** avec ceux de l'Observatoire. Sur 42 431 budgets, les frais de personnel concordent tous à 20 € près. Les dépenses et les recettes de fonctionnement concordent pour 42 309 ; les écarts restants semblent tenir au traitement des communes du Grand Paris.
- **Chaque règle de droit citée** porte son article, lu le 23 décembre 2026. Un test vérifie que le passage surligné existe mot à mot.

### Ce qu'il faut savoir

- Les budgets essayés viennent surtout de grandes collectivités : ce sont elles qui publient. L'export de chaque logiciel de petite commune n'a pas pu être essayé. **Toujours comparer les totaux affichés** à ceux du logiciel.
- Le fichier pour la préfecture **n'a pas encore été ouvert dans TotEM lui-même**. Il ne contient ni les annexes ni les opérations d'équipement, et vaut pour un budget voté par nature. Faire un essai avant la date limite.
- Les documents sont des modèles. Les opérations d'ordre et les résultats du compte financier unique sont à reprendre avec le comptable public.
- La fin d'année est une **estimation**. Elle prolonge le rythme des dépenses courantes et ignore les saisons.
- La ligne proposée pour une dépense vient de mots-clés. **À vérifier** avant d'engager.
- Les budgets votés en 2026 ne sont pas publiés au niveau national : l'année en cours demande donc un fichier.
- Les budgets annexes et les budgets hors M57 ne sont pas dans les comptes embarqués.
- Aucun juriste ni comptable public n'a encore relu l'ensemble. En cas de doute : le conseiller aux décideurs locaux ou la préfecture.
- Accessibilité : non conforme, faute d'audit RGAA. Le clavier, le zoom et la réduction des animations sont pris en compte.

## Garder les données dans la durée

Le navigateur garde un **brouillon**. L'**original**, c'est le classeur Excel fait avec le bouton « Enregistrer ».

| Quand | Quoi faire |
|---|---|
| À chaque séance | « Enregistrer », puis ranger le classeur dans le dossier partagé de la collectivité |
| Chaque mois | Ouvrir le nouvel export du logiciel financier : les saisies restent |
| Chaque année | Ouvrir le fichier de la nouvelle année : un budget neuf s'ouvre, l'ancien reste gardé |
| Pour l'archive | Garder ensemble le dernier classeur et une copie de l'outil |

- **Le classeur se lit sans l'outil**, et se rouvre dedans avec toutes les saisies.
- **On peut le compléter dans Excel**, dans les colonnes jaunes. À la réouverture, l'outil montre chaque changement et demande avant de le reprendre.
- **Un budget = une collectivité et une année.** Une secrétaire de mairie qui suit trois communes et un budget d'eau garde quatre budgets séparés.
- Le classeur n'est pas chiffré. Retirer les noms de personnes avant de le partager.

![La fenêtre « Où sont les données ? » : les budgets gardés dans le navigateur, puis le rôle du fichier enregistré.](docs/captures/donnees.jpg)

**Et si l'outil n'était plus tenu à jour ?** Le fichier téléchargé continue de s'ouvrir, sans internet. La licence permet à toute collectivité ou à tout opérateur public de le reprendre. Ce qui vieillirait : les comptes officiels, les articles cités et le plan de comptes, tous datés dans l'outil.

## Rien ne part

La page lit les comptes officiels publiés avec elle, et rien d'autre. Une règle du navigateur (`connect-src 'none'`) lui interdit d'envoyer quoi que ce soit. Les montants saisis restent dans le navigateur et dans les fichiers enregistrés. En contrepartie, personne ne peut retrouver un travail perdu. L'assistant n'est pas une IA : il cherche dans des réponses écrites.

**Sans internet** : le fichier téléchargé suffit pour ouvrir un budget. Pour emporter aussi les comptes officiels, choisir la collectivité en ligne puis « Plus », « Garder une copie hors ligne ».

---

## Pour les développeurs

```
index.html   l'outil, fabriqué par build/assembler.py
donnees/     comptes officiels, un fichier par département (48 Mo en tout, un seul lu à la fois)
src/coeur/   calculs, sans interface : tableurs, documents, « budget en clair », fleuve, comptes officiels, budgets séparés, préfecture
src/app/     écrans ; src/clair/ situations et textes officiels
outils/      fabrication des données et des exemples inventés
tests/       règles, budgets de référence, parcours dans le navigateur
```

```bash
python3 build/assembler.py                                                  # fabrique index.html et dist/
node --test tests/*.test.js                                                 # règles, import, fleuve, documents, préfecture
node tests/tableurs_au_hasard.js 5000 7                                     # 5 000 tableaux tirés au hasard
node tests/reference/verifier.js index.html                                 # non-régression au centime
NODE_PATH=$(npm root -g) node tests/essai_parcours.js index.html firefox    # parcours complet
```

Les règles sont dans [SPEC.md](SPEC.md). La mise à jour annuelle des données : [docs/mise-a-jour.md](docs/mise-a-jour.md). Aucune bibliothèque externe.

## Contribuer

Un export que l'outil ne reconnaît pas, une situation qui manque, une phrase obscure : [CONTRIBUTING.md](CONTRIBUTING.md). Envoyer seulement la ligne de titres, **jamais de données réelles**.

## Origine et licence

Conçu dans une collectivité pour son propre budget, puis ouvert à toutes. Fabriqué avec l'aide d'une IA (Claude). Licence [EUPL 1.2](LICENSE) ; polices et données publiques : [LICENCES-TIERS.md](LICENCES-TIERS.md).
