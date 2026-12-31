// Prévision mensuelle des pièces du préventif, à partir des plans et de la consommation réelle (REX).
import {datesPlanDansPlage,planAbsorbant} from "./preventif.js";
import {isCompteurPlan} from "./compteurs.js";

// L'outillage se réutilise d'une visite à l'autre : on retient la quantité nécessaire, sans l'additionner.
export const typeArticle=(a)=>a?.categorie==="Outillage"?"Outillage":a?.categorie==="Consommable"?"Consommable":a?.categorie==="Pièce"?"Pièce de rechange":"Inconnu";
const somme=(listes)=>{const m={}; for(const x of listes) if(x&&x.code) m[x.code]=(m[x.code]||0)+(Number(x.qte)||0); return m;};

export function previsionPieces({planning=[],bts=[],pieces=[],annee}){
 const article=new Map(pieces.map(p=>[p.code,p]));
 const besoin={}, ecarts=[]; let sansHistorique=0, compteur=0; const moisHisto=new Set();
 for(const p of planning){
  if(p.termine||p.suspendu) continue;
  if(isCompteurPlan(p)){compteur++; continue;}
  const faits=bts.filter(b=>b.plan===p.code&&b.etat==="Clôturé");
  faits.forEach(b=>moisHisto.add(String(b.dateCloture||"").slice(0,7)));
  const prevu=somme([...(p.piecesPrevues||[]),...(p.consommables||[]),...(p.outillage||[])]);
  const conso=somme(faits.flatMap(b=>[...(b.pieces||[]),...(b.consommables||[]),...(b.outillage||[])]));
  if(!faits.length) sansHistorique++;
  const parVisite={};
  for(const code of new Set([...Object.keys(prevu),...Object.keys(conso)])){
   const moy=faits.length?(conso[code]||0)/faits.length:0;
   parVisite[code]=moy>0?moy:(prevu[code]||0);
   if(!faits.length) continue;
   const type=!(code in prevu)?"Utilisée mais absente du plan : à ajouter":moy===0?"Prévue mais jamais utilisée":moy>prevu[code]?"Consommation supérieure au plan":moy<prevu[code]?"Consommation inférieure au plan":"";
   if(type) ecarts.push({plan:p.code,eq:p.eq,nom:p.nom,code,article:article.get(code)?.nom||"",type:typeArticle(article.get(code)),prevu:prevu[code]||0,reel:Math.round(moy*100)/100,visites:faits.length,ecart:type});
  }
  for(const d of datesPlanDansPlage(p,annee+"-01-01",annee+"-12-31")){
   if(planAbsorbant(p,planning,d)) continue;
   const m=Number(d.slice(5,7))-1;
   for(const [code,q] of Object.entries(parVisite)){ if(!q) continue; const t=(besoin[code]=besoin[code]||Array(12).fill(0)); t[m]=article.get(code)?.categorie==="Outillage"?Math.max(t[m],q):t[m]+q; }
  }
 }
 const lignes=Object.entries(besoin).map(([code,mois])=>{
  const outil=article.get(code)?.categorie==="Outillage";
  const total=Math.ceil((outil?Math.max(...mois):mois.reduce((a,b)=>a+b,0))-1e-9), stock=article.get(code)?.stock||0;
  return {code,article:article.get(code)?.nom||"",type:typeArticle(article.get(code)),mois:mois.map(x=>Math.round(x*100)/100),total,stock,manque:Math.max(0,total-stock)};
 }).sort((a,b)=>b.manque-a.manque||a.code.localeCompare(b.code));
 moisHisto.delete("");
 return {lignes,ecarts,sansHistorique,compteur,moisHistorique:moisHisto.size};
}
