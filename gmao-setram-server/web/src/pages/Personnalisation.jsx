// Administration › Personnalisation : logo et police de l'application (polices intégrées, système, détectées ou ajoutées).
import React,{useState,useEffect} from "react";
import {Btn,Card} from "../ui/base.jsx";
import {XL_LOGO,CHARTE_ORIGINE,texteSur} from "../excel.js";
import {POLICES_INTEGREES,POLICES_SYSTEME,enregistrerMarque,ajouterPolice,supprimerPolice,nomPoliceValide,pileCss,useMarque,ajouterModele,supprimerModele} from "../marque.js";
import {modeleDepart,ligneTableau} from "../excelModele.js";

// L'image est convertie en PNG 352 × 205 (proportions conservées, centrée) : jamais déformée, à l'écran comme dans Excel
const preparer=(fichier)=>new Promise((ok,ko)=>{
 const url=URL.createObjectURL(fichier), img=new Image();
 img.onload=()=>{const c=document.createElement("canvas"); c.width=352; c.height=205;
  const k=Math.min(352/img.width,205/img.height), w=img.width*k, h=img.height*k;
  c.getContext("2d").drawImage(img,(352-w)/2,(205-h)/2,w,h); URL.revokeObjectURL(url); ok(c.toDataURL("image/png"));};
 img.onerror=()=>{URL.revokeObjectURL(url); ko(new Error("Image illisible."));};
 img.src=url;
});

