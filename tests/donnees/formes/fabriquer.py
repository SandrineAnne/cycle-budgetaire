"""Les présentations rencontrées dans de vrais budgets publiés en données ouvertes, refaites avec un budget inventé.
Aucune donnée réelle : seule la forme (titres, codes, ordre des colonnes) vient des fichiers publiés.
python3 tests/donnees/formes/fabriquer.py   (openpyxl requis)"""
import csv, io, json, os, zipfile
import openpyxl
ICI = os.path.dirname(os.path.abspath(__file__))
# sens, section, chapitre, compte, fonction, libellé, montant, ordre
B = [('D', 'F', '011', '60612', '020', 'Énergie et électricité', 42000, 0), ('D', 'F', '011', '615221', '212', 'Entretien des bâtiments', 18000, 0), ('D', 'F', '012', '64111', '020', 'Rémunération principale', 96000, 0),
     ('D', 'F', '65', '65748', '40', 'Subventions aux associations', 9000, 0), ('D', 'F', '66', '66111', '01', 'Intérêts des emprunts', 3000, 0), ('D', 'F', '042', '6811', '01', 'Dotations aux amortissements', 12000, 1), ('D', 'F', '023', '023', '01', 'Virement à la section d’investissement', 30000, 1),
     ('R', 'F', '013', '6419', '020', 'Remboursements sur rémunérations', 2000, 0), ('R', 'F', '70', '7067', '212', 'Redevances des services périscolaires', 21000, 0), ('R', 'F', '73', '73111', '01', 'Impôts directs locaux', 105000, 0), ('R', 'F', '74', '741121', '01', 'Dotation de solidarité rurale', 62000, 0), ('R', 'F', '002', '002', '01', 'Résultat de fonctionnement reporté', 20000, 0),
     ('D', 'I', '16', '1641', '01', 'Emprunts en euros', 14000, 0), ('D', 'I', '21', '2188', '212', 'Autres immobilisations corporelles', 15000, 0), ('D', 'I', '23', '2313', '212', 'Constructions en cours', 60000, 0), ('D', 'I', '45', '458101', '01', 'Opérations sous mandat, dépenses', 5000, 0), ('D', 'I', '001', '001', '01', 'Solde d’exécution reporté', 6000, 0),
     ('R', 'I', '10', '10222', '01', 'FCTVA', 9000, 0), ('R', 'I', '13', '1321', '212', 'Subventions de l’État', 24000, 0), ('R', 'I', '16', '1641', '01', 'Emprunts en euros', 20000, 0), ('R', 'I', '45', '458201', '01', 'Opérations sous mandat, recettes', 5000, 0), ('R', 'I', '040', '28188', '01', 'Amortissement des immobilisations', 12000, 1), ('R', 'I', '021', '021', '01', 'Virement de la section de fonctionnement', 30000, 1)]
MOT = {'D': 'dépense', 'R': 'recette', 'F': 'fonctionnement', 'I': 'investissement'}
A = {}
def sommes(k=1.0, L=B): return {s + e: round(sum(x[6] for x in L if x[0] == s and x[1] == e) * k, 2) for s in 'DR' for e in 'FI'}
def noter(f, desc, mes='vo', att=None, **plus): A[f] = dict(desc=desc, mesure=mes, sommes=att or sommes(), **plus)
def ecrire(f, L, sep=';', code='utf-8'):
    s = io.StringIO(); csv.writer(s, delimiter=sep, lineterminator='\r\n').writerows(L); open(os.path.join(ICI, f), 'wb').write(s.getvalue().encode(code))
def classeur(f, L, nom='Feuil1'):
    w = openpyxl.Workbook(); w.active.title = nom
    for l in L: w.active.append(l)
    w.save(os.path.join(ICI, f))
