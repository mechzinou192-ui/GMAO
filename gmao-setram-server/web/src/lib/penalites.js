// Calculs du « Modèle Pénalités » (mêmes règles que les formules Excel).
export const DEFAUTS={annee:2024,duree:5,arrete:"",ht:0,plaf:0.07,lim1:15,lim2:30,penA:1800,penB:2500,penC:3000,
 tmp0:0.99,tmp1:0.98,tmp2:0.97,tmpP1:100000,tmpP2:250000,tmpP3:400000,penPas:50000,s1:1.1,s2:1.125,s3:0.025};
export const dureeSuivi=(d)=>Math.min(30,Math.max(1,Math.floor(Number(d))||5));
export const moisSuivi=(annee,duree)=>Array.from({length:12*dureeSuivi(duree)},(_,i)=>`${+annee+Math.floor(i/12)}-${String(i%12+1).padStart(2,"0")}`);
const n=(v)=>Number(v)||0;
const jour=(d)=>Date.parse(d+"T00:00:00Z")/864e5;
const finMois=(m)=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).toISOString().slice(0,10);
export function penTMP(x,P){
 if(!x||!n(x.p)||x.r===""||x.r===undefined) return null;
 const t=n(x.r)/n(x.p);
 return {taux:t,pen:t>=P.tmp0?0:t>=P.tmp1?n(P.tmpP1):t>=P.tmp2?n(P.tmpP2):n(P.tmpP3)};
}
// Retard d'une rame sur un jour : tarif progressif (formule contractuelle, comme le modèle Excel)
export function penMinutes(duree,P){
 const d=Math.max(0,n(duree)),L1=n(P.lim1),L2=n(P.lim2);
 return Math.min(d,L1)*n(P.penA)+Math.max(0,Math.min(d,L2)-L1)*n(P.penB)+Math.max(0,d-L2)*n(P.penC);
}
// Total d'un jour, saisi par rame : {numéro de rame: minutes}
export function jourIndispo(minutes,P){
 const v=Object.values(minutes||{}).map(n).filter(x=>x>0);
 return {rames:v.length,minutes:v.reduce((a,b)=>a+b,0),pen:v.reduce((s,d)=>s+penMinutes(d,P),0)};
}
// anciennes saisies « par période » : toujours comptées tant qu'elles ne sont pas supprimées
export function ligneIndispo(l,P){
 const manq=Math.max(0,n(l.besoin)+n(l.reserve)-n(l.dispo)-n(l.reserveDispo)-n(l.accvan));
 const min=(h)=>{const [a,b]=h.split(":");return a*60+ +b;};
 const duree=l.forcee!==""&&l.forcee!==undefined?n(l.forcee):l.debut&&l.fin?(min(l.fin)-min(l.debut)+1440)%1440:0;
 return {manq,duree,pen:penMinutes(duree,P)*manq};
}
// Pas de maintenance : pénalité par mois (tranches nouvellement franchies)
export function lignePas(l,P,mois){
 const out={};let deja=0;
 if(!l.rame||!n(l.visite)) return out;
 const cal=l.type==="Calendaire";
 if(cal&&!l.declenchement) return out;
 const base=n(l.visite)*(cal?365/12:1);
 for(const m of mois){
  if(m>P.arrete.slice(0,7)) break;
  if(l.realisation&&m<l.realisation.slice(0,7)) continue;
  if(l.cloture&&m>l.cloture.slice(0,7)) continue;
  let x;
  if(cal){const fin=[finMois(m),l.cloture||finMois(m),P.arrete].sort()[0];x=Math.max(0,jour(fin)-jour(l.declenchement));}
  else x=n(l.km?.[m]);
  if(x<n(P.s2)*base) continue;
  const q=Math.max(0,Math.floor((x-n(P.s1)*base)/(n(P.s3)*base))-deja);
  deja+=q;out[m]=q*n(P.penPas);
 }
 return out;
}
export function synthese(doc){
 const P={...DEFAUTS,...doc.params};
 if(!P.arrete) P.arrete=new Date().toISOString().slice(0,10);
 const mois=moisSuivi(P.annee,P.duree),pas=(doc.pas||[]).map(l=>lignePas(l,P,mois));
 let cumul=0;
 const lignes=mois.filter(m=>m<=P.arrete.slice(0,7)).map(m=>{
  const tmp=penTMP(doc.tmp?.[m],P)?.pen||0;
  const pm=pas.reduce((s,x)=>s+(x[m]||0),0);
  const ind=(doc.indispo||[]).reduce((s,l)=>s+(l.date?.slice(0,7)===m?ligneIndispo(l,P).pen:0),0)
   +Object.entries(doc.minutes||{}).reduce((s,[d,v])=>s+(d.slice(0,7)===m?jourIndispo(v,P).pen:0),0);
  cumul+=tmp+pm+ind;
  return {m,tmp,pas:pm,indispo:ind,total:tmp+pm+ind,cumul};
 });
 const plafond=n(P.ht)*n(P.plaf);
 return {P,mois,pas,lignes,total:cumul,plafond,consomme:plafond?cumul/plafond:null};
}
