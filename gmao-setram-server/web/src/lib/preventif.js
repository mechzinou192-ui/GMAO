// Maintenance préventive : périodicités, occurrences d'un plan, génération d'un OT préventif.
import {defPeriode,PERIODES_LISTE,addMonths,fmtD,occurrence,parseD,periodeJours,stepDate,todayStr} from "./dates.js";
export const PERIODES=PERIODES_LISTE;
export function prochaineEcheance(dateStr,per){
 let n=stepDate(parseD(dateStr),per);
 if(fmtD(n)<todayStr()) n=stepDate(parseD(todayStr()),per);   // échéance passée : on repart d'aujourd'hui
 return fmtD(n);
}
// Plan « sur une période » : du debut à la fin, avec un intervalle choisi par l'utilisateur (tous les N jours / semaines / mois)
export const isPeriodePlan=(p)=>!!(p&&p.debut&&p.fin&&p.intervalle);
export function libIntervalle(iv){const n=Math.max(1,Number(iv.n)||1);return n===1?"Chaque "+({jours:"jour",semaines:"semaine",mois:"mois"}[iv.unite]):"Tous les "+n+" "+iv.unite;}
export function occurrencesPlan(p){
 const out=[]; if(!isPeriodePlan(p)) return out;
 const n=Math.max(1,Number(p.intervalle.n)||1), u=p.intervalle.unite, b=parseD(p.debut), fin=parseD(p.fin);
 for(let k=0;k<1000;k++){
  let d=new Date(b);
  if(u==="jours") d.setDate(d.getDate()+k*n);
  else if(u==="semaines") d.setDate(d.getDate()+k*n*7);
  else d=addMonths(b,k*n);
  if(d>fin) break;
  out.push(fmtD(d));
 }
 return out;
}
export const buildBTPrev=(pl,code,dateGeneration)=>({code,di:null,plan:pl.code,eq:pl.eq,nom:pl.nom,type:"Préventive",consigne:"Plan "+pl.code+" — "+pl.periode+" ("+pl.taches.length+" tâches)",horaire:pl.horaire||"Jour",consignation:pl.consignation||"Non",assigne:(pl.assignes||[]).join(", "),assignes:pl.assignes||[],echeance:pl.date,dateGeneration,
 taches:pl.taches.map(t=>({lib:t,res:null,com:""})),detection:0,gravite:0,dureeIntervention:0,tempsLogistique:0,panne:"-",cause:"-",effet:"-",intervenants:[],pieces:[],outillage:(pl.outillage||[]).map(x=>({...x})),consommables:(pl.consommables||[]).map(x=>({...x})),...(pl.fmp?{fmp:{...pl.fmp}}:{}),...(pl.piecesPrevues&&pl.piecesPrevues.length?{piecesPrevues:pl.piecesPrevues.map(x=>({...x}))}:{}),etat:"En cours"});
// Nature d'un OT : préventif (issu d'un plan ou de type « Préventive ») ou correctif (issu d'une DI ou hors DI correctif)
export const estOTPreventif=(b)=>!!b&&(b.type==="Préventive"||!!b.plan);
// Régularisation : une tâche « Non OK » dont le problème a été réglé repasse « OK » avec une 2e justification
// (la justification d'origine est conservée dans t.com ; la régularisation dans t.regul = {com, par, le}).
export const tRegul=(t)=>t&&t.regul&&String(t.regul.com||"").trim()?t.regul:null;
export const tRes=(t)=>tRegul(t)?"OK":(t.res||(t.fait?"OK":null));
export const avancement=(b)=>{const t=b.taches||[];return t.length?Math.round(t.filter(x=>tRes(x)==="OK").length/t.length*100):null;};
export function datesPlanDansPlage(p,deb,fin){
 const out=[]; if(p.termine||p.suspendu||!p.date) return out;
 if(p.declenchement==="Compteur") return p.date>=deb&&p.date<=fin?[p.date]:[];   // plan compteur : date estimée unique
 if(isPeriodePlan(p)) return occurrencesPlan(p).filter(x=>x>=p.date&&x>=deb&&x<=fin);
 const base=parseD(p.date);
 for(let i=0;i<4000;i++){const x=fmtD(occurrence(base,p.periode,i)); if(x>fin) break; if(x>=deb) out.push(x);}
 return out;
}
export function datesFuturesPlan(f){
 if(f.declenchement==="Compteur") return f.date?[f.date]:[];
 if(!f.date||!f.periode) return [];
 const out=[]; const base=parseD(f.date); const lim=addMonths(base,12);
 for(let i=0;i<400;i++){const d=occurrence(base,f.periode,i); if(d>lim) break; out.push(fmtD(d));}
 return out;
}

