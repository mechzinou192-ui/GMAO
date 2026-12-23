// Suivi des cahiers des charges (volet 11) : rédaction → transmission aux achats → réserves successives (chacune avec sa remise,
// sa fin de traitement et le nouveau cahier joint) → clôture avec la date de sortie finale. Règles : server/src/cahiers-core.js.
import React,{useEffect,useState} from "react";
import {api} from "../api.js";
import {exporterXlsx} from "../excel.js";
import {flushAll} from "../sync.js";
import {TYPES_CONTRAT} from "../../../server/src/contrats-core.js";
import {ETAT_EN_COURS,ETAT_CLOTURE,controleCahier,reserveOuverte,peutCloturer,ETATS_CAHIER,PROCEDURES,destinataireTransmission,versionsRequises,versionsManquantes,estDeVersion} from "../../../server/src/cahiers-core.js";
import {dateValide} from "../../../server/src/contrats-core.js";
import {Badge,Btn,Card,ExportBtn,Field,Inp,Modal} from "../ui/base.jsx";
import {I} from "../ui/icones.jsx";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";

const ACCEPT=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const jj=(d)=>dateValide(d)?d.slice(8,10)+"/"+d.slice(5,7)+"/"+d.slice(0,4):"—";
const zone="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1";
const libTransmission=(p)=>"Date de transmission "+destinataireTransmission(p);
const useAnnuaire=()=>{ const [l,setL]=useState([]); useEffect(()=>{ let ok=true; api.annuaire().then(r=>ok&&setL(r.users||[])).catch(()=>{}); return ()=>{ok=false;}; },[]); return l; };

