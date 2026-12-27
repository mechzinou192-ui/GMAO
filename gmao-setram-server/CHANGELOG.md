# Journal des modifications

## Suivi des OT préventifs et correctifs
- Préventif et Maintenance corrective › « Suivi » : OT réalisés à la date, récupérés (en vert), non réalisés (attente pièce / autres causes), tâches non réalisées, top causes, taux d'indisponibilité des pièces ; filtres mois / dates / système / sous-système ; export Excel.
- Justification obligatoirement motivée, contrôlée par le serveur : attente pièce = administrateur UO ; autres causes = chargé ou responsable système.
- Prévision mensuelle des pièces du préventif (consommation réelle, à défaut quantités du plan) et écarts avec les plans.
- Plan préventif : choix des « Pièces à prévoir » dans le formulaire.
- Tableaux de suivi : filtre et tri sur chaque en-tête ; type d’article (pièce de rechange, consommable, outillage) dans la prévision.
- Date prévue saisie à la création manuelle d'un OT. Visites sautées conservées sur le plan.

## Cahiers des charges : état automatique
- L'état n'est plus choisi à la main : Envoyé (transmission ou fin de traitement d'une réserve) ou Retour (réserve ouverte), aux achats pour une consultation, à la cellule des marchés pour un appel d'offres ; « Clôturé » à la clôture. L'historique daté est construit à partir des mêmes dates.

## Suivi Contrats et Cahiers des Charges — étape 2 : cahiers des charges
- Cahiers des charges (volet 11, distinct du volet 10 des contrats) : créateur choisi parmi les utilisateurs, dates de rédaction et de transmission aux achats, destinataires (liste ou saisie à la main), versions du cahier en Word / PDF, réserves successives (remise, fin de traitement), clôture avec la date de sortie finale. Nouveaux profils « Suivi cahiers des charges » et « Suivi contrats et cahiers des charges ».

## Suivi Contrats et Cahiers des Charges — étape 1 : contrats
- Nouvel onglet sous « Rapports d'activité » (volet 10) : nom / référence, type (matériel roulant ou hors matériel roulant), date de début, durée en mois, montant, contrat signé en Word ou PDF obligatoire. Nouveau profil « Suivi contrats ». Le super administrateur choisit qui voit et qui gère les contrats dans Administration › droits.

## Fichier modèle Excel
- Administration › Personnalisation : import d'un modèle .xlsx pour les exports, modèle de départ téléchargeable. Migration 019.

## Personnalisation : toutes les polices
- Police système libre, détection des polices du poste, ajout de polices par fichier. Migration 017.

## Personnalisation
- Administration › Personnalisation : logo et police (super administrateur). Migration 016.

## Filtres d’en-tête façon Excel et recherche des DI
- Tri et filtre par colonne : OT correctifs et préventifs, DI, magasin, planning préventif. L’export suit les filtres.
- Barre de recherche dans les DI.

## Export Excel : Rapports d'activité, Validation, Sûreté de fonctionnement
- Bouton « Exporter Excel » sur les trois volets (charte SETRAM, comme les autres volets).
- Rapports d'activité et SDF : l'export suit les filtres affichés. Validation : une feuille par liste visible.

## Sûreté de fonctionnement (SDF) — nouveau volet sous « Rapports d'activité »
- **Nouveau module « Sûreté de fonctionnement »** (volet 9 des droits, profil **Ingénieur SDF**, un par unité). Chaque fiche = une action de maintenance issue d'un rapport SDF :
  l'ingénieur décrit d'abord le problème détecté et l'action proposée (le rapport Excel / Word / PDF ne se joint qu'ensuite), son nom est repris automatiquement, puis il indique le responsable
  de l'action, l'échéance, la date du rapport et la date de l'action. L'action démarre « En cours » ; l'ingénieur la passe à « Clôturée » en choisissant la date de clôture (réouverture possible).
- **Trois indicateurs** (par unité et par année) : taux de clôture (clôturées / totales) ; pour chaque action, part de sa durée de traitement dans la durée de traitement totale ;
  réactivité = durée d'échéance / durée de traitement (≥ 100 % : clôturée dans les délais), par action et globale. Durées en jours, jour de départ compté. Calculs : `server/src/sdf-core.js`.
- **Droits** : seul l'ingénieur SDF de l'unité (et le super administrateur) crée, modifie, clôture, joint les rapports ; Administrateur UO, Directeur UO, Responsable DG et Directeur DG consultent.
  Le serveur contrôle chaque écriture. Profils personnalisés : case « Ingénieur SDF » dans Administration → Profils. Compte de démonstration « Ingénieur SDF » et 5 actions d'exemple.

