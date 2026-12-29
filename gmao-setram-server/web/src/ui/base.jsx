// Composants d'interface communs (badges, cartes, boutons, fenêtres, champs, sélecteurs d'intervenants…).
import React,{useState} from "react";
import {coutOutillageUnitaire} from "../lib/couts.js";
import {frDate} from "../lib/dates.js";
import {interDuSysteme} from "../lib/equipes.js";
import {congeAt,libConge,nonOuvre} from "../lib/jours.js";
import {I} from "./icones.jsx";

export const state = (c)=>({
  "À Transmettre":"bg-slate-600 text-slate-100","Transmis":"bg-amber-600 text-amber-50","Traité":"bg-emerald-600 text-emerald-50",
  "À Faire":"bg-amber-600 text-amber-50","En attente pièce":"bg-rose-600 text-rose-50","Clôturé":"bg-emerald-600 text-emerald-50","Clôturée":"bg-emerald-600 text-emerald-50",
  "Planifié":"bg-sky-600 text-sky-50","À déclencher":"bg-amber-600 text-amber-50","Sans relevé":"bg-slate-500 text-slate-100","En cours":"bg-amber-600 text-amber-50","Réalisé":"bg-emerald-600 text-emerald-50","En retard":"bg-rose-600 text-rose-50",
  "Généré":"bg-slate-600 text-slate-100","Terminé":"bg-slate-500 text-slate-100","Envoyé Fournisseur":"bg-sky-600 text-sky-50","En cours d'expédition":"bg-amber-600 text-amber-50","Reçu":"bg-emerald-600 text-emerald-50",
  "Transmis au Magasinier":"bg-amber-600 text-amber-50","À clôturer":"bg-sky-600 text-sky-50","Brouillon":"bg-slate-500 text-slate-100","Envoyé":"bg-sky-600 text-sky-50","Envoyé aux experts DG pour validation":"bg-sky-600 text-sky-50","En cours d'analyse par les experts DG":"bg-amber-600 text-amber-50","En attente de validation du responsable ingénierie DG":"bg-violet-600 text-violet-50","Envoyé à l'UO pour correction":"bg-rose-600 text-rose-50","À valider DG":"bg-amber-600 text-amber-50","À corriger":"bg-rose-600 text-rose-50","À valider":"bg-amber-600 text-amber-50","Validé":"bg-emerald-600 text-emerald-50","À reprendre":"bg-rose-600 text-rose-50","BS généré":"bg-sky-600 text-sky-50","À traiter":"bg-amber-600 text-amber-50","Annulé":"bg-slate-500 text-slate-100","Envoyée":"bg-sky-600 text-sky-50","Traitée":"bg-emerald-600 text-emerald-50","Annulée":"bg-slate-500 text-slate-100",
  "Envoyé à la cellule des marchés":"bg-sky-600 text-sky-50","Envoyé aux achats":"bg-sky-600 text-sky-50","Retour de la cellule des marchés":"bg-violet-600 text-violet-50","Retour des achats":"bg-violet-600 text-violet-50",
}[c]||"bg-slate-600");
export const Badge=({t})=><span className={"badge px-2 py-0.5 rounded-full text-xs font-medium "+state(t)}>{t}</span>;
export const Card=({children,cls})=><div className={"card bg-slate-800/60 border border-slate-700 rounded-xl p-4 "+(cls||"")}>{children}</div>;
export const Btn=({children,onClick,cls,disabled})=><button type="button" onClick={onClick} disabled={disabled} className={"px-3 py-2 md:py-1.5 rounded-lg text-sm font-medium transition "+(cls||"bg-sky-600 hover:bg-sky-500 text-white")+(disabled?" opacity-50 cursor-not-allowed":"")}>{children}</button>;
export const SubTabs=({value,onChange,items})=><div className="gm-tabs" role="tablist">{items.map(([k,t])=><button key={k} type="button" role="tab" aria-selected={value===k} onClick={()=>onChange(k)} className={"gm-tab"+(value===k?" is-active":"")}>{t}</button>)}</div>;
export const ExportBtn=({onClick,label})=>{const [busy,setBusy]=useState(false);
 return <Btn cls="bg-slate-700 hover:bg-slate-600" onClick={async()=>{if(busy)return;setBusy(true);try{await onClick();}finally{setBusy(false);}}}><span className="flex items-center gap-1">⬇ {busy?"Export…":(label||"Exporter Excel")}</span></Btn>;};
