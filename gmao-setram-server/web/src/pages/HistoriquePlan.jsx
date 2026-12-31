import React,{useState} from "react";
import {Btn,Card,Modal} from "../ui/base.jsx";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";
import {api} from "../api.js";
import {lignesHistorique,typesModif,RAPPORT_DEFAUT} from "../lib/historiquePlan.js";

const champ="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1";
const quand=(iso)=>new Date(iso).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"});

// un volet par sorte de changement, pour ne pas les confondre
const VOLETS=[["Désactivations / réactivations",["Désactivation","Désactivation définitive","Réactivation"]],["Modifications des plans",["Modification","Suppression de tâche"]],["Ajouts de plans",["Ajout"]],["Demandes de suppression",["Demande de suppression"]]];
const COL_TYPE={h:"Type de modification",v:h=>typesModif([h])};
const COLONNES=[{h:"Date",v:h=>quand(h.le)},{h:"Plan",v:h=>h.plan},{h:"Équipement",v:h=>h.nom},{h:"Action",v:h=>h.action},{h:"Détail",v:h=>h.detail||[]},
 {h:"Justificatif",v:h=>h.motif},{h:"Par",v:h=>h.par},{h:"Rapport joint",v:h=>h.fichier?h.fichier.name:"À joindre"}];

const Rapport=({f})=><a className="text-sky-400 underline" href={api.fileUrl(f.id,{telecharger:true})} download={f.name}>{f.name}</a>;

// Fiche en lecture seule d'un plan : son contenu actuel et tout ce qui a été modifié
export function FichePlan({plan:p,onFermer}){
 const lignes=[...(p.historique||[])].reverse();
 const info=[["Équipement",[p.eq,p.nom].filter(Boolean).join(" — ")],["Système",p.sys],["Unité",p.unit],
  ["Déclenchement",p.declenchement==="Compteur"?"Compteur "+p.compteur+", tous les "+p.pas:p.periode],["Prochaine échéance",p.date],
  ["Intervenants",(p.assignes||[]).join(", ")],["État",p.suspendu?(p.suspendu.definitif?"Désactivé définitivement":"Désactivé")+" : "+p.suspendu.motif:"Actif"]];
 return <Modal wide title={"Plan préventif — "+p.code} onClose={onFermer}>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-sm">{info.map(([l,v])=><div key={l}><span className="text-slate-500">{l} : </span>{v||"—"}</div>)}</div>
  <div className="text-xs text-slate-400 font-medium mt-3">Tâches actuelles ({(p.taches||[]).length})</div>
  <ol className="text-sm list-decimal pl-5">{(p.taches||[]).map((t,i)=><li key={i}>{t}</li>)}</ol>
  <div className="text-xs text-slate-400 font-medium mt-3">Modifications ({lignes.length})</div>
  {!lignes.length&&<div className="text-xs text-slate-500">Rien d’enregistré.</div>}
  {lignes.map((h,i)=><div key={i} className="border-t border-slate-700 py-1 text-xs">
   <b>{h.action}</b> · {quand(h.le)} · {h.par}{h.motif&&<div>Motif : {h.motif}</div>}
   {(h.detail||[]).map((d,j)=><div key={j} className="text-amber-400">{d}</div>)}{h.fichier&&<div>📎 <Rapport f={h.fichier}/></div>}</div>)}
 </Modal>;
}

// Demande le justificatif écrit (toujours) et le document joint (obligatoire selon l'action)
export function JustifPlan({titre,detail=[],fichierObligatoire,dateProposee,onValider,onFermer}){
 const [motif,setMotif]=useState(""); const [fichier,setFichier]=useState(null); const [date,setDate]=useState(dateProposee||"");
 const [err,setErr]=useState(""); const [envoi,setEnvoi]=useState(false);
 async function valider(){
  if(!motif.trim()){setErr("Le justificatif écrit est obligatoire.");return;}
  if(fichierObligatoire&&!fichier){setErr("Joignez le rapport (Word, Excel ou PDF).");return;}
  setEnvoi(true); setErr("");
  try{ await onValider({motif,fichier,date}); }catch(e){ setErr(e.message); setEnvoi(false); }
 }
 return <Modal title={titre} onClose={onFermer}>
  {!!detail.length&&<ul className="text-xs text-slate-400 list-disc pl-4 mb-2">{detail.map((d,i)=><li key={i}>{d}</li>)}</ul>}
  <label className="text-xs text-slate-400 block">Justificatif (obligatoire)<textarea aria-label="Justificatif" rows={3} className={champ} value={motif} onChange={e=>setMotif(e.target.value)}/></label>
  <label className="text-xs text-slate-400 block mt-2">Rapport joint — Word, Excel ou PDF ({fichierObligatoire?"obligatoire":"facultatif"})<input type="file" aria-label="Rapport joint" accept=".docx,.xlsx,.pdf" className={champ} onChange={e=>setFichier(e.target.files[0]||null)}/></label>
  {dateProposee!==undefined&&<label className="text-xs text-slate-400 block mt-2">Prochaine échéance<input type="date" aria-label="Prochaine échéance" className={champ} value={date} onChange={e=>setDate(e.target.value)}/></label>}
  {err&&<div className="text-xs text-rose-400 mt-2">{err}</div>}
  <div className="flex justify-end mt-3"><Btn onClick={()=>!envoi&&valider()}>{envoi?"Envoi…":"Confirmer"}</Btn></div>
 </Modal>;
}

