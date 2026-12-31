// Visites préventives sautées : celles qui n'ont jamais eu d'OT.
import {fmtD,parseD,todayStr} from "./dates.js";
import {datesPlanDansPlage,planAbsorbant} from "./preventif.js";
import {isCompteurPlan} from "./compteurs.js";

const veille=(d)=>{const x=parseD(d); x.setDate(x.getDate()-1); return fmtD(x);};

// Échéances d'un plan passées après son échéance courante : autant de visites perdues (sauf celles incluses dans une plus grande visite).
export function visitesSautees(plan,planning,aujourdhui=todayStr()){
 if(!plan||plan.termine||plan.suspendu||!plan.date||isCompteurPlan(plan)||plan.date>=aujourdhui) return [];
 return datesPlanDansPlage(plan,plan.date,veille(aujourdhui)).filter(d=>d>plan.date&&!planAbsorbant(plan,planning,d));
}
// À la clôture : mémorise sur le plan les visites que le passage à l'échéance suivante va faire disparaître.
export function noterSautees(avant,apres,planning,codeOT,aujourdhui=todayStr()){
 const sautees=visitesSautees(avant,planning,aujourdhui);
 const deja=new Set((avant.manquees||[]).map(m=>m.date));
 const neuves=sautees.filter(d=>!deja.has(d)).map(d=>({date:d,constatLe:aujourdhui,ot:codeOT}));
 return neuves.length?{...apres,manquees:[...(avant.manquees||[]),...neuves]}:apres;
}

