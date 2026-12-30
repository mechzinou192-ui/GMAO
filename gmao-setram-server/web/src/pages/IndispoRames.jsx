import React,{useState} from "react";
import {Btn} from "../ui/base.jsx";
import {jourIndispo,ligneIndispo} from "../lib/penalites.js";

const da=(v)=>Math.round(v).toLocaleString("fr-FR")+" DA";
const inp="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm text-slate-100";
const PREMIERE_RAME=101;   // comme le modèle Excel

// Indisponibilité des rames : une ligne par jour du mois, une colonne par rame, les minutes dans la case
export default function IndispoRames({doc,P,mois,maj,off}){
 const [m,setM]=useState(mois.includes(P.arrete.slice(0,7))?P.arrete.slice(0,7):mois[0]);
 const [num,setNum]=useState("");
 const minutes=doc.minutes||{};
 const rames=doc.rames||[];
 const suivante=String(rames.reduce((x,r)=>Math.max(x,Number(r)||0),PREMIERE_RAME-1)+1);
 const jours=Array.from({length:new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).getUTCDate()},(_,i)=>`${m}-${String(i+1).padStart(2,"0")}`);
 const totaux=jours.map(d=>jourIndispo(minutes[d],P));
 const anciennes=(doc.indispo||[]).map((l,i)=>({l,i})).filter(x=>x.l.date?.slice(0,7)===m);

 function ajouter(){
  const r=(num.trim()||suivante);
  if(rames.includes(r)) return;
  maj({rames:[...rames,r]}); setNum("");
 }
 function retirer(r){
  if(!window.confirm("Retirer la rame "+r+" ? Toutes ses minutes saisies (tous les mois) seront effacées.")) return;
  const reste=Object.fromEntries(Object.entries(minutes).map(([d,v])=>[d,Object.fromEntries(Object.entries(v).filter(([k])=>k!==r))]).filter(([,v])=>Object.keys(v).length));
  maj({rames:rames.filter(x=>x!==r),minutes:reste});
 }
 function saisir(d,r,val){
  const v={...minutes[d]},tous={...minutes};
  if(val==="") delete v[r]; else v[r]=Math.min(1440,Math.max(0,Number(val)||0));
  if(Object.keys(v).length) tous[d]=v; else delete tous[d];
  maj({minutes:tous});
 }

 return <div className="space-y-2">
  <div className="flex flex-wrap gap-2 items-center">
   <label className="text-sm text-slate-400">Mois <select aria-label="Mois d’indisponibilité" className={inp} value={m} onChange={e=>setM(e.target.value)}>{mois.map(x=><option key={x}>{x}</option>)}</select></label>
   {!off&&<><input aria-label="Numéro de rame" className={inp+" w-28"} maxLength={10} placeholder={"ex. "+suivante} value={num} onChange={e=>setNum(e.target.value)}/><Btn onClick={ajouter}>+ Ajouter une rame</Btn></>}
   <span className="ml-auto text-sm font-semibold">Total du mois : {da(totaux.reduce((s,t)=>s+t.pen,0)+anciennes.reduce((s,x)=>s+ligneIndispo(x.l,P).pen,0))}</span>
  </div>
  {m>P.arrete.slice(0,7)&&<div className="text-amber-400 text-xs">Ce mois est après la date d’arrêté : il n’est pas compté dans la synthèse.</div>}
  {!rames.length&&<div className="text-sm text-slate-500">Aucune rame : ajoutez une rame pour saisir ses minutes d’indisponibilité.</div>}
  <div className="overflow-x-auto"><table className="text-sm"><thead><tr className="text-slate-400">
   <th className="text-left p-1">Date</th><th className="p-1">Rames indisp.</th><th className="p-1">Total minutes</th><th className="p-1">Pénalité du jour</th>
   {rames.map(r=><th key={r} className="p-1 whitespace-nowrap">Rame {r} {!off&&<button type="button" className="text-rose-400" aria-label={"Retirer la rame "+r} onClick={()=>retirer(r)}>✕</button>}</th>)}
  </tr></thead><tbody>
   <tr className="border-b border-slate-600 font-semibold"><td className="p-1">Total</td><td className="p-1 text-center">{totaux.reduce((s,t)=>s+t.rames,0)}</td><td className="p-1 text-center">{totaux.reduce((s,t)=>s+t.minutes,0)}</td><td className="p-1 whitespace-nowrap">{da(totaux.reduce((s,t)=>s+t.pen,0))}</td>
    {rames.map(r=><td key={r} className="p-1 text-center">{jours.reduce((s,d)=>s+(Number(minutes[d]?.[r])||0),0)} min</td>)}</tr>
   {jours.map((d,i)=><tr key={d} className="border-t border-slate-800">
    <td className="p-1 whitespace-nowrap">{d.split("-").reverse().join("/")}</td><td className="p-1 text-center">{totaux[i].rames}</td><td className="p-1 text-center">{totaux[i].minutes}</td><td className="p-1 whitespace-nowrap">{da(totaux[i].pen)}</td>
    {rames.map(r=><td key={r} className="p-1"><input type="number" min="0" max="1440" aria-label={`Rame ${r} le ${d}`} disabled={off} value={minutes[d]?.[r]??""} onChange={e=>saisir(d,r,e.target.value)} className={inp+" w-20"}/></td>)}
   </tr>)}
  </tbody></table></div>
  {!!anciennes.length&&<div className="text-xs border border-amber-600 rounded p-2 space-y-1">
   <div>Anciennes saisies « par période » de ce mois, toujours comptées. Supprimez-les après les avoir ressaisies par rame, pour ne pas les compter deux fois.</div>
   {anciennes.map(({l,i})=><div key={l.id||i} className="flex gap-2"><span>{l.date.split("-").reverse().join("/")} — {da(ligneIndispo(l,P).pen)}</span>{!off&&<button type="button" className="text-rose-400" onClick={()=>window.confirm("Supprimer cette ancienne saisie ?")&&maj({indispo:doc.indispo.filter((_,j)=>j!==i)})}>Supprimer</button>}</div>)}
  </div>}
 </div>;
}
