// Application connectée : données synchronisées, actions métier, mise en page (menu, en-tête, onglets).
import HistoriquePlan, { JustifPlan } from './pages/HistoriquePlan.jsx';
import { changementsPlan, ajouterHistorique, joindreAHistorique, RAPPORT_DEFAUT, RAPPORTS_CODE } from './lib/historiquePlan.js';
import {listeUnitesStock,UNITES_STOCK_CODE} from './lib/unitesStock.js';
import {alerteContrat} from "../../server/src/contrats-core.js";
import {ARTICLES_COMMUNS} from "./lib/fonctionnalites.js";
import { structureUnite, autresUnites, STRUCTURE_CODE } from './lib/structureUnite.js';
import React,{useState,useEffect,useRef,useMemo} from "react";
import {ACCUEIL,MATERIAUX,ORG_DOM,ROLES,VALIDATION,RAPPORTS,VOLET_RAPPORTS,VOLET_MATERIAUX,SDF,VOLET_SDF,CONTRATS,VOLET_CONTRATS,VOLET_CAHIERS,PENALITES,VOLET_PENALITES} from "./constantes.js";
import Penalites from "./pages/Penalites.jsx";
import {Logo} from "./ui/Logo.jsx";
import {ajouterReleve,dernier,etatPlanCompteur,isCompteurPlan} from "./lib/compteurs.js";
import {addMonths,fmtD,frDate,todayStr} from "./lib/dates.js";
import {CDC_ETATS,HAB_SEUIL_MOIS,habListe} from "./lib/echeances.js";
import {FERIES_DEFAUT,congeAt,libConge} from "./lib/jours.js";
import {kpiEqInfo,kpiUnitOf} from "./lib/kpi.js";
import {datesADeclencher,echeanceApresCloture,absorberALaCloture,planAbsorbant,buildBTPrev,datesPlanDansPlage,estOTPreventif,isPeriodePlan,occurrencesPlan,prochaineEcheance,tRes} from "./lib/preventif.js";
import {cibleDepuisAdresse} from "./lib/qr.js";
import {SYSTEMS_SEED,TREE_STRUCT_SEED} from "./lib/referentiels-defaut.js";
import {UNITS,UNIT_ABBR} from "./lib/unites.js";
import {reserverNumeros} from "./numbering.js";
import {Accueil} from "./pages/Accueil.jsx";
import {AdminPage} from "./pages/Administration.jsx";
import Assistant from "./pages/Assistant.jsx";
import {ValidationDG} from "./pages/ValidationDG.jsx";
import {api} from "./api.js";
import {peutCloturer,peutCreerOT,peutValiderOT,peutDemander,peutRepondreDemandes,accesValidation,nomProfil,enConsultation,roleRapports,peutSaisirPenalites,roleSdf,definirProfilsPersonnalises,catalogue,niveauxDIAutorises,niveauxPlanAutorises,sansValidation,peutValiderRef,profilDe,peutFaire,peutSupprimerRapports} from "../../server/src/profils-core.js";
import {cheminDI,noeudsSelectionnables,champsNoeud,nomComposeNoeud} from "./lib/arbre.js";
import {enfantsDe,trouverNoeud,appliquerSurEquipement,cleNiveauProfondeur,libelleProfondeur} from "../../server/src/arbre-core.js";
import {RapportsPage} from "./pages/Rapports.jsx";
import {SdfPage} from "./pages/Sdf.jsx";
import {ContratsPage} from "./pages/Contrats.jsx";
import {posteCouvre} from "./lib/equipes.js";
import {HistoriqueControle} from "./pages/CertificatsControle.jsx";
import {refusEcritureControle} from "../../server/src/controles-droits.js";
import {Arbo,CtrlForm,EquipForm,MesureForm,OrgForm,SousEquipForm,SousSousEquipForm,SubSystemForm,SystemForm} from "./pages/Arborescence.jsx";
import {Splash} from "./pages/Connexion.jsx";
import {DIDetail,DIForm} from "./pages/DemandesIntervention.jsx";
import {MaintenanceCorrective} from "./pages/MaintenanceCorrective.jsx";
import {IndicateursPage} from "./pages/Indicateurs.jsx";
import {optiAlerteAnnuelle} from "./lib/optimisation.js";
import {predireMaintenance} from "./lib/predictif.js";
import {kpiParamsSet} from "./lib/kpi.js";
import {SuiviOT} from "./pages/SuiviOT.jsx";
import {droitJustifier} from "../../server/src/justif-core.js";
import {noterSautees} from "./lib/suiviPreventif.js";
import {BTCreateForm,BTDetail,BTPage,BandeauValidation} from "./pages/OrdresTravail.jsx";
import {Equipe,InterForm,PrestaForm} from "./pages/Personnel.jsx";
import {PlanForm,Planning} from "./pages/Preventif.jsx";
import {AchatForm,ArticleForm,BRForm,DSForm,DechargeForm,Magasin} from "./pages/Stock.jsx";
import {DS_CLOSES,DS_MODIFIABLES,motifBlocageCloture,construireLignes,etatSelonStock,lignesDS,lignesEnRupture,piecesRestantAdemander,retirerLigneDS as retirerLigneDS_} from "./lib/ds.js";
import {remplacerDansOT} from "./lib/remplacements.js";
import {REG,flushAll,refreshAll,useSynced} from "./sync.js";
import {Btn,Card,Modal,MotifForm,ZoneSuppression,avecStatut} from "./ui/base.jsx";
import FichesTechniques from "./FichesTechniques.jsx";
import {I} from "./ui/icones.jsx";

