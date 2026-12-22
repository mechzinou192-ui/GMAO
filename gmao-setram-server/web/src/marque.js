// Logo et police choisis dans Administration › Personnalisation (vide = charte SETRAM d'origine).
// La police peut être : intégrée, système (nom libre) ou ajoutée par l'administrateur (fichier servi par le serveur).
// En démonstration, le choix et les polices ajoutées restent dans le navigateur.
import {useSyncExternalStore} from "react";
import {api} from "./api.js";

export const POLICES_INTEGREES=["Montserrat","Poppins","Roboto"];
// Polices courantes des postes Windows / macOS / Linux : affichées seulement si elles sont installées sur l'ordinateur de l'utilisateur
export const POLICES_SYSTEME=["Arial","Arial Narrow","Bahnschrift","Book Antiqua","Bookman Old Style","Calibri","Cambria","Candara","Century Gothic","Comic Sans MS","Consolas","Constantia","Corbel","Courier New","Franklin Gothic Medium","Garamond","Georgia","Gill Sans MT","Helvetica","Helvetica Neue","Impact","Lucida Console","Lucida Sans Unicode","Microsoft Sans Serif","Palatino Linotype","Segoe UI","Sylfaen","Tahoma","Times New Roman","Trebuchet MS","Verdana","Ubuntu","DejaVu Sans","Liberation Sans","Noto Sans","Open Sans","Lato","Inter"];
export const POLICES=[...POLICES_INTEGREES,...POLICES_SYSTEME];
export const TAILLE_MAX_POLICE=3*1024*1024;
export const nomPoliceValide=(n)=>typeof n==="string"&&/^[\p{L}\p{N}][\p{L}\p{N} ._+-]{0,59}$/u.test(n)&&n===n.trim();

const CLE="gmao_personnalisation", CLE_POLICES="gmao_polices", abonnes=new Set();
let etat={logo:null,police:null,excel:null,modele:null,polices:[],demo:false};

export const marque=()=>etat;
export const pileCss=(p)=>'"'+(p||"Montserrat")+'","Segoe UI",system-ui,Arial,sans-serif';

// Déclare les polices ajoutées (@font-face) : une seule feuille de style, remplacée à chaque changement
const FORMATS={woff2:"woff2",woff:"woff",truetype:"truetype",opentype:"opentype"};
function injecterPolices(liste){
 let el=document.getElementById("gmao-polices");
 if(!liste.length){ el?.remove(); return; }
 if(!el){ el=document.createElement("style"); el.id="gmao-polices"; document.head.appendChild(el); }
 el.textContent=liste.map(p=>`@font-face{font-family:"${p.nom}";src:url("${p.url}") format("${FORMATS[p.format]||"truetype"}");font-weight:100 900;font-style:normal;font-display:swap}`).join("\n");
}
function appliquer(x){
 const polices=(x.polices||etat.polices||[]).filter(p=>nomPoliceValide(p.nom)&&p.url);
 etat={logo:x.logo||null,police:nomPoliceValide(x.police)?x.police:null,excel:x.excel===undefined?etat.excel:x.excel,modele:x.modele===undefined?etat.modele:x.modele,polices,demo:!!x.demo};
 injecterPolices(polices);
 if(etat.police) document.documentElement.style.setProperty("--font",pileCss(etat.police));
 else document.documentElement.style.removeProperty("--font");
 abonnes.forEach(f=>f());
}
export const useMarque=()=>useSyncExternalStore(f=>{abonnes.add(f);return()=>abonnes.delete(f);},marque);

const lire=(cle,def)=>{try{return JSON.parse(localStorage.getItem(cle)||"null")??def;}catch{return def;}};
const urlServeur=(p)=>({...p,url:"/api/personnalisation/polices/"+p.id+"/fichier"});
const polices_demo=()=>lire(CLE_POLICES,[]).map((p,i)=>({id:"d"+i,nom:p.nom,format:p.format,url:"data:font/"+p.format+";base64,"+p.b64}));

