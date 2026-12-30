/* « Que faire si… ? » : situations budgétaires courantes. Chaque étape qui énonce une règle porte son article et le
   passage exact qui la fonde (vérifié mot à mot par tests/clair.test.js) ; sans article, c'est un conseil pratique. */
(function (g) {
  'use strict';
  const S = [
    { id: 'ligne', q: 'Une ligne est dépassée', mots: 'ligne depassee article compte trop depense negatif rouge',
      resume: 'Ce n’est pas forcément un problème : le budget se vote par chapitre.',
      faire: [
        { t: 'Regarder le chapitre, pas seulement la ligne. S’il lui reste assez, la dépense passe.', ref: 'L1612-28', p: 'Les crédits sont votés par chapitre et, si l\'assemblée délibérante en décide ainsi, par article.' },
        { t: 'Si le budget est voté par article, le maire ou le président prend d’abord une décision de virement dans le chapitre.', ref: 'L1612-28', p: 'peut effectuer, par décision expresse, des virements d\'article à article à l\'intérieur du même chapitre' },
        { t: 'Noter pourquoi la ligne a dépassé : c’est utile pour le budget suivant.' }],
      eviter: 'Changer de compte pour cacher le dépassement : la dépense doit rester sur le compte qui correspond.', aller: ['suivi', 'Voir les lignes'] },
    { id: 'chapitre', q: 'Un chapitre n’a plus assez', mots: 'chapitre depasse vide plus de credit insuffisant manque 011 decision modificative dm virement',
      resume: 'Deux solutions : un virement entre chapitres, ou une décision modificative.',
      faire: [
        { t: 'Vérifier dans la délibération du budget si le conseil a autorisé les virements entre chapitres, et jusqu’à quel montant (7,5 % au plus).', ref: 'L1612-28', p: 'ne pouvant dépasser 7,5 % des dépenses réelles de chacune des sections' },
        { t: 'Si oui : décision du maire ou du président, puis information du conseil à la séance suivante.', ref: 'L1612-28', p: 'informe celle-ci de ces mouvements de crédits lors de sa plus proche séance' },
        { t: 'Sinon : faire voter une décision modificative, avant de commander.', ref: 'L1612-26', p: 'Le budget primitif, le budget supplémentaire et les décisions modificatives sont votés par l\'assemblée délibérante.' }],
      eviter: 'Prendre sur les dépenses de personnel, ou les augmenter, par simple virement : la loi les exclut.', aller: ['dm', 'Préparer l’ajustement'] },
    { id: 'imprevu', q: 'Une grosse dépense imprévue tombe', mots: 'imprevu urgence panne chaudiere sinistre tempete accident depense imprevue',
      resume: 'Chercher d’abord ce qui reste, puis faire voter ce qui manque.',
      faire: [
        { t: 'Écrire la dépense dans « Peut-on dépenser ? » : l’outil dit ce qui reste et ce qui manque.' },
        { t: 'Si le conseil a voté une autorisation « dépenses imprévues », elle permet d’engager. Elle ne dépasse jamais 2 % des dépenses réelles de la section.', ref: 'L1612-37', p: 'leur montant ne peut être supérieur à 2 % des dépenses réelles de la section' },
        { t: 'Sinon, convoquer le conseil pour une décision modificative.', ref: 'L1612-11', p: 'des modifications peuvent être apportées au budget par l\'organe délibérant, jusqu\'au terme de l\'exercice' },
        { t: 'Prévenir l’assurance avant de réparer si c’est un sinistre.' }],
      aller: ['depenser', 'Écrire la dépense'] },
    { id: 'personnel', q: 'Les salaires vont dépasser', mots: 'personnel salaire salaires 012 remplacement agent paie cotisation',
      resume: 'Seul le conseil peut ajouter des crédits de personnel.',
      faire: [
        { t: 'Faire voter une décision modificative : un simple virement ne peut pas toucher aux dépenses de personnel.', ref: 'L1612-28', p: 'à l\'exclusion des crédits relatifs aux dépenses de personnel' },
        { t: 'Compter tous les mois qui restent, avec les cotisations, les remplacements et le treizième mois s’il existe.' }],
      aller: ['dm', 'Préparer l’ajustement'] },
    { id: 'janvier', q: 'Le budget n’est pas voté au 1er janvier', mots: 'janvier pas vote debut annee avant le vote payer fonctionnement continuer',
      resume: 'La collectivité continue de fonctionner, dans les limites de l’année précédente.',
      faire: [
        { t: 'Fonctionnement : engager et payer jusqu’au montant inscrit au budget de l’année précédente.', ref: 'L1612-1', p: 'dans la limite de celles inscrites au budget de l\'année précédente' },
        { t: 'Emprunts : payer les échéances en capital qui arrivent avant le vote.', ref: 'L1612-1', p: 'Il est en droit de mandater les dépenses afférentes au remboursement en capital des annuités de la dette' },
        { t: 'Investissement : seulement avec une délibération, et au plus le quart de l’année précédente.', ref: 'L1612-1', p: 'dans la limite du quart des crédits ouverts au budget de l\'exercice précédent' }],
      aller: ['avant', 'Calculer le quart'] },
    { id: 'quart', q: 'Il faut investir avant le vote du budget', mots: 'investir quart 25 % autorisation deliberation janvier fevrier travaux avant vote',
      resume: 'Le conseil peut l’autoriser, jusqu’au quart des crédits d’investissement de l’année précédente.',
      faire: [
        { t: 'Partir des crédits d’investissement ouverts l’année précédente, sans le remboursement de la dette.', ref: 'L1612-1', p: 'non compris les crédits afférents au remboursement de la dette' },
        { t: 'Compter le budget primitif et les décisions modificatives, mais retirer les restes à réaliser repris de l’année d’avant. Plusieurs préfectures le rappellent dans leurs fiches.' },
        { t: 'Écrire dans la délibération le montant et à quoi il sert.', ref: 'L1612-1', p: 'précise le montant et l\'affectation des crédits' },
        { t: 'Reprendre ces crédits dans le budget au moment du vote.', ref: 'L1612-1', p: 'sont inscrits au budget lors de son adoption' }],
      eviter: 'Attendre le 15 avril : sans budget adopté à cette date, l’autorisation s’arrête.', aller: ['avant', 'Calculer le quart'] },
    { id: 'rar', q: 'Des travaux commandés ne sont pas payés au 31 décembre', mots: 'reste a realiser rar 31 decembre report travaux commande pas paye facture fin annee',
      resume: 'Ce sont des restes à réaliser : on les liste, et ils passent sur l’année suivante.',
      faire: [
        { t: 'Lister les dépenses d’investissement engagées et non mandatées, et les recettes certaines pas encore demandées.', ref: 'R1612-52', p: 'correspondent aux dépenses engagées non mandatées et aux recettes certaines n\'ayant pas donné lieu à l\'émission d\'un titre' },
        { t: 'Faire signer cet état : il permet de payer dès janvier, sans attendre le budget.', ref: 'R1612-64', p: 'Cet état vaut ouverture provisoire de crédits.' },
        { t: 'Garder la preuve de chaque ligne : devis signé, marché, arrêté de subvention.' }],
      eviter: 'Y mettre un projet qui n’a pas été commandé : sans engagement, ce n’est pas un reste à réaliser.', aller: ['avant', 'Voir les restes à réaliser'] },
    { id: 'factures', q: 'Une facture de décembre arrive en janvier', mots: 'facture decembre janvier rattachement journee complementaire fin exercice',
      resume: 'Le conseil peut encore ajuster le fonctionnement pendant vingt et un jours.',
      faire: [
        { t: 'Vérifier que la dépense a bien été engagée avant le 31 décembre.' },
        { t: 'S’il manque des crédits de fonctionnement, faire voter l’ajustement au plus tard le 21 janvier.', ref: 'L1612-11', p: 'Dans le délai de vingt et un jours suivant la fin de l\'exercice budgétaire' },
        { t: 'Envoyer la délibération à la préfecture dans les cinq jours qui suivent cette limite, et finir les mandats au 31 janvier.', ref: 'L1612-11', p: 'doivent être achevés au plus tard le 31 janvier' }],
      eviter: 'Compter sur ce délai pour l’investissement : il ne vaut que pour le fonctionnement et les opérations d’ordre.' },
    { id: 'recette', q: 'Une recette n’arrive pas', mots: 'recette subvention retard pas recue loyer impaye titre dotation encaisser',
      resume: 'Savoir d’abord si elle est en retard, ou perdue.',
      faire: [
        { t: 'Vérifier que le titre a été émis, ou que la demande de versement est partie avec ses pièces.' },
        { t: 'Subvention d’investissement notifiée mais pas encore demandée : elle peut figurer dans les restes à réaliser.', ref: 'R1612-52', p: 'aux recettes certaines n\'ayant pas donné lieu à l\'émission d\'un titre' },
        { t: 'Si elle est perdue, corriger le budget : une recette doit être évaluée de façon sincère.', ref: 'L1612-4', p: 'les recettes et les dépenses ayant été évaluées de façon sincère' }],
      aller: ['suivi', 'Voir les recettes', 'R'] },
    { id: 'caisse', q: 'Il n’y a plus assez d’argent sur le compte', mots: 'tresorerie caisse compte 515 banque solde manque payer salaires decouvert ligne avance douzieme',
      resume: 'Le budget peut être bon et le compte vide. Chercher d’abord l’argent déjà gagné.',
      faire: [
        { t: 'Demander les subventions acquises : avance, acompte ou solde. Émettre les titres en attente.' },
        { t: 'Demander au préfet une avance sur les douzièmes d’impôts.', ref: 'L2332-2', p: 'un ou plusieurs douzièmes peuvent être versés en anticipation sur le rythme normal' },
        { t: 'Prévoir une ligne de trésorerie : le conseil en fixe le montant maximum, et peut charger le maire de la signer.', ref: 'L2122-22', p: 'De réaliser les lignes de trésorerie sur la base d\'un montant maximum autorisé par le conseil municipal' },
        { t: 'Prévenir le comptable public avant l’échéance. Les factures restent à payer dans les trente jours.', ref: 'R2192-10', p: 'est fixé à trente jours' }],
      eviter: 'Payer des travaux avec une ligne de trésorerie. Elle se rembourse vite : un chantier se finance par des subventions, l’épargne ou un emprunt.',
      aller: ['caisse', 'Voir les douze prochains mois'] },
    { id: 'relais', q: 'La personne qui suit le budget est absente', mots: 'absence absente secretaire mairie conge depart remplacement remplacant arret relais seule succession',
      resume: 'Tenir les paies, les factures et les dates. Le reste peut attendre.',
      faire: [
        { t: 'Retrouver le dernier classeur « Enregistrer » et le cahier de relais, s’il existe.' },
        { t: 'Appeler le comptable public et le support du logiciel : ils peuvent dire ce qui est en attente.' },
        { t: 'Demander un remplacement au centre de gestion.', ref: 'L452-44', p: 'Remplacer des agents territoriaux momentanément indisponibles' },
        { t: 'Si c’est le maire qui est absent, un adjoint signe à sa place.', ref: 'L2122-17', p: 'le maire est provisoirement remplacé, dans la plénitude de ses fonctions, par un adjoint' }],
      eviter: 'Se passer les mots de passe. Chaque personne a son compte : le support ou le responsable informatique l’ouvre.',
      aller: ['documents', 'Préparer le cahier de relais'] },
    { id: 'equilibre', q: 'Le budget n’est pas équilibré', mots: 'equilibre desequilibre deficit emprunt capital autofinancement chambre regionale',
      resume: 'Chaque section doit s’équilibrer, et l’emprunt ne peut pas rembourser l’emprunt.',
      faire: [
        { t: 'Équilibrer le fonctionnement et l’investissement, chacun de son côté.', ref: 'L1612-4', p: 'la section de fonctionnement et la section d\'investissement sont respectivement votées en équilibre' },
        { t: 'Vérifier que les ressources propres couvrent le capital des emprunts à rembourser.', ref: 'L1612-4', p: 'fournit des ressources suffisantes pour couvrir le remboursement en capital des annuités d\'emprunt' },
        { t: 'En cas de doute, appeler le conseiller aux décideurs locaux avant le vote : ensuite, le préfet peut saisir la chambre régionale des comptes.', ref: 'L1612-5', p: 'n\'est pas voté en équilibre réel, la chambre régionale des comptes, saisie par le représentant de l\'Etat' }],
      aller: ['bp', 'Voir le budget suivant'] },
    { id: 'retard-vote', q: 'Le budget ne sera pas voté à temps', mots: '15 avril 30 avril retard vote prefet date limite',
      resume: 'Passé la date limite, le préfet et la chambre régionale des comptes prennent la main.',
      faire: [
        { t: 'Vérifier la date : avant le 15 avril, ou avant le 30 avril l’année du renouvellement du conseil.', ref: 'L1612-2', p: 'avant le 15 avril de l\'exercice auquel il s\'applique, ou avant le 30 avril de l\'année du renouvellement' },
        { t: 'Prévenir la préfecture tout de suite si la date ne peut pas être tenue.' },
        { t: 'Des informations de l’État manquaient au 31 mars ? Le conseil a quinze jours après leur arrivée.', ref: 'L1612-2', p: 'dispose de quinze jours à compter de cette communication pour arrêter le budget' }],
      aller: ['avant', 'Voir les dates'] },
    { id: 'facture-due', q: 'Une facture est due, mais il n’y a pas de crédits', mots: 'facture payer pas de credit dette fournisseur retard paiement interets',
      resume: 'Une dette exigible doit être payée : il faut trouver les crédits vite.',
      faire: [
        { t: 'Surveiller le délai : trente jours pour payer une entreprise.', ref: 'R2192-10', p: 'est fixé à trente jours pour les pouvoirs adjudicateurs' },
        { t: 'Faire voter une décision modificative au prochain conseil, ou en convoquer un.', ref: 'L1612-11', p: 'des modifications peuvent être apportées au budget par l\'organe délibérant' },
        { t: 'Ne pas laisser traîner : la chambre régionale des comptes peut être saisie pour une dépense obligatoire non inscrite.', ref: 'L1612-15', p: 'les dépenses nécessaires à l\'acquittement des dettes exigibles' }],
      aller: ['depenser', 'Chercher où il reste'] },
    { id: 'engagement', q: 'Personne ne suit ce qui est déjà commandé', mots: 'engagement comptabilite engagee bon de commande devis signe suivre commandes',
      resume: 'C’est une obligation, et c’est ce qui évite les mauvaises surprises.',
      faire: [
        { t: 'Tenir la comptabilité des dépenses engagées dans le logiciel financier : le maire ou le président en a la charge.', ref: 'L1612-38', p: 'tient la comptabilité de l\'engagement des dépenses' },
        { t: 'En attendant, noter ici chaque devis signé : l’outil le retire de ce qui reste.' }],
      eviter: 'Croire que « pas encore payé » veut dire « disponible ».', aller: ['depenser', 'Noter une dépense'] },
    { id: 'resultat', q: 'Que faire du résultat de l’année passée ?', mots: 'resultat excedent affectation 1068 002 001 report compte financier unique cfu',
      resume: 'Après le vote du compte financier unique, le conseil décide de l’affectation.',
      faire: [
        { t: 'Voter le compte financier unique au plus tard le 30 juin.', ref: 'L1612-12', p: 'doit intervenir au plus tard le 30 juin de l\'année suivant l\'exercice' },
        { t: 'Affecter l’excédent de fonctionnement par délibération, à la décision budgétaire qui suit.', ref: 'L1612-32', p: 'est affecté en totalité dès la plus proche décision budgétaire suivant le vote du compte financier unique' },
        { t: 'Pour voter un budget complet au printemps, le résultat peut être repris par avance, à partir du 1er février.', ref: 'L1612-32', p: 'reporter de manière anticipée au budget le résultat de la section de fonctionnement' }],
      aller: ['documents', 'Préparer les délibérations'] }
  ];
  g.CB_SITUATIONS = S; if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