export const fmtFourn=(l)=>(l||[]).filter(Boolean).map(f=>f.nom+(f.tel?" — "+f.tel:"")).join("\n");
export const ouiNon=(b)=>b?"Oui":"Non";
export const Modal=({title,onClose,children,wide})=>(
 <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-2 sm:p-4" onClick={onClose}>
  <div className={"gm-modal bg-slate-800 border border-slate-700 rounded-xl w-full "+(wide==="full"?"max-w-[1500px]":wide==="xl"?"max-w-5xl":wide?"max-w-3xl":"max-w-lg")+" p-3 sm:p-5 max-h-[92vh] sm:max-h-[85vh] overflow-y-auto"} onClick={e=>e.stopPropagation()}>
   <div className="gm-modal-head flex justify-between items-center mb-3"><h3 className="text-slate-100 font-semibold">{title}</h3><button onClick={onClose} className="gm-icon-btn" aria-label="Fermer">{I.x}</button></div>
   {children}
  </div></div>);
export const Field=({label,children})=><label className="block text-xs text-slate-400 mb-1 mt-2">{label}{children}</label>;
export const Inp=(p)=><input {...p} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1"/>;

export const typeLabel=(d)=>d.typeMaintenance==="Corrective"?"Corrective — "+(d.sousType||"Curative"):(d.typeMaintenance||"Corrective");

export function GraviteBar({g}){
 const cls=g>=4?"bg-rose-500":g===3?"bg-orange-500":g===2?"bg-amber-500":"bg-slate-400";
 return (<div className="flex items-center gap-1"><div className="flex gap-0.5">{[1,2,3,4].map(i=><div key={i} className={"w-2 h-4 rounded-sm "+(i<=g?cls:"bg-slate-700")}></div>)}</div><span className="text-xs text-slate-400 ml-1">{g}/4</span></div>);
}

