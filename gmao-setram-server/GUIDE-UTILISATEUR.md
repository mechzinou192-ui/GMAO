# GMAO SETRAM — Guide utilisateur

**Version de l'application : 1.13** · Public : agents d'exploitation, techniciens, chargés et responsables de maintenance, magasiniers, direction, administrateurs

Ce guide explique comment utiliser la GMAO au quotidien. Chaque utilisateur ne voit que les modules et les unités ouverts par l'administrateur : si un écran décrit ici n'apparaît pas pour vous, c'est que vos droits ne le prévoient pas.

---

## 1. Se connecter

1. Ouvrez l'adresse communiquée par la DSI (par exemple `https://gmao.setram.local`) dans **Chrome, Edge ou Firefox**, sur ordinateur, tablette ou téléphone.
2. Saisissez votre **identifiant** et votre **mot de passe**.
3. À la **première connexion**, ou après une réinitialisation, l'application exige un **nouveau mot de passe** : 10 caractères minimum, avec au moins une lettre et un chiffre.

> Après **5 erreurs de mot de passe**, le compte est **verrouillé quelques minutes**. Patientez, puis réessayez. En cas d'oubli, demandez une réinitialisation à l'administrateur : personne, pas même lui, ne peut lire votre mot de passe.

Pensez à **vous déconnecter** sur un poste partagé (menu profil, en haut à droite). La session expire automatiquement après 8 heures.

---

## 2. L'écran

![Accueil](docs-img/accueil.png)

