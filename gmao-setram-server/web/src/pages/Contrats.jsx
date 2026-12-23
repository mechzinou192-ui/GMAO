// Suivi des contrats (volet 10) : contrats de matériel roulant ou hors matériel roulant, pièce jointe Word / PDF obligatoire.
// Un contrat est d'abord enregistré « Incomplet », sa pièce est déposée, puis il passe « Actif » ; sans pièce il reste « Incomplet »
// (le serveur refuse un contrat « Actif » sans pièce). Règles et calculs : server/src/contrats-core.js.
import React,{useMemo,useState} from "react";
import {api} from "../api.js";
import {exporterXlsx} from "../excel.js";
import {flushAll} from "../sync.js";
import {TYPES_CONTRAT,TYPE_ROULANT,ETAT_INCOMPLET,ETAT_ACTIF,PREAVIS_MOIS,controleContrat,dateFinContrat,dateNotification,dateValide,alerteContrat,texteAlerte} from "../../../server/src/contrats-core.js";
import {Badge,Btn,Card,ExportBtn,Field,Inp,Modal} from "../ui/base.jsx";
import {I} from "../ui/icones.jsx";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";
import {CahiersSection} from "./Cahiers.jsx";

const ACCEPT=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const fichierOk=(f)=>/\.(pdf|docx)$/i.test(f.name);
const jj=(d)=>dateValide(d)?d.slice(8,10)+"/"+d.slice(5,7)+"/"+d.slice(0,4):"—";
const zone="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1";
const montant=(m)=>typeof m==="number"?m.toLocaleString("fr-FR")+" DA":"—";
const vide=(unit)=>({unit,nom:"",type:"",dateDebut:"",dureeMois:"",montant:""});

