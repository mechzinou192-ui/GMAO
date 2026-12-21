// Logo et police choisis dans Administration › Personnalisation (vide = charte SETRAM d'origine).
// En démonstration, le choix reste dans le navigateur.
import {useSyncExternalStore} from "react";
import {api} from "./api.js";

export const POLICES=["Montserrat","Poppins","Roboto","Arial"];
const CLE="gmao_personnalisation", abonnes=new Set();
let etat={logo:null,police:null,demo:false};

export const marque=()=>etat;
export const pileCss=(p)=>'"'+(p||"Montserrat")+'","Segoe UI",system-ui,Arial,sans-serif';
function appliquer(x){
 etat={logo:x.logo||null,police:POLICES.includes(x.police)?x.police:null,demo:!!x.demo};
 if(etat.police) document.documentElement.style.setProperty("--font",pileCss(etat.police));
 else document.documentElement.style.removeProperty("--font");
 abonnes.forEach(f=>f());
}
export const useMarque=()=>useSyncExternalStore(f=>{abonnes.add(f);return()=>abonnes.delete(f);},marque);

export async function chargerMarque(){
 try{
  let x=await api.personnalisation();
  if(x.demo){ try{x={...JSON.parse(localStorage.getItem(CLE)||"{}"),demo:true};}catch{/* stockage indisponible */} }
  appliquer(x);
 }catch{/* serveur injoignable : charte d'origine */}
}
export async function enregistrerMarque({logo,police}){
 if(etat.demo){ try{localStorage.setItem(CLE,JSON.stringify({logo,police}));}catch{/* non conservé */} appliquer({logo,police,demo:true}); }
 else appliquer(await api.enregistrerPersonnalisation({logo,police}));
}