SCDL = 'NATDEC ANNEE SIRET NOM CONTNAT CONTNAT_LABEL NATURE NATURE_LABEL FONCTION FONCTION_LABEL OPERATION SECTION OPBUDG CODRD MTREAL MTBUDGPREC MTRARPREC MTPROPNOUV MTPREV CREDOUV MTRAR3112 ARTSPE'.split()
def scdl(L, doc, an, nom, mt, inverse=False, lettres=False, texte=str):
    R = []
    for s, e, ch, c, fo, lib, m, o in L:
        d = dict(NATDEC=doc, ANNEE=an, SIRET='21999000100017', NOM=nom, CONTNAT=ch, CONTNAT_LABEL='Chapitre ' + ch, NATURE=c, NATURE_LABEL=lib, FONCTION=fo, SECTION=MOT[e], OPBUDG='ordre' if o else 'réel', CODRD=MOT[s], ARTSPE='non spécialisé')
        if inverse: d['CONTNAT'], d['NATURE'], d['CONTNAT_LABEL'], d['NATURE_LABEL'] = c, ch, lib, 'Chapitre ' + ch
        if lettres: d.update(CONTNAT='A' + d['CONTNAT'], NATURE='C' + d['NATURE'], FONCTION='R' + fo)
        for k, v in mt(m, (s, e, ch)).items(): d[k] = texte(v)
        R.append([d.get(k, '') for k in SCDL])
    return R