function FicheCahier({r,nouveau,unites,peutEcrire,onCreer,onSave,onSupprimer,onFermer}){
 const annuaire=useAnnuaire();
 const [f,setF]=useState(nouveau?{unit:unites[0]||"",nom:"",type:"",procedure:"",createurId:"",dateRedaction:"",dateTransmissionAchats:""}:{});
 const [etat,setEtat]=useState(""); const [dateEtat,setDateEtat]=useState(""); const [choix,setChoix]=useState(""); const [manuel,setManuel]=useState(""); const [dateFinale,setDateFinale]=useState("");
 const [err,setErr]=useState(""); const [envoi,setEnvoi]=useState(false);
 const maj=(k)=>(e)=>setF(x=>({...x,[k]:e.target.value}));
 const nomDe=(id)=>annuaire.find(u=>u.id===id)?.nom||id;
 const sauver=async(next)=>{ setErr(""); const msg=controleCahier(r,next); if(msg){ setErr(msg); return false; } setEnvoi(true); try{ await onSave(next); setEnvoi(false); return true; }catch(x){ setErr(x.message); setEnvoi(false); return false; } };
 async function creer(){
  setErr(""); const d={...f,nom:f.nom.trim(),createur:nomDe(f.createurId),destinataires:[],fichiers:[],reserves:[],etat:ETAT_EN_COURS};
  if(!d.unit) return setErr("Choisissez l'unité.");
  if(!d.procedure) return setErr("Choisissez Consultation ou Appel d'offres.");
  const msg=controleCahier(null,d); if(msg) return setErr(msg);
  setEnvoi(true);
  try{ const rec=await onCreer(d); if(!rec){ setErr("Numérotation indisponible : cahier non créé."); setEnvoi(false); return; } onFermer(rec.code); }
  catch(x){ setErr(x.network?"Serveur injoignable : cahier non enregistré.":x.message); }
  setEnvoi(false);
 }
 if(nouveau) return <Modal title="Nouveau cahier des charges" onClose={()=>onFermer()} wide>
  <div className="grid sm:grid-cols-2 gap-x-4" data-testid="nouveau-cahier">
   <Field label="Unité"><select aria-label="Unité du cahier" value={f.unit} onChange={maj("unit")} className={zone}>{unites.map(u=><option key={u}>{u}</option>)}</select></Field>
   <Field label="Nom / référence du contrat"><Inp aria-label="Nom / référence du contrat" value={f.nom} onChange={maj("nom")}/></Field>
   <Field label="Type"><select aria-label="Type du cahier" value={f.type} onChange={maj("type")} className={zone}><option value="">— Choisir —</option>{TYPES_CONTRAT.map(t=><option key={t}>{t}</option>)}</select></Field>
   <Field label="Consultation ou appel d'offres"><select aria-label="Procédure" value={f.procedure} onChange={maj("procedure")} className={zone}><option value="">— Choisir —</option>{PROCEDURES.map(t=><option key={t}>{t}</option>)}</select></Field>
   <Field label="Créateur du cahier des charges"><select aria-label="Créateur du cahier des charges" value={f.createurId} onChange={maj("createurId")} className={zone}><option value="">— Choisir un utilisateur —</option>{annuaire.map(u=><option key={u.id} value={u.id}>{u.nom} ({u.role})</option>)}</select></Field>
   <Field label="Date de rédaction"><Inp type="date" aria-label="Date de rédaction" value={f.dateRedaction} onChange={maj("dateRedaction")}/></Field>
   <Field label={libTransmission(f.procedure)}><Inp type="date" aria-label={libTransmission(f.procedure)} value={f.dateTransmissionAchats} onChange={maj("dateTransmissionAchats")}/></Field>
  </div>
  {err&&<div className="mt-3 text-sm text-rose-100 bg-rose-900/60 border border-rose-500 rounded-lg px-3 py-2" role="alert">⚠ {err}</div>}
  <div className="text-xs text-slate-500 mt-2">Après l'enregistrement, vous joindrez le cahier, choisirez ses destinataires puis suivrez les réserves depuis sa fiche.</div>
  <div className="flex justify-end gap-2 mt-3"><Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>onFermer()}>Annuler</Btn><Btn onClick={creer} disabled={envoi}>{envoi?"Enregistrement…":"Créer le cahier des charges"}</Btn></div>
 </Modal>;

 const reserves=r.reserves||[], ouverte=reserveOuverte(r), clos=r.etat===ETAT_CLOTURE, edit=peutEcrire&&!clos;
 const ajouterDest=(d)=>{ if((r.destinataires||[]).some(x=>(d.id&&x.id===d.id)||(!d.id&&!x.id&&x.nom.toLowerCase()===d.nom.toLowerCase()))) return setErr("Destinataire déjà dans la liste."); sauver({...r,destinataires:[...(r.destinataires||[]),d]}); };
 const retirerDest=(i)=>sauver({...r,destinataires:r.destinataires.filter((_,k)=>k!==i)});
 const majReserve=(i,k,v)=>sauver({...r,reserves:reserves.map((x,j)=>{ if(j!==i) return x; const n={...x,[k]:v}; if(!v) delete n[k]; return n; })});
 const nouvelleReserve=()=>sauver({...r,reserves:[...reserves,{numero:reserves.length+1,dateRemise:new Date().toISOString().slice(0,10)}]});
 async function deposer(e,s){
  const x=e.target.files?.[0]; e.target.value=""; if(!x) return;
  if(!/\.(pdf|docx)$/i.test(x.name)) return setErr("Le cahier se joint en Word (.docx) ou PDF.");
  setEnvoi(true); setErr("");
  try{ await flushAll(); const m=await api.uploadFile("cahiers",r.code,x,x.name); await onSave({...r,fichiers:[...(r.fichiers||[]),{id:m.id,nom:m.name,mime:m.mime,taille:m.size,version:s.version,...(s.nature?{nature:s.nature}:{})}]}); }
  catch(y){ setErr(y.network?"Serveur injoignable : fichier non envoyé.":y.message); }
  setEnvoi(false);
 }
 async function retirer(fic){ try{ await api.deleteFile(fic.id); }catch(x){ if(x.status!==404){ setErr(x.message); return; } } sauver({...r,fichiers:r.fichiers.filter(x=>x.id!==fic.id)}); }
 const clore=()=>sauver({...r,etat:ETAT_CLOTURE,dateSortieFinale:dateFinale});
 const rouvrir=()=>{ const n={...r,etat:ETAT_EN_COURS}; delete n.dateSortieFinale; return sauver(n); };
 const manque=versionsManquantes(r);
 const lecture=(l,v)=><div><div className="text-xs text-slate-400">{l}</div><div>{v||"—"}</div></div>;
 return <Modal title={"Cahier des charges "+r.code+" — "+r.unit} onClose={()=>onFermer()} wide>
  <div className="space-y-4 text-sm" data-testid="fiche-cahier">
   <div className="grid sm:grid-cols-3 gap-3"><div className="sm:col-span-3"><Badge t={r.etat}/> <span className="text-slate-400 text-xs ml-2">{r.type}</span></div>
    {lecture("Nom / référence du contrat",r.nom)}{lecture("Créateur",r.createur)}{lecture("Date de rédaction",jj(r.dateRedaction))}{lecture("Procédure",r.procedure)}{lecture("Transmission "+destinataireTransmission(r.procedure),jj(r.dateTransmissionAchats))}{clos&&lecture("Sortie finale",jj(r.dateSortieFinale))}</div>
   <div><div className="text-xs text-slate-400 mb-1">Destinataires du cahier</div>
    <ul className="space-y-1">{(r.destinataires||[]).map((d,i)=><li key={i} className="flex items-center gap-2">👤 {d.nom}{!d.id&&<span className="text-xs text-slate-500">(saisi à la main)</span>}{edit&&<button type="button" className="text-rose-400 text-xs" aria-label={"Retirer "+d.nom} onClick={()=>retirerDest(i)}>✕</button>}</li>)}
     {!(r.destinataires||[]).length&&<li className="text-xs text-slate-500">Aucun destinataire choisi.</li>}</ul>
    {edit&&<div className="flex gap-2 flex-wrap mt-2">
     <select aria-label="Ajouter un destinataire" value={choix} onChange={e=>{ const u=annuaire.find(x=>x.id===e.target.value); setChoix(""); if(u) ajouterDest({id:u.id,nom:u.nom}); }} className={zone+" !w-auto !mt-0"}><option value="">+ Choisir un utilisateur…</option>{annuaire.map(u=><option key={u.id} value={u.id}>{u.nom} ({u.role})</option>)}</select>
     <Inp aria-label="Destinataire saisi à la main" placeholder="ou nom d'une personne hors application" value={manuel} onChange={e=>setManuel(e.target.value)}/>
     <Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>{ const n=manuel.trim(); if(n.length<2) return setErr("Nom du destinataire : 2 caractères au moins."); setManuel(""); ajouterDest({nom:n}); }}>Ajouter</Btn></div>}
   </div>
   <div><div className="text-xs text-slate-400 mb-1">Versions du cahier (Word ou PDF)</div>
    {versionsRequises(r).map(s=>{const siens=(r.fichiers||[]).filter(x=>estDeVersion(x,s)); const courante=!s.nature&&s.version===reserves.length;
     return <div key={(s.nature||"")+s.version} className="mb-2"><span className="text-xs text-slate-500">{siens.length?"✔ ":"○ "}{s.lib}</span>
     <ul>{siens.map(x=><li key={x.id} className="flex items-center gap-2"><span>{/word/.test(x.mime)?"📝":"📄"}</span><a className="text-sky-400 hover:underline" href={api.fileUrl(x.id)} download={x.nom}>{x.nom}</a>{edit&&<button type="button" className="text-rose-400 text-xs" aria-label={"Retirer "+x.nom} onClick={()=>retirer(x)}>✕</button>}</li>)}</ul>
     {edit&&<label className="inline-block px-2 py-1 rounded text-xs bg-slate-700 hover:bg-slate-600 text-slate-100 cursor-pointer">+ Joindre<input type="file" accept={ACCEPT} className="hidden" aria-label={courante?"Joindre le cahier":"Joindre : "+s.lib} onChange={e=>deposer(e,s)}/></label>}</div>;})}</div>
   <div><div className="text-xs text-slate-400 mb-1">Réserves</div>
    {reserves.map((x,i)=><div key={x.numero} className="grid sm:grid-cols-3 gap-3 items-end border-t border-slate-700 py-2" data-testid={"reserve-"+x.numero}>
     <div className="font-medium">Réserve n°{x.numero}</div>
     <label className="text-xs text-slate-400">Date de remise de réserve<Inp type="date" aria-label={"Date de remise de réserve n°"+x.numero} value={x.dateRemise||""} disabled={!edit} onChange={e=>majReserve(i,"dateRemise",e.target.value)}/></label>
     <label className="text-xs text-slate-400">Date de fin de traitement de réserve<Inp type="date" aria-label={"Date de fin de traitement de réserve n°"+x.numero} value={x.dateFinTraitement||""} disabled={!edit} onChange={e=>majReserve(i,"dateFinTraitement",e.target.value)}/></label></div>)}
    {!reserves.length&&<div className="text-xs text-slate-500">Aucune réserve.</div>}
    {edit&&<Btn cls="bg-slate-700 hover:bg-slate-600 mt-2" onClick={nouvelleReserve} disabled={!!ouverte||envoi}>+ Réserve n°{reserves.length+1}</Btn>}
    {edit&&ouverte&&<div className="text-xs text-amber-400 mt-1">Indiquez la fin de traitement de la réserve n°{ouverte.numero}, puis joignez le nouveau cahier.</div>}</div>
   <div className="border-t border-slate-700 pt-3"><div className="text-xs text-slate-400 mb-1">Suivi de l'état</div>
    {(r.suivi||[]).map((x,i)=><div key={i} className="text-xs">{jj(x.date)} — {x.etat}</div>)}
    {edit&&<div className="flex gap-2 flex-wrap items-end mt-1">
     <select aria-label="Nouvel état" value={etat} onChange={e=>setEtat(e.target.value)} className={zone+" !w-auto !mt-0"}><option value="">— Nouvel état —</option>{ETATS_CAHIER.filter(x=>x!==ETAT_CLOTURE&&x!==r.etat).map(x=><option key={x}>{x}</option>)}</select>
     <Inp type="date" aria-label="Date du changement d'état" value={dateEtat} onChange={e=>setDateEtat(e.target.value)}/>
     <Btn disabled={!etat||!dateEtat||envoi} onClick={()=>sauver({...r,etat,suivi:[...(r.suivi||[]),{etat,date:dateEtat}]})}>Changer l'état</Btn></div>}</div>
   {edit&&manque.length>0&&<div className="text-xs text-amber-400">Pour clôturer, joignez : {manque.map(s=>s.lib).join(" ; ")}.</div>}
   {(edit||clos)&&<div className="border-t border-slate-700 pt-3">
    {clos?<div className="flex items-center gap-3">Cahier clôturé le <b>{jj(r.dateSortieFinale)}</b>{peutEcrire&&<Btn cls="bg-slate-700 hover:bg-slate-600" onClick={rouvrir}>Rouvrir</Btn>}</div>
     :<div className="flex items-end gap-3 flex-wrap"><label className="text-xs text-slate-400">Date de sortie finale du cahier des charges<Inp type="date" aria-label="Date de sortie finale" value={dateFinale} onChange={e=>setDateFinale(e.target.value)}/></label>
      <Btn onClick={clore} disabled={!peutCloturer(r)||!dateFinale||envoi}>Clôturer le cahier des charges</Btn></div>}</div>}
   {err&&<div className="text-sm text-rose-100 bg-rose-900/60 border border-rose-500 rounded-lg px-3 py-2" role="alert">⚠ {err}</div>}
   <div className="flex justify-between"><div>{edit&&<Btn cls="bg-rose-700 hover:bg-rose-600" onClick={()=>{ if(window.confirm("Supprimer ce cahier des charges et ses pièces jointes ?")) onSupprimer(r); }}>Supprimer</Btn>}</div><Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>onFermer()}>Fermer</Btn></div>
  </div>
 </Modal>;
}