/* ===== Congés des intervenants ===== */
export function MultiInter({inter,value,onChange,sys,date,extraDates}){
 const filtres=interDuSysteme(inter,sys);
 const toggle=(n)=>onChange(value.includes(n)?value.filter(x=>x!==n):[...value,n]);
 // Intervenants sélectionnés qui sont pourtant en congé à la date de l'intervention
 const aRemplacer=date?value.map(n=>{const t=inter.find(x=>x.nom===n);const c=congeAt(t,date);return c?{n,c}:null;}).filter(Boolean):[];
 // Congés qui tombent sur d'autres occurrences (plan récurrent) : simple avertissement
 const autres=(extraDates||[]).length?value.map(n=>{const t=inter.find(x=>x.nom===n);const ds=(extraDates||[]).filter(d=>d!==date&&congeAt(t,d));return ds.length?{n,ds}:null;}).filter(Boolean):[];
 return <div>
  {sys && filtres.length<inter.length && <div className="text-[11px] text-slate-500 mb-1">Liste limitée aux intervenants (technicien, chargé de maintenance, responsable...) du système {sys}.</div>}
  {date && nonOuvre(date) && <div className="mb-1 rounded-lg border border-amber-700 bg-amber-900/20 px-2 py-1.5 text-xs text-amber-400">🎌 {frDate(date)} : {nonOuvre(date).nom}. Assignez uniquement pour un travail exceptionnel.</div>}
  {aRemplacer.length>0 && <div className="mb-1 rounded-lg border border-rose-700 bg-rose-900/30 px-2 py-1.5 text-xs text-rose-300">⚠ {aRemplacer.map(x=>x.n+" est en congé "+libConge(x.c)).join(" ; ")}. Retirez-le et choisissez un autre intervenant.</div>}
  {autres.length>0 && <div className="mb-1 rounded-lg border border-amber-700 bg-amber-900/20 px-2 py-1.5 text-xs text-amber-400">⚠ {autres.map(x=>x.n+" sera en congé le "+x.ds.slice(0,3).map(frDate).join(", ")+(x.ds.length>3?"…":"")).join(" ; ")} : prévoyez un remplaçant pour ces dates.</div>}
  <div className="flex flex-wrap gap-1 mt-1">{filtres.map(i=>{
   const cg=date?congeAt(i,date):null, sel=value.includes(i.nom);
   if(cg && !sel) return <button type="button" key={i.mat} disabled title={"En congé "+libConge(cg)} className="px-2 py-1 rounded-lg text-xs border border-slate-700 bg-slate-900 text-slate-500 opacity-60 cursor-not-allowed">⛔ {i.nom} <span className="text-slate-500">— en congé {libConge(cg)}</span></button>;
   return <button type="button" key={i.mat} onClick={()=>toggle(i.nom)} className={"px-2 py-1 rounded-lg text-xs border "+(cg?"bg-rose-700 border-rose-500 text-white":sel?"bg-sky-600 border-sky-500 text-white":"bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-700")}>{sel?"✓ ":"+ "}{i.nom} <span className="opacity-70">{i.poste}</span>{i.externe && <span className="ml-1 px-1 rounded bg-amber-600 text-amber-50">Externe</span>}{cg && <span> — en congé</span>}</button>;
  })}</div>
 </div>;
}
export const ProgressBar=({pct})=>(<div className="flex items-center gap-2 min-w-[110px]"><div className="flex-1 bg-slate-700 rounded-full h-2 overflow-hidden"><div className={"h-2 rounded-full "+(pct>=100?"bg-emerald-500":"bg-amber-500")} style={{width:pct+"%"}}></div></div><span className="text-xs text-slate-300 w-9 text-right">{pct}%</span></div>);
export const KPI=({items})=>(<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
 {items.map(([l,v,c,clic])=>{const carte=<Card key={l} cls={"kpi-tile "+c}><div className="kpi-label text-xs text-slate-400">{l}</div><div className={"kpi-value text-2xl font-bold "+c}>{v}</div></Card>;
  return clic?<button type="button" key={l} onClick={clic} title="Voir les OT" className="text-left grid cursor-pointer">{carte}</button>:carte;})}
</div>);
export const Segment=({value,options,onChange})=><div className="flex gap-1 mt-1">{options.map(o=><button type="button" key={o} onClick={()=>onChange(o)} className={"px-3 py-1.5 rounded-lg text-sm border "+(value===o?"bg-sky-600 border-sky-500 text-white":"bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-700")}>{o==="Jour"?"☀️ Jour":o==="Nuit"?"🌙 Nuit":o}</button>)}</div>;
export const HoraireConsignation=({v,onChange})=><div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
 <div><div className="text-xs text-slate-400">Durée de travail (Jour / Nuit)</div><Segment value={v.horaire||"Jour"} options={["Jour","Nuit"]} onChange={x=>onChange({horaire:x})}/></div>
 <div><div className="text-xs text-slate-400">Consignation nécessaire ?</div><Segment value={v.consignation||"Non"} options={["Oui","Non"]} onChange={x=>onChange({consignation:x})}/></div>
</div>;
export const Info=({l,children})=><div><div className="text-xs text-slate-500">{l}</div><div className="text-sm text-slate-200">{children}</div></div>;

export const EquipSelect=({equipements,value,onPick})=>(
 <select value={value} onChange={e=>{const eq=equipements.find(x=>x.code===e.target.value);onPick(eq||null);}} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm mt-1">
  <option value="">— Choisir un équipement —</option>
  {equipements.map(e=><option key={e.code} value={e.code}>{e.code} — {e.nom}</option>)}
 </select>);

export function MotifForm({onSubmit}){
 const [motif,setMotif]=useState("");
 return (<div>
  <Field label="Motif d'annulation"><textarea value={motif} onChange={e=>setMotif(e.target.value)} rows="3" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1"/></Field>
  <div className="flex justify-end mt-3"><Btn cls="bg-rose-700 hover:bg-rose-600" onClick={()=>onSubmit(motif)}>Confirmer l'annulation</Btn></div>
 </div>);
}

