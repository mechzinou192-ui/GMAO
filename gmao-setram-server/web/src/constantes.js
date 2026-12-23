// Constantes et données de départ partagées par plusieurs écrans.


export const RAPPORTS=11;     // onglet « Rapports d'activité » (volet 7 des droits)
export const VOLET_RAPPORTS=7;
export const SDF=12;           // onglet « Sûreté de fonctionnement (SDF) », sous « Rapports d'activité » (volet 9 des droits)
export const VOLET_SDF=9;
export const CONTRATS=13;      // onglet « Suivi Contrats et Cahiers des Charges », sous « Rapports d'activité » (volet 10 des droits)
export const VOLET_CONTRATS=10;
export const VOLET_CAHIERS=11;     // cahiers des charges : volet 11 des droits (même onglet que les contrats)
export const PENALITES=14;     // onglet « Pénalités », sous « Contrats et cahiers des charges »
export const VOLET_PENALITES=12;
export const VOLET_MATERIAUX=8;   // volet « Gestion et suivi des matériaux », séparé de l'arborescence technique (v1.20)
export const VALIDATION=10;   // onglet « Validation » : OT (responsable maintenance), référentiels (expert DG), demandes d'expertise / d'assistance
export const MATERIAUX=9;  // onglet « Gestion et suivi des matériaux » (appareils de mesure, contrôles réglementaires, organismes) : volet 8
export const ACCUEIL=8;   // onglet « Accueil » (tableau de bord), indépendant des volets de droits 0 à 8

export function seedEquipements(){
 const data={
  CFO:{SST:["Transformateur HT/BT","Redresseur & Disjoncteur","Jeu de barres & Cellules HTA"],ECL:["Armoire BT Station"]},
  LAC:{CAT:["Fil de contact & Câble porteur","Isolateur & Console"]},
  CFA:{VDO:["Caméra dôme quai","Enregistreur NVR"],SON:["Haut-parleur quai","Poste d'interphonie"],HOR:["Horloge mère station"]},
  VOIE:{RVB:["Rail UIC60 PK4","Traverse béton"],AIG:["Moteur d'aiguille AIG-12","Aiguillage Voie 3"]},
  BIL:{VAL:["Valideur quai Centrale","Valideur bord Rame 02"],DAT:["DAT station Émir"],PTL:["Portillon accès Gare"]},
  MR:{BOG:["Bogie Rame 02","Disque de frein Rame 04"],TRC:["Onduleur Rame 04"],PRT:["Porte passager Rame 01"],CLM:["Groupe HVAC Rame 03"]},
  ELM:{GRP:["Groupe électrogène Dépôt","TGBT Atelier Central"]},
  BO:{STA:["Abri quai Station Centrale"],DEP:["Bâtiment Atelier Central"],HVI:["Extincteur Atelier"]},
  ED:{PNT:["Pont roulant 10T"],TOR:["Torus Dépôt Alger"],TRF:["Tour en fosse Atelier"]},
 };
 const out=[];
 Object.entries(data).forEach(([sys,subs])=>Object.entries(subs).forEach(([subCode,noms])=>noms.forEach((nom,i)=>{
  out.push({code:sys+".ALG."+subCode+"."+String(i+1).padStart(2,"0"),system:sys,subCode,unit:"Alger",nom,emplacement:"",sousEquip:[],
   constructeur:{nom:"À définir",contact:"",tel:"",email:""},
   fournisseurs:[{nom:"À définir",tel:"",email:""}],prix:0});
 })));
 return out;
}
export const MESURE_SEED=[{code:"M-01",nom:"Multimètre Fluke 117",etalonnage:"2026-03-10",peremption:"2027-03-10",prochainControle:"2027-03-10",periodicite:"Annuelle",organisme:"ALGERAC"},
 {code:"M-02",nom:"Clé dynamométrique 40Nm",etalonnage:"2025-11-05",peremption:"2026-11-05",prochainControle:"2026-11-05",periodicite:"Annuelle",organisme:"VERITAS"},
 {code:"M-03",nom:"Mesureur usure caténaire",etalonnage:"2026-01-20",peremption:"2027-01-20",prochainControle:"2027-01-20",periodicite:"Annuelle",organisme:"APAVE"}];
export const ORG_DOM=["Contrôle réglementaire","Étalonnage"];
export const ORG_SEED=[
 {code:"ORG-01",nom:"VERITAS",domaines:["Contrôle réglementaire","Étalonnage"],contact:"",tel:"",email:""},
 {code:"ORG-02",nom:"APAVE",domaines:["Contrôle réglementaire","Étalonnage"],contact:"",tel:"",email:""},
 {code:"ORG-03",nom:"ALGERAC",domaines:["Étalonnage","Contrôle réglementaire"],contact:"",tel:"",email:""}];
export const PRESTA_SEED=[
 {nom:"SOTEMA Services",mat:"EXT-01",poste:"Prestataire — Matériel roulant",role:"Prestataire",externe:true,systemes:["MR"],taux:2200,contact:"Service maintenance",tel:"",email:"",contrat:"MP-2025-014",dateDebut:"2025-02-01",dateFin:"2027-01-31",cdc:"À préparer",habs:[],conges:[]}];
export const CTRL=[{code:"R-01",nom:"Pont roulant 10T Dépôt",organisme:"VERITAS",periodicite:"Annuelle",prochainControle:"2027-06-30",statut:"Conforme"},
 {code:"R-02",nom:"Réservoir air comprimé Atelier",organisme:"APAVE",periodicite:"Trimestrielle",prochainControle:"2027-03-31",statut:"Conforme"},
 {code:"R-03",nom:"Extincteur Atelier Central",organisme:"ALGERAC",periodicite:"Semestrielle",prochainControle:"2026-12-01",statut:"À contrôler"}];

export const ROLES=["Technicien","Exploitation","Chargé de Maintenance","Responsable","Magasinier","Directeur"];

export const POSTE_GENERIQUES=["Responsable Maintenance","Magasinier","Agent Exploitation","Directeur"];
export function posteOptions(systemsList){
 const sys=(systemsList||[]).filter(([c])=>c!=="MESURE"&&c!=="CTRL");
 return [...sys.flatMap(([c])=>["Technicien "+c,"Chargé de Maintenance "+c,"Responsable "+c]),...POSTE_GENERIQUES];
}

/* ================= ACCÈS : connexion + droits par unité / système / volet ================= */
export const KPI_VUES=[["Synthèse","Synthèse"],["Équipements","Équipements"],["Ressources humaines","Ressources humaines"],["Stock","Stock"],["Criticité (AMDEC)","Criticité (AMDEC)"],["Référentiel","Référentiel"]];
export const KPI_BLOCS=[["syn:ing","Synthèse › Indicateurs d'ingénierie (TCP, TCC, taux d'efficience)"],["syn:real","Synthèse › Indicateurs de réalisation (TMP, TMC, disponibilité, λ, μ, MTBF, MTTR)"],["syn:taux","Synthèse › Taux de panne, d'intervention, récurrence"],["syn:comp","Synthèse › Comparatif des unités"]];
export const KPI_ALL=[...KPI_VUES,...KPI_BLOCS].map(x=>x[0]);
export const VOLETS=["Arborescence technique","Demandes d'Intervention (DI)","Ordres de Travail (OT)","Planning Préventif","Gestion de stock","Gestion du personnel","Indicateurs de performance","Rapports d'activité maintenance (UO / DG)","Gestion et suivi des matériaux","Sûreté de fonctionnement (SDF)","Suivi des contrats","Suivi des cahiers des charges","Pénalités"];
