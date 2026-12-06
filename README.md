<p align="center"><img src="docs/captures/banniere.png" alt="Budget et exécution — collectivités : le budget de votre collectivité dans un seul fichier" width="100%"></p>

<p align="center">
<a href="https://sandrineanne.github.io/cycle-budgetaire/"><b>▶ Essayer la démonstration</b></a> ·
<a href="https://github.com/SandrineAnne/cycle-budgetaire/releases/latest"><b>⬇ Télécharger l'outil</b></a> ·
<a href="#démarrer-en-3-minutes">Démarrer</a> ·
<a href="#les-rapports-et-délibérations">Rapports et délibérations</a> ·
<a href="#des-calculs-vérifiés-sur-de-vrais-budgets">Calculs vérifiés</a> ·
<a href="#vos-données-restent-chez-vous">Vos données</a> ·
<a href="CHANGELOG.md">Nouveautés</a>
</p>

<p align="center">
<img alt="Licence EUPL 1.2" src="https://img.shields.io/badge/licence-EUPL%201.2-283583">
<img alt="Version" src="https://img.shields.io/badge/version-1.13.2-44BDD0">
<img alt="100 % local" src="https://img.shields.io/badge/donn%C3%A9es-100%20%25%20locales-1b7a43">
<img alt="Navigateurs" src="https://img.shields.io/badge/Edge%20%C2%B7%20Chrome%20%C2%B7%20Firefox%20%C2%B7%20Safari-test%C3%A9s-ED6E6C">
<a href="tests/reference/README.md"><img alt="Tests sur de vrais budgets" src="https://github.com/SandrineAnne/cycle-budgetaire/actions/workflows/tests.yml/badge.svg"></a>
</p>

# Budget et exécution — collectivités

**Suivre l'exécution du budget, préparer le suivant et produire les documents pour les élus : dans un seul fichier HTML, gratuit, qui s'ouvre dans le navigateur.**

Pour les **communes, intercommunalités et syndicats**, en nomenclature **M57**. Rien à installer, aucun serveur, aucun compte : vos chiffres ne quittent pas votre poste.

> **Pas de fichier sous la main ?** Ouvrez la démonstration et cliquez sur « Découvrir en un clic » : une communauté de communes fictive, budget 2027 arrêté au 30 novembre, propositions pour 2028.

---

## Ce que l'outil fait pour vous

<table>
<tr>
<td width="50%" valign="top">

### 📥 Votre fichier, tel qu'il est
Tableau Excel ou CSV de suivi, export du logiciel financier, **budget XML (TotEM)**, **balance comptable DGFiP**. L'outil reconnaît les colonnes ; vous vérifiez. Le réglage est gardé pour l'année suivante.

### 📊 L'exécution en un coup d'œil
Voté, engagé, mandaté, disponible, par fonction ou par service ; les lignes en dépassement ou en retard ressortent d'elles-mêmes.

### ✏️ Le budget suivant et les ajustements
Une case par ligne pour le budget de l'année suivante ; décisions modificatives ou budget supplémentaire, besoins justifiés et équilibre calculé.

</td>
<td width="50%" valign="top">

### 🗳️ La synthèse élus
Une feuille A4 recto verso par politique publique : le chiffre clé, la trajectoire, 3 messages à retenir, ce qui bouge. Lisible en noir et blanc.

### 📝 Rapports et délibérations pré-rédigés
Présentation synthétique, rapport d'orientation budgétaire, délibérations : vos chiffres sont déjà dedans. **Fini les erreurs de copier-coller.**

### 💬 Un assistant, sans internet
« plus fortes hausses », « combien pour les déchets ? », « par où commencer ? » : il répond à partir du guide et de vos chiffres. Ce n'est pas une IA générative : rien ne sort du poste.

</td>
</tr>
</table>

<p align="center"><img src="docs/captures/demo.png" alt="L'outil sur la démonstration : cartes par fonction, onglets, premiers pas, graphiques" width="92%"></p>

---

## Démarrer en 3 minutes

