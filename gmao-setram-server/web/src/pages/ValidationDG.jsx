// Validation :
//  - le responsable maintenance (responsable système / administrateur UO) valide (ou fait reprendre, avec un motif)
//    les OT clôturés de son périmètre ;
//  - l'expert DG valide les référentiels (arborescence en une seule validation, plans préventifs) de ses systèmes, toutes unités ;
//  - les chargés et responsables maintenance adressent à l'expert DG des demandes d'expertise / d'assistance.
// Le serveur contrôle chaque changement (profils-core.js) ; toute modification ultérieure par une unité remet
// l'élément « À valider ».
import React,{useState} from "react";
import {parcourir,libelleProfondeur} from "../../../server/src/arbre-core.js";
import {Badge,Btn,Card,ExportBtn,KPI} from "../ui/base.jsx";
import {exporterXlsx} from "../excel.js";
import {api} from "../api.js";
import {typesModif} from "../lib/historiquePlan.js";
import {FichePlan} from "./HistoriquePlan.jsx";
import {sansValidation} from "../../../server/src/profils-core.js";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";
import {DemandesExpertise} from "./DemandesExpertise.jsx";

const maintenant=()=>new Date().toISOString().slice(0,16).replace("T"," ");

function Ligne({e,avecModif,onOuvrir,onValider,onReprendre}){
 const [motif,setMotif]=useState(null);
 return (<tr className="border-t border-slate-700 align-top" data-testid={"val-"+e.code}>
  <td className="py-1.5">{onOuvrir?<button type="button" className="text-sky-400 hover:underline text-left" onClick={onOuvrir}>{e.code}</button>:e.code}
   </td>
  <td className="text-xs text-slate-400">{e.unite||"—"}</td><td className="text-xs text-slate-400">{e.systeme||"—"}</td>
  <td className="text-sm">{e.titre}{e.detail&&<div className="text-xs text-slate-400 max-w-md">{e.detail}</div>}
   {(e.rapports||[]).map(f=><a key={f.id} className="block text-xs text-sky-400 underline" href={api.fileUrl(f.id,{telecharger:true})} download={f.name}>📎 {f.name}</a>)}</td>
  {avecModif&&<td className="text-xs text-amber-400">{(e.modifs||[]).length?e.modifs.map(x=><div key={x} className="whitespace-nowrap">{x}</div>):"—"}</td>}
  <td className="text-xs text-slate-400 whitespace-nowrap">{e.date||""}</td>
  <td><Badge t={e.v?.etat||"À valider"}/>{e.v?.motif&&<div className="text-xs text-rose-300 mt-0.5 max-w-xs">{e.v.motif}</div>}</td>
  <td className="text-right">
   {motif===null
    ? <div className="flex gap-1 justify-end"><Btn cls="bg-emerald-600 hover:bg-emerald-500 text-xs text-white" onClick={onValider}>Valider</Btn>
       <Btn cls="bg-rose-700 hover:bg-rose-600 text-xs text-white" onClick={()=>setMotif("")}>À reprendre</Btn></div>
    : <div className="flex gap-1 justify-end items-center">
       <input autoFocus aria-label={"Motif pour "+e.code} value={motif} onChange={x=>setMotif(x.target.value)} placeholder="Motif (obligatoire)" className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs w-48"/>
       <Btn cls={motif.trim()?"bg-rose-700 hover:bg-rose-600 text-xs text-white":"bg-slate-700 text-slate-500 text-xs"} onClick={()=>{ if(motif.trim()) onReprendre(motif.trim()); }}>Envoyer</Btn>
       <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={()=>setMotif(null)}>Annuler</Btn></div>}
  </td>
 </tr>);
}

