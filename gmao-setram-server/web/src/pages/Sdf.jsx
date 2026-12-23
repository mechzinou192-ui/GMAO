// Sûreté de fonctionnement (SDF) : l'ingénieur SDF de chaque unité joint ses rapports ; chaque fiche = UNE action de maintenance
// (problème détecté, action proposée, responsable, échéance, dates). L'action démarre « En cours » ; l'ingénieur la clôture
// avec sa date de mise en œuvre et sa date de clôture. Trois indicateurs : taux de clôture, part de chaque action dans la durée
// de traitement totale, réactivité (durée d'échéance / durée de traitement). Calculs et contrôles : server/src/sdf-core.js.
import React,{useMemo,useState,useEffect} from "react";
import {api} from "../api.js";
import {exporterXlsx} from "../excel.js";
import {flushAll} from "../sync.js";
import {ETAT_EN_COURS,ETAT_CLOTUREE,ETATS_SDF,controleSdf,dureeTraitement,dureeEcheance,enRetard,indicateursSdf,pourcent,dateValide} from "../../../server/src/sdf-core.js";
import {Badge,Btn,Card,ExportBtn,Field,Inp,KPI,Modal} from "../ui/base.jsx";
import {I} from "../ui/icones.jsx";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";

// Liste des comptes actifs ; un nom déjà saisi à la main reste proposé pour ne pas le perdre.
function ChoixResponsable({value,onChange,name}){
 const [noms,setNoms]=useState([]);
 useEffect(()=>{ let ok=true; api.annuaire().then(r=>ok&&setNoms([...new Set((r.users||[]).map(u=>u.nom))])).catch(()=>{}); return ()=>{ok=false;}; },[]);
 return <select name={name} aria-label="Responsable de l'action" value={value||""} onChange={onChange} className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-sm text-slate-100">
  <option value="">— Choisir un utilisateur —</option>
  {value&&!noms.includes(value)&&<option value={value}>{value}</option>}
  {noms.map(n=><option key={n} value={n}>{n}</option>)}
 </select>;
}

const ACCEPT=".xlsx,.docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const ico=(mime)=>/sheet/.test(mime)?"📊":/word/.test(mime)?"📝":"📄";
const jj=(d)=>dateValide(d)?d.slice(8,10)+"/"+d.slice(5,7)+"/"+d.slice(0,4):"—";
const nbj=(n)=>n===null||n===undefined?"—":n+" j";
const zone="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1";
const coulReactivite=(x)=>x===null?"text-slate-500":x>=1?"text-emerald-400":"text-rose-400";

function Fichiers({fichiers,peutRetirer,onRetirer}){
 if(!(fichiers||[]).length) return <div className="text-xs text-slate-500">Aucun fichier joint.</div>;
 return <ul className="space-y-1">{fichiers.map(f=><li key={f.id} className="flex items-center gap-2 text-sm"><span>{ico(f.mime)}</span>
  <a className="text-sky-400 hover:underline" href={api.fileUrl(f.id)} download={f.nom}>{f.nom}</a>
  {peutRetirer&&<button type="button" className="text-rose-400 text-xs" onClick={()=>onRetirer(f)} aria-label={"Retirer "+f.nom}>✕</button>}</li>)}</ul>;
}