export function MateriauxSection({label,categorie,pieces,list,setList}){
 const options=pieces.filter(p=>p.categorie===categorie);
 const [sel,setSel]=useState("");
 const [qte,setQte]=useState(1);
 const [ouvert,setOuvert]=useState(false);
 function ajouter(){ if(!sel) return; setList(l=>[...l,{code:sel,qte}]); setSel(""); setQte(1); setOuvert(false); }
 return (<div>
  <div className="text-xs text-slate-400 mt-3 font-medium">{label} (prix hérité de la fiche magasin) — modifiable</div>
  {list.length===0 && <div className="text-xs text-slate-500 mt-1">Aucun{categorie==="Pièce"?"e":""} {categorie.toLowerCase()} pour le moment.</div>}
  {list.map((it,idx)=>{const pc=pieces.find(p=>p.code===it.code);return <div key={idx} className="text-xs flex justify-between bg-slate-900 rounded px-2 py-1 mt-1"><span>{it.code} — {pc?.nom} × {it.qte}</span><span className="flex items-center gap-2">{(Math.round((pc?(categorie==="Outillage"?coutOutillageUnitaire(pc.prix):pc.prix)*it.qte:0)*100)/100).toLocaleString()} DA{categorie==="Outillage"?" (prix ÷ 1095)":""}<button type="button" className="text-slate-500 hover:text-rose-400" onClick={()=>setList(l=>l.filter((_,i)=>i!==idx))}>{I.x}</button></span></div>;})}
  {options.length===0 ? <div className="text-xs text-slate-600 mt-1">Aucun article de catégorie "{categorie}" dans le magasin.</div> : <>
  {!ouvert && <button type="button" onClick={()=>setOuvert(true)} className="text-xs text-sky-400 hover:underline mt-2">+ Ajouter / modifier {categorie==="Pièce"?"une pièce":categorie==="Outillage"?"un outillage":"un consommable"}</button>}
  {ouvert && <div className="flex gap-1 mt-2">
   <select value={sel} onChange={e=>setSel(e.target.value)} className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"><option value="">— Choisir —</option>{options.map(p=><option key={p.code} value={p.code}>{p.code} — {p.nom} (PU {p.prix} DA{categorie==="Outillage"?" → "+(Math.round(coutOutillageUnitaire(p.prix)*100)/100).toLocaleString()+" DA / OT":""})</option>)}</select>
   <input type="number" min="1" value={qte} onChange={e=>setQte(Number(e.target.value))} className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={ajouter}>+ Ajouter</Btn>
  </div>}
  </>}
 </div>);
}
export const Chk=({checked,onChange,children,disabled})=><label className={"flex items-center gap-1.5 text-sm "+(disabled?"opacity-60 cursor-not-allowed":"cursor-pointer")}><input type="checkbox" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/>{children}</label>;

// Lien vers la FMP d'origine : ouvrable s'il s'agit d'une adresse web ; un chemin réseau (\\serveur\…, fichier local)
// ne peut pas être ouvert depuis une page web (sécurité des navigateurs) : il est affiché avec un bouton « Copier ».
export function LienFMP({fmp}){
 if(!fmp) return null;
 const web=/^https?:\/\//i.test(fmp.lien||"");
 const copier=()=>{try{navigator.clipboard.writeText(fmp.lien||fmp.fichier||"");}catch(e){/* presse-papiers indisponible */}};
 return <span className="inline-flex flex-wrap items-center gap-2" data-testid="lien-fmp">
  <b>{fmp.ref||fmp.fichier}</b>
  {web?<a href={fmp.lien} target="_blank" rel="noopener noreferrer" className="text-sky-400 underline">Ouvrir la FMP</a>
   :fmp.lien?<><span className="text-xs text-slate-500 break-all">{fmp.lien}</span><button type="button" onClick={copier} className="text-xs text-sky-400 underline">Copier le chemin</button></>:null}
 </span>;
}