function Groupe({titre,liste,vide,avecModif,onOuvrir,onValider,onReprendre}){
 const fc=useFiltres(liste,[{h:"Code",v:e=>e.code},{h:"Unité",v:e=>e.unite},{h:"Système",v:e=>e.systeme},{h:"Élément",v:e=>e.titre},...(avecModif?[{h:"Type de modification",v:e=>e.modifs||[]}]:[]),{h:"Date",v:e=>e.date},{h:"État",v:e=>e.v?.etat||"À valider"}]);
 // « Tout valider » ne porte que sur les lignes affichées par les filtres
 const aValider=fc.lignes.filter(e=>e.v?.etat!=="À reprendre"&&!e.obj?.demandeSuppression);   // les suppressions se valident une par une
 return (<Card>
  <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
   <h2 className="font-semibold text-slate-100">{titre} <span className="text-slate-500 font-normal">({liste.length})</span></h2>
   {aValider.length>1 && <Btn cls="bg-emerald-700 hover:bg-emerald-600 text-xs text-white" onClick={()=>{ if(window.confirm("Valider les "+aValider.length+" éléments affichés de « "+titre+" » ?")) aValider.forEach(onValider); }}>Tout valider</Btn>}
  </div>
  {liste.length===0 ? <div className="text-xs text-slate-500">{vide}</div> :
  <div className="overflow-x-auto"><EffacerFiltres f={fc}/><table className="w-full text-sm">
   <thead className="text-xs"><Entetes f={fc} actions/></thead>
   <tbody>{fc.lignes.map(e=><Ligne key={e.code} e={e} avecModif={avecModif} onOuvrir={onOuvrir?()=>onOuvrir(e):null} onValider={()=>onValider(e)} onReprendre={(m)=>onReprendre(e,m)}/>)}</tbody>
  </table></div>}
 </Card>);
}