| Zone | Rôle |
|---|---|
| **Menu à gauche** (icônes) | Accès aux modules : Accueil, Arborescence, Matériaux, Maintenance corrective (DI et OT correctifs), Ordres de travail (OT préventifs), Préventif, Gestion de stock, Gestion du personnel, Indicateurs, Administration. Une pastille rouge signale des éléments à traiter |
| **En-tête** | Logo (retour à l'accueil), **choix de l'unité** (Alger, Oran…), **cloche des alertes**, menu **profil / déconnexion** |
| **Bandeau d'onglets** | Rappelle le module ouvert ; « Accueil » permet d'y revenir à tout moment |
| **Accueil** | Tableau de bord : menus favoris, compteurs DI et OT, alertes, DI en retard, OT anciens, plans au compteur à déclencher, planning des 14 prochains jours, stock critique |

Sur téléphone, le menu s'ouvre avec le bouton **☰** en haut à gauche ; l'unité se choisit en haut du menu.

**Les modifications sont enregistrées automatiquement** sur le serveur ; les changements faits par vos collègues apparaissent sans recharger la page (toutes les 15 secondes environ).

---

## 3. Qui fait quoi

| Profil | Ce qu'il voit | Ce qu'il fait |
|---|---|---|
| **Exploitation** | Demandes (DI) | Déclare les anomalies (une DI reste modifiable tant qu'elle est « À transmettre ») |
| **Gestionnaire de stock** | Gestion de stock | Articles, demandes et bons de sortie, retours, achats, décharges |
| **Technicien** | Ordres de travail de son périmètre | Remplit l'OT puis clique **« Terminer la saisie »** : il ne crée pas et ne clôture pas d'OT |
| **Chargé système** | Son (ses) système(s) et leurs intervenants : DI, OT, préventif, personnel, indicateurs | Génère les OT, contrôle la saisie, **clôture** ; prévenu quand un OT est « à clôturer » |
| **Responsable système** | Comme le chargé | Comme le chargé ; prévenu aussi quand le chargé clôture |
| **Administrateur UO** | Toute son unité, tous les systèmes | Tous les droits métier de l'unité ; pas d'import ; gère les comptes de son unité **si le super administrateur lui en donne la main** |
| **Expert DG** | Son (ses) système(s), **toutes les unités** | Consulte ; **valide** ou fait **reprendre** les OT clôturés et les référentiels (écran *Validation DG*) |
| **Responsable DG** | Toutes les données (consultation) | Valide et clôture les rapports d'activité des UO, ou les renvoie pour correction |
| **Directeur UO** | Toutes les données de son unité | Consultation (aucune modification) |
| **Directeur DG** | Toutes les données de toutes les unités | Consultation (aucune modification) |
| **Directeur** | Indicateurs | Suit la performance |
| **Super administrateur** (DG) | Tout | Comptes, profils (et création de profils), délégations, systèmes, statuts manuels, import, remise à zéro |

Les droits sont donnés **par unité et par système** (CFO, LAC, CFA, VOIE, BIL, MR, ELM, BO, ED) ; le profil fixe les modules. Le serveur vérifie le profil à chaque enregistrement : un technicien ne peut pas clôturer un OT, même en contournant l'écran.

**Circuit d'un OT** : DI (exploitation) → OT généré par le chargé → saisie du technicien → **« Terminer la saisie »** (l'OT passe « À clôturer », le chargé et le responsable reçoivent une notification dans la cloche et par e-mail si leur adresse est renseignée) → contrôle et **clôture** par le chargé ou le responsable (si c'est le chargé, le responsable est prévenu) → **validation DG** par l'expert (« Validé » ou « À reprendre » avec un motif : l'OT revient alors « À clôturer »).

---

## 4. Exploitation — déclarer une anomalie (DI)

**Depuis l'ordinateur ou le téléphone :** *Maintenance corrective* › onglet *Demandes d'intervention (DI)* › **Nouvelle DI** (ou la tuile verte de l'accueil).

1. Choisissez l'**équipement** (liste limitée à votre unité et vos systèmes).
2. Décrivez le **constat** (désignation), l'**emplacement**, la **date et l'heure de l'événement**.
3. Indiquez s'il y a **perturbation de l'exploitation**.
4. **Créer la DI** : le numéro est attribué par le serveur (ex. `DI-ALG-2026-0042`), jamais deux fois le même.
5. Ajoutez des **photos** depuis la fiche de la DI (« Prendre une photo » sur téléphone).

**Par QR code :** scannez l'étiquette collée sur l'équipement avec l'appareil photo du téléphone ; la GMAO s'ouvre directement sur « Nouvelle DI » pour cet équipement.

**Suivi :** une DI passe de **À transmettre** → **Transmis** (un OT a été généré) → **Traité** (l'OT est clôturé).

---

## 5. Maintenance — Ordres de Travail (OT)

### Générer un OT
- **Correctif** : dans la liste des DI, bouton **Générer OT** sur une DI « À transmettre ». Renseignez la consigne, les intervenants, l'horaire (jour / nuit) et la consignation si nécessaire.
- **Préventif** : généré depuis un plan (§ 6) ; il contient la liste des tâches du plan.
- **Hors DI** : *Ordres de travail* › **Nouvel OT** (OT préventif).

Les **OT correctifs** se consultent dans *Maintenance corrective* › onglet *OT correctifs* ; le module *Ordres de travail* ne contient que les **OT préventifs**.

### Réaliser et clôturer un OT
Ouvrez l'OT (clic sur la ligne, ou toucher la carte sur téléphone) :

1. **Tâches** (préventif) : cochez chaque tâche **OK** ou **Non OK**. Un « Non OK » exige un commentaire et le choix de créer ou non une **DI corrective** automatiquement.
2. **Compte-rendu** (correctif) : panne, cause, solution, **détection** et **gravité** (1 à 4), durée d'intervention, temps logistique.
3. **Intervenants** : ajoutez chaque intervenant et son temps passé (le coût de main-d'œuvre est calculé).
4. **Pièces, outillage, consommables** : une pièce se demande par une **DS** (demande de sortie). Dès qu'une DS est faite, l'OT passe **En attente pièce** et **ne peut pas être clôturé** tant que le magasin n'a pas traité la sortie (BS traité) ou que la DS n'est pas annulée. Il repasse « En cours » quand toutes ses DS sont soldées.
5. **Relevé du compteur** : si l'OT vient d'un plan au compteur, la valeur lue (km, heures) est **obligatoire** pour clôturer (§ 6.3).
6. **Clôturer** : possible seulement si toutes les tâches sont renseignées et au moins un intervenant saisi.

**Imprimer / PDF** : bouton en haut de l'OT, pour un bon papier à emporter sur le terrain (lignes vides à remplir à la main).

---

## 6. Préventif

### 6.1 Plans au calendrier
*Préventif* › **Nouveau plan** : système, équipement, **périodicité** (hebdomadaire à annuelle) ou **période avec intervalle** (tous les N jours / semaines / mois), prochaine échéance, intervenants, tâches, outillage et consommables.

- Une échéance un **jour férié ou un week-end** est signalée : changez la date ou confirmez un travail exceptionnel avec son motif.
- Un intervenant **en congé** à la date prévue est refusé, et une alerte apparaît si un congé est saisi après coup.
- Le filtre **Intervenant** (en haut à droite) n'affiche que les plans assignés à une personne, y compris dans l'agenda, la plage de déclenchement et les plans au compteur.
- **Déclencher** génère l'OT préventif ; **Plage de déclenchement** permet de générer en une fois toutes les visites d'une période ; **Calendrier / Agenda** affiche le mois ; la liste **Vue** propose aussi **Jour** (feuille de route détaillée de la journée, imprimable) et **Année complète**, qui affiche toute l'année (une ligne par plan, une colonne par mois, total des visites par mois, export Excel).

### 6.2 Compteurs d'équipement
![Compteurs](docs-img/compteurs.png)

*Préventif* › onglet **Compteurs (km, heures)** :
- **Nouveau compteur** : équipement, grandeur (kilométrage, heures de fonctionnement, cycles), valeur initiale.
- **Saisir un relevé** : valeur lue et date. La GMAO **refuse** une valeur inférieure au dernier relevé ou une date future. En cas de **remplacement du compteur**, cochez la case et indiquez la dernière valeur de l'ancien compteur : le cumul est conservé.
- L'**usage moyen par jour** est calculé sur les 90 derniers jours.

### 6.3 Plans au compteur
Dans le formulaire de plan, choisissez **Déclenchement : Compteur**, puis le compteur, le **pas** (ex. 30 000 km), le **seuil d'alerte** (90 % par défaut) et la valeur au dernier passage.

| État | Signification |
|---|---|
| **Planifié** | Moins de 90 % du pas consommé |
| **À déclencher** | Seuil d'alerte atteint : préparez l'intervention |
| **En retard** | Pas dépassé |

La **date estimée** est calculée d'après l'usage moyen. À la clôture de l'OT, le relevé saisi **remet le cycle à zéro**.

---

## 7. Gestion de stock

**Un magasin par unité.** Chaque unité a son propre magasin : articles, DS, BS, BR, achats et décharges. L'écran et les exports montrent le magasin de l'**unité affichée** (en haut) ; le gestionnaire de stock d'une unité ne voit que le sien. Une DS faite depuis un OT va au magasin de l'unité de l'OT et ne propose que ses articles. Le super administrateur (et toute personne ayant le module Stock sur plusieurs unités) change d'unité pour passer d'un magasin à l'autre. Comme les DI et les OT, les numéros portent l'unité : **P-ALG-001**, **DS-ALG-2026-0012**, **BS-ALG-…**, **BR-ALG-…**, **DCH-ALG-…** (les anciens numéros, ex. P-001 ou DS-2026-0012, restent valables). Import Excel : la feuille « Articles du magasin » a une colonne **Unité** obligatoire (un même article dans deux unités = deux lignes).

| Document | Usage |
|---|---|
| **Article** | Pièce, outillage ou consommable : prix, stock, seuils min / max, fournisseurs |
| **DS** — demande de sortie | Faite depuis un OT : **une seule DS pour toutes les pièces** (bouton « Créer une DS globale ») ; « Transmis au Magasinier » si le stock suffit, sinon « En attente pièce » |
| **BS** — bon de sortie | Généré par le magasinier depuis la DS ; son traitement **décrémente le stock** et débloque l'OT |
| **BR** — bon de retour | Retour d'une pièce non utilisée : **réincrémente le stock** |
| **Achat** | Entrée en stock d'un article existant |
| **Décharge** | Remise d'outillage ou de consommable à un agent |

Un article **sous le seuil minimum** apparaît en rouge, sur l'accueil et dans les alertes.

**DS globale.** Dans l'OT, le bouton **« Créer une DS globale — 3 pièces »** ouvre une seule demande avec toutes les pièces de l'OT (pour un OT préventif : les pièces prévues par le plan). Dans le formulaire, ✕ retire une ligne, « + Ajouter une pièce » en ajoute une. Si une seule pièce manque en stock, la DS part « En attente pièce ».

**Retirer une pièce d'une DS.** *Gestion de stock › Demandes de Sortie* : tant que le bon de sortie n'est pas généré, ✕ à côté d'une pièce la retire de la DS (l'état est recalculé ; retirer la dernière pièce annule la DS). Le bon de sortie reprend ensuite toutes les pièces restantes.

---

## 8. Gestion du personnel

- **Intervenants** : poste, système, taux horaire, **congés**, **habilitations** avec date et validité. Les habilitations **expirées** ou à renouveler sous 2 mois sont signalées.
- **Prestataires** : systèmes couverts, **dates de contrat**, état du cahier des charges. Un contrat à renouveler sous 5 mois est signalé pour préparer la consultation.
- **Jours fériés** : utilisés pour les contrôles de planning.

---

## 9. Indicateurs de performance

![Indicateurs — tableau de bord](docs-img/indicateurs.png)

Choisissez la **période** et, si besoin, un **système**, sous-système ou équipement.

| Onglet | Contenu |
|---|---|
| **Tableau de bord** | Chiffres clés (avec variation par rapport à la période précédente) et graphiques : activité sur 12 mois, disponibilité et MTTR mensuels, charge préventive / corrective, pannes par système, top 10 des équipements, comparatif des unités. Survolez un graphe pour lire les valeurs ; « Voir les données » affiche le tableau |
| Synthèse | MTTR, MTBF, disponibilité, λ, μ, charges préventive et corrective, taux de réalisation |
| Équipements | Indicateurs par équipement, seuil d'OT réglable pour repérer les équipements à problème |
| Ressources humaines | Temps saisi par intervenant |
| Stock | Valeur, ruptures, consommation |
| Criticité (AMDEC) | Gravité × probabilité × non-détection |
| Référentiel | Définition et formule de chaque indicateur |

**Historique :** pour rester rapide, l'application ne charge pas les DI et OT **clos depuis plus de 24 mois**. Si la période choisie commence avant, un bandeau propose **Charger l'historique complet**.

Chaque écran a un bouton **Exporter Excel**.

---

### Fiche technique, obsolescence et remplacement (pièces et équipements)

Dans la **fiche d'une pièce** (Gestion de stock → clic sur l'article) comme dans la **fiche d'un équipement** (Arborescence → clic sur l'équipement), le bloc
**« Fiche technique et cycle de vie »** permet de :

1. **Joindre la fiche technique** : « ＋ Joindre un fichier » (Word .docx, Excel .xlsx, PDF ou image ; plusieurs fichiers possibles). Cliquez sur un fichier pour le télécharger ; ✕ pour le supprimer (confirmation).
2. **Déclarer l'élément obsolète** : date, motif, et **élément de remplacement** (liste des pièces / équipements de l'unité, ou saisie libre).
3. **Joindre le rapport d'obsolescence** et **la nouvelle fiche technique** de l'élément qui remplace l'ancien (deux rubriques qui apparaissent une fois l'élément déclaré obsolète).

**Le remplaçant n'existe pas encore ?** Dans « Déclarer obsolète », saisissez le motif puis cliquez sur **« ＋ Créer la pièce (ou l'équipement) de remplacement »** : le formulaire s'ouvre
pré-rempli avec les données de l'ancien. Saisissez la **nouvelle référence** et corrigez le constructeur et les fournisseurs s'ils changent, puis enregistrez : le nouvel élément reçoit son code,
l'ancien est marqué obsolète et relié au nouveau, et sa fiche se rouvre pour joindre le rapport d'obsolescence et la nouvelle fiche technique. L'ancienne fiche n'est jamais modifiée (historique conservé).