// Zone de suppression d'une fiche : bouton désactivé avec la raison tant que l'élément est utilisé ailleurs ;
// confirmation explicite ; la suppression est logique côté serveur (conservée et tracée dans le journal d'audit).
export function ZoneSuppression({quoi,bloque,onSupprimer,ouverte=false,note}){
 const [demande,setDemande]=React.useState(ouverte);
 const ref=React.useRef(null);
 React.useEffect(()=>{ if(ouverte && ref.current && ref.current.scrollIntoView) ref.current.scrollIntoView({block:"nearest"}); },[ouverte]);
 return <div ref={ref} className="mt-4 pt-3 border-t border-slate-700" data-testid="zone-suppression">
  {bloque
   ? <div className="flex items-start gap-2 text-xs text-slate-400"><button type="button" disabled className="px-3 py-1.5 rounded-lg text-sm font-medium bg-slate-600 text-slate-400 cursor-not-allowed shrink-0">Supprimer</button><span>Suppression impossible : {bloque}</span></div>
   : !demande
    ? <button type="button" onClick={()=>setDemande(true)} className="px-3 py-1.5 rounded-lg text-sm font-medium bg-rose-700 hover:bg-rose-600 text-white">Supprimer {quoi}</button>
    : <div className="rounded-lg border border-rose-700 bg-rose-900/30 p-3 text-sm" role="alertdialog">
       <div className="text-rose-300 font-medium">Supprimer définitivement {quoi} ?</div>
       <div className="text-xs text-slate-400 mt-1">{note||"Il disparaît pour tous les utilisateurs. La suppression est enregistrée dans le journal d'audit (qui, quand, contenu supprimé)."}</div>
       <div className="flex gap-2 mt-2"><button type="button" onClick={onSupprimer} className="px-3 py-1.5 rounded-lg text-sm font-medium bg-rose-700 hover:bg-rose-600 text-white">Oui, supprimer</button>
        <button type="button" onClick={()=>setDemande(false)} className="px-3 py-1.5 rounded-lg text-sm font-medium bg-slate-700 hover:bg-slate-600">Annuler</button></div>
      </div>}
 </div>;
}

// Changement manuel de statut, réservé au super administrateur : motif facultatif, tracé dans l'élément
// (historiqueStatut) et dans le journal d'audit. Aucun effet automatique (stock, DI liée, préventif…).
export const ETATS_MANUELS={
 di:["À Transmettre","Transmis","Traité","Annulé"],
 ot:["En cours","En attente pièce","À clôturer","Clôturé","Annulé"],
 ds:["Transmis au Magasinier","En attente pièce","BS généré","Traité","Annulé"],
 bs:["À traiter","Traité","Annulé"],
};
export const avecStatut=(x,etat,par,motif)=>({...x,etat,historiqueStatut:[...(x.historiqueStatut||[]),{de:x.etat,a:etat,par,le:new Date().toISOString().slice(0,16).replace("T"," "),manuel:true,...(motif?{motif}:{})}]});
export function StatutManuel({etats,valeur,onAppliquer,quoi=""}){
 const [etat,setEtat]=React.useState(valeur); const [motif,setMotif]=React.useState(""); const [ouvert,setOuvert]=React.useState(false);
 if(!ouvert) return <button type="button" className="text-xs text-amber-400 underline" onClick={()=>{setEtat(valeur);setOuvert(true);}} data-testid="statut-manuel">Changer le statut (super admin)</button>;
 return <div className="rounded-lg border border-amber-600 bg-amber-900/20 p-2 mt-2 text-xs space-y-1" data-testid="statut-manuel-form">
  <div className="text-amber-300 font-medium">Changement manuel du statut{quoi?" — "+quoi:""}</div>
  <div className="flex flex-wrap gap-2 items-center">
   <select aria-label="Nouveau statut" value={etat} onChange={e=>setEtat(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1">{etats.map(x=><option key={x}>{x}</option>)}</select>
   <input aria-label="Motif du changement" value={motif} onChange={e=>setMotif(e.target.value)} placeholder="Motif (recommandé)" className="flex-1 min-w-[160px] bg-slate-900 border border-slate-700 rounded px-2 py-1"/>
   <button type="button" className="px-2 py-1 rounded bg-amber-600 text-white disabled:opacity-40" disabled={etat===valeur} onClick={()=>{onAppliquer(etat,motif.trim());setOuvert(false);}}>Appliquer</button>
   <button type="button" className="px-2 py-1 rounded bg-slate-700" onClick={()=>setOuvert(false)}>Annuler</button>
  </div>
  <div className="text-slate-400">Aucun effet automatique (stock, DI liée, préventif, notifications). Le changement est tracé dans l'élément et le journal d'audit.</div>
 </div>;
}