function FicheContrat({r,nouveau,unites,peutEcrire,onSave,onCreer,onSupprimer,onFermer}){
 const [f,setF]=useState(nouveau?vide(unites[0]||""):{unit:r.unit,nom:r.nom,type:r.type,dateDebut:r.dateDebut,dureeMois:String(r.dureeMois),montant:String(r.montant)});
 const [fichier,setFichier]=useState(null); const [err,setErr]=useState(""); const [envoi,setEnvoi]=useState(false);
 const maj=(k)=>(e)=>setF(x=>({...x,[k]:e.target.value}));
 const modifiable=peutEcrire;
 const donnees=()=>({...f,nom:f.nom.trim(),dureeMois:f.dureeMois===""?NaN:Number(f.dureeMois),montant:f.montant===""?NaN:Number(f.montant)});
 const fichiersActuels=r?.fichiers||[];
 const choisir=(e)=>{const x=e.target.files?.[0]; e.target.value=""; if(!x) return; if(!fichierOk(x)) return setErr("Le contrat se joint en Word (.docx) ou PDF."); setErr(""); setFichier(x);};
 async function enregistrer(){
  setErr(""); const d=donnees();
  if(nouveau&&!d.unit) return setErr("Choisissez l'unité.");
  if(!fichier&&!fichiersActuels.length) return setErr("La pièce jointe du contrat (Word ou PDF) est obligatoire.");
  const msg=controleContrat(null,{...d,etat:ETAT_INCOMPLET,fichiers:[]}); if(msg) return setErr(msg);
  setEnvoi(true);
  try{
   let rec=r;
   if(nouveau){ rec=await onCreer({...d,etat:ETAT_INCOMPLET,fichiers:[],creePar:r?.creePar}); if(!rec){ setErr("Numérotation indisponible : contrat non créé."); setEnvoi(false); return; } }
   let fichiers=rec.fichiers||[];
   if(fichier){ await flushAll(); const m=await api.uploadFile("contrats",rec.code,fichier,fichier.name); fichiers=[...fichiers,{id:m.id,nom:m.name,mime:m.mime,taille:m.size}]; }
   await onSave({...rec,...(nouveau?{}:d),unit:rec.unit,fichiers,etat:ETAT_ACTIF});
   onFermer();
  }catch(x){ setErr((x.network?"Serveur injoignable : ":"")+x.message+(nouveau?" Le contrat reste « Incomplet » : ouvrez-le pour joindre la pièce.":"")); }
  setEnvoi(false);
 }
 async function retirer(fic){ try{ await api.deleteFile(fic.id); }catch(x){ if(x.status!==404){ setErr(x.message); return; } } onSave({...r,fichiers:fiches(r).filter(x=>x.id!==fic.id),etat:ETAT_INCOMPLET}); }
 const fiches=(x)=>x.fichiers||[];
 const fin=dateFinContrat(donnees()), notif=dateNotification(donnees()), prev=PREAVIS_MOIS[f.type];
 return <Modal title={nouveau?"Nouveau contrat":"Contrat "+r.code+" — "+r.unit} onClose={onFermer} wide>
  <div className="grid sm:grid-cols-2 gap-x-4" data-testid="fiche-contrat">
   {nouveau&&<Field label="Unité"><select aria-label="Unité du contrat" value={f.unit} onChange={maj("unit")} className={zone}>{unites.map(u=><option key={u}>{u}</option>)}</select></Field>}
   <Field label="Nom / référence du contrat"><Inp aria-label="Nom / référence du contrat" value={f.nom} onChange={maj("nom")} disabled={!modifiable}/></Field>
   <Field label="Type de contrat"><select aria-label="Type de contrat" value={f.type} onChange={maj("type")} className={zone} disabled={!modifiable}><option value="">— Choisir —</option>{TYPES_CONTRAT.map(t=><option key={t}>{t}</option>)}</select></Field>
   <Field label="Date de début de contrat"><Inp type="date" aria-label="Date de début de contrat" value={f.dateDebut} onChange={maj("dateDebut")} disabled={!modifiable}/></Field>
   <Field label="Durée du contrat (mois)"><Inp type="number" min="1" step="1" aria-label="Durée du contrat (mois)" value={f.dureeMois} onChange={maj("dureeMois")} disabled={!modifiable}/></Field>
   <Field label="Montant du contrat (DA)"><Inp type="number" min="0" step="any" aria-label="Montant du contrat" value={f.montant} onChange={maj("montant")} disabled={!modifiable}/></Field>
  </div>
  {fin&&<div className="text-xs text-slate-400 mt-1" data-testid="dates-contrat">Fin du contrat : <b className="text-slate-200">{jj(fin)}</b>{notif&&<> · alerte prévue {prev} mois avant, le <b className="text-slate-200">{jj(notif)}</b></>}</div>}
  <div className="mt-3"><div className="text-xs text-slate-400 mb-1">Contrat signé (Word ou PDF) — obligatoire</div>
   {fichiersActuels.length>0&&<ul className="space-y-1 mb-2">{fichiersActuels.map(x=><li key={x.id} className="flex items-center gap-2 text-sm"><span>{/word/.test(x.mime)?"📝":"📄"}</span>
    <a className="text-sky-400 hover:underline" href={api.fileUrl(x.id)} download={x.nom}>{x.nom}</a>
    {modifiable&&fichiersActuels.length>0&&<button type="button" className="text-rose-400 text-xs" aria-label={"Retirer "+x.nom} onClick={()=>retirer(x)}>✕</button>}</li>)}</ul>}
   {modifiable&&<label className="inline-block px-3 py-1.5 rounded-lg text-sm font-medium bg-slate-700 hover:bg-slate-600 text-slate-100 cursor-pointer">+ {fichiersActuels.length?"Ajouter un fichier":"Joindre le contrat"}
    <input type="file" accept={ACCEPT} className="hidden" aria-label="Joindre le contrat" onChange={choisir}/></label>}
   {fichier&&<span className="ml-2 text-sm">📎 {fichier.name} <button type="button" className="text-rose-400 text-xs" aria-label={"Retirer "+fichier.name} onClick={()=>setFichier(null)}>✕</button></span>}
   {!fichiersActuels.length&&!fichier&&<div className="text-xs text-amber-400 mt-1">Aucune pièce jointe : le contrat reste « Incomplet ».</div>}
  </div>
  {err&&<div className="mt-3 text-sm text-rose-100 bg-rose-900/60 border border-rose-500 rounded-lg px-3 py-2" role="alert">⚠ {err}</div>}
  <div className="flex justify-between gap-2 mt-3">
   <div>{!nouveau&&modifiable&&<Btn cls="bg-rose-700 hover:bg-rose-600" onClick={()=>{ if(window.confirm("Supprimer ce contrat et sa pièce jointe ?")) onSupprimer(r); }}>Supprimer</Btn>}</div>
   <div className="flex gap-2"><Btn cls="bg-slate-700 hover:bg-slate-600" onClick={onFermer}>{modifiable?"Annuler":"Fermer"}</Btn>{modifiable&&<Btn onClick={enregistrer} disabled={envoi}>{envoi?"Enregistrement…":"Enregistrer le contrat"}</Btn>}</div>
  </div>
 </Modal>;
}