L'élément de remplacement est cliquable depuis la fiche de l'ancien ; sa propre fiche indique **« Remplace : … »**. Une pastille **Obsolète** s'affiche dans la liste du magasin.
« Remettre en service » annule la déclaration (les fichiers sont conservés). Seuls les profils autorisés à modifier la fiche peuvent joindre ou supprimer ; les autres consultent.
Les anciens formats Word / Excel (.doc, .xls) et les fichiers avec macros sont refusés : enregistrez-les en .docx / .xlsx.

## 10. Arborescence technique et matériaux

- **Codification** : `SYSTÈME.UNITÉ.SOUS-SYSTÈME.N°`, par exemple `CFA.ALG.SLT.01`.
- Les appareils de mesure, contrôles réglementaires et organismes sont dans le module **Gestion et suivi des matériaux**.

### Contrôles réglementaires et étalonnages : certificats et états

- Chaque équipement soumis à contrôle a une **date de prochain contrôle** (obligatoire) et une périodicité.
- Son **état est automatique** : *Conforme* avant la date ; *À contrôler* à partir de la date (à minuit) ; *Contrôle expiré* quand le délai
  de tolérance est dépassé ou que la validité du certificat est terminée. Vous ne le modifiez pas.
- Dans la fiche de l'équipement, **Historique des contrôles et certificats** → **+ Enregistrer un contrôle réalisé** : date de réalisation,
  organisme, n° de certificat, résultat, validité, prochain contrôle (calculé selon la périodicité, modifiable) et fichiers PDF / JPG / PNG
  (10 Mo maximum). L'équipement repasse alors à *Conforme* avec sa nouvelle échéance.
