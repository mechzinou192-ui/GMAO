// Suivi des OT (préventifs et correctifs) : réalisés, rattrapés, non réalisés, justifications. Logique pure et testée.
import {fmtD,parseD,todayStr} from "./dates.js";
import {estOTPreventif,planAbsorbant,tRegul,tRes} from "./preventif.js";
import {isCompteurPlan} from "./compteurs.js";
import {visitesSautees} from "./suiviPreventif.js";
import {DELAI_AFFICHAGE_CORRECTIF_JOURS,DELAI_JUSTIF_CORRECTIF_JOURS,DELAI_JUSTIF_JOURS,libelleBlocage,libelleCause} from "../../../server/src/justif-core.js";

const jours=(a,b)=>Math.round((parseD(b)-parseD(a))/86400000);
export const datePrevue=(b)=>String(b.echeance||b.dateGeneration||"").slice(0,10);
export const dureeTxt=(n)=>{if(!n) return ""; if(n<31) return n+" jour"+(n>1?"s":""); const m=Math.floor(n/30), j=n%30; return m+" mois"+(j?" "+j+" j":"");};

// nature : "preventif" (OT + visites sans OT) ou "correctif" (OT correctifs seulement)
export function lignesOT({maintenant,nature="preventif",planning=[],bts=[],aujourdhui=todayStr(),tolerance=0}){
 const prev=nature==="preventif", plans=new Map(planning.map(p=>[p.code,p])), out=[];
 const statutDe=(ech,fait,attente,heures=null)=>{
  const retard=heures!==null?Math.floor(heures/24):ech?Math.max(0,jours(ech,fait||aujourdhui)):0;
  if(fait) return {retard,statut:retard>Math.max(tolerance,seuils.seuilRattrape-1)?"Rattrapé":"Réalisé dans l'échéance"};
  if(prev?ech>=aujourdhui:ech>aujourdhui) return {retard:0,statut:"À venir"};
  return {retard,statut:retard>Math.max(tolerance,seuils.seuilRetard-1)?(attente?"Non réalisé — attente pièce":"Non réalisé — autre cause"):"En cours (dans la tolérance)"};
 };
 // seuils (en jours) : affichage des rattrapés, affichage des retards encore ouverts, justification
 const seuils={seuilRattrape:prev?DELAI_JUSTIF_JOURS:DELAI_AFFICHAGE_CORRECTIF_JOURS,seuilRetard:prev?0:DELAI_AFFICHAGE_CORRECTIF_JOURS,seuilJustif:prev?DELAI_JUSTIF_JOURS:DELAI_JUSTIF_CORRECTIF_JOURS};
 for(const b of bts){
  if(estOTPreventif(b)!==prev||b.etat==="Annulé") continue;
  const p=plans.get(b.plan);
  // correctif (rien n'est planifié) : retard entre la création du BT et la date d'intervention ; en attente pièce, il court toujours
  const ech=prev?datePrevue(b):String(b.dateGeneration||b.echeance||"").slice(0,10);
  const cloture=b.etat==="Clôturé"?String(b.dateCloture||"").slice(0,10):"";
  const fait=prev?cloture:b.etat==="En attente pièce"?"":String(b.dateIntervention||"").slice(0,10)||cloture;
  // correctif : délai à l'heure près quand les deux heures sont connues, sinon en jours de calendrier
  let heures=null;
  if(!prev){
   const debut=instant(b.dateGeneration);
   const fin=fait?(b.dateIntervention?instant(b.dateIntervention,b.heureIntervention):instant(b.dateCloture)):(maintenant??NaN);
   const h=(fin-debut)/36e5;
   heures=Number.isFinite(h)?Math.max(0,Math.floor(h)):Math.max(0,Math.round((Date.parse(fait||aujourdhui)-Date.parse(ech))/864e5)*24);
  }
  const s=statutDe(ech,fait,b.etat==="En attente pièce"||b.justif?.categorie==="piece",heures);
  out.push({cle:"OT|"+b.code,ot:b.code,plan:b.plan||"",eq:b.eq,nom:b.nom,assigne:b.assigne||"",echeance:ech,faitLe:fait,etatOT:b.etat,justif:b.justif||null,
   attentePiece:b.etat==="En attente pièce",taches:b.taches||[],periode:p?p.periode:"",...seuils,heures,...s});
 }
 if(prev) for(const p of planning){
  const visite=(d,cle)=>{const j=(p.justifs||{})[d]||null; out.push({cle,ot:"",plan:p.code,eq:p.eq,nom:p.nom,assigne:(p.assignes||[]).join(", "),echeance:d,faitLe:"",etatOT:"Sans OT",justif:j,attentePiece:false,taches:[],periode:isCompteurPlan(p)?"Compteur":p.periode,...seuils,...statutDe(d,"",j?.categorie==="piece")});};
  for(const m of p.manquees||[]) visite(m.date,"M|"+p.code+"|"+m.date);
  if(p.termine||p.suspendu||!p.date) continue;
  if(!bts.some(b=>b.plan===p.code&&b.etat!=="Clôturé"&&b.etat!=="Annulé")&&!planAbsorbant(p,planning)) visite(p.date,"P|"+p.code+"|"+p.date);
  for(const d of visitesSautees(p,planning,aujourdhui)) if(!(p.manquees||[]).some(m=>m.date===d)) visite(d,"S|"+p.code+"|"+d);
 }
 return out.sort((a,b)=>String(a.echeance).localeCompare(String(b.echeance)));
}