export function CahiersSection({cahiers,unitesEcriture,sa,onCreer,onSave,onSupprimer}){
 const [ouvert,setOuvert]=useState(null); const [nouveau,setNouveau]=useState(false); const [fEtat,setFEtat]=useState("");
 const etatsFiltre=[...new Set([...ETATS_CAHIER,...cahiers.map(c=>c.etat)])];
 const liste=cahiers.filter(c=>!fEtat||c.etat===fEtat); const courant=ouvert&&cahiers.find(c=>c.code===ouvert);
 const peutEcrire=(u)=>sa||unitesEcriture.includes(u);
 const fc=useFiltres(liste,[{h:"Code",v:c=>c.code},{h:"Unité",v:c=>c.unit},{h:"Nom / référence",v:c=>c.nom},{h:"Type",v:c=>c.type===TYPES_CONTRAT[0]?"Matériel roulant":"Hors mat. roulant"},{h:"Créateur",v:c=>c.createur},{h:"Rédaction",v:c=>jj(c.dateRedaction)},{h:"Procédure",v:c=>c.procedure},{h:"Transmission",v:c=>jj(c.dateTransmissionAchats)},{h:"Réserves",v:c=>(c.reserves||[]).length},{h:"Sortie finale",v:c=>jj(c.dateSortieFinale)},{h:"État",v:c=>c.etat}]);
 const exporter=()=>exporterXlsx({fichier:"Cahiers_des_charges",feuilles:[{nom:"Cahiers des charges",titre:"Suivi des cahiers des charges"+(fEtat?" — "+fEtat:""),
  colonnes:[{h:"Code"},{h:"Unité"},{h:"Nom / référence",max:50},{h:"Type"},{h:"Créateur"},{h:"Rédaction",t:"date"},{h:"Procédure"},{h:"Transmission",t:"date"},{h:"Réserves",t:"num"},{h:"Sortie finale",t:"date"},{h:"État"},{h:"Destinataires",max:60}],
  lignes:fc.lignes.map(c=>[c.code,c.unit,c.nom,c.type,c.createur,c.dateRedaction,c.procedure||"",c.dateTransmissionAchats,(c.reserves||[]).length,c.dateSortieFinale||"",c.etat,(c.destinataires||[]).map(d=>d.nom).join(" ; ")])}]});
 return (<Card>
  <div className="flex justify-between items-center flex-wrap gap-2 mb-2" data-testid="cahiers-section">
   <div className="text-sm font-medium text-slate-200">Cahiers des charges</div>
   <div className="flex gap-2 flex-wrap items-center">
    <select aria-label="Filtrer les cahiers par état" value={fEtat} onChange={e=>setFEtat(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"><option value="">Tous les états</option>{etatsFiltre.map(x=><option key={x}>{x}</option>)}</select>
    <ExportBtn onClick={exporter}/>
    {unitesEcriture.length>0&&<Btn onClick={()=>setNouveau(true)}><span className="flex items-center gap-1">{I.plus} Nouveau cahier des charges</span></Btn>}</div></div>
  {liste.length===0?<div className="text-xs text-slate-500">Aucun cahier des charges.</div>:
   <div className="overflow-x-auto"><EffacerFiltres f={fc}/><table className="w-full text-xs"><thead><Entetes f={fc}/></thead>
   <tbody>{fc.lignes.map(c=><tr key={c.code} onClick={()=>setOuvert(c.code)} className="border-t border-slate-700 cursor-pointer hover:bg-slate-700/30" data-testid={"cahier-"+c.code}>
    <td className="py-1.5 text-sky-400 whitespace-nowrap">{c.code}</td><td>{c.unit}</td><td className="max-w-[14rem] truncate" title={c.nom}>{c.nom}</td><td>{c.type===TYPES_CONTRAT[0]?"Matériel roulant":"Hors mat. roulant"}</td><td>{c.createur}</td>
    <td className="whitespace-nowrap">{jj(c.dateRedaction)}</td><td>{c.procedure||"—"}</td><td className="whitespace-nowrap">{jj(c.dateTransmissionAchats)}</td><td>{(c.reserves||[]).length}</td><td className="whitespace-nowrap">{jj(c.dateSortieFinale)}</td><td><Badge t={c.etat}/></td></tr>)}</tbody></table></div>}
  {nouveau&&<FicheCahier nouveau unites={unitesEcriture} peutEcrire onCreer={onCreer} onSave={onSave} onSupprimer={onSupprimer} onFermer={(code)=>{ setNouveau(false); if(code) setOuvert(code); }}/>}
  {courant&&<FicheCahier key={courant.code+"-"+courant.etat+"-"+(courant.reserves||[]).length+"-"+(courant.fichiers||[]).length+"-"+(courant.destinataires||[]).length} r={courant} peutEcrire={peutEcrire(courant.unit)} onCreer={onCreer} onSave={onSave} onSupprimer={(r)=>{onSupprimer(r); setOuvert(null);}} onFermer={()=>setOuvert(null)}/>}
 </Card>);
}