function FicheAction({r,peutEcrire,userId,aujourdhui,onSave,onSupprimer,onFermer}){
 const [f,setF]=useState({probleme:r.probleme,actionProposee:r.actionProposee,responsable:r.responsable,dateRapport:r.dateRapport,dateAction:r.dateAction,echeance:r.echeance});
 const [dateCloture,setDateCloture]=useState(r.dateCloture||aujourdhui);
 const [err,setErr]=useState(""); const [envoi,setEnvoi]=useState(false);
 const enCours=r.etat===ETAT_EN_COURS; const modifiable=peutEcrire&&enCours;
 const sauver=async(next)=>{ setErr(""); const msg=controleSdf({id:userId},r,next); if(msg){ setErr(msg); return false; } try{ await onSave(next); return true; }catch(e){ setErr(e.message); return false; } };
 const maj=(k)=>(e)=>setF(x=>({...x,[k]:e.target.value}));
 async function deposer(e){
  const choisis=[...(e.target.files||[])]; e.target.value=""; if(!choisis.length) return;
  setEnvoi(true); setErr("");
  try{ await flushAll(); const ajout=[];
   for(const fic of choisis){ const m=await api.uploadFile("sdf",r.code,fic,fic.name); ajout.push({id:m.id,nom:m.name,mime:m.mime,taille:m.size}); }
   await onSave({...r,fichiers:[...(r.fichiers||[]),...ajout]});
  }catch(x){ setErr(x.network?"Serveur injoignable : fichier non envoyé.":x.message); }
  setEnvoi(false);
 }
 async function retirer(fic){ try{ await api.deleteFile(fic.id); }catch(x){ if(x.status!==404){ setErr(x.message); return; } } onSave({...r,fichiers:(r.fichiers||[]).filter(x=>x.id!==fic.id)}); }
 const clore=()=>sauver({...r,...f,etat:ETAT_CLOTUREE,dateCloture});
 const rouvrir=()=>{ const reste={...r}; delete reste.dateCloture; return sauver({...reste,etat:ETAT_EN_COURS}); };
 const t=dureeTraitement(r), e=dureeEcheance(r);
 const lecture=(l,v)=><div><div className="text-xs text-slate-400">{l}</div><div className="whitespace-pre-wrap">{v||"—"}</div></div>;
 return <Modal title={"Action SDF "+r.code+" — "+r.unit} onClose={onFermer} wide>
  <div className="space-y-4 text-sm" data-testid="fiche-sdf">
   <div className="flex flex-wrap gap-x-5 gap-y-1 items-center"><Badge t={r.etat}/>
    {enRetard(r,aujourdhui)&&<span className="text-rose-400 text-xs font-medium">échéance dépassée</span>}
    <span className="text-slate-400">Ingénieur SDF : <b className="text-slate-200">{r.ingenieur}</b></span></div>
   {modifiable?<div className="grid sm:grid-cols-2 gap-x-4">
     <Field label="Problème détecté"><textarea aria-label="Problème détecté" rows={3} className={zone} value={f.probleme} onChange={maj("probleme")}/></Field>
     <Field label="Action proposée"><textarea aria-label="Action proposée" rows={3} className={zone} value={f.actionProposee} onChange={maj("actionProposee")}/></Field>
     <Field label="Responsable de l'action"><ChoixResponsable value={f.responsable} onChange={maj("responsable")}/></Field>
     <Field label="Date du rapport"><Inp type="date" aria-label="Date du rapport" value={f.dateRapport} onChange={maj("dateRapport")}/></Field>
     <Field label="Date de l'action (mise en œuvre)"><Inp type="date" aria-label="Date de l'action" value={f.dateAction} onChange={maj("dateAction")}/></Field>
     <Field label="Échéance"><Inp type="date" aria-label="Échéance" value={f.echeance} onChange={maj("echeance")}/></Field>
    </div>:<div className="grid sm:grid-cols-2 gap-3">
     {lecture("Problème détecté",r.probleme)}{lecture("Action proposée",r.actionProposee)}{lecture("Responsable de l'action",r.responsable)}
     {lecture("Date du rapport",jj(r.dateRapport))}{lecture("Date de l'action",jj(r.dateAction))}{lecture("Échéance",jj(r.echeance))}
     {!enCours&&lecture("Date de clôture",jj(r.dateCloture))}</div>}
   {!enCours&&<div className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300" data-testid="durees-sdf">
    Durée de traitement : <b>{nbj(t)}</b> · Durée d'échéance : <b>{nbj(e)}</b> · Réactivité (échéance / traitement) : <b className={coulReactivite(t&&e?e/t:null)}>{pourcent(t&&e?e/t:null)}</b></div>}
   <Card><div className="flex items-center justify-between flex-wrap gap-2"><div className="font-semibold text-slate-100">Rapport joint</div>
     {modifiable&&<label className="px-3 py-1.5 rounded-lg text-sm font-medium bg-slate-700 hover:bg-slate-600 text-slate-100 cursor-pointer">{envoi?"Envoi…":"+ Joindre Excel / Word / PDF"}<input type="file" multiple accept={ACCEPT} className="hidden" onChange={deposer} aria-label="Joindre le rapport"/></label>}</div>
    <div className="mt-2"><Fichiers fichiers={r.fichiers} peutRetirer={modifiable} onRetirer={retirer}/></div></Card>
   {err&&<div className="text-sm text-rose-100 bg-rose-900/60 border border-rose-500 rounded-lg px-3 py-2" role="alert">⚠ {err}</div>}
   {modifiable&&<div className="rounded-lg border border-slate-700 p-3 space-y-2">
     <div className="font-semibold text-slate-100">Changer l'état : En cours → Clôturée</div>
     <div className="grid sm:grid-cols-2 gap-x-4 items-end"><div className="text-xs text-slate-400">Date de l'action : <b className="text-slate-200">{jj(f.dateAction)}</b> (modifiable ci-dessus)</div>
      <Field label="Date de clôture de l'action"><Inp type="date" aria-label="Date de clôture" value={dateCloture} onChange={e=>setDateCloture(e.target.value)}/></Field></div>
     <div className="flex justify-end"><Btn onClick={clore} cls="bg-emerald-600 hover:bg-emerald-500 text-white">Clôturer l'action</Btn></div></div>}
   <div className="flex gap-2 justify-end flex-wrap">
    {peutEcrire&&!enCours&&<Btn cls="bg-slate-700 hover:bg-slate-600" onClick={rouvrir}>Rouvrir l'action</Btn>}
    {peutEcrire&&<Btn cls="bg-rose-700 hover:bg-rose-600 text-white" onClick={()=>{ if(window.confirm("Supprimer définitivement l'action "+r.code+" et son rapport joint ?")) onSupprimer(r); }}>Supprimer</Btn>}
    {modifiable&&<Btn onClick={()=>sauver({...r,...f})}>Enregistrer les modifications</Btn>}
    <Btn cls="bg-slate-700 hover:bg-slate-600" onClick={onFermer}>Fermer</Btn>
   </div>
  </div></Modal>;
}

export function SdfPage({actions,role,userId,userNom,sa,unitesSdf,aujourdhui,ouvert,setOuvert,onSave,onCreer,onSupprimer}){
 const peutEcrire=role==="ingenieur"||sa;
 const [fUnite,setFUnite]=useState(""); const [fEtat,setFEtat]=useState(""); const [fAnnee,setFAnnee]=useState(""); const [fDu,setFDu]=useState(""); const [fAu,setFAu]=useState("");
 const [nouveau,setNouveau]=useState(null); const [fichiers,setFichiers]=useState([]); const [err,setErr]=useState(""); const [envoi,setEnvoi]=useState(false);
 const unites=useMemo(()=>[...new Set(actions.map(a=>a.unit))].sort(),[actions]);
 const annees=useMemo(()=>[...new Set(actions.map(a=>String(a.dateRapport||"").slice(0,4)).filter(Boolean))].sort().reverse(),[actions]);
 // filtre « du … au … » sur la date du rapport (bornes comprises) ; les indicateurs portent sur les actions retenues
 const base=actions.filter(a=>(!fUnite||a.unit===fUnite)&&(!fAnnee||String(a.dateRapport).slice(0,4)===fAnnee)&&(!fDu||a.dateRapport>=fDu)&&(!fAu||a.dateRapport<=fAu));
 const ind=useMemo(()=>indicateursSdf(base,aujourdhui),[base,aujourdhui]);
 const liste=base.filter(a=>!fEtat||a.etat===fEtat).sort((a,b)=>String(b.dateRapport).localeCompare(String(a.dateRapport))||String(b.code).localeCompare(String(a.code)));
 const courant=ouvert&&actions.find(a=>a.code===ouvert);
 const de=(a)=>ind.parAction[a.code]||{};
 const fc=useFiltres(liste,[{h:"Code",v:a=>a.code},{h:"Unité",v:a=>a.unit},{h:"Date rapport",v:a=>jj(a.dateRapport)},{h:"Problème détecté",v:a=>a.probleme},{h:"Action proposée",v:a=>a.actionProposee},{h:"Responsable",v:a=>a.responsable},{h:"Échéance",v:a=>jj(a.echeance)},{h:"Date action",v:a=>jj(a.dateAction)},{h:"Clôture",v:a=>jj(a.dateCloture)},{h:"Traitement",v:a=>nbj(de(a).traitement)},{h:"Part durée totale",v:a=>pourcent(de(a).part,1)},{h:"Réactivité",v:a=>pourcent(de(a).reactivite)},{h:"État",v:a=>a.etat},{h:"Fichiers",v:a=>(a.fichiers||[]).length}]);
 const vide=()=>({unit:unitesSdf[0]||"",dateRapport:aujourdhui,probleme:"",actionProposee:"",responsable:"",dateAction:aujourdhui,echeance:""});
 const descrit=!!nouveau&&nouveau.probleme.trim().length>=3&&nouveau.actionProposee.trim().length>=3;
 const sel=(e)=>setNouveau(n=>({...n,[e.target.name]:e.target.value}));
 async function creer(){
  setErr("");
  const data={...nouveau,probleme:nouveau.probleme.trim(),actionProposee:nouveau.actionProposee.trim(),responsable:nouveau.responsable.trim(),etat:ETAT_EN_COURS,ingenieur:userNom,ingenieurId:userId,fichiers:[]};
  const msg=controleSdf({id:userId},null,{...data,code:"x"});
  if(!nouveau.unit) return setErr("Choisissez l'unité.");
  if(msg) return setErr(msg);
  setEnvoi(true);
  try{
   const rec=await onCreer(data); if(!rec){ setErr("Numérotation indisponible : action non créée."); setEnvoi(false); return; }
   if(fichiers.length){ await flushAll(); const ajout=[];
    for(const fic of fichiers){ const m=await api.uploadFile("sdf",rec.code,fic,fic.name); ajout.push({id:m.id,nom:m.name,mime:m.mime,taille:m.size}); }
    await onSave({...rec,fichiers:ajout}); }
   setNouveau(null); setFichiers([]); setOuvert(rec.code);
  }catch(x){ setErr(x.network?"Serveur injoignable : action non enregistrée.":x.message); }
  setEnvoi(false);
 }
 // export Excel : les actions affichées (filtres compris) et les indicateurs tels qu'à l'écran
 const pct=(x)=>x===null||x===undefined?"":x*100;
 const exporter=()=>{
  const periode=(fAnnee?" — "+fAnnee:"")+(fDu?" — du "+jj(fDu):"")+(fAu?" — au "+jj(fAu):"");
  const titre="Sûreté de fonctionnement (SDF)"+(fUnite?" — "+fUnite:"")+periode;
  return exporterXlsx({fichier:"Surete_de_fonctionnement"+(fUnite?"_"+fUnite:""),feuilles:[
   {nom:"Actions SDF",titre:titre+(fEtat?" — "+fEtat:""),
    colonnes:[{h:"Code"},{h:"Unité"},{h:"Date rapport",t:"date"},{h:"Ingénieur SDF"},{h:"Problème détecté",max:60},{h:"Action proposée",max:60},{h:"Responsable"},{h:"Échéance",t:"date"},{h:"Date action",t:"date"},{h:"Clôture",t:"date"},{h:"Durée d'échéance (j)",t:"num"},{h:"Durée de traitement (j)",t:"num"},{h:"Part durée totale (%)",t:"dec"},{h:"Réactivité",t:"pct"},{h:"État"},{h:"Échéance dépassée"},{h:"Fichiers joints",max:60}],
    lignes:fc.lignes.map(a=>{const x=ind.parAction[a.code]||{};
     return [a.code,a.unit,a.dateRapport,a.ingenieur,a.probleme,a.actionProposee,a.responsable,a.echeance,a.dateAction,a.dateCloture,x.echeance,x.traitement,pct(x.part),pct(x.reactivite),a.etat,enRetard(a,aujourdhui)?"Oui":"Non",(a.fichiers||[]).map(y=>y.nom).join("\n")];})},
   {nom:"Indicateurs",titre:"Indicateurs"+(fUnite?" — "+fUnite:"")+periode,
    colonnes:[{h:"Indicateur",max:60},{h:"Valeur"}],
    lignes:[["Actions totales",ind.total],["En cours",ind.enCours],["Clôturées",ind.cloturees],["Taux de clôture (clôturées / totales)",pourcent(ind.tauxCloture)],["Réactivité globale (échéance / traitement)",pourcent(ind.reactiviteGlobale)],["Durée moyenne de traitement",ind.dureeMoyenne===null?"—":ind.dureeMoyenne.toFixed(1).replace(".",",")+" j"],["Durée de traitement totale",nbj(ind.totalTraitement||null)],["Échéance dépassée (en cours)",ind.enRetard]]}]});
 };
 return (<div className="space-y-5" data-testid="sdf-page">
  <KPI items={[["Actions totales",ind.total,"text-slate-100"],["En cours",ind.enCours,"text-amber-400"],["Clôturées",ind.cloturees,"text-emerald-400"],["Taux de clôture (clôturées / totales)",pourcent(ind.tauxCloture),"text-sky-400"]]}/>
  <KPI items={[["Réactivité globale (échéance / traitement)",pourcent(ind.reactiviteGlobale),ind.reactiviteGlobale===null?"text-slate-400":ind.reactiviteGlobale>=1?"text-emerald-400":"text-rose-400"],["Durée moyenne de traitement",ind.dureeMoyenne===null?"—":ind.dureeMoyenne.toFixed(1).replace(".",",")+" j","text-slate-100"],["Durée de traitement totale",nbj(ind.totalTraitement||null),"text-slate-100"],["Échéance dépassée (en cours)",ind.enRetard,ind.enRetard?"text-rose-400":"text-emerald-400"]]}/>
  <Card>
   <div className="flex justify-between items-center flex-wrap gap-2 mb-2">
    <div><h2 className="font-semibold text-slate-100">Sûreté de fonctionnement (SDF)</h2>
     <div className="text-xs text-slate-500 max-w-3xl">Actions de maintenance issues des rapports de l'ingénieur SDF (un par unité). Durées en jours, jour de départ compté.
      <b> Part</b> = durée de traitement de l'action / durée de traitement totale · <b>Réactivité</b> = durée d'échéance / durée de traitement (≥ 100 % : dans les délais).</div></div>
    <div className="flex gap-2 flex-wrap">
     <select aria-label="Filtrer par unité" value={fUnite} onChange={e=>setFUnite(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"><option value="">Toutes les unités</option>{unites.map(u=><option key={u}>{u}</option>)}</select>
     <select aria-label="Filtrer par année du rapport" value={fAnnee} onChange={e=>setFAnnee(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"><option value="">Toutes les années</option>{annees.map(a=><option key={a}>{a}</option>)}</select>
     <select aria-label="Filtrer par état" value={fEtat} onChange={e=>setFEtat(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"><option value="">Tous les états</option>{ETATS_SDF.map(x=><option key={x}>{x}</option>)}</select>
     <label className="flex items-center gap-1 text-xs text-slate-400">Rapports du<input type="date" aria-label="Rapports du" value={fDu} max={fAu||undefined} onChange={e=>setFDu(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100"/></label>
     <label className="flex items-center gap-1 text-xs text-slate-400">au<input type="date" aria-label="Rapports au" value={fAu} min={fDu||undefined} onChange={e=>setFAu(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100"/></label>
     {(fDu||fAu)&&<button type="button" className="text-xs text-sky-400 underline" onClick={()=>{setFDu("");setFAu("");}}>Effacer les dates</button>}
     <ExportBtn onClick={exporter}/>
     {peutEcrire&&unitesSdf.length>0&&<Btn onClick={()=>{setNouveau(vide()); setFichiers([]); setErr("");}}><span className="flex items-center gap-1">{I.plus} Nouvelle action</span></Btn>}
    </div>
   </div>
   {liste.length===0?<div className="text-xs text-slate-500">Aucune action{(fDu||fAu)?" sur cette période":""}.</div>:
   <div className="overflow-x-auto"><EffacerFiltres f={fc}/><table className="w-full text-xs">
    <thead><Entetes f={fc}/></thead>
    <tbody>{fc.lignes.map(a=>{const x=ind.parAction[a.code]||{};
     return <tr key={a.code} onClick={()=>setOuvert(a.code)} className="border-t border-slate-700 cursor-pointer hover:bg-slate-700/30" data-testid={"sdf-"+a.code}>
      <td className="py-1.5 text-sky-400 whitespace-nowrap">{a.code}</td><td>{a.unit}</td><td className="whitespace-nowrap">{jj(a.dateRapport)}</td>
      <td className="max-w-[11rem] truncate" title={a.probleme}>{a.probleme}</td><td className="max-w-[11rem] truncate" title={a.actionProposee}>{a.actionProposee}</td><td>{a.responsable}</td>
      <td className={"whitespace-nowrap "+(enRetard(a,aujourdhui)?"text-rose-400 font-medium":"")}>{jj(a.echeance)}</td><td className="whitespace-nowrap">{jj(a.dateAction)}</td><td className="whitespace-nowrap">{jj(a.dateCloture)}</td>
      <td data-testid="col-traitement">{nbj(x.traitement)}</td><td data-testid="col-part">{pourcent(x.part,1)}</td><td data-testid="col-reactivite" className={coulReactivite(x.reactivite)}>{pourcent(x.reactivite)}</td>
      <td><Badge t={a.etat}/></td><td>{(a.fichiers||[]).length||"—"}</td></tr>;})}</tbody>
   </table></div>}
  </Card>
  {nouveau&&<Modal title="Nouvelle action de sûreté de fonctionnement" onClose={()=>setNouveau(null)} wide>
   <div className="grid sm:grid-cols-2 gap-x-4" data-testid="nouvelle-sdf">
    <Field label="Unité"><select name="unit" aria-label="Unité de l'action" value={nouveau.unit} onChange={sel} className={zone}>{unitesSdf.map(u=><option key={u}>{u}</option>)}</select></Field>
    <Field label="Ingénieur SDF (automatique)"><Inp aria-label="Ingénieur SDF" value={userNom} readOnly disabled/></Field>
    <Field label="Problème détecté"><textarea name="probleme" aria-label="Problème détecté" rows={3} className={zone} value={nouveau.probleme} onChange={sel} placeholder="Description courte du problème"/></Field>
    <Field label="Action proposée"><textarea name="actionProposee" aria-label="Action proposée" rows={3} className={zone} value={nouveau.actionProposee} onChange={sel} placeholder="Action de maintenance proposée"/></Field>
    <Field label="Responsable de l'action (qui la réalise)"><ChoixResponsable name="responsable" value={nouveau.responsable} onChange={sel}/></Field>
    <Field label="Date du rapport"><Inp type="date" name="dateRapport" aria-label="Date du rapport" value={nouveau.dateRapport} onChange={sel}/></Field>
    <Field label="Date de l'action (mise en œuvre)"><Inp type="date" name="dateAction" aria-label="Date de l'action" value={nouveau.dateAction} onChange={sel}/></Field>
    <Field label="Échéance de l'action"><Inp type="date" name="echeance" aria-label="Échéance" value={nouveau.echeance} onChange={sel}/></Field>
   </div>
   <div className="mt-3"><div className="text-xs text-slate-400 mb-1">Rapport (Excel, Word ou PDF) — disponible dès que le problème et l'action sont décrits</div>
    <label className={"inline-block px-3 py-1.5 rounded-lg text-sm font-medium "+(descrit?"bg-slate-700 hover:bg-slate-600 text-slate-100 cursor-pointer":"bg-slate-800 text-slate-500 cursor-not-allowed")}>+ Joindre le rapport
     <input type="file" multiple accept={ACCEPT} className="hidden" disabled={!descrit} aria-label="Joindre le rapport" onChange={e=>{setFichiers(l=>[...l,...(e.target.files||[])]); e.target.value="";}}/></label>
    {fichiers.length>0&&<ul className="mt-2 space-y-1 text-sm">{fichiers.map((f,i)=><li key={i} className="flex items-center gap-2"><span>📎</span>{f.name}<button type="button" className="text-rose-400 text-xs" aria-label={"Retirer "+f.name} onClick={()=>setFichiers(l=>l.filter((_,j)=>j!==i))}>✕</button></li>)}</ul>}</div>
   {err&&<div className="mt-3 text-sm text-rose-100 bg-rose-900/60 border border-rose-500 rounded-lg px-3 py-2" role="alert">⚠ {err}</div>}
   <div className="text-xs text-slate-500 mt-2">L'action démarre « En cours » ; vous la clôturez ensuite depuis sa fiche, avec la date de clôture.</div>
   <div className="flex justify-end gap-2 mt-3"><Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>setNouveau(null)}>Annuler</Btn><Btn onClick={creer} disabled={envoi}>{envoi?"Enregistrement…":"Enregistrer l'action"}</Btn></div>
  </Modal>}
  {courant&&<FicheAction key={courant.code+"-"+courant.etat} r={courant} peutEcrire={peutEcrire} userId={userId} aujourdhui={aujourdhui} onSave={onSave} onSupprimer={(r)=>{onSupprimer(r); setOuvert(null);}} onFermer={()=>setOuvert(null)}/>}
 </div>);
}