export const estNonRealise=(l)=>l.statut.startsWith("Non réalisé");
// justification demandée seulement à partir de ce délai de retard (OT rattrapé ou encore ouvert)
export const justifValable=(l)=>!!l.justif&&l.justif.validation?.statut!=="renvoyée";
// instant (ms) ; les horodatages de l'application sont en UTC, l'heure d'intervention saisie est locale
const instant=(x,heure)=>{const j=String(x||"").slice(0,10), h=heure||String(x||"").slice(11,16); return j&&h?new Date(j+"T"+h+(heure?"":"Z")).getTime():NaN;};
export const delaiMoyen=(liste)=>{const h=liste.filter(l=>l.faitLe&&l.heures!=null).map(l=>l.heures); return h.length?Math.round(h.reduce((a,b)=>a+b,0)/h.length):null;};
export function topEquipements(liste){
 const m=new Map();
 for(const l of liste){const k=l.eq+(l.nom?" — "+l.nom:""); m.set(k,(m.get(k)||0)+1);}
 return [...m].map(([eq,n])=>({eq,n})).sort((a,b)=>b.n-a.n).slice(0,10);
}
export const aJustifierOT=(l)=>l.retard>=l.seuilJustif;
const dans=(d,du,au)=>!!d&&(!du||d>=du)&&(!au||d<=au);

// Vue d'une période : les visites prévues, les récupérations faites dans la période, et le bilan.
export function vuePeriode(lignes,{du="",au="",aujourdhui=todayStr()}={}){
 const prevues=lignes.filter(l=>dans(l.echeance,du,au)&&l.statut!=="À venir");
 // récupérés : clôturés pendant la période, même si leur date prévue est antérieure
 const rattrape=(l)=>l.statut==="Rattrapé"&&l.retard>=l.seuilRattrape;
 const recuperes=lignes.filter(l=>rattrape(l)&&dans(l.faitLe,du,au));
 // prévus (ou créés) dans la période mais rattrapés en dehors
 const rattrapesHors=prevues.filter(l=>rattrape(l)&&!dans(l.faitLe,du,au));
 const ouverts=(st)=>prevues.filter(l=>l.statut===st&&l.retard>=l.seuilRetard);
 const piece=ouverts("Non réalisé — attente pièce"), autre=ouverts("Non réalisé — autre cause");
 const aTemps=prevues.filter(l=>l.statut==="Réalisé dans l'échéance").length;
 return {prevues,recuperes,rattrapesHors,piece,autre,bilan:{planifies:prevues.length,aTemps,enCours:prevues.filter(l=>l.statut==="En cours (dans la tolérance)").length,recuperesPrevus:prevues.filter(rattrape).length,
  nonRealises:piece.length+autre.length,piece:piece.length,autre:autre.length,
  tauxPiece:prevues.length?Math.round(piece.length/prevues.length*1000)/10:null,
  tauxRealisation:prevues.length?Math.round(prevues.filter(l=>l.faitLe).length/prevues.length*100):null,
  sansJustif:prevues.filter(l=>aJustifierOT(l)&&!l.justif).length}};
}

// Tâches « Non OK » (ou jamais contrôlées sur un OT non réalisé), avec leur justification et le numéro d'OT.
export function tachesNonRealisees(lignes){
 return lignes.flatMap(l=>l.taches.map((t,i)=>{
  const r=tRegul(t), res=t.res||(t.fait?"OK":null);
  if(res!=="NOK"&&!(res===null&&estNonRealise(l))) return null;
  return {cle:l.cle+"|"+i,ot:l.ot,eq:l.eq,nom:l.nom,echeance:l.echeance,tache:t.lib,recupere:!!r&&tRes(t)==="OK",
   justif:res==="NOK"?(t.com||""):(l.justif?libelleCause(l.justif)+" — "+l.justif.com:""),regul:r?r.com:""};
 }).filter(Boolean));
}

export function topCauses(lignes){
 const m=new Map();
 for(const l of lignes){const k=l.justif?libelleCause(l.justif)+(l.justif.categorie==="piece"?" ("+libelleBlocage(l.justif)+")":""):"Non justifié"; m.set(k,(m.get(k)||0)+1);}
 const total=lignes.length;
 return [...m].map(([cause,n])=>({cause,n,part:Math.round(n/total*100)})).sort((a,b)=>b.n-a.n);
}

export const moisBornes=(m)=>{const [y,mm]=m.split("-").map(Number); return [m+"-01",fmtD(new Date(y,mm,0))];};