export function GmaoApp({session,onLogout}){
 const sa=session.superAdmin; const user=session.nom;
 const unitsOk=sa?UNITS:UNITS.filter(u=>session.droits[u]);
 const [unit,setUnit]=useState(unitsOk[0]||"");
 const grant=sa?{systems:[],volets:[]}:(session.droits[unit]||{systems:[],volets:[]});
 const sysOk=(code)=>sa||grant.systems.includes("*")||grant.systems.includes(code);   // « * » : tous les systèmes (administrateur UO)
 const kpiOk=(k)=>sa||!grant.kpi||grant.kpi.includes(k); // kpi absent = tout autorisé (comptes existants)
 // profils créés par le super administrateur (organigramme) : connus avant de calculer les capacités
 const [profilsPerso,setProfilsPerso]=useSynced("profils");
 definirProfilsPersonnalises(profilsPerso);
 // administrateur UO (ou profil équivalent) à qui le super administrateur a donné la main sur les comptes de son unité
 const delegue=!sa&&!!catalogue()[nomProfil(session.role)]?.delegationComptes&&!!session.gestionComptes;
 const voletRapports=sa||Object.values(session.droits||{}).some(g=>(g.volets||[]).includes(VOLET_RAPPORTS));
 const voletSdf=sa||Object.values(session.droits||{}).some(g=>(g.volets||[]).includes(VOLET_SDF));   // sûreté de fonctionnement : volet 9 sur au moins une unité
 const aVolet=(v)=>sa||Object.values(session.droits||{}).some(g=>(g.volets||[]).includes(v));
 const voletContrats=aVolet(VOLET_CONTRATS)||aVolet(VOLET_CAHIERS);   // onglet : volet 10 (contrats) ou 11 (cahiers des charges) sur au moins une unité
 const ecritureUnites=(v)=>sa?UNITS:unitsOk.filter(u=>(session.droits[u]?.volets||[]).includes(v)&&!catalogue()[nomProfil(session.role)]?.lectureSeule);
 const tabOk=(i)=>i===ACCUEIL?true:i===7?(sa||delegue):i===VALIDATION?(sa||accesValidation(session)):i===RAPPORTS?voletRapports:i===SDF?voletSdf:i===CONTRATS?voletContrats:i===PENALITES?(sa||grant.volets.includes(VOLET_PENALITES)):i===MATERIAUX?(sa||grant.volets.includes(VOLET_MATERIAUX)):(sa||grant.volets.includes(i));   // l'accueil est toujours accessible (il ne montre que les volets autorisés)
 // capacités du profil (le serveur les revérifie à chaque enregistrement)
 const profil=sa?"Super administrateur":nomProfil(session.role);
 // actions permises par module (créer / modifier / supprimer), réglées par le super administrateur sur le profil
 const fait=(v,op)=>peutFaire(session,v,op);
 // ajout de certificats : mêmes règles que le serveur (responsable maintenance, technicien habilité ; la Direction consulte)
 const peutAjouterCertificat=(collection)=>!refusEcritureControle({...session,super_admin:!!session.superAdmin},collection);
 const capCloture=peutCloturer(session), capCreerOT=peutCreerOT(session)&&tabOk(2)&&fait(2,"creer");
 const lecture=enConsultation(session);
 const lectureArbo=lecture||!!profilDe(session)?.diSeulement||(!fait(0,"creer")&&!fait(0,"modifier")&&!fait(0,"supprimer"));
 const arboCreer=!lectureArbo&&fait(0,"creer"), arboModif=!lectureArbo&&fait(0,"modifier"), arboSuppr=!lectureArbo&&fait(0,"supprimer");
 const creerDI=!lecture&&fait(1,"creer");   // Arborescence : consultation seule (le serveur refuse de toute façon l'écriture)
 const niveauxPlan=niveauxPlanAutorises(session);   // niveaux de l'arborescence où ce profil peut créer un plan préventif
 const niveauxDI=creerDI?niveauxDIAutorises(session):[];   // niveaux de l'arborescence où ce profil peut créer une DI
 const diAu=(niv)=>tabOk(1)&&niveauxDI.includes(niv);   // bouton « Créer une DI » des fiches : module DI requis (comme le clic droit de l'arborescence)   // Directeur UO / DG, responsable DG : consultation (le serveur refuse toute modification)
 const [tabRaw,setTabRaw]=useState(ACCUEIL);
 // visibilité d'un module dans le menu : la maintenance corrective regroupe les volets DI et OT ; les matériaux relèvent du volet Arborescence
 const voir=(i)=>i===ACCUEIL?true:i===1?(tabOk(1)||tabOk(2)):i===3?(tabOk(2)||tabOk(3)):tabOk(i);   // 3 = Préventif : regroupe « OT préventifs » (volet 2) et « Planning Préventif » (volet 3)   // matériaux : volet 8, indépendant de l'arborescence
 const tab=voir(tabRaw)?tabRaw:ACCUEIL;
 const [prevSub,setPrevSub]=useState("plan");   // sous-onglet du Préventif : "plan" (Planning Préventif, 1er) ou "ot" (OT préventifs, 2e)
  const setTab=(i,sub)=>{
   if(i===2){ if(voir(3)){setPrevSub("ot");setTabRaw(3);} return; }   // l'ancien onglet « Ordres de travail » vit maintenant dans Préventif
   if(i===3){ if(voir(3)){setPrevSub(sub||(tabOk(3)?"plan":"ot"));setTabRaw(3);} return; }
   if(voir(i))setTabRaw(i);
  };
  const sousOnglet=prevSub==="suivi"||prevSub==="histo"?prevSub:tabOk(2)&&tabOk(3)?prevSub:(tabOk(3)?"plan":"ot");
 // ouvre un OT dans le module qui le contient (OT préventifs : Gestion des OT ; correctifs : maintenance corrective)
 const ouvrirOT=(code)=>{const b=bts.find(x=>x.code===code); setTab(b&&estOTPreventif(b)?2:1); setBtDetail(code);};
 const mobile=()=>typeof window!=="undefined"&&window.innerWidth<768;
 const [sidebar,setSidebar]=useState(()=>!mobile());   // téléphone : menu fermé au démarrage
 const allerA=(i)=>{setTab(i); if(mobile()) setSidebar(false);};
 const [panneau,setPanneau]=useState(null);   // menu déroulant ouvert dans la barre du haut : "alertes" | "profil"
 // Une seule création à la fois : évite un double clic pendant que le serveur attribue le numéro
 const creating=useRef(false);
 const unSeul=(fn)=>async(...a)=>{ if(creating.current) return; creating.current=true; try{ return await fn(...a); } finally{ creating.current=false; } };
 const numeros=reserverNumeros;
 const [diModal,setDiModal]=useState(null);
 const [btModal,setBtModal]=useState(null);
 const [diDetail,setDiDetail]=useState(null);
 const [btDetail,setBtDetail]=useState(null);
 const [dsModal,setDsModal]=useState(null);
 const [brModal,setBrModal]=useState(false);
 const [pieceForm,setPieceForm]=useState(null);
 const [remplacement,setRemplacement]=useState(null);   // création d'un remplaçant en cours : { collection, ancien (code), obsolescence (brouillon de la déclaration) }
 const [achatModal,setAchatModal]=useState(null);
 const [dechargeModal,setDechargeModal]=useState(null);
 const [decharges,setDecharges,sDch]=useSynced("decharges");
 const [pieceModal,setPieceModal]=useState(null);
 const [equipModal,setEquipModal]=useState(null);
 const [equipDetail,setEquipDetail]=useState(null);
 const [assistant,setAssistant]=useState(false);   // panneau « Assistant GMAO »
 const [rapports,setRapports]=useSynced("rapports");
 const [sdf,setSdf]=useSynced("sdf");
 const [penalites,setPenalites]=useSynced("penalites");
 const [contrats,setContrats]=useSynced("contrats");
 const [cahiers,setCahiers]=useSynced("cahiers");
 const [chargesRAM,setChargesRAM]=useSynced("charge_ram");   // charge mensuelle du rapport d'activité (RAM), par unité et par mois
 // Unités de l'export « Par unité » : celles où l'utilisateur a le volet Indicateurs (une seule pour un agent d'unité ; toutes pour le super administrateur, les experts et le responsable DG)
 const unitesRHdroit=UNITS.filter(u=>(session.droits[u]?.volets||[]).includes(6));
 const unitesRH=sa?UNITS:(unitesRHdroit.length?unitesRHdroit:[unit]);
 const [parametresKpi,setParametresKpi]=useSynced("parametres_kpi");   // seuils des indicateurs / AMDEC (réglés par le super administrateur)
 const paramRec=parametresKpi.find(x=>x.code==="KPI")||null;
 useMemo(()=>{kpiParamsSet(paramRec?paramRec.valeurs:null);},[paramRec]);   // applique les seuils avant le rendu des écrans
 const saveParametres=(valeurs)=>setParametresKpi(l=>{const rec={code:"KPI",valeurs,modifiePar:user,modifieLe:new Date().toISOString()}; return l.some(x=>x.code==="KPI")?l.map(x=>x.code==="KPI"?rec:x):[...l,rec];});
 const unitesStock=listeUnitesStock(parametresKpi.find(x=>x.code===UNITES_STOCK_CODE));
 const saveUnitesStock=(unites)=>setParametresKpi(l=>{const rec={code:UNITES_STOCK_CODE,unites,complete:true,modifiePar:user,modifieLe:new Date().toISOString()}; return l.some(x=>x.code===UNITES_STOCK_CODE)?l.map(x=>x.code===UNITES_STOCK_CODE?rec:x):[...l,rec];});
 const [suivis,setSuivis]=useSynced("suivi_maintenance");   // traitement (statut + commentaire) des recommandations de la maintenance prédictive et de l'optimisation
 const saveSuivi=(rec)=>setSuivis(l=>l.some(x=>x.code===rec.code)?l.map(x=>x.code===rec.code?rec:x):[...l,rec]);
 const saveChargeRAM=(u,mois,valeur)=>{const code="RAM-"+String(u).replace(/[^A-Za-z0-9]/g,"")+"-"+mois;
  setChargesRAM(l=>{ if(!(Number(valeur)>0)) return l.filter(x=>x.code!==code);   // case vidée : la ligne est supprimée
   const rec={code,unit:u,mois,chargeRAM:Number(valeur),saisiPar:user,saisiLe:new Date().toISOString()};
   return l.some(x=>x.code===code)?l.map(x=>x.code===code?rec:x):[...l,rec]; });};
 const [demandes,setDemandes]=useSynced("demandes");   // demandes d'expertise / d'assistance (onglet Validation)
 const [rapportOuvert,setRapportOuvert]=useState(null);
 const [sdfOuvert,setSdfOuvert]=useState(null);
 // notifications du serveur (OT à clôturer, clôtures, reprises demandées par la DG) : relevées toutes les 30 s
 const [notifs,setNotifs]=useState({items:[],nonLues:0});
 useEffect(()=>{
  let vivant=true;
  const lire=async()=>{ if(!api.notifications||document.hidden) return; try{ const r=await api.notifications(); if(vivant) setNotifs(r); }catch{ /* hors ligne : prochain cycle */ } };
  lire(); const iv=setInterval(lire,30000);
  return ()=>{vivant=false;clearInterval(iv);};
 },[]);
 const lireNotif=async(n)=>{
  setPanneau(null);
  try{ await api.marquerLues({ids:[n.id]}); }catch{ /* sans gravité */ }
  setNotifs(s=>({items:s.items.map(x=>x.id===n.id?{...x,lu:true}:x),nonLues:Math.max(0,s.nonLues-(n.lu?0:1))}));
  if(n.unit&&unitsOk.includes(n.unit)) setUnit(n.unit);
  if(n.collection==="bts") ouvrirOT(n.recordId);
  else if(n.collection==="equipements"){const e=equipements.find(x=>x.code===n.recordId); if(e) setEquipDetail(e);}
  else if(n.collection==="planning") setTab(3,"plan");
  else if(n.collection==="arborescence") setTab(0);
  else if(n.collection==="rapports"){ setTab(RAPPORTS); setRapportOuvert(n.recordId); }
  else if(n.collection==="demandes") setTab(VALIDATION);
  else if(n.collection==="contrats") setTab(CONTRATS);
 };
 const toutLu=async()=>{ try{ await api.marquerLues({tout:true}); }catch{ /* sans gravité */ } setNotifs(s=>({items:s.items.map(x=>({...x,lu:true})),nonLues:0})); };
 const [sousEquipModal,setSousEquipModal]=useState(null);
 const [sousEquipDetail,setSousEquipDetail]=useState(null);
 const [sousSousModal,setSousSousModal]=useState(null);
 const [equipements,setEquipements,sEq]=useSynced("equipements");
 const [systemsList,setSystemsList,sSys]=useSynced("systemes",{defaults:SYSTEMS_SEED,sa:session.superAdmin});
 const [treeStruct,setTreeStruct,sTree]=useSynced("arborescence",{defaults:TREE_STRUCT_SEED,sa:session.superAdmin});
 const [systemModal,setSystemModal]=useState(null);
 const [subSystemModal,setSubSystemModal]=useState(null);
 const [mesureList,setMesureList,sMes]=useSynced("mesures");
 const [mesureModal,setMesureModal]=useState(null);
 const [ctrlList,setCtrlList,sCtrl]=useSynced("controles");
 const [organismes,setOrganismes,sOrg]=useSynced("organismes",{sa:session.superAdmin});
 const [orgModal,setOrgModal]=useState(null);
 const [prestataires,setPrestataires,sPre]=useSynced("prestataires");
 const [prestaModal,setPrestaModal]=useState(null);
 const [ctrlModal,setCtrlModal]=useState(null);
 const [motifModal,setMotifModal]=useState(null);

 const tagsSystemes=parametresKpi.find(x=>x.code===STRUCTURE_CODE)?.systemes||{};
 const majUnitesSysteme=(c,unites)=>setParametresKpi(l=>{const prec=l.find(x=>x.code===STRUCTURE_CODE); const rec={code:STRUCTURE_CODE,systemes:{...(prec?.systemes||{}),[c]:unites},modifiePar:user,modifieLe:new Date().toISOString()}; return prec?l.map(x=>x.code===STRUCTURE_CODE?rec:x):[...l,rec];});
 function saveSystem(f){
  if(f.mode==="add"){
   const c=(f.code||"").toUpperCase().trim(); if(!c) return;
   if(!systemsList.some(([x])=>x===c)){setSystemsList(s=>[...s,[c,f.nom||c]]); setTreeStruct(t=>({...t,[c]:[]}));}
   majUnitesSysteme(c,[...(tagsSystemes[c]||[]).filter(u=>u!==unit),unit]);
  } else {
   setSystemsList(s=>s.map(([c,n])=>c===f.code?[c,f.nom]:[c,n]));
  }
  setSystemModal(null);
 }
 function saveSubSystem(f){
  if(f.mode==="add"){
   const c=(f.code||"").toUpperCase().trim(); if(!c) return;
   setTreeStruct(t=>{const l=t[f.systemCode]||[];
    return {...t,[f.systemCode]:l.some(s=>s.code===c)?l.map(s=>s.code===c?{...s,unites:[...(s.unites||[]).filter(u=>u!==unit),unit]}:s):[...l,{code:c,sub:f.nom||c,unites:[unit]}]};});
  } else {
   setTreeStruct(t=>({...t,[f.systemCode]:t[f.systemCode].map(s=>s.code===f.code?{...s,sub:f.nom}:s)}));
  }
  setSubSystemModal(null);
 }

 function saveEquipement(payload){
  const donnees={...payload}; delete donnees.modele;   // le modèle copié (remplaçant) ne fait pas partie de la fiche enregistrée
  const nouveau=!equipements.some(e=>e.code===donnees.code);
  setEquipements(list=>{
   const exists=list.some(e=>e.code===donnees.code);
   if(exists) return list.map(e=>e.code===donnees.code?{...e,...donnees}:e);
   return [...list,{...donnees,sousEquip:[]}];
  });
  setEquipModal(null);
  if(nouveau&&remplacement&&remplacement.collection==="equipements"){   // équipement de remplacement créé : l'ancien devient obsolète, remplacé par le nouveau
   marquerObsolescenceEquip(remplacement.ancien,{...remplacement.obsolescence,remplacePar:donnees.code,remplaceParTexte:""});
   const ancien=equipements.find(e=>e.code===remplacement.ancien); setRemplacement(null); if(ancien) setEquipDetail(ancien);
  }
 }
 function saveSousEquipement(payload){
  const {parentCode,...se}=payload;
  setEquipements(list=>list.map(e=>{
   if(e.code!==parentCode) return e;
   const exists=(e.sousEquip||[]).some(x=>x.code===se.code);
   return appliquerSurEquipement(e,exists?{type:"modifier",noeud:se}:{type:"ajouter",parentCode:"",noeud:se});
  }));
  setSousEquipModal(null);
 }
 // nœud à partir du 2e niveau (sous-sous-équipement, niveau 6, 7… sans limite) : parent = payload.seCode (code du nœud parent)
 function saveSousSousEquip(payload){
  const {parentCode,seCode,...ss}=payload;
  setEquipements(list=>list.map(e=>{
   if(e.code!==parentCode) return e;
   const existe=!!trouverNoeud(e,ss.code);
   return appliquerSurEquipement(e,existe?{type:"modifier",noeud:ss}:{type:"ajouter",parentCode:seCode,noeud:ss});
  }));
  setSousSousModal(null);
  rouvrirParent(parentCode,seCode);
 }
 function removeSousSousEquip(parentCode,seCode,code){
  setEquipements(list=>list.map(e=>e.code!==parentCode?e:appliquerSurEquipement(e,{type:"retirer",code})));
  setSousSousModal(null);
  rouvrirParent(parentCode,seCode);
 }
 // après une création / suppression : retour à la fiche du parent (sous-équipement ou nœud plus profond)
 function rouvrirParent(eqCode,parentCode){
  const e=equipements.find(x=>x.code===eqCode); const r=e&&trouverNoeud(e,parentCode);
  if(r&&r.profondeur>1) setSousSousModal({mode:!arboModif?"voir":"edit",equip:{code:eqCode},chemin:[...r.ancetres],ss:r.noeud});
  else setSousEquipDetail({equip:{code:eqCode},se:{code:parentCode}});
 }
 function removeSousEquip(parentCode,code){
  setEquipements(list=>list.map(e=>e.code===parentCode?appliquerSurEquipement(e,{type:"retirer",code}):e));
 }

 // Premier certificat joint à la création d'une fiche : la fiche est d'abord envoyée au serveur, puis le certificat est enregistré
 // (état, prochaine échéance et historique sont alors calculés par le serveur). En cas d'échec la fiche reste créée : le certificat
 // peut être ajouté depuis l'historique de la fiche.
 async function enregistrerCertificatInitial(extra){
  const c=extra&&extra.certificat; if(!c) return;
  try{
   await flushAll();
   let derniere=null;
   for(let essai=0;essai<5;essai++){
    try{ await api.creerCertificat(c); derniere=null; break; }
    catch(e){ derniere=e; if(e.status!==404&&!e.network) break; await new Promise(r=>setTimeout(r,500)); await flushAll(); }
   }
   if(derniere) throw derniere;
   await refreshAll().catch(()=>{});
  }catch(e){
   window.dispatchEvent(new CustomEvent("gmao:error",{detail:"La fiche "+c.code+" est créée, mais son certificat n'a pas pu être enregistré ("+e.message+"). Ouvrez la fiche pour l'ajouter dans « Historique des contrôles et certificats »."}));
  }
 }

 function saveMesure(payload,extra){
  setMesureList(list=>{
   const exists=list.some(m=>m.code===payload.code);
   if(exists) return list.map(m=>m.code===payload.code?{...m,...payload}:m);
   return [...list,{...payload,unit}];      // appareil rattaché à l'unité affichée
  });
  setMesureModal(null);
  enregistrerCertificatInitial(extra);
 }

 function saveCtrl(payload,extra){
  setCtrlList(list=>{
   const exists=list.some(c=>c.code===payload.code);
   if(exists) return list.map(c=>c.code===payload.code?{...c,...payload}:c);
   return [...list,{...payload,unit}];      // contrôle rattaché à l'unité affichée
  });
  setCtrlModal(null);
  enregistrerCertificatInitial(extra);
 }

 function saveOrg(payload){
  setOrganismes(list=>list.some(o=>o.code===payload.code)?list.map(o=>o.code===payload.code?{...o,...payload}:o):[...list,{...payload,unit}]);   // organisme rattaché à l'unité affichée
  setOrgModal(null);
 }
 function savePresta(f){
  if(f.mode==="edit") setPrestataires(l=>l.map(x=>x.mat===f.data.mat?{...x,...f.data}:x));   // garde l'unité de rattachement
  else setPrestataires(l=>[...l,{...f.data,unit}]);                                            // prestataire rattaché à l'unité affichée
  setPrestaModal(null);
 }

 // Une DS est « ouverte » tant que sa sortie magasin n'est pas traitée (ni annulée) : l'OT lié reste « En attente pièce »
 const dsOuvertesDe=(btCode,sauf)=>dss.filter(d=>d.bt===btCode&&d.code!==sauf&&!DS_CLOSES.includes(d.etat));
 const debloquerOT=(btCode,sauf)=>{ if(btCode && dsOuvertesDe(btCode,sauf).length===0) setBts(b=>b.map(x=>x.code===btCode&&x.etat==="En attente pièce"?{...x,etat:"En cours"}:x)); };
 function annulerDS(dsCode,motif){
  const dsx=dss.find(x=>x.code===dsCode);
  setDss(d=>d.map(x=>x.code===dsCode?{...x,etat:"Annulé",motif:motif||"Non précisé"}:x));
  if(dsx) debloquerOT(dsx.bt,dsCode);
  setMotifModal(null);
 }

 const [dis,setDis,sDis]=useSynced("dis",{meta:(d)=>{const E=REG.equipements?REG.equipements.current:[];return {unit:kpiUnitOf(d.eq,E),system:kpiEqInfo(d.eq,E).system};}});

 const [pieces,setPieces,sPie]=useSynced("pieces");

 const [bts,setBts,sBts]=useSynced("bts",{meta:(d)=>{const E=REG.equipements?REG.equipements.current:[];return {unit:kpiUnitOf(d.eq,E),system:kpiEqInfo(d.eq,E).system};}});

 const [dss,setDss,sDss]=useSynced("dss");
 const [bsList,setBsList,sBs]=useSynced("bs");
 const [brs,setBrs,sBrs]=useSynced("brs");
 // Magasin PAR UNITÉ : articles, DS, BS, BR et décharges appartiennent à une unité ; chaque écran (et chaque export)
 // ne montre que ceux de l'unité affichée — le gestionnaire de stock d'une unité ne voit que son magasin.
 const deLUnite=(l)=>l.filter(x=>x.unit===unit);
 const piecesDe=(u)=>pieces.filter(p=>p.unit===u);
 const piecesU=deLUnite(pieces), dssU=deLUnite(dss), bsU=deLUnite(bsList), brsU=deLUnite(brs), dechargesU=deLUnite(decharges);
 const uniteDeOT=(code)=>{const b=bts.find(x=>x.code===code); return b?kpiUnitOf(b.eq,equipements):unit;};

 const [planModal,setPlanModal]=useState(null);
 const [planning,setPlanning,sPla]=useSynced("planning");
 const [compteursEq,setCompteursEq,sCpt]=useSynced("compteurs_eq");   // compteurs d'équipement (km, heures…)

 const [interModal,setInterModal]=useState(null);
 const [inter,setInter,sInt]=useSynced("intervenants");
 const interUnite=inter.filter(i=>!i.unit||i.unit===unit);   // intervenants rattachés à l'unité affichée (+ anciens sans unité)
 const prestaUnite=prestataires.filter(i=>!i.unit||i.unit===unit);   // prestataires rattachés à l'unité affichée (+ anciens sans unité)
 const interAll=[...interUnite,...prestaUnite]; // internes + prestataires externes (ces derniers ne sont proposés que sur leurs équipements)

 // DS créée par le Technicien/Chargé depuis un OT (ou seule) ; état initial "Transmis au Magasinier"
 // sauf rupture de stock -> "En attente pièce" (et l'OT lié passe alors aussi "En attente pièce")
 async function addDS(f){
  let lignes;
  // la DS appartient à l'unité de l'OT (sinon de l'équipement) et ne peut demander que des articles de ce magasin
  const u=f.bt?uniteDeOT(f.bt):(f.eq?kpiUnitOf(f.eq,equipements):unit);
  const mag=piecesDe(u);
  try{ lignes=construireLignes(f.lignes||[{piece:f.piece,qte:f.qte}],mag); }catch(e){ setSyncErr(e.message+" (magasin de "+u+")"); return; }
  const nums=await numeros("dss",{unit:u}); if(!nums) return;
  const dsCode=nums[0];
  const ds={code:dsCode,unit:u,eq:f.eq,nom:f.nom,designation:f.designation,lignes,bt:f.bt||null,etat:etatSelonStock(lignes,mag)};
  setDss(d=>[ds,...d]);
  // toute DS rattachée à un OT le met « En attente pièce » jusqu'au traitement du BS par le magasin
  if(f.bt) setBts(bs=>bs.map(b=>b.code===f.bt&&b.etat!=="Clôturé"?{...b,etat:"En attente pièce"}:b));
  setDsModal(null);
 }

 // Retrait d'une pièce d'une DS pas encore servie ; la dernière pièce retirée annule la DS
 function retirerLigneDS(dsCode,index){
  const ds=dss.find(d=>d.code===dsCode); if(!ds) return;
  const l=lignesDS(ds)[index]; if(!l) return;
  if(!window.confirm("Retirer « "+(l.pieceNom||l.piece)+" × "+l.qte+" » de la DS "+dsCode+" ?")) return;
  let maj;
  try{ maj=retirerLigneDS_(ds,index,pieces); }catch(e){ setSyncErr(e.message); return; }
  if(maj===null){ annulerDS(dsCode,"Toutes les pièces ont été retirées"); return; }
  setDss(d=>d.map(x=>x.code===dsCode?maj:x));
 }

 // Le magasinier génère le BS à partir d'une DS "Transmis au Magasinier"
 async function genererBS(dsCode){
  const ds=dss.find(d=>d.code===dsCode);
  if(!ds || !DS_MODIFIABLES.includes(ds.etat)) return;
  const lignes=lignesDS(ds);
  const manque=lignesEnRupture(lignes,pieces);
  if(manque.length){
   if(ds.etat!=="En attente pièce") setDss(d=>d.map(x=>x.code===dsCode?{...x,etat:"En attente pièce"}:x));
   alert("Stock insuffisant pour générer le BS : "+manque.map(l=>l.pieceNom||l.piece).join(", ")+"."); return;
  }
  const nums=await numeros("bs",{unit:ds.unit}); if(!nums) return;
  const bsCode=nums[0];
  setBsList(b=>[{code:bsCode,unit:ds.unit,ds:dsCode,lignes,etat:"À traiter"},...b]);
  setDss(d=>d.map(x=>x.code===dsCode?{...x,etat:"BS généré",bs:bsCode}:x));
 }

 // Traitement du BS par le Magasinier : décrémente le stock de chaque pièce, clôt le BS et la DS liée, débloque l'OT associé
 function traiterBS(bsCode){
  const bs=bsList.find(x=>x.code===bsCode); if(!bs) return;
  const lignes=lignesDS(bs);
  const jour=new Date().toISOString().slice(0,10);
  setPieces(ps=>ps.map(p=>{
   const ls=lignes.filter(l=>l.piece===p.code); if(!ls.length) return p;
   const qte=ls.reduce((s,l)=>s+l.qte,0);
   return {...p,stock:Math.max(p.stock-qte,0),mouvements:[...(p.mouvements||[]),{date:jour,qte,type:"Sortie",ref:bs.code}]};
  }));
  setBsList(b=>b.map(x=>x.code===bsCode?{...x,etat:"Traité"}:x));
  const ds=dss.find(d=>d.code===bs.ds);
  if(ds){
   setDss(d=>d.map(x=>x.code===ds.code?{...x,etat:"Traité"}:x));
   debloquerOT(ds.bt,ds.code);   // l'OT ne repasse « En cours » que si toutes ses DS sont traitées
  }
 }

 // Bon de Retour : réintègre une pièce non utilisée en stock
 async function addBR(f){
  const piece=pieces.find(p=>p.code===f.piece);
  if(!piece) return;
  const nums=await numeros("brs",{unit:piece.unit}); if(!nums) return;
  const brCode=nums[0];
  setBrs(b=>[{code:brCode,unit:piece.unit,piece:piece.code,pieceNom:piece.nom,qte:f.qte,prix:piece.prix},...b]);
  setPieces(ps=>ps.map(p=>p.code===piece.code?{...p,stock:p.stock+f.qte,mouvements:[...(p.mouvements||[]),{date:new Date().toISOString().slice(0,10),qte:f.qte,type:"Retour",ref:brCode}]}:p));
  setBrModal(false);
 }

 // L'OT est saisi par un autre intervenant (compte-rendu, temps, matières) puis clôturé.
 const [justifPlan,setJustifPlan]=useState(null);
 // applique un changement à un plan après justificatif : le rapport est d'abord déposé, puis l'historique complété
  const reglesRapport={...RAPPORT_DEFAUT,...parametresKpi.find(x=>x.code===RAPPORTS_CODE)?.oblig};
 const saveReglesRapport=(oblig)=>setParametresKpi(l=>{const rec={code:RAPPORTS_CODE,oblig,modifiePar:user,modifieLe:new Date().toISOString()}; return l.some(x=>x.code===RAPPORTS_CODE)?l.map(x=>x.code===RAPPORTS_CODE?rec:x):[...l,rec];});
 async function joindreRapport(code,le,fichier){
  const joint=await api.uploadFile("planning",code,fichier,fichier.name);
  setPlanning(l=>l.map(x=>x.code===code?{...x,historique:joindreAHistorique(x,le,{id:joint.id,name:fichier.name},user)}:x));
 }
 function demanderJustif(plan,{action,titre,detail=[],dateProposee,changement}){
  setJustifPlan({titre,detail,fichierObligatoire:reglesRapport[action],dateProposee,onValider:async({motif,fichier,date})=>{
   const joint=fichier?await api.uploadFile("planning",plan.code,fichier,fichier.name):null;
   const le=new Date().toISOString();
   setPlanning(l=>l.map(x=>x.code===plan.code?{...x,...changement({motif,date,le}),historique:ajouterHistorique(x,{action,motif,par:user,detail,fichier:joint&&{id:joint.id||joint.file?.id,name:fichier.name}},le)}:x));
   setJustifPlan(null); setPlanModal(null);
  }});
 }
 // le plan doit exister sur le serveur avant de recevoir sa pièce jointe
 async function envoyerRapportCreation(code,le,fichier){
  try{
   await flushAll();
   let joint=null;
   for(let essai=0;!joint;essai++){
    try{ joint=await api.uploadFile("planning",code,fichier,fichier.name); }
    catch(e){ if(essai>=4||(e.status!==404&&!e.network)) throw e; await new Promise(r=>setTimeout(r,500)); await flushAll(); }
   }
   setPlanning(l=>l.map(x=>x.code===code?{...x,historique:joindreAHistorique(x,le,{id:joint.id||joint.file?.id,name:fichier.name},user)}:x));
  }catch(e){
   window.dispatchEvent(new CustomEvent("gmao:error",{detail:"Le plan "+code+" est créé, mais son rapport n'a pas été joint ("+e.message+"). Joignez-le dans « Suivi des changements »."}));
  }
 }
 function remplacerIntervenant(code,ancien,nom){
  const p=interAll.find(i=>i.nom===nom); if(!p) return;
  setBts(l=>l.map(x=>x.code===code?remplacerDansOT(x,ancien,p):x));
  setNotice(code+" : "+ancien+" remplacé par "+nom+"."); setTimeout(()=>setNotice(null),9000);
 }
 async function savePlan(f){
  if(f.mode==="edit"){
   const avant=planning.find(x=>x.code===f.data.code); const {details,supprimees}=changementsPlan(avant,{...avant,...f.data});
   if(details.length){ demanderJustif(avant,{action:supprimees.length?"Suppression de tâche":"Modification",titre:"Justifier la modification — "+avant.code,detail:details,changement:()=>f.data}); return; }
   setPlanning(l=>l.map(x=>x.code===f.data.code?{...x,...f.data}:x));
  }
  else {
   // création : justificatif obligatoire et rapport demandés avant d'enregistrer le plan
   setJustifPlan({titre:"Justifier la création du plan — "+(f.data.nom||f.data.eq),detail:[],fichierObligatoire:reglesRapport["Ajout"],onValider:async({motif,fichier})=>{
    const nums=await numeros("planning",{unit}); if(!nums) return;
    const code=nums[0], le=new Date().toISOString();
    setPlanning(l=>[...l,{...f.data,code,unit,dernier:"",historique:ajouterHistorique({},{action:"Ajout",motif,par:user},le)}]);
    setJustifPlan(null); setPlanModal(null);
    if(fichier) await envoyerRapportCreation(code,le,fichier);
   }});
   return;
  }
  setPlanModal(null);
 }

 function saveCompteur(c){ setCompteursEq(l=>l.some(x=>x.code===c.code)?l.map(x=>x.code===c.code?c:x):[...l,c]); }

 // Déclenchement manuel d'un plan : génère un OT préventif « En cours » avec la liste des tâches du plan
async function declencherPlan(pl){
  if(pl.suspendu){ setNotice(pl.code+" est désactivé temporairement : réactivez-le avant de le déclencher."); setTimeout(()=>setNotice(null),9000); return; }
  if(bts.some(b=>b.plan===pl.code && b.etat!=="Clôturé")) return;
  const abs=planAbsorbant(pl,planning);
  if(abs){ setNotice(pl.code+" ("+pl.periode+") est incluse dans la visite "+abs.code+" ("+abs.periode+") prévue le même mois sur cet équipement : pas d'OT séparé (ce serait un doublon)."); setTimeout(()=>setNotice(null),9000); return; }
  const nums=await numeros("bts",{unit:pl.unit||unit,variant:"prev"}); if(!nums) return;
  const code=nums[0];
  const dateGeneration=new Date().toISOString().slice(0,16).replace("T"," ");
  setBts(bs=>[buildBTPrev(pl,code,dateGeneration),...bs]);
  setPlanning(l=>l.map(x=>x.code===pl.code?{...x,dernier:todayStr()}:x));
 }

 // Déclenche en une fois toutes les visites prévues sur la plage choisie : un OT par échéance qui n'en a pas encore
 async function declencherLot(codesPlan,deb,fin){
  const dateGeneration=new Date().toISOString().slice(0,16).replace("T"," ");
  const visites=codesPlan.flatMap(c=>{const pl=planning.find(x=>x.code===c); return pl?datesADeclencher(pl,planning,bts,deb,fin).map(date=>({pl,date})):[];});
  if(!visites.length) return;
  // numéros d'OT préventifs réservés auprès du serveur (par unité)
  const parUnite={};
  visites.forEach(v=>{const u=v.pl.unit||unit; (parUnite[u]=parUnite[u]||[]).push(v);});
  for(const u of Object.keys(parUnite)){
   const nums=await numeros("bts",{unit:u,variant:"prev",count:parUnite[u].length}); if(!nums) return;
   parUnite[u].forEach((v,k)=>{v.code=nums[k];});
  }
  const nouveaux=visites.map(v=>buildBTPrev({...v.pl,date:v.date},v.code,dateGeneration));
  setBts(bs=>[...nouveaux,...bs]);
  const faits=new Set(visites.map(v=>v.pl.code));
  setPlanning(l=>l.map(x=>faits.has(x.code)?{...x,dernier:todayStr()}:x));
 }

const [notice,setNotice]=useState(null);
 // Lien d'un QR code, une seule fois :
 //  ?eq=CODE    nœud de l'arborescence (système … sous-sous-équipement) : ouvre la déclaration d'une DI sur ce nœud
 //  ?piece=CODE article du stock : ouvre sa fiche        ?mat=CODE  appareil de mesure / contrôle : ouvre sa fiche
 const lienEq=useRef(typeof window!=="undefined"?cibleDepuisAdresse(window.location.search):null);
 useEffect(()=>{
  const cible=lienEq.current; if(!cible) return;
  const pret=cible.type==="eq"?sEq==="ready":cible.type==="piece"?sPie==="ready":(sMes==="ready"&&sCtrl==="ready"&&sEq==="ready");
  if(!pret) return;
  lienEq.current=null;
  try{ window.history.replaceState(null,"",window.location.pathname); }catch{ /* adresse non modifiable : sans importance */ }
  const avis=(t)=>{setNotice(t); setTimeout(()=>setNotice(null),9000);};
  const {type,code}=cible;
  if(type==="piece"){
   const pc=pieces.find(x=>x.code===code);
   if(!pc) return avis("QR code : article « "+code+" » introuvable.");
   if(!sa && !((session.droits[pc.unit]||{}).volets||[]).includes(4)) return avis("QR code "+code+" : vous n'avez pas accès au magasin de "+(pc.unit||"cette unité")+".");
   if(pc.unit && pc.unit!==unit) setUnit(pc.unit);
   setTab(4); setPieceModal(pc); return;
  }
  if(type==="mat"){
   const m=mesureList.find(x=>x.code===code), c=!m&&ctrlList.find(x=>x.code===code);
   if(!m&&!c) return avis("QR code : matériel « "+code+" » introuvable.");
   if(!tabOk(MATERIAUX)) return avis("QR code "+code+" : vous n'avez pas accès au module Matériaux.");
   setTab(MATERIAUX); if(m) setMesureModal({mode:"edit",item:m}); else setCtrlModal({mode:"edit",item:c}); return;
  }
  // nœud de l'arborescence : on le cherche dans toutes les unités accessibles
  let noeud=null, unite=null;
  for(const u of Object.keys(UNIT_ABBR)){
   const n=noeudsSelectionnables({equipements:equipements.filter(e=>e.unit===u),systemsList,treeStruct,unit:u}).find(x=>x.code===code);
   if(n){noeud=n;unite=u;break;}
  }
  if(!noeud||!(sa||sysOk(noeud.sys))) return avis("QR code : nœud « "+code+" » introuvable ou hors de vos droits d'accès.");
  if(!sa && !((session.droits[unite]||{}).volets||[]).includes(1)) return avis("QR code "+code+" : vous n'avez pas le droit de créer une demande d'intervention pour cette unité.");
  const e=equipements.find(x=>x.code===noeud.eq);
  const prefill=noeud.niveau==="systeme"||noeud.niveau==="sousSysteme"?{eq:noeud.code,nom:noeud.nom,niveau:noeud.niveau}
   :{eq:e.code,nom:noeud.noeud?nomComposeNoeud(e,noeud.noeud):e.nom,...(noeud.noeud?champsNoeud(e,noeud.noeud):{}),niveau:noeud.niveau};
  setUnit(unite); setTab(1); setDiModal({prefill});
 },[sEq,sPie,sMes,sCtrl,equipements,pieces,mesureList,ctrlList]);  // eslint-disable-line
 const [syncErr,setSyncErr]=useState(null);
 useEffect(()=>{let t;const h=(e)=>{setSyncErr(e.detail);clearTimeout(t);t=setTimeout(()=>setSyncErr(null),10000);};window.addEventListener("gmao:error",h);return()=>{window.removeEventListener("gmao:error",h);clearTimeout(t);};},[]);
 const [feries,setFeries,sFer]=useSynced("feries",{defaults:FERIES_DEFAUT,sa:session.superAdmin});
 setFeries(feries); // les helpers (calendrier, formulaires) lisent la liste courante
 // Alertes : intervenants assignés (plans / OT ouverts) alors qu'ils sont en congé → à remplacer
 const [alertesMasquees,setAlertesMasquees]=useState("");
 const alertesConge=(()=>{
  const out=[], auj=todayStr(), lim=addMonths(new Date(),12); const fin12=fmtD(lim);
  planning.filter(x=>x.unit===unit&&!x.termine).forEach(pl=>{
   const ds=datesPlanDansPlage(pl,auj,fin12);
   (pl.assignes||[]).forEach(n=>{
    const t=interAll.find(i=>i.nom===n); const hit=ds.filter(d=>congeAt(t,d));
    if(hit.length) out.push({key:"P|"+pl.code+"|"+n+"|"+hit[0],kind:"plan",code:pl.code,label:pl.code+" — "+pl.nom,nom:n,dates:hit,c:congeAt(t,hit[0])});
   });
  });
  bts.filter(b=>b.etat!=="Clôturé").forEach(b=>{
   const d=(b.echeance&&b.echeance>auj)?b.echeance:auj;
   (b.assignes||[]).forEach(n=>{
    const t=interAll.find(i=>i.nom===n); const c=congeAt(t,d);
    if(c) out.push({key:"B|"+b.code+"|"+n+"|"+d,kind:"bt",code:b.code,label:b.code+" — "+b.nom,nom:n,dates:[d],c});
   });
  });
  return out;
 })();
 const alertesVisibles=alertesConge.filter(a=>alertesMasquees.indexOf(a.key)<0);
 // Tâche « Non OK » sur un OT préventif : une DI corrective n'est créée que si l'intervenant le décide (Non OK ≠ forcément une panne : ex. manque de pièce de rechange)
 async function genererDIsDefauts(bt,taches){
  const now=new Date().toISOString().slice(0,16).replace("T"," ");
  const eqObj=equipements.find(e=>e.code===bt.eq)||{};
  const aCreer=taches.filter(t=>tRes(t)==="NOK" && !t.di && t.creerDI===true);
  let codes=[];
  if(aCreer.length){ codes=await numeros("dis",{unit:kpiUnitOf(bt.eq,equipements),count:aCreer.length}); if(!codes) return null; }
  let k=0;
  const nouvelles=[];
  const out=taches.map(t=>{
   if(tRes(t)==="NOK" && !t.di && t.creerDI===true){
    const code=codes[k++];
    nouvelles.push({code,eq:bt.eq,nom:bt.nom,designation:"Défaut constaté lors de l'OT préventif "+bt.code+" — Tâche : "+t.lib+" — "+(t.com||""),emplacement:eqObj.emplacement||"",dateEvt:now,dateCreation:now,perturb:false,demandeur:bt.assigne||"Maintenance",typeMaintenance:"Corrective",sousType:"Curative",etat:"À Transmettre",btOrigine:bt.code});
    return {...t,di:code};
   }
   return t;
  });
  if(nouvelles.length){
   setDis(ds=>[...nouvelles,...ds]);
   setNotice(nouvelles.length+" DI corrective(s) créée(s) depuis "+bt.code+" : "+nouvelles.map(d=>d.code).join(", "));
   setTimeout(()=>setNotice(null),7000);
  }
  return out;
 }
 async function saveBT(code,data){
  const btx=bts.find(b=>b.code===code); if(data&&data.taches&&btx){ const t=await genererDIsDefauts(btx,data.taches); if(!t) return; data={...data,taches:t}; }
  setBts(bs=>bs.map(b=>b.code===code?{...b,...data}:b));
  setBtDetail(null);
 }
 // Justification d'un OT non réalisé (sur l'OT, ou sur le plan quand la visite n'a pas d'OT) ; l'historique est conservé
 const peutJustif=(categorie)=>droitJustifier(catalogue()[nomProfil(session.role)],!!sa,categorie);
 // validation d'une justification par un responsable : rien d'autre ne change
 function validerJustif(ligne,validation){
  if(ligne.ot) setBts(bs=>bs.map(b=>b.code===ligne.ot?{...b,justif:{...b.justif,validation}}:b));
  else setPlanning(l=>l.map(p=>p.code===ligne.plan?{...p,justifs:{...p.justifs,[ligne.echeance]:{...p.justifs[ligne.echeance],validation}}}:p));
 }
 function justifier(ligne,j){
  const neuve=(avant)=>{const e={...j,par:user,le:new Date().toISOString()}; return {...e,historique:[...((avant&&avant.historique)||[]),...(avant?[{cause:avant.cause,...(avant.causeAutre?{causeAutre:avant.causeAutre}:{}),com:avant.com,par:avant.par,le:avant.le}]:[])]};};
  if(ligne.ot) setBts(bs=>bs.map(b=>b.code===ligne.ot?{...b,justif:neuve(b.justif)}:b));
  else setPlanning(l=>l.map(p=>p.code===ligne.plan?{...p,justifs:{...(p.justifs||{}),[ligne.echeance]:neuve((p.justifs||{})[ligne.echeance])}}:p));
 }
 // Une tâche « Non OK » dont le problème est réglé repasse « OK » avec une 2e justification (OT en cours ou clôturé ; le serveur contrôle le profil)
 function regulariserTache(code,i,com){
  const regul={com,par:user,le:new Date().toISOString().slice(0,16).replace("T"," ")};
  setBts(bs=>bs.map(b=>b.code===code?{...b,taches:(b.taches||[]).map((t,j)=>j===i&&tRes(t)==="NOK"?{...t,regul}:t)}:b));
  return regul;
 }
 // Technicien : « Terminer la saisie » -> OT « À clôturer » ; le serveur prévient le chargé et le responsable du système
 function terminerSaisie(code,data){
  setBts(bs=>bs.map(b=>b.code===code?{...b,...(data||{}),etat:"À clôturer",saisieTerminee:{par:user,le:new Date().toISOString().slice(0,16).replace("T"," ")}}:b));
  setBtDetail(null);
 }
 async function cloturerBT(code,data){
  { const b0=bts.find(b=>b.code===code); const blocage=motifBlocageCloture((data&&data.pieces)||(b0&&b0.pieces)||[],pieces,dss.filter(d=>d.bt===code)); if(blocage){ setSyncErr("Clôture impossible : "+blocage); return; } }
  const bloquantes=dsOuvertesDe(code);
  if(bloquantes.length){ setBts(b=>b.map(x=>x.code===code&&x.etat!=="Clôturé"?{...x,etat:"En attente pièce"}:x)); setSyncErr("Clôture impossible : DS non traitée(s) par le magasin ("+bloquantes.map(d=>d.code).join(", ")+"). L'OT reste en attente de pièce."); return; }
  const btx=bts.find(b=>b.code===code); if(data&&data.taches&&btx){ const t=await genererDIsDefauts(btx,data.taches); if(!t) return; data={...data,taches:t}; }
  setBts(bs=>bs.map(b=>b.code===code?{...b,...(data||{}),etat:"Clôturé",dateCloture:new Date().toISOString().slice(0,16).replace("T"," ")}:b));
  const bt=bts.find(b=>b.code===code);
  if(bt && bt.di) setDis(ds=>ds.map(d=>d.code===bt.di?{...d,etat:"Traité"}:d));
  // plan au compteur : le relevé saisi à la clôture est enregistré et remet le cycle du plan à zéro
  let cumulCpt=null;
  const plx=bt&&bt.plan?planning.find(x=>x.code===bt.plan):null;
  if(plx && isCompteurPlan(plx)){
   const c=compteursEq.find(x=>x.code===plx.compteur);
   if(c && data && data.releveCompteur!==undefined && String(data.releveCompteur).trim()!==""){ const c2=ajouterReleve(c,{date:todayStr(),valeur:data.releveCompteur,par:user}); saveCompteur(c2); cumulCpt=dernier(c2).cumul; }
   else if(c && dernier(c)) cumulCpt=dernier(c).cumul;
  }
  if(bt && bt.plan) setPlanning(l=>absorberALaCloture(l.map(x=>{
   if(x.code!==bt.plan) return x;
   if(isCompteurPlan(x)) return {...x,valeurDernier:cumulCpt??x.valeurDernier,dernier:todayStr()};
   const suite=echeanceApresCloture(x,bts,code);   // OT générés d'avance : le plan suit la plus ancienne visite restante
   if(suite) return {...x,...suite,dernier:todayStr()};
   if(isPeriodePlan(x)){
    const nxt=occurrencesPlan(x).find(d=>d>x.date&&d>=todayStr());
    return noterSautees(x,nxt?{...x,date:nxt,dernier:todayStr()}:{...x,dernier:todayStr(),termine:true},l,code);
   }
   return noterSautees(x,{...x,date:prochaineEcheance(x.date,x.periode),dernier:todayStr()},l,code);
  }),bt.plan,plx&&plx.date,todayStr(),bts.filter(b=>b.plan&&b.etat!=="Clôturé"&&b.code!==code).map(b=>b.plan)));   // les visites plus courtes englobées passent à leur échéance suivante
  setBtDetail(null);
 }


 // Nouvel achat d'une pièce / d'un consommable / d'un outillage déjà existant : entrée en stock + mouvement
 function addAchat(f){
  setPieces(ps=>ps.map(p=>p.code===f.piece?{...p,stock:p.stock+f.qte,prix:f.prix>0?f.prix:p.prix,mouvements:[...(p.mouvements||[]),{date:f.date,qte:f.qte,type:"Achat",ref:f.ref||""}]}:p));
  setAchatModal(null);
 }

 // Outillage et consommables sortent par décharge (pas de DS) : sortie de stock immédiate + mouvement
 async function addDecharge(f){
  const piece=pieces.find(p=>p.code===f.piece);
  if(!piece) return;
  const nums=await numeros("decharges",{unit:piece.unit}); if(!nums) return;
  const code=nums[0];
  setDecharges(d=>[{code,unit:piece.unit,piece:piece.code,pieceNom:piece.nom,categorie:piece.categorie,qte:f.qte,prix:piece.prix,recu:f.recu,bt:f.bt||null,date:f.date},...d]);
  setPieces(ps=>ps.map(p=>p.code===piece.code?{...p,stock:p.stock-f.qte,mouvements:[...(p.mouvements||[]),{date:f.date,qte:f.qte,type:"Décharge",ref:code,detail:f.recu}]}:p));
  setDechargeModal(null);
 }

 function saveInter(f){
  if(f.mode==="edit") setInter(l=>l.map(x=>x.mat===f.data.mat?{...x,...f.data}:x));   // garde l'unité de rattachement
  else setInter(l=>[...l,{...f.data,unit}]);                                          // intervenant rattaché à l'unité affichée
  setInterModal(null);
 }

 // déclaration d'obsolescence (pièce ou équipement) : enregistrée dans la fiche, avec l'auteur et la date
 const marquerObsolescence=(code,o)=>setPieces(ps=>ps.map(x=>x.code===code?{...x,obsolescence:o&&{...o,declarePar:user,declareLe:new Date().toISOString()}}:x));
 // obsolescence d'un nœud de l'arborescence (sous-équipement ou niveau plus profond) : champ du nœud, dans la fiche de l'équipement
const marquerObsolescenceNoeud=(eqCode,noeudCode,o)=>setEquipements(l=>l.map(e=>e.code!==eqCode?e:appliquerSurEquipement(e,{type:"modifier",noeud:{code:noeudCode,obsolescence:o&&{...o,declarePar:user,declareLe:new Date().toISOString()}}})));
 // « appliquer la fiche technique à tous les sous-nœuds » : case à cocher, champ `ficheHeritee` de l'équipement ou du nœud
 const partagerFicheEquip=(code,v)=>setEquipements(l=>l.map(e=>e.code===code?{...e,ficheHeritee:!!v}:e));
 const partagerFicheNoeud=(eqCode,noeudCode,v)=>setEquipements(l=>l.map(e=>e.code!==eqCode?e:appliquerSurEquipement(e,{type:"modifier",noeud:{code:noeudCode,ficheHeritee:!!v}})));
 const marquerObsolescenceEquip=(code,o)=>setEquipements(l=>l.map(e=>e.code===code?{...e,obsolescence:o&&{...o,declarePar:user,declareLe:new Date().toISOString()}}:e));
 async function savePiece(f){
  if(f.mode==="edit"){
   setPieces(ps=>ps.map(x=>x.code===f.code?{...x,...f.data}:x));
  } else {
   const variant={"Pièce":"P","Outillage":"O","Consommable":"C"}[f.data.categorie];
   const nums=await numeros("pieces",{variant,unit}); if(!nums) return;   // article créé dans le magasin de l'unité affichée
   const code=nums[0];
   const today=new Date().toISOString().slice(0,10);
   setPieces(ps=>[...ps,{...f.data,code,unit,mouvements:f.data.stock>0?[{date:today,qte:f.data.stock,type:"Achat"}]:[]}]);
   if(remplacement&&remplacement.collection==="pieces"){   // pièce de remplacement créée : l'ancienne devient obsolète, remplacée par la nouvelle
    marquerObsolescence(remplacement.ancien,{...remplacement.obsolescence,remplacePar:code,remplaceParTexte:""});
    const ancienne=pieces.find(x=>x.code===remplacement.ancien); setRemplacement(null); setPieceForm(null); if(ancienne) setPieceModal(ancienne); return;   // on rouvre l'ancienne fiche pour y joindre le rapport et la nouvelle fiche technique
   }
  }
  setPieceForm(null);
 }

 async function addDI(f){
  const nums=await numeros("dis",{unit:kpiUnitOf(f.eq,equipements)}); if(!nums) return;
  setDis(ds=>[{code:nums[0],eq:f.eq,nom:f.nom,se:f.se||"",ss:f.ss||"",designation:f.designation,emplacement:f.emplacement,dateEvt:f.dateEvt,dateCreation:f.dateCreation,perturb:f.perturb==="Oui",demandeur:f.demandeur,typeMaintenance:f.typeMaintenance,sousType:f.typeMaintenance==="Corrective"?f.sousType:"",niveau:f.niveau||"equipement",etat:"À Transmettre"},...ds]);
  setDiModal(null);
 }

 // L'OT est une entité indépendante générée par le service Maintenance :
 // soit à partir d'une DI existante (Corrective, et la DI passe alors à "Transmis"),
 // soit directement par la maintenance sans DI (ex: Préventif).
 async function addBT(f){
  const nums=await numeros("bts",{unit:kpiUnitOf(f.eq,equipements)}); if(!nums) return;
  const code=nums[0];
  const dateGeneration=new Date().toISOString().slice(0,16).replace("T"," ");
  const intervenants=(f.assignes||[]).map(nom=>{const t=interAll.find(i=>i.nom===nom);return {nom,fonction:t?t.poste:"",taux:t?t.taux:0,temps:0};});
  setBts(bs=>[{code,di:f.di||null,eq:f.eq,nom:f.nom,type:f.type||(f.di?"Corrective — Curative":"Préventive"),consigne:f.consigne||"-",horaire:f.horaire||"Jour",consignation:f.consignation||"Non",exc:!!f.exc,motifExc:f.exc?(f.motifExc||""):"",assigne:(f.assignes||[]).join(", "),assignes:f.assignes||[],dateGeneration,echeance:f.echeance||todayStr(),
   detection:0,gravite:0,dureeIntervention:0,tempsLogistique:0,panne:"-",cause:"-",effet:"-",intervenants,pieces:f.pieces||[],outillage:f.outillage||[],consommables:f.consommables||[],etat:"En cours"},...bs]);
  if(f.di) setDis(ds=>ds.map(d=>d.code===f.di?{...d,etat:"Transmis"}:d));
  setBtModal(null);
  setDiDetail(null);
 }

 /* ===== Suppressions : refusées (avec la raison) tant que l'élément est utilisé ailleurs ; suppression logique côté serveur ===== */
 const nb=(n,mot)=>n+" "+mot+(n>1?"s":"");
 const raisons=(l)=>{const t=l.filter(Boolean);return t.length?t.join(", ")+".":null;};
 const OUVERT=(b)=>b.etat!=="Clôturé"&&b.etat!=="Annulé";
 const blocage={
  equipement:(code)=>{const d=dis.filter(x=>x.eq===code).length,o=bts.filter(x=>x.eq===code).length,p=planning.filter(x=>x.eq===code).length,c=compteursEq.filter(x=>x.eq===code).length;
   return raisons([d&&"utilisé par "+nb(d,"DI"),o&&nb(o,"OT"),p&&nb(p,"plan")+" préventif(s)",c&&nb(c,"compteur"),(d||o)&&"l'historique de maintenance doit être conservé (supprimez d'abord les plans et compteurs, les DI / OT restent)"]);},
  // un système (et ses sous-systèmes) se supprime tant qu'aucun équipement n'y est rattaché, dans aucune unité
  systeme:(code)=>{const e=equipements.filter(x=>x.system===code).length;return raisons([e&&nb(e,"équipement")+" rattaché(s) (toutes unités) : déplacez-les, supprimez-les ou videz ce système (Administration › Repartir de zéro, un seul système)"]);},
  sousSysteme:(sys,code)=>{const e=equipements.filter(x=>x.system===sys&&x.subCode===code).length;return raisons([e&&nb(e,"équipement")+" rattaché(s) (toutes unités)"]);},
   // un nœud (à toute profondeur) ou l'un de ses descendants est visé par une DI, un OT ou un plan : suppression refusée
   noeud:(eq,code)=>{const vise=(x)=>x.eq===eq&&[x.noeud,x.ss,x.se].some(c=>c&&(c===code||String(c).startsWith(code+".")));
    const d=dis.filter(vise).length,o=bts.filter(vise).length,p=planning.filter(vise).length;
    return raisons([d&&"utilisé par "+nb(d,"DI"),o&&nb(o,"OT"),p&&nb(p,"plan")+" préventif(s)",(d||o)&&"l'historique de maintenance doit être conservé"]);},
 di:(d)=>bts.some(b=>b.di===d.code)?"un OT a été généré depuis cette DI : supprimez d'abord l'OT (s'il n'est pas clôturé).":d.etat!=="À Transmettre"?"seule une DI « À transmettre » peut être supprimée.":null,
  ot:(b)=>b.etat==="Clôturé"?"un OT clôturé fait partie de l'historique (indicateurs MTBF / MTTR, coûts).":dss.some(x=>x.bt===b.code&&x.etat!=="Annulé")?"des demandes de sortie (DS) sont rattachées à cet OT : annulez-les d'abord.":null,
  plan:(p)=>{const o=bts.filter(b=>b.plan===p.code&&OUVERT(b)).length;return o?"un OT ouvert est issu de ce plan ("+bts.filter(b=>b.plan===p.code&&OUVERT(b)).map(b=>b.code).join(", ")+") : clôturez-le ou supprimez-le d'abord.":null;},
  article:(a)=>{const ds=dss.filter(x=>lignesDS(x).some(l=>l.piece===a.code)&&!DS_CLOSES.includes(x.etat)).length;
   const pl=planning.filter(p=>[...(p.outillage||[]),...(p.consommables||[]),...(p.piecesPrevues||[])].some(x=>x.code===a.code)).length;
   const ot=bts.filter(b=>OUVERT(b)&&[...(b.pieces||[]),...(b.outillage||[]),...(b.consommables||[])].some(x=>x.code===a.code)).length;
   return raisons([ds&&nb(ds,"DS")+" en cours",pl&&"utilisé dans "+nb(pl,"plan")+" préventif(s)",ot&&"utilisé dans "+nb(ot,"OT")+" ouvert(s)"]);},
  personne:(nom)=>{const pl=planning.filter(p=>(p.assignes||[]).includes(nom)).length;
   const ot=bts.filter(b=>OUVERT(b)&&((b.assignes||[]).includes(nom)||(b.intervenants||[]).some(i=>i.nom===nom))).length;
   return raisons([pl&&"assigné(e) à "+nb(pl,"plan")+" préventif(s)",ot&&"à "+nb(ot,"OT")+" ouvert(s)",(pl||ot)&&"réaffectez-les d'abord"]);},
  organisme:(nom)=>{const m=mesureList.filter(x=>x.organisme===nom).length,c=ctrlList.filter(x=>x.organisme===nom).length;return raisons([m&&"organisme de "+nb(m,"appareil")+" de mesure",c&&"de "+nb(c,"contrôle")+" réglementaire(s)"]);},
  compteur:(c)=>{const p=planning.filter(x=>x.compteur===c.code).length;return p?"utilisé par "+nb(p,"plan")+" préventif(s) au compteur.":null;},
 };
 const ailleurs=(sys,code)=>autresUnites(equipements,unit,sys,code,code===undefined?[...(tagsSystemes[sys]||[]),...(treeStruct[sys]||[]).flatMap(s=>s.unites||[])]:(treeStruct[sys]||[]).find(s=>s.code===code)?.unites);
 const equipesIci=(sys,code)=>{const n=equipements.filter(e=>e.unit===unit&&e.system===sys&&(code===undefined||e.subCode===code)).length; return n?n+" équipement(s) à "+unit+" : déplacez-les ou supprimez-les d'abord.":null;};
 const noteRetrait=(l)=>l.length?"Retiré de "+unit+" seulement : il reste dans "+l.join(", ")+".":undefined;
 const supprimer={
  equipement:(code)=>{setEquipements(l=>l.filter(x=>x.code!==code));setEquipModal(null);setEquipDetail(null);},
  systeme:(code)=>{
   majUnitesSysteme(code,(tagsSystemes[code]||[]).filter(u=>u!==unit));
   if(ailleurs(code).length){setTreeStruct(t=>({...t,[code]:(t[code]||[]).map(s=>({...s,unites:(s.unites||[]).filter(u=>u!==unit)}))}));setSystemModal(null);return;}
   setSystemsList(l=>l.filter(([c])=>c!==code));setTreeStruct(t=>{const n={...t};delete n[code];return n;});setSystemModal(null);},
  sousSysteme:(sys,code)=>{
   if(ailleurs(sys,code).length){setTreeStruct(t=>({...t,[sys]:t[sys].map(x=>x.code===code?{...x,unites:(x.unites||[]).filter(u=>u!==unit)}:x)}));setSubSystemModal(null);return;}
   setTreeStruct(t=>({...t,[sys]:(t[sys]||[]).filter(x=>x.code!==code)}));setSubSystemModal(null);},
  di:(code)=>{setDis(l=>l.filter(x=>x.code!==code));setDiDetail(null);},
  ot:(b)=>{setBts(l=>l.filter(x=>x.code!==b.code)); if(b.di) setDis(l=>l.map(d=>d.code===b.di?{...d,etat:"À Transmettre"}:d)); setBtDetail(null);},
  plan:(code)=>{setPlanning(l=>l.filter(x=>x.code!==code));setPlanModal(null);},
  article:(code)=>{setPieces(l=>l.filter(x=>x.code!==code));setPieceForm(null);setPieceModal(null);},
  intervenant:(mat)=>{setInter(l=>l.filter(x=>x.mat!==mat));setInterModal(null);},
  prestataire:(mat)=>{setPrestataires(l=>l.filter(x=>x.mat!==mat));setPrestaModal(null);},
  mesure:(code)=>{setMesureList(l=>l.filter(x=>x.code!==code));setMesureModal(null);},
  controle:(code)=>{setCtrlList(l=>l.filter(x=>x.code!==code));setCtrlModal(null);},
  organisme:(code)=>{setOrganismes(l=>l.filter(x=>x.code!==code));setOrgModal(null);},
  compteur:(code)=>setCompteursEq(l=>l.filter(x=>x.code!==code)),
 };

 const tabs=[
  {n:"Arborescence Technique",c:"Arborescence",ic:I.tree},
  {n:"Gestion de la maintenance corrective",c:"Maintenance corrective",ic:I.flag},
  {n:"Gestion des ordres de travail (OT)",c:"Ordres de travail",ic:I.wrench},
  {n:"Planning Préventif",c:"Préventif",ic:I.cal},
  {n:"Gestion de stock",c:"Gestion de stock",ic:I.store},
  {n:"Gestion du personnel",c:"Gestion du personnel",ic:I.team},
  {n:"Indicateurs de performance",c:"Indicateurs",ic:I.chart},
  {n:"Administration",c:"Administration",ic:I.gear},
  {n:"Accueil",c:"Accueil",ic:I.home},   // ACCUEIL = 8 : hors volets de droits (0 à 7)
  {n:"Gestion et suivi des matériaux",c:"Matériaux",ic:I.gauge},   // MATERIAUX = 9 : volet 8 (séparé de l'arborescence)
  {n:"Validation et demandes d'expertise",c:"Validation",ic:I.check||I.flag},   // VALIDATION = 10 : OT (responsable maintenance), référentiels (expert DG), demandes d'expertise / d'assistance
  {n:"Rapports d'activité maintenance",c:"Rapports d'activité",ic:I.file||I.chart},   // RAPPORTS = 11 : volet 7
  {n:"Sûreté de fonctionnement (SDF)",c:"Sûreté de fonctionnement",ic:I.shield},   // SDF = 12 : volet 9, sous « Rapports d'activité »
  {n:"Suivi Contrats et Cahiers des Charges",c:"Contrats et cahiers des charges",ic:I.contrat},   // CONTRATS = 13 : volet 10, sous « Rapports d'activité »
  {n:"Pénalités",c:"Pénalités",ic:I.amende},   // PENALITES = 14 : volet 12
 ];

 const inScope=(code)=>kpiUnitOf(code,equipements)===unit&&sysOk(kpiEqInfo(code,equipements).system);
 const visEquip=sa?equipements:equipements.filter(e=>e.unit===unit&&sysOk(e.system));
 const visSystems=sa?systemsList:systemsList.filter(([c])=>sysOk(c));
 // chaque unité ne voit que sa structure ; la case « structure commune » réaffiche tout pour pouvoir la compléter
 const {systemes:systemesUnite,arbre:arbreUnite}=structureUnite(visSystems,treeStruct,equipements,unit,parametresKpi.find(x=>x.code===STRUCTURE_CODE)?.systemes);
 const cptDe=(p)=>compteursEq.find(c=>c.code===p.compteur);
 // plan au compteur : sa « date » est l'échéance estimée d'après l'usage moyen (calculée, jamais saisie)
 const visPlanning=(sa?planning:planning.filter(p=>p.unit===unit&&sysOk(p.sys))).map(p=>isCompteurPlan(p)?{...p,date:etatPlanCompteur(p,cptDe(p)).dateEstimee}:p);
 const visCompteurs=sa?compteursEq:compteursEq.filter(c=>c.unit===unit&&sysOk(c.sys));
 const visDis=sa?dis:dis.filter(d=>inScope(d.eq));
 const visBts=sa?bts:bts.filter(b=>inScope(b.eq));
 const voitSuivi=sa||peutValiderOT(session)||!catalogue()[nomProfil(session.role)]?.saisieSeule;   // le technicien remplit ses OT, il ne les suit pas
 const btsUnite=visBts.filter(b=>{const e=equipements.find(x=>x.code===b.eq); return !e||e.unit===unit;});
 const sysAll=sa||grant.systems.includes("*")||systemsList.every(([c])=>grant.systems.includes(c));
 const interOk=(p)=>sysAll||(p.externe?(p.systemes||[]).some(sysOk):grant.systems.some(c=>posteCouvre(p.poste,c)));
 const rattacheUnite=(x)=>!x.unit||x.unit===unit;   // intervenants, appareils de mesure, contrôles : ceux de l'unité affichée (+ anciens sans unité)
 const visInter=inter.filter(p=>interOk(p)&&rattacheUnite(p)), visPresta=prestataires.filter(p=>interOk(p)&&rattacheUnite(p));
 const critStock = piecesU.filter(p=>p.stock<p.min);   // alerte : magasin de l'unité affichée
 // contrats à suivre (volet Contrats) : préavis atteint ou contrat expiré
 const ctAl=aVolet(VOLET_CONTRATS)?contrats.map(c=>alerteContrat(c,todayStr())).filter(Boolean):[]; const ctRouge=ctAl.filter(a=>a.niveau==="expire").length, ctOrange=ctAl.length-ctRouge;
 const habAl=habListe(visInter); const habRouge=habAl.filter(x=>x.niveau==="rouge").length, habOrange=habAl.filter(x=>x.niveau==="orange").length;
 // Maintenance prédictive : équipements dont une panne est probable sous 30 jours (alerte de la cloche)
 const predRisque=useMemo(()=>{if(!tabOk(6)) return 0; try{return predireMaintenance({unit,dis:visDis,bts:visBts,planning:visPlanning,equipements:visEquip,pieces:piecesU}).synth.eleve;}catch{return 0;}},[unit,sa,grant,dis,bts,planning,equipements,pieces]);   // eslint-disable-line
 const alerteAnnuelle=optiAlerteAnnuelle(new Date());
 const syncStates=[sEq,sSys,sTree,sMes,sCtrl,sOrg,sPre,sDch,sDss,sBs,sBrs,sFer,sDis,sBts,sPie,sPla,sInt,sCpt];
 if(syncStates.includes("error")) return <Splash msg="Impossible de joindre le serveur GMAO." action={()=>window.location.reload()} actionLabel="Réessayer"/>;
 if(!syncStates.every(s=>s==="ready")) return <Splash msg="Chargement des données…"/>;

 const ordreMenu=[ACCUEIL,0,MATERIAUX,1,3,4,5,6,RAPPORTS,SDF,CONTRATS,PENALITES,VALIDATION,7];   // 2 (OT) n'est plus au menu : il est dans Préventif
 const nbAlertes=ctAl.length+(tabOk(5)?habRouge+habOrange:0)+(tabOk(4)&&critStock.length>0?1:0)+notifs.nonLues+(tabOk(6)&&alerteAnnuelle?1:0)+(tabOk(6)&&predRisque>0?1:0);
 const alerteRouge=ctRouge>0||(tabOk(5)&&habRouge>0)||(tabOk(4)&&critStock.length>0);
 const initiales=(user||"?").replace(/^Démo — /,"").split(/[\s-]+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("");
 const alertesItems=[
  ctAl.length>0&&{k:"ct",rouge:ctRouge>0,titre:"Contrats à suivre",txt:(ctRouge>0?ctRouge+" expiré(s)":"")+(ctRouge>0&&ctOrange>0?" · ":"")+(ctOrange>0?ctOrange+" en préavis — préparer le cahier des charges":""),go:CONTRATS},
  tabOk(5)&&(habRouge+habOrange)>0&&{k:"hab",rouge:habRouge>0,titre:"Habilitations",txt:(habRouge>0?habRouge+" expirée(s)":"")+(habRouge>0&&habOrange>0?" · ":"")+(habOrange>0?habOrange+" à renouveler sous "+HAB_SEUIL_MOIS+" mois":""),go:5},
  tabOk(4)&&critStock.length>0&&{k:"stk",rouge:true,titre:"Stock critique",txt:critStock.length+" pièce(s) sous le seuil min",go:4},
  tabOk(6)&&predRisque>0&&{k:"pred",rouge:true,titre:"Maintenance prédictive",txt:predRisque+" équipement(s) à risque élevé de panne sous 30 jours — Indicateurs › Maintenance prédictive",go:6},
  tabOk(6)&&alerteAnnuelle&&{k:"opti",rouge:false,titre:"Analyse annuelle de la maintenance",txt:"Le bilan "+alerteAnnuelle.annee+" est prêt : revoyez les plans préventifs "+alerteAnnuelle.pour+" — Indicateurs › Optimisation de la maintenance",go:6},
 ].filter(Boolean);
 return (
 <div className="gm-app min-h-screen flex flex-col" style={{paddingTop:"env(safe-area-inset-top,0px)",paddingBottom:"env(safe-area-inset-bottom,0px)"}}>
  <header className="gm-top">
   <button onClick={()=>setSidebar(s=>!s)} className="gm-icon-btn" aria-label="Menu" data-testid="menu-bouton">{I.menu}</button>
   <button className="gm-brand" onClick={()=>allerA(ACCUEIL)} title="Accueil"><Logo alt="SETRAM"/><span className="gm-brand-app hidden sm:flex">GMAO<small>Gestion de la maintenance</small></span></button>
   <div className="flex-1"/>
   <label className="gm-unit hidden md:flex" title="Unité opérationnelle">{I.pin}
    <select value={unit} onChange={e=>setUnit(e.target.value)} aria-label="Unité opérationnelle">{unitsOk.map(u=><option key={u}>{u}</option>)}</select>
   </label>
   <button className={"gm-icon-btn"+(assistant?" is-on":"")} onClick={()=>setAssistant(a=>!a)} aria-label="Assistant GMAO" title="Assistant GMAO : posez une question" data-testid="assistant-bouton">{I.chat}</button>
   <div className="relative">
    <button className="gm-icon-btn relative" onClick={()=>{setPanneau(p=>p==="alertes"?null:"alertes");}} aria-label="Alertes" title="Alertes">{I.bell}
     {nbAlertes>0&&<span className={"gm-dot "+(alerteRouge?"is-red":"is-amber")}>{nbAlertes}</span>}</button>
    {panneau==="alertes"&&<><div className="fixed inset-0 z-40" onClick={()=>setPanneau(null)}/>
     <div className="gm-pop right-0 w-80">
      {notifs.items.length>0&&<>
       <div className="gm-pop-head flex justify-between items-center">Notifications{notifs.nonLues>0&&<button type="button" className="text-[11px] normal-case tracking-normal font-medium text-sky-600" onClick={toutLu}>Tout marquer comme lu</button>}</div>
       <div className="max-h-72 overflow-y-auto" data-testid="notifications">{notifs.items.slice(0,15).map(n=><button key={n.id} className="gm-pop-item" onClick={()=>lireNotif(n)}>
        <span className={"gm-pop-ic "+(n.lu?"":"is-amber")}>{I.bell}</span><span><b className={n.lu?"font-normal":""}>{n.texte}</b><small>{String(n.at).slice(0,16).replace("T"," ")}{n.unit?" · "+n.unit:""}</small></span></button>)}</div>
      </>}
      <div className="gm-pop-head">Alertes à traiter</div>
      {alertesItems.length===0&&<div className="gm-pop-empty">Aucune alerte en cours.</div>}
      {alertesItems.map(a=><button key={a.k} className="gm-pop-item" onClick={()=>{setPanneau(null);setTab(a.go);}}>
       <span className={"gm-pop-ic "+(a.rouge?"is-red":"is-amber")}>{I.alert}</span><span><b>{a.titre}</b><small>{a.txt}</small></span></button>)}
     </div></>}
   </div>
   <div className="relative">
    <button className="gm-user" onClick={()=>setPanneau(p=>p==="profil"?null:"profil")} aria-label="Profil utilisateur">
     <span className="gm-avatar">{initiales}</span>
     <span className="gm-user-txt hidden lg:block"><b>{user}</b><small>{profil}</small></span>
     <span className="hidden lg:block gm-chev">{I.chev}</span>
    </button>
    {panneau==="profil"&&<><div className="fixed inset-0 z-40" onClick={()=>setPanneau(null)}/>
     <div className="gm-pop right-0 w-64">
      <div className="gm-pop-user"><span className="gm-avatar">{initiales}</span><span><b>{user}</b><small>{profil}{delegue?" · gestion des comptes":""}</small></span></div>
      <button className="gm-pop-item" onClick={()=>{setPanneau(null);onLogout();}}><span className="gm-pop-ic">{I.logout}</span><span><b>Se déconnecter</b></span></button>
     </div></>}
   </div>
  </header>
  {assistant && <Assistant unite={unit} onFermer={()=>setAssistant(false)}
   contexte={()=>({dis:dis.filter(d=>inScope(d.eq)),bts:bts.filter(b=>inScope(b.eq)),equipements:equipements.filter(e=>e.unit===unit&&sysOk(e.system)),
    planning:visPlanning.filter(p=>p.unit===unit),pieces:tabOk(4)||tabOk(6)?piecesU:[],intervenants:[...visInter,...visPresta],
    peutPersonnel:sa||tabOk(5)||tabOk(6),aujourdhui:todayStr()})}
   onOuvrir={(ref)=>{
    if(ref.type==="ot") ouvrirOT(ref.code);
    else if(ref.type==="di"){setTab(1);setDiDetail(ref.code);}
    else if(ref.type==="eq"){const e=equipements.find(x=>x.code===ref.code); if(e) setEquipDetail(e);}
    else if(ref.type==="piece"){const p=pieces.find(x=>x.code===ref.code); if(p) setPieceModal(p);}
   }}/>}

  <div className="flex flex-1 min-h-0">
  {sidebar && <div className="fixed inset-0 bg-black/50 z-30 md:hidden" onClick={()=>setSidebar(false)} data-testid="menu-fond"/>}
  {sidebar && <aside className="gm-rail fixed inset-y-0 left-0 z-40 overflow-y-auto md:sticky md:top-[60px] md:h-[calc(100vh-60px)] md:z-auto shrink-0 flex flex-col" data-testid="menu-lateral">
   <div className="gm-rail-unit md:hidden">
    <div className="gm-rail-label">Unité</div>
    <select value={unit} onChange={e=>{setUnit(e.target.value); setSidebar(false);}} aria-label="Unité opérationnelle (menu)">{unitsOk.map(u=><option key={u}>{u}</option>)}</select>
   </div>
   <nav className="gm-rail-nav flex flex-col">
    {ordreMenu.map(i=>!voir(i)?null:(
     <button key={i} onClick={()=>allerA(i)} title={tabs[i].n} className={"gm-rail-item"+(tab===i?" is-active":"")} aria-current={tab===i?"page":undefined}>
      <span className="gm-rail-ic">{tabs[i].ic}
       {i===5&&(habRouge+habOrange>0)&&<span className={"gm-count "+(habRouge>0?"is-red":"is-amber")} title="Habilitations à traiter">{habRouge+habOrange}</span>}
       {i===CONTRATS&&ctAl.length>0&&<span className={"gm-count "+(ctRouge>0?"is-red":"is-amber")} title="Contrats à suivre">{ctAl.length}</span>}
       {i===4&&critStock.length>0&&<span className="gm-count is-red" title="Articles sous le seuil minimum">{critStock.length}</span>}
      </span>{tabs[i].c}
     </button>))}
   </nav>
   <div className="gm-rail-foot mt-auto">v1.19.0</div>
  </aside>}

  <div className="flex-1 min-w-0 flex flex-col">
  <div className="gm-strip">
   {tab!==ACCUEIL&&<button className="gm-strip-tab" onClick={()=>allerA(ACCUEIL)}>{I.home}<span className="hidden sm:inline">Accueil</span></button>}
   <div className="gm-strip-tab is-active">{tabs[tab].ic}<h1 className="gm-title truncate">{tab===3?(sousOnglet==="histo"?"Suivi des changements":sousOnglet==="suivi"?"Suivi des OT préventifs":sousOnglet==="ot"?"OT préventifs":"Planning Préventif"):tabs[tab].n}</h1></div>
   <div className="gm-strip-unit">Unité <b>{unit}</b></div>
  </div>
  <main className="gm-main flex-1 min-w-0 p-3 md:p-5">
   {tabOk(5)&&alertesVisibles.length>0 && <div className="mb-4 rounded-xl border border-rose-700 bg-rose-900/30 p-3">
    <div className="flex justify-between items-start gap-2">
     <div className="text-sm font-semibold text-rose-300">⚠ Intervenant en congé — changez l'intervenant ({alertesVisibles.length})</div>
     <button className="text-xs text-slate-400 hover:text-slate-200" onClick={()=>setAlertesMasquees(m=>m+alertesVisibles.map(a=>a.key).join("~"))}>Masquer</button>
    </div>
    <div className="mt-2 space-y-1.5">{alertesVisibles.slice(0,6).map(a=><div key={a.key} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-900 rounded-lg px-2 py-1.5">
     <span className="text-slate-300"><b className="text-rose-300">{a.nom}</b> est en congé {libConge(a.c)}, mais est assigné à <span className="text-sky-400">{a.label}</span> ({a.kind==="plan"?"prévu le "+a.dates.slice(0,3).map(frDate).join(", ")+(a.dates.length>3?"…":""):"OT en cours"}).</span>
     <Btn cls="bg-rose-700 hover:bg-rose-600 text-white text-xs" onClick={()=>{ if(a.kind==="plan"){const pl=planning.find(x=>x.code===a.code); setTab(3,"plan"); setPlanModal({mode:"edit",item:pl});} else {ouvrirOT(a.code);} }}>Changer l'intervenant</Btn>
    </div>)}
    {alertesVisibles.length>6 && <div className="text-xs text-slate-400">… et {alertesVisibles.length-6} autre(s) alerte(s).</div>}</div>
   </div>}

   {tab===ACCUEIL && <Accueil tabOk={tabOk} unit={unit} dis={visDis} bts={visBts} planning={visPlanning} compteurs={visCompteurs} pieces={piecesU} alertes={alertesItems} sa={sa}
     onGo={allerA} onNewDI={!creerDI?undefined:()=>setDiModal({})} onNewOT={capCreerOT?()=>setBtModal({di:null}):undefined} onOpenDI={(c)=>setDiDetail(c)} onOpenOT={ouvrirOT}/>}
   {tab===1 && <MaintenanceCorrective suivi={voitSuivi&&<SuiviOT nature="correctif" unit={unit} bts={btsUnite} dis={visDis.filter(d=>{const e=equipements.find(x=>x.code===d.eq); return !e||e.unit===unit;})} equipements={equipements} treeStruct={treeStruct} onOpenBT={(c)=>setBtDetail(c)} onJustifier={justifier} onValider={validerJustif} peutValider={peutValiderOT(session)} user={user} autoValidation={!!sa} peutJustifier={peutJustif}/>} chemin={(d)=>cheminDI(d,{equipements,systemsList,treeStruct})} voirDI={tabOk(1)} voirOT={tabOk(2)} dis={visDis} bts={visBts.filter(b=>!estOTPreventif(b))} pieces={piecesU} onNewDI={!creerDI?undefined:()=>setDiModal({})} onOpenDI={(d)=>setDiDetail(d.code)} onGenererBT={capCreerOT?(di)=>setBtModal({di}):undefined} onOpenBT={(b)=>setBtDetail(b.code)}/>}
   {tab===0 && systemesUnite.every(([c])=>c==="MESURE"||c==="CTRL") && <div className="text-sm text-slate-500 mb-2">Aucune arborescence pour {unit} : importez ses équipements{sa?" ou ajoutez un système":""}.</div>}
   {(tab===0||tab===MATERIAUX) && <Arbo key={tab} mode={tab===0?"arbo":"materiaux"} unit={unit} equipements={equipements} systemsList={systemesUnite} treeStruct={arbreUnite}
     onAddEquip={!arboCreer?undefined:(system,subCode,subNom)=>setEquipModal({mode:"add",system,subCode,subNom,unit})}
     onOpenEquip={setEquipDetail}
     onSupprimerEquip={!arboSuppr?undefined:(e)=>setEquipModal({mode:"edit",equip:e,supprimer:true})} onSupprimerSousEquip={!(arboModif&&arboSuppr)?undefined:(equip,se)=>setSousEquipDetail({equip,se,supprimer:true})}
     onCreateDI={!creerDI||!tabOk(1)?undefined:(prefill)=>setDiModal({prefill})} niveauxDI={niveauxDI}
     onOpenSousSous={(equip,se,ss)=>setSousSousModal({mode:!arboModif?"voir":"edit",equip,chemin:[se],ss})}
     onOpenNoeud={(equip,chemin)=>setSousSousModal({mode:!arboModif?"voir":"edit",equip,chemin:chemin.slice(0,-1),ss:chemin[chemin.length-1]})}
     onAddSousEquip={!arboModif?undefined:(equip)=>setSousEquipModal({mode:"add",equip})}
     onOpenSousEquip={(equip,se)=>setSousEquipDetail({equip,se})}
     onRemoveSousEquip={!(arboModif&&arboSuppr)?undefined:removeSousEquip}
     onAddSystem={sa?()=>setSystemModal({mode:"add",code:"",nom:""}):undefined}
     onEditSystem={sa?(code,nom)=>setSystemModal({mode:"edit",code,nom}):undefined}
     onAddSubSystem={!arboModif?undefined:(systemCode)=>setSubSystemModal({mode:"add",systemCode,code:"",nom:""})}
     onEditSubSystem={!arboModif?undefined:(systemCode,code,nom)=>setSubSystemModal({mode:"edit",systemCode,code,nom})}
     mesureList={mesureList.filter(rattacheUnite)} ctrlList={ctrlList.filter(rattacheUnite)} onAddCtrl={()=>setCtrlModal({mode:"add"})} onEditCtrl={(c)=>setCtrlModal({mode:"edit",item:c})} organismes={organismes.filter(rattacheUnite)} onAddOrg={()=>setOrgModal({mode:"add"})} onEditOrg={(o)=>setOrgModal({mode:"edit",item:o})}
         onAddMesure={()=>setMesureModal({mode:"add"})}
     onEditMesure={(item)=>setMesureModal({mode:"edit",item})}
     onSupprimerMesure={(item)=>setMesureModal({mode:"edit",item,supprimer:true})} onSupprimerCtrl={(item)=>setCtrlModal({mode:"edit",item,supprimer:true})} onSupprimerOrg={(item)=>setOrgModal({mode:"edit",item,supprimer:true})}/>}
   {!voir(tab) && <Card><div className="text-sm text-slate-400">Aucun volet n'est accessible pour votre compte sur cette unité. Contactez le super administrateur.</div></Card>}
   {tab===RAPPORTS && <RapportsPage rapports={rapports} role={roleRapports(session)} userId={session.id} userNom={user} sa={sa}
     unitesUO={sa?UNITS:unitsOk.filter(u=>(session.droits[u]?.volets||[]).includes(VOLET_RAPPORTS)&&roleRapports(session)==="uo")}
     ouvert={rapportOuvert} setOuvert={setRapportOuvert}
     onSave={(r)=>setRapports(l=>l.map(x=>x.code===r.code?r:x))}
     peutSupprimerTout={peutSupprimerRapports(session)} onSupprimer={(r)=>setRapports(l=>l.filter(x=>x.code!==r.code))}
     onCreer={async(f)=>{const nums=await numeros("rapports",{unit:f.unit}); if(!nums) return null; const code=nums[0];
      setRapports(l=>[{code,unit:f.unit,titre:f.titre,periode:f.periode,fichiers:[],etat:"Brouillon"},...l]); return code;}}/>}
   {tab===SDF && <SdfPage actions={sdf} role={roleSdf(session)} userId={session.id} userNom={user} sa={sa} aujourdhui={new Date().toISOString().slice(0,10)}
     unitesSdf={sa?UNITS:unitsOk.filter(u=>(session.droits[u]?.volets||[]).includes(VOLET_SDF)&&roleSdf(session)==="ingenieur")}
     ouvert={sdfOuvert} setOuvert={setSdfOuvert}
     onSave={(r)=>setSdf(l=>l.map(x=>x.code===r.code?r:x))} onSupprimer={(r)=>setSdf(l=>l.filter(x=>x.code!==r.code))}
     onCreer={async(f)=>{const nums=await numeros("sdf",{unit:f.unit}); if(!nums) return null; const rec={...f,code:nums[0]}; setSdf(l=>[rec,...l]); return rec;}}/>}
   {tab===PENALITES && <Penalites docs={penalites} contrats={contrats} lecture={!peutSaisirPenalites(session)}
     unites={sa?UNITS:unitsOk.filter(u=>(session.droits[u]?.volets||[]).includes(VOLET_PENALITES))}
     onSave={(r)=>setPenalites(l=>l.some(x=>x.code===r.code)?l.map(x=>x.code===r.code?r:x):[...l,r])}/>}
   {tab===CONTRATS && <ContratsPage contrats={contrats} userId={session.id} userNom={user} sa={sa}
     voirContrats={aVolet(VOLET_CONTRATS)} voirCahiers={aVolet(VOLET_CAHIERS)} cahiers={cahiers}
     unitesEcriture={ecritureUnites(VOLET_CONTRATS)} unitesCahiers={ecritureUnites(VOLET_CAHIERS)}
     onSaveCahier={(r)=>setCahiers(l=>l.map(x=>x.code===r.code?r:x))} onSupprimerCahier={(r)=>setCahiers(l=>l.filter(x=>x.code!==r.code))}
     onCreerCahier={async(f)=>{const nums=await numeros("cahiers",{unit:f.unit}); if(!nums) return null; const rec={...f,code:nums[0]}; setCahiers(l=>[rec,...l]); return rec;}}
     onSave={(r)=>setContrats(l=>l.map(x=>x.code===r.code?r:x))} onSupprimer={(r)=>setContrats(l=>l.filter(x=>x.code!==r.code))}
     onCreer={async(f)=>{const nums=await numeros("contrats",{unit:f.unit}); if(!nums) return null; const rec={...f,code:nums[0]}; setContrats(l=>[rec,...l]); return rec;}}/>}
   {tab===VALIDATION && <ValidationDG user={user} bts={bts} equipements={equipements} planning={planning} treeStruct={treeStruct}
     onSupprimerPlan={supprimer.plan}
     uniteDe={(c)=>kpiUnitOf(c,equipements)} systemeDe={(c)=>kpiEqInfo(c,equipements).system}
     onSaveOT={(o)=>setBts(l=>l.map(x=>x.code===o.code?o:x))} onSaveEquip={(o)=>setEquipements(l=>l.map(x=>x.code===o.code?o:x))}
     onSavePlan={(o)=>setPlanning(l=>l.map(x=>x.code===o.code?o:x))} onSaveSous={(sys,o)=>setTreeStruct(t=>({...t,[sys]:(t[sys]||[]).map(x=>x.code===o.code?o:x)}))}
     onOuvrirOT={ouvrirOT} onOuvrirEquip={setEquipDetail}
     valideOT={peutValiderOT(session)} valideArbo={peutValiderRef(session,"equipements")} validePlans={peutValiderRef(session,"planning")}
     demandesProps={(sa||peutDemander(session)||peutRepondreDemandes(session))?{demandes,user,userId:session.id,demander:peutDemander(session),repondre:peutRepondreDemandes(session),
      unites:sa?UNITS:unitsOk.filter(u=>(session.droits[u]?.volets||[]).includes(2)),
      systemesDe:(u)=>{const g=sa?null:session.droits[u]; return systemsList.filter(([c])=>!g||g.systems.includes("*")||g.systems.includes(c));},
      equipementsDe:(u,sys)=>equipements.filter(e=>e.unit===u&&e.system===sys),
      otsDe:(u,sys)=>bts.filter(b=>kpiUnitOf(b.eq,equipements)===u&&kpiEqInfo(b.eq,equipements).system===sys).slice(0,200),
      onSave:(d)=>setDemandes(l=>l.map(x=>x.code===d.code?d:x)),
      onCreer:async(f)=>{const nums=await numeros("demandes",{unit:f.unit,variant:f.type==="Expertise"?"EXP":"ASS"}); if(!nums) return null;
       const d={code:nums[0],...f,etat:"Envoyée",demandeur:user,demandeurId:session.id,le:new Date().toISOString().slice(0,16).replace("T"," "),fichiers:[],historique:[{action:"Envoyée",par:user,le:new Date().toISOString().slice(0,16).replace("T"," ")}]};
       setDemandes(l=>[d,...l]); return d;}}:null}/>}
   {tab===7 && (sa||delegue) && <AdminPage superAdmin={sa} unitesAdmin={unitsOk} profilsPerso={profilsPerso} setProfilsPerso={setProfilsPerso} systemsList={systemsList} me={session.id} importRefs={{units:UNITS,unitAbbr:UNIT_ABBR,roles:ROLES,cdcEtats:CDC_ETATS,orgDom:ORG_DOM,systemsList,treeStruct,equipements,pieces,intervenants:inter,prestataires,planning,organismes,mesures:mesureList,controles:ctrlList}}/>}
   {tab===3 && <div className="flex gap-2 mb-3" role="tablist" aria-label="Préventif" data-testid="prev-soustabs">
    {tabOk(3) && <button role="tab" aria-selected={sousOnglet==="plan"} onClick={()=>setPrevSub("plan")} className={"px-4 py-2 rounded-lg text-sm font-medium "+(sousOnglet==="plan"?"bg-sky-600 text-white":"bg-slate-800 text-slate-300 hover:bg-slate-700")}>Planning Préventif</button>}
    {tabOk(2) && <button role="tab" aria-selected={sousOnglet==="ot"} onClick={()=>setPrevSub("ot")} className={"px-4 py-2 rounded-lg text-sm font-medium "+(sousOnglet==="ot"?"bg-sky-600 text-white":"bg-slate-800 text-slate-300 hover:bg-slate-700")}>OT préventifs</button>}
    {voitSuivi && <button role="tab" aria-selected={sousOnglet==="suivi"} onClick={()=>setPrevSub("suivi")} className={"px-4 py-2 rounded-lg text-sm font-medium "+(sousOnglet==="suivi"?"bg-sky-600 text-white":"bg-slate-800 text-slate-300 hover:bg-slate-700")}>Suivi des OT</button>}
    {voitSuivi && <button role="tab" aria-selected={sousOnglet==="histo"} onClick={()=>setPrevSub("histo")} className={"px-4 py-2 rounded-lg text-sm font-medium "+(sousOnglet==="histo"?"bg-sky-600 text-white":"bg-slate-800 text-slate-300 hover:bg-slate-700")}>Suivi des changements</button>}
   </div>}
   {tab===3 && sousOnglet==="suivi" && <SuiviOT nature="preventif" inter={interAll.filter(rattacheUnite)} tousBts={bts} onRemplacer={capCreerOT?remplacerIntervenant:undefined} unit={unit} planning={visPlanning.filter(p=>p.unit===unit)} bts={btsUnite} pieces={piecesU} equipements={equipements} treeStruct={treeStruct} onOpenBT={(c)=>setBtDetail(c)} onJustifier={justifier} onValider={validerJustif} peutValider={peutValiderOT(session)} user={user} autoValidation={!!sa} peutJustifier={peutJustif}/>}
   {tab===3 && sousOnglet==="histo" && <HistoriquePlan volets onJoindre={joindreRapport} regles={reglesRapport} onRegles={sa?saveReglesRapport:undefined} planning={visPlanning.filter(p=>p.unit===unit)}/>}
   {tab===3 && sousOnglet==="ot" && <BTPage onOpenDI={tabOk(1)?(c)=>setDiDetail(c):undefined} bts={visBts.filter(estOTPreventif)} pieces={piecesU} titre="Ordres de travail préventifs" sousTitre="Générés depuis les plans préventifs ou créés par la Maintenance — cliquez sur une ligne pour saisir le compte-rendu puis clôturer" onNouveauBT={capCreerOT?()=>setBtModal({di:null}):undefined} onOpenBT={(b)=>setBtDetail(b.code)}/>}
   {tab===3 && sousOnglet==="plan" && <Planning planning={visPlanning} compteurs={visCompteurs} equipements={equipements.filter(e=>e.unit===unit&&sysOk(e.system))} user={user} onSaveCompteur={saveCompteur} blocageCompteur={blocage.compteur} onSupprimerCompteur={supprimer.compteur} bts={visBts} systemsList={visSystems} unit={unit} onAdd={()=>setPlanModal({mode:"add"})} onEdit={(pl)=>setPlanModal({mode:"edit",item:pl})} onDeclencher={unSeul(declencherPlan)} onDeclencherLot={unSeul(declencherLot)} onOpenBT={(c)=>setBtDetail(c)}/>}
   {tab===4 && <Magasin unit={unit} pieces={piecesU} decharges={dechargesU} onNewAchat={(code)=>setAchatModal({prefill:code})} onNewDecharge={(code)=>setDechargeModal({prefill:code})} dss={dssU} bsList={bsU} brs={brsU} onNewDS={()=>setDsModal({})} onNewBR={()=>setBrModal(true)} onTraiterBS={traiterBS} onRetirerLigneDS={retirerLigneDS} onStatutDS={sa?(c,e,m)=>setDss(l=>l.map(x=>x.code===c?avecStatut(x,e,user,m):x)):undefined} onStatutBS={sa?(c,e,m)=>setBsList(l=>l.map(x=>x.code===c?avecStatut(x,e,user,m):x)):undefined} onGenererBS={unSeul(genererBS)} onAnnulerDS={(code)=>setMotifModal({ds:code})} onOpenPiece={setPieceModal} onAddPiece={(categorie)=>setPieceForm({mode:"add",categorie})} onEditPiece={(piece)=>setPieceForm({mode:"edit",piece})}/>}
   {tab===5 && <Equipe inter={visInter} prestataires={visPresta} equipements={equipements} onAddPresta={()=>setPrestaModal({mode:"add"})} onEditPresta={(p)=>setPrestaModal({mode:"edit",item:p})} feries={feries} onChangeFeries={setFeries} onAdd={()=>setInterModal({mode:"add"})} onEdit={(p)=>setInterModal({mode:"edit",item:p})}/>}
   {tab===6 && <IndicateursPage kpiOk={kpiOk} unit={unit} unitesRH={unitesRH} disTous={dis} btsTous={bts} planningTous={planning} equipementsTous={equipements} chargesRAM={chargesRAM} onSaveChargeRAM={saveChargeRAM} parametres={paramRec?paramRec.valeurs:null} parametresMeta={paramRec} onSaveParametres={saveParametres} estSuper={!!sa} suivis={suivis} onSaveSuivi={saveSuivi} peutTraiter={!enConsultation(session)} auteur={user} peutSaisirRAM={!enConsultation(session)} dis={visDis} bts={visBts} planning={visPlanning} equipements={visEquip} pieces={piecesU} systemsList={visSystems} treeStruct={treeStruct}/>}
  </main>
  </div>
  </div>

  {diModal && <Modal title="Nouvelle Demande d'Intervention (DI) — Service Exploitation" onClose={()=>setDiModal(null)}>
   <DIForm prefill={diModal.prefill} equipements={equipements.filter(e=>e.unit===unit&&sysOk(e.system))} systemsList={systemesUnite} treeStruct={arbreUnite} unit={unit} niveaux={niveauxDI} demandeur={user} onSubmit={unSeul(addDI)}/>
  </Modal>}

  {btModal && <Modal title={btModal.di? "Générer un OT depuis "+btModal.di.code+" — Service Maintenance" : "Nouvel OT (Préventif) — Service Maintenance"} onClose={()=>setBtModal(null)}>
   <BTCreateForm di={btModal.di} inter={interAll} pieces={piecesU} equipements={equipements.filter(e=>e.unit===unit&&sysOk(e.system))} onSubmit={unSeul(addBT)}/>
  </Modal>}

  {diDetail && (()=>{const d=dis.find(x=>x.code===diDetail); if(!d) return null; const btLie=bts.find(b=>b.di===d.code);
   return <Modal wide title={"Demande d'Intervention — "+d.code} onClose={()=>setDiDetail(null)}>
    <DIDetail di={d} bt={btLie} chemin={cheminDI(d,{equipements,systemsList,treeStruct})} onStatut={sa?(e,m)=>setDis(l=>l.map(x=>x.code===d.code?avecStatut(x,e,user,m):x)):undefined} onGenererBT={capCreerOT?()=>{setDiDetail(null);setBtModal({di:d});}:undefined} onOpenBT={()=>{setDiDetail(null);ouvrirOT(btLie.code);}}/>
    <ZoneSuppression quoi={"la DI "+d.code} bloque={blocage.di(d)} onSupprimer={()=>supprimer.di(d.code)}/>
   </Modal>;})()}

  {notice && <div className="fixed bottom-4 right-4 z-[60] max-w-sm bg-emerald-700 text-emerald-50 text-sm rounded-xl px-4 py-3 shadow-lg">✓ {notice}</div>}
  {syncErr && <div className="fixed bottom-4 left-4 z-[70] max-w-md bg-rose-700 text-rose-50 text-sm rounded-xl px-4 py-3 shadow-lg" onClick={()=>setSyncErr(null)}>⚠ {syncErr}</div>}

  {btDetail && (()=>{const b=bts.find(x=>x.code===btDetail); if(!b) return null;
   const plb=b.plan?planning.find(p=>p.code===b.plan):null; const cptB=plb&&isCompteurPlan(plb)?cptDe(plb)||null:null;
   return <Modal wide title={"Ordre de Travail — "+b.code} onClose={()=>setBtDetail(null)}>
    <BTDetail key={b.code} appareils={mesureList.filter(x=>!x.unit||x.unit===uniteDeOT(b.code))} dateEvtDI={(c)=>dis.find(d=>d.code===c)?.dateEvt} bt={b} onOpenDI={tabOk(1)?(c)=>{setBtDetail(null);setDiDetail(c);}:undefined} dsOuvertes={dsOuvertesDe(b.code)} compteur={cptB} pieces={piecesDe(uniteDeOT(b.code))} inter={interAll} equipements={equipements} onSave={(data)=>unSeul(saveBT)(b.code,data)} onCloturer={(data)=>unSeul(cloturerBT)(b.code,data)} onTerminer={(data)=>unSeul(terminerSaisie)(b.code,data)} peutCloturer={capCloture} peutRegulariser={capCloture} etatDI={(c)=>dis.find(d=>d.code===c)?.etat} onRegulariser={(i,com)=>regulariserTache(b.code,i,com)}
     onStatut={sa?(e,m)=>setBts(l=>l.map(x=>x.code===b.code?avecStatut(x,e,user,m):x)):undefined}
     dsDeLOT={dss.filter(d=>d.bt===b.code)}
     onCreateDS={(items)=>{const reste=piecesRestantAdemander(items,dss.filter(d=>d.bt===b.code));setBtDetail(null);setDsModal({prefill:{eq:b.eq,nom:b.nom,lignes:(reste.length?reste:items).map(x=>({piece:x.code,qte:x.qte})),bt:b.code}});}}/>
    {capCreerOT && <ZoneSuppression quoi={"l'OT "+b.code+(b.di?" (la DI "+b.di+" repassera « À transmettre »)":"")} bloque={blocage.ot(b)} onSupprimer={()=>supprimer.ot(b)}/>}
   </Modal>;})()}

  {equipModal && <Modal title={equipModal.mode==="edit"?"Modifier l'équipement — "+equipModal.equip.code:"Créer un équipement — "+equipModal.system+"."+UNIT_ABBR[equipModal.unit]+"."+equipModal.subCode} onClose={()=>{setEquipModal(null);setRemplacement(null);}}>
   <EquipForm modal={equipModal} count={equipModal.mode==="add"?equipements.filter(e=>e.system===equipModal.system&&e.subCode===equipModal.subCode&&e.unit===equipModal.unit).length:0} onSubmit={saveEquipement}/>
   {equipModal.mode==="edit" && <ZoneSuppression ouverte={!!equipModal.supprimer} quoi={"l'équipement "+equipModal.equip.code+((equipModal.equip.sousEquip||[]).length?" et ses "+equipModal.equip.sousEquip.length+" sous-équipement(s)":"")} bloque={blocage.equipement(equipModal.equip.code)} onSupprimer={()=>supprimer.equipement(equipModal.equip.code)}/>}
  </Modal>}

  {equipDetail && (()=>{const ed=equipements.find(x=>x.code===equipDetail.code)||equipDetail; const sousL=ed.sousEquip||[];
   return <Modal title={"Fiche équipement — "+ed.code} onClose={()=>setEquipDetail(null)}>
   <div className="text-sm space-y-3">
    <BandeauValidation v={ed.validationDG}/>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
     <div><span className="text-slate-500">Code :</span> {ed.code}</div>
     <div><span className="text-slate-500">Nom :</span> {ed.nom}</div>
     <div><span className="text-slate-500">Prix :</span> {ed.prix.toLocaleString()} DA</div>
     <div><span className="text-slate-500">Unité :</span> {ed.unit}</div>
     <div className="col-span-2"><span className="text-slate-500">Emplacement :</span> {ed.emplacement||"—"}</div>
    </div>
    <div className="border-t border-slate-700 pt-2 text-xs text-slate-300">
     <div className="text-slate-400 font-medium mb-1">Constructeur</div>
     {ed.constructeur.nom||"—"} {ed.constructeur.contact&&"— "+ed.constructeur.contact}<br/>{ed.constructeur.tel} {ed.constructeur.email&&"— "+ed.constructeur.email}
    </div>
    <div className="border-t border-slate-700 pt-2 text-xs text-slate-300">
     <div className="text-slate-400 font-medium mb-1">Fournisseur(s)</div>
     {ed.fournisseurs.map((f,idx)=><div key={idx} className="py-0.5">{idx+1}. {f.nom} — {f.tel} — {f.email}</div>)}
    </div>
    <div className="border-t border-slate-700 pt-2 text-xs text-slate-300">
     <div className="text-slate-400 font-medium mb-1">Prestataire(s) externe(s) intervenant sur le système {ed.system}</div>
     {(()=>{const l=prestaUnite.filter(x=>(x.systemes||[]).includes(ed.system)); return l.length===0?<div className="text-slate-600">Aucun prestataire externe sur le système {ed.system}.</div>:l.map(x=><div key={x.mat} className="py-0.5">◦ {x.nom}{x.tel?" — "+x.tel:""}</div>);})()}
    </div>
    <div className="border-t border-slate-700 pt-2 text-xs text-slate-300">
     <div className="flex items-center justify-between mb-1"><span className="text-slate-400 font-medium">Sous-équipements ({sousL.length})</span>
      {arboModif&&<Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={()=>{setSousEquipModal({mode:"add",equip:ed});}}>+ Sous-équipement</Btn>}</div>
     {sousL.length===0 && <div className="text-slate-600">Aucun sous-équipement.</div>}
     {sousL.map(se=><div key={se.code} onClick={()=>setSousEquipDetail({equip:ed,se})} className="py-0.5 cursor-pointer hover:text-sky-400">◦ <span className="text-slate-400">{se.code}</span> — {se.nom}</div>)}
    </div>
    <FichesTechniques key={ed.code} collection="equipements" libelle="Équipement" item={ed} tous={equipements.filter(x=>x.unit===ed.unit)} lectureSeule={!arboModif}
     onObsolescence={(o)=>marquerObsolescenceEquip(ed.code,o)} onPartage={(v)=>partagerFicheEquip(ed.code,v)} onOuvrir={(c)=>{const e=equipements.find(x=>x.code===c); if(e) setEquipDetail(e);}}
     onCreerRemplacant={arboCreer&&arboModif?(o)=>{const sub=(treeStruct[ed.system]||[]).find(s=>s.code===ed.subCode); setRemplacement({collection:"equipements",ancien:ed.code,obsolescence:o}); setEquipModal({mode:"add",system:ed.system,subCode:ed.subCode,subNom:sub?sub.sub:ed.subCode,unit:ed.unit,modele:ed}); setEquipDetail(null);}:undefined}/>
    <div className="flex justify-end gap-2">
     <Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>setEquipDetail(null)}>Fermer</Btn>
     {arboSuppr&&<Btn cls="bg-rose-700 hover:bg-rose-600" onClick={()=>{setEquipModal({mode:"edit",equip:ed,supprimer:true});setEquipDetail(null);}}>Supprimer</Btn>}
     {arboModif&&<Btn cls="bg-amber-600 hover:bg-amber-500" onClick={()=>{setEquipModal({mode:"edit",equip:ed});setEquipDetail(null);}}>Modifier</Btn>}
     {diAu("equipement") && <Btn onClick={()=>{setDiModal({prefill:{eq:ed.code,nom:ed.nom,niveau:"equipement"}});setEquipDetail(null);}}>Créer une DI</Btn>}
    </div>
   </div>
  </Modal>;})()}

  {sousEquipModal && <Modal title={sousEquipModal.mode==="edit"?"Modifier le sous-équipement — "+sousEquipModal.se.code:"Créer un sous-équipement — "+sousEquipModal.equip.code} onClose={()=>setSousEquipModal(null)}>
   <SousEquipForm modal={sousEquipModal} count={sousEquipModal.mode==="add"?(equipements.find(x=>x.code===sousEquipModal.equip.code)||sousEquipModal.equip).sousEquip?.length||0:0} onSubmit={saveSousEquipement}/>
  </Modal>}

  {sousSousModal && (()=>{
   // nœud situé sous un sous-équipement, à n'importe quelle profondeur (sous-sous-équipement, niveau 6, 7…)
   const parent=equipements.find(x=>x.code===sousSousModal.equip.code)||sousSousModal.equip;
   const m0=sousSousModal;
   const fiche=m0.mode!=="add";   // « edit » (modification) ou « voir » (consultation : exploitation, DI seulement…)
   const rn=fiche?trouverNoeud(parent,m0.ss.code):null;
   const ssCur=fiche?(rn?rn.noeud:m0.ss):null;
   const ancetres=fiche?(rn?rn.ancetres:(m0.chemin||[])):(m0.chemin||[]);   // du sous-équipement au parent direct
   const parentNoeud=fiche?ancetres[ancetres.length-1]:((trouverNoeud(parent,m0.parent.code)||{}).noeud||m0.parent);
   const cheminAjout=fiche?[...ancetres,ssCur]:(m0.chemin||[parentNoeud]);
   const prof=fiche?ancetres.length+1:cheminAjout.length+1;
   const lib=libelleProfondeur(prof);
   const m={...m0,equip:parent,parent:parentNoeud,chemin:fiche?ancetres:cheminAjout,ss:ssCur};
   const fournSS=fiche?(ssCur.fournisseurs||[]).filter(f=>f.nom&&f.nom!=="Non renseigné"):[];
   const retour=()=>{setSousSousModal(null);rouvrirParent(parent.code,parentNoeud.code);};
   const enf=fiche?enfantsDe(ssCur):[];
   const niveauDroit=cleNiveauProfondeur(prof);
   return <Modal title={fiche?lib+" — "+ssCur.code:"Créer un "+lib.toLowerCase()+" — "+parentNoeud.code} onClose={retour}>
    {m.mode==="voir"
     ? <div className="text-sm space-y-3" data-testid="fiche-sous-sous">
        <div className="text-xs text-slate-500">Équipement : <span className="text-sky-400">{parent.code}</span> — {parent.nom}<br/>Parent : <span className="text-sky-400">{parentNoeud.code}</span> — {parentNoeud.nom}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"><div><span className="text-slate-500">Code :</span> {ssCur.code}</div><div><span className="text-slate-500">Nom :</span> {ssCur.nom}</div></div>
        <div className="border-t border-slate-700 pt-2 text-xs text-slate-300"><div className="text-slate-400 font-medium mb-1">Fournisseur(s)</div>{fournSS.length===0?<div className="text-slate-600">Non renseigné.</div>:fournSS.map((f,idx)=><div key={idx} className="py-0.5">{idx+1}. {f.nom}{f.tel?" — "+f.tel:""}{f.email?" — "+f.email:""}</div>)}</div>
       </div>
     : <SousSousEquipForm modal={m} onSubmit={saveSousSousEquip}/>}
    {fiche && <div className="border-t border-slate-700 pt-2 mt-3 text-xs text-slate-300" data-testid="sous-niveaux">
     <div className="flex justify-between items-center mb-1"><div className="text-slate-400 font-medium">Sous-niveaux ({enf.length})</div>
      {arboModif&&<Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={()=>setSousSousModal({mode:"add",equip:parent,parent:ssCur,chemin:[...ancetres,ssCur]})}>+ Sous-niveau</Btn>}</div>
     {enf.map(c=><div key={c.code} onClick={()=>setSousSousModal({mode:!arboModif?"voir":"edit",equip:parent,chemin:[...ancetres,ssCur],ss:c})} className="py-0.5 cursor-pointer hover:text-sky-400">▫ <span className="text-slate-400">{c.code}</span> — {c.nom}{enfantsDe(c).length>0&&<span className="text-slate-500"> · {enfantsDe(c).length} sous-niveau(x)</span>}</div>)}
     {enf.length===0 && <div className="text-slate-600">Aucun sous-niveau.</div>}
    </div>}
    {fiche && <FichesTechniques key={ssCur.code} collection="equipements" equipCode={parent.code} libelle={lib} item={ssCur} lectureSeule={!arboModif}
     ancetres={[{code:parent.code,nom:parent.nom,obsolescence:parent.obsolescence,ficheHeritee:parent.ficheHeritee},...ancetres.map(a=>({code:a.code,nom:a.nom,obsolescence:a.obsolescence,ficheHeritee:a.ficheHeritee}))]}
     onObsolescence={(o)=>marquerObsolescenceNoeud(parent.code,ssCur.code,o)} onPartage={(v)=>partagerFicheNoeud(parent.code,ssCur.code,v)}/>}
    {fiche && diAu(niveauDroit) && <div className="flex justify-end mt-3"><Btn onClick={()=>{setDiModal({prefill:{eq:parent.code,nom:nomComposeNoeud(parent,ssCur.code),...champsNoeud(parent,ssCur.code),niveau:niveauDroit}});setSousSousModal(null);}}>Créer une DI</Btn></div>}
    {m.mode==="edit" && <ZoneSuppression quoi={"le "+lib.toLowerCase()+" "+ssCur.code+(enf.length?" et ses "+enf.length+" sous-niveau(x)":"")} bloque={blocage.noeud(parent.code,ssCur.code)} onSupprimer={()=>removeSousSousEquip(parent.code,parentNoeud.code,ssCur.code)}/>}
   </Modal>;})()}

  {sousEquipDetail && (()=>{
   const parent=equipements.find(x=>x.code===sousEquipDetail.equip.code)||sousEquipDetail.equip;
   const se=(parent.sousEquip||[]).find(x=>x.code===sousEquipDetail.se.code)||sousEquipDetail.se;
   return <Modal title={"Fiche sous-équipement — "+se.code} onClose={()=>setSousEquipDetail(null)}>
   <div className="text-sm space-y-3">
    <div className="text-xs text-slate-500">Équipement parent : <span className="text-sky-400">{parent.code}</span> — {parent.nom}</div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
     <div><span className="text-slate-500">Code :</span> {se.code}</div>
     <div><span className="text-slate-500">Nom :</span> {se.nom}</div>
    </div>
    <div className="border-t border-slate-700 pt-2 text-xs text-slate-300">
     <div className="text-slate-400 font-medium mb-1">Fournisseur(s)</div>
     {se.fournisseurs.map((f,idx)=><div key={idx} className="py-0.5">{idx+1}. {f.nom} — {f.tel} — {f.email}</div>)}
    </div>
    <div className="border-t border-slate-700 pt-2 text-xs text-slate-300">
     <div className="flex justify-between items-center mb-1"><div className="text-slate-400 font-medium">Sous-sous-équipements ({enfantsDe(se).length})</div>
      {arboModif&&<Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={()=>{setSousSousModal({mode:"add",equip:parent,parent:se,chemin:[se]});setSousEquipDetail(null);}}>+ Sous-sous-équipement</Btn>}</div>
     {enfantsDe(se).map(ss=><div key={ss.code} onClick={()=>{setSousSousModal({mode:!arboModif?"voir":"edit",equip:parent,chemin:[se],ss});setSousEquipDetail(null);}} className="py-0.5 cursor-pointer hover:text-sky-400" title={lectureArbo?"Voir la fiche / créer une DI":"Voir / modifier / supprimer"}>▫ <span className="text-slate-400">{ss.code}</span> — {ss.nom}{(ss.fournisseurs||[]).filter(f=>f.nom&&f.nom!=="Non renseigné").length>0&&<span className="text-slate-500"> · {ss.fournisseurs.filter(f=>f.nom&&f.nom!=="Non renseigné").map(f=>f.nom).join(", ")}</span>}</div>)}
     {enfantsDe(se).length===0 && <div className="text-slate-600">Aucun sous-sous-équipement.</div>}
    </div>
    <FichesTechniques key={se.code} collection="equipements" equipCode={parent.code} libelle="Sous-équipement" item={se} ancetres={[{code:parent.code,nom:parent.nom,obsolescence:parent.obsolescence,ficheHeritee:parent.ficheHeritee}]} lectureSeule={!arboModif}
     onObsolescence={(o)=>marquerObsolescenceNoeud(parent.code,se.code,o)} onPartage={(v)=>partagerFicheNoeud(parent.code,se.code,v)}/>
    <div className="flex justify-end gap-2">
     <Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>setSousEquipDetail(null)}>Fermer</Btn>
     {arboModif&&<Btn cls="bg-amber-600 hover:bg-amber-500" onClick={()=>{setSousEquipModal({mode:"edit",equip:parent,se});setSousEquipDetail(null);}}>Modifier</Btn>}
     {diAu("sousEquipement") && <Btn onClick={()=>{setDiModal({prefill:{eq:parent.code,nom:parent.nom+" — "+se.code+" "+se.nom,se:se.code,niveau:"sousEquipement"}});setSousEquipDetail(null);}}>Créer une DI</Btn>}
    </div>
    {arboModif&&arboSuppr&&<ZoneSuppression ouverte={!!sousEquipDetail.supprimer} quoi={"le sous-équipement "+se.code} bloque={blocage.noeud(parent.code,se.code)} onSupprimer={()=>{removeSousEquip(parent.code,se.code);setSousEquipDetail(null);}}/>}
   </div>
  </Modal>;})()}

  {systemModal && <Modal title={systemModal.mode==="edit"?"Modifier le système":"Ajouter un système"} onClose={()=>setSystemModal(null)}>
   <SystemForm modal={systemModal} onSubmit={saveSystem}/>
   {systemModal.mode==="edit" && <ZoneSuppression quoi={"le système "+systemModal.code+((treeStruct[systemModal.code]||[]).length?" et ses "+treeStruct[systemModal.code].length+" sous-système(s)":"")} note={noteRetrait(ailleurs(systemModal.code))} bloque={ailleurs(systemModal.code).length?equipesIci(systemModal.code):blocage.systeme(systemModal.code)} onSupprimer={()=>supprimer.systeme(systemModal.code)}/>}
  </Modal>}

  {subSystemModal && <Modal title={subSystemModal.mode==="edit"?"Modifier le sous-système":"Ajouter un sous-système"} onClose={()=>setSubSystemModal(null)}>
   <SubSystemForm modal={subSystemModal} onSubmit={saveSubSystem}/>
   {subSystemModal.mode==="edit" && <ZoneSuppression quoi={"le sous-système "+subSystemModal.code} note={noteRetrait(ailleurs(subSystemModal.systemCode,subSystemModal.code))} bloque={ailleurs(subSystemModal.systemCode,subSystemModal.code).length?equipesIci(subSystemModal.systemCode,subSystemModal.code):blocage.sousSysteme(subSystemModal.systemCode,subSystemModal.code)} onSupprimer={()=>supprimer.sousSysteme(subSystemModal.systemCode,subSystemModal.code)}/>}
  </Modal>}

  {orgModal && <Modal title={orgModal.mode==="edit"?"Modifier l'organisme — "+orgModal.item.nom:"Ajouter un organisme"} onClose={()=>setOrgModal(null)}>
   <OrgForm modal={orgModal} list={organismes} onSubmit={saveOrg}/>
   {orgModal.mode==="edit" && <ZoneSuppression ouverte={!!orgModal.supprimer} quoi={"l'organisme "+orgModal.item.nom} bloque={blocage.organisme(orgModal.item.nom)} onSupprimer={()=>supprimer.organisme(orgModal.item.code)}/>}
  </Modal>}

  {prestaModal && <Modal wide title={prestaModal.mode==="edit"?"Modifier le prestataire — "+prestaModal.item.nom:"Ajouter un prestataire externe"} onClose={()=>setPrestaModal(null)}>
   <PrestaForm mode={prestaModal.mode} item={prestaModal.item} existing={prestataires} systemsList={systemsList} onSubmit={savePresta}/>
   {prestaModal.mode==="edit" && <ZoneSuppression quoi={"le prestataire "+prestaModal.item.nom} bloque={blocage.personne(prestaModal.item.nom)} onSupprimer={()=>supprimer.prestataire(prestaModal.item.mat)}/>}
  </Modal>}

  {ctrlModal && <Modal title={ctrlModal.mode==="edit"?"Modifier le contrôle — "+ctrlModal.item.code:"Ajouter un équipement au contrôle réglementaire"} onClose={()=>setCtrlModal(null)}>
   <CtrlForm modal={ctrlModal} list={ctrlList} organismes={organismes.filter(rattacheUnite)} equipements={equipements.filter(e=>e.unit===unit&&sysOk(e.system))} onSubmit={saveCtrl}/>
   {ctrlModal.mode==="edit" && <HistoriqueControle collection="controles" item={ctrlModal.item} organismes={organismes} peutAjouter={peutAjouterCertificat("controles")} superAdmin={!!sa}/>}
   {ctrlModal.mode==="edit" && <ZoneSuppression ouverte={!!ctrlModal.supprimer} quoi={"le contrôle "+ctrlModal.item.code} bloque={null} onSupprimer={()=>supprimer.controle(ctrlModal.item.code)}/>}
  </Modal>}

  {mesureModal && <Modal title={mesureModal.mode==="edit"?"Modifier l'appareil — "+mesureModal.item.code:"Ajouter un appareil de mesure"} onClose={()=>setMesureModal(null)}>
   <MesureForm modal={mesureModal} count={mesureList.length} organismes={organismes.filter(rattacheUnite)} onSubmit={saveMesure}/>
   {mesureModal.mode==="edit" && <HistoriqueControle collection="mesures" item={mesureModal.item} organismes={organismes} peutAjouter={peutAjouterCertificat("mesures")} superAdmin={!!sa}/>}
   {mesureModal.mode==="edit" && <ZoneSuppression ouverte={!!mesureModal.supprimer} quoi={"l'appareil "+mesureModal.item.code} bloque={null} onSupprimer={()=>supprimer.mesure(mesureModal.item.code)}/>}
  </Modal>}

  {motifModal && <Modal title="Annuler la DS — motif" onClose={()=>setMotifModal(null)}>
   <MotifForm onSubmit={(motif)=>annulerDS(motifModal.ds,motif)}/>
  </Modal>}

  {dsModal && <Modal title="Nouvelle Demande de Sortie (DS) — Pièces" onClose={()=>setDsModal(null)}>
   <DSForm pieces={piecesDe(dsModal.prefill&&dsModal.prefill.bt?uniteDeOT(dsModal.prefill.bt):unit).filter(p=>p.categorie==="Pièce")} bts={bts.filter(b=>kpiUnitOf(b.eq,equipements)===unit)} prefill={dsModal.prefill} onSubmit={unSeul(addDS)}/>
  </Modal>}

  {brModal && <Modal title="Nouveau Bon de Retour (BR)" onClose={()=>setBrModal(false)}>
   <BRForm pieces={piecesU} onSubmit={unSeul(addBR)}/>
  </Modal>}

  {planModal && <Modal wide title={planModal.mode==="edit"?"Plan préventif — "+planModal.item.code:"Nouveau plan préventif"} onClose={()=>setPlanModal(null)}>
   {planModal.mode==="edit" && (()=>{const p=planning.find(x=>x.code===planModal.item.code)||planModal.item; return <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
     {p.suspendu?.definitif ? <><span className="text-rose-400">⛔ Désactivé définitivement : {p.suspendu.motif}</span>
       {p.validationDG?.etat==="À reprendre" && <Btn cls="bg-emerald-700 hover:bg-emerald-600 text-white text-xs" onClick={()=>demanderJustif(p,{action:"Réactivation",titre:"Réactiver (désactivation refusée) — "+p.code,dateProposee:p.declenchement==="Compteur"?undefined:(p.date>todayStr()?p.date:todayStr()),changement:({date})=>({suspendu:null,...(date?{date}:{})})})}>Réactiver (refusée par l'expert)</Btn>}</>
     : p.suspendu ? <><span className="text-amber-400">⏸ Désactivé : {p.suspendu.motif}</span>
       <Btn cls="bg-emerald-700 hover:bg-emerald-600 text-white text-xs" onClick={()=>demanderJustif(p,{action:"Réactivation",titre:"Réactiver — "+p.code,dateProposee:p.declenchement==="Compteur"?undefined:(p.date>todayStr()?p.date:todayStr()),changement:({date})=>({suspendu:null,...(date?{date}:{})})})}>Réactiver le plan</Btn><Btn cls="bg-rose-700 hover:bg-rose-600 text-white text-xs" onClick={()=>demanderJustif(p,{action:"Désactivation définitive",titre:"Désactiver définitivement — "+p.code,changement:({motif,le})=>({suspendu:{le,motif:motif.trim(),par:user,definitif:true}})})}>Désactiver définitivement</Btn></>
     : <Btn cls="bg-amber-700 hover:bg-amber-600 text-white text-xs" onClick={()=>demanderJustif(p,{action:"Désactivation",titre:"Désactiver temporairement — "+p.code,changement:({motif,le})=>({suspendu:{le,motif:motif.trim(),par:user}})})}>Désactiver temporairement</Btn>}
     {!p.suspendu && <Btn cls="bg-rose-700 hover:bg-rose-600 text-white text-xs" onClick={()=>demanderJustif(p,{action:"Désactivation définitive",titre:"Désactiver définitivement — "+p.code,changement:({motif,le})=>({suspendu:{le,motif:motif.trim(),par:user,definitif:true}})})}>Désactiver définitivement</Btn>}
    </div>;})()}
    <PlanForm periodesEnPlus={planning.map(p=>p.periode)} mode={planModal.mode} item={planModal.item} compteurs={visCompteurs} systemsList={planModal.mode==="edit"?systemsList:systemesUnite} equipements={equipements.filter(e=>e.unit===unit&&sysOk(e.system))} treeStruct={planModal.mode==="edit"?treeStruct:arbreUnite} unit={unit} niveaux={niveauxPlan} inter={interAll} pieces={piecesU} onSubmit={unSeul(savePlan)}/>
   {planModal.mode==="edit" && (()=>{const p=planning.find(x=>x.code===planModal.item.code)||planModal.item;
     if(sansValidation(p)) return <ZoneSuppression quoi={"le plan "+p.code} bloque={blocage.plan(p)} onSupprimer={()=>supprimer.plan(p.code)}/>;
     if(p.demandeSuppression) return <div className="mt-3 text-sm text-amber-400">Suppression demandée par {p.demandeSuppression.par} : en attente de l'expert DG.</div>;
     return <div className="mt-3 flex justify-end">{blocage.plan(p)?<span className="text-xs text-slate-500">Suppression impossible : {blocage.plan(p)}</span>
       :<Btn cls="bg-rose-700 hover:bg-rose-600 text-white text-xs" onClick={()=>demanderJustif(p,{action:"Demande de suppression",titre:"Demander la suppression — "+p.code,changement:({motif,le})=>({demandeSuppression:{le,motif:motif.trim(),par:user,parId:session.id}})})}>Demander la suppression</Btn>}</div>;})()}
    {planModal.mode==="edit" && <div className="mt-3"><HistoriquePlan titre="Historique de ce plan" onJoindre={joindreRapport} planning={planning.filter(x=>x.code===planModal.item.code)}/></div>}
  </Modal>}
  {justifPlan && <JustifPlan {...justifPlan} onFermer={()=>setJustifPlan(null)}/>}

  {interModal && <Modal wide title={interModal.mode==="edit"?"Modifier l'intervenant — "+interModal.item.nom:"Ajouter un intervenant"} onClose={()=>setInterModal(null)}>
   <InterForm mode={interModal.mode} item={interModal.item} existing={inter} systemsList={systemsList} onSubmit={saveInter}/>
   {interModal.mode==="edit" && <ZoneSuppression quoi={"l'intervenant "+interModal.item.nom} bloque={blocage.personne(interModal.item.nom)} onSupprimer={()=>supprimer.intervenant(interModal.item.mat)}/>}
  </Modal>}

  {achatModal && <Modal title="Nouvel achat / réapprovisionnement" onClose={()=>setAchatModal(null)}>
   <AchatForm pieces={piecesU} prefill={achatModal.prefill} onSubmit={addAchat}/>
  </Modal>}

  {dechargeModal && <Modal title="Décharge — Outillage / Consommable" onClose={()=>setDechargeModal(null)}>
   <DechargeForm pieces={piecesU.filter(p=>p.categorie!=="Pièce")} inter={interUnite} bts={bts.filter(b=>b.etat!=="Clôturé"&&kpiUnitOf(b.eq,equipements)===unit)} prefill={dechargeModal.prefill} onSubmit={unSeul(addDecharge)}/>
  </Modal>}

  {pieceForm && <Modal wide title={pieceForm.mode==="edit"?"Modifier — "+pieceForm.piece.code+" "+pieceForm.piece.nom:pieceForm.modele?"Pièce de remplacement de "+pieceForm.modele.code:"Ajouter — "+pieceForm.categorie} onClose={()=>{setPieceForm(null);setRemplacement(null);}}>
   <ArticleForm unitesStock={unitesStock} onSaveUnites={sa?saveUnitesStock:undefined} mode={pieceForm.mode} piece={pieceForm.piece} categorie={pieceForm.categorie} modele={pieceForm.modele} piecesUnite={piecesU} onSubmit={unSeul(savePiece)}/>
   {pieceForm.mode==="edit" && <ZoneSuppression quoi={"l'article "+pieceForm.piece.code+(pieceForm.piece.stock>0?" (stock actuel : "+pieceForm.piece.stock+")":"")} bloque={blocage.article(pieceForm.piece)} onSupprimer={()=>supprimer.article(pieceForm.piece.code)}/>}
  </Modal>}

  {pieceModal && <Modal title={"Fiche "+pieceModal.categorie+" — "+pieceModal.code} onClose={()=>setPieceModal(null)}>
   <div className="text-sm space-y-3">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
     <div><span className="text-slate-500">Nom :</span> {pieceModal.nom}</div>
     <div><span className="text-slate-500">Catégorie :</span> {pieceModal.categorie}</div>
     <div><span className="text-slate-500">Code :</span> {pieceModal.code}</div>
     <div><span className="text-slate-500">Référence :</span> {pieceModal.ref}</div>
     {ARTICLES_COMMUNS && <div><span className="text-slate-500">Code ART :</span> {pieceModal.codeArt||"—"}</div>}
     <div><span className="text-slate-500">N° Série :</span> {pieceModal.serie}</div>
     <div><span className="text-slate-500">Prix unitaire :</span> {pieceModal.prix.toLocaleString()} DA</div>
     <div><span className="text-slate-500">Stock actuel :</span> {pieceModal.stock} {pieceModal.uniteStock||""}</div>
     <div><span className="text-slate-500">Seuils :</span> min {pieceModal.min} / max {pieceModal.max}</div>
    </div>
    <div className="border-t border-slate-700 pt-2">
     <div className="text-xs text-slate-400 font-medium mb-1">Constructeur</div>
     <div className="text-xs text-slate-300">{pieceModal.constructeur.nom} — {pieceModal.constructeur.contact}<br/>{pieceModal.constructeur.tel} — {pieceModal.constructeur.email}</div>
    </div>
    <div className="border-t border-slate-700 pt-2">
     <div className="text-xs text-slate-400 font-medium mb-1">Fournisseur 1</div>
     <div className="text-xs text-slate-300">{pieceModal.fourn1.nom} — {pieceModal.fourn1.tel} — {pieceModal.fourn1.email}</div>
    </div>
    {pieceModal.fourn2.nom && <div className="border-t border-slate-700 pt-2">
     <div className="text-xs text-slate-400 font-medium mb-1">Fournisseur 2</div>
     <div className="text-xs text-slate-300">{pieceModal.fourn2.nom} — {pieceModal.fourn2.tel} — {pieceModal.fourn2.email}</div>
    </div>}
    <div className="border-t border-slate-700 pt-2">
     {(()=>{const mv=pieceModal.mouvements||[];const isSortie=m=>m.type==="Sortie"||m.type==="Décharge";
      const Ligne=({m})=><div className="text-xs text-slate-300 flex justify-between gap-2"><span>{m.date} — {m.type}{m.ref?" ("+m.ref+")":""}{m.detail?" — "+m.detail:""}</span><span>Qté {m.qte}</span></div>;
      const ent=mv.filter(m=>!isSortie(m)),sor=mv.filter(isSortie);
      return <><div className="text-xs text-emerald-400 font-medium mb-1">Entrées (achats / retours)</div>
       {ent.length===0?<div className="text-xs text-slate-500">Aucune entrée.</div>:ent.map((m,i)=><Ligne key={i} m={m}/>)}
       <div className="text-xs text-rose-400 font-medium mt-3 mb-1">Sorties ({pieceModal.categorie==="Pièce"?"bons de sortie":"décharges"})</div>
       {sor.length===0?<div className="text-xs text-slate-500">Aucune sortie.</div>:sor.map((m,i)=><Ligne key={i} m={m}/>)}</>;})()}
    </div>
    {(()=>{const pv=pieces.find(x=>x.code===pieceModal.code)||pieceModal;
     return <FichesTechniques key={pv.code} collection="pieces" libelle="Pièce" item={pv} tous={piecesU} lectureSeule={lecture||!tabOk(4)||!fait(4,"modifier")}
      onObsolescence={(o)=>marquerObsolescence(pv.code,o)} onOuvrir={(c)=>{const p=pieces.find(x=>x.code===c); if(p) setPieceModal(p);}}
      onCreerRemplacant={!lecture&&tabOk(4)&&fait(4,"creer")&&fait(4,"modifier")?(o)=>{setRemplacement({collection:"pieces",ancien:pv.code,obsolescence:o});setPieceForm({mode:"add",categorie:pv.categorie,modele:pv});setPieceModal(null);}:undefined}/>;})()}
    <div className="flex justify-end gap-2 flex-wrap"><Btn cls="bg-emerald-700 hover:bg-emerald-600" onClick={()=>{setAchatModal({prefill:pieceModal.code});setPieceModal(null);}}>Nouvel achat</Btn>{pieceModal.categorie!=="Pièce" && <Btn cls="bg-amber-700 hover:bg-amber-600" onClick={()=>{setDechargeModal({prefill:pieceModal.code});setPieceModal(null);}}>Décharge</Btn>}<Btn cls="bg-sky-700 hover:bg-sky-600" onClick={()=>{setPieceForm({mode:"edit",piece:pieceModal});setPieceModal(null);}}>Modifier</Btn><Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>setPieceModal(null)}>Fermer</Btn></div>
   </div>
  </Modal>}
 </div>);
}

/* ===== Accueil : tableau de bord (menus favoris, infos DI / OT, alertes, planning) =====
   N'affiche que les blocs des volets autorisés pour le compte connecté. */