export async function chargerMarque(){
 try{
  let x=await api.personnalisation();
  if(x.demo) x={modele:lire("gmao_modele",null)?.nom||null,...lire(CLE,{}),polices:polices_demo(),demo:true};
  else x={...x,polices:(x.polices||[]).map(urlServeur)};
  appliquer(x);
 }catch{/* serveur injoignable : charte d'origine */}
}
export async function enregistrerMarque({logo,police,excel}){
 const corps=excel===undefined?{logo,police}:{logo,police,excel};
 if(etat.demo){ try{localStorage.setItem(CLE,JSON.stringify({...lire(CLE,{}),...corps}));}catch{/* non conservé */} appliquer({...corps,demo:true}); }
 else appliquer({...(await api.enregistrerPersonnalisation(corps)),polices:etat.polices});
}

// Reconnaissance du format au contenu du fichier (comme le serveur)
export function formatDe(buf){
 const b=new Uint8Array(buf); if(b.length<12) return null;
 const s=String.fromCharCode(b[0],b[1],b[2],b[3]);
 if(s==="wOF2") return "woff2"; if(s==="wOFF") return "woff"; if(s==="OTTO") return "opentype";
 if(s==="true"||(b[0]===0&&b[1]===1&&b[2]===0&&b[3]===0)) return "truetype";
 return null;
}
const versBase64=(buf)=>{let s="";const b=new Uint8Array(buf);for(let i=0;i<b.length;i+=0x8000) s+=String.fromCharCode(...b.subarray(i,i+0x8000));return btoa(s);};

const lireFichier=(f)=>new Promise((ok,ko)=>{const r=new FileReader(); r.onload=()=>ok(r.result); r.onerror=()=>ko(new Error("Fichier illisible.")); r.readAsArrayBuffer(f);});

export async function ajouterPolice(nom,fichier){
 nom=(nom||"").trim();
 if(!nomPoliceValide(nom)) throw new Error("Nom de police invalide (lettres, chiffres, espaces, . _ + - ; 60 caractères maximum).");
 if(fichier.size>TAILLE_MAX_POLICE) throw new Error("Fichier trop volumineux (3 Mo maximum).");
 const buf=await lireFichier(fichier), format=formatDe(buf);
 if(!format) throw new Error("Fichier de police non reconnu (formats acceptés : WOFF2, WOFF, TTF, OTF).");
 if(etat.polices.some(p=>p.nom.toLowerCase()===nom.toLowerCase())) throw new Error("Une police portant ce nom existe déjà.");
 if(etat.demo){
  const l=lire(CLE_POLICES,[]); l.push({nom,format,b64:versBase64(buf)});
  try{localStorage.setItem(CLE_POLICES,JSON.stringify(l));}catch{throw new Error("Stockage du navigateur plein : police non conservée.");}
 } else await api.ajouterPolice(nom,buf);
 await chargerMarque();
}
export async function supprimerPolice(p){
 if(etat.demo){
  try{localStorage.setItem(CLE_POLICES,JSON.stringify(lire(CLE_POLICES,[]).filter(x=>x.nom!==p.nom)));}catch{/* non conservé */}
  if(etat.police===p.nom) await enregistrerMarque({logo:etat.logo,police:null});
 } else await api.supprimerPolice(p.id);
 await chargerMarque();
}

export async function ajouterModele(fichier){
 if(fichier.size>1024*1024) throw new Error("Modèle trop volumineux (1 Mo maximum).");
 const buf=await lireFichier(fichier);
 if(etat.demo){ localStorage.setItem("gmao_modele",JSON.stringify({nom:fichier.name,b64:versBase64(buf)})); }
 else await api.ajouterModele(fichier.name,buf);
 appliquer({...etat,modele:fichier.name});
}
export async function supprimerModele(){
 if(etat.demo) localStorage.removeItem("gmao_modele"); else await api.supprimerModele();
 appliquer({...etat,modele:null});
}
export async function lireModele(){
 if(etat.demo) return Uint8Array.from(atob(lire("gmao_modele",{}).b64),c=>c.charCodeAt(0)).buffer;
 return api.lireModele();
}
