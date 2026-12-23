import React,{useState} from "react";
import {Btn,Card,KPI} from "../ui/base.jsx";
import {TYPE_ROULANT} from "../../../server/src/contrats-core.js";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";
import {synthese,dureeSuivi,penTMP,ligneIndispo} from "../lib/penalites.js";

const da=(v)=>Math.round(v).toLocaleString("fr-FR")+" DA";
const inp="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm text-slate-100 min-w-[5rem] w-full";
const champ=(o,k,set,type="number",off)=><input className={inp} type={type} aria-label={k} disabled={off} value={o?.[k]??""} onChange={e=>set(k,e.target.value)}/>;
const choix=(v,opts,set,off)=><select className={inp} disabled={off} value={v} onChange={e=>set(e.target.value)}>{opts.map(o=><option key={o}>{o}</option>)}</select>;
const Tableau=({tete,children})=><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr>{tete.map(t=><th key={t} className="text-left p-1 text-slate-400 font-medium">{t}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
const nomMois=(m)=>new Date(m+"-15T00:00:00Z").toLocaleDateString("fr-FR",{month:"long",year:"numeric",timeZone:"UTC"});
const COLONNES=[{h:"Mois",v:l=>nomMois(l.m)},{h:"Année",v:l=>l.m.slice(0,4)},...[["TMP MIED","tmp"],["Pas maintenance","pas"],["Indisponibilité","indispo"],["Total du mois","total"],["Cumul","cumul"]].map(([h,k])=>({h,k,v:l=>da(l[k])}))];
const PARAMS=[["annee","Année de départ du suivi"],["duree","Durée du suivi (années, 1 à 30)"],["arrete","Date d’arrêté (vide = aujourd’hui)","date"],["ht","Montant HT du marché (DA)"],["plaf","Plafond (0.07 = 7 %)"],
 ["lim1","Retard : limite tranche 1 (min)"],["lim2","Retard : limite tranche 2 (min)"],["penA","Tranche 1 (DA/min/rame)"],["penB","Tranche 2 (DA/min/rame)"],["penC","Tranche 3 (DA/min/rame)"],
 ["tmp0","TMP : seuil sans pénalité"],["tmp1","TMP : seuil 2"],["tmp2","TMP : seuil 3"],["tmpP1","TMP : pénalité ≥ seuil 2"],["tmpP2","TMP : pénalité ≥ seuil 3"],["tmpP3","TMP : pénalité < seuil 3"],
 ["penPas","Pas : pénalité unitaire (DA)"],["s1","Pas : tolérance 1"],["s2","Pas : tolérance 2"],["s3","Pas : taux de tranche"]];
const VUES=["Synthèse","TMP MIED","Pas maintenance","Indisponibilité rames","Paramètres"];

export default function Penalites({unites,docs,onSave,lecture,contrats=[]}){
 const [unite,setUnite]=useState(unites[0]||""),[vue,setVue]=useState(VUES[0]),[annee,setAnnee]=useState("");
 const [moisKm,setMoisKm]=useState(new Date().toISOString().slice(0,7));
 const code="PEN-"+unite;
 const doc=docs.find(d=>d.code===code)||{code,unit:unite,params:{},tmp:{},pas:[],indispo:[]};
 const marches=contrats.filter(c=>c.unit===unite&&c.type===TYPE_ROULANT);
 const lie=marches.find(c=>c.code===doc.params?.contrat);
 // le montant du contrat lié remplace le montant saisi à la main
 const S=synthese(lie?{...doc,params:{...doc.params,ht:lie.montant}}:doc),P=S.P,off=!!lecture;
 const maj=(patch)=>onSave({...doc,...patch});
 const majLigne=(liste,i)=>(k,v)=>maj({[liste]:doc[liste].map((l,j)=>j===i?{...l,[k]:v}:l)});
 const ajouter=(liste,l)=>maj({[liste]:[...(doc[liste]||[]),{id:Date.now().toString(36),...l}]});
 const retirer=(liste,i)=>!off&&<button type="button" className="text-rose-400" aria-label="Supprimer la ligne" onClick={()=>window.confirm("Supprimer cette ligne ?")&&maj({[liste]:doc[liste].filter((_,j)=>j!==i)})}>✕</button>;
 const annees=Array.from({length:dureeSuivi(P.duree)},(_,i)=>String(+P.annee+i)),an=annees.includes(annee)?annee:annees.find(a=>a===P.arrete.slice(0,4))||annees[0];
 const somme=(k)=>S.lignes.reduce((s,l)=>s+l[k],0);
 const fs=useFiltres(S.lignes,COLONNES,unite);
 if(!unite) return <Card>Aucune unité accessible.</Card>;
 return <div className="space-y-3">
  <div className="flex flex-wrap gap-2 items-center"><h2 className="text-lg font-semibold mr-auto">Pénalités — matériel roulant</h2><div>{choix(unite,unites,setUnite)}</div></div>
  <KPI items={[["TMP MIED",da(somme("tmp"))],["Pas maintenance",da(somme("pas"))],["Indisponibilité",da(somme("indispo"))],["Total pénalités",da(S.total)],["Plafond consommé",S.consomme===null?"—":(S.consomme*100).toFixed(1)+" %"]].map(([l,v])=>[l,v,""])}/>
  {S.consomme>1&&<div className="text-rose-400 text-sm">Le cumul dépasse le plafond contractuel ({da(S.plafond)}).</div>}
  <div className="flex flex-wrap gap-1">{VUES.map(v=><Btn key={v} onClick={()=>setVue(v)}>{v===vue?"● "+v:v}</Btn>)}</div>
  <Card>
  {vue==="Synthèse"&&<><EffacerFiltres f={fs}/><div className="overflow-x-auto"><table className="w-full text-sm"><thead><Entetes f={fs}/></thead><tbody>
   {fs.lignes.map(l=><tr key={l.m} className="border-t border-slate-800">{COLONNES.map(c=><td key={c.h} className="p-1 whitespace-nowrap">{c.v(l)}</td>)}</tr>)}
   <tr className="border-t border-slate-600 font-semibold"><td className="p-1" colSpan={2}>Total affiché</td>{COLONNES.slice(2).map(c=><td key={c.h} className="p-1 whitespace-nowrap">{c.k==="cumul"?"":da(fs.lignes.reduce((t,l)=>t+l[c.k],0))}</td>)}</tr>
  </tbody></table></div></>}
  {vue==="TMP MIED"&&<><div className="w-32 mb-2">{choix(an,annees,setAnnee)}</div><Tableau tete={["Mois","Tâches planifiées","Tâches réalisées","Taux","Pénalité"]}>
   {S.mois.filter(m=>m.startsWith(an)).map(m=>{const r=penTMP(doc.tmp?.[m],P),set=(k,v)=>maj({tmp:{...doc.tmp,[m]:{...doc.tmp?.[m],[k]:v}}});
    return <tr key={m}><td className="p-1">{m}</td><td className="p-1">{champ(doc.tmp?.[m],"p",set,"number",off)}</td><td className="p-1">{champ(doc.tmp?.[m],"r",set,"number",off)}</td><td className="p-1">{r?(r.taux*100).toFixed(1)+" %":"—"}</td><td className="p-1">{r?da(r.pen):"—"}</td></tr>;})}</Tableau></>}
  {vue==="Pas maintenance"&&<><label className="text-sm text-slate-400 block mb-2">Mois du relevé km <input type="month" className={inp+" !w-44"} value={moisKm} onChange={e=>setMoisKm(e.target.value)}/></label>
   <Tableau tete={["N° rame","Type de pas","Visite (km ou mois)","Déclenchement compteur","Réalisation VP (reste à faire)","Reste à faire","Clôture","Date de clôture","Km de clôture","Relevé km du mois","Pénalité cumulée",""]}>
   {(doc.pas||[]).map((l,i)=>{const set=majLigne("pas",i),km=l.type!=="Calendaire";return <tr key={l.id}>
    <td className="p-1">{champ(l,"rame",set,"text",off)}</td><td className="p-1">{choix(l.type,["Calendaire","Kilométrique"],v=>set("type",v),off)}</td><td className="p-1">{champ(l,"visite",set,"number",off)}</td>
    <td className="p-1">{champ(l,"declenchement",set,"date",off)}</td><td className="p-1">{champ(l,"realisation",set,"date",off)}</td><td className="p-1">{champ(l,"reste",set,"text",off)}</td>
    <td className="p-1">{choix(l.etat||"Non Clos",["Non Clos","Clos"],v=>set("etat",v),off)}</td><td className="p-1">{champ(l,"cloture",set,"date",off)}</td><td className="p-1">{champ(l,"kmCloture",set,"number",off)}</td>
    <td className="p-1">{km?champ(l.km,moisKm,(m,v)=>set("km",{...l.km,[m]:v}),"number",off):"—"}</td>
    <td className="p-1 whitespace-nowrap">{da(Object.values(S.pas[i]).reduce((a,b)=>a+b,0))}</td><td>{retirer("pas",i)}</td></tr>;})}</Tableau>
   {!off&&<Btn onClick={()=>ajouter("pas",{type:"Calendaire"})}>+ Ajouter une rame / visite</Btn>}</>}
  {vue==="Indisponibilité rames"&&<><Tableau tete={["Date","Rames nécessaires","Réserve (profil)","Disponibles CITAL","Réserve fournie","ACC/VAN SETRAM","Début","Fin","Durée forcée (min)","Réf CCR / Observation","Détail ACC/VAN","Manquantes","Minutes","Pénalité",""]}>
   {(doc.indispo||[]).map((l,i)=>{const set=majLigne("indispo",i),r=ligneIndispo(l,P);return <tr key={l.id}>
    {[["date","date"],["besoin"],["reserve"],["dispo"],["reserveDispo"],["accvan"],["debut","time"],["fin","time"],["forcee"],["ref","text"],["detail","text"]].map(([k,t])=><td key={k} className="p-1">{champ(l,k,set,t,off)}</td>)}
    <td className="p-1">{r.manq}</td><td className="p-1">{r.duree}</td><td className="p-1 whitespace-nowrap">{da(r.pen)}</td><td>{retirer("indispo",i)}</td></tr>;})}</Tableau>
   {!off&&<Btn onClick={()=>ajouter("indispo",{date:new Date().toISOString().slice(0,10)})}>+ Ajouter une période</Btn>}</>}
  {vue==="Paramètres"&&<div className="grid md:grid-cols-3 gap-2">
   <label className="text-xs text-slate-400">Contrat de matériel roulant (reprend son montant)<select className={inp} disabled={off} value={doc.params?.contrat||""} onChange={e=>maj({params:{...doc.params,contrat:e.target.value}})}><option value="">Montant saisi à la main</option>{marches.map(c=><option key={c.code} value={c.code}>{c.nom} — {da(c.montant)}</option>)}</select></label>
   {PARAMS.map(([k,t,type])=><label key={k} className="text-xs text-slate-400">{t}{champ({...P,arrete:doc.params?.arrete||"",duree:doc.params?.duree??5},k,(c,v)=>maj({params:{...doc.params,[c]:v}}),type||"number",off||(k==="ht"&&!!lie))}</label>)}
   <label className="text-xs text-slate-400">Retards de 16 à 30 min{choix(P.methode,["Contractuelle","Formule origine"],v=>maj({params:{...doc.params,methode:v}}),off)}</label></div>}
  </Card>
 </div>;
}
