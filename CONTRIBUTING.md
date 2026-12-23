# Contribuer

Les retours de collectivités sont les bienvenus, en particulier :
- un fichier de suivi ou un export de logiciel financier que l'import ne reconnaît pas (seulement sa ligne de titres, ou une copie **sans données réelles**) ;
- un essai du fichier XML dans TotEM : ce qu'il a accepté, ce qu'il a refusé (le message, sans le fichier) ;
- une situation qui manque dans « Que faire si… ? », ou une phrase difficile à comprendre ;
- une ligne mal devinée dans « Peut-on dépenser ? » : la phrase écrite et le compte attendu ;
- une amélioration des modèles de rapports ou de délibérations, avec la référence du texte (Légifrance).

Avant toute proposition de modification : `node --test tests/*.test.js` et `node tests/reference/verifier.js index.html` doivent passer, et l'outil doit s'ouvrir sans erreur (`tests/essai_ouverture.js`).
Ne jamais déposer de données réelles de collectivité dans une issue ou une contribution.
