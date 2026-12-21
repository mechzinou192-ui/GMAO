// Administration › Personnalisation : logo et police de l'application.
import React,{useState,useEffect} from "react";
import {Btn,Card} from "../ui/base.jsx";
import {XL_LOGO} from "../excel.js";
import {POLICES,enregistrerMarque,pileCss,useMarque} from "../marque.js";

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
 useEffect(()=>{setLogo(actuel.logo);setPolice(actuel.police||"Montserrat");},[actuel]);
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
   <select aria-label="Police" value={police} onChange={e=>setPolice(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm">{POLICES.map(p=><option key={p}>{p}</option>)}</select>
   <div className="mt-2 text-slate-200" style={{fontFamily:pileCss(police)}}>Gestion de la maintenance — 0123456789</div>
   <div className="text-xs text-slate-500">Dans Excel, la police ne s'affiche que si elle est installée sur l'ordinateur.</div>
  </div>
  <div className="flex gap-2 flex-wrap">
   <Btn onClick={()=>sauver({logo,police:police==="Montserrat"?null:police})}>Enregistrer</Btn>
   <Btn onClick={()=>sauver({logo:null,police:null})}>Revenir à l'origine (SETRAM)</Btn>
  </div>
  {msg&&<div className="text-sm text-slate-300" role="status">{msg}</div>}
 </div></Card>);
}