export default function HistoriquePlan({planning,titre="Modifications et désactivations des plans",onJoindre,regles,onRegles,volets=false}){
 const [err,setErr]=useState("");
 const joindre=async(h,fichier)=>{ if(!fichier) return; setErr(""); try{ await onJoindre(h.plan,h.le,fichier); }catch(e){ setErr(e.message); } };
 const oblig={...RAPPORT_DEFAUT,...regles};
 const tout=lignesHistorique(planning);
 const [volet,setVolet]=useState(0);
 const [fiche,setFiche]=useState(null);
 const colonnes=volets&&volet===1?[...COLONNES.slice(0,4),COL_TYPE,...COLONNES.slice(4)]:COLONNES;
 const duVolet=(i)=>tout.filter(h=>VOLETS[i][1].includes(h.action));
 const fc=useFiltres(volets?duVolet(volet):tout,colonnes,volets?String(volet):"tout");
 const lignes=fc.lignes;
 const off=(planning||[]).filter(p=>p.suspendu);
 return <Card>
  <h3 className="font-semibold text-slate-100 mb-2">{volets?VOLETS[volet][0]:titre} <span className="text-slate-500">({lignes.length})</span></h3>
  {volets&&<div role="tablist" aria-label="Sorte de changement" className="flex flex-wrap gap-2 mb-2">{VOLETS.map(([nom],i)=><button type="button" role="tab" aria-selected={volet===i} key={nom} onClick={()=>setVolet(i)} className={"px-3 py-1.5 rounded-lg text-xs font-medium "+(volet===i?"bg-sky-600 text-white":"bg-slate-800 text-slate-300 hover:bg-slate-700")}>{nom} ({duVolet(i).length})</button>)}</div>}
  {onRegles&&<div className="text-xs text-slate-400 mb-2 flex flex-wrap items-center gap-3 border border-slate-700 rounded-lg px-2 py-1.5">Rapport obligatoire (réglage du super administrateur) :
   {Object.keys(RAPPORT_DEFAUT).map(a=><label key={a} className="flex items-center gap-1 text-slate-200"><input type="checkbox" checked={!!oblig[a]} onChange={e=>onRegles({...oblig,[a]:e.target.checked})}/>{a}</label>)}</div>}
  {err&&<div className="text-xs text-rose-400 mb-2">{err}</div>}
  {(!volets||volet===0)&&!!off.length&&<div className="text-xs text-amber-400 mb-2">Plans désactivés : {off.map(p=>p.code+" (depuis le "+quand(p.suspendu.le)+")").join(", ")}</div>}
  <EffacerFiltres f={fc}/>
  {!(volets?duVolet(volet):tout).length?<div className="text-xs text-slate-500">Rien d’enregistré.</div>:
  <div className="overflow-x-auto"><table className="w-full text-xs"><thead><Entetes f={fc}/></thead>
   <tbody>{lignes.map((h,i)=><tr key={i} className="border-t border-slate-700 align-top">
    <td className="p-1 whitespace-nowrap">{quand(h.le)}</td><td className="p-1"><button type="button" className="text-sky-400 underline" onClick={()=>setFiche(h.plan)}>{h.plan}</button></td><td className="p-1">{h.nom}</td><td className="p-1">{h.action}</td>
    {volets&&volet===1&&<td className="p-1 text-amber-400">{typesModif([h]).map(x=><div key={x} className="whitespace-nowrap">{x}</div>)}</td>}
    <td className="p-1">{(h.detail||[]).map((d,j)=><div key={j}>{d}</div>)}</td><td className="p-1">{h.motif}</td><td className="p-1">{h.par}</td>
    <td className="p-1">{h.fichier?<Rapport f={h.fichier}/>:onJoindre&&h.action!=="Ajout"?<label className="text-amber-400">À joindre<input type="file" aria-label={"Joindre le rapport — "+h.plan+" — "+h.action} accept=".docx,.xlsx,.pdf" className="block text-slate-300 mt-0.5" onChange={e=>joindre(h,e.target.files[0])}/></label>:"—"}</td>
   </tr>)}</tbody></table></div>}
  {fiche&&(planning||[]).some(p=>p.code===fiche)&&<FichePlan plan={planning.find(p=>p.code===fiche)} onFermer={()=>setFiche(null)}/>}
 </Card>;
}