export function Personnalisation(){
 const actuel=useMarque();
 const [logo,setLogo]=useState(actuel.logo); const [police,setPolice]=useState(actuel.police||"Montserrat"); const [msg,setMsg]=useState("");
 const [locales,setLocales]=useState([]); const [libre,setLibre]=useState(""); const [nomAjout,setNomAjout]=useState(""); const [fichier,setFichier]=useState(null);
 useEffect(()=>{setLogo(actuel.logo);setPolice(actuel.police||"Montserrat");},[actuel]);
 const ajoutees=actuel.polices.map(p=>p.nom);
 // Détection des polices installées sur cet ordinateur (Chrome / Edge : l'autorisation est demandée au navigateur)
 const detecter=async()=>{try{const l=await window.queryLocalFonts(); const noms=[...new Set(l.map(f=>f.family))].filter(nomPoliceValide).sort((a,b)=>a.localeCompare(b));
   setLocales(noms); setMsg(noms.length+" polices installées détectées sur cet ordinateur.");}catch{setMsg("Détection refusée ou indisponible : saisissez le nom exact de la police.");}};
 const choisirFichier=(e)=>{const f=e.target.files[0]; e.target.value=""; if(!f) return; setFichier(f);
  if(!nomAjout) setNomAjout(f.name.replace(/\.[^.]+$/,"").replace(/[-_]+/g," ").replace(/[^\p{L}\p{N} .+-]/gu,"").trim().slice(0,60));};
 const ajouter=async()=>{try{await ajouterPolice(nomAjout,fichier); setPolice(nomAjout.trim()); setFichier(null); setNomAjout(""); setMsg("Police ajoutée et sélectionnée : cliquez sur Enregistrer pour l'appliquer à tous.");}catch(err){setMsg(err.message);}};
 const retirer=async(p)=>{if(!window.confirm("Supprimer la police « "+p.nom+" » ?")) return; try{await supprimerPolice(p); setMsg("Police supprimée.");}catch(err){setMsg(err.message);}};
 const appliquerLibre=()=>{const n=libre.trim(); if(!nomPoliceValide(n)){setMsg("Nom de police invalide.");return;} setPolice(n); setLibre(""); setMsg("Police « "+n+" » sélectionnée : elle ne s'affichera que sur les ordinateurs où elle est installée.");};
 const connue=[...POLICES_INTEGREES,...ajoutees,...POLICES_SYSTEME,...locales].includes(police);
 const choisir=async(e)=>{const f=e.target.files[0]; e.target.value=""; if(!f) return;
  if(!/^image\/(png|jpeg)$/.test(f.type)){setMsg("Choisissez une image PNG ou JPG.");return;}
  try{setLogo(await preparer(f));setMsg("Aperçu : cliquez sur Enregistrer pour appliquer.");}catch(err){setMsg(err.message);}};
 const sauver=async(x)=>{try{await enregistrerMarque(x);setMsg("Enregistré.");}catch(err){setMsg(err.message);}};
 return (<Card><div className="space-y-4 max-w-xl" data-testid="personnalisation">
  {actuel.demo&&<div className="text-xs text-amber-300">Version de démonstration : le changement n'est visible que dans ce navigateur.</div>}
  <div><div className="text-sm font-semibold text-slate-200 mb-1">Logo</div>
   <div className="inline-block bg-white rounded-lg p-3 border border-slate-700"><img src={logo||XL_LOGO} alt="Aperçu du logo" style={{width:176}}/></div>
   <input type="file" accept="image/png,image/jpeg" aria-label="Choisir un logo" onChange={choisir} className="block mt-2 text-sm text-slate-300"/>
  </div>
  <div><div className="text-sm font-semibold text-slate-200 mb-1">Police</div>
   <select aria-label="Police" value={police} onChange={e=>setPolice(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm max-w-full">
    {!connue&&<option>{police}</option>}
    <optgroup label="Intégrées à l'application (partout)">{POLICES_INTEGREES.map(p=><option key={p}>{p}</option>)}</optgroup>
    {ajoutees.length>0&&<optgroup label="Ajoutées (partout)">{ajoutees.map(p=><option key={p}>{p}</option>)}</optgroup>}
    <optgroup label="Système (si installée sur le poste)">{POLICES_SYSTEME.map(p=><option key={p}>{p}</option>)}</optgroup>
    {locales.length>0&&<optgroup label="Installées sur cet ordinateur">{locales.filter(p=>!POLICES_SYSTEME.includes(p)&&!POLICES_INTEGREES.includes(p)&&!ajoutees.includes(p)).map(p=><option key={p}>{p}</option>)}</optgroup>}
   </select>
   <div className="mt-2 text-slate-200" style={{fontFamily:pileCss(police)}}>Gestion de la maintenance — 0123456789</div>
   <div className="text-xs text-slate-500">Dans Excel, la police ne s'affiche que si elle est installée sur l'ordinateur.</div>
   <div className="mt-3 flex gap-2 flex-wrap items-center">
    <input aria-label="Autre police (nom exact)" value={libre} onChange={e=>setLibre(e.target.value)} placeholder="Autre police : nom exact" maxLength={60} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
    <Btn onClick={appliquerLibre}>Utiliser ce nom</Btn>
    {typeof window!=="undefined"&&window.queryLocalFonts&&<Btn onClick={detecter}>Lister les polices de cet ordinateur</Btn>}
   </div>
  </div>
  <div data-testid="polices-ajoutees"><div className="text-sm font-semibold text-slate-200 mb-1">Ajouter une police</div>
   <div className="text-xs text-slate-500 mb-2">Fichier WOFF2, WOFF, TTF ou OTF (3 Mo max). Il est enregistré sur le serveur et s'affiche chez tous les utilisateurs, même si la police n'est pas installée sur leur poste. Vérifiez que la licence de la police autorise cet usage.</div>
   <div className="flex gap-2 flex-wrap items-center">
    <input type="file" accept=".woff2,.woff,.ttf,.otf" aria-label="Fichier de police" onChange={choisirFichier} className="text-sm text-slate-300"/>
    <input aria-label="Nom de la police" value={nomAjout} onChange={e=>setNomAjout(e.target.value)} placeholder="Nom de la police" maxLength={60} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
    <Btn onClick={ajouter}>Ajouter</Btn>
   </div>
   {actuel.polices.length>0&&<ul className="mt-2 space-y-1">{actuel.polices.map(p=><li key={p.id} className="flex items-center gap-3 text-sm text-slate-200">
    <span style={{fontFamily:pileCss(p.nom)}}>{p.nom}</span><span className="text-xs text-slate-500">{p.format}</span>
    <button type="button" className="text-xs text-sky-400" onClick={()=>setPolice(p.nom)}>Utiliser</button>
    <button type="button" className="text-xs text-rose-400" onClick={()=>retirer(p)} aria-label={"Supprimer "+p.nom}>Supprimer</button></li>)}</ul>}
  </div>
  <div className="flex gap-2 flex-wrap">
   <Btn onClick={()=>sauver({logo,police:police==="Montserrat"?null:police})}>Enregistrer</Btn>
   <Btn onClick={()=>sauver({logo:null,police:null})}>Revenir à l'origine (SETRAM)</Btn>
  </div>
  {msg&&<div className="text-sm text-slate-300" role="status">{msg}</div>}
  <ModeleExcel/>
  <CharteExcel/>
 </div></Card>);
}

function CharteExcel(){
 const actuel=useMarque();
 const [c,setC]=useState({...CHARTE_ORIGINE,...actuel.excel}); const [msg,setMsg]=useState("");
 useEffect(()=>{setC({...CHARTE_ORIGINE,...actuel.excel});},[actuel]);
 const maj=(k,v)=>setC(x=>({...x,[k]:v}));
 const sauver=async(excel)=>{try{await enregistrerMarque({logo:actuel.logo,police:actuel.police,excel});setC({...CHARTE_ORIGINE,...excel});setMsg("Charte Excel enregistrée.");}catch(err){setMsg(err.message);}};
 const champ="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm";
 return (<div className="space-y-3 border-t border-slate-700 pt-4" data-testid="charte-excel">
  <div className="text-sm font-semibold text-slate-200">Modèle des exports Excel</div>
  <div className="flex gap-4 flex-wrap">{[["principal","Bandeau et en-têtes"],["bordure","Cadres"],["alterne","Lignes alternées"],["soustitre","Sous-titre"]].map(([k,l])=>
   <label key={k} className="text-xs text-slate-300 flex items-center gap-2"><input type="color" value={c[k]} onChange={e=>maj(k,e.target.value)}/>{l}</label>)}</div>
  <label className="block text-xs text-slate-300">Référence<input value={c.reference} maxLength={120} onChange={e=>maj("reference",e.target.value)} className={champ+" block w-full"}/></label>
  <label className="block text-xs text-slate-300">Texte après le titre<input value={c.suffixe} maxLength={60} onChange={e=>maj("suffixe",e.target.value)} className={champ+" block w-full"}/></label>
  <div className="flex gap-4 flex-wrap items-center text-xs text-slate-300">
   <label>Orientation d'impression <select value={c.orientation} onChange={e=>maj("orientation",e.target.value)} className={champ}><option value="landscape">Paysage</option><option value="portrait">Portrait</option></select></label>
   <label className="flex items-center gap-2"><input type="checkbox" checked={c.date} onChange={e=>maj("date",e.target.checked)}/>Afficher la date</label>
  </div>
  <div aria-label="Aperçu Excel" className="bg-white text-black text-xs text-center p-2" style={{fontFamily:pileCss(actuel.police)}}>
   <img src={actuel.logo||XL_LOGO} alt="" style={{width:90,margin:"0 auto"}}/>
   <div className="p-1" style={{border:"1px solid "+c.bordure}}>Référence : {c.reference}{c.date&&" — Date : jj/mm/aaaa"}</div>
   <div className="p-1 font-bold" style={{border:"1px solid "+c.bordure,color:c.principal}}>Titre{c.suffixe&&" — "+c.suffixe}</div>
   <div className="p-1 mt-1 text-left" style={{background:c.principal,color:texteSur(c.principal)}}>Bandeau</div>
   <div className="p-1 text-left italic" style={{background:c.soustitre}}>2 lignes</div>
   <div className="p-1" style={{background:c.principal,color:texteSur(c.principal)}}>En-têtes</div>
   <div className="p-1">Ligne 1</div><div className="p-1" style={{background:c.alterne}}>Ligne 2</div>
  </div>
  <div className="flex gap-2 flex-wrap"><Btn onClick={()=>sauver(c)}>Enregistrer la charte Excel</Btn><Btn onClick={()=>sauver(null)}>Charte Excel d'origine</Btn></div>
  {msg&&<div className="text-sm text-slate-300" role="status">{msg}</div>}
 </div>);
}

function ModeleExcel(){
 const {modele}=useMarque(); const [msg,setMsg]=useState("");
 const importer=async(e)=>{const f=e.target.files[0]; e.target.value=""; if(!f) return;
  try{const ExcelJS=(await import("exceljs")).default, wb=new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
   if(!ligneTableau(wb.worksheets[0])) throw new Error("Repère {{tableau}} introuvable en colonne A de la première feuille.");
   await ajouterModele(f); setMsg("Modèle importé : les prochains exports l'utilisent.");}catch(err){setMsg(err.message);}};
 const depart=async()=>{const ExcelJS=(await import("exceljs")).default;
  const url=URL.createObjectURL(new Blob([await modeleDepart(ExcelJS).xlsx.writeBuffer()])); const a=document.createElement("a");
  a.href=url; a.download="modele_export_SETRAM.xlsx"; a.click(); setTimeout(()=>URL.revokeObjectURL(url),3000);};
 const retirer=async()=>{try{await supprimerModele(); setMsg("Modèle supprimé.");}catch(err){setMsg(err.message);}};
 return (<div className="space-y-2 border-t border-slate-700 pt-4">
  <div className="text-sm font-semibold text-slate-200">Fichier modèle Excel (.xlsx)</div>
  <div className="text-xs text-slate-500">{modele?"Modèle actif : "+modele+" (il remplace les réglages ci-dessous).":"Aucun modèle : charte actuelle."} Gardez le repère {"{{tableau}}"} en colonne A.</div>
  <input type="file" accept=".xlsx" aria-label="Fichier modèle Excel" onChange={importer} className="block text-sm text-slate-300"/>
  <div className="flex gap-2 flex-wrap"><Btn onClick={depart}>Télécharger le modèle de départ</Btn>{modele&&<Btn onClick={retirer}>Supprimer le modèle</Btn>}</div>
  {msg&&<div className="text-sm text-slate-300" role="status">{msg}</div>}
 </div>);
}
