// Filtres d'en-tête « comme Excel » : tri et cases à cocher par colonne.
// colonnes = [{h:"Titre", v:(ligne)=>valeur ou tableau de valeurs}] ; `cle` sépare les filtres de tableaux différents.
import React,{useState} from "react";

const VIDE="(Vide)";
const valeurs=(c,l)=>{const v=[].concat(c.v(l)).filter(x=>x!==""&&x!==null&&x!==undefined&&x!=="—").map(String); return v.length?v:[VIDE];};
// dates jj/mm/aaaa triées dans le temps, montants / pourcentages / durées triés par valeur, le reste par ordre alphabétique
const MOIS=["janvier","fevrier","mars","avril","mai","juin","juillet","aout","septembre","octobre","novembre","decembre"];
const cleTri=(s)=>{const p=s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().match(/^([a-z]+) (\d{4})$/); if(p&&MOIS.includes(p[1])) return +p[2]*100+MOIS.indexOf(p[1]); const d=s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:,? (\d{2}):(\d{2}))?$/); if(d) return +(d[3]+d[2]+d[1]+(d[4]||"00")+(d[5]||"00")); const n=s.match(/^(-?[\d\s]+(?:,\d+)?)\s*(?:DA|%|j|mois)?$/); return n?Number(n[1].replace(/\s/g,"").replace(",",".")):null;};
const comparer=(a,b)=>{const x=cleTri(a),y=cleTri(b); return x!==null&&y!==null?x-y:a.localeCompare(b,"fr",{numeric:true});};
const sansAccent=(s)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

export function useFiltres(lignes=[],colonnes,cle=""){
 const [etats,setEtats]=useState({});
 const {sel={},tri=null}=etats[cle]||{};
 const maj=(x)=>setEtats(e=>({...e,[cle]:{...e[cle],...x}}));
 const passe=(l,sauf)=>Object.entries(sel).every(([i,s])=>+i===sauf||valeurs(colonnes[i],l).some(v=>s.includes(v)));
 let out=lignes.filter(l=>passe(l));
 if(tri) out=[...out].sort((a,b)=>tri.sens*comparer(valeurs(colonnes[tri.i],a).join(),valeurs(colonnes[tri.i],b).join()));
 return {lignes:out,colonnes,sel,tri,actif:!!tri||Object.keys(sel).length>0,
  // valeurs proposées : celles des lignes qui passent les filtres des AUTRES colonnes (comme Excel)
  choix:(i)=>[...new Set(lignes.filter(l=>passe(l,i)).flatMap(l=>valeurs(colonnes[i],l)))].sort(comparer),
  filtrer:(i,liste)=>{const s={...sel}; if(liste) s[i]=liste; else delete s[i]; maj({sel:s});},
  trier:(i,sens)=>maj({tri:{i,sens}}),
  effacer:()=>maj({sel:{},tri:null})};
}

function Menu({f,i,pos,fermer}){
 const [q,setQ]=useState("");
 const tous=f.choix(i), coches=f.sel[i]||tous;
 const vus=tous.filter(v=>sansAccent(v).includes(sansAccent(q)));
 const appliquer=(l)=>f.filtrer(i,tous.every(v=>l.includes(v))?null:l);
 const basculer=(v)=>appliquer(coches.includes(v)?coches.filter(x=>x!==v):[...coches,v]);
 const item="block w-full text-left px-2 py-1 rounded hover:bg-slate-700";
 return (<>
  <div className="fixed inset-0 z-40" onClick={fermer}/>
  <div role="dialog" aria-label={"Filtre "+f.colonnes[i].h} style={pos} onKeyDown={e=>e.key==="Escape"&&fermer()} className="fixed z-50 w-64 rounded-lg border border-slate-600 bg-slate-800 p-2 shadow-xl text-xs font-normal normal-case tracking-normal text-slate-200 text-left">
   <button type="button" className={item} onClick={()=>{f.trier(i,1);fermer();}}>↑ Trier A → Z</button>
   <button type="button" className={item} onClick={()=>{f.trier(i,-1);fermer();}}>↓ Trier Z → A</button>
   <input autoFocus type="search" value={q} aria-label="Chercher une valeur" placeholder="Chercher…" className="w-full my-1 bg-slate-900 border border-slate-700 rounded px-2 py-1"
    onChange={e=>{const t=e.target.value; setQ(t); f.filtrer(i,t?tous.filter(v=>sansAccent(v).includes(sansAccent(t))):null);}}/>
   <div className="max-h-48 overflow-y-auto">
    {!q&&<label className="flex gap-2 px-2 py-1 font-semibold"><input type="checkbox" checked={tous.every(v=>coches.includes(v))} onChange={e=>f.filtrer(i,e.target.checked?null:[])}/>(Tout sélectionner)</label>}
    {vus.map(v=><label key={v} className="flex gap-2 px-2 py-1 hover:bg-slate-700 rounded cursor-pointer"><input type="checkbox" checked={coches.includes(v)} onChange={()=>basculer(v)}/><span className="break-words min-w-0">{v}</span></label>)}
   </div>
   <div className="flex justify-between mt-1">
    <button type="button" className="text-sky-400 px-2" onClick={()=>{f.filtrer(i,null);setQ("");}}>Effacer le filtre</button>
    <button type="button" className="text-sky-400 px-2" onClick={fermer}>Fermer</button>
   </div>
  </div></>);
}

// ligne d'en-tête ; `actions` ajoute une dernière colonne sans filtre (boutons)
export function Entetes({f,actions=false}){
 const [ouvert,setOuvert]=useState(null);
 const ouvrir=(e,i)=>{const r=e.currentTarget.getBoundingClientRect();
  setOuvert({i,pos:{left:Math.max(8,Math.min(r.left,window.innerWidth-264)),top:Math.max(8,Math.min(r.bottom+4,window.innerHeight-360))}});};
 return (<tr className="text-slate-400 text-left">
  {f.colonnes.map((c,i)=>{const on=!!f.sel[i]||f.tri?.i===i; return <th key={c.h} className="py-1 pr-2 whitespace-nowrap">
   <span>{c.h}</span><button type="button" aria-label={"Filtrer "+c.h} onClick={e=>ouvrir(e,i)} className={"ml-1 px-1 rounded "+(on?"bg-sky-600 text-white":"text-slate-500 hover:bg-slate-700")}>▾</button>
   {ouvert?.i===i&&<Menu f={f} i={i} pos={ouvert.pos} fermer={()=>setOuvert(null)}/>}
  </th>;})}
  {actions&&<th/>}
 </tr>);
}

export const EffacerFiltres=({f})=>f.actif?<div className="text-xs text-slate-400 my-1">{f.lignes.length} ligne(s) affichée(s) · <button type="button" className="text-sky-400 underline" onClick={f.effacer}>Effacer les filtres et le tri</button></div>:null;