// ===== Visites englobantes : la visite la plus grande contient les tâches des plus petites =====
// Sur un même équipement, si une visite plus longue (ex. quinquennale) tombe dans le même mois qu'une plus courte
// (ex. annuelle, bisannuelle, mensuelle), la plus courte n'est PAS déclenchée séparément (sinon doublon) :
// la grande visite la remplace, puis la plus courte reprend son cycle normal (2026 quinquennale → 2027 annuelle → 2028 bisannuelle).
const moisDe=(d)=>String(d||"").slice(0,7);
const estPeriodique=(p)=>!!p&&!p.termine&&!p.suspendu&&!!p.date&&!!p.periode&&p.declenchement!=="Compteur"&&!isPeriodePlan(p);
// Plan plus long du même équipement qui a une échéance dans le mois de `date` (par défaut l'échéance du plan q) : le plus long d'abord, sinon null.
export function planAbsorbant(q,planning,date){
 const d=date||(q&&q.date); if(!estPeriodique(q)||!d) return null;
 const m=moisDe(d), jq=periodeJours(q.periode); let best=null, jb=-1;
 for(const p of planning||[]){
  if(p.code===q.code||p.eq!==q.eq||p.unit!==q.unit||!estPeriodique(p)) continue;
  const jp=periodeJours(p.periode); if(!(jp>jq)||jp<=jb) continue;
  if(datesPlanDansPlage(p,m+"-01",m+"-31").length){best=p;jb=jp;}
 }
 return best;
}
// À la clôture de l'OT d'une grande visite (plan `codePlan`, échéance prévue `dateAvant`, réalisée le plus tard à `aujourdhui`) :
// tous les plans plus courts du même équipement sont considérés comme faits (leurs tâches étaient dans la grande visite) et REPARTENT
// DE ZÉRO : leur prochaine échéance = date de la grande visite + leur propre périodicité (même jour du mois). Ex. trisannuelle 2029,
// quinquennale 2031 → la trisannuelle repart de 2031 et revient en 2034 (et non 2032). Un plan dont l'OT est déjà ouvert n'est pas touché.
export function absorberALaCloture(planning,codePlan,dateAvant,aujourdhui,ouverts){
 const P=(planning||[]).find(x=>x.code===codePlan);
 if(!P||!dateAvant||!P.periode||P.declenchement==="Compteur"||isPeriodePlan(P)) return planning;
 const jP=periodeJours(P.periode), ref=String(aujourdhui||"")>dateAvant?aujourdhui:dateAvant, enCours=new Set(ouverts||[]);
 return planning.map(q=>{
  if(q.code===P.code||q.eq!==P.eq||q.unit!==P.unit||!estPeriodique(q)||!(periodeJours(q.periode)<jP)||enCours.has(q.code)) return q;
  const def=defPeriode(q.periode); let nxt;
  if(def&&def.jours) nxt=fmtD(occurrence(parseD(ref),q.periode,1));
  else{
   const t=addMonths(new Date(Number(ref.slice(0,4)),Number(ref.slice(5,7))-1,1),(def||{mois:1}).mois);
   const jour=Math.min(Number(q.date.slice(8,10))||1,new Date(t.getFullYear(),t.getMonth()+1,0).getDate());
   nxt=fmtD(new Date(t.getFullYear(),t.getMonth(),jour));
  }
  return {...q,date:q.date>nxt?q.date:nxt,dernier:aujourdhui};   // un plan qui n'a pas encore démarré (échéance plus lointaine) garde sa date
 });
}

// Échéances d'un plan sur la plage [deb, fin] qui n'ont pas encore d'OT (un OT par échéance).
export function datesADeclencher(p,planning,bts,deb,fin){
 const siens=(bts||[]).filter(b=>b.plan===p.code);
 if(p.declenchement==="Compteur"&&siens.some(b=>b.etat!=="Clôturé")) return [];
 const faites=new Set(siens.map(b=>b.echeance));
 return datesPlanDansPlage(p,deb,fin).filter(d=>!faites.has(d)&&!planAbsorbant(p,planning,d));
}
// Nouvelle échéance d'un plan à la clôture d'un de ses OT quand d'autres ont été générés d'avance, sinon null.
export function echeanceApresCloture(plan,bts,codeOT){
 if(plan.declenchement==="Compteur") return null;
 const siens=bts.filter(b=>b.plan===plan.code&&b.echeance);
 const ouverts=siens.filter(b=>b.code!==codeOT&&b.etat!=="Clôturé"&&b.etat!=="Annulé").map(b=>b.echeance).sort();
 if(ouverts.length) return {date:ouverts[0]};
 const derniere=siens.map(b=>b.echeance).sort().pop();
 if(!derniere||!(derniere>plan.date)) return null;
 if(isPeriodePlan(plan)){const n=occurrencesPlan(plan).find(d=>d>derniere); return n?{date:n}:{termine:true};}
 return {date:fmtD(stepDate(parseD(derniere),plan.periode))};
}