## Non publié — Fiches techniques et obsolescence des pièces et des équipements
- **Fiche technique jointe** à la fiche d'une **pièce** (outillage, consommable compris) et à la fiche d'un **équipement** : Word (.docx), Excel (.xlsx),
  PDF ou image (JPEG, PNG, WebP), jusqu'à 25 Mo et 10 fichiers. Les documents se téléchargent, les images s'ouvrent. Le format est reconnu par le
  **contenu** du fichier (les fichiers à macros et les anciens .doc / .xls sont refusés, comme pour les rapports d'activité).
- **Obsolescence** : bouton « Déclarer obsolète » dans la fiche (date, motif, **élément de remplacement** choisi dans la liste ou saisi à la main). Une fois
  l'élément obsolète, deux rubriques s'ouvrent : **rapport d'obsolescence** et **nouvelle fiche technique** de l'élément qui le remplace. Le remplaçant est
  cliquable, et sa propre fiche indique « Remplace : … ». « Remettre en service » annule la déclaration sans perdre les fichiers.
- Pastille **Obsolète** dans la liste du magasin. Auteur et date de la déclaration conservés dans la fiche ; chaque dépôt / suppression est tracé au journal d'audit.
- **Droits** : mêmes règles que la fiche (Gestion de stock pour les pièces, Arborescence pour les équipements) ; les autres profils consultent.
- Suppression d'une pièce ou d'un équipement : ses fichiers sont supprimés (base et disque).
- Migration `014_fiches_techniques.sql` (colonne `rubrique` de la table `files` : `fiche`, `obsolescence`, `remplacante`). API : `POST /api/files?collection=pieces|equipements&recordId=…&rubrique=…`.
- **Créer le remplaçant depuis la fiche** (« ＋ Créer la pièce / l'équipement de remplacement ») : ouvre le formulaire de création **pré-rempli** avec les données de l'ancien
  (désignation, prix, seuils, constructeur, fournisseurs ; référence, n° de série, code ART et stock vides). Il suffit de saisir la **nouvelle référence** et de corriger
  constructeur / fournisseurs. À l'enregistrement, l'ancien élément est marqué obsolète et relié au nouveau (code attribué automatiquement), sans être modifié, et sa fiche se rouvre pour joindre le rapport et la nouv
  elle fiche technique. Réservé aux profils pouvant créer et modifier.
- **Nœuds de l'arborescence** (sous-équipements et niveaux plus profonds, sans limite) : même fiche technique, même déclaration d'obsolescence (remplaçant saisi à la main) et mêmes
  rubriques que l'équipement, depuis la fiche du nœud. **Partage aux sous-nœuds (au choix)** : case « Appliquer cette fiche technique à tous les sous-nœuds » dans la fiche de l'équipement
  ou d'un nœud « père » ; une fois cochée, tous les nœuds en dessous affichent cette fiche, en lecture seule et marquée « héritée » (le parent coché le plus proche l'emporte ; un nœud peut
  aussi joindre sa propre fiche). Décochée (par défaut), rien n'est partagé. Si un parent est obsolète, ses descendants le signalent. Droits : ceux de l'équipement.
  Supprimer un nœud supprime ses fichiers (base et disque). Migration `015_fiches_techniques_noeuds.sql` (colonne `noeud` de la table `files`).

## Non publié — Administration : recherche dans la liste des utilisateurs
- Champ de recherche (nom, identifiant, e-mail, profil, unité ; sans accents ni majuscules, plusieurs mots possibles), filtres par profil, unité et état (actifs / désactivés), compteur « n sur N utilisateurs » et « Effacer les filtres ».

## Non publié — Contrôles et étalonnages : correction, annulation d'un certificat et forçage de l'état (super administrateur)
- **Corriger un certificat saisi par erreur** (fiche de l'équipement → Historique → « ✎ Corriger ») : date de réalisation, organisme,
  n° de certificat, résultat, validité, prochain contrôle, commentaire. **Motif obligatoire**. Chaque correction est conservée
  (valeurs avant / après, motif, auteur, date) dans `certificat_corrections` (table non modifiable) et consultable dans l'historique.
  Si le certificat corrigé est le dernier, l'échéance, le dernier contrôle et l'état de la fiche sont recalculés.
- **Annuler un certificat** (« ✕ Annuler », motif obligatoire) : il reste visible (barré, « Annulé ») mais ne compte plus (dernier certificat,
  indicateur de délais) ; s'il était le dernier, la fiche revient à la situation d'avant (échéance qu'il clôturait, état recalculé).
- **Forcer l'état à la main** (« ⚑ Forcer l'état ») : état au choix, motif obligatoire, date de fin facultative. L'état forcé résiste à
  l'enregistrement de la fiche et à la tâche quotidienne ; il prend fin à la date indiquée, par « Lever le forçage », ou à l'enregistrement
  d'un nouveau certificat. Bandeau visible de tous, pastille ⚑ dans les listes, entrée au journal des changements d'état.
- Migration `013_corrections_certificats.sql` : la suppression d'un certificat reste impossible ; sa modification n'est possible que par la correction du serveur.
- API : `POST /api/certificats/:id/corriger`, `/:id/annuler`, `/forcer-etat`, `/lever-forcage` (super administrateur uniquement).

## Non publié — OT correctifs : disponibilité de l'équipement et nouveau calcul de l'indicateur de disponibilité
- **Nouveau champ « Disponibilité de l'équipement »** sur chaque OT correctif (obligatoire pour terminer la saisie et clôturer) :
  « Disponible durant les travaux », « Indisponible durant les travaux », « Indisponible avant travaux ».
- **Fin d'intervention (date et heure)** : champ affiché et obligatoire seulement si « Indisponible avant travaux » ; il doit être
  postérieur à la date et l'heure de l'événement de la DI. Masqué (et non enregistré) dans les autres cas.
- **Calcul de l'indisponibilité** (indicateurs Disponibilité, MTBF, taux d'intervention, criticité) : disponible = 0 ; indisponible
  durant les travaux = durée d'intervention de l'OT ; indisponible avant travaux = date et heure de fin d'intervention − date et
  heure de l'événement de la DI. Les anciens OT sans choix gardent la méthode d'origine (événement → clôture), signalés dans les indicateurs.
- **Référentiel des indicateurs** (Indicateurs → Référentiel) : méthode de calcul de la disponibilité et du taux d'intervention mise à jour.
- **Fiche de travail imprimable** (OT correctif) : rubrique « Disponibilité de l'équipement » (3 cases) et ligne « Fin d'intervention
  (date et heure) » à remplir à la main si l'équipement était indisponible, à laisser vide sinon.
- Export Excel des OT : colonnes « Disponibilité équipement » et « Fin d'intervention ».

## Non publié — Contrôles réglementaires et étalonnages : certificats, délais, états automatiques
- **Certificats à chaque périodicité** (contrôles réglementaires et appareils de mesure) : date de réalisation effective, organisme ou
  prestataire, n° de certificat, résultat (conforme / non conforme), validité, date du prochain contrôle, commentaire, 1 à 5 fichiers
  (PDF, JPG, PNG ; 10 Mo maximum chacun, réglable par `CERTIFICAT_MAX_MO`). Le type de fichier est reconnu par son contenu.
  Consultation et téléchargement depuis la fiche de l'équipement. Chaque ajout garde l'utilisateur, la date et l'heure.
- **Historique non modifiable** : table `certificats` en ajout seul (aucune route de modification / suppression, fichiers figés,
  trigger SQL qui refuse UPDATE / DELETE même par accès direct à la base). Journal `controle_journal` idem.
- **Respect des délais** : par périodicité, « Réalisé dans les délais », « Réalisé en retard de N jours », « Non réalisé »
  (échéance dépassée sans certificat). **Indicateur Direction** (Indicateurs → Tableau de bord) : taux réalisé dans les délais,
  détail contrôles / étalonnages, liste des échéances non réalisées. API `GET /api/certificats/synthese`.
- **États automatiques** : `Conforme` → `À contrôler` à la date de contrôle (minuit, heure `CONTROLES_FUSEAU`, Africa/Algiers par
  défaut) → `Contrôle expiré` (tolérance `CONTROLE_TOLERANCE_JOURS`, 30 par défaut, ou validité du certificat terminée). Nouveau
  certificat : retour à `Conforme` (ou `Non conforme` si tel est le résultat) et nouvelle échéance = date de réalisation + périodicité
  (ou date saisie). État calculé **par le serveur** (jamais saisi) : tâche planifiée quotidienne + rattrapage au démarrage, et à
  chaque enregistrement. Chaque changement est inscrit dans le journal (ancien état, nouvel état, date, cause).
- **« Périmé » → « Contrôle expiré »** partout (listes, fiches, exports, import Excel, alertes). Migration 012 sans perte
  (version et date de modification avancées pour que les postes se rechargent). Anciens libellés acceptés à l'import.
- **Date de prochain contrôle obligatoire** sur chaque équipement soumis à contrôle (les appareils de mesure reprennent leur
  « date de péremption » comme prochain étalonnage ; champ historique conservé). Colonne « Date du prochain contrôle » à l'import Excel.
- **Alertes** au responsable maintenance (responsable système, administrateur UO, module Matériaux requis) à 30 / 15 / 7 jours,
  puis à chaque passage à « À contrôler » / « Contrôle expiré », et à chaque certificat non conforme. Une seule alerte par palier.
- **Droits** : ajout par le responsable maintenance et le technicien habilité (profil Technicien auquel le super administrateur
  donne le module « Gestion et suivi des matériaux »), consultation par la Direction. Revérifiés par le serveur.
- Tests : 8 scénarios serveur (`api.test.mjs`) et `certificatsControle.test.jsx` ; `server/public/` et `web/dist-demo/` recompilés.

## Non publié — TMP par tâches, régularisation des tâches « Non OK »
- **TMP par nombre de tâches** : tâches préventives effectuées (OK) ÷ tâches des OT préventifs générés (hors annulés).
  Un OT sans liste de tâches compte pour une tâche (effectuée s'il est clôturé). Écran Indicateurs, export et définition mis à jour.
- **Une tâche « Non OK » bloque la clôture de l'OT** (interface et serveur) : message « Clôture impossible : N tâche(s) Non OK ».
  Le technicien peut toujours enregistrer ses constats et terminer sa saisie ; l'OT reste « À clôturer » tant qu'il reste un Non OK.
- **Régularisation d'une tâche « Non OK »** (OT en cours, ou OT déjà clôturé) : quand le problème est réglé (DI liée « Traitée », ou
  tâche sans DI), le chargé / responsable du système repasse la tâche en OK avec une 2e justification obligatoire. Elle s'affiche en
  vert (« OK (régularisé) ») avec les deux justifications (initiale + régularisation, auteur, date) et compte comme effectuée dans le
  TMP. Une tâche Non OK enregistrée ne peut plus être basculée en OK autrement (serveur compris). Réservé aux profils qui clôturent.
  Une tâche régularisée n'exige pas de durée d'intervention (elle n'a pas été faite).
- **Indicateurs — deux TMP côte à côte** : « TMP — par tâches » (ci-dessus) et « TMP — par état d'OT » (OT préventifs clôturés ÷ OT préventifs
  générés, hors annulés). Les deux figurent dans la synthèse, l'export et les définitions.
- Tests `regularisation.test.jsx` (+ cas ajoutés à `lib.test.js` et `actionsProfils.test.jsx`) ; `server/public/` et `web/dist-demo/` recompilés.

## Non publié — OT : durée par tâche (préventif) et contrôle des intervenants
- **OT préventif** : chaque tâche a maintenant sa **durée d'intervention (h)**, saisie à côté de « OK » / « Non OK ». Elle est
  obligatoire (> 0) pour toute tâche contrôlée, à « Terminer la saisie » comme à « Clôturer ». La durée d'intervention de l'OT est
  la **somme** des durées des tâches (calculée, non modifiable). Affichée aussi dans l'OT clôturé.
- **OT correctif** : dès qu'il y a plus d'un intervenant, le premier est l'intervenant principal et **chaque intervenant en plus doit
  être justifié** (champ obligatoire pour terminer ou clôturer). La justification est affichée dans l'OT clôturé.
- **Tous les OT** : un même intervenant ne peut pas être mis **deux fois** dans un OT (déjà grisé dans la liste, ajout refusé,
  terminer / clôturer refusés si un doublon existe déjà).
- Tests `ot-duree-intervenants.test.jsx` ; `server/public/` et `web/dist-demo/` recompilés.

## Non publié — arborescence à profondeur illimitée
- **Profondeur illimitée sous l'équipement** : sous-équipement → sous-sous-équipement → niveau 6 → niveau 7 → … autant de niveaux
  que nécessaire. Chaque niveau reste **facultatif** : un nœud n'a des enfants que si l'utilisateur en crée.
  Le code d'un enfant est celui du parent + `.NN` (ex. `CFO.ALG.SST.01.01.01.01.01`).
- **Écran** : l'arbre se déplie à tous les niveaux (composant récursif) ; la fiche de chaque nœud a « + Sous-niveau », « Modifier »,
  « Créer une DI » et la suppression ; le menu clic droit (DI, fiche) marche à tout niveau ; QR codes et export Excel
  (une feuille par profondeur : Sous-sous-équipements, Niveau 6, Niveau 7…) suivent.
- **DI, OT et plans préventifs** : peuvent viser un nœud de n'importe quelle profondeur (nouveau champ `noeud` ; `se` et `ss`
  restent renseignés, donc indicateurs et historiques existants inchangés). Suppression refusée tant qu'un nœud ou un descendant
  est utilisé par une DI, un OT ou un plan.