- Chaque ligne indique **Réalisé dans les délais**, **Réalisé en retard de N jours** ou **Non réalisé**, qui l'a ajouté et quand ;
  les fichiers se **consultent** et se **téléchargent**. Un certificat enregistré **ne se modifie plus** : on ajoute le suivant. En cas d'erreur de saisie, **seul le super administrateur** peut :
  - **corriger** le certificat (✎ Corriger) ou **l'annuler** (✕ Annuler), avec un **motif obligatoire** ; l'historique garde les valeurs avant / après, le motif, l'auteur et la date ;
  - **forcer l'état** de l'équipement (⚑ Forcer l'état) avec un motif, éventuellement jusqu'à une date. L'état forcé est signalé par un bandeau et un ⚑ ; il se lève
    par « Lever le forçage » ou dès qu'un nouveau certificat est enregistré.
- Qui peut ajouter : le responsable maintenance et le technicien habilité ; la Direction consulte. Le taux de contrôles réalisés dans les
  délais est dans *Indicateurs → Tableau de bord*.
- **Clic** sur un équipement : fiche (caractéristiques, constructeur, fournisseurs, sous-équipements). **Clic droit** : créer une DI.
- **Étiquettes QR** : planche imprimable des QR codes de l'unité, à coller sur les équipements.

---

## 11. Administration (super administrateur)

- **Comptes et droits d'accès** : choisissez d'abord le **profil** (il fixe les modules), puis les unités et les systèmes. Pour un administrateur UO, la case **« Lui donner la main sur les comptes de son unité »** l'autorise à gérer les comptes de son unité (profils d'unité seulement) ; décochez-la pour la lui retirer, l'effet est immédiat. Renseignez l'**e-mail** pour les notifications.
- **Droits détaillés** : pour chaque unité, cochez les **systèmes** et les **modules** autorisés, et éventuellement les indicateurs visibles. Désactiver un compte coupe sa session immédiatement.
- **Import de données (Excel)** : téléchargez le modèle Excel, remplissez-le, chargez-le : chaque ligne est contrôlée et les erreurs sont listées avant tout envoi. Limites : 100 000 lignes par feuille, fichier de 50 Mo ; au-delà, découpez par unité ou par système et importez les fichiers l'un après l'autre. L'import n'est possible que sans erreur, et il est **tout ou rien** : rien n'est enregistré si le serveur refuse une ligne. Le réimporter ne crée pas de doublon.
  - **Équipements et sous-équipements en une seule fois** : dans la feuille *Équipements*, donnez un **Repère** court (T1, R02…) aux équipements qui ont des composants ; dans la feuille *Sous-équipements*, indiquez ce repère comme *Équipement parent*. Les codes GMAO sont créés automatiquement pour les deux. Pour un équipement déjà dans la GMAO, indiquez directement son code.
  - **Sous-sous-équipements (facultatif)** : si vos sous-équipements ont eux-mêmes des composants, donnez un **Repère** (S1, S2…) au sous-équipement dans la feuille *Sous-équipements*, puis remplissez la feuille *Sous-sous-équipements* avec ce repère comme *Sous-équipement parent* (ou le code GMAO d'un sous-équipement existant, ex. CFO.ALG.SST.01.01). Code créé automatiquement : CFO.ALG.SST.01.01.01. Si la feuille est absente ou vide, rien ne change.
  - **Planning préventif avec les FMP** : remplissez la feuille *Planning préventif* (Code GMAO, Type de visite, lien vers la FMP, outillage…), puis, à l'étape **« Fiches FMP »** de l'écran d'import, ajoutez les fichiers FMP ou un dossier. **FMP rangées par système** : choisissez le dossier qui contient tous les dossiers de système (les sous-dossiers sont lus), ou ajoutez chaque dossier l'un après l'autre. Une fiche portant le même nom dans deux systèmes est retrouvée grâce au chemin du lien. Les tâches de chaque visite sont lues dans la FMP ; les intervenants sont répartis automatiquement entre les techniciens du système (hors congés) et restent modifiables dans chaque plan. Le lien de la FMP est conservé et affiché dans le plan, l'OT et le bon imprimé.
- **Repartir de zéro** (mise en service, ou reprise partielle) : vide les données que **vous choisissez**. Cochez les **catégories** à vider (équipements, DI, OT, plans, compteurs, magasin, personnel, matériaux ; systèmes, arborescence et jours fériés seulement si vous les cochez), puis, si besoin, limitez à **une seule unité** (ex. Oran) et/ou **un seul système** (ex. CFO). Exemples : vider tout Oran sans toucher aux autres unités ; vider seulement l'arborescence de CFO (son en-tête et ses sous-systèmes) en gardant CFA, VOIE, etc. Une unité exclut les systèmes / arborescence / jours fériés (communs à toutes les unités) ; un système exclut les jours fériés et la remise à 1 de la numérotation. Les éléments sans unité ou sans système ne sont pas touchés par un filtre. Les comptes et le journal d'audit sont conservés. **Faites d'abord une sauvegarde** (DSI) ; vérifiez le résumé « Sera vidé », cochez la case, recopiez « REPARTIR DE ZERO », puis « Vider les données ». Rien n'est effacé physiquement : la DSI peut annuler l'opération. Ordre conseillé ensuite : systèmes / arborescence → équipements et sous-équipements → articles → intervenants → planning préventif.

---

## Rapports d'activité maintenance (UO → DG)

Menu **Rapports d'activité** (volet « Rapports d'activité maintenance »).