export function ContratsPage({contrats,unitesEcriture,userId,userNom,sa,onCreer,onSave,onSupprimer,voirContrats=true,voirCahiers=false,cahiers=[],unitesCahiers=[],onCreerCahier,onSaveCahier,onSupprimerCahier}){
 const [ouvert,setOuvert]=useState(null); const [nouveau,setNouveau]=useState(false);
 const [fType,setFType]=useState(""); const [fUnite,setFUnite]=useState("");
 const unites=useMemo(()=>[...new Set(contrats.map(c=>c.unit))].sort(),[contrats]);
 const liste=contrats.filter(c=>(!fType||c.type===fType)&&(!fUnite||c.unit===fUnite));
 const courant=ouvert&&contrats.find(c=>c.code===ouvert);
 const fc=useFiltres(liste,[{h:"Code",v:c=>c.code},{h:"Unité",v:c=>c.unit},{h:"Nom / référence",v:c=>c.nom},{h:"Type",v:c=>c.type===TYPE_ROULANT?"Matériel roulant":"Hors mat. roulant"},{h:"Début",v:c=>jj(c.dateDebut)},{h:"Durée",v:c=>c.dureeMois+" mois"},{h:"Fin",v:c=>jj(dateFinContrat(c))},{h:"Alerte le",v:c=>jj(dateNotification(c))},{h:"Montant",v:c=>montant(c.montant)},{h:"État",v:c=>c.etat}]);
 const peutEcrire=(unit)=>sa||unitesEcriture.includes(unit);
 const aSuivre=contrats.map(c=>({c,a:alerteContrat(c)})).filter(x=>x.a).sort((x,y)=>x.a.jours-y.a.jours);
 const exporter=()=>exporterXlsx({fichier:"Contrats"+(fUnite?"_"+fUnite:""),feuilles:[{nom:"Contrats",titre:"Suivi des contrats"+(fUnite?" — "+fUnite:"")+(fType?" — "+fType:""),
  colonnes:[{h:"Code"},{h:"Unité"},{h:"Nom / référence",max:50},{h:"Type"},{h:"Début",t:"date"},{h:"Durée (mois)",t:"num"},{h:"Fin",t:"date"},{h:"Alerte le",t:"date"},{h:"Montant (DA)",t:"dec"},{h:"État"},{h:"Pièce jointe"}],
  lignes:fc.lignes.map(c=>[c.code,c.unit,c.nom,c.type,c.dateDebut,c.dureeMois,dateFinContrat(c)||"",dateNotification(c)||"",c.montant,c.etat,(c.fichiers||[]).map(x=>x.nom).join(" ; ")])}]});
 const sel="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm";
 return (<div className="space-y-5" data-testid="contrats-page">
  {voirContrats&&<Card>
   <div className="flex justify-between items-center flex-wrap gap-2 mb-2">
    <div><h2 className="font-semibold text-slate-100">Suivi Contrats et Cahiers des Charges</h2>
     <div className="text-xs text-slate-500 max-w-3xl">Contrats de matériel roulant (alerte 12 mois avant l'expiration) et hors matériel roulant (alerte 6 mois avant). Le contrat signé (Word ou PDF) est obligatoire.</div></div>
    <div className="flex gap-2 flex-wrap items-center">
     <select aria-label="Filtrer par type" value={fType} onChange={e=>setFType(e.target.value)} className={sel}><option value="">Tous les types</option>{TYPES_CONTRAT.map(t=><option key={t}>{t}</option>)}</select>
     {unites.length>1&&<select aria-label="Filtrer par unité" value={fUnite} onChange={e=>setFUnite(e.target.value)} className={sel}><option value="">Toutes les unités</option>{unites.map(u=><option key={u}>{u}</option>)}</select>}
     <ExportBtn onClick={exporter}/>
     {unitesEcriture.length>0&&<Btn onClick={()=>setNouveau(true)}><span className="flex items-center gap-1">{I.plus} Nouveau contrat</span></Btn>}
    </div>
   </div>
   {aSuivre.length>0&&<div className={"mb-3 rounded-lg border px-3 py-2 text-xs "+(aSuivre.some(x=>x.a.niveau==="expire")?"border-rose-700 bg-rose-900/30 text-rose-300":"border-amber-700 bg-amber-900/20 text-amber-300")} data-testid="alertes-contrats">
    <div className="font-semibold mb-0.5">⚠ Contrats à suivre ({aSuivre.length})</div>
    {aSuivre.map(({c,a})=><button type="button" key={c.code} className="block text-left hover:underline" onClick={()=>setOuvert(c.code)}>• {c.code} — {c.nom} : {texteAlerte(a)}</button>)}</div>}
   <div className="text-sm font-medium text-slate-200 mb-1">Contrats</div>
   {liste.length===0?<div className="text-xs text-slate-500">Aucun contrat.</div>:
   <div className="overflow-x-auto"><EffacerFiltres f={fc}/><table className="w-full text-xs">
    <thead><Entetes f={fc}/></thead>
    <tbody>{fc.lignes.map(c=><tr key={c.code} onClick={()=>setOuvert(c.code)} className="border-t border-slate-700 cursor-pointer hover:bg-slate-700/30" data-testid={"contrat-"+c.code}>
     <td className="py-1.5 text-sky-400 whitespace-nowrap">{c.code}</td><td>{c.unit}</td><td className="max-w-[14rem] truncate" title={c.nom}>{c.nom}</td>
     <td>{c.type===TYPE_ROULANT?"Matériel roulant":"Hors mat. roulant"}</td><td className="whitespace-nowrap">{jj(c.dateDebut)}</td><td>{c.dureeMois} mois</td>
     <td className="whitespace-nowrap">{jj(dateFinContrat(c))}</td><td className="whitespace-nowrap">{jj(dateNotification(c))}</td><td className="whitespace-nowrap">{montant(c.montant)}</td>
     <td><Badge t={c.etat}/></td></tr>)}</tbody>
   </table></div>}
  </Card>}
  {voirCahiers&&<CahiersSection cahiers={cahiers} unitesEcriture={unitesCahiers} sa={sa} onCreer={onCreerCahier} onSave={onSaveCahier} onSupprimer={onSupprimerCahier}/>}
  {nouveau&&<FicheContrat nouveau unites={unitesEcriture} peutEcrire onCreer={onCreer} onSave={onSave} onSupprimer={onSupprimer} onFermer={()=>setNouveau(false)}/>}
  {courant&&<FicheContrat key={courant.code+"-"+courant.etat+"-"+(courant.fichiers||[]).length} r={courant} unites={unitesEcriture} peutEcrire={peutEcrire(courant.unit)} onCreer={onCreer} onSave={onSave} onSupprimer={(r)=>{onSupprimer(r); setOuvert(null);}} onFermer={()=>setOuvert(null)}/>}
 </div>);
}