export function ValidationDG({user,bts,equipements,onSupprimerPlan,planning,treeStruct,uniteDe,systemeDe,onSaveOT,onSaveEquip,onSavePlan,onSaveSous,onOuvrirOT,onOuvrirEquip,
  valideOT=true,valideRef=true,valideArbo=valideRef,validePlans=valideRef,demandesProps=null}){
 const [fiche,setFiche]=useState(null);
 const enAttente=(v)=>v&&(v.etat==="À valider"||v.etat==="À reprendre");
 const ots=bts.filter(b=>b.etat==="Clôturé"&&enAttente(b.validationDG))   // un OT « à reprendre » revient « À clôturer » : il réapparaît à sa nouvelle clôture
 .map(b=>({code:b.code,v:b.validationDG,unite:uniteDe(b.eq),systeme:systemeDe(b.eq),date:b.dateCloture||"",
  titre:b.eq+" — "+(b.nom||""),detail:[b.type,b.panne&&b.panne!=="-"?"Panne : "+b.panne:"",b.cause&&b.cause!=="-"?"Cause : "+b.cause:"",b.effet&&b.effet!=="-"?"Action : "+b.effet:""].filter(Boolean).join(" · "),obj:b}));
 // Arborescence : UNE seule validation pour tout ce qui a été ajouté dans l'arbre, du sous-système jusqu'au niveau le plus profond
 // (valider un équipement valide aussi ses sous-équipements et sous-sous-équipements, qui en font partie).
 const feuilles=(e)=>{const l=[];parcourir(e,(n,anc,prof)=>l.push({niveau:libelleProfondeur(prof),code:n.code,nom:n.nom}));return l;};
 const arboEq=equipements.filter(e=>enAttente(e.validationDG)).map(e=>({kind:"equipement",niveau:"Équipement",code:e.code,v:e.validationDG,unite:e.unit,systeme:e.system,date:String(e.validationDG.depuis||"").slice(0,10),
  titre:"Équipement · "+e.nom,detail:feuilles(e).map(x=>x.niveau+" "+x.code+(x.nom?" — "+x.nom:"")).join(" ; "),obj:e}));
 const arboSous=Object.entries(treeStruct||{}).flatMap(([sys,l])=>(l||[]).filter(s=>enAttente(s.validationDG)).map(s=>({kind:"sousSysteme",niveau:"Sous-système",code:sys+"."+s.code,v:s.validationDG,unite:"Toutes",systeme:sys,date:String(s.validationDG.depuis||"").slice(0,10),titre:"Sous-système · "+s.sub,obj:{sys,s}})));
 const arbo=[...arboSous,...arboEq].sort((a,b)=>String(a.systeme).localeCompare(String(b.systeme))||String(a.code).localeCompare(String(b.code)));
 // au compteur : un élément jamais validé est aussi à valider (données antérieures à la validation)
 const aVoir=(x,cpt)=>enAttente(x.validationDG)||(cpt&&!x.validationDG);
 // changements depuis la dernière validation (un rapport joint après coup compte aussi)
 const recents=(p)=>{const d=Date.parse(p.validationDG?.depuis||"")-300000;
  return (p.historique||[]).filter(h=>Date.parse(h.le)>=d||Date.parse(h.joint?.le)>=d);};
 const changements=(p)=>{
  return recents(p).map(h=>h.action+" par "+h.par+(h.motif?" : "+h.motif:"")+((h.detail||[]).length?" ("+h.detail.join(" ; ")+")":""));};
 const demande=(x)=>x.demandeSuppression?["SUPPRESSION DEMANDÉE par "+x.demandeSuppression.par+(x.demandeSuppression.motif?" : "+x.demandeSuppression.motif:"")]:[];
 // ce qui a été modifié, d'après le journal du plan : une étiquette par rubrique
 const modifsDe=(p)=>typesModif(recents(p));
 // un plan figure dans un seul groupe : le changement le plus lourd l'emporte (le détail les liste tous)
 const typeDe=(p)=>{const a=recents(p).map(h=>h.action);
  if(p.demandeSuppression) return "suppression";
  if(p.validationDG?.ajout||!p.validationDG) return "ajout";
  if(p.suspendu||a.some(x=>x.startsWith("Désactivation")||x==="Réactivation")) return "desactivation";
  return "modification";};
 const plans=planning.filter(p=>!sansValidation(p)&&aVoir(p,p.declenchement==="Compteur")).map(p=>({code:p.code,v:p.validationDG,unite:p.unit,systeme:p.sys,date:String(p.validationDG?.depuis||"").slice(0,10),rapports:recents(p).filter(h=>h.fichier).map(h=>h.fichier),
  titre:p.eq+" — "+(p.nom||""),type:typeDe(p),modifs:modifsDe(p),detail:[...demande(p),...changements(p),p.declenchement==="Compteur"?"Tous les "+p.pas+" (compteur "+p.compteur+"), alerte "+p.seuil+" %, dernier passage "+p.valeurDernier:p.periode,p.suspendu?"DÉSACTIVÉ":"",(p.taches||[]).length+" tâche(s)",p.fmp?"FMP "+(p.fmp.ref||p.fmp.fichier||""):""].filter(Boolean).join(" · "),obj:p}));
 const v=(etat,motif)=>({etat,par:user,le:maintenant(),...(motif?{motif}:{})});
 // export Excel : une feuille par liste visible sur la page (selon le profil)
 const feuille=(nom,titre,liste)=>({nom,titre,
  colonnes:[{h:"Code"},{h:"Unité"},{h:"Système"},{h:"Élément",max:60},{h:"Détail",max:80},{h:"Date",t:"date"},{h:"État"},{h:"Motif de reprise",max:60}],
  lignes:liste.map(e=>[e.code,e.unite,e.systeme,e.titre,e.detail,e.date,e.v?.etat||"À valider",e.v?.motif])});
 const exporter=()=>exporterXlsx({fichier:"Validation",feuilles:[
  ...(valideOT?[feuille("OT clôturés","OT clôturés à valider",ots)]:[]),
  ...(demandesProps?[{nom:"Demandes d'expertise",titre:"Demandes d'expertise et d'assistance",
   colonnes:[{h:"Code"},{h:"Type"},{h:"Urgence"},{h:"Unité"},{h:"Système"},{h:"Équipement"},{h:"OT lié"},{h:"Objet",max:50},{h:"Description du problème",max:80},{h:"Demandeur"},{h:"Date",t:"datetime"},{h:"État"},{h:"Réponse de la DG",max:80},{h:"Répondu par"},{h:"Date réponse",t:"datetime"},{h:"Documents joints",max:60}],
   lignes:demandesProps.demandes.map(d=>[d.code,d.type,d.urgence,d.unit,d.system,d.eq,d.ot,d.objet,d.probleme,d.demandeur,d.le,d.etat,d.reponse,d.reponduPar,d.reponduLe,(d.fichiers||[]).map(x=>x.nom).join("\n")])}]:[]),
  ...(valideArbo?[feuille("Arborescence","Arborescence à valider",arbo)]:[]),...(validePlans?[feuille("Plans préventifs","Plans préventifs à valider",plans.map(p=>p.modifs.length?{...p,detail:"Modifié : "+p.modifs.join(", ")+" · "+p.detail}:p))]:[])]});
 return (<div className="space-y-5" data-testid="validation-dg-page">
  {(valideOT||valideArbo||validePlans||demandesProps)&&<div className="flex justify-end"><ExportBtn onClick={exporter}/></div>}
  {(valideOT||valideArbo||validePlans)&&<KPI items={[...(valideOT?[["OT clôturés à valider",ots.length,"text-amber-400"]]:[]),...(valideArbo?[["Arborescence",arbo.length,"text-amber-400"]]:[]),...(validePlans?[["Plans préventifs",plans.length,"text-amber-400"]]:[])]}/>}
  {valideOT&&<div className="text-xs text-slate-400">Validation des OT clôturés par le responsable maintenance, sur votre périmètre (unités et systèmes). « À reprendre » renvoie l'OT « À clôturer » avec votre motif ; le chargé du système est prévenu.</div>}
  {(valideArbo||validePlans)&&<div className="text-xs text-slate-400">Référentiels de vos systèmes, toutes unités. « À reprendre » renvoie l'élément à l'unité avec votre motif ; le chargé et le responsable du système sont prévenus. Toute modification faite ensuite par l'unité le remet « À valider ».</div>}
  {valideOT&&<Groupe titre="OT clôturés" liste={ots} vide="Aucun OT clôturé en attente de validation." onOuvrir={(e)=>onOuvrirOT(e.code)}
   onValider={(e)=>onSaveOT({...e.obj,validationDG:v("Validé")})} onReprendre={(e,m)=>onSaveOT({...e.obj,etat:"À clôturer",validationDG:v("À reprendre",m)})}/>}
  {demandesProps&&<DemandesExpertise {...demandesProps}/>}
  {valideArbo&&<Groupe titre="Arborescence (sous-systèmes, équipements, sous-équipements, sous-sous-équipements)" liste={arbo} vide="Rien à valider dans l'arborescence."
   onOuvrir={(e)=>e.kind==="equipement"?onOuvrirEquip(e.obj):null}
   onValider={(e)=>e.kind==="equipement"?onSaveEquip({...e.obj,validationDG:v("Validé")}):onSaveSous(e.obj.sys,{...e.obj.s,validationDG:v("Validé")})}
   onReprendre={(e,m)=>e.kind==="equipement"?onSaveEquip({...e.obj,validationDG:v("À reprendre",m)}):onSaveSous(e.obj.sys,{...e.obj.s,validationDG:v("À reprendre",m)})}/>}
  {validePlans&&<>
  <h2 className="font-semibold text-slate-100">Plans préventifs <span className="text-slate-500 font-normal">({plans.length})</span></h2>
  {[["desactivation","Désactivation / réactivation de plan"],["modification","Modification de plan"],["ajout","Ajout de plan"],["suppression","Suppression de plan"]].map(([type,titre])=>
   <Groupe key={type} titre={titre} onOuvrir={(e)=>setFiche(e.obj)} avecModif={type==="modification"} liste={plans.filter(p=>p.type===type)} vide="Rien en attente."
    onValider={(e)=>e.obj.demandeSuppression?onSupprimerPlan(e.obj.code):onSavePlan({...e.obj,validationDG:v("Validé")})}
    onReprendre={(e,m)=>onSavePlan({...e.obj,validationDG:{...v("À reprendre",m),...(e.v?.ajout?{ajout:true}:{})}})}/>)}
</>}
  {fiche&&<FichePlan plan={fiche} onFermer={()=>setFiche(null)}/>}
 </div>);
}
