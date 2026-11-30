// Champ de durée : le technicien saisit des MINUTES, la valeur transmise est en HEURES
// (le reste de la GMAO — coûts, KPI, impressions — continue de travailler en heures).
import React from "react";
import {heuresVersMin,minVersHeures,fmtDuree} from "../lib/duree.js";

export function DureeMin({heures,onChange,className="",showConv=true,testId,ariaLabel,title,placeholder="min",invalid=false,disabled=false}){
 const m=heuresVersMin(heures);
 return (<span className="inline-flex flex-col items-center">
  <span className="inline-flex items-center gap-1">
   <input type="number" inputMode="decimal" step="1" min="0" data-testid={testId} aria-label={ariaLabel} title={title} placeholder={placeholder} disabled={disabled}
    value={m} onChange={e=>onChange(minVersHeures(e.target.value))}
    className={"w-20 bg-slate-950 border rounded px-1.5 py-1 text-sm text-center "+(invalid?"border-amber-600":"border-slate-700")+" "+className}/>
   <span className="text-xs text-slate-400">min</span>
  </span>
  {showConv && Number(heures)>0 && <span className="text-[11px] text-sky-300 mt-0.5 whitespace-nowrap" data-testid={testId?testId+"-conv":undefined}>= {fmtDuree(heures).split(" = ")[1]}</span>}
 </span>);
}