T = ['BGT_' + k for k in SCDL]
V = 'Valmorin-sur-Ourse'
ecrire('01-schema-national.csv', [T] + scdl(B, 'budget primitif', 2027, V, lambda m, x: dict(MTPREV=m, MTPROPNOUV=m, MTREAL=round(m * .83, 2), CREDOUV=m // 3))); noter('01-schema-national.csv', 'schéma national, budget primitif : le réalisé d’une autre année n’est pas repris', annee=2027, nom=V)
ecrire('02-codes-inverses.csv', [T] + scdl(B, 'budget primitif', 2027, 'Département inventé', lambda m, x: dict(CREDOUV=m), True, True), ','); noter('02-codes-inverses.csv', 'chapitre et compte inversés, codes précédés d’une lettre')
ecrire('03-montant-dans-realise.csv', [T] + scdl(B, 'budget primitif', 2027, V, lambda m, x: dict(MTREAL=m), texte=lambda v: f'{v:,.2f} €'.replace(',', ' '))); noter('03-montant-dans-realise.csv', 'budget voté rangé dans la colonne du réalisé, montants écrits « 1 100.00 € »')
annexe = [(s, e, ch, c, fo, lib, m // 10, o) for s, e, ch, c, fo, lib, m, o in B]
ecrire('04-annees-et-budgets.csv', [T] + sum([scdl(L, 'compte administratif', an, nom, lambda m, x, k=k: dict(MTREAL=m * k)) for an, k in ((2025, 1), (2026, 1.02)) for nom, L in ((V + ' budget principal', B), (V + ' budget annexe eau', annexe))], [])); noter('04-annees-et-budgets.csv', 'deux années et deux budgets : le principal de la dernière année', 're', sommes(1.02), annee=2026, choix={'an': 2, 'budget': 2})
LONG = ['Etape budgétaire', 'Année exercice', 'Code SIRET', 'Nom de la collectivité', 'Numéro du compte budgétaire', 'Libellé du compte budgétaire', 'Nature', 'Libellé de la nature', 'Fonction', 'Libellé de la fonction', 'Opération budgétaire votée', 'Section budgétaire', 'Type opération budgétaire', 'Code', 'Montant signé des réalisations budgétaires', 'Montant du budget précédent', 'Montant restant à réaliser N-1', 'Montant "Propositions nouvelles"', 'Montant budget voté', "Crédits ouverts à l'article", 'Montant reste à réaliser exercice', 'Article spécialisé']
ecrire('05-titres-en-toutes-lettres.csv', [LONG] + scdl(B, 'budget primitif', 2027, V, lambda m, x: dict(MTPREV=m), True)); noter('05-titres-en-toutes-lettres.csv', 'schéma national, titres écrits en toutes lettres')
rar = {('D', 'I', '23'): 10000, ('R', 'I', '13'): 10000}
ecrire('06-restes-a-realiser.csv', [T] + scdl(B, 'budget primitif', 2027, V, lambda m, x: dict(MTPREV=m - rar.get(x, 0) * (x[0] == 'D') - rar.get(x, 0) * (x[0] == 'R'), MTRARPREC=rar.get(x, 0)))); noter('06-restes-a-realiser.csv', 'restes à réaliser repris : ils s’ajoutent au voté')
ecrire('07-total-depenses-recettes-dos.csv', [['Budget', 'Section', 'Chapitre', 'N__Compte', 'Libellé_Compte', 'Total_dépenses', 'Total_recettes', 'Résultat_total', 'Dépenses_d_ordre', 'Collectivité', 'Dépenses_réelles']] + [['COM', e, ch + ' - Chapitre ' + ch, c, lib.replace('’', "'"), m if s == 'D' else 0, m if s == 'R' else 0, m if s == 'R' else -m, m if s == 'D' and o else 0, V, m if s == 'D' and not o else 0] for s, e, ch, c, fo, lib, m, o in B], code='cp850'); noter('07-total-depenses-recettes-dos.csv', 'une colonne par sens, titres soulignés, vieux codage du DOS')
ecrire('08-echange-departement.csv', [['Departement', 'Budget', 'Type nomenclature', 'Exercice', 'Type Fichier', 'Date Vote', 'Depense/Recette', 'Investissement/Fonctionnement', 'Reel/Ordre id/Ordre diff', 'Chapitre', 'Sous chapitre', 'Operation', 'Article', 'Rubrique fonctionnelle', 'Libelle', 'Code devise (FRF/EUR)', 'Montant']] + [['C099', '', 'M57', '2027', 'BP', '', s, e, 'OE' if o else 'OR', 'C' + ch, '', '', 'A' + c, 'R' + fo, lib, 'E', f'{m:,.2f}'.replace(',', ' ').replace('.', ',')] for s, e, ch, c, fo, lib, m, o in B]); noter('08-echange-departement.csv', 'format d’échange des départements, colonne « Budget » vide', annee=2027)
ecrire('09-numero-de-budget.csv', [['exercice', 'budget', 'type de budget', 'type nomenclature', 'étape budgétaire', 'sens', 'section', 'nature mouvement', 'fonction', 'libellé fonction', 'article', 'libellé article', 'chapitre', 'libellé chapitre', 'montant']] + [[2026, n, t, 57, 'CFU', MOT[s].capitalize() + 's', MOT[e].capitalize(), 'Ordre' if o else 'Réel', fo, 'Fonction ' + fo, c, lib, ch, 'Chapitre ' + ch, m] for n, t, L in (('01', 'Principal', B), ('40', 'Annexe', annexe)) for s, e, ch, c, fo, lib, m, o in L]); noter('09-numero-de-budget.csv', 'le numéro du budget n’est pas un montant ; un compte financier est du réalisé', 're', choix={'budget': 2})
H = []
for e, se in (('I', 'Investissement'), ('F', 'Fonctionnement')):
    for s, ss in (('D', 'Dépenses'), ('R', 'Recettes')):
        L = [x for x in B if x[0] == s and x[1] == e]; H += [[se], [ss], ['Chapitre Nature', 'BUDGET'], [None, 'PRIMITIF']] + [[x[2] + ' ' + (x[3] if x[3] != x[2] else '') + ' ' + x[5].upper(), x[6]] for x in L] + [[None], ['Total ' + ss, sum(x[6] for x in L)], [None], [None]]
classeur('10-edition-a-lire.xlsx', H + [['TOTAL GENERAL', 0]]); noter('10-edition-a-lire.xlsx', 'édition faite pour être lue : section et sens écrits au-dessus de chaque tableau')
C = [['Section', 'Sens', 'Sous Rubrique (Code)', 'Chapitre (Code)', 'Montant du BP (Statistiques)']]
for e in 'FI':
    C.append([e, '', '', '', '0'])
    for s in 'DR':
        C.append(['', s, '', '', '0']); g = {}
        for x in B:
            if x[0] == s and x[1] == e: g[x[2]] = g.get(x[2], 0) + x[6]
        C += [['', '', ' ', ch, f'{v:,.2f}'.replace(',', '?').replace('.', ',')] for ch, v in g.items()]
ecrire('11-tableau-croise.csv', C); noter('11-tableau-croise.csv', 'section et sens écrits une seule fois, espaces des milliers perdus (« 12?000,00 »)')
E3 = []
for e, se in (('I', 'INVESTISSEMENT'), ('F', 'FONCTIONNEMENT')):
    for s, ss in (('D', 'DEPENSES'), ('R', 'RECETTES')):
        L = [x for x in B if x[0] == s and x[1] == e]; E3.append([se + ' ' + ss, 'B.P.', 'REPORT', 'D.M. + V.C.', 'PRÉVU', 'RÉALISÉ'])
        for ch in dict.fromkeys(x[2] for x in L):
            G = [x for x in L if x[2] == ch]; m = sum(x[6] for x in G); l = lambda c, t, v: [f'{c:<11}{t}', v - 100, None, 100, v, v / 2]
            E3 += [l(ch, 'CHAPITRE ' + ch, m), l(ch, 'Chapitre ' + ch, m)] + [l(x[3], x[5], x[6]) for x in G]
        E3 += [['TOTAL', None, None, None, sum(x[6] for x in L), sum(x[6] for x in L) / 2], [None]]
classeur('12-trois-niveaux.xlsx', E3); noter('12-trois-niveaux.xlsx', 'chapitre écrit deux fois, puis le détail : compté une seule fois', annee=None)
CD = []
for s in 'DR':
    for e in 'FI':
        for ch in dict.fromkeys(x[2] for x in B if x[0] == s and x[1] == e):
            G = [x for x in B if x[:3] == (s, e, ch)]; CD += [['Réel', s, e, ch, '', 'Chapitre ' + ch, sum(x[6] for x in G)]] + [['Réel', s, e, ch, x[3], x[5], x[6]] for x in G]
classeur('13-chapitre-puis-detail.xlsx', [['Type Mouvement', 'Sens', 'Section', 'Chapitre', 'Nature', 'LIBELLE', 'TOTAL BUDGET (BP + RAR)']] + CD, 'BP2027'); noter('13-chapitre-puis-detail.xlsx', 'une ligne par chapitre, puis son détail, sens et section d’une lettre', annee=2027)
ecrire('14-prefixe-commun.csv', [['bud_exercice', 'bud_code_budget', 'bud_dep_rec', 'bud_section', 'bud_code_nature', 'bud_credit_ouvert', 'bud_credit_emis', 'bud_nature']] + [['2026.0', '0.0', MOT[s].capitalize(), MOT[e].capitalize(), {'002': '0021', '001': '0012', '021': '021', '023': '023'}.get(c, c), float(m), round(m * .9, 2), lib] for s, e, ch, c, fo, lib, m, o in B], ','); noter('14-prefixe-commun.csv', 'titres au préfixe commun, reports écrits 0021 et 0012')
with zipfile.ZipFile(os.path.join(ICI, '15-archive.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
    s = io.StringIO(); csv.writer(s, delimiter=';').writerows([['OBJECTID', 'LIBELLE', 'IMPUTATION', 'SECTION', 'EXERCICE', 'CODE_RUBRIQUE', 'LIBELLE_RUBRIQUE', 'CODE_NATURE', 'LIBELLE_NATURE', 'MONTANT']] + [[i, 'BUDGET PRINCIPAL', MOT[x[0]].upper() + 'S', MOT[x[1]].upper(), 2027, x[4], 'RUBRIQUE', x[3], x[5], x[6]] for i, x in enumerate(B)])
    z.writestr('OD.BUDGET_PRIMITIF_2027.csv', '\ufeff' + s.getvalue()); z.writestr('Licence.pdf', b'%PDF-1.4 essai'); z.writestr('OD.BUDGET_PRIMITIF_2027.xml', '<?xml version="1.0"?><notice><titre>Notice</titre></notice>')
noter('15-archive.zip', 'archive avec sa notice et sa licence', annee=2027)
def xml(f, doc, L, extra=''):
    t = '<?xml version="1.0" encoding="ISO-8859-1"?>\n<DocumentBudgetaire xmlns="http://www.minefi.gouv.fr/cp/demat/docbudgetaire">\n<EnTeteDocBudgetaire><LibelleColl V="COMMUNE DE VALMORIN-SUR-OURSE"/><IdColl V="21999000100017"/></EnTeteDocBudgetaire>\n<Budget><EnTeteBudget><LibelleEtab V="BUDGET PRINCIPAL"/><Nomenclature V="M57-M57_D"/></EnTeteBudget><BlocBudget><NatDec V="%s"/><Exer V="2027"/></BlocBudget>\n' % doc
    for (s, e, ch, c, fo, lib, m, o), mt in L: t += '<LigneBudget><Nature V="%s"/><Fonction V="%s"/><ContNat V="%s"/><CodRD V="%s"/>%s<OpBudg V="%d"/></LigneBudget>\n' % (c, fo, ch, s, ''.join('<%s V="%.2f"/>' % kv for kv in mt.items()), o)
    open(os.path.join(ICI, f), 'wb').write((t + extra + '</Budget></DocumentBudgetaire>').encode('latin-1', 'replace'))
dm = {('D', 'F', '011'): 1000, ('R', 'F', '74'): 2000}
xml('16-decision-modificative.xml', '02', [(x, dict(MtBudgPrec=x[6] - dm.get(x[:3], 0), MtPropNouv=dm.get(x[:3], 0), MtPrev=dm.get(x[:3], 0))) for x in B]); noter('16-decision-modificative.xml', 'décision modificative : budget d’avant plus ce qu’elle change', dm={'D': 2000, 'R': 2000}, nom='COMMUNE DE VALMORIN-SUR-OURSE, BUDGET PRINCIPAL')
xml('17-cfu-lignes-calculees.xml', '10', [(x, dict(CredOuv=x[6], MtReal=x[6] * .9)) for x in B], '<LigneBudget calculated="true" generator="EnrichissementNomenclature.xsl"><Nature V="60"/><CodRD V="D"/><CredOuv V="42000.00"/><MtReal V="37800.00"/><OpBudg V="0"/></LigneBudget>\n<LigneBudget calculated="true"><ChapitreNature V="011"/><CodRD V="D"/><CredOuv V="60000.00"/><MtReal V="54000.00"/><OpBudg V="0"/></LigneBudget>\n'); noter('17-cfu-lignes-calculees.xml', 'compte financier unique : les totaux calculés par TotEM ne sont pas comptés')
piege = [x for x in B if x[3] not in ('60612', '65748')] + [('D', 'F', '011', '6061', '020', 'Fournitures non stockables', 9000, 0), ('D', 'F', '011', '60612', '020', 'Énergie et électricité', 9000, 0), ('D', 'F', '011', '6156', 'ST', 'Maintenance', 24000, 0), ('D', 'F', '65', '65748', '40', 'Total Énergie Club, subvention', 9000, 0)]
assert sommes(L=piege) == sommes()
ecrire('18-fausses-coincidences.csv', [['Exercice', 'Dépenses/Recettes', 'Imputation d’ordre', 'Investissement/Fonctionnement', 'Code chapitre', 'Libellé chapitre', 'Service', 'Code article', 'Libellé article', 'Montant']] + [[2027, s, 'O' if o else 'N', e, ch, 'CHAPITRE ' + ch, fo, c, lib, float(m)] for s, e, ch, c, fo, lib, m, o in piege]); noter('18-fausses-coincidences.csv', 'un compte égal à son sous-compte, un service « ST », un tiers nommé « Total » : trois vraies lignes')
ecrire('19-grand-total-muet.csv', [['Code budget', 'Dépense / Recette', 'Investissmt / fonctionnmt I/F', 'Code chap. / fonction', 'Lib. chap. / fonction', 'Code article / nature réglementaire', 'Lib. article / nature', "Imput. d'ordre O/N", 'Report imp. bud.', 'Budg. primitif imp. bud.', 'Total (RAR+BP)']] + [[0, s, e, ch.lstrip('0') or ch, 'CHAPITRE', c.lstrip('0') if c in ('002', '001', '021', '023') else c, lib, 'O' if o else 'N', ' - ', m, m] for s, e, ch, c, fo, lib, m, o in B] + [['', '', '', '', '', '', '', '', '', sum(x[6] for x in B), sum(x[6] for x in B)]]); noter('19-grand-total-muet.csv', 'grand total sans aucun mot pour le dire, zéros de tête perdus')
ecrire('20-page-web.csv', [['<!doctype html><html><head><title>Portail</title></head><body><p>Page introuvable</p></body></html>']]); A['20-page-web.csv'] = dict(desc='une page web enregistrée sous le nom d’un tableau', erreur='page web')
json.dump(A, open(os.path.join(ICI, 'attendus.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print(len(A), 'présentations')