- **Import Excel** : la feuille « Sous-sous-équipements » accepte maintenant un parent à n'importe quel niveau (repère d'une ligne
  précédente de la même feuille, repère de « Sous-équipements », ou code GMAO d'un nœud existant) et une colonne « Repère » :
  tout l'arbre s'importe en une fois. Les anciens fichiers restent valables.
- **Droits** : nouveau niveau de droit « Niveaux plus profonds (6 et suivants) » (Administration → Profils : création des DI et des
  plans préventifs). Les profils sans restriction l'ont d'office ; un profil dont la liste de niveaux a été cochée à la main doit
  cocher cette nouvelle case pour viser les niveaux 6 et plus. Le serveur refuse les niveaux non autorisés.
- **Migration `011_arbre_profondeur_illimitee.sql`** (automatique au démarrage, idempotente) : `sousSousEquip` devient `enfants`,
  mêmes codes et mêmes données. Les anciennes données restent aussi lues telles quelles.
- **Import du planning préventif** : la colonne « Code GMAO » accepte maintenant un équipement **ou un sous-équipement / un niveau plus profond**
  (code GMAO, ou repère donné dans le même fichier). Le plan est créé sur ce nœud (`se`, `ss`, `noeud`). Le lien FMP devient facultatif :
  sans FMP, le plan est créé sans tâches (un seul avertissement) ; un lien FMP donné mais introuvable reste une erreur. Nouvelle colonne
  facultative « Intitulé de la visite ».
- Nouveau module partagé `server/src/arbre-core.js` ; tests `profondeurIllimitee.test.jsx` ; `server/public/` et `web/dist-demo/` recompilés.