1. **Ouvrez l'outil** : la [page de démonstration](https://sandrineanne.github.io/cycle-budgetaire/), ou le fichier téléchargé depuis la [dernière version](https://github.com/SandrineAnne/cycle-budgetaire/releases/latest) (un seul fichier HTML, à garder sur votre poste : il fonctionne hors ligne).
2. **Choisissez une porte** : la démonstration, votre fichier, ou le modèle vierge à remplir dans Excel.
3. **Suivez les « Premiers pas »** affichés en haut de l'écran : six gestes, cochés tout seuls au fur et à mesure.
4. **En fin de séance**, « Enregistrer mes données » : un fichier à recharger la prochaine fois, sur n'importe quel poste.

<p align="center"><img src="docs/captures/accueil.png" alt="Accueil : découvrir en un clic, importer mon fichier, partir d'un modèle" width="80%"></p>

<details>
<summary><b>Quels fichiers importer ?</b></summary>

| Fichier | Ce que fait l'outil |
|---|---|
| Tableau Excel ou CSV (suivi, export du logiciel financier) | Repère la ligne des titres, propose une colonne pour chaque information (compte, chapitre, fonction, service, prévu, voté, engagé, mandaté, proposé, réalisé de l'an dernier), écarte les totaux et les lignes de titre, garde le réglage comme modèle |
| Budget XML (TotEM ou logiciel, transmis à la préfecture) | Lu sans aucun réglage ; opérations d'ordre écartées |
| Balance comptable DGFiP (data.economie.gouv.fr) | Reconnue d'elle-même ; déposée après le budget, elle ajoute le réalisé de l'année précédente |
| Rien ? | Un modèle à remplir dans Excel, puis à déposer |

Plan de comptes M57 2026 intégré (2 041 comptes) : chapitre, section et sens se déduisent du compte.

<p align="center"><img src="docs/captures/import.png" alt="Assistant d'import : les colonnes sont reconnues et proposées" width="55%"></p>
</details>

---

## La synthèse pour les élus

Une feuille, recto verso, par carte (fonction, service ou tout le budget). Au recto : le chiffre clé, la trajectoire (réalisé de l'an dernier, budget et voté de l'année, proposé pour l'an prochain), 3 messages à retenir, les thématiques en barres. Au verso : les hausses et les baisses face à face, puis le tableau par section.

<p align="center"><img src="docs/captures/synthese.png" alt="Synthèse élus : recto et verso" width="100%"></p>

---

## Les rapports et délibérations

Le bouton **« Rapports budgétaires »** produit un document Word **à relire** : il est pré-rempli avec les chiffres de l'outil, et ce qui reste à écrire est **surligné en jaune**. Le vocabulaire et les visas suivent le type de collectivité : conseil municipal, conseil communautaire ou comité syndical ; maire ou président.

| Document | Référence (CGCT) |
|---|---|
| Présentation brève et synthétique du budget, à mettre en ligne | art. L1612-35 IV |
| Rapport d'orientation budgétaire (communes de moins de 3 500 habitants non tenues ; EPCI : voir L5211-36) | art. L1612-26, L2312-1, L5211-36 |
| Délibération de prise d'acte du débat d'orientation budgétaire | art. L1612-26 |
| Délibération d'adoption du budget primitif (avant le 15 avril, ou le 30 avril l'année du renouvellement) | art. L1612-2 |
| Délibération de décision modificative (numérotée) ou de budget supplémentaire (reprise des résultats) | art. L1612-26, L1612-35 |

Les articles sont ceux du code général des collectivités territoriales dans sa rédaction applicable depuis l'exercice 2026 (ordonnance n° 2025-526 du 12 juin 2025). Ces modèles ne remplacent ni la relecture par vos services, ni le contrôle de légalité.

<p align="center"><img src="docs/captures/rapports.png" alt="Trois pages Word générées : présentation synthétique, rapport d'orientation, délibération du budget primitif" width="90%"></p>

---

## Vos données restent chez vous

- Le fichier fonctionne **hors ligne**. Une règle de sécurité du navigateur (Content-Security-Policy) **interdit tout appel réseau**.
- Les données sont gardées dans le navigateur du poste et dans les fichiers que **vous** enregistrez. Rien n'est envoyé, à personne.
- L'assistant intégré est un moteur de recherche local : **aucune IA en ligne**.
- Testé sur Edge et Chrome (Chromium), Firefox et Safari (WebKit), y compris sur un portable 13 pouces.

<p align="center"><img src="docs/captures/assistant.png" alt="L'assistant répond « plus fortes hausses » avec les montants" width="48%"> <img src="docs/captures/execution.png" alt="Onglet Exécution : voté, engagé, mandaté, lignes à surveiller" width="48%"></p>

---

## Des calculs vérifiés sur de vrais budgets

Le bouton **« Vérifier l'outil »** (accueil ou groupe « Outils ») rejoue en une seconde l'import de **4 budgets réels de 2024**, publiés par la DGFiP : une petite commune en M57 abrégée, une commune moyenne en M57 développée, une communauté de communes et un syndicat mixte. Il compare le résultat, **au centime, chapitre par chapitre**, à des chiffres attendus.

- **Les chiffres attendus sont calculés hors de l'outil**, à partir du plan de comptes M57 officiel.
- **Ils sont recoupés au centime avec l'OFGL**, l'observatoire des finances locales : 78 agrégats identiques, et les 16 totaux par section réconciliés.
- **Deux balances d'essai fictives complètent le test.** Elles éprouvent la règle sur chacun des quelque 2 000 comptes du plan, des deux côtés.
- **17 règles de calcul nommées** reprennent chacune une correction passée, avec un exemple réel. Si l'une casse, le test dit laquelle et pourquoi.
- **Les budgets de référence sont figés.** Leur millésime DGFiP et leur empreinte SHA-256 sont inscrits : un fichier modifié est refusé.

Vous avez modifié le fichier ? `node tests/reference/verifier.js votre-fichier.html` dit en une seconde si un calcul a bougé. Le même contrôle tourne sur ce dépôt à chaque modification (pastille « tests » en haut de page). Détails et méthode : [tests/reference](tests/reference/README.md).

---

## Ce que l'outil n'est pas

Il **ne remplace pas votre logiciel financier** (comptabilité, mandats, titres) : il exploite ce que celui-ci produit déjà. Il travaille sur une personne à la fois ; pour une équipe qui saisit à plusieurs, une version adossée à une base [Grist](https://www.getgrist.com/) est à l'étude (voir la feuille de route).

## Feuille de route

- Communes pilotes : retours sur l'import de vrais fichiers (XML TotEM, exports de logiciels) — bienvenus dans les *issues*.
- Niveau « équipe » : les mêmes calculs dans des widgets Grist, pour saisir à plusieurs (demandes des services, arbitrage, pluriannuel), avec une passerelle depuis ce fichier.
- Reprise possible par les opérateurs publics de services numériques, pour des solutions mutualisées entre collectivités.

---

## Pour les développeurs

```
index.html      l'outil complet (un seul fichier, servi par GitHub Pages)
src/            sources : application, cœur de calcul, assistant, prise en main, plan de comptes M57
demo/           budget fictif de la démonstration (outils/fabriquer_demo_collectivite.py le régénère)
build/          assembler.py : fabrique index.html à partir des sources
tests/          tests du cœur (node --test), budgets de référence (tests/reference) et essais navigateur (Playwright)
```

```bash
python3 build/assembler.py                                    # fabrique dist/ et index.html
node --test tests/generique.test.js                           # tests du cœur
node tests/reference/verifier.js                              # budgets de référence : non-régression au centime (1 s)
NODE_PATH=$(npm root -g) node tests/essai_parcours.js index.html firefox   # parcours complet (40 vérifications)
```

Aucune dépendance à l'exécution : HTML, CSS et JavaScript ; lecture des classeurs Excel et écriture des fichiers Word et Excel incluses.

## Contribuer

Les retours de collectivités sont précieux : fichier non reconnu (envoyez seulement sa ligne de titres, **jamais de données réelles**), amélioration d'un modèle de délibération (avec la référence Légifrance), idée d'écran. Voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Origine

Conçu au sein d'une collectivité territoriale pour son propre cycle budgétaire, puis ouvert à toutes. Fabriqué avec l'aide d'une IA (Claude), selon une méthode qui impose une spécification validée avant le code, des tests à chaque version et un contrôle avant chaque diffusion.

## Licence

[EUPL 1.2](LICENSE) — licence publique de l'Union européenne, l'une des licences prévues pour les logiciels des administrations (code des relations entre le public et l'administration, art. D323-2-1). Vous pouvez utiliser, modifier et redistribuer l'outil ; les améliorations redistribuées restent sous la même licence.
