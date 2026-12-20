// Coût d'un ordre de travail (main-d'œuvre + matériaux).
// Outillage : il n'est pas consommé, il sert à chaque OT. Son prix d'achat est amorti sur 3 ans (3 × 365 = 1095 jours) :
// un OT où il figure est donc facturé « prix ÷ 1095 » (coût d'une journée d'utilisation), × la quantité utilisée.
export const JOURS_AMORTISSEMENT_OUTILLAGE=1095;
export const coutOutillageUnitaire=(prix)=>(Number(prix)||0)/JOURS_AMORTISSEMENT_OUTILLAGE;
export const coutOutillageFn=(pieces,lot)=>(lot||[]).reduce((s,it)=>{const pc=pieces.find(p=>p.code===it.code);return s+(pc?coutOutillageUnitaire(pc.prix)*(Number(it.qte)||0):0);},0);
export const coutLotFn=(pieces,lot)=>(lot||[]).reduce((s,it)=>{const pc=pieces.find(p=>p.code===it.code);return s+(pc?pc.prix*it.qte:0);},0);
// Heures payées d'un intervenant : durée d'intervention + temps logistique (déplacement, préparation, attente…)
export const heuresIntervenant=(it)=>(Number(it?.temps)||0)+(Number(it?.logistique)||0);
export const coutIntervenant=(it)=>heuresIntervenant(it)*(Number(it?.taux)||0);
export const coutBT=(b,pieces)=>{
 const mo=(b.intervenants||[]).reduce((s,i)=>s+coutIntervenant(i),0);
 const mat=coutLotFn(pieces,b.pieces)+coutOutillageFn(pieces,b.outillage)+coutLotFn(pieces,b.consommables);
 return {mo,mat,total:mo+mat};
};