## Non publié — magasin par unité ; comparatif des unités sur toutes les unités accessibles
- **Magasin par unité** : articles, DS, BS, BR et décharges ne sont plus communs à toutes les unités. Chaque unité a son
  magasin ; le gestionnaire de stock d'une unité ne voit et ne modifie que le sien (contrôlé par le serveur). L'écran
  *Gestion de stock*, ses exports (nommés avec l'unité), l'alerte « Stock critique », l'accueil, les indicateurs de stock et
  l'assistant montrent le magasin de l'**unité affichée**. Une DS (créée depuis un OT) va au magasin de l'unité de l'OT et ne
  propose que ses articles ; le BS suit sa DS ; BR et décharges suivent l'article. Le super administrateur et les comptes
  qui ont le module Stock sur plusieurs unités changent d'unité pour passer d'un magasin à l'autre. QR code d'un article :
  l'application bascule sur l'unité de l'article (si la personne y a accès).
- **Numéros avec l'unité**, comme les DI et les OT : `P-ALG-001` (pièce), `O-ALG-001`, `C-ALG-001`, `DS-ALG-2026-0001`,
  `BS-ALG-…`, `BR-ALG-…`, `DCH-ALG-…`, avec un compteur par unité. Les numéros déjà attribués (P-001, DS-2026-0012…) ne
  sont pas renommés et restent valables. `next-code` exige l'unité pour ces collections (droit vérifié sur cette unité).
  « Repartir de zéro » sur une seule unité remet aussi à 1 les compteurs du magasin de cette unité.
- **Migration `010_magasin_par_unite.sql`** (automatique au démarrage) : chaque élément existant est rattaché à une unité —
  DS : unité de l'OT lié, sinon de l'équipement ; BS : de sa DS ; article : unité qui l'a le plus demandé (DS), sinon qui
  l'a le plus utilisé dans ses OT ; décharge : de l'OT, sinon de l'article ; BR : de l'article ; à défaut, l'unité la plus
  active de la base (celle du pilote). Un article demandé par plusieurs unités est rattaché à une seule : recréez-le dans
  le magasin de l'autre unité si besoin.
- **Import Excel** : colonne **Unité** obligatoire dans « Articles du magasin » ; un article n'est reconnu que dans le
  magasin de son unité et ne change jamais d'unité ; les pièces / outillage / consommables d'un plan préventif importé
  sont cherchés dans le magasin de l'unité du plan.
- **Indicateurs — comparatif des unités** (écran et export de la synthèse) : toutes les unités où la personne a le module
  Indicateurs (comme l'export RH « Par unité ») — une seule pour un agent d'unité, plusieurs pour un expert ou le
  responsable DG, toutes pour le super administrateur. Auparavant, seule l'unité affichée apparaissait.
- Démonstration : un magasin par unité (Alger : catalogue complet ; autres unités : magasin réduit).
- `server/public/` et `web/dist-demo/` recompilés.

## Non publié — OT : temps logistique par intervenant ; validation des OT par le responsable maintenance ; demandes d'expertise / d'assistance
- **OT — intervenants** : « saisissez la durée d'intervention et temps logistique de chacun (h) ». Chaque intervenant a
  deux saisies (intervention, logistique) ; coût main-d'œuvre = (intervention + logistique) × taux, repris dans la fiche,
  l'impression du bon de travail et la charge RH des indicateurs. Les OT existants (sans temps logistique) restent identiques.
- **Validation des OT clôturés** : faite par le **responsable maintenance** (profils « Responsable système » et
  « Administrateur UO », sur leur périmètre), et non plus par l'expert DG. Le serveur n'accepte « Validé » que sur un OT
  clôturé, exige un motif pour « À reprendre » (l'OT revient « À clôturer », le chargé est prévenu) et signe la validation
  (nom, identifiant, date). L'expert DG garde la validation des référentiels (équipements, plans préventifs, sous-systèmes).
  Nouvelle capacité de profil « Valide les OT clôturés » (Administration → Profils).
- **Demandes d'expertise et d'assistance** (onglet « Validation ») : le chargé ou le responsable maintenance choisit le type,
  l'unité, le système (et au besoin l'équipement / l'OT lié), décrit son problème et joint son rapport **PDF, Word ou Excel**
  (reconnus par leur contenu ; fichiers à macros et anciens .doc / .xls refusés). Numéros DEX-ALG-2026-001 / DAS-ALG-2026-001.
  L'expert DG du système est prévenu, prend en charge, répond (avec ses propres documents si besoin) et clôt ; le demandeur
  est prévenu à chaque étape. Le demandeur peut modifier / annuler tant que la demande n'est pas prise en charge.
  Nouvelle collection `demandes` (table `records` existante : aucune migration de base). Capacité de profil « Émet des
  demandes d'expertise / d'assistance ».
- `server/public/` et `web/dist-demo/` recompilés.

## Non publié — rapports d'activité : nouveaux statuts, suppression
- **Statuts du circuit de validation** (les codes enregistrés ne changent pas : aucune migration) :
  Brouillon → **Envoyé aux experts DG pour validation** → **En cours d'analyse par les experts DG** (dès qu'un expert
  clique « Commencer l'analyse ») → **En attente de validation du responsable ingénierie DG** (dernier expert terminé ;
  le responsable DG est notifié) → **Clôturé**, ou **Envoyé à l'UO pour correction** puis nouveau tour, autant de fois que nécessaire.
- **Suppression d'un rapport** : bouton « Supprimer ce rapport » dans la fiche (confirmation, tracé dans le journal d'audit).
  Réservé au super administrateur, et aux profils auxquels il donne la main (Administration → Profils →
  « Peut supprimer les rapports d'activité », profils de base comme personnalisés). Contrôlé par le serveur.
- `server/public/` et `web/dist-demo/` recompilés.

## Non publié — droits créer / modifier / supprimer par profil
- **Nouveau** : dans Administration → Profils, le super administrateur règle, profil par profil et module par module, qui peut
  créer, modifier ou supprimer (grille « Droits par module »). Contrôlé par le serveur à chaque enregistrement et suppression.
- `server/public/` recompilé pour que l'écran soit en ligne (sans recompilation, le serveur sert l'ancienne interface).

## Non publié — application recompilée (le correctif DI sous-sous-équipement n'était pas en ligne)
- **Cause du problème « l'Exploitation ne peut pas créer de DI sur un sous-sous-équipement »** : le code source était corrigé,
  mais l'application compilée servie par le serveur (`server/public/`) datait d'avant le correctif. Le Dockerfile copie ce
  dossier tel quel : tant qu'il n'est pas recompilé (`cd web && npm run build`), le serveur continue à servir l'ancienne version.
  `server/public/` est recompilé avec les deux derniers correctifs (fiche du sous-sous-équipement en consultation avec
  « Créer une DI », module « Gestion et suivi des matériaux » séparé de l'arborescence).
- Les boutons « Créer une DI » des fiches (équipement, sous-équipement, sous-sous-équipement) demandent aussi le module DI,
  comme le clic droit dans l'arborescence (le serveur refusait déjà l'enregistrement).

## Non publié — DI sur sous-sous-équipement en consultation, matériaux séparés de l'arborescence
- **Correctif — DI sur un sous-sous-équipement** : un profil qui voit l'arborescence en consultation seulement (ex. Exploitation
  + Arborescence) ne pouvait pas ouvrir un sous-sous-équipement, donc pas de bouton « Créer une DI » à ce niveau (le chargé
  système, qui ouvre la fiche en modification, l'avait). Le clic sur un sous-sous-équipement (arbre ou fiche du sous-équipement)
  ouvre maintenant une **fiche en consultation** avec « Créer une DI » (selon les niveaux de DI autorisés au profil).
  Les boutons « Supprimer » et « + Sous-équipement » de la fiche équipement sont masqués en consultation.
- **Profils : « Gestion et suivi des matériaux » devient un module à part (volet 8)**, séparé de « Arborescence technique » (volet 0).
  On peut donner l'arborescence seule (ex. Exploitation : arborescence technique sans les matériaux).
  Serveur : appareils de mesure, contrôles réglementaires et organismes relèvent du volet 8 (lecture aussi avec les indicateurs).
- **Migration `009_volet_materiaux.sql`** : le volet 8 est ajouté partout où le volet 0 était donné (comptes et profils personnalisés),
  sauf aux comptes Exploitation, Gestionnaire de stock, Technicien et Directeur, qui gardent l'arborescence seule.
  Les profils de base qui avaient l'arborescence (chargé / responsable système, administrateur et directeur UO, profils DG) ont désormais aussi le volet 8.

## Non publié — nœud de DI seul, modules ajoutables aux profils de base
- **DI : « Nœud visé »** n'affiche plus tous les codes du chemin mais seulement le nœud concerné (ex. `LAC.ALG.CDP.01.01.04 — Relevage LAC`),
  dans la fiche, la liste (cartes et tableau) et la colonne « Désignation du nœud » de l'export. Le bloc « Arborescence — du système au nœud » de la fiche est inchangé.
- **Profils de base** (ex. Exploitation) : le super administrateur peut **ajouter des modules** (ex. Arborescence) en plus de ceux d'origine,
  en plus du réglage des niveaux de DI. Un profil « DI seulement » qui reçoit l'Arborescence la voit **en consultation seulement**
  (boutons d'ajout / modification masqués ; le serveur refuse de toute façon l'écriture). Le droit reste à cocher compte par compte.

## Non publié — arborescence par flèches, chemin complet des DI, niveaux de DI par profil
- **Arborescence** : une flèche ▸ par niveau — système → sous-système → équipement → sous-équipement → sous-sous-équipement.
  Chaque niveau ne s'ouvre qu'avec sa flèche (les sous-sous-équipements ne sont plus affichés d'office) ; clic sur un sous-sous-équipement = sa fiche.
- **Clic droit sur n'importe quel nœud** (système, sous-système, équipement, sous-équipement, sous-sous-équipement) = « Créer une DI » à ce niveau.
  Codes des DI de haut niveau : `CFO.ALG` (système), `CFO.ALG.SST` (sous-système).
- **DI : chemin complet** du système jusqu'au nœud visé, dans la liste (colonne « Nœud »), la fiche DI et l'export Excel.
- **Formulaire de DI en cascade** : système → sous-système → équipement → sous-équipement → sous-sous-équipement (accès direct à l'équipement conservé).
- **Profils (super administrateur)** : nouveau réglage « Création des DI — niveaux autorisés », pour les profils personnalisés
  **et** les profils de base (ex. Exploitation limité au sous-sous-équipement). L'interface masque les niveaux interdits et
  **le serveur refuse** toute DI créée à un niveau non autorisé. Sans réglage : tous les niveaux (comportement inchangé).

## Non publié — import des sous-sous-équipements
- Import Excel : nouvelle feuille facultative **Sous-sous-équipements** (parent = repère ou code GMAO d'un sous-équipement) ;
  colonne **Repère** ajoutée à la feuille *Sous-équipements* pour importer les trois niveaux en une seule fois.
  Codes automatiques `CFO.ALG.SST.01.01.01`, sans doublon au rechargement, mode « mettre à jour » pris en charge.
- Création **manuelle** : dans la fiche d'un sous-équipement, bouton « + Sous-sous-équipement » (créer, modifier, supprimer ; code automatique `….01.01.01`).
- **DI sur un sous-sous-équipement** : le formulaire de DI propose un sélecteur « Sous-sous-équipement concerné » (champ `ss` de la DI) ; bouton « Créer une DI » dans la fiche du sous-sous-équipement ; suppression bloquée tant qu'une DI l'utilise.
- Arborescence, fiche du sous-équipement et export Excel : affichent les sous-sous-équipements.

## 1.19.0 — rapports d'activité UO / DG, profils DG, profils personnalisables, statuts manuels

### Rapports d'activité maintenance (nouveau volet 7)
- L'administrateur UO crée le rapport du mois (brouillon), joint ses fichiers **Excel, Word ou PDF** (contrôlés par leur
  contenu ; fichiers à macros et anciens formats .xls / .doc refusés ; 25 Mo par fichier) et l'**envoie à la DG**.
- Chaque **expert DG** ayant le volet rapports sur l'unité est notifié, relève le **nombre d'erreurs** et son
  **commentaire**, puis « Termine sa revue ». Quand toutes les revues sont terminées, le **responsable DG** est notifié.
- Le responsable DG **clôture** (possible seulement sans erreur ni commentaire) ou **renvoie à l'UO pour correction**
  (motif). L'UO est notifiée, joint la version corrigée et renvoie : nouveau **tour de revue**, les experts sont notifiés
  de nouveau… jusqu'à la clôture. Historique complet dans le rapport ; chaque étape est contrôlée par le serveur.
- Numérotation `RAP-<unité>-<année>-001`. Lien vers les fichiers : téléchargement (jamais ouverts dans la page).

### Profils
- Nouveaux profils : **Responsable DG** (valide / clôture les rapports, consulte tout), **Directeur UO** (consulte son
  unité), **Directeur DG** (consulte tout). Les profils de consultation ne modifient rien (refus du serveur).
- **Profils personnalisables** (Administration › Profils) : le super administrateur crée ses profils pour suivre
  l'organigramme, en combinant modules et capacités (clôture, création d'OT, DI seulement, saisie seule, validation DG,
  consultation, rôle dans les rapports, délégation des comptes…). Mêmes contrôles serveur que les profils de base.

### Super administrateur
- **Changement manuel du statut** des DI, OT, DS, BS (et des rapports), avec motif : tracé dans l'élément
  (`historiqueStatut`) et dans le journal d'audit ; aucun effet automatique (stock, DI liée, préventif).
- **Systèmes** : ajout, modification et suppression réservés au super administrateur ; un système se supprime **avec ses
  sous-systèmes** tant qu'aucun équipement n'y est rattaché (dans aucune unité).

## 1.18.0 — profils, circuit de clôture, notifications, validation DG, codes LAC / BIL

### Profils (appliqués par le serveur à chaque enregistrement, pas seulement masqués à l'écran)
| Profil | Peut faire |
|---|---|
| Exploitation | Créer des DI (modifiables tant qu'elles sont « À transmettre ») ; rien d'autre |
| Gestionnaire de stock | Magasin uniquement |
| Technicien | Remplir les OT de son périmètre ; **ne crée pas et ne clôture pas** d'OT : « Terminer la saisie » |
| Chargé système | Son (ses) système(s) et leurs intervenants : DI, OT, préventif, personnel, indicateurs ; génère et **clôture** les OT |
| Responsable système | Comme le chargé ; prévenu quand le chargé clôture |
| Administrateur UO | Tous les droits métier de son unité, **tous les systèmes** ; pas d'import ; comptes de son unité **seulement si le super administrateur lui en donne la main** (révocable, tracé) |
| Expert DG | Son (ses) système(s) **sur toutes les unités**, en consultation ; **valide** les OT clôturés et les référentiels |
| Directeur | Indicateurs |
- Les volets cochés sont limités à ceux du profil ; anciens intitulés renommés (Chargé de Maintenance → Chargé système,
  Responsable → Responsable système, Magasinier → Gestionnaire de stock). Migration `008`.

### Circuit de clôture et notifications
- Nouvel état d'OT **« À clôturer »** : le technicien termine sa saisie (mêmes contrôles qu'une clôture) ; le chargé et le
  responsable du système sont **notifiés** ; l'un d'eux contrôle et clôture. Si le chargé clôture, le responsable est notifié.
- Cloche : notifications (non lues en premier, « tout marquer comme lu »), clic = ouverture de l'OT. Compteur « À clôturer »
  sur l'accueil et filtre dans les listes d'OT.
- **E-mail** en plus (facultatif) : serveur de messagerie interne (`SMTP_*`), adresse e-mail dans la fiche du compte ;
  texte court (numéro d'OT, équipement), aucun détail technique. Dépendance `nodemailer` 10.0.16 (0 vulnérabilité).

### Validation DG
- Écran **Validation DG** (expert DG, super administrateur) : OT clôturés, équipements, plans préventifs, sous-systèmes
  « À valider » ; **Valider** ou **À reprendre** avec motif obligatoire (un OT revient « À clôturer », le chargé et le
  responsable sont notifiés). Bandeau de validation sur l'OT, la fiche équipement et la liste des plans.
- Toute création / modification d'un référentiel, et toute clôture d'OT, par une unité remet l'élément « À valider »
  (calculé par le serveur : personne ne peut se valider soi-même). L'avancement automatique d'un plan après une visite
  ne remet pas sa validation en cause.

### Codes
- **LAC** devient un système à part (sous-système **CAT** — caténaire) ; **BILLETTIQUE** devient **BIL**. Référentiel par défaut,
  démonstration et modèle d'import mis à jour.
- Script **`npm run migrer-codes`** pour une base existante : simulation par défaut, `--appliquer` en une transaction ;
  `CFO.<unité>.LAC.<n>` → `LAC.<unité>.CAT.<n>`, `BILLETTIQUE…` → `BIL…` dans les équipements, sous-équipements, DI, OT,
  plans, compteurs, prestataires et droits des comptes (qui avait CFO reçoit LAC). Anciens codes conservés (suppression
  logique), opération tracée dans le journal d'audit.

### Démonstration
- Comptes ajoutés : **Chargé système CFO** et **Expert DG CFO** ; le « Responsable maintenance » est administrateur UO.

## 1.17.0 — Assistant GMAO ; « Repartir de zéro » à la carte

### Assistant GMAO
- Bouton **Assistant** (bulle) dans la barre du haut : panneau de discussion, questions en français courant.
- **Panne** (« portillon bloqué », « surchauffe transformateur ») : interventions similaires trouvées dans les DI et OT
  correctifs, causes et actions les plus fréquentes, pièces utilisées, durée moyenne, intervenants qui connaissent
  ce type de panne ; chaque DI / OT est cliquable.
- **Intervenant** (« synthèse de K. Belaïd », matricule) : OT correctifs / préventifs, heures pointées, activité sur
  90 jours, répartition par système et par équipement, OT en cours ; **points forts** (référent d'un système,
  dépannage plus rapide que l'équipe, préventif tenu, polyvalence, habilitations à jour) et **points d'attention**
  (habilitation expirée, OT ouverts > 7 j, préventif à rattraper, durée supérieure à l'équipe). Réservé aux profils
  ayant accès au personnel ou aux indicateurs ; avertissement « ce n'est pas une évaluation ».
- **Équipement** (code ou nom) : pannes récurrentes, causes, MTBF, durée de dépannage, préventif (retards), dernières DI.
- **Magasin** (« stock fusible », « articles sous le seuil »), **situation** (OT en cours / en attente pièce / ouverts
  > 7 j, DI à transmettre, préventifs en retard), **pannes les plus fréquentes** (90 jours).
- **Aucune IA externe** : questions analysées par mots-clés, réponses calculées sur les données déjà chargées pour
  l'utilisateur (mêmes droits, unité sélectionnée). Rien ne sort du poste ; aucune configuration serveur.

### « Repartir de zéro » à la carte
- **Périmètre au choix** : catégories à vider (cases à cocher), **une seule unité** (ex. Oran) et/ou **un seul système**
  (ex. CFO). Pour l'arborescence, le système choisi vide son en-tête et ses sous-systèmes (`CFO`, `CFO.xxx`) ; les autres
  systèmes sont conservés. Résumé « Sera vidé » avant confirmation.
- Une unité exclut les référentiels (communs à toutes les unités) ; un système exclut les jours fériés et la remise à 1
  de la numérotation ; avec une unité, seuls les compteurs de cette unité repartent de 1.
- Route `POST /api/admin/reinitialiser` : nouveaux champs facultatifs `collections`, `unit`, `system` (ancien format
  toujours accepté). Migration `007` (périmètre noté dans `reinitialisations`). Même comportement dans la démonstration.

## 1.16.3 — « Repartir de zéro » plus simple à confirmer
- La phrase de confirmation accepte accents, minuscules et espaces (« Repartir de zéro » fonctionne).
- Le champ n'affiche plus la phrase en grisé (elle pouvait laisser croire que le champ était déjà rempli) ;
  la phrase à taper est écrite au-dessus, et la liste de ce qui manque pour activer le bouton s'affiche en direct.

## 1.16.2 — imports de gros volume, FMP rangées par système
- Limites d'import relevées : **100 000 lignes par feuille** (au lieu de 20 000), fichier de **50 Mo** (au lieu de 15),
  envoi de **100 Mo** (au lieu de 25). Réglables par la DSI : `IMPORT_MAX_LIGNES`, `IMPORT_MAX_MO` (`.env`).
- Serveur : écritures de l'import **groupées par lots de 1 000** (100 000 lignes importées en ~5 s en test, au lieu
  d'une requête par ligne) ; numéros réservés par plages (lot de 1 000 par requête). Toujours tout ou rien.
- Interface : taille de l'envoi contrôlée **avant** de réserver des numéros, avec un message clair (découper le fichier).
- **FMP rangées dans un dossier par système** : choisir le dossier parent (sous-dossiers compris) ou ajouter les
  dossiers l'un après l'autre ; deux fiches de même nom dans deux dossiers (ex. `CFO/FMP_Mensuelle.xlsx` et
  `CFA/FMP_Mensuelle.xlsx`) sont départagées par le chemin du lien du planning. Compteur de lecture et répartition par dossier.
- Exemple nginx : bloc `/api/import` avec `client_max_body_size 100m` (l'ancien 11 Mo bloquait les gros imports).

## 1.16.1 — suppression directe des fiches créées par erreur
- **Arborescence** : icône ✕ au bout de chaque équipement et de chaque sous-équipement, bouton **Supprimer** dans la
  fiche équipement, entrée « Supprimer… » du clic droit. La confirmation s'ouvre directement.
- **Gestion et suivi des matériaux** : bouton **✕ Supprimer** sur chaque ligne (appareils de mesure, contrôles
  réglementaires, organismes).
- Mêmes garde-fous qu'avant : confirmation, refus motivé si l'élément est utilisé (équipement avec DI / OT / plans /
  compteurs, organisme rattaché à un appareil ou un contrôle), suppression logique tracée dans le journal d'audit.
- Sous-équipement : la suppression demande maintenant une confirmation et est refusée s'il a des DI ou OT
  (auparavant immédiate et sans contrôle). Supprimer un équipement supprime aussi ses sous-équipements (indiqué dans la confirmation).

## 1.16.0 — DS globale, retrait d'une pièce, repartir de zéro
- **DS globale** : une seule demande de sortie pour plusieurs pièces (une ligne par pièce), au lieu d'une DS par pièce.
  Depuis un OT, le bouton **« Créer une DS globale »** reprend toutes les pièces de l'OT — ou, pour un OT préventif,
  les **pièces prévues par le plan** — en ne proposant que les quantités pas encore demandées.
- Formulaire DS : ajout / **retrait de lignes**, quantité par ligne, montant estimé, pièces en rupture signalées.
  La DS part « En attente pièce » dès qu'une seule pièce manque.
- Magasin : **retrait d'une pièce d'une DS** tant que le bon de sortie n'est pas généré (l'état est recalculé ;
  retirer la dernière pièce annule la DS). Le BS reprend toutes les pièces ; son traitement décrémente le stock de chacune.
  Une DS « En attente pièce » peut être transformée en BS dès que le stock est réapprovisionné.
- Exports Excel DS / BS : une ligne par pièce (avec le code article). Les anciennes DS à une pièce restent lisibles
  sans reprise de données.
- **Administration › Repartir de zéro** (super administrateur) : vide les données (équipements, DI, OT, plans,
  compteurs, magasin, personnel, matériaux ; référentiels sur option) avant l'import des vraies données.
  Garde-fous : sauvegarde déclarée + phrase « REPARTIR DE ZERO » à recopier ; contrôle serveur ; une transaction ;
  **archivage** dans `records_archive` puis suppression logique (restaurable) ; comptes et journal d'audit conservés ;
  numérotation remise à 0001 (option). Nouvelle route `POST /api/admin/reinitialiser`, migration `006`.
- Numérotation : un code **supprimé** peut être réattribué (nécessaire pour repartir de 0001).

## 1.15.3 — suppression des fiches
- Bouton **« Supprimer »** en bas de chaque fiche modifiable : équipement, système, sous-système, DI, OT, plan préventif,
  article du magasin, intervenant, prestataire, appareil de mesure, contrôle réglementaire, organisme, compteur.
- **Confirmation** explicite ; suppression **logique** côté serveur (rien n'est effacé de la base) et tracée dans le
  journal d'audit (qui, quand, contenu supprimé). Droits identiques à la modification.
- **Refus avec la raison** tant que l'élément est utilisé : équipement avec DI / OT / plans / compteurs, système ou
  sous-système non vide, DI qui a un OT, OT clôturé (historique des indicateurs) ou avec DS, plan avec OT ouvert,
  article présent dans une DS en cours / un plan / un OT ouvert, intervenant assigné à un plan ou un OT ouvert,
  organisme utilisé, compteur utilisé par un plan.
- Supprimer un OT correctif remet sa DI « À transmettre ».

## 1.15.2 — calendrier préventif : vue « Jour »
- Option **Jour** dans la liste *Vue* (Jour / Mois / Année complète) et lien « Voir la journée » depuis l'agenda du mois.
- Feuille de route du jour : une carte par visite (équipement, plan, état, intervenants, horaire, consignation, outillage,
  consommables, FMP, liste des tâches dépliable), équipe de la journée, déclenchement / ouverture de l'OT.
- Navigation jour par jour ; **impression de la journée** (A4 paysage, colonne visa) ; jours fériés signalés.

## 1.15.1 — calendrier préventif : vue « Année complète »
- Liste déroulante **Vue : Mois / Année complète** dans *Préventif › Calendrier / Agenda*.
- Vue annuelle type PDC : une ligne par plan (équipement, périodicité, intervenants), une colonne par mois, chaque visite
  en pastille colorée selon son état (planifié, en cours, en retard, réalisé) avec son jour ; clic = ouverture du mois sur ce jour.
- Ligne **« Visites par mois »** (charge mensuelle avec histogramme) et total annuel ; navigation d'une année à l'autre.
- **Export Excel** du planning annuel (jours des visites par mois, totaux). Le filtre par intervenant s'applique.

## 1.15.0 — import du planning préventif avec les tâches des FMP
- Nouvelle feuille d'import **« Planning préventif »** : Code GMAO (ou repère), Type de visite, **Lien FMP de la visite**
  (lien hypertexte Excel ou chemin), pièces / consommables / outillage à utiliser (désignations séparées par « ; »,
  quantité facultative « x2 »), première échéance et intervenants facultatifs.
- **Étape « FMP » de l'import** : ajout des fichiers FMP (ou d'un dossier entier). Le tableau « N° / Opération » de chaque
  fiche est lu automatiquement (en-têtes fusionnés, sous-équipement, périodicité) ; chaque ligne du planning est rattachée
  à sa FMP par le nom du fichier du lien ou par la référence documentaire (ORG-CFO-IIT-FOR-0001-A).
- **Tâches du plan = opérations de la FMP** (celles de la périodicité de la visite si la fiche en distingue plusieurs).
- **Répartition automatique des intervenants** : technicien du système le moins chargé, hors congés à la date prévue ;
  modifiable ensuite dans chaque plan. Intervenants imposés possibles dans le fichier.
- Le plan et l'OT généré conservent la **référence et le lien de la FMP** (affichés dans le plan, l'OT et le bon imprimé) ;
  pièces prévues reprises dans l'OT (à demander par DS).
- Réimport sans doublon (même équipement, même visite, même FMP) ; mode « mettre à jour » pour rafraîchir les tâches.
- Tests : 194 côté interface (dont la FMP réelle ORG-CFO-IIT-FOR-0001-A comme fichier de test).

## 1.14.1 — import Excel : équipements et sous-équipements en une seule fois
- Feuille **Équipements** : nouvelle colonne facultative **« Repère »** (T1, R02…), unique dans le fichier.
- Feuille **Sous-équipements** : la colonne **« Équipement parent (repère ou code GMAO) »** accepte le repère de la feuille
  Équipements **ou** le code GMAO d'un équipement existant. Plus besoin d'importer les équipements, de relever leurs codes,
  puis d'importer les sous-équipements. Les anciens fichiers (« Code équipement parent ») restent acceptés.
- Repère en double ou inconnu : erreur claire, rien n'est importé.
- Tests : 188 côté interface.

## 1.14.0 — mise en conformité pour la DSI (exploitation, sécurité, CI, documentation)
- **`.env.example`** (manquant jusqu'ici alors que la procédure d'installation le citait) : toutes les variables, commentées ;
  `.gitignore` ; `UNITS` et les nouveaux réglages transmis par `docker-compose.yml`.
- **Configuration validée au démarrage** : une valeur invalide (limite, niveau de journal, secret d'exemple) empêche le démarrage
  avec un message clair ; plus aucune lecture de l'environnement hors de `config.js`.
- **Limitation de débit sur toute l'API** (global, écritures, opérations coûteuses, connexion), réglable par variables
  `RATE_LIMIT_*`, clé = utilisateur sinon IP, réponse 429 + `Retry-After` + en-têtes `RateLimit-*` ; supervision jamais limitée.
  L'interface conserve la modification et la renvoie après le délai (aucune perte).
- **Format d'erreur unique** `{ error: { code, message, details, requestId } }` ; jamais de détail technique côté client ;
  les erreurs 500 affichent une **référence** à communiquer.
- **Identifiant de requête** (`X-Request-Id`) envoyé par l'interface, repris dans la réponse et dans le journal.
- **Journal JSON** (une ligne par requête API et par événement), niveau `LOG_LEVEL`.
- **Supervision** : `/api/live` (processus) et `/api/ready` (base) ; `/api/health` inchangée.
- **Arrêt propre** (SIGTERM / SIGINT) : fin des requêtes en cours, fermeture de la base, arrêt forcé après `SHUTDOWN_TIMEOUT_SEC`.
- **Secours administrateur** : `node src/reinitialiser-admin.js` (mot de passe provisoire, compte réactivé, audit).
- **CI GitHub Actions** : tests (base intégrée et PostgreSQL 16), analyse sans avertissement, compilation, audit des dépendances,
  détection de secrets (gitleaks), construction Docker, démarrage complet et parcours HTTPS de bout en bout, arrêt propre.
- **Documentation** `docs/` : `architecture.md`, `api.md`, `decisions.md`, `runbook.md` ; **`RAPPORT-CONFORMITE.md`**.
- Couverture mesurable : `npm run test:coverage` (serveur et interface).
- Tests : 43 côté serveur, 186 côté interface.

## 1.13.0 — modules réorganisés, règle DS, filtre préventif, tableau de bord graphique
- **Gestion de la maintenance corrective** (remplace « Demandes d'intervention ») : onglets **DI** et **OT correctifs**
  (visibles selon les droits DI / OT).
- **Gestion des ordres de travail (OT)** : **OT préventifs uniquement** (issus d'un plan ou créés « Nouvel OT préventif »).
- **Gestion et suivi des matériaux** (nouveau module) : appareils de mesure, contrôles réglementaires et organismes,
  retirés de l'Arborescence (droits : volet Arborescence, renommé « Arborescence technique et matériaux »).
- **Règle DS / clôture** : toute DS rattachée à un OT le passe « En attente pièce » ; l'OT ne peut pas être clôturé tant
  qu'une DS n'est pas traitée (BS traité) ou annulée ; il ne repasse « En cours » que lorsque **toutes** ses DS sont soldées.
- **Préventif : filtre par intervenant** (plans, agenda, plage de déclenchement, plans au compteur).
- **Indicateurs › Tableau de bord** (nouvel onglet par défaut) : chiffres clés avec variation vs période précédente,
  activité sur 12 mois, disponibilité et MTTR mensuels (avec cible), charge préventive / corrective, pannes par système,
  top 10 des équipements, disponibilité par unité. Graphiques SVG sans bibliothèque externe, infobulles au survol
  et au clavier, tableau de données sous chaque graphe, palette validée (contraste et daltonisme).
- Tests : 182 côté interface, 39 côté serveur.

## 1.12.0 — compteurs, restructuration, fenêtre de chargement, dossiers pilote et sécurité

### Restructuration du code de l'interface
- `App.jsx` (3 100 lignes) découpé en **16 modules** : un fichier par écran (`pages/`), composants communs (`ui/`), constantes,
  application connectée (`GmaoApp.jsx`). Aucun changement de comportement (tous les tests inchangés passent).
- **Analyse statique réactivée** (`.eslintrc.json` était absent) : `npm run lint` contrôle tout `src/` — 0 erreur.

### Performance : fenêtre de chargement
- Les **DI et OT clos depuis plus de 24 mois** ne sont plus chargés au démarrage (`?fenetre=24`) ; tout ce qui est ouvert reste chargé.
- Indicateurs : bandeau **« Charger l'historique complet »** quand la période commence avant la fenêtre.
- Serveur : **pré-filtre SQL par unité autorisée** avant le contrôle ligne par ligne ; index `(collection, updated_at)` et
  `(collection, etat)` (migration `005`).

### Sécurité
- Interface : dépendance `uuid` (via l'export Excel) forcée en 11.1.1 → **`npm audit` production : 0 vulnérabilité** (serveur et interface).
- **`SECURITE-PRE-AUDIT.md`** : mesures en place, contrôles faits, périmètre du test d'intrusion, points à arbitrer par le RSSI.

### Documentation
- **`GUIDE-UTILISATEUR.md`** (par profil, captures d'écran), **`PLAN-PILOTE.md`** (12 semaines, indicateurs de réussite, risques),
  générateur `scripts/generer-docs.py` (versions `.html` imprimables).

### Maintenance conditionnelle par compteur (km, heures, cycles)
- **Compteurs d'équipement** (Préventif › onglet « Compteurs ») : création, relevés datés, historique, usage moyen / jour,
  remplacement du compteur sans perte du cumul, export Excel (compteurs, relevés, plans).
- **Relevés contrôlés** : valeur numérique, jamais dans le futur, jamais inférieure au dernier relevé (sauf remplacement déclaré).
- **Plans déclenchés au compteur** : pas (ex. 30 000 km), seuil d'alerte (90 % par défaut), valeur au dernier passage ;
  états « Planifié / À déclencher / En retard », jauge de consommation, date d'échéance estimée (usage des 90 derniers jours),
  intégration au planning, à l'agenda et à la plage de déclenchement.
- **Clôture d'un OT issu d'un plan compteur** : relevé du compteur obligatoire ; il est enregistré et remet le cycle du plan à zéro.
- **Accueil** : bloc « Compteurs : plans à déclencher ».
- **Droits** : nouvelle collection `compteurs_eq` — lecture : Arborescence, OT, Préventif, Indicateurs ; saisie : OT ou Préventif
  (nouveau paramètre `writeVolets` côté serveur).
- Démonstration : 8 compteurs (rames, groupe électrogène, pont roulant) et 6 plans au compteur.
- Tests : 178 côté interface, 39 côté serveur.

## 1.11.0 — mise en page type GMAO du marché (Mainti4) et nouveaux libellés
- **Accueil (tableau de bord)** : menus favoris en tuiles de couleur, compteurs « Mes infos DI » et « Mes infos OT »,
  alertes (contrats, habilitations, stock), DI en retard (> 48 h sans OT), OT ouverts depuis plus de 7 jours,
  planning préventif des 14 prochains jours, stock critique. Chaque bloc n'apparaît que si le volet est autorisé.
- **Menu latéral en barre d'icônes sombre** (icône + libellé court), en-tête pleine largeur avec logo SETRAM,
  bandeau d'onglets (Accueil / module courant).
- **Bons de Travail (BT) → Ordres de Travail (OT)** : tous les libellés, exports Excel, impression ;
  nouveaux numéros `OT-ALG-2026-0001` / `OT-PREV-ALG-2026-0001` (le compteur continue : pas de doublon avec les anciens `BT-…`).
- **Arborescence : système EQI → ED (Équipement Dépôt)** dans les référentiels par défaut et la démonstration.
- **Magasin & Achats → Gestion de stock** ; **Intervenants → Gestion du personnel** (noms de modules et de volets de droits).
- Démonstration statique : clé de stockage `v2` (les anciennes données de démonstration du navigateur sont ignorées).
- Tests : 169 côté interface (dont l'accueil limité aux droits), 37 côté serveur.

## 1.10.0 — refonte visuelle (charte SETRAM)
- **Charte** : couleurs du logo SETRAM (bleu marine `#2A3B90`, cyan `#2DC3EA`), police **Montserrat** (corps 11 pt),
  embarquée dans l'application (`@fontsource/montserrat`, aucun appel externe : CSP inchangée).
- **Mise en page type GMAO** : menu latéral sombre groupé par domaine (Patrimoine, Maintenance, Ressources, Pilotage, Système),
  barre supérieure fixe (fil d'Ariane, sélecteur d'unité, cloche d'alertes, menu profil / déconnexion).
- Alertes (contrats, habilitations, stock critique) regroupées dans la cloche ; compteurs sur Magasin et Intervenants.
- Onglets secondaires soulignés (Arborescence, Indicateurs, Administration), tuiles d'indicateurs avec filet de couleur,
  tableaux denses (en-têtes en capitales, survol de ligne), pastilles d'état douces, fenêtres avec en-tête fixe.
- Écran de connexion scindé (présentation + formulaire), adapté au téléphone.
- Aucune logique métier modifiée. Tests : 168 côté interface, tous verts.

## 1.9.0 — dossier de remise à la DSI
- **`DOSSIER-DSI.md` / `.html`** : architecture, flux et ports, dimensionnement, deux modes d'installation (Docker Compose, sans Docker),
  HTTPS, variables, premier démarrage, sauvegarde / restauration, mise à jour et retour arrière, sécurité (mesures et limites),
  recette, dépannage, et **tableau de ce qui a été vérifié ou non**.
- **`scripts/verifier-installation.sh`** : contrôle d'une installation (HTTPS, TLS obsolète refusé, certificat, en-têtes, cookies, accès,
  mode démonstration inactif), sans modifier de données ; code de sortie exploitable en supervision.
- **Installation sans Docker** : `deploy/gmao.service` (systemd durci), `deploy/gmao.env.example`, `deploy/nginx.conf.example`
  (testé : nginx 1.24, TLS, limitation, envois de 10 Mo), `scripts/backup-sans-docker.sh` (sauvegarde + restauration testées sur PostgreSQL 16).
- Durcissement : image **Node 22**, installation par `npm ci` (fichier de verrouillage), `HEALTHCHECK`, journaux Docker limités,
  mot de passe de base obligatoire et **valeurs d'exemple refusées** (`DATABASE_URL` comme `JWT_SECRET`), `HOST` configurable pour
  n'écouter que sur la machine, `Caddyfile.certificat-entreprise`.
- Tests : 37 côté serveur, 168 côté interface. `npm audit` : 0 vulnérabilité côté serveur.

## 1.8.0
- **Site de démonstration statique** : dossier de 5 fichiers (1,5 Mo) à déposer sur un hébergeur gratuit, sans serveur ni base de
  données. Le serveur est simulé dans le navigateur avec la logique réelle (droits, numérotation, conflits, import tout-ou-rien,
  photos, journal). Même application, mêmes données fictives, mêmes 6 profils.
- Découpage de `rights.js` et `numbering.js` en un noyau pur (`*-core.js`) partagé avec la démonstration ; comportement du serveur inchangé.
- Guide `HEBERGEMENT-GRATUIT.md` réécrit : option 1 = site statique, option 2 = vrai serveur (Render + Neon).
- Tests : 36 côté serveur, 168 côté interface (dont le fichier minifié réellement construit : démarrage, connexion, liste des DI).

## 1.7.0
- **Démonstration en ligne** : mode `DEMO=1` (jeu de données fictives réaliste et déterministe, 6 comptes de profils différents
  affichés sur l'écran de connexion, remise à zéro périodique, gestion des comptes verrouillée), `render.yaml`,
  guide `HEBERGEMENT-GRATUIT.md` (Render + Neon, ou PC + lien temporaire Cloudflare), lanceur `DEMARRER-DEMO.bat`.
- **Robustesse PostgreSQL** : une connexion inactive coupée par l'hébergeur (base gratuite qui s'endort) ne fait plus
  tomber l'application ; délais adaptés au réveil d'une base endormie.
- **Validé sur un vrai PostgreSQL 16** : les 36 tests serveur passent aussi bien sur PostgreSQL que sur la base embarquée.
- Valeurs par défaut des référentiels déplacées dans `web/src/lib/referentiels-defaut.js`.
- Tests : 36 côté serveur, 152 côté interface.

## 1.6.0
- **Photos sur les DI et BT** : prise de vue depuis le téléphone, réduction avant envoi, miniatures, suppression. Stockage disque
  (volume `gmao_files`), contrôle du contenu côté serveur (JPEG / PNG / WebP), droits identiques à la DI / au BT, 12 photos max,
  audit, sauvegarde et restauration incluses (`backup.sh`, `restore.sh`). Migration `004_files.sql`.
- **QR codes d'équipements** : planche d'étiquettes imprimable ; le scan ouvre « Nouvelle DI » sur l'équipement
  (contrôle d'existence et de droits, adresse nettoyée). QR code relu par un décodeur dans les tests.
- Erreurs du serveur toujours en JSON lisible (envoi trop volumineux, requête invalide).
- Tests : 31 côté serveur, 146 côté interface.

## 1.5.0
- **Téléphone / tablette** : menu en tiroir, listes DI et BT en cartes, formulaires sur une colonne, champs sans zoom
  automatique sur iPhone, fenêtres adaptées, boutons plus faciles à toucher. Ordinateur inchangé.
- **Impression / PDF du bon de travail** (A4, cases de signature, texte saisi échappé contre toute injection HTML).
- **Vérifications automatiques** : `scripts/verifier.sh`, workflow GitHub Actions, script d'assemblage du paquet Windows.
- Tests : 26 côté serveur, 129 côté interface.

## 1.4.0
- **Découpage de `App.jsx`** : les règles de calcul (dates, jours fériés, habilitations et contrats, préventif,
  rattachement aux systèmes, coûts, KPI) sont déplacées dans `web/src/lib/` — 3 200 → 2 750 lignes pour `App.jsx`.
  Comportement inchangé (les 67 tests existants passent, bundle identique à 0,01 Ko près).
- **51 nouveaux tests** sur ces calculs (MTTR, MTBF, disponibilité, TMP/TMC, récurrence, charge RH, stock dormant,
  criticité AMDEC, habilitations, contrats, occurrences du préventif…), avec valeurs calculées à la main ;
  vérifié qu'ils détectent une régression volontaire.
- **Correctif — échéances mensuelles en fin de mois** : un plan préventif démarré un 29, 30 ou 31 sautait février
  (31 janvier + 1 mois = **3 mars**) et décalait toutes les échéances suivantes. Désormais 31 janv. → 28 févr. → 31 mars
  → 30 avr. Corrigé pour le calendrier, le déclenchement par plage, les alertes de congés et « prochaine échéance ».
  Les plans existants sont recalculés automatiquement ; aucune donnée à modifier.
- Tests : 26 côté serveur, 118 côté interface.

## 1.3.0
- **Référentiels en lignes** : systèmes, arborescence et jours fériés sont stockés une ligne par élément au lieu
  d'une fiche unique. Fin des conflits entre deux administrateurs qui modifient des éléments différents ; seules
  les lignes modifiées sont enregistrées. Migration automatique des données existantes (`003_referentiels_en_lignes.sql`,
  rejouable). Les utilisateurs rechargent la page après la mise à jour.
- Tests : 26 côté serveur, 67 côté interface.

## 1.2.0
- **Import Excel** (Administration → Import de données) : modèle à télécharger (9 feuilles + notice + référentiels
  de l'application + listes déroulantes), contrôle complet avant enregistrement, erreurs par feuille / ligne / colonne
  (exportables), import en une seule transaction (`POST /api/import`), journal d'audit, rejeu sans doublon,
  mode « ajouter » ou « ajouter et mettre à jour ».
- Les codes des équipements, sous-équipements, prestataires, organismes, appareils de mesure et contrôles importés
  sont créés automatiquement ; les articles reçoivent leur numéro du serveur.
- Correctif : l'unité d'un code d'équipement hors liste est reconnue avec les abréviations réellement utilisées
  (Ouargla `OUA`, Sétif `SET`, Mostaganem `MST`) ; avant, ces trois unités retombaient sur Alger dans ce cas.
- L'onglet « Administration — Accès » devient « Administration » (Comptes et droits / Import de données).
- Tests : 24 côté serveur, 55 côté interface.

## 1.1.0
- **Numérotation par le serveur** pour les DI, BT, BT préventifs, plans préventifs, DS, BS, BR, décharges et articles
  (table `counters`, migration `002_counters.sql`, route `POST /api/data/:collection/next-code`).
  Fin des doublons en cas de création simultanée ; fin des numéros calculés avec la taille de la liste
  (`DS-500+n`, `BT-3300+n+aléatoire`) qui pouvaient se répéter après une suppression.
- **Année**: les DI ne sont plus figées sur « 2026 » ; le millésime suit l'année civile (fuseau Africa/Algiers).
- **Journal d'audit détaillé** : une modification enregistre les rubriques changées (ancienne → nouvelle valeur) ;
  une suppression conserve le contenu supprimé.
- **Anti double-clic** à la création de documents ; si la numérotation échoue (réseau, droits), rien n'est créé.
- Tests : 18 côté serveur (+7), 20 côté interface (+9).
