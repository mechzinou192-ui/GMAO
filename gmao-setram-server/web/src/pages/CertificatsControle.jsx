// Contrôles réglementaires et étalonnages : historique des certificats d'un équipement (fiche) et indicateur de la Direction.
import React,{useCallback,useEffect,useRef,useState} from "react";
import {api} from "../api.js";
import {refreshAll} from "../sync.js";
import {Btn,Card,Field,Inp} from "../ui/base.jsx";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";
import {COULEURS_SUIVI,ETATS_CONTROLE,MAX_FICHIERS_PAR_CERTIFICAT,MOTIF_MIN,RESULTATS,dateFr,infoEtat,libelleResultat,nouvelUuid,prochaineEcheance,tailleFr} from "../lib/controles.js";

const sel="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1";
const heureFr=(iso)=>{const d=new Date(iso);return Number.isNaN(d.getTime())?"":d.toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});};
const TYPES_OK=["application/pdf","image/jpeg","image/png"];
const extOk=(f)=>TYPES_OK.includes(f.type)||/\.(pdf|jpe?g|png)$/i.test(f.name||"");
const Pastille=({cl,children,...r})=><span className={"px-2 py-0.5 rounded-full text-xs whitespace-nowrap "+cl} {...r}>{children}</span>;

// Formulaire d'ajout : les fichiers sont déposés dès leur choix (rattachés à l'identifiant du futur certificat), puis le certificat est enregistré
function FormulaireCertificat({collection,item,organismes,periodicite,tailleMaxMo,onAnnule,onEnregistre}){
 const aujourdhui=new Date().toISOString().slice(0,10);
 const id=useRef(nouvelUuid());
 const [f,setF]=useState({dateRealisation:aujourdhui,organisme:item.organisme||"",numero:"",resultat:"conforme",dateValidite:"",dateProchainControle:"",commentaire:""});
 const [manuel,setManuel]=useState(false);
 const [fichiers,setFichiers]=useState([]);
 const [err,setErr]=useState(""); const [envoi,setEnvoi]=useState(false);
 const calcule=prochaineEcheance(f.dateRealisation,periodicite);
 const prochain=manuel?f.dateProchainControle:calcule;
 const domaine=collection==="mesures"?"Étalonnage":"Contrôle réglementaire";
 const orgs=(organismes||[]).filter(o=>(o.domaines||[]).includes(domaine)).map(o=>o.nom);
 const maj=(k)=>(e)=>setF({...f,[k]:e.target.value});

 async function choisir(e){
  const liste=[...(e.target.files||[])]; e.target.value=""; if(!liste.length) return;
  setErr("");
  for(const fic of liste){
   if(fichiers.length>=MAX_FICHIERS_PAR_CERTIFICAT){setErr("Maximum "+MAX_FICHIERS_PAR_CERTIFICAT+" fichiers par certificat.");break;}
   if(!extOk(fic)){setErr("« "+fic.name+" » : format non accepté (PDF, JPG ou PNG).");continue;}
   if(fic.size>tailleMaxMo*1048576){setErr("« "+fic.name+" » : fichier trop volumineux (maximum "+tailleMaxMo+" Mo).");continue;}
   setEnvoi(true);
   try{const r=await api.uploadCertificat(collection,id.current,fic,fic.name); setFichiers(l=>[...l,r]);}
   catch(x){setErr(x.network?"Serveur injoignable : fichier non envoyé.":x.message);}
   setEnvoi(false);
  }
 }
 async function retirer(fid){try{await api.deleteFile(fid);setFichiers(l=>l.filter(x=>x.id!==fid));}catch(x){setErr(x.message);}}
 async function valider(){
  setErr("");
  if(!f.numero.trim()) return setErr("Le numéro du certificat est obligatoire.");
  if(!f.organisme.trim()) return setErr("L'organisme ou le prestataire est obligatoire.");
  if(!fichiers.length) return setErr("Joignez au moins un fichier de certificat (PDF, JPG ou PNG).");
  setEnvoi(true);
  try{
   const r=await api.creerCertificat({id:id.current,collection,code:item.code,dateRealisation:f.dateRealisation,organisme:f.organisme.trim(),numero:f.numero.trim(),
    resultat:f.resultat,dateValidite:f.dateValidite,dateProchainControle:prochain,commentaire:f.commentaire});
   await refreshAll().catch(()=>{});
   onEnregistre(r);
  }catch(x){setErr(x.network?"Serveur injoignable : certificat non enregistré.":x.message);setEnvoi(false);}
 }
 return(<div className="rounded-lg border border-slate-600 bg-slate-900/40 p-3 mb-3" data-testid="form-certificat">
  <div className="text-sm font-medium text-slate-100 mb-1">Enregistrer le contrôle réalisé</div>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="Date de réalisation effective *"><input type="date" max={aujourdhui} value={f.dateRealisation} onChange={maj("dateRealisation")} aria-label="Date de réalisation" className={sel}/></Field>
   <Field label="Organisme ou prestataire *"><Inp list="cert-org-list" value={f.organisme} onChange={maj("organisme")} aria-label="Organisme"/><datalist id="cert-org-list">{orgs.map(o=><option key={o} value={o}/>)}</datalist></Field>
   <Field label="Numéro du certificat *"><Inp value={f.numero} onChange={maj("numero")} aria-label="Numéro du certificat" placeholder="ex: APV-2026-01234"/></Field>
   <Field label="Résultat *"><select value={f.resultat} onChange={maj("resultat")} aria-label="Résultat" className={sel}>{RESULTATS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></Field>
   <Field label="Validité du certificat (jusqu'au)"><input type="date" value={f.dateValidite} min={f.dateRealisation} onChange={maj("dateValidite")} aria-label="Validité du certificat" className={sel}/></Field>
   <Field label={"Prochain contrôle"+(manuel?"":periodicite?" (calculé : "+periodicite.toLowerCase()+")":"")}>
    <input type="date" value={prochain} min={f.dateRealisation} onChange={e=>{setManuel(true);setF({...f,dateProchainControle:e.target.value});}} aria-label="Date du prochain contrôle" className={sel}/>
    {manuel&&calcule&&<button type="button" className="text-xs text-sky-400 mt-1" onClick={()=>setManuel(false)}>Revenir à la date calculée ({dateFr(calcule)})</button>}
   </Field>
  </div>
  <Field label="Commentaire"><Inp value={f.commentaire} onChange={maj("commentaire")} aria-label="Commentaire" placeholder="réserves, observations…"/></Field>
  <div className="mt-2">
   <div className="text-xs text-slate-400 mb-1">Fichiers du certificat * (PDF, JPG, PNG — {tailleMaxMo} Mo maximum chacun)</div>
   <label className="inline-block px-3 py-1.5 rounded-lg text-sm bg-slate-700 hover:bg-slate-600 text-slate-100 cursor-pointer">📎 Joindre des fichiers
    <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="hidden" onChange={choisir} disabled={envoi} aria-label="Joindre des fichiers"/></label>
   <ul className="mt-2 space-y-1">{fichiers.map(x=><li key={x.id} className="text-xs text-slate-300 flex items-center gap-2" data-testid="fichier-brouillon">
    <span>📄 {x.name}</span><span className="text-slate-500">{tailleFr(x.size)}</span>
    <button type="button" className="text-rose-400" aria-label={"Retirer "+x.name} onClick={()=>retirer(x.id)}>✕ Retirer</button></li>)}</ul>
  </div>
  {err&&<div role="alert" className="text-xs text-rose-300 bg-rose-900/30 border border-rose-800 rounded px-2 py-1 mt-2">{err}</div>}
  <div className="flex justify-end gap-2 mt-3">
   <Btn cls="bg-slate-700 hover:bg-slate-600" onClick={onAnnule}>Annuler</Btn>
   <Btn onClick={valider} disabled={envoi}>{envoi?"Envoi…":"Enregistrer le certificat"}</Btn>
  </div>
  <div className="text-xs text-slate-500 mt-1">Un certificat enregistré ne peut plus être modifié ni supprimé : il est ajouté à l'historique de l'équipement. En cas d'erreur de saisie, seul le super administrateur peut le corriger ou l'annuler (avec motif, tracé).</div>
 </div>);
}

// ───── Super administrateur : corriger / annuler un certificat saisi par erreur, forcer l'état ─────
const LIBELLES_CHAMPS={dateRealisation:"Date de réalisation",organisme:"Organisme",numero:"N° du certificat",resultat:"Résultat",dateValidite:"Validité",dateProchainControle:"Prochain contrôle",commentaire:"Commentaire",annule:"Annulé"};
const valeurChamp=(k,v)=>k==="resultat"?libelleResultat(v):k==="annule"?(v?"oui":"non"):/^\d{4}-\d{2}-\d{2}$/.test(v||"")?dateFr(v):(v===""||v==null?"—":String(v));
const changements=(avant,apres)=>Object.keys(LIBELLES_CHAMPS).filter(k=>(avant||{})[k]!==undefined&&JSON.stringify(avant[k])!==JSON.stringify((apres||{})[k]));
const msgErreur=(x,nonEnvoye)=>x.network?"Serveur injoignable : "+nonEnvoye+".":x.message;
const Alerte=({children})=><div role="alert" className="text-xs text-rose-300 bg-rose-900/30 border border-rose-800 rounded px-2 py-1 mt-2">{children}</div>;

function FormulaireCorrection({cert,organismes,collection,onAnnule,onEnregistre}){
 const aujourdhui=new Date().toISOString().slice(0,10);
 const [f,setF]=useState({dateRealisation:cert.dateRealisation,organisme:cert.organisme,numero:cert.numero,resultat:cert.resultat,dateValidite:cert.dateValidite||"",dateProchainControle:cert.dateProchainControle,commentaire:cert.commentaire||"",motif:""});
 const [err,setErr]=useState(""); const [envoi,setEnvoi]=useState(false);
 const domaine=collection==="mesures"?"Étalonnage":"Contrôle réglementaire";
 const orgs=(organismes||[]).filter(o=>(o.domaines||[]).includes(domaine)).map(o=>o.nom);
 const maj=(k)=>(e)=>setF({...f,[k]:e.target.value});
 async function valider(){
  setErr("");
  if(f.motif.trim().length<MOTIF_MIN) return setErr("Le motif de la correction est obligatoire ("+MOTIF_MIN+" caractères minimum).");
  if(!f.numero.trim()) return setErr("Le numéro du certificat est obligatoire.");
  if(!f.organisme.trim()) return setErr("L'organisme ou le prestataire est obligatoire.");
  setEnvoi(true);
  try{ const r=await api.corrigerCertificat(cert.id,{...f,organisme:f.organisme.trim(),numero:f.numero.trim(),motif:f.motif.trim()}); await refreshAll().catch(()=>{}); onEnregistre(r); }
  catch(x){ setErr(msgErreur(x,"correction non enregistrée")); setEnvoi(false); }
 }
 return(<div className="rounded-lg border border-amber-700 bg-amber-900/10 p-3 mt-2" data-testid="form-correction">
  <div className="text-sm font-medium text-amber-200 mb-1">Corriger le certificat n° {cert.numero} (super administrateur)</div>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="Date de réalisation effective *"><input type="date" max={aujourdhui} value={f.dateRealisation} onChange={maj("dateRealisation")} aria-label="Date de réalisation corrigée" className={sel}/></Field>
   <Field label="Organisme ou prestataire *"><Inp list="corr-org-list" value={f.organisme} onChange={maj("organisme")} aria-label="Organisme corrigé"/><datalist id="corr-org-list">{orgs.map(o=><option key={o} value={o}/>)}</datalist></Field>
   <Field label="Numéro du certificat *"><Inp value={f.numero} onChange={maj("numero")} aria-label="Numéro du certificat corrigé"/></Field>
   <Field label="Résultat *"><select value={f.resultat} onChange={maj("resultat")} aria-label="Résultat corrigé" className={sel}>{RESULTATS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></Field>
   <Field label="Validité du certificat (jusqu'au)"><input type="date" min={f.dateRealisation} value={f.dateValidite} onChange={maj("dateValidite")} aria-label="Validité corrigée" className={sel}/></Field>
   <Field label="Prochain contrôle *"><input type="date" min={f.dateRealisation} value={f.dateProchainControle} onChange={maj("dateProchainControle")} aria-label="Prochain contrôle corrigé" className={sel}/></Field>
  </div>
  <Field label="Commentaire"><Inp value={f.commentaire} onChange={maj("commentaire")} aria-label="Commentaire corrigé"/></Field>
  <Field label={"Motif de la correction * ("+MOTIF_MIN+" caractères minimum)"}><Inp value={f.motif} onChange={maj("motif")} aria-label="Motif de la correction" placeholder="ex : résultat saisi à la place du certificat voisin"/></Field>
  <div className="text-xs text-slate-500 mt-1">Les fichiers joints ne changent pas. Si le fichier est faux, annulez ce certificat et enregistrez-en un nouveau. La correction est tracée (valeurs avant / après, motif, auteur, date).</div>
  {err&&<Alerte>{err}</Alerte>}
  <div className="flex justify-end gap-2 mt-3"><Btn cls="bg-slate-700 hover:bg-slate-600" onClick={onAnnule}>Fermer</Btn><Btn onClick={valider} disabled={envoi}>{envoi?"Envoi…":"Enregistrer la correction"}</Btn></div>
 </div>);
}

function FormulaireAnnulation({cert,onAnnule,onEnregistre}){
 const [motif,setMotif]=useState(""); const [err,setErr]=useState(""); const [envoi,setEnvoi]=useState(false);
 async function valider(){
  setErr("");
  if(motif.trim().length<MOTIF_MIN) return setErr("Le motif de l'annulation est obligatoire ("+MOTIF_MIN+" caractères minimum).");
  setEnvoi(true);
  try{ const r=await api.annulerCertificat(cert.id,{motif:motif.trim()}); await refreshAll().catch(()=>{}); onEnregistre(r); }
  catch(x){ setErr(msgErreur(x,"annulation non enregistrée")); setEnvoi(false); }
 }
 return(<div className="rounded-lg border border-rose-800 bg-rose-900/10 p-3 mt-2" data-testid="form-annulation">
  <div className="text-sm font-medium text-rose-200 mb-1">Annuler le certificat n° {cert.numero} (super administrateur)</div>
  <div className="text-xs text-slate-400">Le certificat reste visible dans l'historique (barré) mais ne compte plus : l'équipement revient à la situation d'avant ce certificat (échéance et état recalculés). Cette action est définitive.</div>
  <Field label={"Motif de l'annulation * ("+MOTIF_MIN+" caractères minimum)"}><Inp value={motif} onChange={e=>setMotif(e.target.value)} aria-label="Motif de l'annulation" placeholder="ex : certificat saisi sur le mauvais équipement"/></Field>
  {err&&<Alerte>{err}</Alerte>}
  <div className="flex justify-end gap-2 mt-3"><Btn cls="bg-slate-700 hover:bg-slate-600" onClick={onAnnule}>Fermer</Btn><Btn cls="bg-rose-700 hover:bg-rose-600" onClick={valider} disabled={envoi}>{envoi?"Envoi…":"Annuler le certificat"}</Btn></div>
 </div>);
}

// Forçage manuel de l'état : réservé au super administrateur, motif obligatoire, durée au choix (date de fin facultative)
function FormulaireForcage({collection,item,etatCalcule,onAnnule,onEnregistre}){
 const aujourdhui=new Date().toISOString().slice(0,10);
 const choix=ETATS_CONTROLE.filter(e=>e!==etatCalcule);
 const [f,setF]=useState({etat:choix[0]||"",motif:"",jusqua:""});
 const [err,setErr]=useState(""); const [envoi,setEnvoi]=useState(false);
 async function valider(){
  setErr("");
  if(f.motif.trim().length<MOTIF_MIN) return setErr("Le motif du forçage est obligatoire ("+MOTIF_MIN+" caractères minimum).");
  setEnvoi(true);
  try{ const r=await api.forcerEtat({collection,code:item.code,etat:f.etat,motif:f.motif.trim(),jusqua:f.jusqua}); await refreshAll().catch(()=>{}); onEnregistre(r); }
  catch(x){ setErr(msgErreur(x,"forçage non enregistré")); setEnvoi(false); }
 }
 return(<div className="rounded-lg border border-amber-700 bg-amber-900/10 p-3 mb-3" data-testid="form-forcage">
  <div className="text-sm font-medium text-amber-200 mb-1">Forcer l'état de {item.code} (super administrateur)</div>
  <div className="text-xs text-slate-400 mb-2">État calculé par la GMAO : <b className="text-slate-200">{etatCalcule||"—"}</b>. L'état forcé le remplace jusqu'à la date indiquée, jusqu'à sa levée, ou jusqu'à l'enregistrement d'un nouveau certificat.</div>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="État forcé *"><select value={f.etat} onChange={e=>setF({...f,etat:e.target.value})} aria-label="État forcé" className={sel}>{choix.map(e=><option key={e} value={e}>{e}</option>)}</select></Field>
   <Field label="Maintenu jusqu'au (facultatif)"><input type="date" min={aujourdhui} value={f.jusqua} onChange={e=>setF({...f,jusqua:e.target.value})} aria-label="Forçage maintenu jusqu'au" className={sel}/></Field>
  </div>
  <Field label={"Motif du forçage * ("+MOTIF_MIN+" caractères minimum)"}><Inp value={f.motif} onChange={e=>setF({...f,motif:e.target.value})} aria-label="Motif du forçage" placeholder="ex : équipement consigné en attente de pièces"/></Field>
  {err&&<Alerte>{err}</Alerte>}
  <div className="flex justify-end gap-2 mt-3"><Btn cls="bg-slate-700 hover:bg-slate-600" onClick={onAnnule}>Fermer</Btn><Btn onClick={valider} disabled={envoi||!f.etat}>{envoi?"Envoi…":"Forcer l'état"}</Btn></div>
  <div className="text-xs text-slate-500 mt-1">Le forçage est inscrit au journal des changements d'état (motif, auteur, date).</div>
 </div>);
}

// Historique d'un équipement : certificats par périodicité, suivi des délais, fichiers consultables / téléchargeables, journal des états
export function HistoriqueControle({collection,item,organismes,peutAjouter=false,superAdmin=false}){
 const [d,setD]=useState(null); const [err,setErr]=useState(""); const [ajout,setAjout]=useState(false);
 const [journal,setJournal]=useState(null);
 const [correction,setCorrection]=useState(null); const [annulation,setAnnulation]=useState(null); const [forcer,setForcer]=useState(false);
 const [detail,setDetail]=useState({}); const [confirmeLever,setConfirmeLever]=useState(false);
 const charger=useCallback(async()=>{
  try{setD(await api.certificats(collection,item.code));setErr("");}
  catch(e){setD({certificats:[]});setErr(e.network?"Serveur injoignable : historique non chargé.":e.message);}
 },[collection,item.code]);
 useEffect(()=>{charger();},[charger,item.version]);
 async function voirJournal(){
  if(journal){setJournal(null);return;}
  try{setJournal(await api.journalControle(collection,item.code));}catch(e){setErr(e.message);}
 }
 const apresAction=()=>{setCorrection(null);setAnnulation(null);setForcer(false);setConfirmeLever(false);setJournal(null);charger();};
 async function lever(){
  try{await api.leverForcage({collection,code:item.code});await refreshAll().catch(()=>{});apresAction();}
  catch(x){setErr(msgErreur(x,"forçage non levé"));}
 }
 const fj=useFiltres(journal||[],[{h:"Date",v:j=>heureFr(j.at)},{h:"Ancien état",v:j=>j.ancienEtat},{h:"Nouvel état",v:j=>j.nouvelEtat},{h:"Cause",v:j=>j.cause},{h:"Par",v:j=>j.par}]);
 const forcage=d&&d.forcage;
 const etat=infoEtat((d&&d.etat)||item.statut);
 const enCours=d&&d.echeanceEnCours;
 return(<div className="border-t border-slate-700 mt-4 pt-3" data-testid="historique-controle">
  <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
   <h3 className="font-semibold text-slate-100 text-sm">Historique des contrôles et certificats</h3>
   <div className="flex flex-wrap gap-2">
    {superAdmin&&!forcer&&d&&<Btn cls="bg-amber-700 hover:bg-amber-600" onClick={()=>setForcer(true)}>⚑ Forcer l'état</Btn>}
    {peutAjouter&&!ajout&&d&&<Btn cls="bg-emerald-700 hover:bg-emerald-600" onClick={()=>setAjout(true)}>+ Enregistrer un contrôle réalisé</Btn>}
   </div>
  </div>
  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-2">
   <span>État :</span><Pastille cl={etat.cl} data-testid="etat-equipement">{etat.c}</Pastille>
   <span>· Prochain contrôle : <b className="text-slate-200">{dateFr((d&&d.prochainControle)||item.prochainControle)}</b></span>
   {enCours&&<Pastille cl={COULEURS_SUIVI[enCours.suivi.code]} data-testid="echeance-en-cours">{enCours.suivi.libelle}</Pastille>}
  </div>
  {err&&<div role="alert" className="text-xs text-rose-300 bg-rose-900/30 border border-rose-800 rounded px-2 py-1 mb-2">{err}</div>}
  {forcage&&<div className="rounded-lg border border-amber-700 bg-amber-900/20 px-3 py-2 mb-2 text-xs text-amber-100" data-testid="bandeau-forcage">
   <b>⚑ État forcé « {forcage.etat} »</b> par {forcage.parNom||forcage.par} le {heureFr(forcage.le)}{forcage.jusqua?" · maintenu jusqu'au "+dateFr(forcage.jusqua):" · maintenu jusqu'à sa levée"}
   <div className="text-amber-200/80">Motif : {forcage.motif}{d.etatCalcule?" · état calculé : "+d.etatCalcule:""}</div>
   {superAdmin&&<div className="mt-1">{confirmeLever
    ?<span>Lever le forçage et revenir à l'état calculé ? <button type="button" className="text-emerald-300 underline mr-2" onClick={lever}>Oui, lever</button><button type="button" className="text-slate-300 underline" onClick={()=>setConfirmeLever(false)}>Non</button></span>
    :<button type="button" className="text-sky-300 underline" onClick={()=>setConfirmeLever(true)}>Lever le forçage</button>}</div>}
  </div>}
  {forcer&&d&&<FormulaireForcage collection={collection} item={item} etatCalcule={d.etatCalcule} onAnnule={()=>setForcer(false)} onEnregistre={apresAction}/>}
  {ajout&&d&&<FormulaireCertificat collection={collection} item={item} organismes={organismes} periodicite={d.periodicite||item.periodicite} tailleMaxMo={d.tailleMaxMo||10}
   onAnnule={()=>setAjout(false)} onEnregistre={()=>{setAjout(false);setJournal(null);charger();}}/>}
  {d&&d.certificats.length===0&&!err&&<div className="text-xs text-slate-500">Aucun certificat enregistré pour cet équipement.</div>}
  <div className="space-y-2">{(d?d.certificats:[]).map(c=><div key={c.id} className={"rounded-lg border p-2 text-xs "+(c.annule?"border-rose-900 opacity-70":"border-slate-700")} data-testid="certificat" data-annule={c.annule?"1":"0"}>
   <div className="flex flex-wrap items-center gap-2">
    <b className={"text-slate-100 "+(c.annule?"line-through":"")}>Réalisé le {dateFr(c.dateRealisation)}</b>
    {c.annule?<Pastille cl="bg-rose-900 text-rose-100" data-testid="pastille-annule">Annulé</Pastille>:<Pastille cl={COULEURS_SUIVI[c.suivi.code]}>{c.suivi.libelle}</Pastille>}
    <Pastille cl={c.resultat==="conforme"?"bg-emerald-700 text-emerald-50":"bg-rose-700 text-rose-50"}>{libelleResultat(c.resultat)}</Pastille>
    {(c.corrections||[]).some(x=>x.type==="correction")&&<Pastille cl="bg-amber-800 text-amber-50" data-testid="pastille-corrige">Corrigé</Pastille>}
    {superAdmin&&!c.annule&&<span className="ml-auto flex gap-2">
     <button type="button" className="text-amber-300 hover:underline" aria-label={"Corriger le certificat "+c.numero} onClick={()=>{setAnnulation(null);setCorrection(c.id);}}>✎ Corriger</button>
     <button type="button" className="text-rose-300 hover:underline" aria-label={"Annuler le certificat "+c.numero} onClick={()=>{setCorrection(null);setAnnulation(c.id);}}>✕ Annuler</button></span>}
   </div>
   <div className="text-slate-400 mt-1">Échéance prévue : {dateFr(c.echeancePrevue)} · Organisme : {c.organisme} · Certificat n° {c.numero}</div>
   <div className="text-slate-400">Validité : {c.dateValidite?"jusqu'au "+dateFr(c.dateValidite):"non précisée"} · Prochain contrôle : {dateFr(c.dateProchainControle)}</div>
   {c.commentaire&&<div className="text-slate-300 mt-1">{c.commentaire}</div>}
   <div className="text-slate-500">Ajouté par {c.ajoutePar.nom} le {heureFr(c.ajouteLe)}</div>
   {(c.corrections||[]).length>0&&<div className="mt-1">
    <button type="button" className="text-sky-400" onClick={()=>setDetail({...detail,[c.id]:!detail[c.id]})}>{detail[c.id]?"Masquer":"Afficher"} les corrections ({c.corrections.length})</button>
    {detail[c.id]&&<ul className="mt-1 space-y-1" data-testid="corrections">{c.corrections.map(x=><li key={x.id} className="border-l-2 border-amber-700 pl-2 text-slate-300">
     <b>{x.type==="annulation"?"Annulé":"Corrigé"}</b> par {x.par} le {heureFr(x.at)} — motif : {x.motif}
     {x.type==="correction"&&<ul className="text-slate-400">{changements(x.avant,x.apres).map(k=><li key={k}>{LIBELLES_CHAMPS[k]} : <s>{valeurChamp(k,x.avant[k])}</s> → {valeurChamp(k,x.apres[k])}</li>)}</ul>}</li>)}</ul>}
   </div>}
   {correction===c.id&&<FormulaireCorrection cert={c} collection={collection} organismes={organismes} onAnnule={()=>setCorrection(null)} onEnregistre={apresAction}/>}
   {annulation===c.id&&<FormulaireAnnulation cert={c} onAnnule={()=>setAnnulation(null)} onEnregistre={apresAction}/>}
   <ul className="mt-1 space-y-0.5">{c.fichiers.map(x=><li key={x.id} className="flex flex-wrap items-center gap-2" data-testid="fichier-certificat">
    <span className="text-slate-300">📄 {x.name}</span><span className="text-slate-500">{tailleFr(x.size)}</span>
    <a className="text-sky-400 hover:underline" href={api.fileUrl(x.id)} target="_blank" rel="noopener noreferrer">Consulter</a>
    <a className="text-sky-400 hover:underline" href={api.fileUrl(x.id,{telecharger:true})} download={x.name}>Télécharger</a></li>)}</ul>
  </div>)}</div>
  <div className="mt-3">
   <button type="button" className="text-xs text-sky-400" onClick={voirJournal}>{journal?"Masquer":"Afficher"} le journal des changements d'état</button>
   {journal&&<div className="overflow-x-auto"><EffacerFiltres f={fj}/><table className="w-full text-xs mt-1" data-testid="journal-etats"><thead><Entetes f={fj}/></thead>
    <tbody>{journal.length===0&&<tr><td colSpan={5} className="text-slate-500 py-1">Aucun changement enregistré.</td></tr>}
     {fj.lignes.map(j=><tr key={j.id} className="border-t border-slate-700 align-top"><td className="py-1 pr-2 whitespace-nowrap">{heureFr(j.at)}</td><td className="pr-2">{j.ancienEtat||"—"}</td><td className="pr-2">{j.nouvelEtat}</td><td className="pr-2 text-slate-400">{j.cause}</td><td className="text-slate-500">{j.par}</td></tr>)}</tbody></table></div>}
  </div>
 </div>);
}

// Indicateur de la Direction : taux de contrôles et d'étalonnages réalisés dans les délais
export function CarteControlesDelais(){
 const [r,setR]=useState(null); const [err,setErr]=useState("");
 const [duree,setDuree]=useState("12");     // mois, ou « tout »
 useEffect(()=>{
  let vivant=true; setR(null);
  const au=new Date().toISOString().slice(0,10);
  const du=duree==="tout"?"":(()=>{const x=new Date();x.setMonth(x.getMonth()-Number(duree));return x.toISOString().slice(0,10);})();
  api.syntheseControles({du,au}).then(x=>{if(vivant){setR(x);setErr("");}}).catch(e=>{if(vivant)setErr(e.status===403?"":e.message);});
  return()=>{vivant=false;};
 },[duree]);
 if(err) return <Card><div className="text-xs text-rose-300" role="alert">Contrôles réglementaires et étalonnages : {err}</div></Card>;
 if(!r) return null;
 const k=r.indicateur, g=k.global;
 const couleur=g.taux===null?"text-slate-400":g.taux>=90?"text-emerald-400":g.taux>=70?"text-amber-400":"text-rose-400";
 const ligne=(nom,x)=><tr className="border-t border-slate-700"><td className="py-1">{nom}</td><td>{x.total?x.taux.toString().replace(".",",")+" %":"—"}</td><td>{x.dansLesDelais}</td><td>{x.enRetard}</td><td>{x.nonRealise}</td></tr>;
 return(<Card><div data-testid="carte-controles-delais">
  <div className="flex items-center justify-between flex-wrap gap-2">
   <div><div className="font-semibold text-slate-100 text-sm">Contrôles réglementaires et étalonnages réalisés dans les délais</div>
    <div className="text-xs text-slate-500">Échéances de la période : réalisées dans les délais / (réalisées + réalisées en retard + non réalisées)</div></div>
   <select value={duree} onChange={e=>setDuree(e.target.value)} aria-label="Période" className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100">
    <option value="3">3 derniers mois</option><option value="12">12 derniers mois</option><option value="tout">Depuis le début</option></select>
  </div>
  <div className="flex items-end gap-6 mt-2 flex-wrap">
   <div><div className={"text-4xl font-bold "+couleur} data-testid="taux-global">{g.taux===null?"—":g.taux.toString().replace(".",",")+" %"}</div>
    <div className="text-xs text-slate-400">{g.total?g.dansLesDelais+" sur "+g.total+" échéances":"Aucune échéance sur la période"}</div></div>
   <table className="text-xs text-slate-300"><thead><tr className="text-slate-400 text-left"><th></th><th className="pr-3">Taux</th><th className="pr-3">Dans les délais</th><th className="pr-3">En retard</th><th>Non réalisés</th></tr></thead>
    <tbody>{ligne("Contrôles réglementaires",k.controles)}{ligne("Étalonnages",k.mesures)}</tbody></table>
  </div>
  {g.enRetard>0&&<div className="text-xs text-slate-400 mt-1">Retard moyen des contrôles réalisés hors délai : {g.retardMoyenJours} jour(s).</div>}
  {r.nonRealises.length>0&&<div className="mt-2 text-xs"><div className="text-rose-300 mb-1">Échéances dépassées sans certificat ({r.nonRealises.length}) :</div>
   <ul className="space-y-0.5">{r.nonRealises.slice(0,8).map(x=><li key={x.collection+x.code} className="text-slate-300">{x.code} — {x.nom||"équipement"} · prévu le {dateFr(x.echeancePrevue)} · {x.joursRetard} j de retard</li>)}</ul></div>}
  {r.sansDate>0&&<div className="text-xs text-amber-400 mt-1">{r.sansDate} équipement(s) sans date de prochain contrôle : à compléter.</div>}
 </div></Card>);
}
