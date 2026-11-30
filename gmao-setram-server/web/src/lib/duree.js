// Durées : saisie en MINUTES par les techniciens, stockage et calculs (KPI, coûts) toujours en HEURES.
// Fonctions pures, sans dépendance.
const r2=(x)=>Math.round(x*100)/100;
const nb=(x)=>String(r2(x)).replace(".",",");

// heures (nombre) -> minutes arrondies à 2 décimales ("" si vide)
export const heuresVersMin=(h)=>{ if(h===undefined||h===null||h==="") return ""; const n=Number(h); return Number.isFinite(n)?r2(n*60):""; };
// minutes saisies (texte ou nombre) -> heures (undefined si vide)
export const minVersHeures=(m)=>{ if(m===undefined||m===null||m==="") return undefined; const n=Number(String(m).replace(",",".")); return Number.isFinite(n)&&n>=0?n/60:undefined; };
// 90 -> "1 h 30" ; 45 -> "45 min" ; 120 -> "2 h"
export const minEnHM=(min)=>{ const t=Math.round(Number(min)||0); const h=Math.floor(t/60), m=t%60; return h&&m?`${h} h ${String(m).padStart(2,"0")}`:h?`${h} h`:`${m} min`; };
// heures -> "90 min = 1,5 h" (texte d'affichage : minutes saisies ET heures converties)
export const fmtDuree=(h)=>{ const m=heuresVersMin(h); if(m===""||!(Number(h)>0)) return "0 min"; return `${nb(m)} min = ${nb(Number(h))} h`; };
// version courte pour les listes : "90 min (1,5 h)"
export const fmtDureeCourt=(h)=>{ const m=heuresVersMin(h); if(m===""||!(Number(h)>0)) return "0 min"; return `${nb(m)} min (${nb(Number(h))} h)`; };