1. **Administrateur UO** : « Nouveau rapport » (mois), puis **« + Joindre Excel / Word / PDF »** et **« Envoyer à la DG »**.
2. **Experts DG** : une notification arrive ; ouvrez le rapport, téléchargez les fichiers, saisissez le **nombre d'erreurs** et votre **commentaire**, puis **« Terminer ma revue »** (commentaire obligatoire s'il y a des erreurs).
3. **Responsable DG** : notifié quand toutes les revues sont terminées. **« Valider et clôturer »** s'il n'y a ni erreur ni commentaire ; sinon **« Renvoyer à l'UO pour correction »** avec vos consignes.
4. **UO** : notifiée ; joint la version corrigée et clique **« Correction terminée — renvoyer aux experts »** : un nouveau tour de revue commence (étapes 2 et 3), jusqu'à la clôture.

Les rapports « à traiter par vous » apparaissent en gras en tête de liste. L'historique de chaque rapport garde toutes les étapes.

## Validation DG (experts DG)

Menu **Validation DG** : la liste des OT clôturés, équipements, plans préventifs et sous-systèmes **« À valider »** de vos systèmes, toutes unités. Pour chaque ligne : **Valider**, ou **À reprendre** avec un motif (obligatoire). « À reprendre » renvoie l'élément à l'unité et prévient le chargé et le responsable du système ; un OT revient « À clôturer ». Toute modification faite ensuite par l'unité remet l'élément « À valider ». « Tout valider » traite une rubrique entière après confirmation.

