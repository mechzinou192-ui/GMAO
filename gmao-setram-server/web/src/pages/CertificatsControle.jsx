// Contrôles réglementaires et étalonnages : historique des certificats d'un équipement (fiche) et indicateur de la Direction.
import React,{useCallback,useEffect,useRef,useState} from "react";
import {api} from "../api.js";
import {refreshAll} from "../sync.js";
import {Btn,Card,Field,Inp} from "../ui/base.jsx";
import {COULEURS_SUIVI,MAX_FICHIERS_PAR_CERTIFICAT,RESULTATS,dateFr,infoEtat,libelleResultat,nouvelUuid,prochaineEcheance,tailleFr} from "../lib/controles.js";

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
  <div className="text-xs text-slate-500 mt-1">Un certificat enregistré ne peut plus être modifié ni supprimé : il est ajouté à l'historique de l'équipement.</div>
 </div>);
}

// Historique d'un équipement : certificats par périodicité, suivi des délais, fichiers consultables / téléchargeables, journal des états
export function HistoriqueControle({collection,item,organismes,peutAjouter=false}){
 const [d,setD]=useState(null); const [err,setErr]=useState(""); const [ajout,setAjout]=useState(false);
 const [journal,setJournal]=useState(null);
 const charger=useCallback(async()=>{
  try{setD(await api.certificats(collection,item.code));setErr("");}
  catch(e){setD({certificats:[]});setErr(e.network?"Serveur injoignable : historique non chargé.":e.message);}
 },[collection,item.code]);
 useEffect(()=>{charger();},[charger,item.version]);
 async function voirJournal(){
  if(journal){setJournal(null);return;}
  try{setJournal(await api.journalControle(collection,item.code));}catch(e){setErr(e.message);}
 }
 const etat=infoEtat((d&&d.etat)||item.statut);
 const enCours=d&&d.echeanceEnCours;
 return(<div className="border-t border-slate-700 mt-4 pt-3" data-testid="historique-controle">
  <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
   <h3 className="font-semibold text-slate-100 text-sm">Historique des contrôles et certificats</h3>
   {peutAjouter&&!ajout&&d&&<Btn cls="bg-emerald-700 hover:bg-emerald-600" onClick={()=>setAjout(true)}>+ Enregistrer un contrôle réalisé</Btn>}
  </div>
  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-2">
   <span>État :</span><Pastille cl={etat.cl} data-testid="etat-equipement">{etat.c}</Pastille>
   <span>· Prochain contrôle : <b className="text-slate-200">{dateFr((d&&d.prochainControle)||item.prochainControle)}</b></span>
   {enCours&&<Pastille cl={COULEURS_SUIVI[enCours.suivi.code]} data-testid="echeance-en-cours">{enCours.suivi.libelle}</Pastille>}
  </div>
  {err&&<div role="alert" className="text-xs text-rose-300 bg-rose-900/30 border border-rose-800 rounded px-2 py-1 mb-2">{err}</div>}
  {ajout&&d&&<FormulaireCertificat collection={collection} item={item} organismes={organismes} periodicite={d.periodicite||item.periodicite} tailleMaxMo={d.tailleMaxMo||10}
   onAnnule={()=>setAjout(false)} onEnregistre={()=>{setAjout(false);setJournal(null);charger();}}/>}
  {d&&d.certificats.length===0&&!err&&<div className="text-xs text-slate-500">Aucun certificat enregistré pour cet équipement.</div>}
  <div className="space-y-2">{(d?d.certificats:[]).map(c=><div key={c.id} className="rounded-lg border border-slate-700 p-2 text-xs" data-testid="certificat">
   <div className="flex flex-wrap items-center gap-2">
    <b className="text-slate-100">Réalisé le {dateFr(c.dateRealisation)}</b>
    <Pastille cl={COULEURS_SUIVI[c.suivi.code]}>{c.suivi.libelle}</Pastille>
    <Pastille cl={c.resultat==="conforme"?"bg-emerald-700 text-emerald-50":"bg-rose-700 text-rose-50"}>{libelleResultat(c.resultat)}</Pastille>
   </div>
   <div className="text-slate-400 mt-1">Échéance prévue : {dateFr(c.echeancePrevue)} · Organisme : {c.organisme} · Certificat n° {c.numero}</div>
   <div className="text-slate-400">Validité : {c.dateValidite?"jusqu'au "+dateFr(c.dateValidite):"non précisée"} · Prochain contrôle : {dateFr(c.dateProchainControle)}</div>
   {c.commentaire&&<div className="text-slate-300 mt-1">{c.commentaire}</div>}
   <div className="text-slate-500">Ajouté par {c.ajoutePar.nom} le {heureFr(c.ajouteLe)}</div>
   <ul className="mt-1 space-y-0.5">{c.fichiers.map(x=><li key={x.id} className="flex flex-wrap items-center gap-2" data-testid="fichier-certificat">
    <span className="text-slate-300">📄 {x.name}</span><span className="text-slate-500">{tailleFr(x.size)}</span>
    <a className="text-sky-400 hover:underline" href={api.fileUrl(x.id)} target="_blank" rel="noopener noreferrer">Consulter</a>
    <a className="text-sky-400 hover:underline" href={api.fileUrl(x.id,{telecharger:true})} download={x.name}>Télécharger</a></li>)}</ul>
  </div>)}</div>
  <div className="mt-3">
   <button type="button" className="text-xs text-sky-400" onClick={voirJournal}>{journal?"Masquer":"Afficher"} le journal des changements d'état</button>
   {journal&&<table className="w-full text-xs mt-1" data-testid="journal-etats"><thead><tr className="text-slate-400 text-left"><th>Date</th><th>Ancien état</th><th>Nouvel état</th><th>Cause</th><th>Par</th></tr></thead>
    <tbody>{journal.length===0&&<tr><td colSpan={5} className="text-slate-500 py-1">Aucun changement enregistré.</td></tr>}
     {journal.map(j=><tr key={j.id} className="border-t border-slate-700 align-top"><td className="py-1 pr-2 whitespace-nowrap">{heureFr(j.at)}</td><td className="pr-2">{j.ancienEtat||"—"}</td><td className="pr-2">{j.nouvelEtat}</td><td className="pr-2 text-slate-400">{j.cause}</td><td className="text-slate-500">{j.par}</td></tr>)}</tbody></table>}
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
