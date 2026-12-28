// Dates et calendrier : fonctions pures (aucune dépendance à l'interface).
export const todayStr=()=>new Date().toISOString().slice(0,10);
export const frDate=(s)=>s?s.split("-").reverse().join("/"):"";
export const MOIS=["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
export const JOURS=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
export const padN=(n)=>String(n).padStart(2,"0");
export const fmtD=(d)=>d.getFullYear()+"-"+padN(d.getMonth()+1)+"-"+padN(d.getDate());
export const parseD=(s)=>{const [y,m,d]=s.slice(0,10).split("-").map(Number);return new Date(y,m-1,d);};
// Ajoute n mois en gardant le jour du mois, ramené au dernier jour si le mois d'arrivée est plus court
// (31 janvier + 1 mois = 28 février, et non 3 mars).
export function addMonths(d,n){
 const x=new Date(d); const jour=x.getDate(); x.setDate(1); x.setMonth(x.getMonth()+n);
 x.setDate(Math.min(jour,new Date(x.getFullYear(),x.getMonth()+1,0).getDate()));
 return x;
}
// Périodicités des plans préventifs, de la plus courte à la plus longue : { jours } ou { mois } par intervalle.
// Source unique : le formulaire, le planning, l'optimisation, l'import Excel et les FMP s'appuient tous sur cette table.
export const PERIODES_DEF={
 Quotidien:{jours:1}, Hebdomadaire:{jours:7}, Bimensuel:{jours:15},
 Mensuel:{mois:1}, Bimestriel:{mois:2}, Trimestriel:{mois:3}, Quadrimestriel:{mois:4}, Semestriel:{mois:6}, Octomestriel:{mois:8},
 Annuel:{mois:12}, Bisannuel:{mois:24}, Trisannuel:{mois:36}, Quadriennal:{mois:48}, Quinquennal:{mois:60}, Sexennal:{mois:72}, Décennal:{mois:120}, Duodécennal:{mois:144},
};
export const PERIODES_LISTE=Object.keys(PERIODES_DEF);
// Périodicité personnalisée : son intervalle est porté par son nom (« Tous les 18 mois »), rien d'autre à enregistrer
export const libPersonnalisee=(n,unite,nom)=>{const t=String(nom||"").trim(); return t?t+" (tous les "+n+" "+unite+")":"Tous les "+n+" "+unite;};
export function defPeriode(per){
 if(PERIODES_DEF[per]) return PERIODES_DEF[per];
 const m=/^(?:Tous les|.+ \(tous les) ([1-9]\d{0,3}) (jours|semaines|mois|ans)\)?$/.exec(per||"");
 if(!m) return null;
 const n=Number(m[1]);
 return m[2]==="jours"?{jours:n}:m[2]==="semaines"?{jours:n*7}:{mois:m[2]==="ans"?n*12:n};
}
// Durée approximative en jours (pour comparer / ordonner des périodicités)
export const periodeJours=(per)=>{const d=defPeriode(per); return d?(d.jours||d.mois*30.4375):null;};
export function stepDate(d,per){ return occurrence(d,per,1); }
// k-ième échéance à partir de la date de départ : calculée depuis la date de départ (et non de proche en proche)
// pour qu'un plan démarré le 31 janvier retombe sur le 31 mars, pas sur le 28.
export function occurrence(base,per,k){
 const d=defPeriode(per)||PERIODES_DEF.Mensuel;
 if(d.jours){const x=new Date(base); x.setDate(x.getDate()+d.jours*k); return x;}
 return addMonths(base,k*d.mois);
}