## Notifications

La **cloche** en haut à droite affiche vos notifications (OT à clôturer, OT clôturé par le chargé, reprise demandée par la DG) en plus des alertes. Un clic ouvre l'OT et marque la notification comme lue. Si votre adresse e-mail est renseignée dans votre compte et que la DSI a activé la messagerie, vous recevez aussi un e-mail court (numéro d'OT et équipement, sans détail technique).

## Assistant GMAO

Le bouton en forme de bulle, en haut à droite, ouvre l'**assistant**. Posez votre question en français :

| Vous tapez | Vous obtenez |
|---|---|
| « portillon bloqué », « surchauffe transformateur » | Les interventions similaires déjà faites, les causes et actions les plus fréquentes, les pièces utilisées, la durée moyenne, qui connaît ce type de panne |
| « synthèse de K. Belaïd » (ou son matricule) | Ses OT correctifs et préventifs, ses heures, ses systèmes, ses points forts et points d'attention *(responsables uniquement)* |
| « historique CFO.ALG.SST.01 » ou le nom de l'équipement | Pannes récurrentes, causes, temps moyen entre pannes, préventif, dernières DI |
| « stock fusible », « articles sous le seuil » | L'état du magasin |
| « situation des OT », « pannes les plus fréquentes » | Le point du jour |

Cliquez sur un numéro de DI ou d'OT dans la réponse pour l'ouvrir. L'assistant ne voit que **votre unité** et **vos droits**. Il n'utilise aucune intelligence artificielle extérieure : tout est calculé sur ce qui a été saisi dans la GMAO, rien ne sort de l'application. Une réponse vaut ce que valent les saisies : des causes et actions bien renseignées dans les OT donnent de meilleures réponses.

## Super administrateur : statuts, systèmes, profils

- **Changer le statut** d'une DI, d'un OT, d'une DS ou d'un BS : lien **« Changer le statut (super admin) »** dans la fiche (ou la ligne du magasin), choix du statut, motif, **Appliquer**. Rien d'autre ne bouge (le stock n'est pas modifié pour un BS) ; le changement est tracé.
- **Systèmes** : seul le super administrateur ajoute, renomme ou supprime un système (✎ à côté du système). Un système se supprime avec ses sous-systèmes tant qu'aucun équipement n'y est rattaché.
- **Profils (organigramme)** : *Administration › Profils* → « + Nouveau profil », nom, modules, capacités, rôle dans les rapports. Le profil apparaît ensuite dans la liste des profils des comptes. Un profil utilisé par des comptes ne peut pas être supprimé.

## Supprimer une fiche

**Créée par erreur ?** Le plus rapide : dans l'*Arborescence*, l'icône ✕ au bout de la ligne de l'équipement (ou du sous-équipement) ; dans *Gestion et suivi des matériaux*, le bouton **✕ Supprimer** au bout de la ligne (appareil de mesure, contrôle réglementaire, organisme). Il reste à confirmer par « Oui, supprimer ».

Ouvrez la fiche (équipement, DI, OT, plan, article, intervenant…) : le bouton **Supprimer** est en bas. Une confirmation est demandée. Si l'élément est encore utilisé ailleurs (par exemple un équipement qui a des DI, un intervenant assigné à des plans), le bouton est grisé et la raison est indiquée : traitez d'abord ces liens. Un OT clôturé ne se supprime pas (il fait partie de l'historique des indicateurs). La suppression est enregistrée dans le journal d'audit.

## 12. Questions fréquentes

| Situation | Que faire |
|---|---|
| « … a été modifié par un autre utilisateur » | Un collègue a modifié la même fiche en même temps. Vos changements n'ont pas été enregistrés et la fiche a été actualisée : refaites votre modification |
| Je ne vois pas une unité ou un module | Vos droits ne le prévoient pas : demandez à l'administrateur |
| « Impossible de joindre le serveur » | Vérifiez le réseau, puis **Réessayer**. Ne fermez pas l'onglet si des modifications sont en attente (le navigateur vous prévient) |
| L'OT ne se clôture pas | Lisez le message : tâche non renseignée, intervenant manquant, DS non traitée par le magasin ou relevé de compteur manquant |
| Les indicateurs semblent incomplets sur une longue période | Cliquez sur **Charger l'historique complet** |

---

## 13. Glossaire

| Terme | Définition |
|---|---|
| **DI** | Demande d'intervention : signalement d'une anomalie par l'exploitation |
| **OT** | Ordre de travail : intervention de maintenance, corrective ou préventive |
| **DS / BS / BR** | Demande de sortie / Bon de sortie / Bon de retour (magasin) |
| **MTBF** | Temps moyen entre pannes (fiabilité) |
| **MTTR** | Temps moyen de réparation (maintenabilité) |
| **λ / μ** | Taux de panne (1/MTBF) / taux de réparation (1/MTTR) |
| **AMDEC** | Analyse des modes de défaillance, de leurs effets et de leur criticité |
| **ED** | Équipement dépôt (pont roulant, tour en fosse, machine à laver…) |
| **Pas** | Intervalle d'un plan au compteur (ex. tous les 30 000 km) |
